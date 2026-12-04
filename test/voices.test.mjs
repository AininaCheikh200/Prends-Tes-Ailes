import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isFrench, pickFrenchVoice } from '../src/js/lib/voices.js';

const v = (name, lang, localService = true) => ({ name, lang, localService, voiceURI: name });

test('French is recognised in every spelling browsers use', () => {
  for (const lang of ['fr-FR', 'fr_FR', 'fr', 'FR-ca', 'fr-BE', 'fr_CA']) assert.ok(isFrench(lang), lang);
  for (const lang of ['en-US', 'en_GB', 'fy-NL', 'frr', '', undefined]) assert.ok(!isFrench(lang), String(lang));
});

test('never picks an English voice, even when it is the system default', () => {
  assert.equal(pickFrenchVoice([v('Samantha', 'en-US'), v('Daniel', 'en-GB')]), null);
  assert.equal(pickFrenchVoice([v('Samantha', 'en-US'), v('Thomas', 'fr-FR')]).name, 'Thomas');
});

test('Android voices written fr_FR are accepted', () => {
  assert.equal(pickFrenchVoice([v('English', 'en_US'), v('Français', 'fr_FR')]).name, 'Français');
});

test('France-French standard voices are preferred over other variants and character voices', () => {
  const list = [
    v('Eddy (French (France))', 'fr-FR'),
    v('Amélie', 'fr-CA'),
    v('Thomas', 'fr-FR'),
    v('Grandma (French (France))', 'fr-FR'),
  ];
  assert.equal(pickFrenchVoice(list).name, 'Thomas');
  assert.equal(pickFrenchVoice([v('Amélie', 'fr-CA'), v('Eddy (French (France))', 'fr-FR')]).name, 'Amélie');
  assert.equal(pickFrenchVoice([v('Voix A', 'fr-CA'), v('Voix B', 'fr-FR', false)]).name, 'Voix B');
});

test("Chrome's own French voice comes first: Chrome may ignore the system voices (measured)", () => {
  const list = [v('Thomas', 'fr-FR'), v('Amélie', 'fr-CA'), v('Google français', 'fr-FR', false)];
  assert.equal(pickFrenchVoice(list).name, 'Google français');
});

test('a voice that failed is skipped, then the best device voice is used', () => {
  const list = [v('Thomas', 'fr-FR'), v('Google français', 'fr-FR', false), v('Samantha', 'en-US')];
  assert.equal(pickFrenchVoice(list, new Set(['Google français'])).name, 'Thomas');
  assert.equal(pickFrenchVoice(list, new Set(['Google français', 'Thomas'])), null);
});
