// Repeats scripts/measure-memory.mjs several times per scenario and prints median / min / max.
// One run varies by 3-5 MB (allocator state, timing), so a single number is not a measurement.
//
//   node scripts/measure-suite.mjs --url=http://127.0.0.1:8080 --runs=5 --cycles=20
//   node scripts/measure-suite.mjs --scenarios=nav,audio --runs=3 --headed
//
// Scenarios: nav (no audio), audio (museum voice playing), stopped (voice paused, player open),
//            reduced (nav with prefers-reduced-motion). Values in MiB (1 Mo = 1 048 576 octets),
//            the unit of Chrome's Task Manager and of docker stats.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const URL_ = arg('url', 'http://127.0.0.1:8080');
const RUNS = Number(arg('runs', 5));
const CYCLES = Number(arg('cycles', 20));
const SCENARIOS = arg('scenarios', 'nav,audio,stopped').split(',');
const EXTRA = process.argv.filter((a) => a === '--headed' || a.startsWith('--chrome='));
const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'measure-memory.mjs');
const FLAGS = { nav: [], audio: ['--audio'], stopped: ['--audio=stopped'], reduced: ['--reduced-motion'] };

const MB = (b) => b / 1048576;
const fmt = (v) => v.toFixed(2).replace('.', ',');
const stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  const median = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  return `${fmt(median)} (${fmt(s[0])} à ${fmt(s.at(-1))})`;
};

console.log(`${RUNS} exécutions par scénario, ${CYCLES} cycles, ${URL_}${EXTRA.length ? ' ' + EXTRA.join(' ') : ''}`);
console.log(
  'scénario | état | onglet Mo, médiane (min à max) | onglet RSS Mo | serveur RSS Mo | nœuds DOM | écouteurs',
);
for (const sc of SCENARIOS) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const out = execFileSync(
      process.execPath,
      [SCRIPT, `--url=${URL_}`, `--cycles=${CYCLES}`, '--json', ...FLAGS[sc], ...EXTRA],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    );
    const status = out.match(/^audioguide : (\S+)/m)?.[1];
    if (sc === 'audio' && status !== 'playing') throw new Error(`audio: état ${status}`);
    if (sc === 'stopped' && status !== 'paused') throw new Error(`stopped: état ${status}`);
    runs.push(JSON.parse(out.slice(out.indexOf('\n[') + 1)));
  }
  ['chargement initial', 'après 1 cycle', `après ${CYCLES} cycles`].forEach((label, k) => {
    const pick = (f) => runs.map((r) => f(r[k])).filter((v) => v != null);
    console.log(
      [
        sc,
        label,
        stats(pick((s) => MB(s.renderers[0].bytes))),
        stats(pick((s) => MB(s.renderers[0].rss))),
        stats(pick((s) => s.server && MB(s.server.bytes))),
        [...new Set(pick((s) => s.domNodes))].join('/'),
        [...new Set(pick((s) => s.listeners))].join('/'),
      ].join(' | '),
    );
  });
}
