// A thematic room: its exhibits in time order, real ones first, then a "2026, today"
// divider and the imagined memories of the future. Loads the index + this room only.
import { svg, arrowLeft, arrowRight } from '../lib/icons.js';
import { getIndex, getSalle } from '../lib/musee-data.js';
import { el, picto, exhibitCard, stateMessage, plural } from '../lib/musee-ui.js';
import { listenControls, trackFromOeuvre } from '../lib/listen.js';

export default async function mount(root, { signal, params }) {
  document.title = 'Salle · NightShift';
  root.replaceChildren(el('p', 'wrap state muted', 'Ouverture de la salle…'));

  let index, room;
  try {
    index = await getIndex(signal);
    const salle = index.salles.find((s) => s.id === params.id);
    if (!salle) {
      document.title = 'Salle introuvable · NightShift';
      return stateMessage(root, {
        title: 'Cette salle n’existe pas',
        text: 'Le musée compte six salles : retrouvez-les sur le plan.',
        signal,
      });
    }
    room = await getSalle(salle.id, signal);
  } catch (err) {
    if (signal.aborted) return;
    console.error(err);
    return stateMessage(root, {
      title: 'La salle n’a pas pu s’ouvrir',
      text: 'Le contenu de la salle n’est pas arrivé jusqu’à votre navigateur.',
      retry: () => mount(root, { signal, params }),
      signal,
    });
  }
  if (signal.aborted) return;

  const i = index.salles.findIndex((s) => s.id === params.id);
  const salle = index.salles[i];
  document.title = `${salle.nom} · NightShift`;

  const head = el('header', 'wrap page-head room-head');
  head.append(picto(salle.picto, 'room-picto room-picto--lg'));
  head.append(
    el(
      'p',
      'eyebrow',
      `Salle ${String(i + 1).padStart(2, '0')} · ${salle.insolite ? 'collection insolite' : 'exposition permanente'}`,
    ),
  );
  const h1 = el('h1', '', salle.nom);
  h1.tabIndex = -1;
  head.append(h1, el('p', 'lead', salle.intro));
  head.append(
    el(
      'p',
      'meta-line',
      `${plural(salle.total - salle.futurs, 'œuvre réelle', 'œuvres réelles')} · ${plural(salle.futurs, 'souvenir du futur', 'souvenirs du futur')}`,
    ),
  );

  const list = el('ol', 'room-timeline');
  list.setAttribute('aria-label', `Œuvres de la salle, de la plus ancienne à la plus récente`);
  let dividerDone = false;
  for (const o of room.oeuvres) {
    if (o.futur && !dividerDone) {
      dividerDone = true;
      const d = el('li', 'room-today');
      d.append(el('span', 'room-today-year', '2026 · aujourd’hui'));
      d.append(
        el(
          'span',
          'room-today-text',
          'Au-delà, ce sont nos souvenirs du futur : des réussites imaginées, pas encore arrivées.',
        ),
      );
      list.append(d);
    }
    const li = el('li', `room-item${o.futur ? ' is-futur' : ''}`);
    li.append(exhibitCard(o));
    list.append(li);
  }

  const nav = el('nav', 'wrap room-nav');
  nav.setAttribute('aria-label', 'Autres salles');
  const prev = index.salles[(i - 1 + index.salles.length) % index.salles.length];
  const next = index.salles[(i + 1) % index.salles.length];
  for (const [s, dir] of [
    [prev, 'prev'],
    [next, 'next'],
  ]) {
    const a = el('a', `room-nav-link room-nav-${dir}`);
    a.href = `/salle/${s.id}`;
    a.innerHTML = dir === 'prev' ? svg(arrowLeft) : svg(arrowRight);
    const t = el('span');
    t.append(el('small', '', dir === 'prev' ? 'Salle précédente' : 'Salle suivante'), el('strong', '', s.nom));
    dir === 'prev' ? a.append(t) : a.prepend(t);
    nav.append(a);
  }

  // The whole room as an audioguide playlist, in the same order as on screen.
  const listen = listenControls({
    label: 'Écouter toute la salle',
    queueLabel: 'Ajouter la salle à la file',
    getTracks: () => room.oeuvres.map((o) => trackFromOeuvre(o, salle.court)),
    signal,
  });
  if (listen) head.append(listen);

  const body = el('div', 'wrap room-body');
  body.append(list);
  root.replaceChildren(head, body, nav);
}
