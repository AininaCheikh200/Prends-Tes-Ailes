# NightShift · La Nuit de l'Info 2026

**Le musée des réussites de l'Humanité, 2006 → 2046** : la réponse de l'équipe **NightShift** (SupNum, Mauritanie) au sujet national de La Nuit de l'Info 2026 (`docs/defis/sujet-national-musee.md`), construite pour le défi « Prends tes ailes ! » : au plus 300 Mo de mémoire, onglet et serveur compris.

## Le musée

| Page | Adresse | Ce qu'on y fait |
|---|---|---|
| Plan du musée | `/` | Frise de toutes les œuvres de 2006 à 2046, plan des 6 salles (dont la collection insolite) et de l'exposition éphémère, visites conseillées, engagements d'accessibilité, « atelier du futur » où le visiteur expose sa propre réussite de 2046 |
| Salle thématique | `/salle/<id>` | Les œuvres dans l'ordre du temps : le réel, puis la limite « 2026 · aujourd'hui », puis les souvenirs du futur |
| Cartel d'une œuvre | `/oeuvre/<id>` | Texte, date, auteurs, nature (réelle ou imaginée), audioguide, visites qui passent par elle, œuvres voisines |
| Collection | `/collection` | Recherche (sans accents), filtres par salle et par nature, pagination par 12, filtres partageables dans l'adresse |
| Visites guidées | `/visites`, `/visite/<id>` | Parcours pas à pas, flèches du clavier, étape conservée dans l'adresse, état « visite terminée » |
| Coulisses | `/coulisses`, `/memoire` | Comment le musée tient sous 300 Mo, mesures en direct de l'onglet |
| Audioguide | partout | Lecteur en bas d'écran : écouter une œuvre, une salle ou une visite entière, file d'écoute, vitesse, volume, voix, aléatoire, répétition, sous-titre de la phrase lue, raccourcis clavier ; la lecture continue en changeant de page |
| Accessibilité | `/accessibilite` | Ce qui est vérifié, comment, et ce qui ne l'est pas encore |

**Règle d'honnêteté :** les 26 œuvres de 2006 à 2026 sont des réussites réelles et vérifiables ; les 11 œuvres de 2027 à 2046 sont des « souvenirs du futur » imaginés, signalés comme tels partout (badge, frise, salles, cartels, audioguide). Un test l'impose.

### Modifier le contenu du musée

Tout le contenu est dans **`content/musee.mjs`** (salles, œuvres, visites). Après une modification :

```bash
npm run data
```

```bash
npm test
```

`npm run data` vérifie le contenu (années, identifiants, visites) et régénère `src/data/musee/`. `npm run build` le fait aussi.

Après un changement de texte, `npm run voix` régénère la voix du musée (MP3 dans `src/audio/`, heures des phrases dans `src/data/voix.json`) pour les seules œuvres modifiées. Il lit `ELEVENLABS_API_KEY` et `ELEVENLABS_VOICE_ID` dans `.env` (non versionné) ; `npm run voix -- --voices` liste les voix du compte, `--only=philae` n'en génère qu'une. Sans cette étape, `npm test` échoue.

## Pile technique

