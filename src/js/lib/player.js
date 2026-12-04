// Audioguide player: a queue of exhibit labels read aloud.
// Loaded on the first "Écouter" press (dynamic import), then lives in the app shell for the whole
// visit: playback continues while the visitor changes page.
//
// Two engines behind the same controls:
// - « Voix du musée »: MP3s generated once with ElevenLabs (scripts/generate-voice.mjs), with the
//   start time of every sentence (src/data/voix.json). Times are exact.
// - The browser's speech synthesis: fallback when a file is missing or fails, or when the visitor
//   picks a device voice. It gives no duration: progress is measured on the TEXT (sentence by
//   sentence, word by word when the voice reports boundaries), times are estimated and shown with "≈".
// In both cases the position is a character offset in the text, so captions, sentence skips and
// seeking work the same way.
//
// Memory: one queue (max 60 tracks), one utterance alive at a time, a 250 ms UI timer only while
// speaking, every listener registered once for the app lifetime.
import {
  svg,
  play,
  pause,
  skipBack,
  skipForward,
  shuffle as shuffleIcon,
  repeat as repeatIcon,
  repeatOne,
  volume as volumeIcon,
  volumeOff,
  listIcon,
  close,
  chevronDown,
  alert,
  keyboard,
} from './icons.js';
import { isFrench, pickFrenchVoice } from './voices.js';
import { sentences } from './track-text.js';

const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
export const supported = Boolean(synth && typeof SpeechSynthesisUtterance !== 'undefined');
const MAX_QUEUE = 60;
const RATES = [0.75, 1, 1.25, 1.5, 2];
const DEFAULT_CPS = 14; // French speech, characters per second at rate 1, until measured

function prepare(t) {
  const chunks = sentences(t.text);
  const starts = [];
  let total = 0;
  for (const c of chunks) {
    starts.push(total);
    total += c.length + 1;
  }
  return { ...t, chunks, starts, total };
}

// ---------- State ----------
const state = {
  queue: [],
  order: [], // play order (indexes into queue); identity unless shuffle
  pos: -1, // position in `order`
  chunk: 0,
  offset: 0, // char offset inside the chunk where the current utterance starts
  status: 'idle', // idle | loading | playing | paused | ended | error
  error: '',
  rate: 1,
  volume: 1,
  muted: false,
  shuffle: false,
  repeat: 'off', // off | all | one
  voiceURI: '',
};
let cps = DEFAULT_CPS;
let token = 0;
let utterance = null; // kept referenced: Chrome may garbage-collect a pending utterance and drop its events
let startedAt = 0;
let boundary = -1; // char index reported by the voice inside the current utterance, -1 if none
let speakTimer = 0;
let watchdog = 0;
let uiTimer = 0;
const listeners = new Set();

// ---------- Museum voice (pre-generated files) ----------
export const MUSEUM = 'musee';
let manifest = null; // { voix, modele, oeuvres: { <id>: { h, l, d, s: [sentence starts, s] } } }
const fileFailed = new Set(); // track ids whose file failed in this session: synthesis instead
let audio = null; // one <audio> element, never in the DOM, created on first use
let fileTrack = ''; // id of the track loaded in `audio`
let mode = 'speech'; // engine of the reading in progress: 'speech' | 'file'
const RELEASE_AFTER = 5000; // ms of pause before the file and its decoder are released
let idleRelease = 0;

/** Called once by listen.js with src/data/voix.json (absent file: the museum voice is not offered). */
export function setManifest(m) {
  if (manifest || !m?.oeuvres) return;
  manifest = m;
  if (!chosenByUser) state.voiceURI = MUSEUM;
  notify();
}

/** Manifest entry of a track, only if the file reads exactly this text (a summary-only track does not). */
function fileEntry(t) {
  const e = t && manifest?.oeuvres[t.id];
  return e && e.l === t.text.length && e.s.length === t.chunks.length ? e : null;
}
const useFile = (t) => state.voiceURI === MUSEUM && !fileFailed.has(t?.id) && Boolean(fileEntry(t));

/** Characters → seconds in the file, linear inside a sentence. */
function timeAt(t, e, chars) {
  const i = Math.max(
    0,
    t.starts.findLastIndex((c) => c <= chars),
  );
  const c0 = t.starts[i];
  const c1 = t.starts[i + 1] ?? t.total;
  const s0 = e.s[i];
  const s1 = e.s[i + 1] ?? e.d;
  return s0 + (s1 - s0) * Math.min(1, Math.max(0, (chars - c0) / Math.max(1, c1 - c0)));
}

/** Seconds in the file → characters, linear inside a sentence. */
function charsAt(t, e, secs) {
  const i = Math.max(
    0,
    e.s.findLastIndex((x) => x <= secs),
  );
  const s0 = e.s[i];
  const s1 = e.s[i + 1] ?? e.d;
  const c0 = t.starts[i];
  const c1 = t.starts[i + 1] ?? t.total;
  return Math.min(t.total, c0 + (c1 - c0) * Math.min(1, Math.max(0, (secs - s0) / Math.max(0.01, s1 - s0))));
}

