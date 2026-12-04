// Production build: src/ -> dist/
// - JS: bundled with esbuild, tree-shaken, minified, one chunk per page (code splitting
//   follows the dynamic import() calls of the router), content-hashed file names.
// - CSS: minified, content-hashed.
// - Every text file is precompressed (Brotli + gzip) so the server never compresses at runtime.
import * as esbuild from 'esbuild';
import { rm, mkdir, readFile, writeFile, cp, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const TEXT = new Set(['.html', '.js', '.css', '.svg', '.json', '.txt', '.webmanifest']);

await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });

const common = {
  bundle: true,
  minify: true,
  metafile: true,
  legalComments: 'none',
  logLevel: 'warning',
  entryNames: '[name]-[hash]',
};

const js = await esbuild.build({
  ...common,
  entryPoints: [path.join(SRC, 'js/app.js')],
  outdir: path.join(DIST, 'js'),
  format: 'esm',
  splitting: true,
  chunkNames: 'chunks/[name]-[hash]',
  target: ['es2022'],
});
const css = await esbuild.build({
  ...common,
  entryPoints: [path.join(SRC, 'css/main.css')],
  outdir: path.join(DIST, 'css'),
  target: ['chrome100', 'firefox100', 'safari15'],
});

const outputFor = (meta, entry) => {
  const [file] =
    Object.entries(meta.outputs).find(([, o]) => o.entryPoint && path.resolve(ROOT, o.entryPoint) === entry) ?? [];
  if (!file) throw new Error(`no output for ${entry}`);
  return '/' + path.relative(DIST, path.resolve(ROOT, file)).split(path.sep).join('/');
};
const appJs = outputFor(js.metafile, path.join(SRC, 'js/app.js'));
const mainCss = outputFor(css.metafile, path.join(SRC, 'css/main.css'));

let html = await readFile(path.join(SRC, 'index.html'), 'utf8');
if (!html.includes('"/js/app.js"') || !html.includes('"/css/main.css"'))
  throw new Error('index.html references changed');
html = html.replace('"/js/app.js"', `"${appJs}"`).replace('"/css/main.css"', `"${mainCss}"`);
await writeFile(path.join(DIST, 'index.html'), html);

for (const f of ['favicon.svg', 'robots.txt', 'img', 'data', 'audio']) {
  if (existsSync(path.join(SRC, f))) await cp(path.join(SRC, f), path.join(DIST, f), { recursive: true });
}

async function* walk(dir) {
  for (const d of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) yield* walk(p);
    else yield p;
  }
}

const rows = [];
for await (const file of walk(DIST)) {
  const ext = path.extname(file);
  const raw = (await stat(file)).size;
  let br = null;
  let gz = null;
  // On Vercel the platform compresses responses itself: precompressed copies would only add files.
  if (TEXT.has(ext) && !process.env.VERCEL) {
    const buf = await readFile(file);
    const b = await brotli(buf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length },
    });
    const g = await gzip(buf, { level: 9 });
    if (b.length < raw) {
      await writeFile(file + '.br', b);
      br = b.length;
    }
    if (g.length < raw) {
      await writeFile(file + '.gz', g);
      gz = g.length;
    }
  }
  rows.push({ file: path.relative(DIST, file), raw, gz, br });
}

rows.sort((a, b) => a.file.localeCompare(b.file));
const kb = (n) => (n == null ? '-' : (n / 1024).toFixed(2)).padStart(8);
console.log(`\n${'fichier'.padEnd(44)}${'brut Ko'.padStart(8)}${'gzip Ko'.padStart(9)}${'br Ko'.padStart(9)}`);
for (const r of rows) console.log(`${r.file.padEnd(44)}${kb(r.raw)} ${kb(r.gz)} ${kb(r.br)}`);
const initial = rows.filter((r) => ['index.html', appJs.slice(1), mainCss.slice(1), 'favicon.svg'].includes(r.file));
const sum = (k) => initial.reduce((s, r) => s + (r[k] ?? r.raw), 0);
console.log(
  `\nChargement initial (HTML + app.js + CSS + favicon, hors chunk de page) : ${kb(sum('raw'))} Ko brut, ${kb(sum('br'))} Ko br\n`,
);
await writeFile(
  path.join(DIST, '..', 'docs', 'build-sizes.json'),
  JSON.stringify({ files: rows }, null, 2) + '\n',
).catch(() => {});
