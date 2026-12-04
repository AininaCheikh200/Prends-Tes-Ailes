# Reproduire les mesures mémoire et performance

Suivez ces étapes dans l'ordre et notez les résultats dans `docs/memoire.md` (section 3 ou 5), avec la date, la machine, le système et la version de Chrome.
Pour obtenir des chiffres comparables, mesurez toujours **le build de production**, sur la même machine, toutes les autres applications fermées.

## 0. Préparer

```bash
npm ci
```

```bash
npm run build
```

```bash
npm start
```

Le site est servi sur http://127.0.0.1:8080 avec `--lite-mode` et `--max-old-space-size=48`.
Pour afficher la RSS du serveur toutes les 30 s, lancez plutôt :

```bash
MEM_LOG=1 npm start
```

## 1. Mesure automatisée (5 minutes)

Dans un second terminal, serveur lancé :

```bash
node scripts/measure-memory.mjs --url=http://127.0.0.1:8080 --cycles=10
```

Pour une session longue :

```bash
node scripts/measure-memory.mjs --url=http://127.0.0.1:8080 --cycles=300
```

Le script lance Chrome (headless par défaut, `--headed` pour une fenêtre visible), force le ramasse-miettes avant chaque relevé, puis affiche le tas JS, la mémoire mesurée par `measureUserAgentSpecificMemory`, les nœuds DOM, les écouteurs JS, l'empreinte du processus de rendu et la RSS du serveur.
Chrome n'est pas au chemin par défaut ? Ajoutez `--chrome="/chemin/vers/chrome"`. Quand le sujet ajoute des pages, ajoutez-les au parcours avec `--routes=/,/page1,/page2`.

Pour isoler le coût des animations, comparez avec la même mesure en mouvement réduit (aucune transition de page, aucune animation) :

```bash
node scripts/measure-memory.mjs --url=http://127.0.0.1:8080 --cycles=100 --reduced-motion
```

Lecture : entre « après 1 cycle » et « après N cycles », les **nœuds DOM** et les **écouteurs** doivent être identiques, et le tas JS ne doit varier que de quelques dizaines de Ko. Une croissance proportionnelle à N est une fuite.

### Comparer avant et après : médianes sur plusieurs exécutions

Une exécution varie de 3 à 5 Mo. Pour comparer deux versions, lancez la suite, qui répète `measure-memory.mjs` et donne médiane et étendue par scénario (navigation, voix en lecture, voix arrêtée, mouvement réduit) :

```bash
node scripts/measure-suite.mjs --runs=5 --cycles=20 --scenarios=nav,audio,stopped,reduced
```

`--audio=stopped` (dans `measure-memory.mjs`) lance la voix puis la met en pause avant les navigations. `--headed` mesure Chrome en fenêtre.

### Serveur sous charge soutenue

Lance son propre serveur de production (mêmes options que `npm start`) sur le port 8199, envoie N requêtes sur toutes les adresses du build et donne la RSS et l'empreinte (macOS) ou la PSS (Linux), au repos et après la charge :

```bash
node scripts/measure-server.mjs --runs=3 --requests=9000 --concurrency=20
```

Pour essayer d'autres options de Node : `--node-flags="--max-old-space-size=32 --lite-mode"`.

## 2. Gestionnaire de tâches de Chrome : chiffre officiel de l'onglet

1. Ouvrir une fenêtre de navigation privée (aucune extension active).
2. Aller sur http://127.0.0.1:8080/.
3. Ouvrir le Gestionnaire de tâches : `Maj+Échap` (Windows/Linux) ou menu **Fenêtre > Gestionnaire de tâches** (macOS).
4. Clic droit sur l'en-tête des colonnes et cocher **Empreinte mémoire** et **Mémoire JavaScript**.
5. Attendre 10 s sans toucher la page, puis relever l'empreinte de la ligne « Onglet : NightShift… ».
6. Parcourir toutes les pages 10 fois, attendre 10 s, relever de nouveau.

## 3. DevTools > Memory : instantanés du tas