const filePlaying = () => mode === 'file' && (state.status === 'playing' || state.status === 'loading');

function getAudio() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'auto';
  audio.addEventListener('timeupdate', () => {
    const t = current();
    const e = fileEntry(t);
    if (mode !== 'file' || !e || t.id !== fileTrack || state.status !== 'playing') return;
    const c = Math.max(
      0,
      e.s.findLastIndex((x) => x <= audio.currentTime),
    );
    if (c !== state.chunk) {
      state.chunk = c;
      state.offset = 0;
    }
  });
  audio.addEventListener('ended', () => {
    if (mode === 'file' && state.status === 'playing') trackEnded();
  });
  audio.addEventListener('error', () => {
    const t = current();
    if (mode === 'file' && t && t.id === fileTrack && audio.getAttribute('src')) fileFailedFor(t);
  });
  // Paused or resumed from outside the player (media keys, lock screen, headphones unplugged).
  // Our own pause/play happen while the status is already 'paused'/'loading', so they are ignored here.
  audio.addEventListener('pause', () => {
    if (mode !== 'file' || state.status !== 'playing' || audio.ended) return;
    freeze();
    stopSpeech();
    setStatus('paused');
  });
  audio.addEventListener('play', () => {
    if (mode === 'file' && state.status === 'paused' && fileTrack === current()?.id) {
      token += 1; // any pending play() of ours is now stale
      setStatus('playing');
    }
  });
  return audio;
}

/** The file is missing or broken: the same sentence goes on with the device voice, file not retried. */
function fileFailedFor(t) {
  if (fileFailed.has(t.id)) return; // the error event and the play() rejection both report it
  freeze();
  fileFailed.add(t.id);
  mode = 'speech';
  releaseFile();
  // Paused meanwhile (the error came late): stay paused, the device voice takes over at the next play.
  if (state.status !== 'playing' && state.status !== 'loading') return notify();
  liveMessage('Voix du musée indisponible : lecture avec la voix de l’appareil');
  speakCurrent();
}

function playFile(t, my) {
  mode = 'file';
  const e = fileEntry(t);
  const a = getAudio();
  if (fileTrack !== t.id || a.error) {
    a.src = `/audio/${encodeURIComponent(t.id)}.mp3`;
    fileTrack = t.id;
  }
  a.playbackRate = state.rate;
  a.volume = state.volume;
  a.muted = state.muted;
  a.currentTime = timeAt(t, e, t.starts[state.chunk] + state.offset);
  setStatus('loading');
  // A file that never answers (bad connection): the device voice takes over after 6 s.
  watchdog = setTimeout(() => {
    if (my === token && state.status === 'loading') fileFailedFor(t);
  }, 6000);
  a.play().then(
    () => {
      if (my !== token) return;
      clearTimeout(watchdog);
      setStatus('playing');
    },
    (err) => {
      if (my !== token) return;
      if (err?.name === 'NotAllowedError')
        setStatus('error', 'Le navigateur bloque la lecture : appuyez de nouveau sur Lecture.');
      else if (err?.name !== 'AbortError') fileFailedFor(t);
    },
  );
}

/** Stops the file and lets the browser free its decoder (closing the player). */
function releaseFile() {
  if (!audio) return;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  fileTrack = '';
}

const current = () => state.queue[state.order[state.pos]] ?? null;
const notify = () => listeners.forEach((fn) => fn(snapshot()));

export function subscribe(fn) {
  listeners.add(fn);
  fn(snapshot());
  return () => listeners.delete(fn);
}

/** Position in the current track, in characters (exact at sentence starts, measured or estimated inside). */
function charPosition() {
  const t = current();
  if (!t) return 0;
  const base = t.starts[state.chunk] + state.offset;
  if (state.status !== 'playing') return base;
  if (mode === 'file' && audio && fileTrack === t.id) return charsAt(t, fileEntry(t), audio.currentTime);
  const len = t.chunks[state.chunk].length - state.offset;
  const inside = boundary >= 0 ? boundary : Math.min(len, ((performance.now() - startedAt) / 1000) * cps * state.rate);
  return Math.min(t.total, base + inside);
}

export function snapshot() {
  const t = current();
  const pos = charPosition();
  const e = t && useFile(t) ? fileEntry(t) : null;
  // File: real seconds of the recording at the chosen speed. Speech: estimated from the speaking rate.
  const secs = e ? (chars) => timeAt(t, e, chars) / state.rate : (chars) => chars / (cps * state.rate);
  return {
    ...state,
    track: t,
    index: state.order[state.pos] ?? -1,
    length: state.queue.length,
    progress: t ? pos / t.total : 0,
    elapsed: t ? secs(pos) : 0,
    duration: t ? secs(t.total) : 0,
    sentence: t ? t.chunks[state.chunk] : '',
    exact: boundary >= 0 || Boolean(e),
    timed: Boolean(e), // durations are known (file), not estimated
  };
}

