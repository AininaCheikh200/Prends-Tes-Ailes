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

Valeurs du 3 décembre 2026 sur le **musée complet** (section 7). Les mesures du 4 décembre avec l'audioguide sont en section 8 (pire valeur de l'onglet : 54,75 Mo avec la voix du musée en lecture, au-dessus de l'objectif interne de 50 Mo ; onglet + serveur : 103,55 Mo au plus), parcours de 11 routes (salle, cartel, collection, visites, coulisses, mémoire, pages légales, 404, accueil). Chrome 158 headless, 1280×800, Node 26.13.1, macOS 27.2.1, Apple M5.

| Mesure | Valeur | Statut |
|---|---|---|
| Empreinte de l'onglet, Gestionnaire de tâches de Chrome, Chrome fenêtré | à mesurer | **non mesuré** (chiffre officiel à relever à la main, voir `scripts/measure.md`) |
| Empreinte du processus de l'onglet, Chrome headless | 45,5 à 47,81 Mo (pire valeur : 47,81 Mo après 110 navigations) | mesuré (`footprint` macOS) |
| Empreinte après 1100 navigations | 46,78 Mo | mesuré |
| Empreinte au premier chargement de l'accueil (avec l'atelier du futur) | 36,5 à 36,8 Mo | mesuré |
| Mémoire JS + DOM de la page (`measureUserAgentSpecificMemory`) | 0,78 Mo au chargement, 1,33 Mo après 1100 navigations | mesuré |
| Tas JS utilisé | 0,72 à 1,19 Mo | mesuré |
| Éléments dans le document | 385 (accueil, avec la frise de 37 œuvres et l'atelier) | mesuré |
| Nœuds DOM vivants (Performance.getMetrics) | 760, constant | mesuré |
| Écouteurs JS | 7, constant | mesuré |
| RSS du serveur, Node 26 `--lite-mode`, macOS, sans Docker | 54 Mo pendant les parcours ; 57 à 62 Mo après 9000 requêtes | mesuré |
| Mémoire du conteneur (`docker stats`) | à mesurer | **non mesuré** (Docker n'était pas lancé sur la machine de développement) |
| Total onglet (headless) + serveur | 100 à 102 Mo pendant les parcours | mesuré, hors Docker |
| Comparaison avec la limite de 300 Mo | environ un tiers de la limite | mesuré, Chrome headless |

Remarques :
- Chrome fenêtré utilise en général plus de mémoire que headless (compositing GPU, interface). Le chiffre officiel doit venir du Gestionnaire de tâches d'un Chrome fenêtré.
- Sous Linux (Docker), la RSS de Node est en général plus faible que sous macOS. Mesurer avec `docker stats` avant la remise.

---

## 6. Refonte de l'interface (3 décembre 2026) : coût mémoire mesuré et maîtrisé

La refonte visuelle (système de design, transitions, jauge de budget, schéma animé, journal des navigations, mise en page des pages légales) a été mesurée **avant / après** dans les mêmes conditions que la section 3 (Chrome 158 headless, 1280×800, mêmes parcours).
Aucune dépendance n'a été ajoutée.

### Techniques d'animation légères

| Technique | Où | Pourquoi elle reste légère |
|---|---|---|
| View Transitions API native pour les changements de page | `src/js/app.js` | Aucune bibliothèque. Seul l'instantané de la fenêtre visible est animé, pas celui de la page entière. Désactivée en mouvement réduit, si l'onglet est masqué ou si le navigateur ne la connaît pas. |
| Garde de 400 ms sur la transition | `app.js` | Sans images rendues (fenêtre masquée), le remplacement de page attendait indéfiniment. `skipTransition()` force l'affichage : la navigation ne dépend jamais de l'animation. Bug trouvé par `scripts/check-ui.mjs`. |
| Un seul élément indicateur de menu, déplacé d'un lien à l'autre | `app.js`, `.nav-ink` | La transition interpole sa position : aucun calcul de mise en page en JavaScript. |
| Animations CSS uniquement sur `transform` et `opacity` | `main.css` | Exécutées par le compositeur, sans recalcul de mise en page. |
| Animations à usage unique, aucune boucle permanente | intro de l'accueil, jauge, schéma, barres d'endurance | Chaque animation a une fin. `animation-fill-mode: backwards` (au lieu de `both`) : une fois terminées, les animations sont libérées. Vérifié : `document.getAnimations().length === 0` après l'intro. |
| Un seul `IntersectionObserver` par page, déconnecté dès que tout est révélé ou quand on quitte la page | `src/js/lib/reveal.js` | Pas d'écouteur de défilement, pas d'observateur qui survit à sa page. |
| Compteur animé uniquement sur des valeurs mesurées, `requestAnimationFrame` annulé à la sortie | `countUp()` dans `reveal.js` | Arrêt garanti (900 ms ou abandon de la page). |
| Pulsation de l'indicateur « en direct » via Web Animations API, une par actualisation | `memoire.js` | L'animation est libérée par le navigateur quand elle se termine. L'actualisation s'arrête quand l'onglet est masqué. |
| `prefers-reduced-motion` | CSS + `reveal.js` + `app.js` | Aucune transition de page, toutes les durées à 0, valeurs finales affichées immédiatement. Vérifié par `check-ui.mjs`. |
| Journal des navigations en tampon circulaire de 10 entrées | `src/js/lib/nav-log.js` | Ne peut pas grandir pendant une longue session. |
| Icônes SVG en exports nommés | `src/js/lib/icons.js` | Chaque page n'embarque que ses icônes (tree-shaking). |

### Deux problèmes mémoire introduits par la refonte, trouvés par la mesure et corrigés

**1. Fuite : `matchMedia()` appelé à chaque montage de page.**
Différence d'instantanés du tas (CDP `HeapProfiler`) après 200 cycles : **600 objets `MediaQuery` / `MediaQuerySet` / `MediaQueryFeatureExpNode` retenus**, 3 par cycle. Chrome garde chaque `MediaQueryList` créée pendant toute la vie du document.
Correction : une seule `MediaQueryList` par module (`reveal.js`, `doc.js`, `app.js`). Après correction, ces objets n'apparaissent plus dans la différence.

**2. Coût : trop de combinaisons police × graisse × taille.**
Après la première version de la refonte, l'onglet montait à 52 Mo après 500 navigations (au-dessus de l'objectif de 50 Mo). Recherche par élimination (une feuille de style désactivant une seule propriété, footprint mesuré deux fois par variante) :

| Variante de la page d'accueil (premier chargement) | Empreinte de l'onglet |
|---|---|
| Première version de la refonte | 41,0 Mo |
| Sans ombre, sans dégradé, en-tête non collant, sans animation (tout ensemble) | 40,0 Mo |
| `content-visibility: auto` sur les sections | 38,6 Mo (variante mesurée sur la version suivante, qui était à 38,8 Mo : aucun effet) |
| Une seule graisse partout | 35,0 Mo |
| Trois tailles de police seulement | 32,0 à 34,9 Mo |

Les effets visuels ne coûtaient presque rien. Ce qui coûtait, c'était le **nombre de combinaisons famille × graisse × taille** : chacune a son cache de glyphes, et sous macOS chaque graisse de la police système variable est une instance de police distincte.
Correction : une **échelle typographique stricte** (8 tailles en variables CSS) et un **budget de graisses** (sans 400/600/700, mono 400/600). Combinaisons réellement affichées sur tout le site : 29 → 15.

| Page (premier chargement, 2 mesures) | Avant la refonte | Refonte, version 1 | Refonte finale |
|---|---|---|---|
| Accueil | 27,0 / 27,1 Mo | 40,5 / 40,9 Mo | 34,1 / 34,5 Mo |
| Mémoire | 29,7 / 30,0 Mo | 38,3 / 38,9 Mo | 32,6 / 33,0 Mo |
| Mentions légales | 26,5 / 26,9 Mo | 27,8 / 27,5 Mo | 26,9 / 27,2 Mo |

### Avant / après, parcours complet (`scripts/measure-memory.mjs`)

| Mesure | Avant la refonte | Refonte, version 1 | Refonte finale |
|---|---|---|---|
| Onglet après 50 navigations | 34,14 Mo | 50,89 Mo | 40,63 Mo |
| Onglet après 500 navigations | 38,91 Mo (37,83 Mo à la 2e exécution) | 51,75 Mo | 41,86 Mo |
| Onglet après 1500 navigations | 38,45 Mo (mesure du 2 décembre) | 52,17 Mo | 40,78 Mo |
| Onglet après 5000 navigations | non mesuré | non mesuré | 42,74 Mo (tas JS +199 Ko, nœuds et écouteurs constants) |
| Nœuds DOM vivants | 127 (constant) | 454 (constant) | 454 (constant) |
| Écouteurs JS | 2 (constant) | 4 (constant) | 4 (constant) |
| Tas JS, croissance sur 1500 navigations | +31,5 Ko | +155,2 Ko | +149,4 Ko |
| Chargement initial transféré (HTML + JS + CSS, Brotli) | 3,06 Ko | 7,60 Ko | 7,58 Ko |
| JS de tout le site (Brotli) | 4,3 Ko | — | 11,6 Ko |
| CSS (Brotli) | 1,4 Ko | 5,1 Ko | 5,0 Ko |
| Serveur, RSS après 9000 requêtes | 57 Mo (2 décembre) | — | 57 à 62 Mo (3 exécutions) |

**Bilan honnête :** la refonte coûte environ +2 à +3 Mo à l'onglet sur une longue session (et environ +7 Mo au premier affichage de l'accueil, page plus riche), contre +14 Mo dans sa première version. L'onglet reste sous l'objectif de 50 Mo, et le total onglet + serveur reste sous 105 Mo, soit environ un tiers de la limite de 300 Mo.
Croissance du tas JS : +149 Ko après 1500 navigations, +199 Ko après 5000. Les 3500 dernières navigations n'ajoutent que 50 Ko (environ 14 octets par navigation) : la croissance ralentit nettement. D'après la différence d'instantanés, il s'agit du code compilé par le JIT et des entrées d'historique de navigation (plafonnées par Chrome à 50). Nous ne pouvons pas affirmer qu'elle est strictement plafonnée, seulement qu'elle ralentit ; sur 5000 navigations l'onglet reste à 42,74 Mo.

