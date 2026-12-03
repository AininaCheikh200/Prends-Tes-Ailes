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
