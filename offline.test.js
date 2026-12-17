import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('service worker precaches the installable app and responds with the shell and modules offline', async () => {
  const scope = 'https://example.test/game-of-life/';
  const stored = new Map();
  const listeners = new Map();
  const cache = {
    async addAll(requests) {
      for (const request of requests) {
        const path = request.url.slice(scope.length) || 'index.html';
        stored.set(request.url, await readFile(new URL('../' + path, import.meta.url)));
      }
    },
    async match(request) { return stored.get(request.url || request.href); },
  };
  const deleted = [];
  let claimed = false;
  runInNewContext(await readFile(new URL('../sw.js', import.meta.url), 'utf8'), {
    URL, Request,
    fetch() { throw new Error('offline'); },
    caches: {
      open: async () => cache,
      keys: async () => ['unrelated', 'gol:' + scope + ':old'],
      delete: async key => deleted.push(key),
    },
    self: {
      registration: { scope },
      clients: { claim: async () => { claimed = true; } },
      addEventListener: (name, listener) => listeners.set(name, listener),
    },
  });
  let pending;
  const waitUntil = promise => { pending = promise; };
  listeners.get('install')({ waitUntil });
  await pending;
  listeners.get('activate')({ waitUntil });
  await pending;
  assert.equal(claimed, true);
  assert.deepEqual(deleted, ['gol:' + scope + ':old']);
  function request(path, mode) {
    listeners.get('fetch')({
      request: { url: scope + path, method: 'GET', mode },
      respondWith: waitUntil,
    });
    return pending;
  }
  assert.match(String(await request('?from=home', 'navigate')), /Game of Life/);
  assert.match(String(await request('src/app.js', 'cors')), /function render/);
  assert.match(String(await request('style.css', 'cors')), /\.nav-inner/);
  const manifest = JSON.parse(String(await request('manifest.webmanifest', 'cors')));
  assert.equal(manifest.display, 'standalone');
  for (const icon of manifest.icons) {
    const bytes = await request(icon.src.slice(2), 'cors');
    const size = bytes.readUInt32BE(16);
    assert.equal(icon.sizes, size + 'x' + size);
  }
});
