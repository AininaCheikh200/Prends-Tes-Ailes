// Automated, reproducible memory measurement with a real Chrome, no dependencies.
// Talks to Chrome through the DevTools Protocol (built-in WebSocket, Node >= 22).
//
//   npm run build && npm start            # in another terminal
//   node scripts/measure-memory.mjs --url=http://127.0.0.1:8080 --cycles=10
//
// Options: --url  --cycles=10  --headed  --reduced-motion  --chrome=/path/to/chrome (or CHROME env)
//          --routes=/,/memoire,...  --port=8080 (to read the server RSS)
//
// What it reports (all after forced garbage collection):
//   - JS heap used, DOM nodes (live, including detached ones still referenced),
//     JS event listeners, documents: from Performance.getMetrics
//   - renderer process memory footprint (macOS `footprint`, Linux /proc PSS),
//     the same family of number as Chrome Task Manager's "Memory footprint" column
//   - server RSS of the process listening on --port (ps)
// Leak check: metrics after a warm-up cycle (all page modules loaded) are compared with
// metrics after N more identical navigation cycles. Stable numbers = no leak.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { platform } from 'node:os';
import { launchChrome, sleep } from './lib/chrome.mjs';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const URL_ = arg('url', 'http://127.0.0.1:8080');
const CYCLES = Number(arg('cycles', 10));
const ROUTES = arg(
  'routes',
  '/salle/espace,/oeuvre/crispr,/collection,/visites,/visite/express,/coulisses,/memoire,/accessibilite,/mentions-legales,/confidentialite,/page-inexistante,/',
).split(',');
const PORT = arg('port', new URL(URL_).port || '80');
const HEADED = process.argv.includes('--headed');
const REDUCED = process.argv.includes('--reduced-motion');
// --audio: start a room playlist in the audioguide first, so the player (and the voice) stay active during the cycles.
// --audio=stopped: same, then pause it (the player stays open): memory kept after listening.
const AUDIO_ARG = process.argv.find((a) => a === '--audio' || a.startsWith('--audio='));
const AUDIO = Boolean(AUDIO_ARG);
const AUDIO_STOPPED = AUDIO_ARG === '--audio=stopped';

const MB = (b) => (b / 1048576).toFixed(2);

const browser = await launchChrome({ chrome: arg('chrome', undefined), headed: HEADED });
const { send } = browser;
const page = await browser.newPage();
const { s, evaluate } = page;
await s('Performance.enable');
await s('HeapProfiler.enable');
if (REDUCED) await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await page.navigate(URL_);
await sleep(1500);

