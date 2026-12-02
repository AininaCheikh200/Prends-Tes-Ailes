# Mémoire : défi « Prends tes ailes ! »

Contrainte : au plus **300 Mo** de mémoire pendant la visite, onglet du navigateur et serveur compris.
Objectifs internes : onglet Chrome < 50 Mo, serveur < 100 Mo de RSS, mémoire stable sur une longue session.

> **État du document (2 décembre 2026)** : le socle technique (routeur, serveur, build, outils de mesure) est terminé et mesuré.
> Les fonctionnalités du sujet national ne sont pas encore développées : toutes les mesures ci-dessous portent sur le socle
> et devront être refaites une fois le sujet implémenté (voir `scripts/measure.md`).

---

## 1. Techniques d'optimisation mémoire mises en œuvre

### Architecture

| Technique | Où | Pourquoi cela réduit la mémoire |
|---|---|---|
| HTML + CSS + JavaScript natif, aucun framework | tout `src/` | Pas de runtime de framework (ni DOM virtuel, ni arbre de composants, ni store) à garder en mémoire. |
| **Aucune dépendance d'exécution** | `package.json` | `npm ls --omit=dev` est vide. Les seuls outils (esbuild, sharp) servent au build et ne sont jamais envoyés au navigateur ni installés dans l'image Docker finale. |
| Un module par page, chargé par `import()` dynamique | `src/js/app.js` | Le code d'une page n'est téléchargé, analysé et compilé qu'à sa première ouverture. |
| Une seule page montée à la fois | `render()` dans `app.js` | `<main>` est vidé (`replaceChildren()`) à chaque navigation : les pages cachées ne restent pas dans le DOM. |
| Contrat de nettoyage par `AbortController` | `app.js` + chaque page | Chaque page reçoit un `signal` aborté quand on la quitte. Tous ses `addEventListener` passent `{ signal }`, et ses minuteurs s'arrêtent sur l'événement `abort`. |
| Garde contre les navigations concurrentes | `navId` dans `app.js` | Si l'utilisateur change de page pendant le chargement d'un module, l'ancienne page n'est jamais montée, donc aucun écouteur orphelin. |
| Un seul écouteur de clic délégué pour tous les liens | `app.js` | Évite un écouteur par `<a>` (mesuré : 2 écouteurs JS au total sur la page). |
| Références DOM locales à la page | `memoire.js` (`el`) | Les nœuds sont résolus une fois dans une variable locale, libérée avec la page. Aucune référence au niveau du module. |

### Build et transfert

| Technique | Où | Pourquoi |
|---|---|---|
| Bundling avec tree-shaking, minification et code splitting (esbuild) | `scripts/build.mjs` | Moins de code à analyser et compiler, donc moins de mémoire pour le bytecode et le code compilé. |
| Noms de fichiers à empreinte (`app-XXXXXXXX.js`) + `Cache-Control: immutable` | build + serveur | Les visites suivantes ne retéléchargent rien. |
| Précompression Brotli et gzip au build | `scripts/build.mjs` | Le serveur n'alloue jamais de tampons de compression par requête. |
| Une seule feuille CSS de 4,4 Ko, polices système | `src/css/main.css` | Aucun fichier de police à décoder et garder en mémoire, pas de framework CSS. |
| Icônes en SVG inline (logo, favicon SVG de 0,25 Ko) | `index.html` | Aucune bibliothèque d'icônes, aucune image matricielle décodée. |

### Images (prêtes pour le sujet)

| Technique | Où | Pourquoi |
|---|---|---|
| Redimensionnement aux largeurs d'affichage, sans jamais agrandir | `scripts/optimize-images.mjs` | La mémoire d'une image décodée vaut largeur × hauteur × 4 octets, quel que soit le format. Une image de 4000 px affichée à 640 px gaspille environ 39 fois cette mémoire. |
| AVIF puis WebP en repli, via `srcset` + `sizes` | `src/js/lib/picture.js` | Le navigateur télécharge une seule variante, adaptée à la largeur d'affichage. |
| `loading="lazy"` et `decoding="async"` | `picture.js` | Les images hors écran ne sont ni téléchargées ni décodées. Vérifié : 0 requête pour une image placée à 5000 px sous l'écran. |
| `width` / `height` explicites | `picture.js` | L'espace est réservé, donc aucun recalcul de mise en page au chargement. |
| Métadonnées supprimées (EXIF, GPS) | `optimize-images.mjs` | Fichiers plus petits et respect de la vie privée. |
| GIF refusés par le script | `optimize-images.mjs` | Un GIF animé garde toutes ses images décodées en mémoire. Remplacer par une vidéo courte muette (`preload="none"`, poster). |
| Manifeste d'images en ES module à exports nommés | `src/img/images.js` | Seules les images importées par une page entrent dans son chunk (tree-shaking). |
| sharp en mode économe (`cache(false)`, `concurrency(1)`) | `optimize-images.mjs` | Le script lui-même reste léger sur une machine modeste. |

