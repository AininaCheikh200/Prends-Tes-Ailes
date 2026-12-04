import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trackText, sentences } from '../src/js/lib/track-text.js';

test('trackText: real exhibit says its year', () => {
  assert.equal(
    trackText({ titre: 'Philae', annee: 2014, texte: 'Un atterrisseur.' }),
    'Philae. En 2014. Un atterrisseur.',
  );
});

test('trackText: imagined exhibit is announced as a memory of the future', () => {
  assert.equal(
    trackText({ titre: 'Mars', annee: 2040, futur: true, texte: 'Une ville.' }),
    'Mars. Souvenir du futur, imaginé, en 2040. Une ville.',
  );
});

test('trackText: author comes before the text', () => {
  assert.equal(trackText({ titre: 'A', annee: 2010, qui: 'Une équipe', texte: 'B.' }), 'A. En 2010. Une équipe. B.');
});

test('sentences: splits on . ! ? …', () => {
  assert.deepEqual(sentences('Un. Deux ! Trois ? Quatre…'), ['Un.', 'Deux !', 'Trois ?', 'Quatre…']);
});

test('sentences: a sentence over 220 characters is split on ; or :', () => {
  const long = `${'a'.repeat(150)}; ${'b'.repeat(150)}.`;
  assert.deepEqual(sentences(long), [`${'a'.repeat(150)};`, `${'b'.repeat(150)}.`]);
});
