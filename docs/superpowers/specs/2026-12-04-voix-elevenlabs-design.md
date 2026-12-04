# Audioguide : voix du musée générée avec ElevenLabs

Date : 4 décembre 2026 · Statut : en attente d'accord

## Pourquoi

La voix de l'audioguide dépend aujourd'hui du navigateur du visiteur (synthèse vocale). Mesuré le
4 décembre : un Chrome ouvert depuis longtemps lit le français avec la voix anglaise du système, et le
correctif actuel (« Google français » en priorité) envoie le texte à Google. L'équipe veut une voix
française naturelle, la même partout.

## Objectifs

- Une seule voix française de qualité, identique dans tous les navigateurs.
- Rien n'est envoyé à un tiers pendant l'écoute ; aucune clé dans le dépôt (public) ni sur Vercel.
- Le lecteur garde tout ce qu'il fait : sous-titre de la phrase, phrase suivante/précédente (J/L),
  recherche dans le texte, vitesse, volume, file, aléatoire, répétition, raccourcis.
- Temps exacts (plus de « ≈ ») quand la voix du musée est utilisée.

## Non-objectifs

- Pas d'appel à ElevenLabs depuis le site (ni navigateur, ni fonction Vercel).
- Pas de nouvelle dépendance npm : `fetch` et `process.loadEnvFile()` de Node suffisent.
- Pas de lecture de textes générés par le visiteur (l'atelier n'est pas lu).

## Anti-objectifs (échec même si « ça marche »)

- Onglet au-dessus de 50 Mo avec l'audioguide en lecture (cible interne ; limite du défi 300 Mo).
- Une clé ElevenLabs qui apparaît dans git, dans `dist/`, dans les journaux ou dans la conversation.
- Un fichier audio qui lit un ancien texte après modification d'un cartel.
- Un visiteur sans son parce qu'un fichier manque : la synthèse vocale du navigateur doit prendre le relais.

## Contraintes

- Mémoire : ≤ 300 Mo onglet + serveur ; cibles internes onglet < 50 Mo (pire valeur actuelle 48,75 Mo),
  serveur < 100 Mo. À mesurer avec `node scripts/measure-memory.mjs --audio`.
- CSP inchangée : `media-src 'self'` autorise déjà des fichiers audio servis par le site (pas de `blob:`).
- `server/server.mjs` : en-têtes de sécurité et CSP non modifiés. Ajouts nécessaires (validés avec ce
  document) : type `.mp3` → `audio/mpeg`, et réponses partielles `Range` (206) pour que le navigateur
  puisse se déplacer dans un MP3. Vercel gère déjà `Range`.
- Texte du site en français ; contenu 2027-2046 imaginé (inchangé).

## Approches envisagées

