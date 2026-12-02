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
  i.srcset = srcset(img.webp);
  i.sizes = sizes;
  i.src = img.webp.at(-1)[0];
  i.width = img.width;
  i.height = img.height;
  i.alt = alt;
  i.decoding = 'async';
  i.loading = eager ? 'eager' : 'lazy';
  if (eager) i.fetchPriority = 'high';
  if (className) i.className = className;
  el.append(source, i);
  return el;
}
