export const title = 'Page introuvable';

export default function mount(root) {
  root.innerHTML = `
    <h1 tabindex="-1">Page introuvable</h1>
    <p>L'adresse demandée ne correspond à aucune page de ce site.</p>
    <p><a href="/">Retour à l'accueil</a></p>
  `;
}
