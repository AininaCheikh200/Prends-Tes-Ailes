// Choosing a French voice. Pure functions (no DOM), unit-tested in test/voices.test.mjs.
//
// Why this matters: if no voice is set on an utterance, Chrome on macOS (and others) reads with the
// system DEFAULT voice, often English, whatever `lang` says. So the player must always set a French
// voice, and refuse to read when the device has none, instead of reading French with an English accent.

/** French in every spelling browsers use: "fr-FR", "fr_FR" (Android), "fr", "FR-ca"... */
export const isFrench = (lang) => /^fr([-_]|$)/i.test(String(lang ?? ''));

// Standard French voices of each system, best first. Character voices (Eddy, Grandma...) only as a fallback.
const PREFERRED = ['Thomas', 'Amélie', 'Audrey', 'Aurélie', 'Google français', 'Microsoft Denise', 'Microsoft Henri'];

/** Best French voice, or null if the device has none. France-French is preferred over other variants. */
export function pickFrenchVoice(voices) {
  const fr = voices.filter((v) => isFrench(v.lang));
  if (!fr.length) return null;
  const isFrance = (v) => /^fr[-_]fr$/i.test(v.lang);
  for (const pool of [fr.filter(isFrance), fr]) {
    const named = PREFERRED.map((n) => pool.find((v) => v.name.startsWith(n))).find(Boolean);
    if (named) return named;
  }
  return fr.find((v) => isFrance(v) && v.localService) ?? fr.find(isFrance) ?? fr.find((v) => v.localService) ?? fr[0];
}
