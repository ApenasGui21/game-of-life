import test from 'node:test';
import assert from 'node:assert/strict';
import { adjustGoalProgress, dailyEntryId, fresh, goalProgress, nextRecurringOccurrence,
  parseBackup, quantitativeGoal, recordRecurring, unifyRecurring } from '../src/model.js';
import { missions, status } from '../src/view.js';

const now = new Date(2026, 11, 22, 12);
const date = '2026-12-22';
const daily = { id: 'daily-workout', name: 'Treino diário', difficulty: 'easy', xp: 25, attrs: ['strength'], description: '' };
const oldGoal = { id: 'credit-study', name: 'Estudar crédito', period: 'week', unit: 'time', target: 240,
  xp: 30, attrs: ['intelligence'], subcategories: { intelligence: 'Crédito' }, history: {
    'week:time:2026-12-21': { start: '2026-12-21', end: '2026-12-27', period: 'week', unit: 'time', target: 240, value: 90 },
  } };

test('older daily and quantitative templates migrate without duplicating XP or losing history', () => {
  const initial = unifyRecurring(parseBackup(JSON.stringify({ ...fresh(), dailyMissions: [daily], goals: [oldGoal] })));
  const [dailySeries, studySeries] = initial.recurringMissions;
  assert.equal(initial.dailyMissions, undefined);
  assert.equal(initial.goals, undefined);
  assert.equal(dailySeries.recurrence.pattern, 'daily');
  const dailyId = dailyEntryId(daily.id, date);
  assert.equal(nextRecurringOccurrence(dailySeries, [], date).id, dailyId);
  const completed = recordRecurring(initial, dailyId, now);
  assert.equal(recordRecurring(completed, dailyId, now), completed);
  assert.equal(nextRecurringOccurrence(dailySeries, completed.missions, '2026-12-23').due, '2026-12-23');

  const { key, value } = goalProgress(quantitativeGoal(studySeries), now);
  assert.equal(value, 90);
  const reached = adjustGoalProgress(completed, studySeries.id, 150, key, now);
  const moreProgress = adjustGoalProgress(reached, studySeries.id, 30, key, now);
  assert.equal(moreProgress.missions.length, 2);
  assert.equal(moreProgress.missions[1].subcategories.intelligence, 'Crédito');
  const restored = parseBackup(JSON.stringify(moreProgress));
  const series = restored.recurringMissions.find(item => item.id === studySeries.id);
  assert.equal(goalProgress(quantitativeGoal(series), now).value, 270);
  assert.equal(goalProgress(quantitativeGoal(series), new Date(2026, 11, 28, 12)).value, 0);
});

test('pinned recurring missions get an exclusive profile group above the random mission', () => {
  const state = { ...fresh(), recurringMissions: [
    { ...daily, recurrence: { pattern: 'daily', start: '2000-01-01' } },
    { ...daily, id: 'pinned-daily', name: 'Beber água', pinned: true, recurrence: { pattern: 'daily', start: '2000-01-01' } },
  ] };
  const html = status(state);
  assert.match(html, /data-group="profile-pinned"[\s\S]*Beber água[\s\S]*data-group="profile-random"[\s\S]*data-group="profile-daily"[\s\S]*Treino diário/);
  assert.equal((html.match(/Beber água/g) ?? []).length, 1);
  assert.match(missions(state, 'recurring'), /Nova recorrente[\s\S]*Beber água[\s\S]*Desafixar/);
  assert.doesNotMatch(missions(state, 'recurring'), /data-id="(?:daily|goals)" aria-pressed/);
});

test('updating preserves previous daily completions, dates and XP', () => {
  const records = ['2026-12-20', '2026-12-21', date].map(day => ({
    ...daily, id: dailyEntryId(daily.id, day), due: '', quick: true,
    createdAt: day + 'T12:00:00.000Z', completedAt: day + 'T12:00:00.000Z',
  }));
  const state = { ...fresh(), dailyMissions: [daily], missions: records };
  const restored = unifyRecurring(parseBackup(JSON.stringify(state)));
  assert.deepEqual(restored.missions.map(({ id, completedAt, xp }) => ({ id, completedAt, xp })),
    records.map(({ id, completedAt, xp }) => ({ id, completedAt, xp })));
  assert.equal(recordRecurring(restored, dailyEntryId(daily.id, date), now), restored);
});
