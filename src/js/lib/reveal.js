// One-shot reveal: adds .is-visible to each element the first time it enters the viewport,
// then stops watching it. A single IntersectionObserver per page; it is disconnected when
// every element has been revealed or when the page is left (signal aborted).
// With reduced motion (or no IntersectionObserver) everything is revealed at once.
// One MediaQueryList per document, created once: Chrome keeps every matchMedia() result
// alive for the document's lifetime, so calling it on each mount was a measured leak.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => reduce.matches;

export function revealOnce(elements, signal, onReveal) {
  const pending = new Set(elements);
  const show = (el) => {
    el.classList.add('is-visible');
    onReveal?.(el);
  };
  if (!pending.size) return;
  if (reducedMotion() || typeof IntersectionObserver === 'undefined') {
    pending.forEach(show);
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        pending.delete(e.target);
        show(e.target);
      }
      if (!pending.size) io.disconnect();
    },
    { threshold: 0.35 },
  );
  pending.forEach((el) => io.observe(el));
  signal.addEventListener(
    'abort',
    () => {
      io.disconnect();
      pending.clear();
    },
    { once: true },
  );
}

// Counts a number up to its final value once (real data only). Stops on abort.
export function countUp(el, to, { signal, duration = 900, format }) {
  if (reducedMotion()) {
    el.textContent = format(to);
    return;
  }
  const start = performance.now();
  let raf = requestAnimationFrame(function step(now) {
    const t = Math.min(1, (now - start) / duration);
    el.textContent = format(to * (1 - (1 - t) ** 3));
    raf = t < 1 ? requestAnimationFrame(step) : 0;
  });
  signal.addEventListener('abort', () => cancelAnimationFrame(raf), { once: true });
}