// ---------- Voices ----------
let voices = [];
let voicesLoaded = false;
const failed = new Set(); // voiceURIs that failed in this session (online voice offline...): skipped
let chosenByUser = false;
function loadVoices() {
  const all = synth ? synth.getVoices() : [];
  if (all.length) voicesLoaded = true;
  voices = all.filter((v) => isFrench(v.lang));
  // Chrome adds its own voices after the system ones: re-pick unless the visitor chose a voice.
  if (state.voiceURI === MUSEUM && manifest) return notify();
  if (!chosenByUser || !voices.some((v) => v.voiceURI === state.voiceURI))
    state.voiceURI = pickFrenchVoice(voices, failed)?.voiceURI ?? '';
  notify();
}

/**
 * An ONLINE voice failed or never started (no connection...): read the same sentence with the best
 * device voice. A device voice that fails means the engine itself is broken: say so at once.
 */
function fallBack(voice, message) {
  failed.add(voice.voiceURI);
  const next = voice.localService ? null : pickFrenchVoice(voices, failed);
  if (!next) return setStatus('error', message);
  if (state.voiceURI !== MUSEUM) {
    state.voiceURI = next.voiceURI;
    chosenByUser = false;
  }
  liveMessage(`Voix ${voice.name} indisponible : lecture avec ${next.name}`);
  speakCurrent();
}

/** Browsers fill the voice list asynchronously: wait for it (at most 2 s) before the first sentence. */
function voicesReady() {
  if (voicesLoaded || !synth) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      voicesLoaded = true; // waited once: from now on an empty list means "no voice on this device"
      clearInterval(poll);
      clearTimeout(limit);
      synth.removeEventListener?.('voiceschanged', check);
      resolve();
    };
    const check = () => {
      loadVoices();
      if (voicesLoaded) done();
    };
    synth.addEventListener?.('voiceschanged', check);
    const poll = setInterval(check, 100); // some engines never fire voiceschanged
    const limit = setTimeout(done, 2000);
  });
}
export const frenchVoices = () => voices;

// ---------- Engine ----------
function setStatus(s, error = '') {
  state.status = s;
  state.error = error;
  clearInterval(uiTimer);
  uiTimer = s === 'playing' ? setInterval(notify, 250) : 0;
  // Paused, ended or stopped on an error for a few seconds: free Chrome's decoder (~2 MB measured).
  // The position is kept in characters, so Play reloads the file (HTTP cache) at the same place.
  clearTimeout(idleRelease);
  idleRelease = fileTrack && s !== 'playing' && s !== 'loading' ? setTimeout(releaseFile, RELEASE_AFTER) : 0;
  notify();
}

function stopSpeech() {
  token += 1;
  clearTimeout(speakTimer);
  clearTimeout(watchdog);
  // Detach the cancelled utterance's handlers so nothing keeps a reference to old state.
  if (utterance) utterance.onstart = utterance.onend = utterance.onerror = utterance.onboundary = null;
  utterance = null;
  if (synth && (synth.speaking || synth.pending)) synth.cancel();
  if (audio && !audio.paused) audio.pause();
}

function speakCurrent() {
  const t = current();
  if (!t || !supported) return;
  stopSpeech();
  const my = token;
  if (useFile(t)) return playFile(t, my);
  mode = 'speech';
  if (fileTrack) releaseFile(); // a speech track: free the previous file's decoder
  if (!voicesLoaded) {
    setStatus('loading');
    voicesReady().then(() => {
      if (my === token) speakCurrent();
    });
    return;
  }
  const voice =
    voices.find((v) => v.voiceURI === state.voiceURI && !failed.has(v.voiceURI)) ?? pickFrenchVoice(voices, failed);
  if (!voice) {
    // Never read French with an English voice: say why instead.
    setStatus(
      'error',
      'Aucune voix française n’est installée sur cet appareil. Ajoutez-en une dans les réglages du système (langue ou synthèse vocale), puis réessayez.',
    );
    return;
  }
  const chunk = t.chunks[state.chunk] ?? '';
  const text = chunk.slice(state.offset);
  if (!text.trim()) return advanceChunk();

  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice; // always set: without it some browsers use the system default voice (often English)
  u.lang = voice.lang.replace('_', '-');
  u.rate = state.rate;
  u.volume = state.muted ? 0 : state.volume;
  u.onstart = () => {
    if (my !== token) return;
    clearTimeout(watchdog);
    startedAt = performance.now();
    boundary = -1;
    setStatus('playing');
  };
  u.onboundary = (e) => {
    if (my === token && e.name !== 'sentence') boundary = e.charIndex;
  };
  u.onend = () => {
    if (my !== token) return;
    const secs = (performance.now() - startedAt) / 1000;
    // Calibrate the speaking rate on complete sentences only (ignores partial, resumed ones).
    if (state.offset === 0 && secs > 0.6 && text.length > 20) {
      const measured = text.length / (secs * state.rate);
      if (measured > 4 && measured < 40) cps = cps * 0.6 + measured * 0.4;
    }
    state.offset = 0;
    boundary = -1;
    advanceChunk();
  };
  u.onerror = (e) => {
    if (my !== token || e.error === 'interrupted' || e.error === 'canceled') return;
    if (e.error === 'not-allowed')
      return setStatus('error', 'Le navigateur bloque la lecture : appuyez de nouveau sur Lecture.');
    stopSpeech();
    fallBack(voice, `La voix s’est arrêtée (${e.error}).`);
  };
  utterance = u;
  setStatus('loading');
  // A short delay after cancel(): some engines drop an utterance queued in the same tick.
  speakTimer = setTimeout(() => synth.speak(u), 30);
  // Online voices can take a moment; past 6 s without starting, try the next voice instead of waiting forever.
  watchdog = setTimeout(() => {
    if (my === token && state.status === 'loading') {
      stopSpeech();
      fallBack(voice, 'La voix ne répond pas. Vérifiez la connexion ou choisissez une autre voix.');
    }
  }, 6000);
}

