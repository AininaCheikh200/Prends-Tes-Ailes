// « L'atelier du futur » : the visitor imagines their own achievement for 2046 and sees it
// exhibited as a museum label. Everything stays in this page: nothing is sent, nothing is
// stored (no cookie, no localStorage), and the label disappears when the page is left.
import { svg, hourglass } from './icons.js';
import { el } from './musee-ui.js';
import { listenControls } from './listen.js';

const MAX_TITLE = 80;
const MAX_TEXT = 280;

export function mountAtelier(container, { signal }) {
  container.innerHTML = `
    <form class="atelier-form" novalidate aria-describedby="atelier-note">
      <div class="field">
        <label class="field-label" for="atelier-titre">Le nom de votre réussite</label>
        <input id="atelier-titre" name="titre" type="text" maxlength="${MAX_TITLE}" autocomplete="off" placeholder="Ex. : l’école ouverte à toutes et tous" aria-describedby="atelier-titre-err">
        <p class="field-error" id="atelier-titre-err" hidden></p>
      </div>
      <div class="field">
        <label class="field-label" for="atelier-annee">Son année, entre 2027 et 2046</label>
        <input id="atelier-annee" name="annee" type="number" inputmode="numeric" min="2027" max="2046" step="1" value="2046" aria-describedby="atelier-annee-err">
        <p class="field-error" id="atelier-annee-err" hidden></p>
      </div>
      <div class="field">
        <label class="field-label" for="atelier-texte">Ce qu’elle change, en une ou deux phrases</label>
        <textarea id="atelier-texte" name="texte" rows="4" maxlength="${MAX_TEXT}" aria-describedby="atelier-texte-count atelier-texte-err"></textarea>
        <p class="field-hint" id="atelier-texte-count" aria-live="polite">0 / ${MAX_TEXT} caractères</p>
        <p class="field-error" id="atelier-texte-err" hidden></p>
      </div>
      <button class="btn btn-primary" type="submit">${svg(hourglass)} Exposer mon souvenir</button>
      <p class="field-hint" id="atelier-note">Rien n’est envoyé ni enregistré : votre cartel n’existe que dans cette page.</p>
    </form>
    <div class="atelier-preview" aria-live="polite">
      <div class="atelier-empty">
        <p class="room-num">Votre cartel</p>
        <p>Il apparaîtra ici, exposé comme les autres souvenirs du futur.</p>
      </div>
    </div>`;

  const form = container.querySelector('form');
  const preview = container.querySelector('.atelier-preview');
  const count = container.querySelector('#atelier-texte-count');
  let exhibitCtrl = null; // aborts the previous label's audio guide when a new one is exhibited

  const setError = (name, message) => {
    const input = form.elements[name];
    const err = container.querySelector(`#atelier-${name}-err`);
    err.textContent = message ?? '';
    err.hidden = !message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    return !message;
  };

  form.addEventListener(
    'input',
    (e) => {
      if (e.target.name === 'texte') count.textContent = `${e.target.value.length} / ${MAX_TEXT} caractères`;
      if (e.target.getAttribute('aria-invalid')) setError(e.target.name, null); // clear as soon as it is corrected
    },
    { signal },
  );

  form.addEventListener(
    'submit',
    (e) => {
      e.preventDefault();
      count.textContent = `${form.texte.value.length} / ${MAX_TEXT} caractères`;
      const titre = form.titre.value.trim().replace(/\s+/g, ' ');
      const texte = form.texte.value.trim().replace(/\s+/g, ' ');
      const annee = Number(form.annee.value);
      const ok = [
        setError('titre', titre.length < 3 ? 'Donnez un nom d’au moins 3 caractères à votre réussite.' : null),
        setError(
          'annee',
          !Number.isInteger(annee) || annee < 2027 || annee > 2046
            ? 'Choisissez une année entière entre 2027 et 2046 : c’est l’avenir que nous avons aperçu.'
            : null,
        ),
        setError('texte', texte.length < 10 ? 'Décrivez-la en au moins 10 caractères.' : null),
      ];
      const firstInvalid = ['titre', 'annee', 'texte'][ok.indexOf(false)];
      if (firstInvalid) {
        form.elements[firstInvalid].focus();
        return;
      }

      exhibitCtrl?.abort();
      exhibitCtrl = new AbortController();
      signal.addEventListener('abort', () => exhibitCtrl?.abort(), { once: true, signal: exhibitCtrl.signal });

      // Built with textContent only: the visitor's words are never interpreted as HTML.
      const card = el('article', 'tour-card-step is-futur atelier-card resurface');
      card.append(el('p', 'cartel-year', String(annee)));
      card.append(el('h3', 'atelier-card-title', titre));
      const b = el('span', 'badge badge-futur', 'Votre souvenir du futur');
      b.insertAdjacentHTML('afterbegin', svg(hourglass));
      card.append(b, el('p', 'cartel-text', texte));
      const track = {
        id: `atelier-${annee}-${titre}`,
        titre,
        sub: `Votre souvenir du futur · ${annee}`,
        text: `${titre}. Votre souvenir du futur, en ${annee}. ${texte}`,
      };
      const listen = listenControls({
        getTracks: () => [track],
        id: track.id,
        label: 'Écouter mon souvenir',
        signal: exhibitCtrl.signal,
      });
      if (listen) card.append(listen);
      card.append(
        el(
          'p',
          'field-hint',
          'Exposé dans cette page seulement. Toutes les réussites réelles de ce musée ont commencé ainsi : par une idée.',
        ),
      );
      preview.replaceChildren(card);
      card.querySelector('h3').tabIndex = -1;
      card.querySelector('h3').focus({ preventScroll: false });
    },
    { signal },
  );
}
