// Home: the museum entrance. Static copy renders at once; the timeline, the plan and the
// tours are filled from the small index file (one request, ~3 KB compressed).
import { svg, arrowRight, map, hourglass, headphones, keyboard, contrast, gauge } from '../lib/icons.js';
import { getIndex } from '../lib/musee-data.js';
import { el, picto, plural, tourCard } from '../lib/musee-ui.js';
import { reducedMotion } from '../lib/reveal.js';
import { mountAtelier } from '../lib/atelier.js';

export const title = '';

const FROM = 2006;
const TO = 2046;

export default async function mount(root, { signal, initial }) {
  root.innerHTML = `
    <section class="museum-hero${initial ? ' hero--intro' : ''}" aria-labelledby="hero-title">
      <div class="wrap">
        <div class="hero-copy">
          <p class="eyebrow">La Nuit de l'Info 2026 · 20e édition</p>
          <h1 id="hero-title" tabindex="-1">Le musée des réussites de l'Humanité <span>2006 → 2046</span></h1>
          <p class="lead">Vingt ans de découvertes bien réelles, puis vingt ans que nous avons aperçus lors d'un voyage en 2046. Entrez vite : nos souvenirs du futur commencent déjà à s'effacer.</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="/visite/express">Commencer la visite express ${svg(arrowRight, 'icon-nudge')}</a>
            <a class="btn btn-secondary" href="#plan">${svg(map)} Voir le plan</a>
          </div>
        </div>
        <figure class="frise" aria-labelledby="frise-title">
          <figcaption id="frise-title" class="frise-caption"><span class="frise-key frise-key-reel">Réussites réelles</span><span class="frise-key frise-key-futur">Souvenirs du futur, imaginés</span></figcaption>
          <div class="frise-axis">
            <ol class="frise-dots" data-k="dots" aria-label="Toutes les œuvres, de 2006 à 2046"></ol>
            <span class="frise-today"><span>2026 · aujourd'hui</span></span>
          </div>
          <div class="frise-ticks" aria-hidden="true"><span>2006</span><span>2016</span><span>2026</span><span>2036</span><span>2046</span></div>
        </figure>
      </div>
    </section>

    <section class="section" id="plan" aria-labelledby="plan-title">
      <div class="wrap">
        <div class="section-head">
          <p class="section-num">01</p>
          <h2 id="plan-title">Plan du musée</h2>
          <p class="section-lead">Six salles permanentes, une collection insolite et une exposition éphémère. Dans chaque salle, les œuvres sont rangées dans l'ordre du temps : le réel d'abord, puis nos souvenirs du futur.</p>
        </div>
        <div class="plan" data-k="plan" aria-busy="true"><p class="muted" role="status">Chargement du plan…</p></div>
      </div>
    </section>

    <section class="section" aria-labelledby="visites-title">
      <div class="wrap">
        <div class="section-head">
          <p class="section-num">02</p>
          <h2 id="visites-title">Visites guidées</h2>
          <p class="section-lead">Des parcours pas à pas, avec un audioguide pour chaque œuvre. Choisissez selon votre curiosité.</p>
        </div>
        <ul class="tour-cards" data-k="tours"></ul>
        <p class="after-grid"><a class="link-arrow" href="/visites">Toutes les visites guidées ${svg(arrowRight)}</a></p>
      </div>
    </section>

    <section class="section" aria-labelledby="acces-title">
      <div class="wrap">
        <div class="section-head">
          <p class="section-num">03</p>
          <h2 id="acces-title">Un musée ouvert à toutes et tous</h2>
          <p class="section-lead">Le sujet demande un musée accessible au plus grand nombre. Voici ce que celui-ci fait vraiment.</p>
        </div>
        <ul class="features">
          <li class="feature"><div class="feature-icon">${svg(headphones)}</div><h3>Un audioguide sur chaque œuvre</h3><p>La synthèse vocale de votre navigateur lit le cartel à voix haute. Rien n'est téléchargé et rien ne démarre tout seul.</p></li>
          <li class="feature"><div class="feature-icon">${svg(keyboard)}</div><h3>Tout au clavier</h3><p>Chaque lien et chaque bouton est atteignable au clavier. Pendant une visite guidée, les flèches gauche et droite changent d'œuvre.</p></li>
          <li class="feature"><div class="feature-icon">${svg(contrast)}</div><h3>Lisible et calme</h3><p>Contrastes conformes au niveau AA des WCAG, thème clair ou sombre selon votre appareil, animations coupées si vous préférez réduire les mouvements.</p></li>
          <li class="feature"><div class="feature-icon">${svg(gauge)}</div><h3>Léger, même sur un vieil appareil</h3><p>Le musée tient sous 300 Mo de mémoire, onglet et serveur compris. <a href="/coulisses">Visiter les coulisses</a>.</p></li>
        </ul>
      </div>
    </section>

    <section class="section atelier-section" id="atelier" aria-labelledby="atelier-title">
      <div class="wrap">
        <div class="section-head">
          <p class="section-num">04</p>
          <h2 id="atelier-title">Et vous, que construirez-vous d'ici 2046 ?</h2>
          <p class="section-lead">Chaque réussite de ce musée a d'abord été l'idée de quelqu'un. Imaginez la vôtre : elle sera exposée ici, comme un souvenir du futur.</p>
        </div>
        <div class="atelier" data-k="atelier"></div>
        <p class="atelier-links">
          <a class="link-arrow" href="/collection?type=reel">S'inspirer des réussites réelles ${svg(arrowRight)}</a>
          <a class="link-arrow" href="/visite/souvenirs-du-futur">Revoir nos souvenirs de 2046 ${svg(arrowRight)}</a>
        </p>
      </div>
    </section>
  `;

  const k = {};
  for (const n of root.querySelectorAll('[data-k]')) k[n.dataset.k] = n;
  mountAtelier(k.atelier, { signal }); // works even if the museum data cannot be loaded

  let index;
  try {
    index = await getIndex(signal);
  } catch (err) {
    if (signal.aborted) return;
    k.plan.removeAttribute('aria-busy');
    k.plan.replaceChildren(
      el('p', 'metric-note is-error', 'Le plan du musée n’a pas pu être chargé. Rechargez la page pour réessayer.'),
    );
    console.error(err);
    return;
  }
  if (signal.aborted) return;

  // --- Timeline of the whole collection: one link per exhibit, stacked when years collide ---
  const perYear = new Map();
  const motion = initial && !reducedMotion();
  k.dots.replaceChildren(
    ...index.oeuvres.map((o) => {
      const row = perYear.get(o.annee) ?? 0;
      perYear.set(o.annee, row + 1);
      const x = (o.annee - FROM) / (TO - FROM);
      const align = x < 0.25 ? ' tip-start' : x > 0.75 ? ' tip-end' : '';
      const li = el('li', `frise-dot${o.futur ? ' is-futur' : ''}${align}`);
      li.style.setProperty('--x', x);
      li.style.setProperty('--row', row);
      const a = el('a');
      a.href = `/oeuvre/${o.id}`;
      a.append(el('span', 'frise-tip', `${o.annee} · ${o.titre}`));
      a.setAttribute('aria-label', `${o.annee} : ${o.titre}${o.futur ? ' (imaginé)' : ''}`);
      li.append(a);
      return li;
    }),
  );
  // One animation for the whole timeline, not one per dot: 37 animated dots left ~5 MB in the tab (measured).
  if (motion) k.dots.classList.add('is-intro');

  // --- Plan: six permanent rooms + the ephemeral exhibition ---
  const cards = index.salles.map((s, i) => {
    const a = el('a', `room-card${s.insolite ? ' room-card--insolite' : ''}`);
    a.href = `/salle/${s.id}`;
    a.append(
      picto(s.picto),
      el('span', 'room-num', `Salle ${String(i + 1).padStart(2, '0')}${s.insolite ? ' · collection insolite' : ''}`),
      el('strong', 'room-name', s.nom),
    );
    a.append(
      el(
        'span',
        'room-count',
        `${plural(s.total - s.futurs, 'œuvre réelle', 'œuvres réelles')} · ${plural(s.futurs, 'souvenir du futur', 'souvenirs du futur')}`,
      ),
    );
    return a;
  });
  const eph = index.visites.find((v) => v.ephemere);
  if (eph) {
    const a = el('a', 'room-card room-card--ephemere');
    a.href = `/visite/${eph.id}`;
    a.insertAdjacentHTML('beforeend', `<span class="room-picto" aria-hidden="true">${svg(hourglass)}</span>`);
    a.append(
      el('span', 'room-num', 'Exposition éphémère'),
      el('strong', 'room-name', eph.titre),
      el(
        'span',
        'room-count',
        `${plural(eph.etapes.length, 'œuvre imaginée', 'œuvres imaginées')} · ${eph.fin}, avant qu’elles ne s’effacent`,
      ),
    );
    cards.push(a);
  }
  k.plan.removeAttribute('aria-busy');
  k.plan.replaceChildren(...cards);

  // --- Three featured tours ---
  k.tours.replaceChildren(
    ...index.visites
      .filter((v) => !v.ephemere)
      .slice(0, 3)
      .map((v) => tourCard(v)),
  );
}
