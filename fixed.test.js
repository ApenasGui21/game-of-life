import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixedMissions, fresh, parseBackup, recordFixed, reopen, summarize } from '../src/model.js';
import { fixedList } from '../src/view.js';

const timestamp = '2026-12-09T10:00:00.000Z';

test('older backups expose fixed examples by category without granting XP', () => {
  const old = parseBackup(JSON.stringify(fresh()));
  assert.equal(old.missions.length, 0);
  assert.equal(fixedMissions(old).length, 6);
  assert.match(fixedList(fixedMissions(old), 'strength'), /Treinar na academia/);
  assert.doesNotMatch(fixedList(fixedMissions(old), 'strength'), /Praticar oratória/);
});

test('creating a fixed mission registers it immediately and allows later independent completions', () => {
  const once = recordFixed(fresh(), 'custom', 'first', timestamp, {
    name: 'Treinar perna', description: '', difficulty: 'medium', xp: 50, attrs: ['strength'],
  });
  assert.equal(once.missions[0].completedAt, timestamp);
  assert.equal(once.missions[0].due, '');
  assert.equal(fixedMissions(once).at(-1).name, 'Treinar perna');
  assert.strictEqual(recordFixed(once, 'custom', 'first', timestamp), once);
  const twice = recordFixed(once, 'custom', 'second', timestamp);
  assert.equal(summarize(twice.missions).totals.general, 100);
  const restored = parseBackup(JSON.stringify(twice));
  assert.deepEqual(restored, twice);
  const undone = reopen(restored, 'second');
  assert.equal(undone.missions.length, 1);
  assert.equal(summarize(undone.missions).totals.general, 50);
  assert.equal(fixedMissions(undone).at(-1).id, 'custom');
});
