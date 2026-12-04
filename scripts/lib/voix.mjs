// Pure helpers for the museum voice (scripts/generate-voice.mjs), unit-tested in test/voix.test.mjs.
import { createHash } from 'node:crypto';
import { sentences, trackText } from '../../src/js/lib/track-text.js';

/** ElevenLabs model: documented as the most stable for long-form narration. */
export const MODEL = 'eleven_multilingual_v2';

/** Fingerprint of what was spoken: a changed text, voice or model means the MP3 is out of date. */
export const trackHash = (text, voice, model) =>
  createHash('sha256').update(`${model}\n${voice}\n${text}`).digest('hex').slice(0, 12);

/**
 * Start time (s) of each sentence of `text`, as the player splits it, from the character alignment
 * returned by ElevenLabs. Throws if the alignment does not spell the text sent: better no file than
 * captions that do not match the voice.
 */
export function sentenceStarts(text, alignment) {
  if (alignment?.characters?.join('') !== text)
    throw new Error('alignement : les caractères ne recollent pas au texte');
  const times = alignment.character_start_times_seconds;
  let from = 0;
  return sentences(text).map((s) => {
    const at = text.indexOf(s, from);
    if (at < 0) throw new Error(`alignement : phrase introuvable « ${s.slice(0, 40)} »`);
    from = at + s.length;
    return times[at];
  });
}

/**
 * Everything that makes the museum voice wrong for the current texts (empty = up to date).
 * `hasMp3(id)` says whether src/audio/<id>.mp3 exists.
 */
export function manifestProblems(manifest, oeuvres, hasMp3) {
  const byId = new Map(oeuvres.map((o) => [o.id, o]));
  const out = [];
  for (const [id, e] of Object.entries(manifest.oeuvres ?? {})) {
    const o = byId.get(id);
    if (!o) {
      out.push(`${id} : œuvre inconnue dans voix.json (lancez npm run voix)`);
      continue;
    }
    const text = trackText(o);
    if (
      e.h !== trackHash(text, manifest.voix, manifest.modele) ||
      e.l !== text.length ||
      e.s?.length !== sentences(text).length
    )
      out.push(`${id} : le texte a changé depuis la voix enregistrée (lancez npm run voix)`);
    if (!hasMp3(id)) out.push(`${id} : fichier src/audio/${id}.mp3 manquant (lancez npm run voix)`);
  }
  return out;
}

/**
 * A key as pasted into a terminal or .env can carry invisible bracketed-paste codes, a line break or
 * quotes: ElevenLabs then answers 401. Returns the key without them.
 */
export const cleanSecret = (v) =>
  String(v ?? '')
    // eslint-disable-next-line no-control-regex -- removing terminal control codes is the point
    .replace(/\x1b\[20[01]~/g, '')
    // eslint-disable-next-line no-control-regex -- same
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .trim();

/** What a 401 can say about the key without showing it: its length, and a key pasted several times. */
export function describeKey(key) {
  const times = key.split('sk_').length - 1;
  let text = `Clé lue dans .env : ${key.length} caractères, commence par « sk_ » : ${key.startsWith('sk_') ? 'oui' : 'non'}.`;
  if (times > 1) text += `\nElle semble collée ${times} fois : relancez la saisie et collez-la une seule fois.`;
  return text;
}
