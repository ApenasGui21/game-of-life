import { test } from 'node:test';
import assert from 'node:assert/strict';
import { complete, day, deleteMission, fixedTimestamp, fresh, parseBackup,
  projectReady, recordDaily, recordFixed, reopen, summarize } from '../src/model.js';
import { missions, projectsView } from '../src/view.js';

const now = new Date(2026, 11, 9, 19);
const template = { id: 'sleep', name: 'Dormir 8h', description: '', difficulty: 'easy',
  xp: 25, attrs: ['vitality'], subcategories: { vitality: 'Sono' } };
const mission = { ...template, due: '', createdAt: now.toISOString(), completedAt: null };

test('daily occurrences renew by local day, storing only completed occurrences', () => {
  const initial = { ...fresh(), dailyMissions: [template], subcategories: { vitality: ['Sono'] } };
  const once = recordDaily(initial, template.id, now);
  assert.strictEqual(recordDaily(once, template.id, now), once);
  const later = new Date(2026, 11, 11, 8);
  const twice = recordDaily(once, template.id, later);
  assert.equal(twice.missions.length, 2);
  assert.deepEqual(twice.missions.map(item => day(new Date(item.completedAt))), ['2026-12-09', '2026-12-11']);
  assert.equal(summarize(twice.missions).totals.vitality, 50);
  assert.deepEqual(parseBackup(JSON.stringify(twice)), twice);
  assert.match(missions(initial, "daily"), /Diárias/);
});

test('fixed mission uses prior local calendar date and preserves subcategory', () => {
  const timestamp = fixedTimestamp('2026-12-05', now);
  const recorded = recordFixed(fresh(), 'custom', 'event', timestamp, template);
  assert.equal(day(new Date(recorded.missions[0].completedAt)), '2026-12-05');
  assert.deepEqual(parseBackup(JSON.stringify(recorded)), recorded);
  assert.throws(() => fixedTimestamp('2026-12-10', now));
  assert.throws(() => fixedTimestamp('2026-02-30', now));
});

test('project bonus is manual and task undo revokes it', () => {
  const initial = { ...fresh(), missions: [
    { ...mission, id: 'project', project: true, xp: 100 },
    { ...mission, id: 'task', projectId: 'project', xp: 20, attrs: ['creativity'], subcategories: { creativity: 'Jogos' } },
  ] };
  assert.strictEqual(complete(initial, 'project', now.toISOString()), initial);
  const taskDone = complete(initial, 'task', now.toISOString());
  assert.equal(projectReady(taskDone.missions, 'project'), true);
  assert.equal(summarize(taskDone.missions).totals.general, 20);
  const projectDone = complete(taskDone, 'project', now.toISOString());
  assert.equal(summarize(projectDone.missions).totals.general, 120);
  assert.equal(summarize(projectDone.missions).totals.creativity, 20);
  assert.equal(summarize(projectDone.missions).totals.vitality, 100);
  assert.deepEqual(parseBackup(JSON.stringify(projectDone)), projectDone);
  assert.equal(summarize(reopen(projectDone, 'task').missions).totals.general, 0);
  assert.equal(deleteMission(projectDone, 'project').missions.length, 0);
});

test('random mission rotates through 122 options and credits five XP once per day', async () => {
  const { randomMission, recordRandom, shift } = await import('../src/model.js');
  const { status } = await import('../src/view.js');
  const dates = Array.from({ length: 122 }, (_, i) => day(shift(now, i)));
  assert.equal(new Set(dates.map(date => randomMission(date).name)).size, 122);
  assert.notEqual(randomMission(dates[121]).name, randomMission(day(shift(now, 122))).name);
  const recorded = recordRandom(fresh(), now);
  assert.strictEqual(recordRandom(recorded, now), recorded);
  assert.equal(summarize(recorded.missions).totals.general, 5);
  assert.deepEqual(parseBackup(JSON.stringify(recorded)), recorded);
  const recordedToday = recordRandom(fresh());
  recordedToday.missions[0].name = 'Missão anterior preservada';
  assert.match(status(recordedToday), /Missão anterior preservada/);
  assert.match(status(fresh()), /Missão aleatória/);
  assert.doesNotMatch(status(fresh()), /Próximas missões/);
  assert.doesNotMatch(missions(fresh(), 'all-category'), /Missão aleatória|Aleatórias/);
  assert.doesNotMatch(missions(fresh(), 'deadline'), /Novo projeto|Nova diária/);
  assert.match(projectsView(fresh()), /Novo projeto/);
});
