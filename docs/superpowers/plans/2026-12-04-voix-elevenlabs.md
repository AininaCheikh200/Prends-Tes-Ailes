# Voix du musée (ElevenLabs) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The audioguide plays pre-generated ElevenLabs MP3s (« Voix du musée ») with exact captions and times, and falls back to the browser voice.

**Architecture:** A local script turns each exhibit text into an MP3 plus sentence start times (manifest `src/data/voix.json`). The player keeps its character-position model; a file engine maps characters ↔ media time with the sentence starts, so captions, J/L, seek, queue and shortcuts work unchanged. The server learns `.mp3` and `Range`.

**Tech Stack:** Vanilla ES modules, Node 26 (`fetch`, `process.loadEnvFile`, `node:crypto`), node:test, CDP scripts.

**Spec:** `docs/superpowers/specs/2026-12-04-voix-elevenlabs-design.md`

## Global Constraints

- No runtime dependency, no framework; site text in French; CSP and security headers unchanged.
- Key only from `.env` (`ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`); never printed, logged or committed.
- Model `eleven_multilingual_v2`; `output_format=mp3_44100_64`; endpoint `/v1/text-to-speech/{voice}/with-timestamps`.
- Every listener passes `{ signal }` or lives for the app; no `matchMedia` in `mount()`; user text via `textContent`.
- Tab < 50 MB with the audioguide playing (`measure-memory.mjs --audio`); measured numbers only.
- Branch `feat/voix-elevenlabs`; PR; merge only after the user's yes.

## Review Focus

- A text edited in `content/musee.mjs` without `npm run voix`: `npm test` must fail naming the exhibit (Task 3).
- A visit track built from the summary only (`visite.js`, exhibit not loaded): must use synthesis, captions must match (Task 5, length check `l`).
- MP3 404 / network cut mid-track: same sentence continues with synthesis, file not retried this session (Task 5).
- Seeking/J/L/rate change while paused in file mode: position kept, no audio starts (Task 5).
- `Range` with an end beyond the file or malformed header: 416, never a crash or a full-file 206 lie (Task 4).

---

### Task 1: Shared track text and sentence splitter

**Files:**
- Create: `src/js/lib/track-text.js`
- Modify: `src/js/lib/listen.js` (use `trackText`), `src/js/lib/player.js` (import `sentences` instead of defining it)
- Test: `test/track-text.test.mjs`

