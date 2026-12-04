// Audioguide player checks with REAL speech synthesis in Chrome (no dependency).
//   npm run build && npm start        # in another terminal
//   node scripts/check-player.mjs --url=http://127.0.0.1:8080
// speechSynthesis.speak is wrapped to RECORD each utterance (text, rate, volume) and then passed to the
// real engine, so start/end events come from the actual voice. Exit code 1 if any check fails.
import { launchChrome, sleep } from './lib/chrome.mjs';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const BASE = arg('url', 'http://127.0.0.1:8080');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${name}${detail ? ` (${detail})` : ''}`);
};

const RECORDER = `(() => {
  window.__utt = [];
  window.__events = [];
  const real = speechSynthesis.speak.bind(speechSynthesis);
  speechSynthesis.speak = (u) => {
    window.__utt.push({ text: u.text, rate: u.rate, volume: u.volume, voice: u.voice?.name ?? '', voiceLang: u.voice?.lang ?? '', lang: u.lang });
    u.addEventListener('start', () => window.__events.push('start'));
    u.addEventListener('end', () => window.__events.push('end'));
    real(u);
  };
})();`;

const browser = await launchChrome({ chrome: arg('chrome', undefined) });
const page = await browser.newPage();
const { s, evaluate } = page;
const problems = [];
page.on('Runtime.exceptionThrown', (p) =>
  problems.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text),
);
await s('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
await s('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

const state = () =>
  evaluate(`(() => { const p = document.querySelector('.player'); if (!p || p.hidden) return null;
    const q = (s) => p.querySelector(s);
    return { status: p.dataset.status, title: q('.player-title').textContent, kicker: q('.player-kicker').textContent,
      elapsed: q('[data-p=elapsed]').textContent, remaining: q('[data-p=remaining]').textContent,
      value: Number(q('[data-p=slider]').getAttribute('aria-valuenow')), caption: q('.player-caption').textContent,
      rate: q('[data-p=rate]').value, mute: q('[data-p=mute]').getAttribute('aria-pressed'), count: q('[data-p=count]').textContent,
      shuffle: q('[data-p=shuffle]').getAttribute('aria-pressed'), repeat: q('[data-p=repeat]').getAttribute('aria-label'),
      error: q('[data-p=error]').hidden ? '' : q('[data-p=error]').textContent.trim(),
      utt: window.__utt.length, last: window.__utt.at(-1), speaking: speechSynthesis.speaking, events: window.__events.join(',') }; })()`);
const waitFor = async (fn, timeout = 15000) => {
  for (let t = 0; t < timeout; t += 200) {
    const v = await state();
    if (v && fn(v)) return v;
    await sleep(200);
  }
  return state();
};
const click = (sel) => evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`);
const key = async (k, shift = false) => {
  await s('Input.dispatchKeyEvent', { type: 'keyDown', key: k, modifiers: shift ? 8 : 0 });
  await s('Input.dispatchKeyEvent', { type: 'keyUp', key: k, modifiers: shift ? 8 : 0 });
};

const frenchOnly = async (label) => {
  const r = await evaluate(
    "({ n: window.__utt.length, bad: window.__utt.filter((u) => !/^fr([-_]|$)/i.test(u.voiceLang)).map((u) => u.voice + ' [' + u.voiceLang + ']') })",
  );
  check(
    `${label} : chaque phrase lue par une voix française`,
    r.n > 0 && r.bad.length === 0,
    `${r.n} phrases${r.bad.length ? ' · ' + r.bad[0] : ''}`,
  );
};

// 1. Single exhibit: real playback starts and advances sentence by sentence.
await page.navigate(BASE + '/oeuvre/philae');
await sleep(800);
const voices = await evaluate("speechSynthesis.getVoices().filter(v => v.lang.startsWith('fr')).map(v => v.name)");
check('voix française disponible', voices.length > 0, voices.join(', '));
const lazy0 = await evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('player'))");
await click('.cartel-actions .audioguide');
let st = await waitFor((v) => v.status === 'playing');
check('le module du lecteur n’est téléchargé qu’au premier clic', !lazy0);
check('lecture réelle : le moteur vocal démarre', st?.status === 'playing' && st.events.includes('start'), st?.events);
check(
  'première phrase lue : le titre de l’œuvre',
  st?.last?.text.startsWith('Se poser sur une comète'),
  st?.last?.text,
);
st = await waitFor((v) => v.utt >= 2 && v.value > 0, 20000);
check(
  'passage à la phrase suivante, progression qui avance',
  st?.utt >= 2 && st.value > 0 && st.events.includes('end'),
  `${st?.value} % · ${st?.elapsed} / ${st?.remaining}`,
);
check(
  'temps écoulé et restant affichés (restant estimé « ≈ »)',
  /^\d+:\d\d$/.test(st?.elapsed) && /^−≈?\d+:\d\d$/.test(st?.remaining),
  `${st?.elapsed} ${st?.remaining}`,
);
check('sous-titre : la phrase lue est affichée', st?.caption.length > 5, st?.caption);

