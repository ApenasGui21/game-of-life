import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh, complete, reopen, summarize, progress, progressPath, parseBackup, bucket, periodStart } from '../src/model.js';
import { titles } from '../src/titles.js';

const initial = {
  ...fresh(), missions: [{
    id: 'test-mission', name: 'Trilha', description: '', xp: 250, difficulty: 'epic',
    due: '', attrs: ['strength', 'exploration', 'charisma'],
    createdAt: '2026-12-01T12:00:00.000Z', completedAt: null,
  }],
};
const when = '2026-12-02T12:00:00.000Z';

test('seven tracks have 100 globally unique titles and start at level one', () => {
  assert.equal(Object.keys(titles).length, 7);
  assert.equal(new Set(Object.values(titles).flat()).size, 700);
  for (const key of Object.keys(titles)) {
    assert.equal(titles[key].length, 100);
    assert.equal(progress(0, key).level, 1);
    const thresholds = key === 'general'
      ? [[0, 1, 188], [188, 2, 200], [388, 3, 213]]
      : [[0, 1, 75], [75, 2, 80], [155, 3, 85]];
    for (const [total, level, cost] of thresholds) {
      const p = progress(total, key);
      assert.equal(p.level, level);
      assert.equal(p.cost, cost);
      if (total) assert.equal(progress(total - 1, key).level, level - 1);
    }
    assert.equal(progress(1000000, key).level, 100);
  }
});
test('multi-attribute XP, multi-level gains, no double credit, and undo', () => {
  const done = complete(initial, 'test-mission', when);
  assert.strictEqual(complete(done, 'test-mission', when), done);
  const { totals, levels } = summarize(done.missions);
  assert.equal(totals.general, 250);
  assert.equal(totals.strength, 84);
  assert.equal(totals.exploration, 84);
  assert.equal(totals.charisma, 84);
  assert.equal(totals.intelligence, 0);
  assert.deepEqual(levels.map(({ key, level }) => [key, level]), [['general', 2], ['strength', 2], ['exploration', 2], ['charisma', 2]]);
  assert.deepEqual(reopen(done, 'test-mission'), initial);
  assert.equal(summarize(reopen(done, 'test-mission').missions).totals.general, 0);
});
test('filtered achievement history includes XP earned before the period', () => {
  const a = { ...initial.missions[0], xp: 219, completedAt: when };
  const b = { ...a, id: 'later', xp: 10, completedAt: '2026-12-08T12:00:00.000Z' };
  assert.equal(summarize([b]).levels.length, 0);
  assert.equal(summarize([b], [a]).levels.length, 3);
});
test('backup round trip and rejection of duplicate IDs, invalid dates and attributes', () => {
  const done = complete(initial, 'test-mission', when);
  assert.deepEqual(parseBackup(JSON.stringify(done)), done);
  for (const missions of [
    [initial.missions[0], initial.missions[0]],
    [{ ...initial.missions[0], due: '2026-02-30' }],
    [{ ...initial.missions[0], attrs: ['strength', 'strength'] }],
    [{ ...initial.missions[0], xp: -1 }],
  ]) assert.throws(() => parseBackup(JSON.stringify({ ...initial, missions })));
});
test('deadline groups and week boundary use local dates', () => {
  const now = new Date(2026, 11, 8, 15);
  const mission = initial.missions[0];
  assert.equal(bucket(mission, now), 'bank');
  assert.equal(bucket({ ...mission, due: '2026-12-07' }, now), 'late');
  assert.equal(bucket({ ...mission, due: '2026-12-11' }, now), 'soon');
  assert.equal(bucket({ ...mission, due: '2026-12-12' }, now), 'active');
  assert.equal(periodStart('week', now).getDate(), 2);
});

test('attribute shares round up independently while overall XP stays exact', () => {
  const missions = Array.from({ length: 17 }, (_, index) => ({
    ...initial.missions[0], id: String(index), xp: 25, completedAt: when,
  }));
  const { totals, levels } = summarize(missions);
  assert.equal(totals.general, 425);
  assert.equal(totals.strength, 153);
  assert.equal(totals.exploration, 153);
  assert.equal(totals.charisma, 153);
  assert.equal(levels.filter(level => level.key !== 'general').length, 3);
});

test('progress paths preserve the starting bar, each intermediate level, and remaining XP', () => {
  const { start, end, crossings } = progressPath(175, 621, 'general');
  assert.equal(start.remaining, 175);
  assert.deepEqual(crossings.map(({ previous, next }) => [previous.level, previous.cost, next.level]),
    [[1, 188, 2], [2, 200, 3], [3, 213, 4]]);
  assert.equal(end.remaining, 20);
  assert.equal(progressPath(90, 99, 'strength').crossings.length, 0);
  assert.equal(progressPath(0, 1000000, 'strength').crossings.length, 99);
});
