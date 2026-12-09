import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyCompleted, fresh, parseBackup, recordDaily, recordSleep, summarize } from '../src/model.js';
import { sleepView } from '../src/view.js';

const now = new Date(2026, 11, 9, 12);
const date = '2026-12-09';
const daily = { id: 'night', name: 'Dormir 8 horas', description: '', xp: 10, difficulty: 'trivial', attrs: ['vitality'] };
const state = { ...fresh(), dailyMissions: [daily], sleepSettings: { goal: 480, dailyId: daily.id } };

test('sleep credits whole hours once per wake date and completes the linked daily at the goal', () => {
  const first = recordSleep(state, { date, minutes: 465, mood: 'rested' }, now);
  assert.equal(summarize(first.missions).totals.general, 7);
  assert.equal(dailyCompleted(first, daily.id, date), false);
  const updated = recordSleep(first, { date, minutes: 480, mood: 'ok' }, now);
  assert.equal(updated.missions.length, 1);
  assert.equal(summarize(updated.missions).totals.vitality, 8);
  assert.equal(dailyCompleted(updated, daily.id, date), true);
  assert.strictEqual(recordDaily(updated, daily.id, now), updated);
  assert.deepEqual(parseBackup(JSON.stringify(updated)), updated);
  assert.throws(() => recordSleep(state, { date: '2026-12-10', minutes: 480, mood: '' }, now));
});

test('a manually completed linked daily does not grant duplicate XP and short sleep may give zero XP', () => {
  const manual = recordDaily({ ...fresh(), dailyMissions: [daily] }, daily.id, now);
  const logged = recordSleep({ ...manual, sleepSettings: state.sleepSettings }, { date, minutes: 510, mood: '' }, now);
  assert.equal(summarize(logged.missions).totals.general, 10);
  assert.deepEqual(parseBackup(JSON.stringify(logged)), logged);
  const short = recordSleep(fresh(), { date, minutes: 30, mood: '' }, now);
  assert.equal(summarize(short.missions).totals.general, 0);
  assert.deepEqual(parseBackup(JSON.stringify(short)), short);
});

test('sleep graphs use the selected month and average only the days with a record', () => {
  const lastMonth = recordSleep(state, { date: '2026-11-02', minutes: 420, mood: '' }, now);
  const withTwo = recordSleep(lastMonth, { date: '2026-11-30', minutes: 480, mood: 'ok' }, now);
  const logged = recordSleep(withTwo, { date, minutes: 660, mood: 'rested' }, now);
  const html = sleepView(logged, { period: 'calendar', year: 2026, month: 10 }, date, now);
  assert.match(html, /Média do período<\/strong><strong class="xp">7h30/);
  assert.match(html, /2 noites registradas/);
  assert.equal((html.match(/class="sleep-chart-day"/g) || []).length, 30);
});
