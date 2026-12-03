// Paginated list: only the current page of items exists in the DOM.
//
//   mountPaginatedList(container, {
//     fetchPage: (page, signal) => Promise<{ items, total }>,
//     renderItem: (item) => Node,   // build with textContent, never innerHTML with user data
//     pageSize: 20, signal, label: 'Résultats'
//   })
//
// Listeners are bound to `signal`; an in-flight request is cancelled when the user
// changes page again or leaves the page.
export function mountPaginatedList(container, { fetchPage, renderItem, pageSize = 20, signal, label = 'Liste' }) {
  container.innerHTML = `
    <ul class="list" aria-label=""></ul>
    <p class="muted" role="status" aria-live="polite"></p>
    <nav class="pager" aria-label="">
      <button class="btn btn-secondary btn-sm" type="button" data-dir="-1">Précédent</button>
      <span></span>
      <button class="btn btn-secondary btn-sm" type="button" data-dir="1">Suivant</button>
    </nav>`;
  const list = container.querySelector('ul');
  const status = container.querySelector('[role=status]');
  const nav = container.querySelector('nav');
  const [prev, next] = nav.querySelectorAll('button');
  const counter = nav.querySelector('span');
  list.setAttribute('aria-label', label);
  nav.setAttribute('aria-label', `Pages : ${label}`);

  let page = 1;
  let pages = 1;
  let inflight = null;

  async function load(p) {
    inflight?.abort();
    const ctrl = new AbortController();
    inflight = ctrl;
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    prev.disabled = next.disabled = true;
    status.textContent = 'Chargement…';
    try {
      const { items, total } = await fetchPage(p, ctrl.signal);
      if (ctrl.signal.aborted) return;
      page = p;
      pages = Math.max(1, Math.ceil(total / pageSize));
      list.replaceChildren(...items.slice(0, pageSize).map(renderItem));
      status.textContent = total ? '' : 'Aucun élément.';
      counter.textContent = `Page ${page} sur ${pages}`;
    } catch (err) {
      if (!ctrl.signal.aborted) status.textContent = 'Le chargement a échoué. Réessayez.';
    } finally {
      signal?.removeEventListener('abort', onAbort);
      if (inflight === ctrl) inflight = null;
      if (!signal?.aborted) {
        prev.disabled = page <= 1;
        next.disabled = page >= pages;
      }
    }
  }

  nav.addEventListener(
    'click',
    (e) => {
      const dir = Number(e.target.closest('button')?.dataset.dir);
      if (dir) load(page + dir);
    },
    { signal },
  );

  return load(1);
}