---

## 7. Le musée (sujet national) : ce qu'il coûte et comment il reste léger

Sujet : « le musée des réussites de l'Humanité » de 2006 à 2046 (`docs/defis/sujet-national-musee.md`). 6 salles, 37 œuvres (26 réussites réelles de 2006 à 2026, 11 souvenirs du futur imaginés de 2027 à 2046), 5 visites guidées dont une exposition éphémère.

### Techniques

| Technique | Où | Pourquoi |
|---|---|---|
| Une source unique, découpée au build | `content/musee.mjs` → `scripts/build-data.mjs` | Un petit index (salles, résumés, visites) et un fichier par salle. Une page ne télécharge que ce qu'elle affiche. Vérifié par `check-ui.mjs` : un cartel télécharge **un seul** fichier de salle. |
| Cache LRU borné des données | `src/js/lib/musee-data.js` | 8 réponses au plus, 10 minutes : passer d'une salle à l'autre est instantané sans que le cache grandisse. |
| Collection paginée par 12 | `src/js/pages/collection.js` + `paginated-list.js` | Jamais plus de 12 cartes dans le DOM ; la recherche filtre l'index déjà en mémoire, sans nouvelle requête. |
| Visite guidée : une œuvre à la fois | `src/js/pages/visite.js` | Le texte complet de l'étape est chargé depuis le fichier de sa salle (mis en cache). L'audioguide de l'étape s'arrête dès qu'on change d'étape (AbortController par étape). |
| Audioguide sans fichier audio | `src/js/lib/audioguide.js` | Synthèse vocale du navigateur : aucun MP3 à télécharger ni à décoder. Lecture uniquement sur demande, coupée en quittant la page. |
| Pictogrammes en SVG inline, aucune image | `src/js/lib/icons.js` | Pas d'image matricielle décodée en mémoire, pas de question de licence. |
| Contenu validé par des tests | `test/musee.test.mjs` | Années, identifiants, références des visites, et règle d'honnêteté : une œuvre imaginée est datée après 2026 et ne cite aucune personne réelle. |

