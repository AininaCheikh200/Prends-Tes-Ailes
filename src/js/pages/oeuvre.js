// One exhibit, presented as a museum label ("cartel"): year, title, who, text, audio guide,
// the tours it belongs to, and the previous/next exhibit of the same room.
import { svg, arrowLeft, arrowRight } from '../lib/icons.js';
import { getOeuvre } from '../lib/musee-data.js';
import { el, picto, badge, stateMessage } from '../lib/musee-ui.js';
import { audioguideButton } from '../lib/audioguide.js';

export default async function mount(root, { signal, params }) {
  document.title = 'Œuvre · NightShift';
  root.replaceChildren(el('p', 'wrap state muted', 'Chargement du cartel…'));

  let data;
  try {
    data = await getOeuvre(params.id, signal);
  } catch (err) {
    if (signal.aborted) return;
    console.error(err);
    return stateMessage(root, {
      title: 'Ce cartel n’a pas pu être chargé',
      text: 'Le contenu de l’œuvre n’est pas arrivé jusqu’à votre navigateur.',
      retry: () => mount(root, { signal, params }),
      signal,
    });
  }
  if (signal.aborted) return;
  if (!data) {
    document.title = 'Œuvre introuvable · NightShift';
    return stateMessage(root, {
      title: 'Cette œuvre n’est pas exposée',
      text: 'Elle n’existe pas dans nos collections, ou son souvenir s’est déjà effacé.',
      signal,
    });
  }

  const { oeuvre: o, salle, voisines, index } = data;
  document.title = `${o.titre} · NightShift`;

  // An imagined exhibit "resurfaces" like a memory (one-shot, off with reduced motion); its year fades.
  const article = el('article', `wrap cartel${o.futur ? ' is-futur resurface' : ''}`);
  const crumbs = el('nav', 'crumbs');
  crumbs.setAttribute('aria-label', 'Fil d’Ariane');
  const home = el('a', '', 'Le musée');
  home.href = '/';
  const room = el('a', '', salle.nom);
  room.href = `/salle/${salle.id}`;
  crumbs.append(home, el('span', '', ' / '), room);

  const head = el('header', 'cartel-head');
  head.append(el('p', 'cartel-year', String(o.annee)));
  const h1 = el('h1', '', o.titre);
  h1.tabIndex = -1;
  head.append(h1, badge(o.futur));

  const text = el('p', 'cartel-text', o.texte);
  const meta = el('dl', 'cartel-meta');
  const row = (k, v) => {
    const d = el('div');
    d.append(el('dt', '', k));
    const dd = el('dd');
    typeof v === 'string' ? (dd.textContent = v) : dd.append(v);
    d.append(dd);
    meta.append(d);
  };
  row('Année', o.futur ? `${o.annee} (imaginée)` : String(o.annee));
  const roomLink = el('a', '', salle.nom);
  roomLink.href = `/salle/${salle.id}`;
  row('Salle', roomLink);
  if (o.qui) row('Réalisé par', o.qui);
  if (o.futur) row('Statut', 'Souvenir rapporté de 2046 : cette réussite est imaginée.');

  const actions = el('div', 'cartel-actions');
  const audio = audioguideButton(
    () => `${o.titre}. ${o.futur ? `Souvenir du futur, imaginé, en ${o.annee}` : `En ${o.annee}`}. ${o.texte}`,
    { signal },
  );
  if (audio) actions.append(audio);

  const aside = el('aside', 'cartel-aside');
  aside.append(picto(salle.picto, 'room-picto room-picto--lg'));
  const tours = index.visites.filter((v) => v.etapes.includes(o.id));
  if (tours.length) {
    aside.append(el('p', 'footer-title', 'Dans les visites guidées'));
    const ul = el('ul', 'cartel-tours');
    for (const v of tours) {
      const li = el('li');
      const a = el('a', '', v.titre);
      a.href = `/visite/${v.id}?etape=${v.etapes.indexOf(o.id) + 1}`;
      li.append(a);
      ul.append(li);
    }
    aside.append(ul);
  }

  const body = el('div', 'cartel-body');
  body.append(text, actions, meta);
  const grid = el('div', 'cartel-grid');
  grid.append(body, aside);
  article.append(crumbs, head, grid);

  // Previous / next exhibit in the same room.
  const at = voisines.findIndex((v) => v.id === o.id);
  const nav = el('nav', 'wrap room-nav');
  nav.setAttribute('aria-label', 'Œuvres voisines dans la salle');
  for (const [v, dir] of [
    [voisines[at - 1], 'prev'],
    [voisines[at + 1], 'next'],
  ]) {
    if (!v) {
      nav.append(el('span'));
      continue;
    }
    const a = el('a', `room-nav-link room-nav-${dir}`);
    a.href = `/oeuvre/${v.id}`;
    a.innerHTML = dir === 'prev' ? svg(arrowLeft) : svg(arrowRight);
    const t = el('span');
    t.append(el('small', '', `${dir === 'prev' ? 'Avant' : 'Après'} · ${v.annee}`), el('strong', '', v.titre));
    dir === 'prev' ? a.append(t) : a.prepend(t);
    nav.append(a);
  }

  root.replaceChildren(article, nav);
}
