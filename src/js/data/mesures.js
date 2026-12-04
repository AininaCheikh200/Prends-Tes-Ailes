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
    // Shown under "Comment lire ces chiffres" on /memoire: what the figure is, and why a live reading differs.
    what: "«&nbsp;Empreinte mémoire&nbsp;» du processus de l'onglet&nbsp;: la colonne du même nom dans le Gestionnaire de tâches de Chrome, «&nbsp;Mémoire&nbsp;» dans le Moniteur d'activité de macOS. Pire valeur de 3 exécutions, après 240 navigations avec la voix du musée en lecture&nbsp;: un plafond, pas une valeur typique.",
    yours:
      "Il montre l'empreinte de votre onglet à cet instant, dans votre Chrome (fenêtre visible, version, extensions). Elle change de quelques Mo selon la page, le son et l'exécution&nbsp;: un relevé ponctuel sous la valeur de référence est normal.",
  },
  server: {
    value: 62,
    target: 100,
    what: "RSS (mémoire résidente) du processus Node.js lancé avec <code>--lite-mode</code>, après 9000 requêtes, pire de 3 exécutions. La RSS compte aussi les pages partagées avec le système (bibliothèques)&nbsp;: c'est un majorant.",
  },
  // Leak test runs with the audioguide playing: tab footprint after 1 warm-up cycle, then after N more navigations.
  endurance: [
    { navigations: 240, before: 50.08, after: 54.75, nodes: [925, 926] },
    { navigations: 1200, before: 47.95, after: 48.39, nodes: [925, 925] },
  ],
};
