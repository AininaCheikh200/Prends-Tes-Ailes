// Audio guide: reads an exhibit label aloud with the browser's own speech synthesis.
// No audio file is downloaded and nothing starts by itself: the visitor presses the button.
// Speech is cancelled when the page is left (signal) or when another guide starts.
import { svg, headphones, stop } from './icons.js';

const supported = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

/** Returns a <button>, or null when speech synthesis is unavailable (then nothing is shown). */
export function audioguideButton(getText, { signal }) {
  if (!supported) return null;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-secondary audioguide';
  let speaking = false;

  const render = () => {
    button.setAttribute('aria-pressed', String(speaking));
    button.innerHTML = speaking ? `${svg(stop)} Arrêter la lecture` : `${svg(headphones)} Écouter l’audioguide`;
  };
  const stopSpeaking = () => {
    if (speaking) speechSynthesis.cancel();
    speaking = false;
    render();
  };

  button.addEventListener(
    'click',
    () => {
      if (speaking) return stopSpeaking();
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(getText());
      u.lang = 'fr-FR';
      u.rate = 0.95;
      u.onend = u.onerror = () => {
        speaking = false;
        if (!signal.aborted) render();
      };
      speaking = true;
      render();
      speechSynthesis.speak(u);
    },
    { signal },
  );
  signal.addEventListener('abort', () => speaking && speechSynthesis.cancel(), { once: true });
  render();
  return button;
}