function advanceChunk() {
  const t = current();
  if (!t) return;
  if (state.chunk < t.chunks.length - 1) {
    state.chunk += 1;
    state.offset = 0;
    speakCurrent();
  } else {
    trackEnded();
  }
}

function trackEnded() {
  if (state.repeat === 'one') return goTo(state.pos, true);
  if (state.pos < state.order.length - 1) return goTo(state.pos + 1, true);
  if (state.repeat === 'all' && state.order.length) return goTo(0, true);
  stopSpeech();
  const t = current();
  state.chunk = t ? t.chunks.length - 1 : 0;
  state.offset = t ? t.chunks[state.chunk].length : 0;
  setStatus('ended');
}

function goTo(pos, autoplay) {
  state.pos = pos;
  state.chunk = 0;
  state.offset = 0;
  boundary = -1;
  announce();
  if (autoplay) speakCurrent();
  else {
    stopSpeech();
    setStatus('paused');
  }
}

/** Freezes the current reading position (snapped back to the start of the current word). */
function freeze() {
  const t = current();
  if (!t) return;
  if (state.status === 'playing') {
    const chunk = t.chunks[state.chunk];
    const at = Math.round(charPosition() - t.starts[state.chunk]);
    const word = chunk.lastIndexOf(' ', Math.max(0, at - 1));
    state.offset = Math.max(0, word + 1);
    boundary = -1;
  }
}

// ---------- Public controls ----------
export function playNow(tracks, start = 0) {
  const list = tracks.slice(0, MAX_QUEUE).map(prepare);
  if (!list.length) return;
  state.queue = list;
  state.order = list.map((_, i) => i);
  if (state.shuffle) shuffleOrder(start);
  ensureUI();
  goTo(state.shuffle ? 0 : start, true);
}

export function enqueue(tracks) {
  ensureUI();
  const known = new Set(state.queue.map((t) => t.id));
  const add = tracks
    .filter((t) => !known.has(t.id))
    .slice(0, MAX_QUEUE - state.queue.length)
    .map(prepare);
  for (const t of add) {
    state.queue.push(t);
    state.order.push(state.queue.length - 1);
  }
  if (state.pos < 0 && state.queue.length) goTo(0, false);
  liveMessage(
    add.length
      ? `${add.length === 1 ? 'Ajouté' : `${add.length} œuvres ajoutées`} à la file d’écoute.`
      : 'Déjà dans la file d’écoute.',
  );
  notify();
  return add.length;
}

export function toggle() {
  if (!current()) return;
  if (state.status === 'playing' || state.status === 'loading') {
    freeze();
    stopSpeech();
    setStatus('paused');
  } else if (state.status === 'ended') {
    goTo(state.pos, true);
  } else {
    speakCurrent();
  }
}

export function next() {
  if (!state.order.length) return;
  if (state.pos < state.order.length - 1) goTo(state.pos + 1, true);
  else if (state.repeat === 'all') goTo(0, true);
}

export function previous() {
  if (!state.order.length) return;
  // Like a music player: past ~3 s into the track, "previous" restarts it.
  if (charPosition() > 3 * cps * state.rate || state.pos === 0) goTo(state.pos, state.status !== 'paused');
  else goTo(state.pos - 1, true);
}

export function skipSentence(dir) {
  const t = current();
  if (!t) return;
  const target = Math.min(Math.max(state.chunk + dir, 0), t.chunks.length - 1);
  const wasPlaying = state.status === 'playing' || state.status === 'loading';
  state.chunk = target;
  state.offset = 0;
  boundary = -1;
  if (wasPlaying) speakCurrent();
  else notify();
}

/** Seek to a fraction (0..1) of the current track's text, snapped to a word start. */
export function seek(fraction) {
  const t = current();
  if (!t) return;
  const target = Math.min(Math.max(fraction, 0), 0.999) * t.total;
  let c = t.starts.findLastIndex((s) => s <= target);
  if (c < 0) c = 0;
  const inChunk = Math.round(target - t.starts[c]);
  const chunk = t.chunks[c];
  const word = chunk.lastIndexOf(' ', inChunk);
  const wasPlaying = state.status === 'playing' || state.status === 'loading';
  state.chunk = c;
  state.offset = Math.max(0, word + 1);
  boundary = -1;
  if (wasPlaying) speakCurrent();
  else {
    if (state.status === 'ended') state.status = 'paused';
    notify();
  }
}

