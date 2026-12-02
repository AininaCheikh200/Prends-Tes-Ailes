// Privacy and cookie policy. It describes what the code in this repository actually does.
// Update it in the same commit as any feature that collects or stores data.
export const title = 'Confidentialité';

export default function mount(root) {
  root.innerHTML = `
    <h1 tabindex="-1">Politique de confidentialité et cookies</h1>
    <p class="lead">Ce site ne demande aucune donnée personnelle et ne dépose aucun cookie.</p>

    <h2>Données collectées</h2>
    <ul>
      <li>Aucun compte, aucun formulaire et aucune mesure d'audience.</li>
      <li>Aucun script, aucune police et aucune image provenant d'un autre site&nbsp;: la politique de sécurité du contenu (CSP) envoyée par notre serveur bloque ces requêtes.</li>
      <li>Pour limiter les abus, notre serveur garde votre adresse IP en mémoire vive pendant au plus une minute. Elle n'est ni écrite sur disque ni transmise à qui que ce soit.</li>
    </ul>
    <p>L'hébergeur du site peut tenir ses propres journaux de connexion&nbsp;: <span class="todo">À compléter : durée de conservation indiquée par l'hébergeur</span></p>

    <h2>Cookies et stockage local</h2>
    <p>Le site ne dépose aucun cookie et n'utilise ni <code>localStorage</code>, ni <code>sessionStorage</code>, ni IndexedDB. Aucun bandeau de consentement n'est donc affiché.</p>

    <h2>Vos droits</h2>
    <p>Pour toute question sur vos données ou pour demander leur suppression, écrivez-nous&nbsp;: <span class="todo">À compléter : adresse électronique de l'équipe</span></p>
  `;
}