**Interfaces:**
- Produces: `trackText(oeuvre) -> string` (exactly today's template in `trackFromOeuvre`, single spaces); `sentences(text) -> string[]` (moved verbatim from `player.js`).

- [ ] **Step 1: Write failing tests** `trackText`: real exhibit → starts `"<titre>. En <annee>. "`; `futur: true` → `"Souvenir du futur, imaginé, en <annee>."`; with `qui` → `"<qui>. "` before the text. `sentences`: `"Un. Deux ! Trois…"` → 3 parts; a 300-char sentence with `;` is split.
- [ ] **Step 2:** `node --test test/track-text.test.mjs` → FAIL (module missing).
- [ ] **Step 3:** Create the module; `listen.js` and `player.js` import from it.
- [ ] **Step 4:** `npm test` → all pass; `node scripts/check-player.mjs --url=…` → 41/41 (behaviour unchanged).
- [ ] **Step 5:** Commit `Share the audioguide text and sentence splitter`.

### Task 2: Alignment → sentence start times, and content hash

**Files:**
- Create: `scripts/lib/voix.mjs`
- Test: `test/voix.test.mjs`

**Interfaces:**
- Consumes: `sentences()` (Task 1).
- Produces: `sentenceStarts(text, alignment) -> number[]` (seconds, one per sentence, first = 0 or the first char time); throws `Error('alignement')` if `alignment.characters.join('') !== text`. `trackHash(text, voice, model) -> string` (SHA-256 hex, first 12 chars). `MODEL = 'eleven_multilingual_v2'`.

- [ ] **Step 1: Failing tests:** text `"Un. Deux."` with alignment chars of that text and start times `0,0.1,…` → `[0, time at index 4]`; mismatching characters → throws; `trackHash` stable for equal input, different when voice changes, length 12.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement (position of each sentence = running `indexOf` from the previous end). **Step 4:** run → PASS. **Step 5:** commit.

### Task 3: Generation script, manifest, build copy, staleness test

**Files:**
- Create: `scripts/generate-voice.mjs`, `src/audio/.gitkeep`
- Modify: `package.json` (`"voix": "node scripts/generate-voice.mjs"`), `scripts/build.mjs` (copy list adds `'audio'`), `test/musee.test.mjs` (manifest check)

**Interfaces:**
- Consumes: `trackText`, `sentences`, `sentenceStarts`, `trackHash`, `MODEL`; exhibits from `content/musee.mjs`.
- Produces: `src/audio/<id>.mp3`; `src/data/voix.json` = `{ "voix": "<voice id>", "modele": "<model>", "oeuvres": { "<id>": { "h": "<hash12>", "l": <text length>, "d": <duration s, 2 decimals>, "s": [<starts>] } } }` (absent file = no museum voice yet).

- [ ] **Step 1: Failing test** in `musee.test.mjs`: if `src/data/voix.json` exists, every entry's `h` equals `trackHash(trackText(exhibit), voix, modele)` and `l` equals the text length, and `src/audio/<id>.mp3` exists; message names the exhibit id. (Passes trivially until generation; verify by writing a fake manifest with a wrong hash in a temp copy → FAIL, then remove.)
- [ ] **Step 2:** Script: `process.loadEnvFile('.env')` inside try; missing key → exit 1 with « Ajoutez ELEVENLABS_API_KEY dans .env ». `--voices` → `GET /v2/voices` (header `xi-api-key`), print name, voice_id, labels.accent/language, sorted French first; no generation. Default: for each exhibit, skip when hash unchanged; else POST with `{ text, model_id: MODEL }`; write MP3 from `audio_base64`; `d` = last `character_end_times_seconds`; stop on first non-2xx printing status + response `detail.message` (never headers). Remove MP3s and entries of unknown ids. Print generated / unchanged / characters sent.
- [ ] **Step 3:** Without a key: `npm run voix` → exit 1 with the French message, nothing written.
- [ ] **Step 4:** `npm run build` → `dist/audio/` exists. `npm test` → pass. Commit.
- [ ] **Step 5 (user's key, later):** `npm run voix` → 37 MP3s, manifest; `npm test` → pass; commit the MP3s and `voix.json`.

### Task 4: Server `.mp3` + Range; Vercel cache

**Files:**
- Modify: `server/server.mjs` (TYPES `.mp3: 'audio/mpeg'`; Range in the file-serving function), `vercel.json` (`/audio/(.*)` → `public, max-age=3600`, same as the server's non-hashed default)
- Test: `test/server.test.mjs`, `test/vercel.test.mjs`

**Interfaces:**
- Produces: for non-compressible files, `Accept-Ranges: bytes`; `Range: bytes=a-b|a-|-n` → 206 with `Content-Range: bytes a-b/size` and streamed slice (`createReadStream(..., { start, end })`); unsatisfiable or malformed → 416 with `Content-Range: bytes */size`; no Range → 200 as today. Security headers unchanged.

- [ ] **Step 1: Failing tests** (start the server on a temp root with a 1000-byte `x.mp3`): `bytes=0-99` → 206, length 100, `Content-Range: bytes 0-99/1000`, `Content-Type: audio/mpeg`; `bytes=900-` → 100 bytes; `bytes=-10` → last 10; `bytes=2000-` → 416; `bytes=abc` → 416; no Range → 200 + `Accept-Ranges`; CSP header still present on 206. Vercel: an `/audio/(.*)` header block exists.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** `npm test` → pass. **Step 5:** commit.

### Task 5: Player file engine, voice menu, fallback

**Files:**
- Modify: `src/js/lib/player.js`, `src/js/lib/listen.js` (`loadPlayer` also fetches `/data/voix.json` once, ignored on failure)
- Test: `scripts/check-player.mjs`

**Interfaces:**
- Consumes: manifest shape (Task 3), `sentences` (Task 1), Range (Task 4).
- Produces (player internals): `MUSEUM = 'musee'` voice value; `setManifest(json)`; `useFile(track) -> boolean` (`state.voiceURI === MUSEUM && entry && entry.l === track.text.length && !fileFailed.has(track.id)`); `timeAt(track, chars) -> seconds` and `charsAt(track, seconds) -> chars` (linear inside a sentence between `s[i]`/`starts[i]` and the next start, or `d`/`total` for the last).

- [ ] **Step 1: Failing checks** in `check-player.mjs`: existing sections intercept `/data/voix.json` with 404 (`Fetch.enable` pattern) so they still test synthesis; new section 11 with a test manifest + MP3 served from the real build (needs Task 3 step 5, or a fixture `test/fixtures/voix/` with one short MP3 generated by macOS `say` + `afconvert` and hand-made starts): real playback (`audio.currentTime` advances), caption = sentence at current time, `L` jumps to next start, slider seek, rate 1.5 → `playbackRate`, pause keeps time, track end → next track, times without « ≈ », MP3 404 → synthesis at the same sentence with a French voice and status playing, file not requested again.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement: one lazily created `Audio` (never in the DOM); `speakCurrent` → file branch when `useFile`; `charPosition`, `freeze`, `seek`, `skipSentence`, `setRate`, `setVolume`, `toggleMute`, `stopSpeech` handle file mode (volume/rate applied live, no restart); `timeupdate` updates `state.chunk`; `ended` → `trackEnded()`; `error` → `fileFailed.add(id)`, `liveMessage('Voix du musée indisponible : lecture avec la voix de l’appareil')`, `speakCurrent()`; closing the player → `pause()`, `removeAttribute('src')`, `load()`. Menu: first option « Voix du musée » (value `musee`) when a manifest is loaded, default selected; snapshot `exact: true` in file mode.
- [ ] **Step 4:** `check-player.mjs` all pass; `check-ui.mjs` 89/89; `check-responsive.mjs` 513/513. **Step 5:** commit.

### Task 6: Pages, docs, memory

**Files:**
- Modify: `src/js/pages/accessibilite.js`, `src/js/pages/confidentialite.js`, `src/js/pages/mentions-legales.js`, `docs/memoire.md`, `README.md`, `CLAUDE.md`, `src/js/data/mesures.js` (only if the worst value changes)

- [ ] **Step 1:** Texts per spec §5 (French). **Step 2:** `node scripts/measure-memory.mjs --audio` with the museum voice playing; record the numbers as measured. **Step 3:** lint, prettier, all suites. **Step 4:** commit, push, PR.