function restartIfPlaying() {
  if (state.status === 'playing' || state.status === 'loading') {
    freeze();
    speakCurrent();
  } else notify();
}

export function setRate(r) {
  if (!RATES.includes(r)) return;
  if (filePlaying()) {
    state.rate = r; // applied live, no restart
    audio.playbackRate = r;
    return notify();
  }
  freeze();
  state.rate = r;
  restartIfPlaying();
}
export function stepRate(dir) {
  const i = RATES.indexOf(state.rate);
  setRate(RATES[Math.min(Math.max(i + dir, 0), RATES.length - 1)]);
  liveMessage(`Vitesse ${String(state.rate).replace('.', ',')} ×`);
}

let volumeTimer = 0;
export function setVolume(v) {
  state.volume = Math.min(Math.max(v, 0), 1);
  state.muted = state.volume === 0;
  notify();
  if (filePlaying()) {
    audio.volume = state.volume;
    audio.muted = state.muted;
    return;
  }
  // Speech volume applies per utterance: restart from the current word, debounced while dragging.
  clearTimeout(volumeTimer);
  volumeTimer = setTimeout(restartIfPlaying, 250);
}
export function toggleMute() {
  state.muted = !state.muted;
  if (!state.muted && state.volume === 0) state.volume = 0.8;
  liveMessage(state.muted ? 'Son coupé' : 'Son rétabli');
  if (filePlaying()) {
    audio.muted = state.muted;
    audio.volume = state.volume;
    return notify();
  }
  restartIfPlaying();
}

export function setVoice(uri) {
  if (!(uri === MUSEUM && manifest) && !voices.some((v) => v.voiceURI === uri)) return;
  freeze();
  failed.delete(uri); // the visitor may retry a voice that failed (connection back...)
  chosenByUser = true;
  state.voiceURI = uri;
  restartIfPlaying();
}

function shuffleOrder(firstIndex) {
  const rest = state.queue.map((_, i) => i).filter((i) => i !== firstIndex);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  state.order = [firstIndex, ...rest];
}
export function toggleShuffle() {
  const idx = state.order[state.pos] ?? 0;
  state.shuffle = !state.shuffle;
  if (state.shuffle) shuffleOrder(idx);
  else state.order = state.queue.map((_, i) => i);
  state.pos = state.order.indexOf(idx);
  liveMessage(state.shuffle ? 'Lecture aléatoire activée' : 'Lecture dans l’ordre');
  notify();
}
export function cycleRepeat() {
  state.repeat = { off: 'all', all: 'one', one: 'off' }[state.repeat];
  liveMessage({ off: 'Pas de répétition', all: 'Répéter la file', one: 'Répéter cette œuvre' }[state.repeat]);
  notify();
}

export function playIndex(i) {
  const p = state.order.indexOf(i);
  if (p >= 0) goTo(p, true);
}
export function removeIndex(i) {
  if (i < 0 || i >= state.queue.length) return;
  const playingIdx = state.order[state.pos];
  if (i === playingIdx) stopSpeech();
  state.queue.splice(i, 1);
  state.order = state.order.filter((o) => o !== i).map((o) => (o > i ? o - 1 : o));
  if (!state.queue.length) return clear();
  if (i === playingIdx)
    goTo(Math.min(state.pos, state.order.length - 1), state.status === 'playing' || state.status === 'loading');
  else {
    state.pos = state.order.indexOf(playingIdx > i ? playingIdx - 1 : playingIdx);
    notify();
  }
}
export function moveIndex(i, dir) {
  const j = i + dir;
  if (j < 0 || j >= state.queue.length) return;
  const playingIdx = state.order[state.pos];
  [state.queue[i], state.queue[j]] = [state.queue[j], state.queue[i]];
  if (!state.shuffle) {
    state.order = state.queue.map((_, k) => k);
    state.pos = playingIdx === i ? j : playingIdx === j ? i : playingIdx;
  } else {
    state.order = state.order.map((o) => (o === i ? j : o === j ? i : o));
  }
  notify();
}
export function clear() {
  stopSpeech();
  releaseFile();
  state.queue = [];
  state.order = [];
  state.pos = -1;
  state.chunk = 0;
  state.offset = 0;
  setStatus('idle');
  hideUI();
}

// ---------- Interface ----------
let ui = null;
let announcer = null;
const fmt = (s) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const fmtLong = (s) => {
  const t = Math.max(0, Math.round(s));
  const m = Math.floor(t / 60);
  return m ? `${m} min ${t % 60} s` : `${t} s`;
};
function liveMessage(text) {
  if (announcer) announcer.textContent = text;
}
function announce() {
  const t = current();
  if (t) liveMessage(`Lecture : ${t.titre}, ${state.pos + 1} sur ${state.order.length}`);
}

