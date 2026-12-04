// Memory budget gauge: the 300 MB limit as a track, filled by the measured tab and
// server values. The bars and the total animate once, when the gauge first becomes visible.
import { reference } from '../data/mesures.js';
import { revealOnce, countUp } from './reveal.js';

const nf = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmt = (n) => nf.format(n);

export function mountBudget(container, { signal, headingLevel = 'p', detailsLink = true }) {
  const { limit, tab, server, date } = reference;
  // Rounded like the figures shown, so tab + server = total on screen (54,8 + 62,0 = 116,8).
  const used = Math.round((tab.value + server.value) * 10) / 10;
  const H = headingLevel;
  container.innerHTML = `
    <div class="budget-head">
      <${H} class="budget-title">Budget mémoire</${H}>
      <p class="budget-limit">limite ${limit} Mo</p>
    </div>
    <p class="budget-figure"><span class="budget-total">${fmt(used)}</span><span class="budget-unit">Mo mesurés, onglet et serveur</span></p>
    <div class="budget-track" role="img" aria-label="Onglet ${fmt(tab.value)} Mo et serveur ${fmt(server.value)} Mo, sur une limite de ${limit} Mo">
      <span class="seg seg-tab"></span><span class="seg seg-server"></span>
    </div>
    <div class="budget-scale" aria-hidden="true"><span>0</span><span>100</span><span>200</span><span>${limit} Mo</span></div>
    <dl class="budget-legend">
      <div><dt><span class="swatch swatch-tab"></span>Onglet Chrome</dt><dd>${fmt(tab.value)} Mo<small>objectif &lt; ${tab.target} Mo${tab.over ? `, ${tab.over}` : ''}</small></dd></div>
      <div><dt><span class="swatch swatch-server"></span>Serveur Node.js</dt><dd>${fmt(server.value)} Mo<small>objectif &lt; ${server.target} Mo</small></dd></div>
      <div><dt><span class="swatch swatch-free"></span>Marge restante</dt><dd>${fmt(limit - used)} Mo<small>${Math.round(((limit - used) / limit) * 100)} % de la limite</small></dd></div>
    </dl>
    <p class="budget-source">Pires valeurs mesurées le ${date}, Chrome headless.${detailsLink ? ' <a href="/memoire#reference">Méthode et détails</a>' : ''}</p>`;

  // Widths are data, set through the CSSOM (allowed by our CSP, unlike style="" attributes).
  container.querySelector('.seg-tab').style.width = `${(tab.value / limit) * 100}%`;
  container.querySelector('.seg-server').style.width = `${(server.value / limit) * 100}%`;
  const total = container.querySelector('.budget-total');
  revealOnce([container], signal, () => countUp(total, used, { signal, format: fmt }));
}