async function rendererFootprints() {
  const { processInfo } = await send('SystemInfo.getProcessInfo');
  const out = [];
  for (const p of processInfo.filter((p) => p.type === 'renderer')) {
    try {
      if (platform() === 'darwin') {
        const txt = execFileSync('footprint', ['-f', 'bytes', '--noCategories', '-p', String(p.id)], {
          encoding: 'utf8',
        });
        const m = txt.match(/Footprint:\s*(\d+)\s*B/i) ?? txt.match(/(\d+)\s*B\s*\(/);
        // RSS too, only to explain differences between tools: it includes shared pages (libraries, fonts).
        const rss = Number(execFileSync('ps', ['-o', 'rss=', '-p', String(p.id)], { encoding: 'utf8' }).trim()) * 1024;
        if (m) out.push({ pid: p.id, bytes: Number(m[1]), rss });
      } else if (platform() === 'linux') {
        const txt = readFileSync(`/proc/${p.id}/smaps_rollup`, 'utf8');
        out.push({ pid: p.id, bytes: Number(txt.match(/^Pss:\s+(\d+)/m)[1]) * 1024 });
      }
    } catch {
      /* process gone or not permitted */
    }
  }
  return out.sort((a, b) => b.bytes - a.bytes);
}

function serverRss() {
  try {
    const pid = execFileSync('lsof', ['-ti', `tcp:${PORT}`, '-sTCP:LISTEN'], { encoding: 'utf8' })
      .trim()
      .split('\n')[0];
    const kb = Number(execFileSync('ps', ['-o', 'rss=', '-p', pid], { encoding: 'utf8' }).trim());
    return { pid, bytes: kb * 1024 };
  } catch {
    return null;
  }
}

async function snapshot(label) {
  for (let i = 0; i < 3; i++) {
    await s('HeapProfiler.collectGarbage');
    await sleep(200);
  }
  const metrics = Object.fromEntries((await s('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const r = {
    label,
    jsHeapUsed: metrics.JSHeapUsedSize,
    jsHeapTotal: metrics.JSHeapTotalSize,
    domNodes: metrics.Nodes,
    elementsInDocument: await evaluate("document.getElementsByTagName('*').length"),
    listeners: metrics.JSEventListeners,
    documents: metrics.Documents,
    // Same API as the "Mesurer" button of /memoire (needs the COOP/COEP headers).
    pageBytes: await evaluate(
      'crossOriginIsolated && performance.measureUserAgentSpecificMemory ? performance.measureUserAgentSpecificMemory().then(m => m.bytes, () => null) : null',
    ),
    renderers: await rendererFootprints(),
    server: serverRss(),
  };
  return r;
}

const cycle = async () =>
  evaluate(`(async () => {
  for (const p of ${JSON.stringify(ROUTES)}) {
    history.pushState(null, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
    await new Promise(r => setTimeout(r, 60));
  }
})()`);

const results = [];
results.push(await snapshot('chargement initial'));
if (AUDIO) {
  await evaluate(`(async () => {
    history.pushState(null, '', '/salle/espace'); dispatchEvent(new PopStateEvent('popstate'));
    for (let i = 0; i < 40 && !document.querySelector('.room-head .audioguide'); i++) await new Promise((r) => setTimeout(r, 100));
    document.querySelector('.room-head .audioguide').click();
    for (let i = 0; i < 60 && document.querySelector('.player')?.dataset.status !== 'playing'; i++) await new Promise((r) => setTimeout(r, 100));
  })()`);
  if (AUDIO_STOPPED) {
    await sleep(3000);
    await evaluate(`(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', bubbles: true }));
      for (let i = 0; i < 30 && document.querySelector('.player')?.dataset.status === 'playing'; i++) await new Promise((r) => setTimeout(r, 100));
    })()`);
  }
  console.log(`audioguide : ${await evaluate("document.querySelector('.player')?.dataset.status ?? 'absent'")}`);
}
await cycle();
results.push(await snapshot('après 1 cycle (tous les modules chargés)'));
const t0 = Date.now();
for (let i = 0; i < CYCLES; i++) await cycle();
results.push(await snapshot(`après ${CYCLES} cycles de plus`));
const seconds = ((Date.now() - t0) / 1000).toFixed(1);

console.log(
  `\nURL : ${URL_}   Chrome : ${HEADED ? 'fenêtré' : 'headless'}${REDUCED ? ' (mouvement réduit)' : ''}${AUDIO ? (AUDIO_STOPPED ? ' (audioguide en pause)' : ' (audioguide en lecture)') : ''}   Parcours : ${ROUTES.join(' -> ')}`,
);
console.log(`${CYCLES} cycles = ${CYCLES * ROUTES.length} navigations en ${seconds} s\n`);
const cols = [
  'étape',
  'tas JS Mo',
  'page (UASM) Mo',
  'nœuds DOM',
  'éléments',
  'écouteurs',
  'onglet Mo',
  'serveur RSS Mo',
];
console.log(cols.join(' | '));
for (const r of results) {
  console.log(
    [
      r.label,
      MB(r.jsHeapUsed),
      r.pageBytes == null ? 'n/d' : MB(r.pageBytes),
      r.domNodes,
      r.elementsInDocument,
      r.listeners,
      r.renderers[0] ? MB(r.renderers[0].bytes) : 'n/d',
      r.server ? MB(r.server.bytes) : 'n/d',
    ].join(' | '),
  );
}
const [, warm, end] = results;
const d = (k) => end[k] - warm[k];
console.log(
  `\nVariation après ${CYCLES} cycles (vs après 1 cycle) : tas JS ${d('jsHeapUsed') >= 0 ? '+' : ''}${(d('jsHeapUsed') / 1024).toFixed(1)} Ko, nœuds DOM ${d('domNodes') >= 0 ? '+' : ''}${d('domNodes')}, écouteurs ${d('listeners') >= 0 ? '+' : ''}${d('listeners')}`,
);
if (end.renderers.length > 1)
  console.log(
    `Processus de rendu mesurés (le plus gros = l'onglet) : ${end.renderers.map((r) => `${r.pid}: ${MB(r.bytes)} Mo`).join(', ')}`,
  );
if (end.renderers[0])
  console.log(
    `Onglet : empreinte ${MB(end.renderers[0].bytes)} Mo, RSS ${MB(end.renderers[0].rss)} Mo (la RSS compte aussi les pages partagées)`,
  );
const tab = end.renderers[0]?.bytes ?? 0;
const srv = end.server?.bytes ?? 0;
console.log(`Total onglet + serveur : ${MB(tab + srv)} Mo (limite du défi : 300 Mo)\n`);
if (process.argv.includes('--json')) console.log(JSON.stringify(results, null, 2));

browser.close();
process.exit(0);
