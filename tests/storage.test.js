import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, update } from '../src/storage.js';
import { complete, fresh, summarize } from '../src/model.js';

test('saved missions and XP survive reads, interrupted writes, and backup restores', async () => {
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {} });
  const data = new Map();
  let failWrite = false;
  globalThis.localStorage = {
    getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      if (failWrite) throw new Error('storage full');
      data.set(key, value);
    },
  };
  const backup = {
    ...fresh(), player: 'Gui', missions: [{
      id: 'mission', name: 'Correr', description: '', due: '', difficulty: 'easy', xp: 25,
      attrs: ['strength'], completedAt: null, createdAt: '2026-12-01T10:00:00.000Z',
    }],
  };
  try {
    assert.deepEqual(load(), fresh());
    await update(() => backup);
    await update(state => complete(state, 'mission', '2026-12-02T10:00:00.000Z'));
    assert.equal(load().player, 'Gui');
    assert.equal(summarize(load().missions).totals.general, 25);
    failWrite = true;
    await assert.rejects(update(() => fresh()), /storage full/);
    assert.equal(summarize(load().missions).totals.general, 25);
    failWrite = false;
    data.set(data.keys().next().value, '{');
    assert.throws(load);
    await update(() => backup, { replace: true });
    assert.deepEqual(load(), backup);
  } finally {
    delete globalThis.localStorage;
  }
});
