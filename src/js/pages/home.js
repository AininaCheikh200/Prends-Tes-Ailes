// Home page. Section 01 is replaced once the subject of the night is published.
import { svg, arrowRight, clock, layers, download, power, server, cookieOff, eyeOff, shield } from '../lib/icons.js';
import { mountBudget } from '../lib/budget.js';
import { revealOnce } from '../lib/reveal.js';

export const title = '';

export default function mount(root, { signal, initial }) {
  root.innerHTML = `
    <section class="hero${initial ? ' hero--intro' : ''}" aria-labelledby="hero-title">
      <div class="wrap hero-grid">
        <div class="hero-copy">
          <p class="eyebrow">La Nuit de l'Info 2026 · SupNum, Mauritanie</p>
          <h1 id="hero-title" tabindex="-1">NightShift <span>Un site construit en une nuit, qui tient sous 300&nbsp;Mo de mémoire, onglet et serveur compris.</span></h1>
          <p class="lead">Ce site présente le projet de notre équipe et la façon dont nous le gardons léger. Chaque chiffre affiché a été mesuré.</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="/memoire">Mesurer cet onglet ${svg(arrowRight, 'icon-nudge')}</a>
            <a class="btn btn-secondary" href="#principes">Comment il reste léger</a>
          </div>
          <ul class="hero-facts" aria-label="Engagements vérifiables">
            <li>${svg(cookieOff)}Aucun cookie</li>
            <li>${svg(eyeOff)}Aucun traceur</li>
            <li>${svg(shield)}Aucun script tiers</li>
          </ul>
        </div>
        <div class="budget" data-budget></div>
      </div>
    </section>

    <section class="section" aria-labelledby="projet-title">
      <div class="wrap">
        <div class="section-head">
          <p class="section-num">01</p>
          <h2 id="projet-title">Le projet</h2>
        </div>
        <div class="empty">
          <div class="empty-icon">${svg(clock)}</div>
          <div>
            <p class="status">En attente</p>
            <h3>Le sujet national est publié au lancement de l'épreuve</h3>
            <p>Cette section présentera le service développé pendant la nuit en réponse au sujet, avec ses fonctionnalités et la manière de l'utiliser.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="principes" aria-labelledby="principes-title">
      <div class="wrap">
        <div class="section-head">
          <p class="section-num">02</p>
          <h2 id="principes-title">Quatre règles pour rester léger</h2>
          <p class="section-lead">La mémoire est une contrainte de conception, pas un réglage de fin de projet. Ces règles s'appliquent à chaque page du site.</p>
        </div>
        <ul class="features">
          <li class="feature">
            <div class="feature-icon">${svg(layers)}</div>
            <h3>Une seule page en mémoire</h3>
            <p>À chaque changement de page, la précédente est retirée du DOM. Aucune page n'est gardée cachée.</p>
          </li>
          <li class="feature">
            <div class="feature-icon">${svg(download)}</div>
            <h3>Du code chargé à la demande</h3>
            <p>Chaque page est un module séparé, téléchargé seulement à sa première ouverture.</p>
          </li>
          <li class="feature">
            <div class="feature-icon">${svg(power)}</div>
            <h3>Rien ne reste derrière vous</h3>
            <p>Écouteurs, minuteurs et observateurs s'arrêtent dès que vous quittez une page, grâce à un <code>AbortController</code>.</p>
          </li>
          <li class="feature">
            <div class="feature-icon">${svg(server)}</div>
            <h3>Un serveur qui ne garde rien</h3>
            <p>Node.js sans framework : fichiers envoyés en flux, compressés une fois au build, aucun cache en mémoire.</p>
          </li>
        </ul>
      </div>
    </section>

    <section class="section" aria-labelledby="flow-title">
      <div class="wrap flow">
        <div class="section-head">
          <p class="section-num">03</p>
          <h2 id="flow-title">Ce qui se passe quand vous cliquez sur un lien</h2>
          <p class="section-lead">La page ne se recharge jamais entièrement. Le routeur du site enchaîne quatre étapes, dans cet ordre.</p>
        </div>
        <div class="flow-track">
          <span class="flow-fill" aria-hidden="true"></span>
          <ol class="flow-steps">
            <li class="step"><span class="step-dot" aria-hidden="true">1</span><div><h3>Le module arrive</h3><p>Le code de la page est téléchargé à la première visite, puis réutilisé les fois suivantes.</p></div></li>
            <li class="step"><span class="step-dot" aria-hidden="true">2</span><div><h3>L'ancienne page s'arrête</h3><p>Son signal d'arrêt libère tous ses écouteurs, minuteurs et observateurs.</p></div></li>
            <li class="step"><span class="step-dot" aria-hidden="true">3</span><div><h3>La nouvelle page est construite</h3><p>Elle remplace l'ancienne dans la zone principale, qui ne contient jamais qu'une page.</p></div></li>
            <li class="step"><span class="step-dot" aria-hidden="true">4</span><div><h3>Vous êtes guidé</h3><p>Le titre de l'onglet change et le focus passe au titre de la page, pour le clavier et les lecteurs d'écran.</p></div></li>
          </ol>
        </div>
        <p><a class="link-arrow" href="/memoire#journal">Voir le journal de vos propres navigations ${svg(arrowRight)}</a></p>
      </div>
    </section>
  `;

  mountBudget(root.querySelector('[data-budget]'), { signal, headingLevel: 'h2' });
  revealOnce([root.querySelector('.flow')], signal);
}
