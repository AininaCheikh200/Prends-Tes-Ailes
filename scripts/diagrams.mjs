// Generates the architecture diagrams of docs/diagrams/ locally (no network, no service).
//   npm run diagrams
// 1. Writes docs/diagrams/modules.mmd from the real import statements of src/js:
//    solid arrow = static import (loaded with its parent), dashed arrow = import() (loaded on demand).
// 2. Renders every docs/diagrams/*.mmd to .svg with mermaid-cli (`mmdc`, installed globally:
//    npm i -g @mermaid-js/mermaid-cli). It is not a project dependency: it bundles a browser.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src/js');
const OUT = path.join(ROOT, 'docs/diagrams');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
  });
}

const files = walk(SRC).sort();
const id = (file) => path.relative(SRC, file).replace(/[^a-zA-Z0-9]/g, '_');
const label = (file) => path.relative(SRC, file);
const edges = [];
for (const file of files) {
  const code = readFileSync(file, 'utf8');
  for (const m of code.matchAll(/^\s*import\s[^'"]*?from\s+['"](\.[^'"]+)['"]/gm)) {
    edges.push([file, path.resolve(path.dirname(file), m[1]), 'static']);
  }
  for (const m of code.matchAll(/import\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
    edges.push([file, path.resolve(path.dirname(file), m[1]), 'dynamic']);
  }
}

const groups = [
  ['shell', 'Coquille (chargée au démarrage)', (f) => label(f) === 'app.js'],
  ['pages', "Pages (une par route, chargée à l'ouverture)", (f) => label(f).startsWith('pages/')],
  ['lib', 'Bibliothèque partagée', (f) => label(f).startsWith('lib/')],
  ['data', 'Données mesurées', (f) => label(f).startsWith('data/')],
];
const used = new Set(edges.flatMap(([a, b]) => [a, b]));
const lines = [
  '%% Généré par scripts/diagrams.mjs à partir des imports réels de src/js. Ne pas modifier à la main.',
  'flowchart LR',
];
for (const [gid, title, test] of groups) {
  const members = files.filter((f) => test(f) && used.has(f));
  if (!members.length) continue;
  lines.push(`  subgraph ${gid}["${title}"]`, '    direction TB');
  for (const f of members) lines.push(`    ${id(f)}["${label(f)}"]`);
  lines.push('  end');
}
for (const [from, to, kind] of edges) {
  lines.push(`  ${id(from)} ${kind === 'dynamic' ? '-. "import()" .->' : '-->'} ${id(to)}`);
}
const unused = files.filter((f) => !used.has(f)).map(label);
if (unused.length)
  lines.push(`  %% Modules importés par aucun autre (bibliothèques prêtes pour le sujet) : ${unused.join(', ')}`);
writeFileSync(path.join(OUT, 'modules.mmd'), lines.join('\n') + '\n');
console.log(
  `modules.mmd : ${files.length} modules, ${edges.filter((e) => e[2] === 'static').length} imports statiques, ${edges.filter((e) => e[2] === 'dynamic').length} import() dynamiques`,
);
if (unused.length) console.log(`  non importés (prêts pour le sujet) : ${unused.join(', ')}`);

const config = path.join(OUT, 'mermaid.config.json');
for (const name of readdirSync(OUT)
  .filter((n) => n.endsWith('.mmd'))
  .sort()) {
  const input = path.join(OUT, name);
  const output = input.replace(/\.mmd$/, '.svg');
  try {
    execFileSync('mmdc', ['-i', input, '-o', output, '-c', config, '-b', 'white', '-q'], { stdio: 'pipe' });
    console.log(`${name} -> ${path.basename(output)}`);
  } catch (err) {
    const msg =
      err.code === 'ENOENT' ? 'mmdc introuvable : npm i -g @mermaid-js/mermaid-cli' : String(err.stderr || err.message);
    console.error(`${name} : échec du rendu\n${msg}`);
    process.exitCode = 1;
  }
}
