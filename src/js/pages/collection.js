// The whole collection, filterable and paginated: only one page of 12 exhibits is in the DOM.
// Filters are mirrored in the URL (?q=&salle=&type=) so a filtered view can be shared or reloaded.
import { svg, search } from '../lib/icons.js';
import { getIndex } from '../lib/musee-data.js';
import { el, exhibitCard, stateMessage, plural } from '../lib/musee-ui.js';
import { mountPaginatedList } from '../lib/paginated-list.js';

export const title = 'Collection';
const PAGE = 12;

const fold = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export default async function mount(root, { signal }) {
  root.innerHTML = `
    <header class="wrap page-head">
      <p class="eyebrow">Toute la collection</p>
      <h1 tabindex="-1">Collection</h1>
      <p class="lead">Toutes les œuvres du musée, des plus anciennes aux plus lointaines. Filtrez par salle, par mot ou par nature : réussites réelles ou souvenirs du futur.</p>
    </header>
    <div class="wrap collection">
      <form class="filters" role="search" aria-label="Filtrer la collection">
        <label class="field field-search">
          <span class="field-label">Rechercher</span>
          <span class="field-control">${svg(search)}<input type="search" name="q" autocomplete="off" placeholder="Comète, vaccin, Mars…" maxlength="60"></span>
        </label>
        <label class="field">
          <span class="field-label">Salle</span>
          <select name="salle"><option value="">Toutes les salles</option></select>
        </label>
        <fieldset class="field segmented">
          <legend class="field-label">Nature</legend>
          <label><input type="radio" name="type" value="" checked><span>Toutes</span></label>
          <label><input type="radio" name="type" value="reel"><span>Réelles</span></label>
          <label><input type="radio" name="type" value="futur"><span>Imaginées</span></label>
        </fieldset>
      </form>
      <p class="collection-count" role="status" aria-live="polite" data-k="count"></p>
      <div data-k="results"></div>
    </div>
  `;
  const form = root.querySelector('form');
  const count = root.querySelector('[data-k=count]');
  const results = root.querySelector('[data-k=results]');
  form.addEventListener('submit', (e) => e.preventDefault(), { signal });

  let index;
  try {
    index = await getIndex(signal);
  } catch (err) {
    if (signal.aborted) return;
    console.error(err);
    return stateMessage(root, {
      title: 'La collection n’a pas pu être chargée',
      text: 'Le catalogue n’est pas arrivé jusqu’à votre navigateur.',
      retry: () => mount(root, { signal }),
      signal,
    });
  }
  if (signal.aborted) return;

  const salleNom = new Map(index.salles.map((s) => [s.id, s.court]));
  for (const s of index.salles) {
    const o = el('option', '', s.nom);
    o.value = s.id;
    form.salle.append(o);
  }

  // Initial filters from the URL (only known values are accepted).
  const qs = new URLSearchParams(location.search);
  form.q.value = (qs.get('q') ?? '').slice(0, 60);
  if (salleNom.has(qs.get('salle'))) form.salle.value = qs.get('salle');
  if (['reel', 'futur'].includes(qs.get('type'))) form.type.value = qs.get('type');

  let list = null; // AbortController of the list currently mounted
  const apply = () => {
    const q = fold(form.q.value.trim());
    const salle = form.salle.value;
    const type = form.type.value;
    const matches = index.oeuvres.filter(
      (o) =>
        (!salle || o.salle === salle) &&
        (!type || (type === 'futur') === o.futur) &&
        (!q || fold(`${o.titre} ${o.resume} ${o.annee}`).includes(q)),
    );

    const p = new URLSearchParams();
    if (q) p.set('q', form.q.value.trim());
    if (salle) p.set('salle', salle);
    if (type) p.set('type', type);
    const query = p.toString();
    history.replaceState(null, '', `/collection${query ? `?${query}` : ''}`);

    count.textContent = matches.length
      ? `${plural(matches.length, 'œuvre', 'œuvres')} sur ${index.oeuvres.length}`
      : 'Aucune œuvre ne correspond. Essayez un autre mot ou retirez un filtre.';

    list?.abort();
    list = new AbortController();
    signal.addEventListener('abort', () => list?.abort(), { once: true, signal: list.signal });
    results.replaceChildren();
    if (!matches.length) return;
    mountPaginatedList(results, {
      pageSize: PAGE,
      signal: list.signal,
      label: 'Œuvres de la collection',
      fetchPage: async (page) => ({ items: matches.slice((page - 1) * PAGE, page * PAGE), total: matches.length }),
      renderItem: (o) => {
        const li = el('li');
        li.append(exhibitCard(o, salleNom.get(o.salle)));
        return li;
      },
    });
  };

  // Typing is debounced (200 ms); selects and radios apply at once.
  let timer = 0;
  form.addEventListener(
    'input',
    (e) => {
      clearTimeout(timer);
      if (e.target.name === 'q') timer = setTimeout(apply, 200);
      else apply();
    },
    { signal },
  );
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  apply();
}