// 2. Pause and resume from the same place.
await click('.player-play');
await sleep(600);
st = await state();
const beforeResume = st.utt;
check('pause : la voix s’arrête', st.status === 'paused' && !st.speaking, `${st.status} speaking=${st.speaking}`);
await key('k');
st = await waitFor((v) => v.utt > beforeResume && v.status === 'playing');
check(
  'raccourci K : reprise au même endroit',
  st?.status === 'playing' && st.utt === beforeResume + 1,
  st?.last?.text.slice(0, 50),
);

// 3. Sentence skip, speed, volume, mute.
const textBefore = st.last.text;
await key('l');
st = await waitFor((v) => v.last.text !== textBefore);
check('raccourci L : phrase suivante', st?.last.text !== textBefore, st?.last.text.slice(0, 50));
await evaluate(
  "(() => { const s = document.querySelector('[data-p=rate]'); s.value = '1.5'; s.dispatchEvent(new Event('change', { bubbles: true })); })()",
);
st = await waitFor((v) => v.last.rate === 1.5);
check('vitesse 1,5 × appliquée à la voix', st?.last.rate === 1.5 && st.rate === '1.5');
await evaluate(
  "(() => { const r = document.querySelector('[data-p=volume]'); r.value = '50'; r.dispatchEvent(new Event('input', { bubbles: true })); })()",
);
st = await waitFor((v) => v.last.volume === 0.5, 3000);
check('volume 50 % appliqué à la voix', st?.last.volume === 0.5);
await key('m');
st = await waitFor((v) => v.last.volume === 0);
check('raccourci M : son coupé (volume 0, bouton enfoncé)', st?.last.volume === 0 && st.mute === 'true');
await key('m');
st = await waitFor((v) => v.last.volume === 0.5);
check('son rétabli au volume précédent', st?.last.volume === 0.5 && st.mute === 'false');
await key('>');
st = await waitFor((v) => v.last.rate === 2);
check('raccourci > : vitesse 2 ×', st?.last.rate === 2);

// 4. Seek with the keyboard on the progress bar.
await evaluate("document.querySelector('[data-p=slider]').focus()");
await key('Home');
st = await waitFor((v) => v.last.text.startsWith('Se poser'));
check(
  'barre : Début revient au début du texte',
  st?.last.text.startsWith('Se poser') && st.value === 0,
  `${st?.value} %`,
);
await key('End');
st = await waitFor((v) => v.value > 70);
check('barre : Fin va vers la fin du texte', st?.value > 70, `${st?.value} %`);

// 5. Playback continues while navigating to another page (rewind first so it is really speaking).
await key('Home');
await waitFor((v) => v.status === 'playing' && v.last.text.startsWith('Se poser'));
await evaluate('document.querySelector(\'.site-header a[href="/collection"]\').click()');
await sleep(800);
st = await state();
check(
  'la lecture continue en changeant de page',
  !!st && st.title === 'Se poser sur une comète' && (st.status === 'playing' || st.status === 'loading'),
  st?.status,
);
await click('[data-a=close]');
await sleep(300);
const closed = await evaluate(
  "({ hidden: document.querySelector('.player').hidden, speaking: speechSynthesis.speaking, pad: document.body.classList.contains('has-player') })",
);
check(
  'fermer : lecteur masqué, voix arrêtée, file vidée',
  closed.hidden && !closed.speaking && !closed.pad,
  JSON.stringify(closed),
);

await frenchOnly('œuvre seule, après pause, vitesse, volume, recherche');

// 5b. Shortcuts are ignored while typing in a field (typing a « k » must not pause the voice).
await page.navigate(BASE + '/oeuvre/philae');
await sleep(800);
await click('.cartel-actions .audioguide');
await waitFor((v) => v.status === 'playing');
await evaluate('document.querySelector(\'.site-header a[href="/collection"]\').click()');
await sleep(900);
await evaluate("document.querySelector('input[name=q]').focus()");
await key('k');
await sleep(400);
st = await state();
check(
  'raccourcis ignorés pendant la saisie dans un champ',
  st.status === 'playing' || st.status === 'loading',
  st.status,
);
await click('[data-a=close]');

