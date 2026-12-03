// Optimizes every image in assets/ into responsive AVIF + WebP files in src/img/.
//
//   npm run optimize-images                 # assets/ -> src/img/
//   node scripts/optimize-images.mjs --in=assets --out=src/img --force
//
// For each source image it:
//   - applies EXIF rotation and strips metadata (GPS, camera...),
//   - resizes to each target width that is <= the original (never upscales),
//   - writes <name>-<width>.avif and <name>-<width>.webp,
//   - records intrinsic width/height so pages can reserve space (no layout shift).
// Optional per-image settings in assets/images.json:
//   { "hero.jpg": { "widths": [640, 1280], "sizes": "(min-width: 64rem) 64rem, 100vw" } }
// Output: src/img/images.js exports one named object per image (unused images are
// tree-shaken out of the bundle), consumed by src/js/lib/picture.js.
// SVG files are copied unchanged. GIF sources are rejected: convert them to a short video.
import sharp from 'sharp';
import { readdir, mkdir, stat, writeFile, readFile, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? def;
const IN = path.resolve(ROOT, arg('in', 'assets'));
const OUT = path.resolve(ROOT, arg('out', 'src/img'));
const FORCE = process.argv.includes('--force');
const DEFAULT_WIDTHS = [480, 960, 1440];
const DEFAULT_SIZES = '(min-width: 64rem) 62rem, calc(100vw - 2rem)';
const RASTER = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.tif', '.tiff']);
const AVIF = { quality: 50, effort: 4 };
const WEBP = { quality: 74, effort: 5 };

// Keep peak memory low: one image at a time, libvips cache off.
sharp.cache(false);
sharp.concurrency(1);

const config = existsSync(path.join(IN, 'images.json'))
  ? JSON.parse(await readFile(path.join(IN, 'images.json'), 'utf8'))
  : {};
await mkdir(OUT, { recursive: true });

async function* walk(dir) {
  for (const d of await readdir(dir, { withFileTypes: true })) {
    if (d.name.startsWith('.')) continue;
    const p = path.join(dir, d.name);
    if (d.isDirectory()) yield* walk(p);
    else yield p;
  }
}

const ident = (s) => {
  const id = s.replace(/[^a-zA-Z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^[^a-zA-Z_]/, '_$&');
  return id.charAt(0).toLowerCase() + id.slice(1);
};
const kb = (n) => `${(n / 1024).toFixed(1)} Ko`;

const entries = [];
let before = 0;
let after = 0;
let count = 0;

if (!existsSync(IN)) {
  console.error(`Dossier introuvable : ${IN}`);
  process.exit(1);
}

for await (const file of walk(IN)) {
  const rel = path.relative(IN, file);
  const ext = path.extname(file).toLowerCase();
  if (ext === '.json' || ext === '.md') continue;
  if (ext === '.gif') {
    console.warn(`ignoré (GIF) : ${rel} -> convertissez-le en vidéo courte muette`);
    continue;
  }
  const base = rel
    .slice(0, -ext.length)
    .split(path.sep)
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');
  const srcSize = (await stat(file)).size;

  if (ext === '.svg') {
    await copyFile(file, path.join(OUT, `${base}.svg`));
    console.log(`svg copié : ${rel}`);
    continue;
  }
  if (!RASTER.has(ext)) {
    console.warn(`ignoré (format non géré) : ${rel}`);
    continue;
  }

  const meta = await sharp(file).metadata();
  const rotated = (meta.orientation ?? 1) >= 5;
  const ow = rotated ? meta.height : meta.width;
  const oh = rotated ? meta.width : meta.height;
  const opts = config[rel] ?? {};
  let widths = (opts.widths ?? DEFAULT_WIDTHS).filter((w) => w <= ow);
  if (widths.length === 0 || (widths.at(-1) < ow && widths.length < (opts.widths ?? DEFAULT_WIDTHS).length))
    widths.push(ow);
  widths = [...new Set(widths)].sort((a, b) => a - b);

  const srcMtime = (await stat(file)).mtimeMs;
  const out = { avif: [], webp: [] };
  let produced = 0;
  for (const w of widths) {
    for (const fmt of ['avif', 'webp']) {
      const name = `${base}-${w}.${fmt}`;
      const dest = path.join(OUT, name);
      if (!FORCE && existsSync(dest) && (await stat(dest)).mtimeMs >= srcMtime) {
        produced += (await stat(dest)).size;
      } else {
        const info = await sharp(file)
          .rotate()
          .resize({ width: w, withoutEnlargement: true })
          .toFormat(fmt, fmt === 'avif' ? AVIF : WEBP)
          .toFile(dest);
        produced += info.size;
      }
      out[fmt].push([`/img/${name}`, w]);
    }
  }
  const largest = widths.at(-1);
  entries.push({
    id: ident(base),
    width: largest,
    height: Math.round((oh * largest) / ow),
    sizes: opts.sizes ?? DEFAULT_SIZES,
    avif: out.avif,
    webp: out.webp,
  });
  before += srcSize;
  after += produced;
  count += 1;
  console.log(
    `${rel} (${ow}x${oh}, ${kb(srcSize)}) -> ${widths.join(', ')} px, ${kb(produced)} au total (AVIF + WebP)`,
  );
}

const js = [
  '// Generated by scripts/optimize-images.mjs. Do not edit by hand.',
  ...entries.map(
    (e) =>
      `export const ${e.id} = ${JSON.stringify({ width: e.width, height: e.height, sizes: e.sizes, avif: e.avif, webp: e.webp })};`,
  ),
  '',
].join('\n');
await writeFile(path.join(OUT, 'images.js'), js);

console.log(`\n${count} image(s) : ${kb(before)} en source -> ${kb(after)} générés (toutes tailles et formats).`);
console.log("Le navigateur ne télécharge qu'une seule variante par image, choisie selon la largeur d'affichage.");
