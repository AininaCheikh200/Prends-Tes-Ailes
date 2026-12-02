// Live memory panel for the "Prends tes ailes !" challenge.
// Everything shown here is read from browser APIs at the moment it is displayed: nothing is estimated.
export const title = 'Mémoire';

const fmt = (bytes) => bytes == null ? 'n/d' : bytes < 1024 * 1024
  ? `${(bytes / 1024).toFixed(1)} Ko`
  : `${(bytes / 1024 / 1024).toFixed(2)} Mo`;

export default function mount(root, { signal }) {
  root.innerHTML = `
    <p class="eyebrow">Prends tes ailes !</p>
    <h1 tabindex="-1">Mémoire de cet onglet</h1>
    <p class="lead">Valeurs lues en direct dans votre navigateur, actualisées toutes les 2 secondes tant que cette page est ouverte.</p>

    <dl class="stats" aria-live="off">
      <div class="stat"><dt>Nœuds DOM</dt><dd data-k="dom">…</dd><small>Toute la page, en-tête et pied compris</small></div>
      <div class="stat"><dt>Tas JavaScript utilisé</dt><dd data-k="heap">…</dd><small data-k="heapNote">performance.memory (Chromium, valeur arrondie)</small></div>
      <div class="stat"><dt>Octets transférés</dt><dd data-k="xfer">…</dd><small data-k="xferNote">Document et ressources, après compression</small></div>
      <div class="stat"><dt>Mémoire de la page</dt><dd data-k="uasm">non mesurée</dd><small data-k="uasmNote">measureUserAgentSpecificMemory()</small></div>
    </dl>
    <p><button class="btn" type="button" data-k="measure">Mesurer la mémoire de la page</button></p>
    <p class="muted" data-k="measureHelp"></p>

    <h2>Fichiers chargés</h2>
    <p>Le code de chaque page est un module séparé, téléchargé à la première visite de cette page. Ouvrez d'autres pages puis revenez&nbsp;: leurs modules apparaissent ici.</p>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">Fichier</th><th scope="col" class="num">Transféré</th><th scope="col" class="num">Décodé</th></tr></thead>
      <tbody data-k="files"></tbody>
    </table></div>

    <h2>Objectifs</h2>
    <ul>
      <li>Onglet Chrome&nbsp;: moins de 50&nbsp;Mo (Gestionnaire de tâches de Chrome, colonne « Empreinte mémoire »).</li>
      <li>Serveur&nbsp;: moins de 100&nbsp;Mo de RSS (<code>docker stats</code>).</li>
      <li>Limite du défi&nbsp;: 300&nbsp;Mo au total.</li>
    </ul>
  `;

  // Resolve every node once; the map dies with the page (no module-level references).
  const el = {};
  for (const n of root.querySelectorAll('[data-k]')) el[n.dataset.k] = n;

  const update = () => {
    el.dom.textContent = document.getElementsByTagName('*').length;
    const pm = performance.memory;
    el.heap.textContent = pm ? fmt(pm.usedJSHeapSize) : 'n/d';
    if (!pm) el.heapNote.textContent = 'Non disponible dans ce navigateur';

    const nav = performance.getEntriesByType('navigation')[0];
    const res = performance.getEntriesByType('resource');
    let xfer = nav?.transferSize ?? 0;
    for (const r of res) xfer += r.transferSize;
    el.xfer.textContent = fmt(xfer);
    if (xfer === 0) el.xferNote.textContent = 'Tout vient du cache du navigateur';

    const rows = [];
    if (nav) rows.push([new URL(nav.name).pathname, nav.transferSize, nav.decodedBodySize]);
    for (const r of res) rows.push([new URL(r.name).pathname, r.transferSize, r.decodedBodySize]);
    if (rows.length !== el.files.childElementCount) {
      el.files.replaceChildren(...rows.map(([name, t, d]) => {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td><code></code></td><td class="num"></td><td class="num"></td>';
        tr.cells[0].firstChild.textContent = name;
        tr.cells[1].textContent = fmt(t);
        tr.cells[2].textContent = fmt(d);
        return tr;
      }));
    }
  };
  update();
  const timer = setInterval(update, 2000);
  signal.addEventListener('abort', () => clearInterval(timer), { once: true });

  // measureUserAgentSpecificMemory needs cross-origin isolation (COOP + COEP headers sent by our server).
  if (!crossOriginIsolated || !performance.measureUserAgentSpecificMemory) {
    el.measure.disabled = true;
    el.measureHelp.textContent = crossOriginIsolated
      ? 'Ce navigateur ne propose pas measureUserAgentSpecificMemory(). Utilisez Chrome ou Edge.'
      : 'La page n\'est pas isolée (en-têtes COOP/COEP absents) : servez-la avec server/server.mjs.';
  } else {
    el.measureHelp.textContent = 'La mesure attend le prochain passage du ramasse-miettes et peut prendre jusqu\'à 20 secondes.';
    el.measure.addEventListener('click', async () => {
      el.measure.disabled = true;
      el.uasm.textContent = 'mesure…';
      try {
        const m = await performance.measureUserAgentSpecificMemory();
        if (signal.aborted) return;
        el.uasm.textContent = fmt(m.bytes);
        el.uasmNote.textContent = `JS + DOM de cette page, ${new Date().toLocaleTimeString('fr-FR')}`;
      } catch (err) {
        if (signal.aborted) return;
        el.uasm.textContent = 'indisponible';
        el.uasmNote.textContent = `${err.name} : utilisez Chrome ou Edge de bureau`;
      } finally {
        if (!signal.aborted) el.measure.disabled = false;
      }
    }, { signal });
  }
}