// 6. Room playlist: queue, next/previous, shuffle, repeat, queue panel.
await page.navigate(BASE + '/salle/espace');
await sleep(800);
await click('.room-head .audioguide');
st = await waitFor((v) => v.status === 'playing');
check('« Écouter toute la salle » : file de 7 œuvres', st?.count === '7' && st.kicker.includes('1 / 7'), st?.kicker);
await key('N', true);
st = await waitFor((v) => v.kicker.includes('2 / 7'));
check('Maj+N : œuvre suivante', st?.title === 'Entendre l’espace-temps vibrer', st?.title);
await key('P', true);
st = await waitFor((v) => v.kicker.includes('1 / 7') || v.kicker.includes('2 / 7'));
check('Maj+P : revient au début de l’œuvre ou à la précédente', /[12] \/ 7/.test(st?.kicker ?? ''), st?.kicker);
await click('[data-a=shuffle]');
st = await state();
check(
  'lecture aléatoire activée (l’œuvre en cours reste la première)',
  st.shuffle === 'true' && st.kicker.includes('aléatoire'),
  st.kicker,
);
await click('[data-a=shuffle]');
await click('[data-a=repeat]');
st = await state();
check('répétition : toute la file', st.repeat.includes('toute la file'));
await click('[data-a=repeat]');
st = await state();
check('répétition : cette œuvre', st.repeat.includes('cette œuvre'));
await click('[data-a=repeat]');
await click('[data-a=panel]');
const panel = await evaluate(
  "({ open: !document.querySelector('.player-panel').hidden, items: document.querySelectorAll('.player-queue li').length, current: document.querySelector('.player-queue li[aria-current=true] .player-queue-play')?.textContent })",
);
check(
  'panneau : file de 7 éléments, œuvre en cours marquée',
  panel.open && panel.items === 7 && !!panel.current,
  JSON.stringify(panel),
);
await evaluate("document.querySelectorAll('.player-queue li')[6].querySelector('[data-q=play]').click()");
st = await waitFor((v) => v.kicker.includes('7 / 7'));
check('clic dans la file : lit la 7e œuvre', st?.kicker.includes('7 / 7'), st?.title);
await evaluate("document.querySelectorAll('.player-queue li')[0].querySelector('[data-q=remove]').click()");
st = await state();
check('retirer de la file : 6 œuvres', st.count === '6', st.count);

// 7. Auto-advance at the end of a track (real end event), and the end of the queue.
await evaluate("document.querySelectorAll('.player-queue li')[4].querySelector('[data-q=play]').click()");
await waitFor((v) => v.kicker.includes('5 / 6'));
await evaluate("document.querySelector('[data-p=slider]').focus()");
await key('End');
st = await waitFor((v) => v.kicker.includes('6 / 6'), 30000);
check('fin réelle d’une œuvre : passage automatique à la suivante', st?.kicker.includes('6 / 6'), st?.title);
await key('End');
st = await waitFor((v) => v.status === 'ended', 30000);
check('fin de la file : état « terminé »', st?.status === 'ended', st?.status);

await frenchOnly('salle entière, 7 œuvres, fins de pistes réelles');

// 8. Tour playlist: the screen follows the voice.
await click('[data-a=close]');
await page.navigate(BASE + '/visite/express');
await sleep(800);
await click('.tour-head .audioguide');
await waitFor((v) => v.status === 'playing');
await key('N', true);
await sleep(900);
const follow = await evaluate(
  "({ count: document.querySelector('.tour-count').textContent, h2: document.querySelector('.tour-stage h2')?.textContent, title: document.querySelector('.player-title').textContent })",
);
check(
  'visite écoutée : l’écran suit la voix',
  follow.count === 'Étape 2 sur 6' && follow.h2 === follow.title,
  JSON.stringify(follow),
);

// 9. Error states: engine error, and a voice that never starts.
await click('[data-a=close]');
await page.navigate(BASE + '/oeuvre/crispr');
await sleep(600);
await evaluate(
  "speechSynthesis.speak = (u) => setTimeout(() => u.dispatchEvent(Object.assign(new Event('error'), { error: 'synthesis-failed' })), 50)",
);
await click('.cartel-actions .audioguide');
st = await waitFor((v) => v.status === 'error', 4000);
check('erreur du moteur vocal : message clair', st?.status === 'error' && /synthesis-failed/.test(st.error), st?.error);
await evaluate('speechSynthesis.speak = () => {}');
await click('.player-play');
st = await waitFor((v) => v.status === 'error' && /ne répond pas/.test(v.error), 13000);
check(
  'voix qui ne démarre pas : arrêt au bout de 6 s avec un message',
  /ne répond pas/.test(st?.error ?? ''),
  st?.error,
);

