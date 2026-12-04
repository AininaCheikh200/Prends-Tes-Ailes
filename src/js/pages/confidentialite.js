// Privacy and cookie policy. It describes what the code in this repository actually does.
// Update it in the same commit as any feature that collects or stores data.
import { mountDoc } from '../lib/doc.js';
import { svg, cookieOff, eyeOff, timer } from '../lib/icons.js';

export const title = 'Confidentialité';

export default function mount(root, { signal }) {
  mountDoc(root, {
    signal,
    eyebrow: 'Informations légales',
    title: 'Confidentialité et cookies',
    lead: "Ce site ne vous demande aucune donnée personnelle. Voici exactement ce qu'il fait, et ne fait pas.",
    updated: '3 décembre 2026',
    summary: `
      <ul class="summary" aria-label="En bref">
        <li><span class="feature-icon">${svg(cookieOff)}</span><strong>Aucun cookie</strong><span>Ni cookie, ni stockage local dans votre navigateur.</span></li>
        <li><span class="feature-icon">${svg(eyeOff)}</span><strong>Aucun suivi</strong><span>Pas de mesure d'audience, aucun script ni contenu d'un autre site.</span></li>
        <li><span class="feature-icon">${svg(timer)}</span><strong>IP gardée 1 minute</strong><span>En mémoire vive seulement, pour limiter les abus.</span></li>
      </ul>`,
    body: `
      <section>
        <h2 id="donnees">Données collectées</h2>
        <ul>
          <li>Aucun compte et aucune mesure d'audience.</li>
          <li>Ce que vous écrivez dans « l'atelier du futur » (page d'accueil) et dans la recherche de la collection reste dans votre navigateur : rien n'est envoyé au serveur ni enregistré, et tout disparaît quand vous quittez la page.</li>
          <li>Aucun script, aucune police et aucune image provenant d'un autre site&nbsp;: la politique de sécurité du contenu (CSP) envoyée par notre serveur bloque ces requêtes.</li>
          <li>Pour limiter les abus, notre serveur garde votre adresse IP en mémoire vive pendant au plus une minute. Elle n'est ni écrite sur disque ni transmise à qui que ce soit.</li>
          <li>Les mesures de la page Mémoire sont calculées dans votre navigateur et ne sont envoyées nulle part.</li>
          <li>Audioguide&nbsp;: la « voix du musée » est un enregistrement préparé à l'avance et servi par notre site. Pendant l'écoute, rien n'est envoyé à un autre service.</li>
          <li>Si cet enregistrement ne peut pas être chargé, ou si vous choisissez une autre voix dans le lecteur, la synthèse vocale de votre navigateur prend le relais. Dans Chrome, elle utilise en priorité la voix « Google français », car Chrome n'applique pas toujours les voix de l'appareil. C'est une voix en ligne&nbsp;: Chrome envoie alors à Google le texte du cartel lu (le texte public de l'œuvre, rien d'autre) pour le prononcer. Les voix sans la mention « en ligne » restent sur votre appareil.</li>
        </ul>
        <p>L'hébergeur du site peut tenir ses propres journaux de connexion&nbsp;: <span class="todo">À compléter : durée de conservation indiquée par l'hébergeur</span></p>
      </section>
      <section>
        <h2 id="cookies">Cookies et stockage local</h2>
        <p>Le site ne dépose aucun cookie et n'utilise ni <code>localStorage</code>, ni <code>sessionStorage</code>, ni IndexedDB. Aucun bandeau de consentement n'est donc nécessaire, et aucun n'est affiché.</p>
      </section>
      <section>
        <h2 id="droits">Vos droits</h2>
        <p>Pour toute question sur vos données ou pour demander leur suppression, écrivez-nous&nbsp;: <span class="todo">À compléter : adresse électronique de l'équipe</span></p>
      </section>`,
  });
}