function ensureUI() {
  if (ui) {
    ui.root.hidden = false;
    document.body.classList.add('has-player');
    return;
  }
  const root = document.createElement('section');
  root.className = 'player';
  root.setAttribute('aria-label', 'Lecteur de l’audioguide');
  root.innerHTML = `
    <div class="player-progress-wrap">
      <span class="player-time" data-p="elapsed">0:00</span>
      <div class="player-progress" role="slider" tabindex="0" aria-label="Position dans le texte" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-p="slider">
        <span class="player-progress-fill" data-p="fill"></span><span class="player-progress-pos" data-p="thumb"><span class="player-progress-thumb"></span></span>
      </div>
      <span class="player-time" data-p="remaining">−0:00</span>
    </div>
    <div class="player-bar">
      <div class="player-info">
        <p class="player-kicker" data-p="kicker">Audioguide</p>
        <a class="player-title" data-p="title" href="/"></a>
        <p class="player-sub" data-p="sub"></p>
      </div>
      <div class="player-buttons">
        <button type="button" class="player-btn" data-a="previous" aria-label="Œuvre précédente (Maj+P)">${svg(skipBack)}</button>
        <button type="button" class="player-btn player-sentence" data-a="back" aria-label="Phrase précédente (J)"><span aria-hidden="true">−1</span></button>
        <button type="button" class="player-btn player-play" data-a="toggle" data-p="play" aria-label="Lecture (K)">${svg(play)}</button>
        <button type="button" class="player-btn player-sentence" data-a="forward" aria-label="Phrase suivante (L)"><span aria-hidden="true">+1</span></button>
        <button type="button" class="player-btn" data-a="next" aria-label="Œuvre suivante (Maj+N)">${svg(skipForward)}</button>
      </div>
      <div class="player-extra">
        <label class="player-rate"><span class="visually-hidden">Vitesse de lecture</span>
          <select data-p="rate">${RATES.map((r) => `<option value="${r}">${String(r).replace('.', ',')} ×</option>`).join('')}</select>
        </label>
        <button type="button" class="player-btn" data-a="mute" data-p="mute" aria-label="Couper le son (M)" aria-pressed="false">${svg(volumeIcon)}</button>
        <label class="player-volume"><span class="visually-hidden">Volume</span><input type="range" min="0" max="100" step="5" value="100" data-p="volume"></label>
        <button type="button" class="player-btn" data-a="shuffle" data-p="shuffle" aria-label="Lecture aléatoire" aria-pressed="false">${svg(shuffleIcon)}</button>
        <button type="button" class="player-btn" data-a="repeat" data-p="repeat" aria-label="Répétition : désactivée">${svg(repeatIcon)}</button>
        <button type="button" class="player-btn" data-a="panel" data-p="panelBtn" aria-label="File d’écoute et réglages" aria-expanded="false" aria-controls="player-panel">${svg(listIcon)}<span class="player-count" data-p="count"></span></button>
        <button type="button" class="player-btn" data-a="close" aria-label="Fermer le lecteur et vider la file">${svg(close)}</button>
      </div>
      <button type="button" class="player-btn player-expand" data-a="expand" data-p="expand" aria-label="Afficher toutes les commandes" aria-expanded="false">${svg(chevronDown)}</button>
    </div>
    <p class="player-caption" data-p="caption"></p>
    <p class="player-error" data-p="error" hidden></p>
    <div class="player-panel" id="player-panel" data-p="panel" hidden></div>
    <p class="visually-hidden" aria-live="polite" data-p="live"></p>`;
  const p = {};
  for (const n of root.querySelectorAll('[data-p]')) p[n.dataset.p] = n;
  announcer = p.live;
  document.body.append(root);
  document.body.classList.add('has-player');
  // Reserve exactly the player's height under the page (it changes with the screen, the expanded
  // sheet, the queue panel or an error line), so the end of the page is never hidden behind it.
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(([e]) =>
      document.documentElement.style.setProperty(
        '--player-h',
        `${Math.ceil(e.borderBoxSize?.[0]?.blockSize ?? root.offsetHeight)}px`,
      ),
    ).observe(root);
  }
  ui = { root, p, renderedQueue: '', last: {} };

  const actions = {
    previous,
    next,
    toggle,
    back: () => skipSentence(-1),
    forward: () => skipSentence(1),
    mute: toggleMute,
    shuffle: toggleShuffle,
    repeat: cycleRepeat,
    close: clear,
    panel: () => setPanel(p.panel.hidden),
    expand: () => {
      const open = !root.classList.contains('is-expanded');
      root.classList.toggle('is-expanded', open);
      p.expand.setAttribute('aria-expanded', String(open));
      p.expand.setAttribute('aria-label', open ? 'Réduire le lecteur' : 'Afficher toutes les commandes');
    },
  };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (b && actions[b.dataset.a]) actions[b.dataset.a]();
    const q = e.target.closest('[data-q]');
    if (q) {
      const i = Number(q.closest('li').dataset.i);
      ({
        play: () => playIndex(i),
        up: () => moveIndex(i, -1),
        down: () => moveIndex(i, 1),
        remove: () => removeIndex(i),
      })[q.dataset.q]?.();
    }
  });
  // One delegated listener per event type for every form control of the player.
  root.addEventListener('change', (e) => {
    if (e.target === p.rate) setRate(Number(p.rate.value));
    else if (e.target.dataset.p === 'voice') setVoice(e.target.value);
  });
  root.addEventListener('input', (e) => {
    if (e.target === p.volume) setVolume(Number(p.volume.value) / 100);
  });

  // Seek with pointer (click or drag) and keyboard on the progress slider.
  const fromPointer = (e) => {
    const r = p.slider.getBoundingClientRect();
    return (e.clientX - r.left) / r.width;
  };
  p.slider.addEventListener('pointerdown', (e) => {
    p.slider.setPointerCapture(e.pointerId);
    seek(fromPointer(e));
  });
  p.slider.addEventListener('keydown', (e) => {
    const s = snapshot();
    const step = { ArrowRight: 0.05, ArrowUp: 0.05, ArrowLeft: -0.05, ArrowDown: -0.05, PageUp: 0.2, PageDown: -0.2 }[
      e.key
    ];
    if (step !== undefined) seek(s.progress + step);
    else if (e.key === 'Home') seek(0);
    else if (e.key === 'End') seek(0.999);
    else return;
    e.preventDefault();
  });
  render(snapshot());
}

