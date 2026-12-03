// Small DOM builders shared by the museum pages. Every piece of data goes through
// textContent (never innerHTML), and every page re-uses the same few CSS classes.
import { svg, pictos, arrowRight, hourglass } from './icons.js';

/** Element with optional class and text content. */
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function picto(name, cls = 'room-picto') {
  const span = el('span', cls);
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = svg(pictos[name] ?? pictos.star); // static, trusted SVG markup
  return span;
}

/** "Réussite réelle" or "Souvenir du futur · imaginé": shown wherever an exhibit appears. */
export function badge(futur) {
  const b = el(
    'span',
    futur ? 'badge badge-futur' : 'badge badge-reel',
    futur ? 'Souvenir du futur · imaginé' : 'Réussite réelle',
  );
  if (futur) b.insertAdjacentHTML('afterbegin', svg(hourglass));
  return b;
}

/** Exhibit card used in rooms, the collection and tours. */
export function exhibitCard(o, salleNom) {
  const a = el('a', `exhibit-card${o.futur ? ' is-futur' : ''}`);
  a.href = `/oeuvre/${o.id}`;
  const year = el('span', 'exhibit-year', String(o.annee));
  const body = el('span', 'exhibit-body');
  body.append(el('strong', 'exhibit-title', o.titre), el('span', 'exhibit-resume', o.resume));
  const meta = el('span', 'exhibit-meta');
  meta.append(badge(o.futur));
  if (salleNom) meta.append(el('span', 'exhibit-room', salleNom));
  body.append(meta);
  a.append(year, body);
  a.insertAdjacentHTML('beforeend', svg(arrowRight, 'exhibit-go'));
  return a;
}

/** Loading, error and not-found states share one layout. */
export function stateMessage(root, { title, text, retry, signal }) {
  const box = el('div', 'wrap state');
  box.append(el('h1', '', title), el('p', 'lead', text));
  box.firstChild.tabIndex = -1;
  if (retry) {
    const b = el('button', 'btn btn-primary', 'Réessayer');
    b.type = 'button';
    b.addEventListener('click', retry, { signal });
    box.append(b);
  }
  const back = el('a', 'link-arrow', 'Retour au plan du musée');
  back.href = '/';
  box.append(back);
  root.replaceChildren(box);
}

export const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

/** Guided tour card (home page and tours list). */
export function tourCard(v) {
  const li = el('li');
  const a = el('a', `tour-card${v.ephemere ? ' tour-card--ephemere' : ''}`);
  a.href = `/visite/${v.id}`;
  a.append(el('span', 'room-num', v.pour), el('strong', 'room-name', v.titre), el('span', 'tour-desc', v.description));
  a.append(el('span', 'tour-steps', plural(v.etapes.length, 'étape', 'étapes')));
  a.insertAdjacentHTML('beforeend', svg(arrowRight, 'exhibit-go'));
  li.append(a);
  return li;
}
