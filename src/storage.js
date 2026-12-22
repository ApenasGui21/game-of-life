import { fresh, parseBackup, unifyRecurring } from './model.js';

const key = 'game-of-life:v1:' + new URL('../', import.meta.url).pathname;
export function load() {
  const raw = localStorage.getItem(key);
  return raw === null ? fresh() : unifyRecurring(parseBackup(raw));
}
export async function update(transform, { replace = false } = {}) {
  const commit = () => {
    const previous = replace ? undefined : load();
    const next = transform(previous);
    localStorage.setItem(key, JSON.stringify(next));
    return { previous, next };
  };
  return globalThis.navigator?.locks ? navigator.locks.request(key, commit) : commit();
}
export function watch(onChange) {
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) onChange();
  });
}

const statusKey = key + ':seen-status-v7';
export function loadStatusXp() {
  try { return JSON.parse(localStorage.getItem(statusKey)) || {}; }
  catch { return {}; }
}

export function saveStatusXp(totals) {
  try { localStorage.setItem(statusKey, JSON.stringify(totals)); }
  catch { /* A blocked cache does not affect saved missions. */ }
}
