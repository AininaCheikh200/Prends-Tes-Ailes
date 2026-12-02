// Legal notice. Every <span class="todo"> must be filled by the team before submission:
// we do not invent contact details or hosting information.
export const title = 'Mentions légales';

export default function mount(root) {
  root.innerHTML = `
    <h1 tabindex="-1">Mentions légales</h1>

    <h2>Éditeur du site</h2>
    <p>Équipe NightShift, étudiants de SupNum (Mauritanie), dans le cadre de La Nuit de l'Info 2026.</p>
    <p>Responsable de la publication&nbsp;: <span class="todo">À compléter : nom du responsable</span></p>
    <p>Contact&nbsp;: <span class="todo">À compléter : adresse électronique de l'équipe</span></p>

    <h2>Hébergement</h2>
    <p><span class="todo">À compléter : nom, adresse et moyen de contact de l'hébergeur</span></p>

    <h2>Propriété intellectuelle</h2>
    <p>Le code source, les textes et les icônes de ce site ont été réalisés par l'équipe NightShift. Le site utilise les polices déjà installées sur votre appareil et ne télécharge aucune police externe.</p>
    <p>Les éventuels contenus de tiers sont crédités à l'endroit où ils apparaissent, avec leur licence.</p>
  `;
}
