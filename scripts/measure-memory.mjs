// Automated, reproducible memory measurement with a real Chrome, no dependencies.
// Talks to Chrome through the DevTools Protocol (built-in WebSocket, Node >= 22).
//
//   npm run build && npm start            # in another terminal
//   node scripts/measure-memory.mjs --url=http://127.0.0.1:8080 --cycles=10
//
// Options: --url  --cycles=10  --headed  --chrome=/path/to/chrome (or CHROME env)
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
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir, platform } from 'node:os';
import path from 'node:path';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const URL_ = arg('url', 'http://127.0.0.1:8080');
const CYCLES = Number(arg('cycles', 10));
const ROUTES = arg('routes', '/memoire,/mentions-legales,/confidentialite,/page-inexistante,/').split(',');
const PORT = arg('port', new URL(URL_).port || '80');
const HEADED = process.argv.includes('--headed');
const CHROME = arg('chrome', process.env.CHROME ?? {
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  linux: 'google-chrome',
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
}[platform()]);

const MB = (b) => (b / 1048576).toFixed(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(path.join(tmpdir(), 'ns-chrome-'));
const chrome = spawn(CHROME, [
  ...(HEADED ? [] : ['--headless=new']),
  '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--disable-background-networking', '--disable-component-update', '--disable-sync',
  'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

const cleanup = () => { try { chrome.kill(); } catch {} setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500); };
process.on('exit', cleanup);

const wsUrl = await new Promise((resolve, reject) => {
  let buf = '';
  const t = setTimeout(() => reject(new Error('Chrome did not start (use --chrome=...)')), 15000);
  chrome.stderr.on('data', (d) => {
    buf += d;
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(t); resolve(m[1]); }
  });
  chrome.on('error', reject);
});

const ws = new WebSocket(wsUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map();
const waiters = [];
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  } else if (msg.method) {
    for (const w of [...waiters]) if (w.method === msg.method) { waiters.splice(waiters.indexOf(w), 1); w.resolve(msg.params); }
  }
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});
const once = (method) => new Promise((resolve) => waiters.push({ method, resolve }));

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
for (const t of (await send('Target.getTargets')).targetInfos) if (t.type === 'page' && t.targetId !== targetId) await send('Target.closeTarget', { targetId: t.targetId });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const s = (m, p) => send(m, p, sessionId);
await s('Page.enable');
await s('Performance.enable');
await s('HeapProfiler.enable');

const loaded = once('Page.loadEventFired');
await s('Page.navigate', { url: URL_ });
await loaded;
await sleep(1500);

const evaluate = async (expression) => (await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;

async function rendererFootprints() {
  const { processInfo } = await send('SystemInfo.getProcessInfo');
  const out = [];
  for (const p of processInfo.filter((p) => p.type === 'renderer')) {
    try {
      if (platform() === 'darwin') {
        const txt = execFileSync('footprint', ['-f', 'bytes', '--noCategories', '-p', String(p.id)], { encoding: 'utf8' });
        const m = txt.match(/Footprint:\s*(\d+)\s*B/i) ?? txt.match(/(\d+)\s*B\s*\(/);
        if (m) out.push({ pid: p.id, bytes: Number(m[1]) });
      } else if (platform() === 'linux') {
        const txt = readFileSync(`/proc/${p.id}/smaps_rollup`, 'utf8');
        out.push({ pid: p.id, bytes: Number(txt.match(/^Pss:\s+(\d+)/m)[1]) * 1024 });
      }
    } catch { /* process gone or not permitted */ }
  }
  return out.sort((a, b) => b.bytes - a.bytes);
}

function serverRss() {
  try {
    const pid = execFileSync('lsof', ['-ti', `tcp:${PORT}`, '-sTCP:LISTEN'], { encoding: 'utf8' }).trim().split('\n')[0];
    const kb = Number(execFileSync('ps', ['-o', 'rss=', '-p', pid], { encoding: 'utf8' }).trim());
    return { pid, bytes: kb * 1024 };
  } catch { return null; }
}

async function snapshot(label) {
  for (let i = 0; i < 3; i++) { await s('HeapProfiler.collectGarbage'); await sleep(200); }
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
    pageBytes: await evaluate('crossOriginIsolated && performance.measureUserAgentSpecificMemory ? performance.measureUserAgentSpecificMemory().then(m => m.bytes, () => null) : null'),
    renderers: await rendererFootprints(),
    server: serverRss(),
  };
  return r;
}

const cycle = async () => evaluate(`(async () => {
  for (const p of ${JSON.stringify(ROUTES)}) {
    history.pushState(null, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
    await new Promise(r => setTimeout(r, 60));
  }
})()`);

const results = [];
results.push(await snapshot('chargement initial'));
await cycle();
results.push(await snapshot('après 1 cycle (tous les modules chargés)'));
const t0 = Date.now();
for (let i = 0; i < CYCLES; i++) await cycle();
results.push(await snapshot(`après ${CYCLES} cycles de plus`));
const seconds = ((Date.now() - t0) / 1000).toFixed(1);

console.log(`\nURL : ${URL_}   Chrome : ${HEADED ? 'fenêtré' : 'headless'}   Parcours : ${ROUTES.join(' -> ')}`);
console.log(`${CYCLES} cycles = ${CYCLES * ROUTES.length} navigations en ${seconds} s\n`);
const cols = ['étape', 'tas JS Mo', 'page (UASM) Mo', 'nœuds DOM', 'éléments', 'écouteurs', 'onglet Mo', 'serveur RSS Mo'];
console.log(cols.join(' | '));
for (const r of results) {
  console.log([
    r.label, MB(r.jsHeapUsed), r.pageBytes == null ? 'n/d' : MB(r.pageBytes), r.domNodes, r.elementsInDocument, r.listeners,
    r.renderers[0] ? MB(r.renderers[0].bytes) : 'n/d',
    r.server ? MB(r.server.bytes) : 'n/d',
  ].join(' | '));
}
const [, warm, end] = results;
const d = (k) => end[k] - warm[k];
console.log(`\nVariation après ${CYCLES} cycles (vs après 1 cycle) : tas JS ${d('jsHeapUsed') >= 0 ? '+' : ''}${(d('jsHeapUsed') / 1024).toFixed(1)} Ko, nœuds DOM ${d('domNodes') >= 0 ? '+' : ''}${d('domNodes')}, écouteurs ${d('listeners') >= 0 ? '+' : ''}${d('listeners')}`);
if (end.renderers.length > 1) console.log(`Processus de rendu mesurés (le plus gros = l'onglet) : ${end.renderers.map((r) => `${r.pid}: ${MB(r.bytes)} Mo`).join(', ')}`);
const tab = end.renderers[0]?.bytes ?? 0;
const srv = end.server?.bytes ?? 0;
console.log(`Total onglet + serveur : ${MB(tab + srv)} Mo (limite du défi : 300 Mo)\n`);
if (process.argv.includes('--json')) console.log(JSON.stringify(results, null, 2));

ws.close();
cleanup();
process.exit(0);