### Tailles transférées (Brotli)

| Fichier | Taille |
|---|---|
| `data/musee/index.json` (toutes les salles, 37 résumés, 5 visites) | 2,83 Ko |
| Un fichier de salle | 1,06 à 1,21 Ko |
| Chargement initial (HTML + app.js + CSS + favicon) | 10,29 Ko (7,58 Ko avant le musée : la feuille de style unique porte les styles du musée) |

### Mémoire du musée complet

| Mesure | Refonte, avant le musée (5 routes) | Musée complet (11 routes) |
|---|---|---|
| Onglet après le premier tour de toutes les pages | 35,6 à 35,9 Mo | 45,5 à 45,6 Mo |
| Onglet après N navigations | 40,78 Mo (1500) ; 42,74 Mo (5000) | 47,81 Mo (110) ; 46,78 Mo (1100) |
| Nœuds DOM vivants | 454, constants | 760, constants |
| Écouteurs JS | 4, constants | 7, constants |
| Croissance du tas JS | +149 Ko (1500 navigations) | +184 Ko (110) ; +250 Ko (1100) |

### Corrections après la vérification du sujet (agent rubric-checker)

| Point du sujet | Avant | Corrigé par |
|---|---|---|
| « Donner envie de construire l'avenir » | Aucun appel à agir | « L'atelier du futur » (accueil, `src/js/lib/atelier.js`) : le visiteur imagine sa réussite de 2046 et la voit exposée comme un cartel, avec audioguide. Validation accessible (erreurs liées aux champs, focus sur la première erreur). Rien n'est envoyé ni enregistré ; le texte est affiché par `textContent` (vérifié avec du HTML injecté). Appel à l'atelier en fin de chaque visite. |
| Souvenirs qui s'effacent | Surtout dans le texte | Les œuvres imaginées « ressurgissent » (flou → net, une seule fois, coupé en mouvement réduit) ; la grande année d'un cartel imaginé s'efface (décor seulement : l'année reste lisible en contraste AA dans le cartel). |
| Exposition éphémère | Une simple étiquette | Bandeau « ouverte jusqu'au lever du soleil » : la durée de la nuit, sans date inventée. |
| Collection insolite | Une salle comme les autres | Carte distincte sur le plan et « collection insolite » dans la salle. |

