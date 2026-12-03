// List of guided tours; the ephemeral exhibition is shown first and set apart.
import { getIndex } from '../lib/musee-data.js';
import { el, stateMessage, tourCard } from '../lib/musee-ui.js';

export const title = 'Visites guidées';

export default async function mount(root, { signal }) {
  root.innerHTML = `
    <header class="wrap page-head">
      <p class="eyebrow">Parcours</p>
      <h1 tabindex="-1">Visites guidées</h1>
      <p class="lead">Chaque visite vous emmène d’œuvre en œuvre, à votre rythme. Avancez avec les boutons ou les flèches du clavier, et écoutez l’audioguide quand vous le souhaitez.</p>
    </header>
    <div class="wrap visites-page">
      <ul class="tour-cards tour-cards--all" data-k="tours" aria-busy="true"><li class="muted">Chargement des visites…</li></ul>
    </div>
  `;
  const list = root.querySelector('[data-k=tours]');
  let index;
  try {
    index = await getIndex(signal);
  } catch (err) {
    if (signal.aborted) return;
    console.error(err);
    return stateMessage(root, {
      title: 'Les visites n’ont pas pu être chargées',
      text: 'Le programme des visites n’est pas arrivé jusqu’à votre navigateur.',
      retry: () => mount(root, { signal }),
      signal,
    });
  }
  if (signal.aborted) return;
  const tours = [...index.visites].sort((a, b) => Number(b.ephemere) - Number(a.ephemere));
  list.removeAttribute('aria-busy');
  list.replaceChildren(...tours.map(tourCard));
  if (!tours.length) list.append(el('li', 'muted', 'Aucune visite pour le moment.'));
}
