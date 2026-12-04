// Accessibility statement. It lists ONLY what the automated checks verify (scripts/check-ui.mjs,
// check-player.mjs, check-responsive.mjs) and says plainly what has not been tested yet.
import { mountDoc } from '../lib/doc.js';
import { svg, keyboard, headphones, contrast } from '../lib/icons.js';

export const title = 'Accessibilité';

export default function mount(root, { signal }) {
  mountDoc(root, {
    signal,
    eyebrow: 'Un musée ouvert à toutes et tous',
    title: 'Accessibilité',
    lead: 'Ce que nous avons vérifié, comment, et ce qui reste à tester.',
    updated: '4 décembre 2026',
    summary: `
      <ul class="summary" aria-label="En bref">
        <li><span class="feature-icon">${svg(keyboard)}</span><strong>Tout au clavier</strong><span>Navigation, visites, collection et audioguide.</span></li>
        <li><span class="feature-icon">${svg(headphones)}</span><strong>Audioguide sous-titré</strong><span>La phrase lue s’affiche pendant l’écoute.</span></li>
        <li><span class="feature-icon">${svg(contrast)}</span><strong>Contrastes AA</strong><span>Thème clair et thème sombre.</span></li>
      </ul>`,
    body: `
      <section>
        <h2 id="clavier">Navigation au clavier</h2>
        <ul>
          <li>Un lien « Aller au contenu » est le premier élément atteint avec la touche Tab.</li>
          <li>À chaque changement de page, le focus passe au titre de la nouvelle page et le titre de l’onglet change.</li>
          <li>Pendant une visite guidée, les flèches gauche et droite changent d’œuvre.</li>
          <li>L’audioguide se pilote au clavier : K (lecture / pause), J et L (phrase précédente / suivante), Maj + P et Maj + N (œuvre précédente / suivante), M (son), &lt; et &gt; (vitesse). Ces raccourcis sont désactivés pendant la saisie dans un champ.</li>
        </ul>
      </section>
      <section>
        <h2 id="lecture">Lecture et contrastes</h2>
        <ul>
          <li>Les couleurs de texte respectent le niveau AA des WCAG (rapport d’au moins 4,5:1) dans le thème clair et dans le thème sombre, choisis selon le réglage de votre appareil.</li>
          <li>Aucun texte n’est affiché en dessous de 12 pixels, sur toutes les pages et toutes les tailles d’écran testées.</li>
          <li>Les polices sont celles de votre système, et le zoom du navigateur reste disponible.</li>
          <li>Si vous avez demandé à réduire les animations, le site n’en joue aucune.</li>
        </ul>
      </section>
      <section>
        <h2 id="audioguide">Audioguide</h2>
        <ul>
          <li>Chaque œuvre, chaque salle et chaque visite peut être écoutée. Elles sont lues par la « voix du musée », une voix française enregistrée à l’avance avec ElevenLabs et servie par notre site : la même voix dans tous les navigateurs. Rien ne démarre sans que vous appuyiez sur « Écouter ».</li>
          <li>La phrase en cours de lecture est affichée sous le lecteur, pour suivre le texte des yeux.</li>
          <li>Vitesse (0,75 à 2 fois), volume, choix de la voix française et file d’écoute sont réglables à tout moment.</li>
          <li>Si votre navigateur ne propose pas de synthèse vocale, les boutons d’écoute ne sont pas affichés.</li>
          <li>Si un enregistrement ne peut pas être chargé, ou si vous choisissez une autre voix dans le lecteur, le texte est lu par la synthèse vocale de votre navigateur, toujours avec une voix française. Si aucune n’est installée sur votre appareil, l’audioguide l’indique au lieu de lire le français avec une voix étrangère.</li>
          <li>Dans ce cas, Chrome utilise en priorité sa voix « Google français » (en ligne) : nous avons constaté qu’un Chrome ouvert depuis longtemps peut lire avec la voix anglaise du système, quelle que soit la voix française demandée. Sans connexion, l’audioguide passe tout seul à une voix de l’appareil.</li>
        </ul>
      </section>
      <section>
        <h2 id="appareils">Écrans et appareils vérifiés</h2>
        <p>Chaque page est vérifiée automatiquement à huit tailles d’écran, du petit téléphone (320 pixels de large) au grand écran (1920 pixels), en passant par les téléphones en paysage et les tablettes, avec les commandes tactiles simulées. Sur chacune : pas de défilement horizontal, cibles tactiles d’au moins 24 pixels de côté et menu adapté.</p>
        <p>Ces vérifications sont faites avec le moteur de Chrome.</p>
      </section>
      <section>
        <h2 id="limites">Ce qui n’a pas encore été testé</h2>
        <ul>
          <li>Safari (macOS et iPhone) et Firefox.</li>
          <li>Un vrai lecteur d’écran (VoiceOver, NVDA, TalkBack). Les commandes ont des noms accessibles, mais nous ne l’avons pas vérifié en conditions réelles.</li>
          <li>Avec la synthèse vocale du navigateur, les durées sont des estimations, signalées par « ≈ » : elle ne donne pas la durée à l’avance. Avec la voix du musée, elles sont exactes.</li>
        </ul>
      </section>
      <section>
        <h2 id="signaler">Signaler un problème</h2>
        <p>Si une partie du musée vous est difficile d’accès, écrivez-nous&nbsp;: <span class="todo">À compléter : adresse électronique de l’équipe</span></p>
      </section>`,
  });
}
