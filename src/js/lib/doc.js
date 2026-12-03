// Layout shared by the legal pages: header, optional "in short" summary, a table of
// contents built from the <h2 id> of the body, and an active-section indicator.
// - Desktop: the contents list is a sticky sidebar. Mobile: a collapsible <details>.
// - One IntersectionObserver marks the section being read; disconnected on abort.
import { svg, chevronDown, alert } from './icons.js';

const wide = matchMedia('(min-width: 60rem)'); // created once, see reveal.js

export function mountDoc(root, { signal, eyebrow, title, lead, updated, summary = '', body }) {
  root.innerHTML = `
    <header class="wrap page-head">
      <p class="eyebrow">${eyebrow}</p>
      <h1 tabindex="-1">${title}</h1>
      ${lead ? `<p class="lead">${lead}</p>` : ''}
      <p class="meta-line">Mise à jour&nbsp;: ${updated}</p>
    </header>
    <div class="wrap">
      ${summary}
      <p class="notice" hidden>${svg(alert)}<span></span></p>
      <div class="doc">
        <details class="toc" open>
          <summary>Sur cette page ${svg(chevronDown)}</summary>
          <nav aria-label="Sur cette page"><ol></ol></nav>
        </details>
        <article class="prose">${body}</article>
      </div>
    </div>`;

  const article = root.querySelector('.prose');
  const toc = root.querySelector('.toc');
  const list = toc.querySelector('ol');
  const headings = [...article.querySelectorAll('h2[id]')];
  const links = new Map();
  for (const h of headings) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = `#${h.id}`;
    a.textContent = h.textContent;
    li.append(a);
    list.append(li);
    links.set(h, a);
  }

  // Information the team still has to supply is counted and announced, never hidden.
  const todos = article.querySelectorAll('.todo').length;
  if (todos) {
    const notice = root.querySelector('.notice');
    notice.lastChild.textContent = `${todos} information${todos > 1 ? 's' : ''} surlignée${todos > 1 ? 's' : ''} en jaune ${todos > 1 ? 'restent' : 'reste'} à compléter par l'équipe avant la publication définitive.`;
    notice.hidden = false;
  }

  // Open on desktop (sidebar), collapsed on small screens; follows viewport changes.
  toc.open = wide.matches;
  wide.addEventListener(
    'change',
    () => {
      toc.open = wide.matches;
    },
    { signal },
  );
  list.addEventListener(
    'click',
    (e) => {
      if (e.target.closest('a') && !wide.matches) toc.open = false;
    },
    { signal },
  );

  // Active-section indicator.
  const setActive = (h) => {
    for (const [heading, a] of links) {
      if (heading === h) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };
  if (headings.length) setActive(headings[0]);
  if (headings.length > 1 && typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target);
      },
      { rootMargin: '-15% 0px -70% 0px' },
    );
    headings.forEach((h) => io.observe(h));
    signal.addEventListener('abort', () => io.disconnect(), { once: true });
  }
}
