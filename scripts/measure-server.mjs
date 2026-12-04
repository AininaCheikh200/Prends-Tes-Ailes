// Server memory under sustained requests, reproducible: starts its own production server
// (same flags as `npm start`), sends N requests (20 in parallel) over a realistic mix of the
// built site (pages, JS, CSS, JSON, images, MP3 with Range), and reports RSS and macOS footprint.
//
//   npm run build && node scripts/measure-server.mjs --runs=3 --requests=9000
//   node scripts/measure-server.mjs --node-flags="--max-old-space-size=48 --lite-mode"   (compare flags)
//
// RSS counts shared pages (Node binary, libraries); footprint (macOS) or PSS (Linux) counts the
// process's own memory. docker stats reports the container's cgroup usage, closer to RSS.
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { platform } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const RUNS = Number(arg('runs', 3));
const REQUESTS = Number(arg('requests', 9000));
const CONCURRENCY = Number(arg('concurrency', 20));
const PORT = Number(arg('port', 8199));
const startScript = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts.start;
const NODE_FLAGS = arg(
  'node-flags',
  startScript.match(/node (.*?) server\/server\.mjs/)[1].replace(/--env-file\S*/g, ''),
)
  .split(/\s+/)
  .filter(Boolean);

// Realistic mix: every built file except precompressed copies, plus client routes.
const files = [];
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (!/\.(br|gz)$/.test(f) && !f.startsWith('.'))
      files.push('/' + path.relative(DIST, p).split(path.sep).join('/'));
  }
};
walk(DIST);
const URLS = [...files, '/', '/salle/espace', '/oeuvre/philae', '/collection', '/visite/express', '/memoire'];

const MiB = (b) => b / 1048576;
function memory(pid) {
  const rss = Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).trim()) * 1024;
  let own = null;
  if (platform() === 'darwin') {
    const txt = execFileSync('footprint', ['-f', 'bytes', '--noCategories', '-p', String(pid)], { encoding: 'utf8' });
    own = Number(txt.match(/Footprint:\s*(\d+)\s*B/i)?.[1]);
  } else if (platform() === 'linux') {
    own = Number(readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8').match(/^Pss:\s+(\d+)/m)[1]) * 1024;
  }
  return { rss, own };
}

async function waitReady() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/healthz`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('serveur non démarré');
}

async function load(n) {
  let i = 0;
  let bytes = 0;
  const worker = async () => {
    while (i < n) {
      const url = URLS[i++ % URLS.length];
      const headers = { 'Accept-Encoding': 'br, gzip' };
      if (url.endsWith('.mp3')) headers.Range = 'bytes=0-65535';
      const res = await fetch(`http://127.0.0.1:${PORT}${url}`, { headers });
      bytes += (await res.arrayBuffer()).byteLength;
      if (res.status >= 400) throw new Error(`${url} → ${res.status}`);
    }
  };
  const t0 = performance.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return { ms: performance.now() - t0, bytes };
}

const rows = [];
for (let r = 0; r < RUNS; r++) {
  const child = spawn(process.execPath, [...NODE_FLAGS, 'server/server.mjs', '--root=dist'], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'production', PORT: String(PORT), RATE_LIMIT: '100000000' },
    stdio: 'ignore',
  });
  try {
    await waitReady();
    await new Promise((res) => setTimeout(res, 500));
    const idle = memory(child.pid);
    const { ms, bytes } = await load(REQUESTS);
    await new Promise((res) => setTimeout(res, 1000));
    rows.push({ idle, after: memory(child.pid), ms, bytes });
  } finally {
    child.kill();
  }
}

const med = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const show = (xs) =>
  `${MiB(med(xs)).toFixed(2)} (${MiB(Math.min(...xs)).toFixed(2)} à ${MiB(Math.max(...xs)).toFixed(2)})`;
console.log(
  `node ${NODE_FLAGS.join(' ')} · ${RUNS} exécutions · ${REQUESTS} requêtes, ${CONCURRENCY} en parallèle · ${URLS.length} adresses`,
);
console.log(
  `au repos      : RSS ${show(rows.map((r) => r.idle.rss))} Mo · empreinte ${show(rows.map((r) => r.idle.own))} Mo`,
);
console.log(
  `après charge  : RSS ${show(rows.map((r) => r.after.rss))} Mo · empreinte ${show(rows.map((r) => r.after.own))} Mo`,
);
console.log(
  `débit : ${Math.round(REQUESTS / (med(rows.map((r) => r.ms)) / 1000))} requêtes/s, ${(med(rows.map((r) => r.bytes)) / 1048576).toFixed(1)} Mo envoyés par exécution`,
);