### Données (prêtes pour le sujet)

| Technique | Où | Pourquoi |
|---|---|---|
| Requêtes paginées obligatoires (`?page=&size=`, taille plafonnée à 50) | `src/js/lib/api.js` | Le navigateur ne reçoit jamais une collection entière. |
| Cache LRU borné : 20 entrées, durée de vie de 60 s | `src/js/lib/bounded-cache.js` | Le cache ne peut pas grandir sur une longue session. Testé avec 10 000 insertions : la taille reste à 3. |
| Liste paginée : seule la page courante est dans le DOM | `src/js/lib/paginated-list.js` | Vérifié : 20 éléments dans le DOM pour 137 éléments de données. La requête en cours est annulée si l'utilisateur change de page. |

### Serveur

| Technique | Où | Pourquoi |
|---|---|---|
| Node.js sans framework (`node:http`) | `server/server.mjs` | Aucun module de framework chargé en mémoire. L'image Docker finale ne contient aucun `node_modules`. |
| Fichiers envoyés en flux (`createReadStream`, tampon de 16 Ko) | `server.mjs` | La mémoire par requête est bornée, quelle que soit la taille du fichier. |
| Aucun cache de contenu en mémoire | `server.mjs` | Le cache de pages du système d'exploitation suffit. |
| Rate limiter borné à 10 000 clés, balayage périodique | `server/rate-limit.mjs` | Un attaquant qui change d'IP ne fait pas grossir la Map. Testé avec 5000 IP pour 100 clés maximum : la Map reste à 100. |
| Délais `headersTimeout`, `requestTimeout`, `keepAliveTimeout` | `server.mjs` | Les connexions lentes ou inactives ne s'accumulent pas. |
| `--max-old-space-size=48` | Dockerfile, `npm start` | Plafond du tas V8 bien en dessous de la limite du conteneur. |
| **`--lite-mode`** | Dockerfile, `npm start` | Désactive les compilateurs optimisants de V8. Mesuré : RSS après 9000 requêtes de 93 Mo à 57 Mo (voir section 3). |
| Conteneur `mem_limit: 300m`, `memswap_limit: 300m`, `pids_limit: 64` | `docker-compose.yml` | La limite du défi est imposée par le système, pas seulement visée. |

### Outils de mesure intégrés

| Technique | Où | Pourquoi |
|---|---|---|
| En-têtes COOP + COEP : isolation cross-origin | `server.mjs` | Active `performance.measureUserAgentSpecificMemory()`, la mesure précise de la mémoire JS et DOM de la page. |
| Page `/memoire` : nœuds DOM, tas JS, octets transférés, modules chargés | `src/js/pages/memoire.js` | Le jury peut voir la mémoire de l'onglet en direct. La page arrête son minuteur quand on la quitte. |
| Script `scripts/measure-memory.mjs` (Chrome DevTools Protocol, sans dépendance) | `scripts/` | Mesure reproductible avec ramasse-miettes forcé, comparaison avant et après N cycles de navigation, empreinte du processus de rendu et RSS du serveur. |

---

## 2. Protocole de mesure

Les instructions pas à pas sont dans [`scripts/measure.md`](../scripts/measure.md). En résumé :