- **Front-end :** HTML, une feuille CSS et JavaScript natif en ES modules. Aucun framework, aucune dépendance d'exécution.
- **Build :** [esbuild](https://esbuild.github.io/) (bundling, tree-shaking, code splitting par page, minification) et précompression Brotli/gzip.
- **Images :** [sharp](https://sharp.pixelplumbing.com/), uniquement au build : AVIF + WebP redimensionnés, `srcset`/`sizes`.
- **Serveur :** Node.js sans framework (`node:http`). Il sert les fichiers en flux, avec en-têtes de sécurité et rate limiting.
- **Conteneur :** Docker, limité à 300 Mo (`mem_limit: 300m`).

## Prérequis

- Node.js ≥ 22.9 (testé avec 26.13.1)
- npm
- Docker et Docker Compose v2 (facultatif)
- Google Chrome (pour `scripts/measure-memory.mjs`)

## Installation et lancement local

```bash
npm ci
```

Développement (sert `src/` directement, sans build) :

```bash
npm run dev
```

→ http://127.0.0.1:8080

Production locale :

```bash
npm run build
```

```bash
npm start
```

Tests :

```bash
npm test
```

Vérifications de l'interface (serveur de production lancé) :

```bash
node scripts/check-ui.mjs --url=http://127.0.0.1:8080
```

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement sur `src/` |
| `npm run build` | Build de production dans `dist/` et tableau des tailles |
| `npm start` | Sert `dist/` en production (`--lite-mode`, tas plafonné à 48 Mo) |
| `npm run optimize-images` | Optimise toutes les images de `assets/` vers `src/img/` |
| `npm test` | Tests unitaires et tests de sécurité du serveur (`node --test`) |
| `npm run audit` | Audit des dépendances d'exécution |
| `node scripts/measure-memory.mjs` | Mesure mémoire automatisée avec Chrome (voir `scripts/measure.md`) |
| `npm run diagrams` | Régénère les diagrammes de `docs/architecture.md` (mermaid-cli requis : `npm i -g @mermaid-js/mermaid-cli`) |
| `node scripts/check-ui.mjs` | 89 vérifications de l'interface dans un vrai Chrome : pages × 4 largeurs, clics rapides, mouvement réduit, clavier, exactitude de la page Mémoire, partage, erreurs console et CSP |
| `node scripts/check-player.mjs` | 57 vérifications de l'audioguide avec le vrai moteur vocal de Chrome : chaque commande, raccourci, file, erreurs |
| `node scripts/check-responsive.mjs` | 513 vérifications : 12 pages × 8 tailles d'écran (320 à 1920 px, tactile simulé), lecteur ouvert |

## Docker

```bash
docker compose up -d --build
```

```bash
docker stats --no-stream
```

```bash
docker compose down
```

L'image finale contient Node, `server/` et `dist/` : aucun `node_modules`. Le conteneur tourne avec l'utilisateur `node`, un système de fichiers en lecture seule, `cap_drop: ALL`, `no-new-privileges`, `mem_limit: 300m` et `pids_limit: 64`.

## Variables d'environnement

Toutes sont facultatives. Voir `.env.example` ; `npm start` lit `.env` s'il existe. Ne jamais versionner `.env`.

| Variable | Défaut | Rôle |
|---|---|---|
| `NODE_ENV` | — | `production` active le cache long des fichiers à empreinte |
| `PORT` | `8080` | Port d'écoute |
| `HOST` | `127.0.0.1` | Adresse d'écoute (`0.0.0.0` dans Docker) |
| `RATE_LIMIT` | `600` | Requêtes par IP et par minute avant une réponse 429 |
| `TRUST_PROXY` | `0` | `1` : lit l'IP depuis `X-Forwarded-For`, seulement derrière un proxy de confiance |
| `HSTS` | `0` | `1` : envoie `Strict-Transport-Security`, seulement si le site est servi en HTTPS |
| `MEM_LOG` | `0` | `1` : affiche la RSS et le tas du serveur toutes les 30 s |

## Déploiement

- **Vercel :** `vercel.json` est prêt (installation `npm ci`, build `npm run build`, sortie `dist/`, mêmes en-têtes de sécurité que le serveur dont COOP/COEP, routes de l'application renvoyées vers `index.html`, cache long des fichiers à empreinte). Un test vérifie que ses en-têtes restent identiques à ceux de `server/server.mjs`. Importer le dépôt GitHub dans Vercel suffit ; le build a été vérifié depuis un clone propre en mode Vercel.
- **Avec Docker** (recommandé, c'est ce qui permet de mesurer le serveur) : `docker compose up -d --build` derrière un proxy HTTPS, avec `TRUST_PROXY=1` et `HSTS=1`.
- **Hébergement statique :** déployer `dist/` et configurer chez l'hébergeur (1) le renvoi des routes sans extension vers `index.html` et (2) les en-têtes de `SECURITY_HEADERS` dans `server/server.mjs`. Sans COOP/COEP, le bouton de mesure de `/memoire` est désactivé.

## Structure

```
src/                 site (servi tel quel en développement)
  index.html         coquille : en-tête, <main id="app">, pied de page
  css/main.css       design tokens et styles (polices système, thème clair et sombre)
  js/app.js          routeur, un import() dynamique par page, nettoyage par AbortController
  js/pages/*.js      une page = un module : export title + export default mount(root, { signal })
  js/lib/            api.js (pagination + cache LRU), paginated-list.js, picture.js, bounded-cache.js,
                     icons.js, reveal.js (révélation unique), budget.js (jauge), doc.js (pages légales), nav-log.js
  js/data/mesures.js mesures de référence affichées sur le site (copiées de docs/memoire.md)
  js/lib/musee-*.js  données du musée (cache borné) et briques d'interface
  js/lib/listen.js   bouton « Écouter » ; charge player.js (audioguide) au premier clic, avec voices.js et track-text.js
  data/musee/        GÉNÉRÉ par npm run data : index.json + un fichier par salle
content/musee.mjs    contenu du musée : source unique
  img/               images générées par optimize-images (+ images.js)
assets/              images sources
server/              serveur statique sans dépendance + rate limiter
scripts/             build, optimize-images, measure-memory, measure-suite, measure-server, measure.md
docs/memoire.md      techniques, protocole et mesures mémoire
test/                tests node:test
```

## Ajouter une page (pendant la nuit)

1. Créer `src/js/pages/ma-page.js` :
   ```js
   export const title = 'Ma page';
   export default function mount(root, { signal }) {
     root.innerHTML = `<h1 tabindex="-1">Ma page</h1>`;   // contenu statique uniquement
     root.querySelector('h1').addEventListener('click', () => {}, { signal }); // toujours { signal }
     const t = setInterval(() => {}, 1000);
     signal.addEventListener('abort', () => clearInterval(t), { once: true });
   }
   ```
2. L'ajouter à `routes` dans `src/js/app.js`, et au menu de `src/index.html` si besoin.
3. Données utilisateur : `textContent`, jamais `innerHTML`. Listes de plus de 50 éléments : `mountPaginatedList()`.
   Pas d'attribut `style="..."` dans le HTML (bloqué par la CSP) : passer par `el.style` ou une classe.
   Typographie : utiliser les variables `--fs-*` / `--step-*` et les graisses 400/600/700 seulement (chaque combinaison police × graisse × taille coûte de la mémoire, voir `docs/memoire.md` section 6).
   `matchMedia()` : une seule fois par module, jamais dans `mount()` (fuite mesurée).
4. Ajouter la route à `--routes` de `scripts/measure-memory.mjs` et à `PAGES` dans `scripts/check-ui.mjs`, relancer les deux, puis mettre à jour `docs/memoire.md` et `src/js/data/mesures.js`.

## Sécurité

Couvert par les tests automatiques (`test/server.test.mjs`) : traversée de répertoires (`..`, `%2e%2e`, `%2f`, `%5c`, octet nul), fichiers cachés (`.env`), méthodes autres que GET et HEAD (405), rate limiting (429), présence des en-têtes de sécurité.
En-têtes envoyés : CSP stricte (`default-src 'self'`, ni script inline ni style inline), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP, COEP, CORP et `X-Frame-Options`. Le serveur n'envoie pas de `X-Powered-By`.
Le musée n'a ni compte, ni base de données, ni formulaire envoyé au serveur : la recherche de la collection et « l'atelier du futur » fonctionnent entièrement dans le navigateur, sans rien enregistrer. Le texte saisi dans l'atelier est affiché avec `textContent` (testé avec du HTML injecté). Si une fonctionnalité en demande, il faudra ajouter le hachage Argon2id, des sessions sécurisées, une protection CSRF et des requêtes SQL paramétrées, avec leurs tests.

## À fournir par l'équipe avant la remise

- [ ] Le sujet national et ses « éléments attendus »
- [ ] Mentions légales : responsable de la publication, adresse électronique de contact, hébergeur (nom, adresse, contact). Ces champs apparaissent en surligné jaune « À compléter » sur le site.
- [ ] Confidentialité : durée de conservation des journaux de l'hébergeur et adresse de contact
- [ ] Cadre juridique applicable selon le lieu d'hébergement et le public visé (en Mauritanie, la loi n° 2017-020 sur la protection des données à caractère personnel ; le RGPD si le site vise des personnes dans l'UE), à faire vérifier
- [ ] Mesures officielles : Gestionnaire de tâches de Chrome fenêtré et `docker stats` (voir `scripts/measure.md`)
- [ ] Licences de toute image ou ressource ajoutée dans `assets/`

## Licences

Code, textes, logo et favicon : réalisés par l'équipe. Polices : celles du système de l'utilisateur, aucune police n'est distribuée. Aucune ressource tierce n'est intégrée pour le moment.
