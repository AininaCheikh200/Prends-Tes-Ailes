// What the audioguide reads for one exhibit, and how it is split into sentences.
// Pure functions shared by the player (src/js/lib/player.js) and the voice generator
// (scripts/generate-voice.mjs): both must produce exactly the same text and sentences,
// or the museum voice's sentence times would not match the captions.

/** Text read aloud for one exhibit: it says whether the exhibit is real or imagined. */
export function trackText(o) {
  return `${o.titre}. ${o.futur ? `Souvenir du futur, imaginé, en ${o.annee}.` : `En ${o.annee}.`} ${o.qui ? `${o.qui}. ` : ''}${o.texte}`;
}

export function sentences(text) {
  const parts = String(text)
    .replace(/\s+/g, ' ')
    .trim()
    .match(/[^.!?…]+[.!?…]*[»"’)\]]*\s*/g);
  const out = [];
  for (const p of parts ?? [String(text)]) {
    const s = p.trim();
    if (!s) continue;
    // Very long sentences are split on ; or : so a single utterance stays short (Chrome cuts long ones).
    if (s.length > 220) out.push(...s.split(/(?<=[;:])\s+/).filter(Boolean));
    else out.push(s);
  }
  return out.length ? out : [String(text)];
}