| Outil | Ce qu'il mesure | Comment |
|---|---|---|
| Gestionnaire de tâches de Chrome (`Maj+Échap` sous Windows/Linux, menu Fenêtre > Gestionnaire de tâches sous macOS) | Empreinte mémoire de l'onglet (chiffre de référence du défi) | Colonne « Empreinte mémoire » de la ligne de l'onglet, relevée après 10 s d'inactivité. |
| DevTools > Memory > Heap snapshot | Objets JS retenus, nœuds DOM détachés | Instantané avant et après 10 cycles. Vue « Comparison », filtre « Detached ». |
| DevTools > Performance monitor | Tas JS, nœuds DOM, écouteurs JS en continu | Cocher JS heap size, DOM Nodes, JS event listeners pendant les cycles. |
| Lighthouse (DevTools) | Performance, poids des ressources, bonnes pratiques | Mode navigation, appareil mobile, fenêtre de navigation privée. |
| `docker stats` | Mémoire du conteneur serveur | `docker stats nightshift-web-1`, colonne MEM USAGE / LIMIT. |
| `node scripts/measure-memory.mjs` | Tout ce qui précède, automatisé (sauf Lighthouse) | Voir `scripts/measure.md`. |

---

## 3. Mesures avant et après

Environnement des mesures réalisées le 2 décembre 2026 : Apple M5, macOS 27.2.1, Google Chrome 158.0.8127.88 **headless**,
Node.js 26.13.1, serveur lancé hors Docker. Chaque mesure a été faite une fois, sauf la ligne `--lite-mode` (3 répétitions, mêmes résultats à 1 Mo près).
Les cellules « à mesurer » n'ont pas encore été mesurées : ne pas les remplir sans mesure.

| Technique | Mesure initiale | Mesure finale | Gain | Notes |
|---|---|---|---|---|
| Code splitting par page (JS initial : app + accueil) | 10,31 Ko brut / 3,70 Ko br (un seul bundle) | 3,24 Ko brut / 1,50 Ko br | −69 % brut, −59 % br | Bundle unique construit avec la même version d'esbuild, sans `--splitting`. |
| Minification (JS initial) | 4,85 Ko (sources app.js + home.js) | 3,24 Ko | −33 % | Tailles brutes avant compression. |
| Précompression Brotli (chargement initial complet) | 8,15 Ko brut | 3,06 Ko br | −62 % | HTML, app.js, CSS et favicon, sans le chunk de page. Réduit le transfert, pas la mémoire du navigateur. |
| `--lite-mode` sur le serveur (RSS après 9000 requêtes, 20 en parallèle) | 92 à 93 Mo | 57 Mo | −36 Mo (−39 %) | Empreinte macOS de 57-58 Mo à 25-26 Mo. Coût : débit environ divisé par 2 (3000 requêtes en 612 ms au lieu de 289 ms en local). |
| `--max-semi-space-size=1` | 80 Mo (RSS après 3000 requêtes) | 91 Mo | **pire** | Testé puis **rejeté** : plus de cycles de ramasse-miettes sans gain. |
| `--jitless` | 80 Mo (RSS après 3000 requêtes) | 70 Mo | −10 Mo | Moins efficace que `--lite-mode` et plus lent : non retenu. |
| Nettoyage par `AbortController` (fuites sur 1500 navigations) | non mesuré sans la technique | Nœuds DOM 127 → 127, écouteurs 2 → 2, tas JS +31,5 Ko | aucune fuite détectée | La variante sans nettoyage n'a pas été construite pour comparer. |
| Images redimensionnées + AVIF/WebP | à mesurer avec les images du projet | à mesurer | à mesurer | Test sur une image générée de 2400×1600 (384,5 Ko JPEG) : 20,2 Ko AVIF / 29,3 Ko WebP à 640 px. |
| Pagination des listes | à mesurer avec les données du projet | à mesurer | à mesurer | Vérifié fonctionnellement : 20 éléments dans le DOM sur 137. |
| Lazy loading des images | à mesurer | à mesurer | à mesurer | Vérifié fonctionnellement : aucune requête pour une image hors écran. |

---

## 4. Test de fuites mémoire

Procédure reproductible :

