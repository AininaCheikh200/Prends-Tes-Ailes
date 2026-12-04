// Legal notice. Every <span class="todo"> must be filled by the team before submission:
// we do not invent contact details or hosting information.
import { mountDoc } from '../lib/doc.js';

export const title = 'Mentions légales';

export default function mount(root, { signal }) {
  mountDoc(root, {
    signal,
    eyebrow: 'Informations légales',
    title: 'Mentions légales',
    lead: 'Qui publie ce site, où il est hébergé et à qui appartient son contenu.',
    updated: '3 décembre 2026',
    body: `
      <section>
        <h2 id="editeur">Éditeur du site</h2>
        <p>Équipe NightShift, étudiants de SupNum (Mauritanie), dans le cadre de La Nuit de l'Info 2026.</p>
        <dl>
          <div><dt>Responsable de la publication</dt><dd><span class="todo">À compléter : nom du responsable</span></dd></div>
          <div><dt>Contact</dt><dd><span class="todo">À compléter : adresse électronique de l'équipe</span></dd></div>
        </dl>
      </section>
      <section>
        <h2 id="hebergement">Hébergement</h2>
        <dl>
          <div><dt>Hébergeur</dt><dd><span class="todo">À compléter : nom, adresse et moyen de contact de l'hébergeur</span></dd></div>
        </dl>
      </section>
      <section>
        <h2 id="propriete">Propriété intellectuelle</h2>
        <p>Le code source, les textes, le logo et les icônes de ce site ont été réalisés par l'équipe NightShift.</p>
        <p>La voix de l'audioguide (« voix du musée ») a été générée avec ElevenLabs à partir de nos textes.</p>
        <p>Le site utilise les polices déjà installées sur votre appareil et ne télécharge aucune police externe. Les éventuels contenus de tiers seront crédités à l'endroit où ils apparaissent, avec leur licence.</p>
      </section>`,
  });
}
