// Reference measurements shown on the site. ONLY measured values go here, copied from
// docs/memoire.md with the same date and environment. Update both together after
// running `node scripts/measure-memory.mjs` (see scripts/measure.md).
export const reference = {
  date: '3 décembre 2026',
  environment: 'Chrome 158 headless et Node 26.13.1 sur macOS 27.2.1 (Apple M5), serveur hors Docker',
  limit: 300,
  tab: {
    value: 42.74,
    target: 50,
    how: "empreinte du processus de l'onglet après 5000 navigations (pire valeur mesurée)",
  },
  server: { value: 62, target: 100, how: 'RSS du serveur (--lite-mode) après 9000 requêtes, pire de 3 exécutions' },
  // Leak test runs: tab process footprint after 1 warm-up cycle, then after N more navigations.
  endurance: [
    { navigations: 50, before: 35.7, after: 40.63, nodes: [454, 454] },
    { navigations: 500, before: 35.86, after: 41.86, nodes: [454, 454] },
    { navigations: 1500, before: 35.66, after: 40.78, nodes: [454, 454] },
    { navigations: 5000, before: 35.64, after: 42.74, nodes: [454, 454] },
  ],
};