1. Ouvrir l'application (build de production, `npm run build && npm start`) dans une fenêtre de navigation privée sans extension.
2. Relever l'empreinte mémoire de l'onglet dans le Gestionnaire de tâches de Chrome.
3. DevTools > Memory : cliquer sur l'icône de corbeille (ramasse-miettes), puis prendre l'instantané n° 1.
4. Parcourir une fois toutes les pages et interactions (un cycle) pour que tous les modules soient chargés.
5. Répéter exactement le même parcours 10 fois (à la main, ou avec l'extrait de console de `scripts/measure.md`).
6. Ramasse-miettes, puis instantané n° 2.
7. Comparer les deux instantanés (vue « Comparison ») : objets retenus, filtre « Detached » pour les nœuds DOM détachés, taille du tas JS.
8. Toute croissance qui augmente avec le nombre de cycles est une fuite : chercher l'objet retenu dans « Retainers ».
9. Corriger, puis refaire la procédure.

Version automatisée : `node scripts/measure-memory.mjs --cycles=10`. Elle compare les mesures après 1 cycle (modules déjà chargés) et après N cycles de plus, après ramasse-miettes forcé.

Résultats sur le socle (Chrome headless, parcours `/memoire → /mentions-legales → /confidentialite → /page-inexistante → /`) :

| Cycles supplémentaires | Navigations | Tas JS (après 1 cycle → fin) | Nœuds DOM | Écouteurs JS | Empreinte du processus de l'onglet |
|---|---|---|---|---|---|
| 10 | 50 | 0,57 → 0,58 Mo (+13,9 Ko) | 127 → 127 | 2 → 2 | 31,67 → 35,03 Mo |
| 100 | 500 | 0,57 → 0,59 Mo (+28,5 Ko) | 127 → 127 | 2 → 2 | 31,75 → 38,00 Mo |
| 300 | 1500 | 0,57 → 0,60 Mo (+31,5 Ko) | 127 → 127 | 2 → 2 | 31,67 → 38,45 Mo |

Interprétation : les nœuds DOM et les écouteurs ne bougent pas. Le tas JS ne prend que 31,5 Ko sur 1500 navigations, et sa croissance ralentit (+13,9 Ko, puis +28,5, puis +31,5). L'empreinte du processus se stabilise vers 38 Mo (+3,4 Mo entre 50 et 1500 navigations) : il s'agit des réserves de l'allocateur et du cache de code de Chrome, pas d'objets de la page.
**Aucune fuite détectée sur le socle.** À refaire avec les pages du sujet.

---

## 5. Résultats mémoire finaux

| Mesure | Valeur | Statut |
|---|---|---|
| Empreinte de l'onglet, Gestionnaire de tâches de Chrome, Chrome fenêtré | à mesurer | **non mesuré** (chiffre officiel à relever à la main, voir `scripts/measure.md`) |
| Empreinte du processus de l'onglet, Chrome headless, après 1500 navigations | 38,45 Mo | mesuré (`footprint` macOS) |
| Mémoire JS + DOM de la page (`measureUserAgentSpecificMemory`) | 0,47 à 0,56 Mo | mesuré |
| Tas JS utilisé | 0,50 à 0,60 Mo | mesuré |
| Éléments dans le document | 53 (accueil) | mesuré |
| Nœuds DOM vivants (Performance.getMetrics) | 127 | mesuré |
| RSS du serveur, Node 26 `--lite-mode`, macOS, sans Docker | 53 Mo au repos ; 57 Mo après 9000 requêtes | mesuré |
| Mémoire du conteneur (`docker stats`) | à mesurer | **non mesuré** (Docker n'était pas lancé sur la machine de développement) |
| Total onglet (headless) + serveur | 87 à 98 Mo selon les exécutions | mesuré, hors Docker |
| Stabilité sur une longue session | stable sur 1500 navigations | mesuré |
| Comparaison avec la limite de 300 Mo | environ un tiers de la limite | mesuré, Chrome headless |

Remarques :
- Chrome fenêtré utilise en général plus de mémoire que headless (compositing GPU, interface). Le chiffre officiel doit venir du Gestionnaire de tâches d'un Chrome fenêtré.
- Sous Linux (Docker), la RSS de Node est en général plus faible que sous macOS. Mesurer avec `docker stats` avant la remise.

---

## Dépendances

| Paquet | Type | Taille | Justification |
|---|---|---|---|
| esbuild 0.28.2 | développement (build) | binaire natif d'environ 10 Mo sur le disque, 0 octet envoyé au navigateur | Bundling, tree-shaking, code splitting et minification. Il n'existe pas d'équivalent natif dans Node. |
| sharp 0.35.6 | développement (images) | 0,97 Mo décompressé + libvips natif, 0 octet envoyé au navigateur | Redimensionnement et encodage AVIF/WebP. Node n'a pas de décodeur ni d'encodeur d'images. |
| aucune | exécution (navigateur ou serveur) | 0 | |
