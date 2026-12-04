import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sentenceStarts, trackHash, MODEL } from '../scripts/lib/voix.mjs';

// Alignment as ElevenLabs returns it: one entry per character of the text sent.
const align = (text, step = 0.1) => ({
  characters: [...text],
  character_start_times_seconds: [...text].map((_, i) => +(i * step).toFixed(3)),
  character_end_times_seconds: [...text].map((_, i) => +((i + 1) * step).toFixed(3)),
});

test('sentenceStarts: time of the first character of each sentence', () => {
  assert.deepEqual(sentenceStarts('Un. Deux.', align('Un. Deux.')), [0, 0.4]);
});

test('sentenceStarts: refuses an alignment that does not match the text (no wrong captions)', () => {
  assert.throws(() => sentenceStarts('Un. Deux.', align('Un. Trois.')), /alignement/);
});

test('sentenceStarts: one start per sentence of the player, in order', () => {
  const text = 'Se poser sur une comète. En 2014. Agence spatiale européenne, mission Rosetta.';
  const s = sentenceStarts(text, align(text));
  assert.equal(s.length, 3);
  assert.ok(s[0] < s[1] && s[1] < s[2]);
});

test('trackHash: 12 characters, stable, changes with the voice or the text', () => {
  const h = trackHash('Un.', 'voixA', MODEL);
  assert.match(h, /^[0-9a-f]{12}$/);
  assert.equal(h, trackHash('Un.', 'voixA', MODEL));
  assert.notEqual(h, trackHash('Un.', 'voixB', MODEL));
  assert.notEqual(h, trackHash('Deux.', 'voixA', MODEL));
  assert.equal(MODEL, 'eleven_multilingual_v2');
});

import { manifestProblems } from '../scripts/lib/voix.mjs';
import { sentences, trackText } from '../src/js/lib/track-text.js';
import { existsSync, readFileSync } from 'node:fs';
import { oeuvres } from '../content/musee.mjs';

const o = { id: 'philae', titre: 'Philae', annee: 2014, texte: 'Un atterrisseur.' };
const entry = (ex, voix = 'v') => ({
  h: trackHash(trackText(ex), voix, MODEL),
  l: trackText(ex).length,
  d: 2,
  s: sentences(trackText(ex)).map((_, i) => i * 0.5),
});

test('manifestProblems: up-to-date manifest has no problem', () => {
  const m = { voix: 'v', modele: MODEL, oeuvres: { philae: entry(o) } };
  assert.deepEqual(
    manifestProblems(m, [o], () => true),
    [],
  );
});

test('manifestProblems: a text edited without npm run voix is reported with the exhibit id', () => {
  const m = { voix: 'v', modele: MODEL, oeuvres: { philae: entry({ ...o, texte: 'Ancien texte.' }) } };
  const p = manifestProblems(m, [o], () => true);
  assert.equal(p.length, 1);
  assert.match(p[0], /philae/);
  assert.match(p[0], /npm run voix/);
});

test('manifestProblems: missing MP3 or unknown exhibit is reported', () => {
  const m = { voix: 'v', modele: MODEL, oeuvres: { philae: entry(o), disparue: entry(o) } };
  const p = manifestProblems(m, [o], (id) => id !== 'philae');
  assert.ok(p.some((x) => /philae/.test(x) && /mp3/i.test(x)));
  assert.ok(p.some((x) => /disparue/.test(x)));
});

test('the committed museum voice matches the current exhibit texts', () => {
  const file = new URL('../src/data/voix.json', import.meta.url);
  if (!existsSync(file)) return; // no museum voice generated yet: the player uses the browser voice
  const m = JSON.parse(readFileSync(file, 'utf8'));
  const has = (id) => existsSync(new URL(`../src/audio/${id}.mp3`, import.meta.url));
  assert.deepEqual(manifestProblems(m, oeuvres, has), []);
});

test('manifestProblems: sentence times that no longer match the splitter are reported', () => {
  const e = entry(o);
  const m = { voix: 'v', modele: MODEL, oeuvres: { philae: { ...e, s: [0, 1, 2, 3, 4, 5, 6] } } };
  const p = manifestProblems(m, [o], () => true);
  assert.equal(p.length, 1);
  assert.match(p[0], /philae/);
});

import { cleanSecret } from '../scripts/lib/voix.mjs';

test('cleanSecret: removes what a terminal paste can add around a key', () => {
  assert.equal(cleanSecret('\x1b[200~sk_abc123\x1b[201~'), 'sk_abc123'); // bracketed paste
  assert.equal(cleanSecret('  "sk_abc123"\r\n'), 'sk_abc123'); // quotes, line break
  assert.equal(cleanSecret("'sk_abc123'"), 'sk_abc123');
  assert.equal(cleanSecret('sk_abc123'), 'sk_abc123'); // a clean key is unchanged
  assert.equal(cleanSecret(undefined), '');
});

import { describeKey } from '../scripts/lib/voix.mjs';

test('describeKey: says the length and spots a key pasted several times, never shows it', () => {
  const one = `sk_${'a1'.repeat(24)}`;
  assert.match(describeKey(one), /51 caractères/);
  assert.doesNotMatch(describeKey(one), /plusieurs fois/);
  assert.match(describeKey(one.repeat(3)), /153 caractères.*collée 3 fois/s);
  assert.ok(!describeKey(one.repeat(3)).includes('a1a1'));
});
