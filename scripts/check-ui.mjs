// End-to-end UI checks in a real Chrome (headless), no dependency.
//   npm run build && npm start          # in another terminal
//   node scripts/check-ui.mjs --url=http://127.0.0.1:8080
// Exit code 1 if any check fails. See scripts/measure.md.
import { launchChrome, sleep } from './lib/chrome.mjs';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const BASE = arg('url', 'http://127.0.0.1:8080');
const PAGES = {
  '/': 'Le musée des réussites',
  '/salle/espace': 'L’espace',
  '/oeuvre/crispr': 'Les ciseaux génétiques',
  '/collection': 'Collection',
  '/visites': 'Visites guidées',
  '/visite/express': 'La visite express',
  '/coulisses': 'Les coulisses du musée',
  '/salle/inconnue': 'Cette salle n’existe pas',
  '/oeuvre/inconnue': 'Cette œuvre n’est pas exposée',
  '/accessibilite': 'Accessibilité',
  '/memoire': 'Mémoire de cet onglet',
  '/mentions-legales': 'Mentions légales',
  '/confidentialite': 'Confidentialité et cookies',
  '/page-inexistante': "Cette page n'existe pas",
};
const VIEWPORTS = [
  [375, 812, true],
  [768, 1024, true],
  [1280, 800, false],
  [1920, 1080, false],
];

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${name}${detail ? ` (${detail})` : ''}`);
};

const browser = await launchChrome({ chrome: arg('chrome', undefined) });
const page = await browser.newPage();
const { s, evaluate } = page;
const problems = [];
page.on('Runtime.exceptionThrown', (p) =>
  problems.push(`exception: ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`),
);
page.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error') problems.push(`console.error: ${p.args.map((a) => a.value ?? a.description).join(' ')}`);
});
await s('Log.enable');
page.on('Log.entryAdded', (p) => {
  if (p.entry.level === 'error') problems.push(`log: ${p.entry.text}`);
}); // CSP violations, 404 resources

// Waits until the page heading starts with the expected text (museum pages load data first).
async function waitH1(expected, timeout = 3000) {
  for (let t = 0; t < timeout; t += 100) {
    const h = await evaluate("document.querySelector('main h1')?.textContent ?? ''");
    if (h.startsWith(expected)) return h;
    await sleep(100);
  }
  return evaluate("document.querySelector('main h1')?.textContent ?? ''");
}

const setViewport = (w, h, mobile) =>
  s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });

// 1. Every page, every viewport: renders its heading, no horizontal overflow.
for (const [w, h, mobile] of VIEWPORTS) {
  await setViewport(w, h, mobile);
  for (const [path, title] of Object.entries(PAGES)) {
    await page.navigate(BASE + path);
    await waitH1(title);
    await sleep(150);
    const r = await evaluate(
      `({ h1: document.querySelector('main h1')?.textContent ?? '', sw: document.documentElement.scrollWidth, iw: innerWidth, small: [...document.querySelectorAll('main *')].filter(e => e.childElementCount === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).length })`,
    );
    check(
      `${w}px ${path}`,
      r.h1.startsWith(title) && r.sw <= r.iw && r.small === 0,
      `${r.sw}/${r.iw}px${r.small ? `, ${r.small} textes < 12px` : ''}`,
    );
  }
}
await setViewport(1280, 800, false);

// 2. Rapid navigation: the page on screen always matches the last link clicked.
await page.navigate(BASE + '/');
await sleep(300);
const race = await evaluate(`(async () => {
  const expect = ${JSON.stringify(PAGES)};
  const links = Object.keys(expect);
  const click = (href) => { const a = document.createElement('a'); a.href = href; document.body.append(a); a.click(); a.remove(); };
  let fails = 0;
  for (let t = 0; t < 40; t++) {
    let last;
    const n = 2 + Math.floor(Math.random() * 10);
    for (let i = 0; i < n; i++) { last = links[Math.floor(Math.random() * links.length)]; click(last); await new Promise(r => setTimeout(r, Math.random() * 40)); }
    await new Promise(r => setTimeout(r, 700));
    const h = document.querySelector('main h1')?.textContent ?? '';
    if (location.pathname !== last || !h.startsWith(expect[last]) || document.querySelectorAll('main h1').length !== 1 || document.querySelectorAll('.nav-ink').length > 1) fails++;
  }
  return fails;
})()`);
check('40 rafales de clics rapides : la bonne page est affichée', race === 0, `${race} échec(s)`);

// 3. Navigation state: title, active link, focus on the heading.
await evaluate('document.querySelector(\'.site-header a[href="/collection"]\').click()');
await waitH1('Collection');
await sleep(300);
const nav = await evaluate(
  "({ title: document.title, current: document.querySelector('[aria-current=page]')?.textContent, ink: document.querySelector('.nav-ink')?.parentElement?.textContent, focus: document.activeElement.tagName })",
);
check(
  'menu : titre, lien actif, indicateur, focus sur le h1',
  nav.title === 'Collection · NightShift' &&
    nav.current === 'Collection' &&
    nav.ink === 'Collection' &&
    nav.focus === 'H1',
  JSON.stringify(nav),
);

// 4. Journal of navigations records the real history.
await page.navigate(BASE + '/memoire');
await waitH1('Mémoire');
await sleep(600);
const journal = await evaluate("document.querySelectorAll('[data-k=journal] tr').length");
check('journal des navigations rempli (10 max)', journal > 0 && journal <= 10, `${journal} lignes`);

// 5. Precise measurement button: loading then success state.
await evaluate("document.querySelector('[data-k=measure]').click()");
const busy = await evaluate(
  "document.querySelector('[data-k=measure]').disabled && !!document.querySelector('[data-k=measure] .spinner')",
);
let measured = null;
for (let i = 0; i < 50 && !measured; i++) {
  await sleep(500);
  measured = await evaluate(
    "document.querySelector('.metric-note.is-ok') ? document.querySelector('[data-k=uasm]').textContent + ' ' + document.querySelector('[data-k=uasmUnit]').textContent : null",
  );
}
check('bouton Mesurer : état de chargement puis succès', busy && !!measured, measured ?? 'pas de résultat en 25 s');

// 6. Legal page on mobile: collapsible contents, closes after choosing a section, active section.
await setViewport(375, 812, true);
await page.navigate(BASE + '/confidentialite');
await sleep(300);
const toc0 = await evaluate("document.querySelector('.toc').open");
await evaluate("document.querySelector('.toc summary').click()");
const toc1 = await evaluate("document.querySelector('.toc').open");
await evaluate('document.querySelector(\'.toc a[href="#droits"]\').click()');
await sleep(900);
const toc2 = await evaluate(
  "({ open: document.querySelector('.toc').open, current: document.querySelector('.toc a[aria-current=true]')?.getAttribute('href'), notice: !document.querySelector('.notice').hidden })",
);
check(
  "sommaire mobile : fermé, s'ouvre, se referme après un choix",
  toc0 === false && toc1 === true && toc2.open === false,
  JSON.stringify({ toc0, toc1, ...toc2 }),
);
check('section active suivie au défilement', toc2.current === '#droits', toc2.current);
check('avertissement des informations à compléter affiché', toc2.notice);
await setViewport(1280, 800, false);

// 7. Keyboard: first Tab reaches the skip link.
await page.navigate(BASE + '/');
await s('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
await s('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
check("clavier : premier Tab sur le lien d'évitement", (await evaluate('document.activeElement.className')) === 'skip');

// 8. HTML in the URL is displayed as text on the 404 page.
await page.navigate(BASE + '/%3Cimg%20src=x%20onerror=alert(1)%3E');
await sleep(300);
check("404 : HTML de l'adresse non interprété", (await evaluate("document.querySelectorAll('main img').length")) === 0);

// 9. Museum features.
await page.navigate(BASE + '/');
await waitH1('Le musée');
await sleep(400);
const home = await evaluate(
  "({ dots: document.querySelectorAll('.frise-dot a').length, futurs: document.querySelectorAll('.frise-dot.is-futur').length, rooms: document.querySelectorAll('.plan .room-card').length, eph: !!document.querySelector('.room-card--ephemere'), tours: document.querySelectorAll('.tour-cards .tour-card').length })",
);
check(
  'accueil : frise de 37 œuvres dont 11 imaginées, 6 salles + éphémère, 3 visites',
  home.dots === 37 && home.futurs === 11 && home.rooms === 7 && home.eph && home.tours === 3,
  JSON.stringify(home),
);

const plan = await evaluate(
  "({ insolite: document.querySelector('.room-card--insolite .room-num')?.textContent, eph: document.querySelector('.room-card--ephemere .room-count')?.textContent })",
);
check(
  'plan : collection insolite distincte, exposition éphémère « jusqu’au lever du soleil »',
  /collection insolite/.test(plan.insolite ?? '') && /lever du soleil/.test(plan.eph ?? ''),
  JSON.stringify(plan),
);

// Atelier du futur: validation, focus on the first error, then the visitor's text shown as text.
await evaluate("document.querySelector('.atelier-form button[type=submit]').click()");
await sleep(150);
const a0 = await evaluate(
  "({ errors: [...document.querySelectorAll('.atelier-form .field-error')].filter(e => !e.hidden).length, invalid: document.querySelectorAll('.atelier-form [aria-invalid=true]').length, focus: document.activeElement.name })",
);
await evaluate(
  `(() => { const f = document.querySelector('.atelier-form');
    f.titre.value = '<img src=x onerror=alert(1)> Le vélo solaire';
    f.annee.value = '2041';
    f.texte.value = 'Un vélo qui recharge la ville en roulant, conçu dans un atelier de quartier.';
    f.texte.dispatchEvent(new Event('input', { bubbles: true }));
    f.querySelector('button[type=submit]').click(); })()`,
);
await sleep(300);
const a1 = await evaluate(
  "({ title: document.querySelector('.atelier-card-title')?.textContent, imgs: document.querySelectorAll('main img').length, year: document.querySelector('.atelier-card .cartel-year')?.textContent, errors: [...document.querySelectorAll('.atelier-form .field-error')].filter(e => !e.hidden).length, count: document.getElementById('atelier-texte-count').textContent })",
);
check(
  'atelier du futur : 2 erreurs (année valide par défaut) et focus sur le premier champ',
  a0.errors === 2 && a0.invalid === 2 && a0.focus === 'titre',
  JSON.stringify(a0),
);
check(
  'atelier du futur : cartel exposé, HTML saisi affiché comme du texte',
  a1.title?.startsWith('<img') &&
    a1.imgs === 0 &&
    a1.year === '2041' &&
    a1.errors === 0 &&
    a1.count === '76 / 280 caractères',
  JSON.stringify(a1),
);

await page.navigate(BASE + '/visite/souvenirs-du-futur');
await waitH1('Souvenirs du futur');
await sleep(300);
const ephem = await evaluate(
  "({ banner: document.querySelector('.ephemere-banner')?.textContent ?? '', resurface: !!document.querySelector('.tour-card-step.is-futur.resurface') })",
);
check(
  'exposition éphémère : bandeau « lever du soleil », souvenirs qui ressurgissent',
  /lever du soleil/.test(ephem.banner) && ephem.resurface,
  JSON.stringify(ephem),
);
await page.navigate(BASE + '/oeuvre/premier-pas-mars');
await waitH1('Les premiers pas sur Mars');
check(
  'cartel imaginé : marqué « is-futur », badge imaginé',
  await evaluate(
    "!!document.querySelector('.cartel.is-futur') && /imaginé/.test(document.querySelector('.cartel .badge')?.textContent ?? '')",
  ),
);

await page.navigate(BASE + '/collection');
await waitH1('Collection');
await sleep(300);
const col = async (expr) => {
  await evaluate(expr);
  await sleep(350);
  return evaluate(
    "({ count: document.querySelector('.collection-count').textContent, items: document.querySelectorAll('.list > li').length, pager: document.querySelector('.pager span')?.textContent ?? '', url: location.search })",
  );
};
const c0 = await col('0');
const c1 = await col(
  "document.querySelector('input[name=q]').value = 'comete'; document.querySelector('input[name=q]').dispatchEvent(new Event('input', { bubbles: true }))",
);
const c2 = await col(
  "document.querySelector('input[name=q]').value = ''; document.querySelector('select[name=salle]').value = 'espace'; document.querySelector('select[name=salle]').dispatchEvent(new Event('input', { bubbles: true }))",
);
const c3 = await col(
  "document.querySelector('select[name=salle]').value = ''; document.querySelector('input[name=type][value=futur]').click()",
);
check('collection : 12 par page sur 4 pages', c0.items === 12 && c0.pager === 'Page 1 sur 4', JSON.stringify(c0));
check(
  'collection : recherche sans accents (« comete »)',
  c1.items === 1 && c1.url.includes('q=comete'),
  JSON.stringify(c1),
);
check(
  'collection : filtre par salle et filtre « imaginées »',
  c2.items === 7 && c3.items === 11,
  `${c2.items} / ${c3.items}`,
);

await page.navigate(BASE + '/visite/express');
await waitH1('La visite express');
await sleep(300);
const key = async (k) => {
  await s('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: k,
    code: k,
    windowsVirtualKeyCode: k === 'ArrowRight' ? 39 : 37,
  });
  await s('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: k,
    code: k,
    windowsVirtualKeyCode: k === 'ArrowRight' ? 39 : 37,
  });
  await sleep(350);
  return evaluate(
    "({ count: document.querySelector('.tour-count').textContent, h2: document.querySelector('.tour-stage h2')?.textContent, url: location.search })",
  );
};
await key('ArrowRight');
const t2 = await key('ArrowRight');
for (let i = 0; i < 4; i++) await key('ArrowRight');
const tEnd = await key('ArrowRight');
const cta = await evaluate('!!document.querySelector(\'.tour-build a[href="/#atelier"]\')');
check(
  'visite : flèches du clavier, étape dans l’URL, état « visite terminée »',
  t2.count === 'Étape 3 sur 6' && t2.url === '?etape=3' && tEnd.h2 === 'Visite terminée' && cta,
  `${t2.count} ${t2.url} / ${tEnd.h2}`,
);

await page.navigate(BASE + '/oeuvre/philae');
await waitH1('Se poser sur une comète');
await sleep(300);
const cartel = await evaluate(
  "({ rooms: performance.getEntriesByType('resource').filter(r => r.name.includes('/data/musee/salles/')).map(r => new URL(r.name).pathname), audio: !!document.querySelector('.audioguide') || typeof speechSynthesis === 'undefined', badge: document.querySelector('.cartel .badge')?.textContent })",
);
check(
  'cartel : un seul fichier de salle téléchargé, badge réel, audioguide',
  cartel.rooms.length === 1 && cartel.badge === 'Réussite réelle' && cartel.audio,
  JSON.stringify(cartel),
);

await setViewport(375, 812, true);
await page.navigate(BASE + '/');
await waitH1('Le musée');
const m0 = await evaluate(
  "({ expanded: document.querySelector('.menu-toggle').getAttribute('aria-expanded'), visible: getComputedStyle(document.getElementById('site-nav')).visibility })",
);
await evaluate("document.querySelector('.menu-toggle').click()");
await sleep(250);
const m1 = await evaluate(
  "({ expanded: document.querySelector('.menu-toggle').getAttribute('aria-expanded'), visible: getComputedStyle(document.getElementById('site-nav')).visibility })",
);
await evaluate('document.querySelector(\'#site-nav a[href="/visites"]\').click()');
await waitH1('Visites guidées');
await sleep(250);
const m2 = await evaluate(
  "({ expanded: document.querySelector('.menu-toggle').getAttribute('aria-expanded'), path: location.pathname })",
);
check(
  'menu mobile : fermé, s’ouvre, se referme après la navigation',
  m0.visible === 'hidden' &&
    m1.expanded === 'true' &&
    m1.visible === 'visible' &&
    m2.expanded === 'false' &&
    m2.path === '/visites',
  JSON.stringify({ m0, m1, m2 }),
);
await setViewport(1280, 800, false);

// Share button: clipboard (desktop), system share sheet (phones), and the fallback message.
await s('Browser.grantPermissions', {
  origin: new URL(BASE).origin,
  permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
}).catch(() => {});
await page.navigate(BASE + '/oeuvre/dart');
await waitH1('Pousser un astéroïde');
await evaluate('delete Navigator.prototype.share');
await evaluate(
  "[...document.querySelectorAll('.cartel-actions button')].find(b => b.textContent.includes('Partager')).click()",
);
await sleep(300);
const copied = await evaluate(
  "(async () => ({ label: [...document.querySelectorAll('.cartel-actions button')].find(b => b.textContent.includes('Lien copié'))?.textContent.trim(), clip: await navigator.clipboard.readText() }))()",
);
check(
  'partager (ordinateur) : lien copié dans le presse-papiers',
  copied.label === 'Lien copié' && copied.clip.endsWith('/oeuvre/dart'),
  JSON.stringify(copied),
);
await evaluate(
  'navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; navigator.canShare = () => true;',
);
await sleep(2700);
await evaluate(
  "[...document.querySelectorAll('.cartel-actions button')].find(b => b.textContent.includes('Partager')).click()",
);
await sleep(200);
const shared = await evaluate('window.__shared');
check(
  'partager (téléphone) : feuille de partage du système avec titre et lien',
  shared?.url?.endsWith('/oeuvre/dart') && /Pousser un astéroïde/.test(shared.title),
  JSON.stringify(shared),
);
await evaluate(
  "delete navigator.share; navigator.share = undefined; navigator.clipboard.writeText = () => Promise.reject(new Error('refusé'));",
);
await evaluate(
  "[...document.querySelectorAll('.cartel-actions button')].find(b => b.textContent.includes('Partager')).click()",
);
await sleep(200);
const fallback = await evaluate("document.querySelector('.share-note').textContent");
check('partager impossible : l’adresse est affichée pour la copier', /oeuvre\/dart/.test(fallback), fallback);

// 9b. « Mesurer » page: displayed values match the browser's own numbers; edge cases.
const withScript = async (source, fn) => {
  const { identifier } = await s('Page.addScriptToEvaluateOnNewDocument', { source });
  try {
    return await fn();
  } finally {
    await s('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
};
const poll = async (expr, timeout = 5000) => {
  let v;
  for (let t = 0; t < timeout; t += 250) {
    v = await evaluate(expr);
    if (v?.ok) return v;
    await sleep(250);
  }
  return v;
};
await page.navigate(BASE + '/memoire');
await waitH1('Mémoire');
const acc = await poll(`(() => {
  const nf = (n, d) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  const size = (b) => b < 1048576 ? [nf(b / 1024, 1), 'Ko'] : [nf(b / 1048576, 2), 'Mo'];
  const txt = (k) => document.querySelector('[data-k=' + k + ']').textContent;
  const nav = performance.getEntriesByType('navigation')[0];
  const res = performance.getEntriesByType('resource');
  const xfer = res.reduce((a, r) => a + r.transferSize, nav.transferSize);
  const dom = new Intl.NumberFormat('fr-FR').format(document.getElementsByTagName('*').length);
  const heap = size(performance.memory.usedJSHeapSize).join(' ');
  const shown = { dom: txt('dom'), heap: txt('heap') + ' ' + txt('heapUnit'), xfer: txt('xfer') + ' ' + txt('xferUnit') };
  const expected = { dom, heap, xfer: size(xfer).join(' ') };
  return { ok: JSON.stringify(shown) === JSON.stringify(expected), shown, expected };
})()`);
check('mesure : nœuds, tas JS et octets affichés = valeurs du navigateur', acc?.ok, JSON.stringify(acc?.shown));
const journalMs = await evaluate(
  "[...document.querySelectorAll('[data-k=journal] tr')].map(tr => tr.cells[3].textContent)",
);
check(
  'journal : vrai temps de chargement (plus de « 0 ms » forcé)',
  journalMs.length > 0 && journalMs.every((t) => /^\d[\d\s ]* ms$/.test(t)),
  journalMs.slice(0, 4).join(', '),
);
await evaluate(
  "Promise.all([fetch('/robots.txt', { cache: 'no-store' }), fetch('/robots.txt', { cache: 'no-store' })])",
);
const dup = await poll(
  "(() => { const row = [...document.querySelectorAll('[data-k=files] code')].find(c => c.textContent.startsWith('/robots.txt')); return { ok: row?.textContent === '/robots.txt (× 2)', text: row?.textContent }; })()",
);
check('fichiers : un fichier téléchargé deux fois = une ligne « × 2 »', dup?.ok, dup?.text);
const totals = await evaluate(`(() => {
  const nf = (n, d) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  const size = (b) => b < 1048576 ? nf(b / 1024, 1) + ' Ko' : nf(b / 1048576, 2) + ' Mo';
  const nav = performance.getEntriesByType('navigation')[0];
  const res = performance.getEntriesByType('resource');
  return { shown: document.querySelector('[data-k=totDec]').textContent, expected: size(res.reduce((a, r) => a + r.decodedBodySize, nav.decodedBodySize)) };
})()`);
check('fichiers : total décodé exact', totals.shown === totals.expected, `${totals.shown} / ${totals.expected}`);

await withScript('performance.setResourceTimingBufferSize(3);', async () => {
  await page.navigate(BASE + '/memoire');
  await waitH1('Mémoire');
  await sleep(2500);
  const full = await evaluate(
    "[...document.querySelectorAll('[data-k=files] .group td')].map(t => t.textContent).join(' | ')",
  );
  check(
    'limite de 250 entrées du navigateur : signalée au lieu d’un tableau figé',
    /Limite du navigateur atteinte/.test(full),
    full.slice(-90),
  );
});
await withScript("Object.defineProperty(window, 'crossOriginIsolated', { value: false });", async () => {
  await page.navigate(BASE + '/memoire');
  await waitH1('Mémoire');
  const iso = await evaluate(
    "({ disabled: document.querySelector('[data-k=measure]').disabled, note: document.querySelector('[data-k=uasmNote]').textContent })",
  );
  check(
    'hébergement sans COOP/COEP : bouton désactivé, message pour le visiteur',
    iso.disabled && /hébergement/.test(iso.note) && !/server\\.mjs/.test(iso.note),
    iso.note,
  );
});
await withScript(
  "performance.measureUserAgentSpecificMemory = () => Promise.reject(Object.assign(new Error('x'), { name: 'SecurityError' }));",
  async () => {
    await page.navigate(BASE + '/memoire');
    await waitH1('Mémoire');
    await evaluate("document.querySelector('[data-k=measure]').click()");
    await sleep(400);
    const err = await evaluate(
      "({ value: document.querySelector('[data-k=uasm]').textContent, label: document.querySelector('[data-k=measure]').textContent.trim(), disabled: document.querySelector('[data-k=measure]').disabled, note: document.querySelector('[data-k=uasmNote]').className })",
    );
    check(
      'mesure refusée par le navigateur : « échec », message d’erreur, bouton « Réessayer »',
      err.value === 'échec' && err.label === 'Réessayer' && !err.disabled && /is-error/.test(err.note),
      JSON.stringify(err),
    );
  },
);

// 10. Reduced motion: no page transition, no running animation, final values shown at once.
await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await page.navigate(BASE + '/memoire');
await sleep(200);
await evaluate('document.querySelector(\'.site-header a[href="/coulisses"]\').click()');
await sleep(80);
const rm = await evaluate(
  `({ running: document.getAnimations().filter(a => a.playState === 'running').length, total: document.querySelector('.budget-total')?.textContent, flow: document.querySelector('.flow')?.classList.contains('is-visible') })`,
);
check(
  'mouvement réduit : aucune animation en cours, valeurs finales immédiates',
  rm.running === 0 && rm.flow === true && /\d/.test(rm.total ?? ''),
  JSON.stringify(rm),
);
await s('Emulation.setEmulatedMedia', { features: [] });

// 11. Nothing went to the console during all of the above (CSP, exceptions, failed loads).
check('aucune erreur console, exception ni violation CSP', problems.length === 0, problems.slice(0, 3).join(' | '));

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} vérifications réussies`);
browser.close();
process.exit(failed ? 1 : 0);
