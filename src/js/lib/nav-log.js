// Ring buffer of the last navigations made by the router, read by the /memoire page.
// Hard limit of 10 entries: it cannot grow over a long session.
const MAX = 10;
const entries = [];
let total = 0;

export function logNavigation(entry) {
  total += 1;
  entries.unshift({ n: total, ...entry });
  if (entries.length > MAX) entries.length = MAX;
}

export function getNavigations() {
  return entries.slice();
}
export function navigationCount() {
  return total;
}
