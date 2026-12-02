// Builds a responsive <picture> from an entry of src/img/images.js:
//   import { hero } from '../../img/images.js';
//   root.append(picture(hero, { alt: 'Description utile', eager: true }));
// AVIF first, WebP fallback; explicit width/height reserve the space before decoding;
// lazy loading and async decoding unless the image is in the first viewport (eager).
export function picture(img, { alt, sizes = img.sizes, eager = false, className } = {}) {
  if (typeof alt !== 'string') throw new TypeError('picture(): alt is required ("" for decorative images)');
  const srcset = (list) => list.map(([url, w]) => `${url} ${w}w`).join(', ');
  const el = document.createElement('picture');
  const source = document.createElement('source');
  source.type = 'image/avif';
  source.srcset = srcset(img.avif);
  source.sizes = sizes;
  const i = document.createElement('img');
  // loading/decoding/sizes MUST be set before src/srcset: Chrome starts fetching a detached
  // <img> as soon as src is assigned, which would defeat lazy loading.
  i.loading = eager ? 'eager' : 'lazy';
  i.decoding = 'async';
  if (eager) i.fetchPriority = 'high';
  i.width = img.width;
  i.height = img.height;
  i.alt = alt;
  if (className) i.className = className;
  i.sizes = sizes;
  i.srcset = srcset(img.webp);
  i.src = img.webp.at(-1)[0];
  el.append(source, i);
  return el;
}
