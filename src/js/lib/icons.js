// Inline SVG icons drawn for this site (24x24, stroke = currentColor, styled by .icon).
// Named exports: each page chunk only contains the icons it imports (tree-shaking).
export const svg = (paths, cls = '') =>
  `<svg class="icon${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths}</svg>`;

export const arrowRight = '<path d="M5 12h14m-5-5 5 5-5 5"/>';
export const chevronDown = '<path d="m6 9 6 6 6-6"/>';
export const check = '<path d="m5 12.5 4.5 4.5L19 7.5"/>';
export const alert = '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5m0 3.5h.01"/>';
export const clock = '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>';
export const layers =
  '<path d="M12 3.5 3.5 8 12 12.5 20.5 8z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/>';
export const download = '<path d="M12 4v11m0 0-4-4m4 4 4-4"/><path d="M5 19.5h14"/>';
export const power = '<path d="M12 3.5v8"/><path d="M6.6 6.6a7.6 7.6 0 1 0 10.8 0"/>';
export const server =
  '<rect x="4" y="4" width="16" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="16" height="6.5" rx="1.5"/><path d="M8 7.25h.01M8 16.75h.01M12 7.25h4M12 16.75h4"/>';
export const chip =
  '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M10 10h4v4h-4zM9.5 2.5V6M14.5 2.5V6M9.5 18v3.5M14.5 18v3.5M2.5 9.5H6M2.5 14.5H6M18 9.5h3.5M18 14.5h3.5"/>';
export const nodes =
  '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4m-6 4v-2.5h12V16"/>';
export const transfer = '<path d="M7 4v14m0 0-3.5-3.5M7 18l3.5-3.5M17 20V6m0 0-3.5 3.5M17 6l3.5 3.5"/>';
export const gauge =
  '<path d="M4.2 17a8.5 8.5 0 1 1 15.6 0"/><path d="m12 13.5 3.8-4.8"/><circle cx="12" cy="14" r="1.2"/>';
export const cookieOff =
  '<path d="M19.9 13A8 8 0 1 1 11 4.1a3 3 0 0 0 3.9 3.4 3 3 0 0 0 4.4 4.3"/><path d="M9 10.5h.01M10.5 15h.01M15 14.5h.01"/><path d="m3.5 3.5 17 17"/>';
export const eyeOff =
  '<path d="m3.5 3.5 17 17"/><path d="M10.4 6.1Q11.2 6 12 6c5 0 8.4 4.3 9.3 6a14 14 0 0 1-2.7 3.4M6.6 7.7A13.5 13.5 0 0 0 2.7 12c.9 1.7 4.3 6 9.3 6a9 9 0 0 0 3.9-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>';
export const timer = '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5M9.5 2.5h5"/>';
export const shield =
  '<path d="M12 3 4.5 6v5.5c0 4.4 3.1 7.9 7.5 9.5 4.4-1.6 7.5-5.1 7.5-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>';
export const refresh = '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>';

// Museum: room pictograms (keys used by content/musee.mjs `picto`) and museum UI.
export const helix =
  '<path d="M7 3c0 5 10 5 10 9s-10 4-10 9"/><path d="M17 3c0 5-10 5-10 9s10 4 10 9"/><path d="M8.5 6.5h7M8.5 17.5h7"/>';
export const sun =
  '<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>';
export const orbit =
  '<circle cx="12" cy="12" r="3.5"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-25 12 12)"/>';
export const people =
  '<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2A4.5 4.5 0 0 1 21 18.5"/>';
export const star = '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"/>';
export const headphones =
  '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14" width="4" height="6.5" rx="1.5"/><rect x="16.5" y="14" width="4" height="6.5" rx="1.5"/>';
export const stop = '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>';
export const search = '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/>';
export const arrowLeft = '<path d="M19 12H5m5-5-5 5 5 5"/>';
export const map = '<path d="M9 4.5 3.5 6.5v13L9 17.5l6 2 5.5-2v-13L15 6.5z"/><path d="M9 4.5v13M15 6.5v13"/>';
export const hourglass =
  '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 5 8 5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5-8 8.5s8 3.5 8 8.5"/>';
export const keyboard =
  '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.5 10h.01M10.5 10h.01M14.5 10h.01M18 10h.01M7.5 14h9"/>';
export const contrast =
  '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/>';

/** Room pictogram by its content key. */
export const pictos = { helix, sun, orbit, chip, people, star };

// Audioguide player.
export const play = '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>';
export const pause =
  '<rect x="6.5" y="4.5" width="3.5" height="15" rx="1" fill="currentColor"/><rect x="14" y="4.5" width="3.5" height="15" rx="1" fill="currentColor"/>';
export const skipBack = '<path d="M18.5 5v14L8 12z" fill="currentColor"/><path d="M5.5 5v14"/>';
export const skipForward = '<path d="M5.5 5v14L16 12z" fill="currentColor"/><path d="M18.5 5v14"/>';
export const shuffle =
  '<path d="M3.5 7h3.6c2 0 3.3 1 4.4 2.7l1 1.6c1.1 1.7 2.4 2.7 4.4 2.7h3.6"/><path d="M3.5 17h3.6c1.4 0 2.4-.5 3.3-1.4M14 8.4c.9-.9 1.9-1.4 3.4-1.4h3.1"/><path d="m18 4.5 2.5 2.5L18 9.5M18 14.5l2.5 2.5-2.5 2.5"/>';
export const repeat =
  '<path d="M4.5 11V9.5a3 3 0 0 1 3-3h12"/><path d="m16.5 3.5 3 3-3 3"/><path d="M19.5 13v1.5a3 3 0 0 1-3 3h-12"/><path d="m7.5 20.5-3-3 3-3"/>';
export const repeatOne =
  '<path d="M4.5 11V9.5a3 3 0 0 1 3-3h12"/><path d="m16.5 3.5 3 3-3 3"/><path d="M19.5 13v1.5a3 3 0 0 1-3 3h-12"/><path d="m7.5 20.5-3-3 3-3"/><path d="M11.5 10.5 13 9.5v5"/>';
export const volume =
  '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>';
export const volumeOff = '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>';
export const listIcon =
  '<path d="M4 6.5h11M4 12h11M4 17.5h7"/><path d="M17.5 14.5v5.5l3.5-2.75z" fill="currentColor"/>';
export const close = '<path d="m6 6 12 12M18 6 6 18"/>';
export const share =
  '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>';
