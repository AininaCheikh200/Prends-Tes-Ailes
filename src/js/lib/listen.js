// "Écouter" / "Ajouter à la file" buttons used by the pages. The player module (player.js) is
// downloaded the first time a visitor presses one of them, never before.
import { svg, headphones, listIcon, pause, check } from './icons.js';
import { el } from './musee-ui.js';
import { trackText } from './track-text.js';

let loading = null;
// The museum voice manifest (src/data/voix.json) comes with the player; without it (not generated,
// offline), the player reads with the browser's speech synthesis.
export const loadPlayer = () =>
  (loading ??= import('./player.js').then(async (m) => {
    try {
      const r = await fetch('/data/voix.json', { signal: AbortSignal.timeout(4000) });
      if (r.ok) m.setManifest(await r.json());
    } catch {
      // no museum voice: speech synthesis
    }
    return m;
  }));
const supported = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

/** Track for one exhibit: the text read aloud says whether it is real or imagined. */
export function trackFromOeuvre(o, salleNom) {
  return {
    id: o.id,
    titre: o.titre,
    sub: `${salleNom ? `${salleNom} · ` : ''}${o.annee}${o.futur ? ' · imaginé' : ''}`,
    href: `/oeuvre/${o.id}`,
    text: trackText(o),
  };
}

/**
 * Returns a group of buttons, or null when this browser has no speech synthesis (nothing is shown).
 * getTracks() may be async (e.g. loads room files). `id` (single exhibit) lets the button show
 * "Pause" while that exhibit is being read.
 */
export function listenControls({
  getTracks,
  label = 'Écouter',
  queueLabel = 'Ajouter à la file',
  id,
  onState,
  signal,
}) {
  if (!supported) return null;
  const box = el('div', 'listen');
  const playBtn = el('button', 'btn btn-secondary audioguide');
  playBtn.type = 'button';
  const queueBtn = queueLabel ? el('button', 'btn btn-secondary listen-queue') : null;
  let playing = false;

  const renderPlay = (busy = false) => {
    playBtn.disabled = busy;
    playBtn.setAttribute('aria-pressed', String(playing));
    playBtn.innerHTML = busy
      ? '<span class="spinner" aria-hidden="true"></span> Préparation…'
      : `${svg(playing ? pause : headphones)} ${playing ? 'Pause' : label}`;
  };
  renderPlay();
  box.append(playBtn);

  if (queueBtn) {
    queueBtn.type = 'button';
    queueBtn.innerHTML = `${svg(listIcon)} ${queueLabel}`;
    box.append(queueBtn);
  }
  const note = el('p', 'field-hint listen-note');
  note.hidden = true;
  box.append(note);

  let unsubscribe = null;
  const watch = (player) => {
    if (unsubscribe || (!id && !onState) || signal.aborted) return;
    unsubscribe = player.subscribe((s) => {
      onState?.(s);
      const now = s.track?.id === id && (s.status === 'playing' || s.status === 'loading');
      if (now !== playing) {
        playing = now;
        renderPlay();
      }
    });
  };
  // If the player is already loaded (another page started it), reflect its state at once.
  if (loading) loading.then(watch, () => {});
  signal.addEventListener('abort', () => unsubscribe?.(), { once: true });

  const run = async (action) => {
    note.hidden = true;
    if (action === 'play') renderPlay(true);
    try {
      const [player, tracks] = await Promise.all([loadPlayer(), getTracks()]);
      if (signal.aborted) return;
      watch(player);
      if (action === 'play') {
        const s = player.snapshot();
        if (id && s.track?.id === id && s.status !== 'idle') player.toggle();
        else player.playNow(tracks);
      } else {
        const added = player.enqueue(tracks);
        queueBtn.innerHTML = `${svg(check)} ${added ? 'Ajouté à la file' : 'Déjà dans la file'}`;
        const t = setTimeout(() => {
          if (!signal.aborted) queueBtn.innerHTML = `${svg(listIcon)} ${queueLabel}`;
        }, 2200);
        signal.addEventListener('abort', () => clearTimeout(t), { once: true });
      }
    } catch (err) {
      if (signal.aborted) return;
      console.error(err);
      note.textContent = 'L’audioguide n’a pas pu démarrer. Vérifiez votre connexion puis réessayez.';
      note.hidden = false;
    } finally {
      if (!signal.aborted && action === 'play') renderPlay();
    }
  };
  playBtn.addEventListener('click', () => run('play'), { signal });
  queueBtn?.addEventListener('click', () => run('queue'), { signal });
  return box;
}