1. **Génération unique au moment de la construction (choisie par l'équipe).** Un script appelle
   ElevenLabs une fois par œuvre, enregistre un MP3 et les temps de début de chaque phrase. Coût unique
   (~11 000 caractères), aucune clé sur Vercel, rien envoyé à un tiers pendant l'écoute. Coût : quelques
   Mo de MP3 dans le dépôt, script à relancer quand un texte change, mémoire de l'onglet à re-mesurer.
2. Appel en direct via une fonction Vercel : crédits à chaque écoute, latence, clé sur Vercel, tiers
   contacté à chaque écoute. Écartée.
3. Garder la synthèse du navigateur : gratuite mais la voix dépend de l'appareil. Écartée (reste le secours).

## Conception

### 1. Texte lu : une seule source

Le texte d'une œuvre est construit aujourd'hui dans `trackFromOeuvre()` (`src/js/lib/listen.js`).
Il passe dans un module pur `src/js/lib/track-text.js` (`trackText(oeuvre)`), importé par `listen.js`
et par le script. Le découpage en phrases `sentences()` (aujourd'hui dans `player.js`) y va aussi, pour
que le script et le lecteur découpent exactement pareil.

### 2. Script `scripts/generate-voice.mjs` (`npm run voix`)

- Lit `ELEVENLABS_API_KEY` et `ELEVENLABS_VOICE_ID` dans `.env` avec `process.loadEnvFile()`
  (`.env` est ignoré par git ; il n'est jamais affiché). `--voices` liste les voix du compte
  (nom, accent, langue) pour aider à choisir l'identifiant.
- Pour chaque œuvre de `content/musee.mjs` : texte = `trackText()` ; empreinte = SHA-256 de
  (texte + voix + modèle), 12 caractères. Si l'empreinte du manifeste est la même, rien n'est appelé.
- Appel `POST https://api.elevenlabs.io/v1/text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_64`
  avec `model_id: "eleven_multilingual_v2"` (le plus stable pour la narration). Écrit
  `src/audio/<id>.mp3` (décodage de `audio_base64`).
- Temps des phrases : pour chaque phrase de `sentences(texte)`, position du premier caractère dans le
  texte envoyé → `alignment.character_start_times_seconds[position]`. Vérifie que `alignment.characters`
  recolle au texte envoyé ; sinon arrêt avec un message (pas de temps faux).
- Manifeste `src/data/voix.json` : `{ voix, modele, oeuvres: { <id>: { h, d, s: [débuts en s] } } }`
  (`h` empreinte, `d` durée en s arrondie à 0,01). Supprime les MP3 des œuvres qui n'existent plus.
- Un appel à la fois, arrêt net à la première erreur HTTP (affiche le statut et le message, jamais la clé).
- Résumé à la fin : œuvres générées, ignorées (inchangées), caractères envoyés.

### 3. Construction et serveur

- `scripts/build.mjs` copie `src/audio` vers `dist/audio` (pas de compression Brotli/gzip pour `.mp3`,
  déjà absente de `COMPRESSIBLE`). `voix.json` suit `data/` comme le reste.
- `server/server.mjs` : `.mp3` → `audio/mpeg` ; prise en charge de `Range: bytes=a-b` (206,
  `Content-Range`, `Accept-Ranges: bytes`, 416 si hors limites) en flux, sans tout charger en mémoire.
  Mêmes en-têtes de sécurité qu'aujourd'hui.
- `vercel.json` : cache `public, max-age=31536000, immutable` n'est PAS possible (noms non hachés) ;
  `/audio/(.*)` → `public, max-age=86400`. Même chose dans le serveur ; `test/vercel.test.mjs` vérifie
  l'égalité.

### 4. Lecteur (`src/js/lib/player.js`)

- Deux moteurs derrière la même interface : **fichier** (voix du musée) et **synthèse** (existant).
- Le manifeste `voix.json` est chargé au premier « Écouter » (en même temps que le lecteur). Une piste
  utilise le moteur fichier si son id est dans le manifeste ET que la voix choisie est « Voix du musée ».
  Sinon, synthèse comme aujourd'hui.
- Un seul `<audio>` (créé à la première écoute, `preload="auto"` seulement pour la piste en cours).
  - Phrase en cours = dernier début ≤ `currentTime` ; sous-titre, J/L, recherche (curseur) et temps
    calculés à partir de `currentTime`, `duration` et des débuts : temps exacts, sans « ≈ ».
  - Vitesse → `playbackRate` (hauteur conservée) ; volume/son → `volume`/`muted`.
  - Pause → `pause()` ; fin → piste suivante (file, aléatoire, répétition inchangés).
  - À la fermeture du lecteur : `pause()`, `removeAttribute('src')`, `load()` pour libérer le décodeur.
- Échec du fichier (erreur réseau, 404, décodage) : la même piste repart avec la synthèse à la même
  phrase, message parlé « Voix du musée indisponible : lecture avec la voix de l'appareil », et le
  fichier n'est pas réessayé pendant la session.
- Menu des voix : « Voix du musée » en premier (par défaut), puis les voix françaises de l'appareil.
- `voices.js` garde son ordre (« Google français » d'abord) : il ne sert plus qu'au secours.

### 5. Textes du site et documents

- Accessibilité : voix du musée générée avec ElevenLabs, fichiers servis par le site, sous-titre exact ;
  secours sur la voix de l'appareil.
- Confidentialité : pendant l'écoute, rien n'est envoyé à un tiers avec la voix du musée ; Google
  seulement si le visiteur choisit « Google français » ou en secours dans Chrome.
- Mentions légales : « Voix de l'audioguide générée avec ElevenLabs. »
  (À vérifier par l'équipe : conditions de son offre ElevenLabs, mention obligatoire, usage permis.)
- `docs/memoire.md` (nouvelle ligne de décision + mesures), README, CLAUDE.md (`npm run voix`),
  `scripts/measure.md` si le protocole change.

### 6. Tests

- Unitaires : `trackText()` (réel / imaginé / auteur), `sentences()` déplacé, calcul des débuts de
  phrases à partir d'un alignement (dont refus si l'alignement ne recolle pas), cohérence du manifeste
  (chaque entrée a une empreinte égale au texte actuel : un texte modifié sans relancer `npm run voix`
  fait échouer `npm test`), `Range` du serveur (206, 416, sans Range = 200).
- `check-player.mjs` : les sections existantes forcent la synthèse (manifeste intercepté) pour rester
  valables ; nouvelle section avec le vrai fichier : lecture réelle, sous-titre qui suit, J/L, curseur,
  vitesse, pause, fin de piste → suivante, temps sans « ≈ », 404 du MP3 → synthèse à la même phrase.
- `check-ui.mjs` et `check-responsive.mjs` inchangés, relancés.
- Mémoire : `measure-memory.mjs --audio` avec la voix du musée ; résultat dans `docs/memoire.md` et
  `src/js/data/mesures.js` seulement s'il change la pire valeur.

## Laissé au constructeur

- Choix de la voix : l'équipe choisit une voix française dans son compte ElevenLabs et met son
  identifiant dans `.env` (`ELEVENLABS_VOICE_ID`) ; sinon `--voices` aide à choisir.
- Débit MP3 : 64 kbit/s à 44,1 kHz pour commencer (~6 Mo pour ~13 min) ; baisser à 32 kbit/s si la
  taille ou la mémoire le demande, après écoute.

## Décisions prises par Claude (à vérifier)

- Modèle `eleven_multilingual_v2` plutôt que `eleven_v4` : documenté comme le plus stable en narration.
- Manifeste unique `voix.json` plutôt qu'un JSON par œuvre : une seule requête, quelques Ko.
- Pas de `blob:` (il faudrait changer la CSP) : d'où le `Range` côté serveur.
- Le manifeste garde aussi la longueur du texte lu (`l`). Le lecteur n'utilise le fichier que si la
  piste a exactement cette longueur : une piste de visite construite avec le seul résumé (œuvre pas
  encore chargée, `visite.js`) n'a pas le même texte que le MP3, elle passe donc par la synthèse au lieu
  d'afficher des sous-titres qui ne correspondent pas à la voix.
- Les MP3 sont versionnés dans le dépôt : Vercel construit depuis le dépôt et n'a pas la clé.
