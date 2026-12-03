// Reference measurements shown on the site. ONLY measured values go here, copied from
// docs/memoire.md with the same date and environment. Update both together after
// running `node scripts/measure-memory.mjs` (see scripts/measure.md).
export const reference = {
  date: '2 décembre 2026',
  environment: 'Chrome 158 headless et Node 26.13.1 sur macOS 27.2.1 (Apple M5), serveur hors Docker',
  limit: 300,
  tab: { value: 38.45, target: 50, how: 'empreinte du processus de l\'onglet après 1500 navigations' },
  server: { value: 57, target: 100, how: 'RSS du serveur (--lite-mode) après 9000 requêtes' },
  // Leak test runs: tab process footprint after 1 warm-up cycle, then after N more cycles.
  endurance: [
    { navigations: 50, before: 31.67, after: 35.03, nodes: [127, 127] },
    { navigations: 500, before: 31.75, after: 38.0, nodes: [127, 127] },
    { navigations: 1500, before: 31.67, after: 38.45, nodes: [127, 127] },
  ],
};
