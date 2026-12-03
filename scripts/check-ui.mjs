// End-to-end UI checks in a real Chrome (headless), no dependency.
//   npm run build && npm start          # in another terminal
//   node scripts/check-ui.mjs --url=http://127.0.0.1:8080
// Exit code 1 if any check fails. See scripts/measure.md.
import { launchChrome, sleep } from './lib/chrome.mjs';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const BASE = arg('url', 'http://127.0.0.1:8080');
const PAGES = {
  '/': 'NightShift',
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

const setViewport = (w, h, mobile) =>
  s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });

// 1. Every page, every viewport: renders its heading, no horizontal overflow.
for (const [w, h, mobile] of VIEWPORTS) {
  await setViewport(w, h, mobile);
  for (const [path, title] of Object.entries(PAGES)) {
    await page.navigate(BASE + path);
    await sleep(250);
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
await evaluate('document.querySelector(\'.site-header a[href="/memoire"]\').click()');
await sleep(600);
const nav = await evaluate(
  "({ title: document.title, current: document.querySelector('[aria-current=page]')?.textContent, ink: document.querySelector('.nav-ink')?.parentElement?.textContent, focus: document.activeElement.tagName })",
);
check(
  'menu : titre, lien actif, indicateur, focus sur le h1',
  nav.title === 'Mémoire · NightShift' &&
    nav.current?.startsWith('Mémoire') &&
    nav.ink === 'Mémoire' &&
    nav.focus === 'H1',
  JSON.stringify(nav),
);

// 4. Journal of navigations records the real history.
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

// 9. Reduced motion: no page transition, no running animation, final values shown at once.
await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await page.navigate(BASE + '/memoire');
await sleep(200);
await evaluate('document.querySelector(\'.site-header a[href="/"]\').click()');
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

// 10. Nothing went to the console during all of the above (CSP, exceptions, failed loads).
check('aucune erreur console, exception ni violation CSP', problems.length === 0, problems.slice(0, 3).join(' | '));

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} vérifications réussies`);
browser.close();
process.exit(failed ? 1 : 0);
