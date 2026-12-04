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
