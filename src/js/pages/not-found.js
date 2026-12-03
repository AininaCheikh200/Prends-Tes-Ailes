import { svg, arrowRight } from '../lib/icons.js';

export const title = 'Page introuvable';

export default function mount(root) {
  root.innerHTML = `
    <div class="wrap lost">
      <svg class="lost-art" viewBox="0 0 160 160" aria-hidden="true" focusable="false">
        <circle cx="80" cy="80" r="62" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1.5" stroke-dasharray="3 7"/>
        <path fill="currentColor" d="M96 34a48 48 0 1 0 30 68 38.5 38.5 0 0 1-30-68Z"/>
        <circle cx="134" cy="44" r="5" fill="var(--accent)"/>
      </svg>
      <div class="lost-copy">
        <p class="lost-code">ERREUR 404</p>
        <h1 tabindex="-1">Cette page n'existe pas</h1>
        <p class="lead">L'adresse <span class="lost-path"></span> ne correspond à aucune page du site. Le lien est peut-être incomplet, ou ce souvenir s'est déjà effacé.</p>
        <ul class="link-cards" aria-label="Pages disponibles">
          <li><a class="link-card" href="/"><strong>Le musée</strong><span>Le plan et les six salles</span>${svg(arrowRight)}</a></li>
          <li><a class="link-card" href="/collection"><strong>Collection</strong><span>Toutes les œuvres, avec recherche</span>${svg(arrowRight)}</a></li>
        </ul>
      </div>
    </div>
  `;
  root.querySelector('.lost-path').textContent = location.pathname; // textContent: never interpreted as HTML
}
