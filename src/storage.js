import { fresh, parseBackup } from './model.js';

const key = 'game-of-life:v1:' + new URL('../', import.meta.url).pathname;
export function load() {
  const raw = localStorage.getItem(key);
  return raw === null ? fresh() : parseBackup(raw);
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
