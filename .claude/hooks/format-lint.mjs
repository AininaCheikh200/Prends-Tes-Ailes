// PostToolUse hook (Edit|Write): formats the edited file with the project's Prettier and,
// for JavaScript, applies `eslint --fix`. Remaining ESLint errors (or a Prettier syntax
// error) are sent back to Claude as a blocking reason so they are fixed in the same turn.
// Silent when everything is clean. Uses the local node_modules binaries (no npx startup).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
let input = '';
for await (const chunk of process.stdin) input += chunk;

let file;
try {
  const data = JSON.parse(input);
  file = data.tool_response?.filePath ?? data.tool_input?.file_path;
} catch {
  process.exit(0);
}
if (!file) process.exit(0);
file = path.resolve(root, file);
const rel = path.relative(root, file);
if (rel.startsWith('..') || path.isAbsolute(rel) || !existsSync(file)) process.exit(0); // outside the project
if (/^(node_modules|dist|\.git)(\/|$)/.test(rel)) process.exit(0);

const bin = (name) => path.join(root, 'node_modules', '.bin', name);
const run = (name, args) => {
  try {
    execFileSync(bin(name), args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return '';
  } catch (err) {
    return `${err.stdout ?? ''}${err.stderr ?? ''}`.trim() || String(err.message);
  }
};

const problems = [];
if (existsSync(bin('prettier'))) {
  const out = run('prettier', ['--write', '--ignore-unknown', '--log-level', 'warn', file]);
  if (out) problems.push(`Prettier (${rel}):\n${out}`);
}
if (/\.(m?js)$/.test(file) && existsSync(bin('eslint'))) {
  const out = run('eslint', ['--fix', '--no-warn-ignored', file]);
  if (out) problems.push(`ESLint (${rel}):\n${out}`);
}

if (problems.length) {
  process.stdout.write(
    JSON.stringify({ decision: 'block', reason: `${problems.join('\n\n')}\n\nCorrige ces erreurs dans ${rel}.` }),
  );
}
process.exit(0);