Coût mesuré de ces corrections : pire valeur de l'onglet 47,25 → 47,81 Mo (+0,56 Mo), DOM 657 → 760 nœuds, toujours constants.

Lecture honnête : le musée ajoute environ 5 Mo à l'onglet. Il reste sous l'objectif de 50 Mo, mais avec moins de marge (pire valeur mesurée : 47,81 Mo, Chrome headless). La croissance du tas ralentit (+66 Ko sur les 990 dernières navigations) ; elle comprend le cache borné des données (index + 6 salles analysés). Le chiffre officiel d'un Chrome fenêtré reste à relever.

---

## 8. Lecteur audioguide, compatibilité et Vercel (branche `feat/lecteur-audio-et-tests`, 4 décembre 2026)

### Le lecteur et ce qu'il coûte

Le lecteur lit les cartels avec la « voix du musée » : un MP3 par œuvre, généré une seule fois avec ElevenLabs (`npm run voix`, `scripts/generate-voice.mjs`) avec l'heure de début de chaque phrase (`src/data/voix.json`). Un seul élément `<audio>` existe, hors du DOM, libéré à la fermeture du lecteur. Si un fichier manque, ou si le visiteur choisit une voix de l'appareil, la synthèse vocale du navigateur prend le relais (dans Chrome, la voix « Google français » est produite en ligne par le navigateur lui-même, hors de l'onglet). Il gère une file d'écoute (salle ou visite entière), la position par phrase et par mot (quand la voix la fournit), la vitesse, le volume, la voix, la lecture aléatoire, la répétition, des raccourcis clavier et un sous-titre de la phrase lue. Avec la voix du musée les durées sont exactes ; avec la synthèse, ce sont des estimations (« ≈ ») : elle ne donne pas la durée à l'avance.

| Technique | Pourquoi |
|---|---|
| Module chargé au premier « Écouter » (`import()`) | 5,8 Ko Brotli que la plupart des visiteurs ne téléchargent jamais. Vérifié par `check-player.mjs`. |
| Panneau (file, voix, raccourcis) construit à l'ouverture, vidé à la fermeture | Mesuré : la première version gardait ~480 nœuds cachés pour une file de 7 œuvres. Nœuds DOM avec le lecteur actif : 1248 → 923. |
| Affichage mis à jour seulement quand une valeur change | Le lecteur se rafraîchit 4 fois par seconde en lecture : la première version recréait les icônes SVG à chaque fois. |
| Curseur de progression déplacé par `transform` | Plus de recalcul de mise en page à chaque rafraîchissement (la première version animait `left`). |
| Un écouteur délégué par type d'évènement pour les réglages | 20 → 19 écouteurs JS avec le lecteur actif. |
| Une seule énonciation vivante, gestionnaires détachés à l'annulation | Rien ne garde l'état d'une phrase abandonnée. |
| Voix française toujours imposée (`src/js/lib/voices.js`) | Défaut corrigé après essai : sans voix choisie, Chrome sur macOS lisait avec la voix par défaut du système (anglaise). Le lecteur attend la liste des voix, accepte `fr_FR` (Android), préfère une voix de France, et refuse de lire sans voix française (message). Tests : 4 unitaires, 4 dans `check-player.mjs`. |
| Voix du musée pré-enregistrée (ElevenLabs), synthèse en secours | La voix ne dépend plus du navigateur. Générée une fois sur la machine de l'équipe : aucune clé dans le dépôt ni sur Vercel, aucun service tiers contacté pendant l'écoute. La position reste un nombre de caractères ; les heures de début des phrases la convertissent en secondes, donc sous-titre, J/L, recherche et file fonctionnent comme avec la synthèse, avec des temps exacts. `npm test` échoue si un texte change sans `npm run voix`. Le serveur répond aux requêtes `Range` (206) pour que le navigateur se déplace dans un MP3. |
| Dans Chrome, voix « Google français » en premier, voix de l'appareil en secours | Défaut constaté le 4 décembre dans le Chrome de l'équipe, ouvert depuis 2 j 14 h : Thomas, Amélie et Samantha demandés donnaient tous la même durée (7 400 ms ± 30 ms pour « 1999 1888 1777 1666 »), celle de Samantha (anglais), alors que `say` donne 6 685 ms (Thomas) et 5 964 ms (Amélie). Seule « Google français » parlait vraiment français (5 326 ms). Une page ne peut pas entendre la voix jouée : elle prend donc celle qui marche. Si cette voix en ligne échoue ou ne démarre pas en 6 s, la même phrase est relue avec la meilleure voix de l'appareil, sans la réessayer. Indiqué dans la page Confidentialité. Tests : 2 unitaires, 1 dans `check-player.mjs`. |
| Minuteur d'affichage (250 ms) seulement pendant la lecture | Aucune boucle permanente. |
| Espace réservé sous la page = hauteur mesurée du lecteur (`ResizeObserver`) | Correction d'un défaut trouvé par les tests : sur un téléphone en paysage, le lecteur cachait la fin de la page. |

### Typographie : trois combinaisons de trop, 2,3 Mo de gagnés

Le musée avait réintroduit trois combinaisons police × graisse × taille (années du titre en mono 25,6 px, étiquettes de formulaire en 600 15 px, texte gras en 700). Ramenées à des combinaisons existantes (18 → 16), sans changement visible notable :

| Mesure (20 cycles de 12 routes, 3 exécutions) | Avant | Après |
|---|---|---|
| Onglet, audioguide en lecture | 50,49 à 50,95 Mo | **48,00 à 48,75 Mo** |
| Onglet, sans audioguide | 48,86 à 49,85 Mo | **46,72 à 47,25 Mo** |

### Voix du musée : ce qu'elle coûte (mesuré le 4 décembre, accepté)

Même construction, même machine, le même jour ; 20 cycles de 12 routes, voix en lecture pendant les navigations :

| Mesure | Onglet après 1 tour | Onglet après 20 cycles | Onglet + serveur |
|---|---|---|---|
| Synthèse du navigateur (témoin, `voix.json` retiré, 3 exécutions) | 45,25 à 46,03 Mo | 46,28 à 50,53 Mo | 94,88 à 99,17 Mo |
| Voix du musée, MP3 (3 exécutions) | 47,80 à 50,08 Mo | **48,91 à 54,75 Mo** | 97,72 à **103,55 Mo** |

Tas JS, nœuds DOM et écouteurs ne changent presque pas (+1 écouteur, +2 nœuds, constants). Le surcoût est dans le processus de l'onglet, et il vient de la lecture audio de Chrome elle-même. Mesuré seul (Chrome neuf, une page, Philae lu 6 s, 2 exécutions par variante) :

| Fichier lu | Onglet pendant la lecture |
|---|---|
| MP3 44,1 kHz, 64 kbit/s (celui du site) | +2,66 / +2,73 Mo |
| MP3 22 kHz, 32 kbit/s | +2,52 / +2,61 Mo |
| MP3 16 kHz, 24 kbit/s | +2,59 / +2,58 Mo |
| MP3 44,1 kHz, lecteur libéré après lecture | +0,63 / +0,77 Mo |

Baisser la qualité ne change rien : ~2,6 Mo est le prix fixe du lecteur audio de Chrome (décodeur, sortie audio), payé seulement pendant l'écoute. La synthèse vocale, elle, tourne hors de l'onglet, d'où l'écart. La mesure varie aussi de 3 à 5 Mo d'une exécution à l'autre : le témoin lui-même a atteint 50,53 Mo une fois ce jour-là.

Décision de l'équipe : garder la voix du musée et accepter le dépassement de l'objectif interne (50 Mo) pendant l'écoute. La limite du défi (300 Mo onglet + serveur) reste loin : 103,55 Mo au pire. Les voix de l'appareil restent au choix dans le lecteur.

### Essayé et rejeté

| Technique | Mesure | Décision |
|---|---|---|
| Sortir les styles du lecteur (8 Ko) de la feuille principale pour les charger avec le lecteur | Sans eux : 49,31 à 49,58 Mo ; avec : 48,86 à 49,85 Mo (3 exécutions chacune) | Aucun effet mesurable : rejeté, la complexité n'en vaut pas la peine. |
| MP3 de moindre qualité (22 kHz 32 kbit/s, 16 kHz 24 kbit/s) | Même surcoût que 64 kbit/s (tableau ci-dessus) | Aucun effet : rejeté, la qualité de voix est gardée. |
| Bloquer toutes les images (pour chercher le surcoût ailleurs) | 49,83 Mo contre 48,42 Mo avec images (1 exécution chacune) | Les images ne pèsent pas : piste abandonnée. |
| Fusionner 4 combinaisons de police rares (16 → 12, feuille de test injectée) | 46,17 à 52,38 Mo, voix en lecture (3 exécutions) | Pas mieux que 16 combinaisons : CSS du site inchangée. |

### Endurance avec l'audioguide en lecture

| Navigations | Onglet après 1 tour → fin | Nœuds DOM | Écouteurs |
|---|---|---|---|
| 240 (20 cycles × 12 routes), voix du musée | 50,08 → 54,75 Mo (pire des 3 exécutions) | 925 → 926 | 20, constants |
| 1200 (100 cycles), voix du musée | 47,95 → 48,39 Mo | 925, constants | 20, constants |
| 240, synthèse (avant la voix du musée) | 45,05 → 48,75 Mo (pire des 3 exécutions) | 923, constants | 19, constants |
| 1200, synthèse (avant la voix du musée) | 44,70 → 44,61 Mo | 923, constants | 19, constants |

La voix reste en lecture pendant toutes les navigations (vérifié : état « playing » au départ). Sur 1200 navigations l'onglet ne monte pas : pas de fuite avec le fichier audio.

### Tests ajoutés

| Script | Vérifications | Résultat |
|---|---|---|
| `scripts/check-player.mjs` | Lecture réelle avec le moteur vocal de Chrome (évènements start/end réels), chaque commande, chaque raccourci, file, aléatoire, répétition, fin de piste réelle, erreurs, voix muette au bout de 6 s, navigateur sans synthèse vocale, voix toujours française (y compris voix chargées en retard, et aucune voix française installée), voix en ligne en échec remplacée par une voix de l'appareil, voix du musée (fichier lu, temps exacts, J/L, vitesse en direct, pause, fin de fichier, menu, fermeture, fichier absent → synthèse sans nouvel essai, pause pendant le chargement respectée, fichier qui ne répond pas → synthèse au bout de 6 s, manifeste qui ne répond pas, pause/lecture venues des touches multimédia) | 55/55 |
| `scripts/check-responsive.mjs` | 12 pages × 8 tailles d'écran (320 px à 1920 px, paysage, tablettes, tactile simulé) : débordement, texte ≥ 12 px, cibles tactiles ≥ 24 px, menu, lecteur | 513/513 |
| `scripts/check-ui.mjs` | + exactitude de la page Mémoire, cas limites, partage | 89/89 |
| `test/vercel.test.mjs` | En-têtes Vercel identiques à ceux du serveur, règles de réécriture | 3/3 |

Non testé : Safari et Firefox (pas d'automatisation disponible sur la machine), vrais lecteurs d'écran.

## 9. Allègement et lecture des chiffres (branche `perf/allegement`, 4 décembre 2026)

### Pourquoi le tableau de bord affichait 54,8 Mo quand Chrome montrait ~52 Mo

Les deux chiffres sont la même grandeur (l'empreinte du processus de l'onglet, `phys_footprint` sur macOS, en Mo de 1 048 576 octets), mais pas le même moment :

| | Tableau de bord (`src/js/data/mesures.js`) | Gestionnaire de tâches de Chrome |
|---|---|---|
| Quand | Valeur figée, mesurée une fois | En direct, à l'instant où on regarde |
| Scénario | Pire de 3 exécutions, après 240 navigations, voix du musée en lecture | La page ouverte, avec ou sans son |
| Chrome | Headless, profil vide | Fenêtre visible, extensions, onglets voisins |

Le site affichait 54,8 Mo sans dire que c'était un plafond : l'explication existait dans `mesures.js` (`how`) mais n'était affichée nulle part. Elle l'est maintenant, sous « Comment lire ces chiffres » (page Mémoire) : ce que mesure chaque chiffre, pourquoi un relevé en direct est en général plus bas, pourquoi la RSS du serveur est un majorant, pourquoi rien n'est compté deux fois, l'unité, et ce que couvrent les mesures en direct du haut de page (JavaScript et DOM seulement, ~1 à 2 Mo de l'empreinte). La jauge dit « Pires valeurs mesurées ». Les chiffres affichés n'ont pas été changés pour coller à un relevé.

Autres écarts mesurés : la RSS du processus de l'onglet (128 à 169 Mo) compte les bibliothèques partagées de Chrome, d'où un chiffre ~3 fois plus haut que l'empreinte ; d'une exécution à l'autre l'empreinte varie de 3 à 5 Mo, d'où les médianes sur 5 exécutions ci-dessous. Non mesuré : l'écart entre Chrome headless et Chrome en fenêtre (`measure-suite.mjs --headed` existe, pas encore lancé).

### Ce qui a changé

| Changement | Effet mesuré |
|---|---|
| Frise de l'accueil : une seule animation (balayage `clip-path` de 2006 à 2046) au lieu d'une animation par point (37) | Chargement initial : **36,10 → 30,89 Mo** (médiane). Les 37 animations laissaient ~5 Mo dans l'onglet. |
| Lecteur : après 5 s de pause (ou à la fin, ou sur erreur), le fichier audio est libéré (`removeAttribute('src')` + `load()`), Lecture le recharge depuis le cache HTTP à la même position | Voix en pause, après 20 cycles : **52,89 → 50,81 Mo** (médiane). Vérifié par 2 nouvelles vérifications de `check-player.mjs` (57/57). Limite : après libération, les touches multimédia du système ne relancent plus la lecture. |

### Avant / après (Chrome 158 headless, build de production, 5 exécutions, 20 cycles du parcours complet, médiane et étendue)

| Scénario | État | Avant | Après |
|---|---|---|---|
| Navigation | chargement initial | 36,10 (35,72 à 36,28) | **30,89** (30,78 à 31,27) |
| Navigation | après 1 cycle | 43,89 (43,60 à 44,13) | **42,41** (42,16 à 42,66) |
| Navigation | après 20 cycles | 46,91 (46,74 à 47,33) | 46,70 (46,06 à 46,72) |
| Voix en lecture | chargement initial | 35,88 (35,64 à 36,35) | **31,06** (30,70 à 31,39) |
| Voix en lecture | après 1 cycle | 48,22 (48,03 à 48,25) | **47,67** (47,22 à 47,95) |
| Voix en lecture | après 20 cycles | 51,39 (51,13 à 51,72) | **48,70** (48,53 à 51,56) |
| Voix arrêtée (pause) | chargement initial | 35,89 (35,60 à 38,39) | **31,33** (30,75 à 31,60) |
| Voix arrêtée (pause) | après 1 cycle | 48,28 (48,05 à 50,38) | **47,56** (47,35 à 47,75) |
| Voix arrêtée (pause) | après 20 cycles | 52,89 (50,99 à 53,72) | **50,81** (50,10 à 51,38) |

Nœuds DOM (764, 924 à 926 avec le lecteur) et écouteurs (7, 20 avec le lecteur) identiques avant et après, constants sur 20 cycles : pas de fuite. La RSS du serveur pendant ces mesures : 44 à 45 Mo. « Après 20 cycles » en navigation reste dans le bruit de mesure. Le scénario en mouvement réduit (aucune animation, donc non concerné par la frise) a été mesuré avant (31,42 / 44,30 / 49,94 Mo) mais pas après.

Les valeurs de référence du tableau de bord (54,75 Mo, protocole d'endurance « pire de 3 ») n'ont pas été remesurées avec ce protocole : elles restent celles de la section 8.

### Serveur sous charge soutenue (`scripts/measure-server.mjs`)

Serveur de production (`--max-old-space-size=48 --lite-mode`, code inchangé), 3 exécutions de 9000 requêtes, 20 en parallèle, sur les 78 adresses du build (pages, fichiers, MP3 par plages `Range`), Brotli demandé :

| | RSS | Empreinte (mémoire propre au processus) |
|---|---|---|
| Au repos | 53,19 Mo (53,13 à 53,55) | 20,71 Mo (20,58 à 21,02) |
| Après la charge | 62,22 Mo (60,02 à 68,02) | 28,10 Mo (27,27 à 34,18) |

Débit : 4431 requêtes/s. La RSS compte le binaire Node et les bibliothèques partagées : la mémoire réellement propre au serveur est ~28 Mo. Cette charge (MP3 compris, 20 requêtes simultanées) est plus lourde que celle de la référence (62 Mo) ; le pire, 68,02 Mo, reste sous l'objectif de 100 Mo.

### Non fait sur cette branche

Aucun réglage du serveur (options de Node, Docker) n'a été modifié : aucune variante n'a été mesurée. Non mesuré ou non testé ici : Chrome en fenêtre contre headless, Docker (démon non lancé), un vrai téléphone, le coût restant page par page.

---

## Dépendances

| Paquet | Type | Taille | Justification |
|---|---|---|---|
| esbuild 0.28.2 | développement (build) | binaire natif d'environ 10 Mo sur le disque, 0 octet envoyé au navigateur | Bundling, tree-shaking, code splitting et minification. Il n'existe pas d'équivalent natif dans Node. |
| sharp 0.35.6 | développement (images) | 0,97 Mo décompressé + libvips natif, 0 octet envoyé au navigateur | Redimensionnement et encodage AVIF/WebP. Node n'a pas de décodeur ni d'encodeur d'images. |
| eslint 10.16.0 | développement (qualité) | 2,97 Mo décompressé, 0 octet envoyé au navigateur | Détection d'erreurs et deux règles du projet : `matchMedia()` seulement au niveau du module (fuite mesurée, section 6) et aucun stockage navigateur (engagement de la politique de confidentialité). |
| @eslint/js 10.0.1 | développement (qualité) | 15,7 Ko décompressé | Règles recommandées d'ESLint. |
| globals 17.15.0 | développement (qualité) | 259 Ko décompressé | Liste des variables globales navigateur et Node pour ESLint. |
| prettier 3.10.2 | développement (formatage) | 11,5 Mo décompressé, 0 octet envoyé au navigateur | Formatage automatique, appliqué à chaque fichier modifié par un hook de Claude Code. |
| aucune | exécution (navigateur ou serveur) | 0 | |