function hideUI() {
  if (!ui) return;
  ui.root.hidden = true;
  ui.root.classList.remove('is-expanded');
  setPanel(false);
  document.body.classList.remove('has-player');
}

// The queue / voices / shortcuts panel is built when opened and emptied when closed:
// a closed panel costs no DOM node (measured: ~480 nodes for a 7-item queue with its controls).
function setPanel(open) {
  const { p } = ui;
  p.panel.hidden = !open;
  p.panelBtn.setAttribute('aria-expanded', String(open));
  ui.renderedQueue = '';
  ui.last.voices = -1;
  if (!open) {
    p.panel.replaceChildren();
    p.queue = p.voice = null;
    return;
  }
  p.panel.innerHTML = `
    <div class="player-panel-col">
      <h2 class="player-panel-title">File d’écoute</h2>
      <ol class="player-queue"></ol>
    </div>
    <div class="player-panel-col">
      <h2 class="player-panel-title">Voix</h2>
      <label class="field"><span class="field-label">Voix française</span><select data-p="voice"></select></label>
      <h2 class="player-panel-title">${svg(keyboard)} Raccourcis clavier</h2>
      <dl class="player-keys">
        <div><dt>K</dt><dd>Lecture / pause</dd></div>
        <div><dt>J / L</dt><dd>Phrase précédente / suivante</dd></div>
        <div><dt>Maj + P / N</dt><dd>Œuvre précédente / suivante</dd></div>
        <div><dt>M</dt><dd>Couper / rétablir le son</dd></div>
        <div><dt>&lt; / &gt;</dt><dd>Ralentir / accélérer</dd></div>
        <div><dt>← → sur la barre</dt><dd>Reculer / avancer</dd></div>
      </dl>
      <p class="field-hint">Les réglages sont gardés pendant toute la visite, sans rien enregistrer sur votre appareil.</p>
    </div>`;
  p.queue = p.panel.querySelector('.player-queue');
  p.voice = p.panel.querySelector('[data-p=voice]');
  render(snapshot());
}

function renderQueue(s) {
  const key = `${s.queue.map((t) => t.id).join('|')}#${s.index}#${s.shuffle}`;
  if (key === ui.renderedQueue) return;
  ui.renderedQueue = key;
  const items = s.queue.map((t, i) => {
    const li = document.createElement('li');
    li.dataset.i = String(i);
    if (i === s.index) li.setAttribute('aria-current', 'true');
    li.innerHTML = `<button type="button" class="player-queue-play" data-q="play"></button>
      <span class="player-queue-actions">
        <button type="button" class="player-btn player-btn-sm" data-q="up" aria-label="Monter">↑</button>
        <button type="button" class="player-btn player-btn-sm" data-q="down" aria-label="Descendre">↓</button>
        <button type="button" class="player-btn player-btn-sm" data-q="remove" aria-label="Retirer de la file">${svg(close)}</button>
      </span>`;
    const b = li.firstElementChild;
    b.textContent = t.titre;
    b.setAttribute('aria-label', `Écouter ${t.titre}`);
    li.querySelector('[data-q=up]').disabled = i === 0;
    li.querySelector('[data-q=down]').disabled = i === s.queue.length - 1;
    return li;
  });
  ui.p.queue.replaceChildren(...items);
}

