// Responsive and touch checks on every page, at 8 viewport sizes (Chrome engine, touch emulated on
// phones and tablets). No dependency.
//   npm run build && npm start        # in another terminal
//   node scripts/check-responsive.mjs --url=http://127.0.0.1:8080
// Per page and viewport: heading rendered, no horizontal overflow, no text under 12 px, every tap target
// at least 24 x 24 px (WCAG 2.2, 2.5.8; inline links in text are exempt), header menu adapted to the width.
// Per viewport: the audioguide player fits, and the end of the page is not hidden behind it.
import { launchChrome, sleep } from './lib/chrome.mjs';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const BASE = arg('url', 'http://127.0.0.1:8080');
const VIEWPORTS = [
  ['petit téléphone', 320, 568, true],
  ['iPhone', 390, 844, true],
  ['Android', 412, 915, true],
  ['téléphone paysage', 844, 390, true],
  ['tablette portrait', 768, 1024, true],
  ['tablette paysage', 1024, 768, true],
  ['portable', 1366, 768, false],
  ['grand écran', 1920, 1080, false],
];
const PAGES = {
  '/': 'Le musée des réussites',
  '/salle/curiosites': 'Cabinet de curiosités',
  '/oeuvre/vaccins-arnm': 'Les vaccins à ARN messager',
  '/collection': 'Collection',
  '/visites': 'Visites guidées',
  '/visite/souvenirs-du-futur': 'Souvenirs du futur',
  '/coulisses': 'Les coulisses du musée',
  '/memoire': 'Mémoire de cet onglet',
  '/accessibilite': 'Accessibilité',
  '/mentions-legales': 'Mentions légales',
  '/confidentialite': 'Confidentialité et cookies',
  '/introuvable': "Cette page n'existe pas",
};

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  if (!ok || process.argv.includes('--verbose'))
    console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${name}${detail ? ` (${detail})` : ''}`);
};

const browser = await launchChrome({ chrome: arg('chrome', undefined) });
const page = await browser.newPage();
const { s, evaluate } = page;
const problems = [];
page.on('Runtime.exceptionThrown', (p) =>
  problems.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text),
);

const waitH1 = async (expected) => {
  for (let t = 0; t < 3000; t += 100) {
    const h = await evaluate("document.querySelector('main h1')?.textContent ?? ''");
    if (h.startsWith(expected)) return h;
    await sleep(100);
  }
  return evaluate("document.querySelector('main h1')?.textContent ?? ''");
};

const AUDIT = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const small = [...document.querySelectorAll('body *')].filter((e) => vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.tagName + '.' + e.className).slice(0, 3);
  const targets = [...document.querySelectorAll('a[href], button, input, select, textarea, [role=slider], summary')].filter((e) => {
    if (!vis(e) || e.closest('[hidden]')) return false;
    if (e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.parentElement.closest('p, li, dd, td, figcaption, nav.crumbs')) return false; // inline link in text: WCAG exception
    if (e.matches('input[type=radio], input[type=checkbox]') && e.closest('label')) return false; // the label is the target
    if (e.closest('.frise-dot')) { const r = e.getBoundingClientRect(); return r.width < 8; } // dots: 24 px hit area via ::before
    const r = e.getBoundingClientRect();
    return r.width < 24 || r.height < 24;
  }).map((e) => { const r = e.getBoundingClientRect(); return (e.getAttribute('aria-label') || e.textContent.trim().slice(0, 25) || e.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); }).slice(0, 4);
  const toggle = document.querySelector('.menu-toggle');
  return {
    h1: document.querySelector('main h1')?.textContent ?? '',
    sw: document.documentElement.scrollWidth, iw: innerWidth, small, targets,
    menuButton: !!toggle && getComputedStyle(toggle).display !== 'none',
    navVisible: getComputedStyle(document.getElementById('site-nav')).visibility === 'visible',
  };
})()`;

for (const [label, w, h, touch] of VIEWPORTS) {
  await s('Emulation.setDeviceMetricsOverride', {
    width: w,
    height: h,
    deviceScaleFactor: touch ? 2 : 1,
    mobile: touch && w < 900,
  });
  await s('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
  for (const [path, title] of Object.entries(PAGES)) {
    await page.navigate(BASE + path);
    await waitH1(title);
    await sleep(120);
    const r = await evaluate(AUDIT);
    const name = `${label} ${w}x${h} ${path}`;
    check(`${name} : titre`, r.h1.startsWith(title), r.h1.slice(0, 40));
    check(`${name} : aucun débordement horizontal`, r.sw <= r.iw, `${r.sw}/${r.iw}`);
    check(`${name} : aucun texte sous 12 px`, r.small.length === 0, r.small.join(', '));
    check(`${name} : cibles tactiles ≥ 24 px`, r.targets.length === 0, r.targets.join(' ; '));
    const compact = w < 832; // 52rem
    check(
      `${name} : menu adapté`,
      compact ? r.menuButton && !r.navVisible : !r.menuButton && r.navVisible,
      JSON.stringify({ menuButton: r.menuButton, nav: r.navVisible }),
    );
  }

  // Player open: fits the width, its controls are reachable, the page end is not hidden behind it.
  await page.navigate(BASE + '/salle/vivant');
  await waitH1('Soigner');
  await evaluate("document.querySelector('.room-head .audioguide')?.click()");
  await sleep(1500);
  const p = await evaluate(`(async () => {
    scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 200));
    const player = document.querySelector('.player').getBoundingClientRect();
    const footer = document.querySelector('.site-footer').getBoundingClientRect();
    const play = document.querySelector('.player-play').getBoundingClientRect();
    return { pw: Math.round(player.width), iw: innerWidth, sw: document.documentElement.scrollWidth, footerBottom: Math.round(footer.bottom), playerTop: Math.round(player.top), play: Math.round(play.width) + 'x' + Math.round(play.height), height: Math.round(player.height), vh: innerHeight };
  })()`);
  check(`${label} : lecteur dans la largeur`, p.pw <= p.iw && p.sw <= p.iw, `${p.pw}/${p.iw}`);
  check(
    `${label} : fin de page visible au-dessus du lecteur`,
    p.footerBottom <= p.playerTop + 1,
    `pied ${p.footerBottom} / lecteur ${p.playerTop}`,
  );
  check(
    `${label} : lecteur ≤ 40 % de la hauteur (replié)`,
    p.height <= p.vh * 0.4 || p.vh < 420,
    `${p.height}/${p.vh}`,
  );
  check(`${label} : bouton lecture ≥ 44 px`, /^(4[4-9]|[5-9]\d)x(4[4-9]|[5-9]\d)$/.test(p.play), p.play);
  await evaluate("document.querySelector('[data-a=close]')?.click()");
}

check('aucune exception JavaScript', problems.length === 0, problems.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.ok).length;
console.log(
  `\n${results.length - failed}/${results.length} vérifications réussies (${VIEWPORTS.length} tailles d'écran × ${Object.keys(PAGES).length} pages)`,
);
browser.close();
process.exit(failed ? 1 : 0);
