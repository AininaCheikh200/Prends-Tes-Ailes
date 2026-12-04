# NightShift · Nuit de l'Info 2026

Museum of humanity's achievements 2006-2046 (national subject, `docs/defis/sujet-national-musee.md`),
built for the « Prends tes ailes ! » challenge: **≤ 300 MB total memory (browser tab + server)**.
Internal targets: Chrome tab < 50 MB, server RSS < 100 MB, flat memory over a long session.
Every change is judged against that budget. Full details: `README.md`, `docs/memoire.md`.

## Stack (do not change)
- Vanilla HTML/CSS/JS ES modules. **No framework, no runtime dependency, no CSS framework, no icon library,
  no web fonts.** Do not add React, Tailwind, shadcn, Radix, Lucide, etc. They break the challenge.
- Build: esbuild (`scripts/build.mjs`), precompressed Brotli/gzip. Images: sharp at build time only.
- Server: `node:http` with no framework (`server/server.mjs`), strict CSP (no inline script, no inline `style="..."`).
- Site text is in French.

## Commands
- `npm run dev`: serves `src/` (port from `PORT`, see `.claude/launch.json`: dev=5173, prod=8080)
- `npm run build`, then `npm start`: production on `dist/`
- `npm test`: node:test (`test/`)
- `node scripts/check-ui.mjs --url=http://127.0.0.1:8080`: 89 UI checks in real Chrome (prod server running)
- `node scripts/check-player.mjs` (55, real speech engine + museum voice files, French voice enforced) and `node scripts/check-responsive.mjs` (513, 8 viewports)
- `node scripts/measure-memory.mjs --audio`: memory with the audioguide playing (worst tab 54.75 MB headless with the museum voice, accepted: Chrome's audio playback costs ~2.6 MB)
- `node scripts/measure-memory.mjs`: memory measurement, protocol in `scripts/measure.md`
- `npm run lint` / `npm run format` / `npm run format:check`: ESLint + Prettier (dev only)
- A PostToolUse hook (`.claude/hooks/format-lint.mjs`) formats every edited file and runs `eslint --fix`;
  remaining ESLint errors come back as a blocking message: fix them before moving on.

## Audioguide
- `src/js/lib/player.js` is lazy-loaded by `listen.js` on the first « Écouter »; it lives in the shell across pages.
- Keep its DOM small (panel built only when open, diff-based render) and re-run `check-player.mjs` + `measure-memory.mjs --audio`.
- Deploy target: Vercel (`vercel.json`); `test/vercel.test.mjs` keeps its headers equal to `server/server.mjs`.

## Museum content
- Single source: `content/musee.mjs`. Then `npm run data` (validates, regenerates `src/data/musee/`, never edit those).
- Museum voice: `npm run voix` (ElevenLabs, key in `.env`, never read or print it) regenerates `src/audio/*.mp3` +
  `src/data/voix.json` for changed texts; `npm test` fails when they are stale. Synthesis is the fallback.
- 2006-2026 = real achievements only, verifiable facts. 2027-2046 = imagined (`futur: true`), no real person
  or organisation credited. `test/musee.test.mjs` enforces it.
- Pages load the index + only the room they show (`src/js/lib/musee-data.js`, bounded cache).

## Page contract (src/js/pages/*.js)
- `export const title` + `export default function mount(root, { signal, params })` (`params` from `/salle/:id`-style routes;
  pages that load data set `document.title` themselves and omit `title`)
- Every `addEventListener` passes `{ signal }`; timers/observers stop on `signal` abort.
- User data goes through `textContent`, never `innerHTML`. Lists > 50 items: `mountPaginatedList()`.
- Typography: `--fs-*` / `--step-*` variables, weights 400/600/700 only.
- `matchMedia()` once per module, never inside `mount()` (measured leak).
- New route: add to `routes` in `src/js/app.js`, `--routes` in `scripts/measure-memory.mjs`, `PAGES` in
  `scripts/check-ui.mjs`; re-measure, then update `docs/memoire.md` and `src/js/data/mesures.js`.

## Git workflow (user's rule: branches only, main after the user accepts)
- Remote: `origin` = github.com/AininaCheikh200/Prends-Tes-Ailes (public). `main` is the accepted version.
- Every change starts on a new branch from up-to-date `main`: `git switch main && git pull && git switch -c <type>/<topic>`
  (`feat/`, `fix/`, `docs/`, `chore/`). Commit and push only that branch (`git push -u origin <branch>`).
- Open a pull request with `gh pr create`, show the user what changed, and wait for their explicit yes.
- Only after that yes: merge the PR (`gh pr merge`), then `git switch main && git pull`.
- `.claude/hooks/guard-main.mjs` turns any commit/merge/rebase/reset on main, any push to main and `gh pr merge`
  into a permission prompt that only the user can accept. Never work around it.

## Don't touch without asking
- `server/server.mjs` security headers / CSP, `server/rate-limit.mjs`
- Memory flags in `package.json` `start` and `.claude/launch.json` (`--max-old-space-size=48 --lite-mode`)
- `Dockerfile` / `docker-compose.yml` limits (`mem_limit: 300m`, read-only FS, `cap_drop`)
- Measured numbers in `docs/memoire.md`: only replace them with new measurements, never estimate.

## Working style
- For orientation, read `docs/diagrams/modules.mmd` (which page imports which module; regenerate it with
  `npm run diagrams` after adding modules). Always read the code itself before changing it. The SVGs are for
  humans only (reads denied). The other `.mmd` files are hand-written summaries and may lag behind the code.
- Verify UI changes in the preview browser (launch config `dev` or `prod`), then run `check-ui.mjs`.
- Challenge texts (défis) go in `docs/defis/`; the `rubric-checker` agent reads them.
