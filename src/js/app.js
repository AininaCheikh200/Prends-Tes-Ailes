// App shell: a tiny History-API router.
//
// Memory contract for every page module (src/js/pages/*.js):
//   export const title = 'Page title';
//   export default function mount(root, { signal, initial }) { ...; return optionalCleanup }
// - The module is fetched with a dynamic import() only when its route is opened.
// - `signal` is aborted when the user leaves the page: every listener a page adds
//   must pass { signal }, and timers/observers must stop on signal 'abort'.
// - The router empties <main> on navigation, so only one page is ever in the DOM.
//
// Motion: page changes use the native View Transitions API (no library): the old view
// fades out, the new one fades in, and the menu indicator slides to the new link.
// Skipped entirely with prefers-reduced-motion or in browsers without the API.
import { logNavigation } from './lib/nav-log.js';

// [pattern, loader, menu section]. ":name" segments become params passed to mount().
const routes = [
  ['/', () => import('./pages/musee.js'), '/'],
  ['/salle/:id', () => import('./pages/salle.js'), '/'],
  ['/collection', () => import('./pages/collection.js'), '/collection'],
  ['/oeuvre/:id', () => import('./pages/oeuvre.js'), '/collection'],
  ['/visites', () => import('./pages/visites.js'), '/visites'],
  ['/visite/:id', () => import('./pages/visite.js'), '/visites'],
  ['/coulisses', () => import('./pages/coulisses.js'), '/coulisses'],
  ['/memoire', () => import('./pages/memoire.js'), '/coulisses'],
  ['/accessibilite', () => import('./pages/accessibilite.js'), null],
  ['/mentions-legales', () => import('./pages/mentions-legales.js'), null],
  ['/confidentialite', () => import('./pages/confidentialite.js'), null],
].map(([pattern, load, section]) => ({ pattern, parts: pattern.split('/'), load, section }));
const notFound = { pattern: '*', load: () => import('./pages/not-found.js'), section: null };

function match(path) {
  const parts = path.split('/');
  for (const r of routes) {
    if (r.parts.length !== parts.length) continue;
    const params = {};
    if (
      r.parts.every((p, i) => {
        if (p.startsWith(':')) {
          try {
            params[p.slice(1)] = decodeURIComponent(parts[i]);
          } catch {
            return false;
          }
          return parts[i] !== '';
        }
        return p === parts[i];
      })
    )
      return { route: r, params };
  }
  return { route: notFound, params: {} };
}

const root = document.getElementById('app');
const header = document.querySelector('.site-header');
const menuButton = header.querySelector('.menu-toggle');
const progress = document.querySelector('.route-progress');
const navLinks = [...document.querySelectorAll('.site-header .nav a')];
const ink = document.createElement('span');
ink.className = 'nav-ink';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const app = new AbortController(); // app-lifetime listeners
const loaded = new Set(); // route keys whose module is already in the module map (max = number of routes)
let current = null; // { ctrl, cleanup } of the mounted page, nothing else is retained
let requestedPath = null; // target of the latest navigation, set as soon as it starts
let navId = 0;

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function teardown() {
  if (!current) return;
  current.ctrl.abort();
  try {
    current.cleanup?.();
  } catch (err) {
    console.error(err);
  }
  current = null;
}

