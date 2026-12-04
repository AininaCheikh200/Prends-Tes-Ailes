// A guided tour, one exhibit at a time. The step is in the URL (?etape=N) so a reload keeps
// the visitor's place. Each step loads only its own room file (cached, bounded).
// Keyboard: left/right arrows change step. A finished tour shows a clear end state.
import { svg, arrowLeft, arrowRight, check, hourglass } from '../lib/icons.js';
import { getIndex, getSalle } from '../lib/musee-data.js';
import { el, badge, stateMessage, plural, tourCard } from '../lib/musee-ui.js';
import { listenControls, trackFromOeuvre } from '../lib/listen.js';
import { reducedMotion } from '../lib/reveal.js';

export default async function mount(root, { signal, params }) {
  document.title = 'Visite guidée · NightShift';
  root.replaceChildren(el('p', 'wrap state muted', 'Préparation de la visite…'));

  let index;
  try {
    index = await getIndex(signal);
  } catch (err) {
    if (signal.aborted) return;
    console.error(err);
    return stateMessage(root, {
      title: 'La visite n’a pas pu être préparée',
      text: 'Le programme des visites n’est pas arrivé jusqu’à votre navigateur.',
      retry: () => mount(root, { signal, params }),
      signal,
    });
  }
  if (signal.aborted) return;
  const tour = index.visites.find((v) => v.id === params.id);
  if (!tour) {
    document.title = 'Visite introuvable · NightShift';
    return stateMessage(root, {
      title: 'Cette visite n’existe pas',
      text: 'Retrouvez toutes les visites guidées depuis le menu.',
      signal,
    });
  }
  document.title = `${tour.titre} · Visite guidée · NightShift`;
  const steps = tour.etapes.map((id) => index.oeuvres.find((o) => o.id === id)).filter(Boolean);
  const salleById = new Map(index.salles.map((s) => [s.id, s]));
  const total = steps.length;

  root.innerHTML = `
    <header class="wrap page-head tour-head">
      <p class="eyebrow"></p>
      <h1 tabindex="-1"></h1>
      <p class="lead"></p>
      <div class="tour-progress" aria-hidden="true"><span class="tour-progress-fill"></span></div>
      <ol class="tour-dots" aria-label="Étapes de la visite"></ol>
    </header>
    <div class="wrap tour-stage" aria-live="polite"></div>
    <nav class="wrap tour-controls" aria-label="Avancer dans la visite">
      <button class="btn btn-secondary" type="button" data-dir="-1">${svg(arrowLeft)} Précédente</button>
      <span class="tour-count"></span>
      <button class="btn btn-primary" type="button" data-dir="1">Suivante ${svg(arrowRight, 'icon-nudge')}</button>
    </nav>
  `;
  root.querySelector('.eyebrow').textContent = tour.ephemere
    ? 'Exposition éphémère · visite guidée'
    : `Visite guidée · ${tour.pour}`;
  root.querySelector('h1').textContent = tour.titre;
  root.querySelector('.lead').textContent = `${tour.description} ${plural(total, 'étape', 'étapes')}.`;
  if (tour.ephemere) {
    const banner = el('p', 'ephemere-banner');
    banner.innerHTML = svg(hourglass);
    banner.append(
      `Exposition éphémère, ouverte ${tour.fin ?? 'le temps de la nuit'}. Ces souvenirs s’effacent : visitez-les tant qu’ils sont là.`,
    );
    root.querySelector('.lead').after(banner);
  }

  // Whole-tour playlist. Once started, the screen follows the voice from step to step.
  let following = false;
  const tourListen = listenControls({
    label: 'Écouter toute la visite',
    queueLabel: 'Ajouter la visite à la file',
    signal,
    getTracks: async () => {
      const rooms = await Promise.all([...new Set(steps.map((s) => s.salle))].map((id) => getSalle(id, signal)));
      const full = new Map(rooms.flatMap((r) => r.oeuvres).map((o) => [o.id, o]));
      following = true;
      return steps.map((s) =>
        trackFromOeuvre(full.get(s.id) ?? { ...s, texte: s.resume }, salleById.get(s.salle)?.court),
      );
    },
    onState: (s) => {
      if (!following || !s.track || signal.aborted) return;
      const i = steps.findIndex((x) => x.id === s.track.id);
      if (i >= 0 && i + 1 !== step) show(i + 1, Math.sign(i + 1 - step));
    },
  });
  if (tourListen) root.querySelector('.tour-head').append(tourListen);
  const stage = root.querySelector('.tour-stage');
  const fill = root.querySelector('.tour-progress-fill');
  const dots = root.querySelector('.tour-dots');
  const count = root.querySelector('.tour-count');
  const [prevBtn, nextBtn] = root.querySelectorAll('.tour-controls button');
  const motion = !reducedMotion();

  dots.replaceChildren(
    ...steps.map((o, i) => {
      const li = el('li');
      const b = el('button', 'tour-dot');
      b.type = 'button';
      b.dataset.step = String(i + 1);
      b.setAttribute('aria-label', `Étape ${i + 1} : ${o.titre}`);
      li.append(b);
      return li;
    }),
  );

  const initial = Number(new URLSearchParams(location.search).get('etape'));
  let step = Number.isInteger(initial) && initial >= 1 && initial <= total + 1 ? initial : 1;
  let loadId = 0;

  async function show(n, dir = 0) {
    step = Math.min(Math.max(n, 1), total + 1); // total + 1 = "tour finished"
    const id = ++loadId;
    history.replaceState(null, '', `/visite/${tour.id}${step > 1 ? `?etape=${step}` : ''}`);
    const done = step > total;
    fill.style.transform = `scaleX(${Math.min(step, total) / total})`;
    count.textContent = done ? 'Visite terminée' : `Étape ${step} sur ${total}`;
    prevBtn.disabled = step === 1;
    nextBtn.hidden = done;
    for (const b of dots.querySelectorAll('button')) {
      const s = Number(b.dataset.step);
      b.classList.toggle('is-done', s < step);
      if (s === step) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    }

    let card;
    if (done) {
      card = el('div', 'tour-card-step tour-end');
      card.insertAdjacentHTML('afterbegin', `<span class="tour-end-icon" aria-hidden="true">${svg(check)}</span>`);
      card.append(
        el('h2', '', 'Visite terminée'),
        el('p', 'lead', `Vous avez parcouru ${plural(total, 'œuvre', 'œuvres')}. Merci de votre visite !`),
      );
      const build = el('div', 'tour-build');
      build.append(
        el(
          'p',
          '',
          'Toutes ces réussites ont commencé par l’idée de quelqu’un. Et vous, que construirez-vous d’ici 2046 ?',
        ),
      );
      const atelier = el('a', 'btn btn-primary', 'Imaginer ma réussite de 2046');
      atelier.href = '/#atelier';
      atelier.insertAdjacentHTML('beforeend', svg(arrowRight, 'icon-nudge'));
      build.append(atelier);
      card.append(build);
      const others = el('ul', 'tour-cards');
      others.append(
        ...index.visites
          .filter((v) => v.id !== tour.id)
          .slice(0, 2)
          .map(tourCard),
      );
      card.append(el('p', 'footer-title', 'Prolonger la visite'), others);
    } else {
      const s = steps[step - 1];
      card = el('article', `tour-card-step${s.futur ? ' is-futur resurface' : ''}`);
      card.append(el('p', 'cartel-year', String(s.annee)));
      const h2 = el('h2', '', s.titre);
      card.append(h2, badge(s.futur));
      const text = el('p', 'cartel-text', s.resume);
      card.append(text);
      const room = salleById.get(s.salle);
      const meta = el('p', 'meta-line');
      const roomLink = el('a', '', room.nom);
      roomLink.href = `/salle/${room.id}`;
      meta.append('Salle : ', roomLink);
      card.append(meta);
      const actions = el('div', 'cartel-actions');
      const more = el('a', 'link-arrow', 'Voir le cartel complet');
      more.href = `/oeuvre/${s.id}`;
      more.insertAdjacentHTML('beforeend', svg(arrowRight));
      actions.append(more);
      card.append(actions);
      // Full text from the room file (one small request per new room, then cached).
      getSalle(s.salle, signal)
        .then((r) => {
          if (id !== loadId || signal.aborted) return;
          const full = r.oeuvres.find((o) => o.id === s.id);
          if (!full) return;
          text.textContent = full.texte;
          if (full.qui) text.after(el('p', 'cartel-who', full.qui));
          const listen = listenControls({
            getTracks: () => [trackFromOeuvre(full, salleById.get(full.salle)?.court)],
            id: full.id,
            label: 'Écouter cette étape',
            queueLabel: null,
            signal: stepSignal(id),
          });
          if (listen) actions.prepend(listen);
        })
        .catch(() => {}); // the short summary stays displayed if the room file cannot be loaded
    }

    stage.replaceChildren(card);
    if (motion && dir) {
      card.animate(
        [
          { opacity: 0, transform: `translateX(${dir * 24}px)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' },
      );
    }
  }

  // Each step gets its own AbortController (child of the page signal) so a step's audio
  // guide stops as soon as the visitor moves on.
  let stepCtrl = null;
  function stepSignal() {
    stepCtrl?.abort();
    stepCtrl = new AbortController();
    signal.addEventListener('abort', () => stepCtrl?.abort(), { once: true, signal: stepCtrl.signal });
    return stepCtrl.signal;
  }

  const go = (dir) => {
    stepCtrl?.abort();
    show(step + dir, dir);
  };
  root.querySelector('.tour-controls').addEventListener(
    'click',
    (e) => {
      const dir = Number(e.target.closest('button')?.dataset.dir);
      if (dir) go(dir);
    },
    { signal },
  );
  dots.addEventListener(
    'click',
    (e) => {
      const s = Number(e.target.closest('button')?.dataset.step);
      if (s) {
        stepCtrl?.abort();
        show(s, Math.sign(s - step));
      }
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight' && step <= total) go(1);
      else if (e.key === 'ArrowLeft' && step > 1) go(-1);
    },
    { signal },
  );
  signal.addEventListener('abort', () => stepCtrl?.abort(), { once: true });

  show(step);
}
