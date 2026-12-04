// Museum voice: turns each exhibit text into an MP3 with ElevenLabs, once, on the team's machine.
//
//   npm run voix                 generate what changed (unchanged texts are not sent again)
//   npm run voix -- --voices     list the voices of the account, to choose ELEVENLABS_VOICE_ID
//   npm run voix -- --only=philae,crispr   only these exhibits (try one before spending credits)
//
// Reads ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID from .env (git-ignored). The key is sent only to
// api.elevenlabs.io and is never printed. Writes src/audio/<id>.mp3 and src/data/voix.json:
//   { voix, modele, oeuvres: { <id>: { h: fingerprint, l: text length, d: duration s, s: [sentence starts s] } } }
// The site never calls ElevenLabs: visitors play these files from the site itself.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { oeuvres } from '../content/musee.mjs';
import { trackText } from '../src/js/lib/track-text.js';
import { MODEL, cleanSecret, describeKey, sentenceStarts, trackHash } from './lib/voix.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO = path.join(ROOT, 'src/audio');
const MANIFEST = path.join(ROOT, 'src/data/voix.json');
const API = 'https://api.elevenlabs.io';
const FORMAT = 'mp3_44100_64';

const args = process.argv.slice(2);
const only = args
  .find((a) => a.startsWith('--only='))
  ?.slice(7)
  .split(',')
  .filter(Boolean);

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  // no .env: the variables may come from the environment
}
const key = cleanSecret(process.env.ELEVENLABS_API_KEY);
const voice = cleanSecret(process.env.ELEVENLABS_VOICE_ID);
if (!key) {
  console.error('Ajoutez ELEVENLABS_API_KEY=… dans le fichier .env à la racine du projet (il n’est pas versionné).');
  process.exit(1);
}

/** fetch() that explains a network failure in French instead of crashing. */
async function call(url, options) {
  try {
    return await fetch(url, options);
  } catch (err) {
    console.error(
      `Impossible de joindre api.elevenlabs.io (${err.cause?.code ?? err.message}). Vérifiez la connexion Internet, puis relancez.`,
    );
    process.exit(1);
  }
}

/** Message of an API error, without anything from the request (never the key). */
async function apiError(res) {
  const body = await res.text();
  let detail = body.slice(0, 300);
  try {
    const j = JSON.parse(body);
    detail = j.detail?.message ?? j.detail?.status ?? (typeof j.detail === 'string' ? j.detail : detail);
  } catch {}
  let msg = `ElevenLabs a répondu ${res.status} : ${detail}`;
  // Describe the key without showing it: enough to spot a truncated or wrong paste.
  if (res.status === 401)
    msg += `\n${describeKey(key)}\nRecopiez-la depuis elevenlabs.io (Developers › API Keys) ; elle doit avoir les droits « Text to Speech » et « Voices » (lecture).`;
  return msg;
}

if (args.includes('--voices')) {
  const res = await call(`${API}/v2/voices?page_size=100`, { headers: { 'xi-api-key': key } });
  if (!res.ok) {
    console.error(await apiError(res));
    process.exit(1);
  }
  const { voices = [] } = await res.json();
  const french = (v) =>
    /fr|french|fran/i.test(`${v.labels?.language ?? ''} ${v.labels?.accent ?? ''}`) ||
    (v.verified_languages ?? []).some((l) => l.language === 'fr');
  voices.sort((a, b) => french(b) - french(a) || a.name.localeCompare(b.name));
  for (const v of voices) {
    const l = v.labels ?? {};
    console.log(
      `${french(v) ? 'FR ' : '   '}${v.name.padEnd(28)} ${v.voice_id}  ${[l.gender, l.age, l.accent, l.language].filter(Boolean).join(', ')}`,
    );
  }
  console.log('\nCopiez l’identifiant choisi dans .env : ELEVENLABS_VOICE_ID=…');
  process.exit(0);
}

if (!voice) {
  console.error('Ajoutez ELEVENLABS_VOICE_ID=… dans .env (npm run voix -- --voices liste les voix du compte).');
  process.exit(1);
}

mkdirSync(AUDIO, { recursive: true });
const previous = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { oeuvres: {} };
const manifest = { voix: voice, modele: MODEL, oeuvres: {} };
const known = new Set(oeuvres.map((o) => o.id));
// Keep the entries still valid; drop exhibits that no longer exist.
for (const [id, e] of Object.entries(previous.oeuvres ?? {})) if (known.has(id)) manifest.oeuvres[id] = e;
for (const f of readdirSync(AUDIO)) {
  if (f.endsWith('.mp3') && !known.has(f.slice(0, -4))) rmSync(path.join(AUDIO, f));
}
const save = () => {
  const sorted = Object.fromEntries(Object.entries(manifest.oeuvres).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(MANIFEST, JSON.stringify({ ...manifest, oeuvres: sorted }) + '\n');
};

let made = 0;
let unchanged = 0;
let chars = 0;
for (const o of oeuvres) {
  if (only && !only.includes(o.id)) continue;
  const text = trackText(o);
  const h = trackHash(text, voice, MODEL);
  if (manifest.oeuvres[o.id]?.h === h && existsSync(path.join(AUDIO, `${o.id}.mp3`))) {
    unchanged += 1;
    continue;
  }
  process.stdout.write(`${o.id} (${text.length} caractères)… `);
  const res = await call(
    `${API}/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=${FORMAT}`,
    {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: MODEL }),
    },
  );
  if (!res.ok) {
    console.error(`\n${await apiError(res)}`);
    save();
    process.exit(1);
  }
  const data = await res.json();
  const s = sentenceStarts(text, data.alignment).map((t) => Math.round(t * 1000) / 1000);
  const d = Math.round((data.alignment.character_end_times_seconds.at(-1) ?? 0) * 100) / 100;
  writeFileSync(path.join(AUDIO, `${o.id}.mp3`), Buffer.from(data.audio_base64, 'base64'));
  manifest.oeuvres[o.id] = { h, l: text.length, d, s };
  save(); // after each exhibit: an error later keeps what was already paid for
  made += 1;
  chars += text.length;
  console.log(`${d} s`);
}
save();
console.log(`\n${made} générée(s), ${unchanged} inchangée(s), ${chars} caractères envoyés à ElevenLabs.`);