function render(s) {
  if (!ui || !s.track) return;
  const { p, last } = ui;
  // Only write what changed: this runs 4 times a second while speaking.
  const set = (key, value, apply) => {
    if (last[key] === value) return;
    last[key] = value;
    apply(value);
  };
  const t = s.track;
  set(
    'kicker',
    `Audioguide · ${s.pos + 1} / ${s.order.length}${s.shuffle ? ' · aléatoire' : ''}`,
    (v) => (p.kicker.textContent = v),
  );
  set('title', t.titre, (v) => (p.title.textContent = v));
  set('href', t.href ?? '', (v) => (v ? p.title.setAttribute('href', v) : p.title.removeAttribute('href')));
  set('sub', t.sub ?? '', (v) => (p.sub.textContent = v));
  const pct = Math.round(s.progress * 1000) / 10;
  set('pct', pct, (v) => {
    p.fill.style.transform = `scaleX(${v / 100})`;
    p.thumb.style.transform = `translateX(${v}%)`;
    p.slider.setAttribute('aria-valuenow', String(Math.round(v)));
  });
  set('valuetext', `${fmtLong(s.elapsed)} écoutées sur ${s.timed ? '' : 'environ '}${fmtLong(s.duration)}`, (v) =>
    p.slider.setAttribute('aria-valuetext', v),
  );
  set('elapsed', fmt(s.elapsed), (v) => (p.elapsed.textContent = v));
  // Synthetic speech has no known duration: its remaining time is an estimate (≈). Files are exact.
  set('remaining', `−${s.timed ? '' : '≈'}${fmt(s.duration - s.elapsed)}`, (v) => (p.remaining.textContent = v));
  const playing = s.status === 'playing' || s.status === 'loading';
  set('playIcon', s.status === 'loading' ? 'loading' : playing ? 'pause' : 'play', (v) => {
    p.play.innerHTML =
      v === 'loading' ? '<span class="spinner" aria-hidden="true"></span>' : svg(v === 'pause' ? pause : play);
    p.play.setAttribute('aria-label', `${v === 'play' ? 'Lecture' : 'Pause'} (K)`);
  });
  set('status', s.status, (v) => (ui.root.dataset.status = v));
  set('caption', s.status === 'idle' ? '' : s.sentence, (v) => (p.caption.textContent = v));
  set('error', s.status === 'error' ? s.error : '', (v) => {
    p.error.hidden = !v;
    p.error.innerHTML = v ? svg(alert) : '';
    if (v) p.error.append(` ${v}`);
  });
  set('rate', String(s.rate), (v) => (p.rate.value = v));
  set('volume', String(Math.round((s.muted ? 0 : s.volume) * 100)), (v) => (p.volume.value = v));
  set('muted', s.muted, (v) => {
    p.mute.innerHTML = svg(v ? volumeOff : volumeIcon);
    p.mute.setAttribute('aria-pressed', String(v));
    p.mute.setAttribute('aria-label', `${v ? 'Rétablir le son' : 'Couper le son'} (M)`);
  });
  set('shuffle', s.shuffle, (v) => p.shuffle.setAttribute('aria-pressed', String(v)));
  set('repeat', s.repeat, (v) => {
    p.repeat.innerHTML = svg(v === 'one' ? repeatOne : repeatIcon);
    p.repeat.setAttribute('aria-pressed', String(v !== 'off'));
    p.repeat.setAttribute(
      'aria-label',
      `Répétition : ${{ off: 'désactivée', all: 'toute la file', one: 'cette œuvre' }[v]}`,
    );
  });
  set('count', String(s.length), (v) => (p.count.textContent = v));
  if (p.voice) {
    set('voices', `${manifest ? 1 : 0}|${voices.length}`, () => {
      const options = voices.map((v) => {
        const o = document.createElement('option');
        o.value = v.voiceURI;
        o.textContent = `${v.name}${v.localService ? '' : ' (en ligne)'}`;
        return o;
      });
      if (manifest) {
        const o = document.createElement('option');
        o.value = MUSEUM;
        o.textContent = 'Voix du musée (ElevenLabs)';
        options.unshift(o);
      }
      p.voice.replaceChildren(...options);
      p.voice.disabled = options.length < 2;
    });
    if (p.voice.options.length && p.voice.value !== s.voiceURI) p.voice.value = s.voiceURI;
  }
  if (p.queue) renderQueue(s);
}
listeners.add(render);

// ---------- Global shortcuts (only while the player has a queue, never while typing) ----------
document.addEventListener('keydown', (e) => {
  if (!state.queue.length || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = e.target.tagName;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || e.target.isContentEditable) return;
  // e.key works on AZERTY and QWERTY alike ("<" and ">" are produced by different keys).
  const plain = {
    k: toggle,
    j: () => skipSentence(-1),
    l: () => skipSentence(1),
    m: toggleMute,
    '<': () => stepRate(-1),
    '>': () => stepRate(1),
  };
  const shifted = { N: next, P: previous };
  const fn = (e.shiftKey && shifted[e.key]) || plain[e.key];
  if (fn) {
    e.preventDefault();
    fn();
  }
});

if (synth) {
  loadVoices();
  synth.addEventListener?.('voiceschanged', loadVoices);
  // Leaving or reloading the site stops the voice (it would otherwise keep talking on some systems).
  addEventListener('pagehide', () => synth.cancel());
}
