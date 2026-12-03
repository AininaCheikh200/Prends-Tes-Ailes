import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validate } from '../scripts/build-data.mjs';
import { oeuvres, salles, visites } from '../content/musee.mjs';

test('museum content passes every integrity rule', () => {
  assert.deepEqual(validate(), []);
});

test('real exhibits are 2006-2026, imagined ones 2027-2046 and never cite real people', () => {
  for (const o of oeuvres) {
    if (o.futur) {
      assert.ok(o.annee > 2026 && o.annee <= 2046, o.id);
      assert.equal(o.qui, undefined, `${o.id}: an imagined exhibit must not credit anyone`);
    } else {
      assert.ok(o.annee >= 2006 && o.annee <= 2026, o.id);
    }
  }
});

test('every room has real and imagined exhibits, and a single ephemeral exhibition exists', () => {
  for (const s of salles) {
    const inRoom = oeuvres.filter((o) => o.salle === s.id);
    assert.ok(
      inRoom.some((o) => !o.futur),
      `${s.id} has no real exhibit`,
    );
    assert.ok(
      inRoom.some((o) => o.futur),
      `${s.id} has no imagined exhibit`,
    );
  }
  assert.equal(visites.filter((v) => v.ephemere).length, 1);
});

test('generated data is in sync with content/musee.mjs', () => {
  const index = JSON.parse(readFileSync(new URL('../src/data/musee/index.json', import.meta.url), 'utf8'));
  assert.equal(index.oeuvres.length, oeuvres.length, 'run npm run data');
  assert.equal(index.salles.length, salles.length, 'run npm run data');
  const ephemere = index.visites.find((v) => v.ephemere);
  assert.deepEqual(
    ephemere.etapes.sort(),
    oeuvres
      .filter((o) => o.futur)
      .map((o) => o.id)
      .sort(),
  );
});
