// Reference measurements shown on the site. ONLY measured values go here, copied from
// docs/memoire.md with the same date and environment. Update both together after
// running `node scripts/measure-memory.mjs` (see scripts/measure.md).
// Measured on the full museum (11 routes per navigation cycle: rooms, exhibits, collection, tours...).
export const reference = {
  date: '4 décembre 2026',
  environment: 'Chrome 158 headless et Node 26.13.1 sur macOS 27.2.1 (Apple M5), serveur hors Docker',
  limit: 300,
  tab: {
    value: 54.75,
    target: 50,
    // Shown next to the target when the measured value is above it (docs/memoire.md, section 8).
    over: 'dépassé pendant l’écoute de la voix du musée',
    how: "empreinte du processus de l'onglet, pire valeur mesurée, voix du musée (MP3) en lecture pendant les navigations ; au-dessus de l'objectif interne, accepté (lecture audio de Chrome : ~2,6 Mo)",
  },
  server: { value: 62, target: 100, how: 'RSS du serveur (--lite-mode) après 9000 requêtes, pire de 3 exécutions' },
  // Leak test runs with the audioguide playing: tab footprint after 1 warm-up cycle, then after N more navigations.
  endurance: [
    { navigations: 240, before: 50.08, after: 54.75, nodes: [925, 926] },
    { navigations: 1200, before: 47.95, after: 48.39, nodes: [925, 925] },
  ],
};
