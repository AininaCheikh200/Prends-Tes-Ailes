# Architecture

Diagrammes générés localement par `npm run diagrams` (`scripts/diagrams.mjs` + mermaid-cli). Sources dans `docs/diagrams/*.mmd`.

## Vue d'ensemble

Du code source à l'onglet du navigateur, avec le budget mémoire de chaque partie.

![Vue d'ensemble de l'architecture](diagrams/architecture.svg)

## Graphe des modules

Généré automatiquement à partir des `import` réels de `src/js` : flèche pleine = import statique (chargé avec son parent), flèche pointillée = `import()` (chargé à l'ouverture de la page). Au démarrage, le navigateur charge `app.js`, `lib/nav-log.js` et la page de l'adresse ouverte (avec ses modules), rien de plus.

![Graphe des modules JavaScript](diagrams/modules.svg)

`lib/paginated-list.js` et `lib/picture.js` ne sont importés par aucune page pour l'instant : ils sont prêts pour le sujet et ne sont téléchargés par personne tant qu'aucune page ne les importe.

## Cycle de vie d'une navigation

Ce que fait le routeur (`src/js/app.js`) à chaque clic sur un lien interne, et où la page précédente est libérée.

![Cycle de vie d'une navigation](diagrams/navigation.svg)

## Traitement d'une requête par le serveur

L'ordre exact des vérifications de `server/server.mjs`.

![Traitement d'une requête](diagrams/serveur.svg)

## Mettre à jour

Après l'ajout d'une page ou d'un module :

```bash
npm run diagrams
```

Le graphe des modules est régénéré à partir du code. Les trois autres diagrammes sont écrits à la main dans `docs/diagrams/` : les modifier si le routeur ou le serveur change.
