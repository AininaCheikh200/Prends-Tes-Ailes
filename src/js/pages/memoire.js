// Live memory panel for the "Prends tes ailes !" challenge.
// Everything shown here is read from browser APIs, the router's navigation log, or the
// measured reference values in data/mesures.js. Nothing is estimated.
import { svg, nodes, chip, transfer, gauge, check, alert } from '../lib/icons.js';
import { getNavigations, navigationCount } from '../lib/nav-log.js';
import { mountBudget } from '../lib/budget.js';
import { revealOnce, reducedMotion } from '../lib/reveal.js';
import { reference } from '../data/mesures.js';

export const title = 'Mémoire';

const nf1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('fr-FR');
const size = (bytes) =>
  bytes == null
    ? ['n/d', '']
    : bytes < 1048576
      ? [nf1.format(bytes / 1024), 'Ko']
      : [nf2.format(bytes / 1048576), 'Mo'];
const sizeText = (b) => size(b).join(' ');
const ms = (v) => `${nf0.format(Math.round(v))} ms`;

export default function mount(root, { signal }) {
  root.innerHTML = `
    <header class="wrap page-head">
      <p class="eyebrow">Prends tes ailes !</p>
      <h1 tabindex="-1">Mémoire de cet onglet</h1>
      <p class="lead">Ce que cet onglet consomme en ce moment, lu directement dans votre navigateur. Comparez avec les mesures de référence en bas de page.</p>
      <p class="meta-line">
        <span class="live" data-k="live"><span class="live-dot" data-k="dot"></span><span data-k="liveText">Actualisé toutes les 2 secondes</span></span>
        <span>Aucune donnée n'est envoyée au serveur</span>
      </p>
    </header>

    <div class="wrap memoire">
      <div class="metrics">
        <div class="metric">
          <p class="metric-label">${svg(nodes)}Éléments dans la page</p>
          <p class="metric-value"><span data-k="dom">…</span></p>
          <p class="metric-note">En-tête et pied de page compris. Une seule page est montée à la fois.</p>
        </div>
        <div class="metric">
          <p class="metric-label">${svg(chip)}Tas JavaScript utilisé</p>
          <p class="metric-value"><span data-k="heap">…</span><small data-k="heapUnit"></small></p>
          <p class="metric-note" data-k="heapNote">performance.memory, valeur arrondie par Chromium.</p>
        </div>
        <div class="metric">
          <p class="metric-label">${svg(transfer)}Octets transférés</p>
          <p class="metric-value"><span data-k="xfer">…</span><small data-k="xferUnit"></small></p>
          <p class="metric-note" data-k="xferNote">Document et fichiers, compressés, depuis l'ouverture de l'onglet.</p>
        </div>
        <div class="metric metric--action">
          <p class="metric-label">${svg(gauge)}Mémoire JS et DOM de la page</p>
          <p class="metric-value"><span data-k="uasm">non mesurée</span><small data-k="uasmUnit"></small></p>
          <p class="metric-note" data-k="uasmNote">Mesure précise par performance.measureUserAgentSpecificMemory().</p>
          <button class="btn btn-primary btn-sm" type="button" data-k="measure">Mesurer</button>
        </div>
      </div>

      <section class="block" id="journal" aria-labelledby="journal-title">
        <div class="block-head">
          <div>
            <h2 id="journal-title">Journal des navigations</h2>
            <p>Les 10 dernières navigations de cet onglet, telles que le routeur les a vécues. Ouvrez d'autres pages puis revenez ici&nbsp;: la deuxième visite d'une page n'a plus rien à télécharger.</p>
          </div>
        </div>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th scope="col">N°</th><th scope="col">Page</th><th scope="col">Module</th><th scope="col" class="num">Téléchargement</th><th scope="col" class="num">Affichage complet</th><th scope="col" class="num">Éléments</th></tr></thead>
          <tbody data-k="journal"></tbody>
        </table></div>
      </section>

      <section class="block" id="fichiers" aria-labelledby="fichiers-title">
        <div class="block-head">
          <div>
            <h2 id="fichiers-title">Fichiers chargés</h2>
            <p>Chaque page est un module séparé. Les fichiers du second groupe n'ont été téléchargés qu'à l'ouverture des pages correspondantes.</p>
          </div>
        </div>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th scope="col">Fichier</th><th scope="col" class="num">Transféré</th><th scope="col" class="num">Décodé</th></tr></thead>
          <tbody data-k="files"></tbody>
          <tfoot><tr><td>Total</td><td class="num" data-k="totXfer"></td><td class="num" data-k="totDec"></td></tr></tfoot>
        </table></div>
      </section>

      <section class="block" id="reference" aria-labelledby="reference-title">
        <div class="block-head">
          <div>
            <h2 id="reference-title">Mesures de référence</h2>
            <p>Mesurées le ${reference.date} avec <code>scripts/measure-memory.mjs</code>&nbsp;: ${reference.environment}. Le chiffre officiel de l'onglet se relève dans le Gestionnaire de tâches de Chrome.</p>
          </div>
        </div>
        <div class="reference">
          <div class="budget" data-k="budget"></div>
          <div class="card endurance" data-k="endurance">
            <div>
              <h3>Endurance&nbsp;: aucune fuite détectée</h3>
              <p class="fine">Empreinte du processus de l'onglet après un premier tour de toutes les pages, puis après N navigations de plus. Les nœuds DOM ne bougent pas.</p>
            </div>
            <div class="endurance" data-k="runs"></div>
            <p class="endurance-legend" aria-hidden="true"><span><i class="key-start"></i>après 1 tour</span><span><i class="key-fill"></i>après N navigations</span><span><i class="key-target"></i>objectif 50 Mo</span></p>
          </div>
        </div>
        <div class="card prose lecture">
          <h3>Comment lire ces chiffres</h3>
          <dl>
            <div><dt>Onglet Chrome</dt><dd>${reference.tab.what}</dd></div>
            <div><dt>Votre Gestionnaire de tâches</dt><dd>${reference.tab.yours}</dd></div>
            <div><dt>Serveur Node.js</dt><dd>${reference.server.what}</dd></div>
            <div><dt>Total</dt><dd>Onglet + serveur&nbsp;: deux processus distincts, rien n'est compté deux fois. Les processus communs de Chrome (fenêtre, GPU, réseau) ne sont pas comptés&nbsp;: ils existent sans le site et servent tous les onglets.</dd></div>
            <div><dt>Unités</dt><dd>1&nbsp;Mo = 1&nbsp;048&nbsp;576 octets, comme le Gestionnaire de tâches de Chrome, qui compte en Ko de 1024 octets.</dd></div>
            <div><dt>Haut de cette page</dt><dd>Le tas JavaScript et le bouton «&nbsp;Mesurer&nbsp;» ne voient que la mémoire JavaScript et DOM de la page, une petite partie de l'empreinte de l'onglet (le reste&nbsp;: moteur de rendu, polices, images décodées, son).</dd></div>
          </dl>
        </div>
      </section>
    </div>
  `;

  // Resolve every node once; the map dies with the page (no module-level references).
  const el = {};
  for (const n of root.querySelectorAll('[data-k]')) el[n.dataset.k] = n;
  const motion = !reducedMotion();

  // --- Reference: budget gauge + endurance bars (animate once when visible) ---
  mountBudget(el.budget, { signal, headingLevel: 'h3', detailsLink: false });
  const SCALE = 60; // MB shown by the endurance bars
  el.runs.replaceChildren(
    ...reference.endurance.map((r) => {
      const row = document.createElement('div');
      row.className = 'endurance-row';
      row.innerHTML = `<p class="endurance-label"><span></span><b></b></p>
      <div class="meter"><span class="meter-fill"></span><span class="meter-start"></span><span class="meter-target"></span></div>`;
      row.querySelector('span').textContent =
        `${nf0.format(r.navigations)} navigations · ${r.nodes[0]} → ${r.nodes[1]} nœuds`;
      row.querySelector('b').textContent = `${nf1.format(r.before)} → ${nf1.format(r.after)} Mo`;
      row.querySelector('.meter-fill').style.width = `${(r.after / SCALE) * 100}%`;
      row.querySelector('.meter-start').style.left = `${(r.before / SCALE) * 100}%`;
      row.querySelector('.meter-target').style.left = `${(reference.tab.target / SCALE) * 100}%`;
      return row;
    }),
  );
  revealOnce([el.endurance], signal);

  // --- Live metrics ---
  let seenNav = 0;
  const renderJournal = () => {
    const count = navigationCount();
    if (count === seenNav) return;
    const firstRender = seenNav === 0;
    el.journal.replaceChildren(
      ...getNavigations().map((n) => {
        const tr = document.createElement('tr');
        if (!firstRender && n.n > seenNav) tr.className = 'row-new';
        tr.innerHTML =
          '<td class="num"></td><td></td><td><span class="tag"></span></td><td class="num"></td><td class="num"></td><td class="num"></td>';
        const c = tr.cells;
        c[0].textContent = n.n;
        c[1].textContent = n.title;
        c[2].firstChild.textContent = n.firstLoad ? 'Téléchargé' : 'Déjà en mémoire';
        if (n.firstLoad) c[2].firstChild.classList.add('tag-new');
        c[3].textContent = ms(n.loadMs); // real time, even when the module was already in memory
        c[4].textContent = ms(n.totalMs);
        c[5].textContent = nf0.format(n.elements);
        return tr;
      }),
    );
    seenNav = count;
  };

  let fileCount = -1;
  // The browser keeps at most 250 resource entries by default; past that, new files are not
  // recorded at all. Say so instead of showing a silently frozen table.
  let bufferFull = false;
  performance.addEventListener?.('resourcetimingbufferfull', () => (bufferFull = true), { signal });
  const renderFiles = (nav, res) => {
    if (res.length === fileCount && !bufferFull) return;
    fileCount = res.length;
    const boot = nav?.loadEventEnd || Infinity;
    const rows = [];
    const groups = [
      ['Chargement initial', []],
      ['Pages ouvertes ensuite', []],
    ];
    if (nav) groups[0][1].push(['/ (document HTML)', nav.transferSize, nav.decodedBodySize]);
    let tx = nav?.transferSize ?? 0;
    let dec = nav?.decodedBodySize ?? 0;
    // Same file fetched several times: one row with the count and the summed sizes.
    const seen = [new Map(), new Map()];
    for (const r of res) {
      const g = r.startTime <= boot ? 0 : 1;
      const name = new URL(r.name).pathname;
      const row = seen[g].get(name);
      if (row) {
        row[1] += r.transferSize;
        row[2] += r.decodedBodySize;
        row[3] += 1;
      } else {
        const fresh = [name, r.transferSize, r.decodedBodySize, 1];
        seen[g].set(name, fresh);
        groups[g][1].push(fresh);
      }
      tx += r.transferSize;
      dec += r.decodedBodySize;
    }
    for (const [label, files] of groups) {
      if (!files.length) continue;
      const g = document.createElement('tr');
      g.className = 'group';
      g.innerHTML = '<td colspan="3"></td>';
      g.cells[0].textContent = `${label} · ${files.length} fichier${files.length > 1 ? 's' : ''}`;
      rows.push(g);
      for (const [name, t, d, n = 1] of files) {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td><code></code></td><td class="num"></td><td class="num"></td>';
        tr.cells[0].firstChild.textContent = n > 1 ? `${name} (× ${n})` : name;
        tr.cells[1].textContent = t === 0 && d > 0 ? 'cache' : sizeText(t);
        tr.cells[2].textContent = sizeText(d);
        rows.push(tr);
      }
    }
    if (bufferFull || res.length >= 250) {
      const full = document.createElement('tr');
      full.className = 'group';
      full.innerHTML = '<td colspan="3"></td>';
      full.cells[0].textContent = `Limite du navigateur atteinte (${res.length} entrées) : les fichiers suivants ne sont plus comptés.`;
      rows.push(full);
    }
    el.files.replaceChildren(...rows);
    el.totXfer.textContent = sizeText(tx);
    el.totDec.textContent = sizeText(dec);
  };

  const update = () => {
    el.dom.textContent = nf0.format(document.getElementsByTagName('*').length);
    const pm = performance.memory;
    if (pm) {
      const [v, u] = size(pm.usedJSHeapSize);
      el.heap.textContent = v;
      el.heapUnit.textContent = u;
    } else {
      el.heap.textContent = 'n/d';
      el.heapNote.textContent = 'Non disponible dans ce navigateur (Chromium uniquement).';
    }

    const nav = performance.getEntriesByType('navigation')[0];
    const res = performance.getEntriesByType('resource');
    let xfer = nav?.transferSize ?? 0;
    for (const r of res) xfer += r.transferSize;
    const [xv, xu] = size(xfer);
    el.xfer.textContent = xv;
    el.xferUnit.textContent = xu;
    el.xferNote.textContent =
      xfer === 0
        ? 'Tout vient du cache du navigateur.'
        : 'Document et fichiers, compressés, depuis l’ouverture de l’onglet.';

    renderFiles(nav, res);
    renderJournal();
    if (motion)
      el.dot.animate(
        [
          { transform: 'scale(2)', opacity: 0.35 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        { duration: 600, easing: 'ease-out' },
      );
  };

  // Refresh every 2 s while visible; pause when the tab is hidden (no work in background).
  let timer = 0;
  const start = () => {
    clearInterval(timer);
    update();
    timer = setInterval(update, 2000);
  };
  const stop = () => {
    clearInterval(timer);
    timer = 0;
  };
  const first = setTimeout(renderJournal, 400); // picks up this very navigation once the router logs it
  start();
  document.addEventListener(
    'visibilitychange',
    () => {
      const hidden = document.hidden;
      el.live.classList.toggle('is-paused', hidden);
      el.liveText.textContent = hidden ? 'En pause, onglet masqué' : 'Actualisé toutes les 2 secondes';
      hidden ? stop() : start();
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      stop();
      clearTimeout(first);
    },
    { once: true },
  );

  // --- Precise measurement: needs cross-origin isolation (COOP + COEP sent by our server) ---
  const setNote = (text, state, icon) => {
    el.uasmNote.className = `metric-note${state ? ' is-' + state : ''}`;
    el.uasmNote.innerHTML = icon ? svg(icon) + ' ' : '';
    el.uasmNote.append(text);
  };
  if (!crossOriginIsolated || !performance.measureUserAgentSpecificMemory) {
    el.measure.disabled = true;
    setNote(
      crossOriginIsolated
        ? 'Indisponible dans ce navigateur. Utilisez Chrome ou Edge de bureau.'
        : 'Indisponible ici : cette mesure exige que le site soit isolé (en-têtes de sécurité COOP et COEP), ce que cet hébergement ne fait pas.',
    );
  } else {
    el.measure.addEventListener(
      'click',
      async () => {
        el.measure.disabled = true;
        el.measure.innerHTML = '<span class="spinner" aria-hidden="true"></span> Mesure en cours…';
        el.uasm.textContent = '…';
        el.uasmUnit.textContent = '';
        setNote("Le navigateur attend le prochain passage du ramasse-miettes (jusqu'à 20 s).");
        try {
          const m = await performance.measureUserAgentSpecificMemory();
          if (signal.aborted) return;
          const [v, u] = size(m.bytes);
          el.uasm.textContent = v;
          el.uasmUnit.textContent = u;
          setNote(`Mesuré à ${new Date().toLocaleTimeString('fr-FR')}`, 'ok', check);
          el.measure.textContent = 'Mesurer à nouveau';
        } catch (err) {
          if (signal.aborted) return;
          el.uasm.textContent = 'échec';
          setNote(`${err.name} : ce navigateur refuse la mesure. Essayez Chrome ou Edge de bureau.`, 'error', alert);
          el.measure.textContent = 'Réessayer';
        } finally {
          if (!signal.aborted) el.measure.disabled = false;
        }
      },
      { signal },
    );
  }
}
