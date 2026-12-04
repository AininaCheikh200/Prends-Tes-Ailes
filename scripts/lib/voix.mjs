// Pure helpers for the museum voice (scripts/generate-voice.mjs), unit-tested in test/voix.test.mjs.
import { createHash } from 'node:crypto';
import { sentences } from '../../src/js/lib/track-text.js';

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