// 9b. The text is always read by a FRENCH voice, including when the browser fills its voice list late,
// and the player refuses (with a message) to read French with a non-French voice.

const late = await s('Page.addScriptToEvaluateOnNewDocument', {
  source: `(() => { const real = speechSynthesis.getVoices.bind(speechSynthesis); let ready = false;
    speechSynthesis.getVoices = () => (ready ? real() : []);
    setTimeout(() => { ready = true; speechSynthesis.dispatchEvent(new Event('voiceschanged')); }, 800); })();`,
});
await page.navigate(BASE + '/oeuvre/philae');
await sleep(150);
await click('.cartel-actions .audioguide');
st = await waitFor((v) => v.status === 'playing', 8000);
check(
  'voix chargées en retard : on attend, puis lecture en français',
  st?.status === 'playing' && /^fr/i.test(st.last?.voiceLang ?? ''),
  `${st?.last?.voice} [${st?.last?.voiceLang}]`,
);
await s('Page.removeScriptToEvaluateOnNewDocument', { identifier: late.identifier });
await click('[data-a=close]');
const noFr = await s('Page.addScriptToEvaluateOnNewDocument', {
  source: `(() => { const real = speechSynthesis.getVoices.bind(speechSynthesis);
    speechSynthesis.getVoices = () => real().filter((v) => !/^fr/i.test(v.lang)); })();`,
});
await page.navigate(BASE + '/oeuvre/philae');
await sleep(500);
await click('.cartel-actions .audioguide');
st = await waitFor((v) => v.status === 'error', 5000);
check(
  'aucune voix française : message clair, rien n’est lu en anglais',
  st?.status === 'error' && /Aucune voix française/.test(st.error) && st.utt === 0,
  `${st?.error} · ${st?.utt} énonciation(s)`,
);
await s('Page.removeScriptToEvaluateOnNewDocument', { identifier: noFr.identifier });

// 9c. Chrome's online voice « Google français » comes first (Chrome may ignore the system voices: measured),
// and when it fails (no connection), the same sentence is read by a device voice, without retrying it.
const online = await s('Page.addScriptToEvaluateOnNewDocument', {
  source: `(() => { const real = speechSynthesis.getVoices.bind(speechSynthesis); let list = null;
    speechSynthesis.getVoices = () => { const v = real(); if (!v.length) return v;
      if (!list) { list = v; const fake = v.find((x) => /^fr/i.test(x.lang) && !/^(Thomas|Amélie|Audrey|Aurélie|Microsoft)/.test(x.name));
        if (fake) Object.defineProperties(fake, { name: { value: 'Google français' }, voiceURI: { value: 'Google français' },
          lang: { value: 'fr-FR' }, localService: { value: false } }); }
      return list; };
    const speak = speechSynthesis.speak.bind(speechSynthesis); window.__online = 0;
    speechSynthesis.speak = (u) => { if (u.voice?.name !== 'Google français') return speak(u); window.__online += 1;
      setTimeout(() => u.dispatchEvent(Object.assign(new Event('error'), { error: 'network' })), 50); }; })();`,
});
await page.navigate(BASE + '/oeuvre/philae');
await sleep(500);
await click('.cartel-actions .audioguide');
st = await waitFor((v) => v.status === 'playing' && v.utt >= 2, 12000);
const tries = await evaluate('window.__online');
check(
  'voix en ligne en échec : la phrase est relue par une voix de l’appareil, sans réessayer la voix en ligne',
  tries === 1 &&
    st?.status === 'playing' &&
    /^fr/i.test(st.last?.voiceLang ?? '') &&
    st.last?.voice !== 'Google français',
  `${tries} essai(s) en ligne · ${st?.last?.voice} [${st?.last?.voiceLang}] · « ${st?.last?.text.slice(0, 30)} »`,
);
await click('[data-a=close]');
await s('Page.removeScriptToEvaluateOnNewDocument', { identifier: online.identifier });

// 10. Browser without speech synthesis: no audioguide button at all.
await s('Page.addScriptToEvaluateOnNewDocument', {
  source: 'delete window.speechSynthesis; delete window.SpeechSynthesisUtterance;',
});
await page.navigate(BASE + '/oeuvre/crispr');
await sleep(800);
check(
  'navigateur sans synthèse vocale : aucun bouton inutile',
  (await evaluate("document.querySelectorAll('.audioguide').length")) === 0,
);

check('aucune exception JavaScript', problems.length === 0, problems.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} vérifications du lecteur réussies`);
browser.close();
process.exit(failed ? 1 : 0);
