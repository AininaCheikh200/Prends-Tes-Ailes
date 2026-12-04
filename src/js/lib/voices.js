// Choosing a French voice. Pure functions (no DOM), unit-tested in test/voices.test.mjs.
//
// Why this matters: if no voice is set on an utterance, Chrome on macOS (and others) reads with the
// system DEFAULT voice, often English, whatever `lang` says. So the player must always set a French
// voice, and refuse to read when the device has none, instead of reading French with an English accent.
//
// Chrome's own voice comes first. Measured on 4 December 2026 in a Chrome on macOS that had been open
// for more than two days: Thomas, Amélie and Samantha all came out as Samantha (English), with the
// same duration to 30 ms, while « Google français » really spoke French. The page cannot hear which
// voice plays, so it prefers the one that worked. It is an online voice: the player falls back to the
// device voices when it fails (see `failed` in player.js), and the privacy page says so.

/** French in every spelling browsers use: "fr-FR", "fr_FR" (Android), "fr", "FR-ca"... */
export const isFrench = (lang) => /^fr([-_]|$)/i.test(String(lang ?? ''));

// Best first: Chrome's own French voice, then the standard French voices of each system.
// Character voices (Eddy, Grandma...) only as a fallback.
const PREFERRED = ['Google français', 'Thomas', 'Amélie', 'Audrey', 'Aurélie', 'Microsoft Denise', 'Microsoft Henri'];

/**
 * Best French voice, or null if the device has none. France-French is preferred over other variants.
 * `failed` holds the voiceURIs that already failed in this session: they are skipped.
 */
export function pickFrenchVoice(voices, failed = new Set()) {
  const fr = voices.filter((v) => isFrench(v.lang) && !failed.has(v.voiceURI));
  if (!fr.length) return null;
  const isFrance = (v) => /^fr[-_]fr$/i.test(v.lang);
  for (const pool of [fr.filter(isFrance), fr]) {
    const named = PREFERRED.map((n) => pool.find((v) => v.name.startsWith(n))).find(Boolean);
    if (named) return named;
  }
  return fr.find((v) => isFrance(v) && v.localService) ?? fr.find(isFrance) ?? fr.find((v) => v.localService) ?? fr[0];
}
