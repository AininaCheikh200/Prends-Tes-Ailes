// Home page. The project section is replaced once the subject of the night is published.
export const title = '';

export default function mount(root) {
  root.innerHTML = `
    <p class="eyebrow">La Nuit de l'Info 2026</p>
    <h1 tabindex="-1">NightShift</h1>
    <p class="lead">Équipe de SupNum, Mauritanie. Ce site réunit le projet que nous développons pendant la nuit et la démarche suivie pour le défi « Prends tes ailes ! ».</p>

    <h2>Le projet</h2>
    <p>Le sujet national est publié au lancement de l'événement. Cette section présentera le service développé en réponse.</p>

    <h2>Défi « Prends tes ailes ! »</h2>
    <p>Le site doit consommer au plus 300&nbsp;Mo de mémoire, onglet du navigateur et serveur compris. Nos objectifs internes sont nettement plus bas&nbsp;:</p>
    <div class="grid">
      <div class="panel"><h3>Onglet Chrome</h3><p>Moins de 50&nbsp;Mo d'empreinte mémoire, stable sur une longue session.</p></div>
      <div class="panel"><h3>Serveur</h3><p>Moins de 100&nbsp;Mo de RSS, dans un conteneur limité à 300&nbsp;Mo.</p></div>
      <div class="panel"><h3>Chargement</h3><p>Le code d'une page n'est téléchargé qu'à son ouverture&nbsp;; une seule page est présente dans le DOM.</p></div>
    </div>
    <p class="after-grid"><a href="/memoire">Voir les mesures en direct de cet onglet</a></p>
  `;
}