function setMenu(open) {
  header.classList.toggle('is-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
}

function updateNav(section) {
  let active = null;
  for (const a of navLinks) {
    if (a.getAttribute('href') === section) {
      a.setAttribute('aria-current', 'page');
      active = a;
    } else a.removeAttribute('aria-current');
  }
  if (active) active.append(ink);
  else ink.remove();
}

// Shown when a page module cannot be downloaded (offline, deploy in progress...).
const failedPage = {
  title: 'Chargement impossible',
  default(el, { signal }) {
    el.innerHTML = `<div class="wrap lost"><div class="lost-copy">
      <p class="lost-code">ERREUR DE CHARGEMENT</p>
      <h1 tabindex="-1">Cette page n'a pas pu être chargée</h1>
      <p class="lead">Le fichier de la page n'est pas arrivé jusqu'à votre navigateur. Vérifiez votre connexion, puis réessayez.</p>
      <button class="btn btn-primary" type="button">Réessayer</button>
    </div></div>`;
    el.querySelector('button').addEventListener('click', () => location.reload(), { signal });
  },
};

async function render(path, { hash = '', focus = true, animate = true, initial = false } = {}) {
  const id = ++navId;
  requestedPath = path;
  setMenu(false);
  const t0 = performance.now();
  const { route, params } = match(path);
  const key = route.pattern;
  const firstLoad = !loaded.has(key);

  // The loading bar only appears if the module is slow to arrive, so fast navigations never flash.
  const slow = setTimeout(() => progress.classList.add('is-loading'), 150);
  let mod;
  try {
    mod = await route.load();
    loaded.add(key);
  } catch (err) {
    console.error(err);
    mod = failedPage;
  } finally {
    clearTimeout(slow);
    progress.classList.remove('is-loading');
  }
  if (id !== navId) return; // a newer navigation started while this module loaded
  const loadMs = performance.now() - t0;

  let target = null;
  const swap = async () => {
    if (id !== navId) return;
    teardown();
    const ctrl = new AbortController();
    root.replaceChildren();
    let cleanup;
    try {
      cleanup = await mod.default(root, { signal: ctrl.signal, initial, params });
    } catch (err) {
      if (!ctrl.signal.aborted) console.error(err);
    }
    if (id !== navId) {
      ctrl.abort();
      try {
        cleanup?.();
      } catch {}
      return;
    }
    current = { ctrl, cleanup };
    // A page may set a more precise title itself (room or exhibit name) through document.title.
    const pageTitle = typeof mod.title === 'function' ? mod.title(params) : mod.title;
    if (pageTitle !== undefined)
      document.title = pageTitle ? `${pageTitle} · NightShift` : 'Le musée du futur · NightShift';
    updateNav(route.section);
    target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (target) target.scrollIntoView({ behavior: 'instant' });
    else window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const motion = animate && !reduceMotion.matches && !document.hidden && 'startViewTransition' in document;
  if (motion) {
    const vt = document.startViewTransition(swap);
    vt.ready.catch(() => {});
    vt.finished.catch(() => {});
    // The swap runs on the next rendered frame. If the window produces no frames (occluded,
    // minimised but still "visible"), skipping the transition runs the swap right away:
    // navigation never depends on animation.
    const guard = setTimeout(() => vt.skipTransition(), 400);
    await vt.updateCallbackDone.catch(() => {});
    clearTimeout(guard);
  } else {
    await swap();
  }
  if (id !== navId) return;

  if (focus) (root.querySelector('h1') ?? root).focus({ preventScroll: true });
  logNavigation({
    path,
    title: document.title.replace(/ · NightShift$/, ''),
    firstLoad,
    loadMs,
    totalMs: performance.now() - t0,
    elements: document.getElementsByTagName('*').length,
  });
}

function normalise(pathname) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

// One delegated click listener for every internal link, instead of one per <a>.
document.addEventListener(
  'click',
  (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.('a[href]');
    if (!a || a.target || a.hasAttribute('download')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || /\.[a-z0-9]+$/i.test(url.pathname)) return;
    const path = normalise(url.pathname);
    // Compare with the latest *requested* page, not the one on screen: while a navigation is
    // in flight, a click on the page still displayed must start a new navigation.
    if (path === requestedPath) {
      if (url.hash) return; // in-page anchor: native scroll (smooth unless reduced motion)
      e.preventDefault(); // link to the current page: back to the top instead of re-rendering
      window.scrollTo({ top: 0 });
      root.querySelector('h1')?.focus({ preventScroll: true });
      return;
    }
    e.preventDefault();
    history.pushState(null, '', path + url.hash);
    render(path, { hash: url.hash });
  },
  { signal: app.signal },
);

// Mobile menu: toggled by its button, closed by Escape, a click outside, or any navigation.
menuButton.addEventListener('click', () => setMenu(!header.classList.contains('is-open')), { signal: app.signal });
document.addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Escape' && header.classList.contains('is-open')) {
      setMenu(false);
      menuButton.focus();
    }
  },
  { signal: app.signal },
);
document.addEventListener(
  'pointerdown',
  (e) => {
    if (header.classList.contains('is-open') && !header.contains(e.target)) setMenu(false);
  },
  { signal: app.signal },
);

window.addEventListener(
  'popstate',
  () => {
    const path = normalise(location.pathname);
    if (path === requestedPath) return; // only the #fragment changed
    render(path, { hash: location.hash });
  },
  { signal: app.signal },
);

render(normalise(location.pathname), { hash: location.hash, focus: false, animate: false, initial: true });
