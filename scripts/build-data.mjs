// Generates the museum data served to the browser from content/musee.mjs (single source).
//   npm run data        (also run by npm run build)
// Output, so that each page downloads only what it shows:
//   src/data/musee/index.json          rooms + one-line summary of every exhibit + tours (small)
//   src/data/musee/salles/<room>.json  full texts of one room, loaded when that room or exhibit is opened
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { salles, oeuvres, visites } from '../content/musee.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/musee');

export function validate() {
  const errors = [];
  const roomIds = new Set(salles.map((s) => s.id));
  const ids = new Set();
  for (const o of oeuvres) {
    if (ids.has(o.id)) errors.push(`identifiant en double : ${o.id}`);
    ids.add(o.id);
    if (!/^[a-z0-9-]+$/.test(o.id)) errors.push(`identifiant invalide : ${o.id}`);
    if (!roomIds.has(o.salle)) errors.push(`${o.id} : salle inconnue ${o.salle}`);
    if (o.annee < 2006 || o.annee > 2046) errors.push(`${o.id} : année hors 2006-2046`);
    if (Boolean(o.futur) !== o.annee > 2026)
      errors.push(`${o.id} : futur doit valoir true si et seulement si l'année > 2026`);
    if (!o.futur && !o.qui) errors.push(`${o.id} : une œuvre réelle doit citer qui l'a réalisée`);
    for (const k of ['titre', 'resume', 'texte']) if (!o[k]) errors.push(`${o.id} : champ ${k} manquant`);
  }
  for (const v of visites) {
    if (v.etapes === 'futur') continue;
    for (const e of v.etapes) if (!ids.has(e)) errors.push(`visite ${v.id} : œuvre inconnue ${e}`);
  }
  return errors;
}

const byYear = (a, b) => a.annee - b.annee;

export async function buildData() {
  const errors = validate();
  if (errors.length) throw new Error(`Contenu du musée invalide :\n- ${errors.join('\n- ')}`);

  const sorted = [...oeuvres].sort(byYear);
  const index = {
    salles: salles.map((s) => ({
      ...s,
      total: oeuvres.filter((o) => o.salle === s.id).length,
      futurs: oeuvres.filter((o) => o.salle === s.id && o.futur).length,
    })),
    oeuvres: sorted.map(({ id, titre, annee, salle, futur, resume }) => ({
      id,
      titre,
      annee,
      salle,
      futur: Boolean(futur),
      resume,
    })),
    visites: visites.map((v) => ({
      ...v,
      ephemere: Boolean(v.ephemere),
      etapes: v.etapes === 'futur' ? sorted.filter((o) => o.futur).map((o) => o.id) : v.etapes,
    })),
  };

  await rm(OUT, { recursive: true, force: true });
  await mkdir(path.join(OUT, 'salles'), { recursive: true });
  await writeFile(path.join(OUT, 'index.json'), JSON.stringify(index));
  for (const s of salles) {
    const room = {
      id: s.id,
      oeuvres: sorted.filter((o) => o.salle === s.id).map((o) => ({ ...o, futur: Boolean(o.futur) })),
    };
    await writeFile(path.join(OUT, 'salles', `${s.id}.json`), JSON.stringify(room));
  }
  return {
    salles: salles.length,
    oeuvres: oeuvres.length,
    futurs: oeuvres.filter((o) => o.futur).length,
    visites: visites.length,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await buildData();
  console.log(
    `musée : ${r.salles} salles, ${r.oeuvres} œuvres (${r.futurs} imaginées), ${r.visites} visites -> src/data/musee/`,
  );
}
