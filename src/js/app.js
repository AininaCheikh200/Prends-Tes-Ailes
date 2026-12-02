// App shell: a tiny History-API router.
//
// Memory contract for every page module (src/js/pages/*.js):
//   export const title = 'Page title';
//   export default function mount(root, { signal }) { ...; return optionalCleanup }
// - The module is fetched with a dynamic import() only when its route is opened.
// - `signal` is aborted when the user leaves the page: every listener a page adds
//   must pass { signal }, and timers/observers must stop on signal 'abort'.
// - The router empties <main> on navigation, so only one page is ever in the DOM.

const routes = {
  '/': () => import('./pages/home.js'),
  '/memoire': () => import('./pages/memoire.js'),
  '/mentions-legales': () => import('./pages/mentions-legales.js'),
  '/confidentialite': () => import('./pages/confidentialite.js'),
};
const notFound = () => import('./pages/not-found.js');

const root = document.getElementById('app');
const app = new AbortController(); // app-lifetime listeners, kept for symmetry and teardown in tests
let current = null; // { ctrl, cleanup } of the mounted page, nothing else is retained
let navId = 0;

function teardown() {
  if (!current) return;
  current.ctrl.abort();
  try { current.cleanup?.(); } catch (err) { console.error(err); }
  current = null;
}

async function render(path, { focus = true } = {}) {
  const id = ++navId;
  teardown();
  let mod;
  try {
    mod = await (routes[path] ?? notFound)();
  } catch (err) {
    console.error(err);
    mod = { title: 'Erreur', default: (el) => { el.innerHTML = '<h1 tabindex="-1">Page indisponible</h1><p>Le chargement a échoué. Vérifiez votre connexion puis rechargez la page.</p>'; } };
  }
  if (id !== navId) return; // a newer navigation started while this module loaded

  const ctrl = new AbortController();
  root.replaceChildren();
  let cleanup;
  try {
    cleanup = await mod.default(root, { signal: ctrl.signal });
  } catch (err) {
    if (!ctrl.signal.aborted) console.error(err);
  }
  if (id !== navId) { ctrl.abort(); try { cleanup?.(); } catch {} return; }
  current = { ctrl, cleanup };

  document.title = mod.title ? `${mod.title} · NightShift` : 'NightShift · La Nuit de l\'Info 2026';
  for (const a of document.querySelectorAll('.site-header .nav a')) {
    if (a.getAttribute('href') === path) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (focus) (root.querySelector('h1') ?? root).focus({ preventScroll: true });
}

function normalise(pathname) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

// One delegated click listener for every internal link, instead of one per <a>.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href]');
  if (!a || a.target || a.hasAttribute('download')) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || /\.[a-z0-9]+$/i.test(url.pathname)) return;
  if (url.hash && url.pathname === location.pathname) return; // in-page anchor (skip link)
  e.preventDefault();
  const path = normalise(url.pathname);
  if (path !== location.pathname) history.pushState(null, '', path);
  window.scrollTo(0, 0);
  render(path);
}, { signal: app.signal });

window.addEventListener('popstate', () => render(normalise(location.pathname)), { signal: app.signal });

render(normalise(location.pathname), { focus: false });