1. `F12`, onglet **Memory**.
2. Cliquer sur l'icône de corbeille (*Collect garbage*), puis **Take heap snapshot** : c'est l'instantané n° 1.
3. Faire un cycle complet de navigation, puis en refaire 10 (à la main ou avec l'extrait ci-dessous).
4. Corbeille, puis instantané n° 2.
5. Sélectionner l'instantané n° 2, choisir la vue **Comparison** par rapport au n° 1 et trier par *Size Delta*.
6. Dans le filtre de classe, taper `Detached` : le résultat doit être vide.

Extrait à coller dans la console (10 cycles de navigation par le routeur, comme un utilisateur) :

```js
const routes = ['/memoire', '/mentions-legales', '/confidentialite', '/page-inexistante', '/'];
for (let i = 0; i < 10; i++) for (const p of routes) {
  history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate'));
  await new Promise(r => setTimeout(r, 100));
}
```

## 4. DevTools > Performance monitor

1. `Ctrl+Maj+P` (`Cmd+Maj+P` sur macOS), taper « Show Performance monitor ».
2. Cocher **JS heap size**, **DOM Nodes**, **JS event listeners**.
3. Lancer l'extrait de console ci-dessus et observer : les courbes doivent revenir au même niveau à chaque passage sur la même page.

## 5. Page /memoire du site

Ouvrir http://127.0.0.1:8080/memoire dans Chrome ou Edge de bureau, puis cliquer sur **Mesurer la mémoire de la page** (jusqu'à 20 s d'attente). La page affiche aussi les nœuds DOM, le tas JS, les octets transférés et la liste des modules réellement chargés.

## 6. Lighthouse

1. Fenêtre de navigation privée, http://127.0.0.1:8080/.
2. DevTools > **Lighthouse** > mode *Navigation*, appareil *Mobile*, catégories Performance, Accessibilité, Bonnes pratiques et SEO.
3. Noter les scores, ainsi que *Total Blocking Time*, *Largest Contentful Paint* et la section *Avoid enormous network payloads*.

## 7. Serveur dans Docker : `docker stats`

```bash
docker compose up -d --build
```

```bash
docker stats --no-stream
```

Relever **MEM USAGE / LIMIT** du conteneur `web` : la limite doit être `300MiB`. Relevez-le au repos, puis après une charge, par exemple avec le script de mesure automatisée qui navigue sur le site :

```bash
node scripts/measure-memory.mjs --url=http://127.0.0.1:8080 --cycles=100
```

```bash
docker stats --no-stream
```

Arrêt :

```bash
docker compose down
```

## 8. Vérifications de l'interface

```bash
node scripts/check-ui.mjs --url=http://127.0.0.1:8080
```

75 vérifications dans un vrai Chrome headless : chaque page à 375, 768, 1280 et 1920 px (titre affiché, aucun débordement horizontal, aucun texte de moins de 12 px), 40 rafales de clics rapides, état du menu et du focus, journal des navigations, bouton Mesurer, sommaire mobile, lien d'évitement au clavier, HTML injecté dans l'adresse, mouvement réduit, et aucune erreur console ni violation CSP. Code de sortie 1 si une vérification échoue.

## 9. Taille des fichiers envoyés

`npm run build` affiche la taille brute, gzip et Brotli de chaque fichier, ainsi que le poids du chargement initial. Le détail est enregistré dans `docs/build-sizes.json`.

## 10. Audioguide, tailles d'écran et Vercel

Avec l'audioguide en lecture pendant toutes les navigations :

```bash
node scripts/measure-memory.mjs --url=http://127.0.0.1:8080 --cycles=20 --audio
```

Lecteur avec le vrai moteur vocal (36 vérifications) :

```bash
node scripts/check-player.mjs --url=http://127.0.0.1:8080
```

12 pages × 8 tailles d'écran (513 vérifications) :

```bash
node scripts/check-responsive.mjs --url=http://127.0.0.1:8080
```

Build comme sur Vercel, depuis un clone propre :

```bash
VERCEL=1 npm ci && VERCEL=1 npm run build
```
