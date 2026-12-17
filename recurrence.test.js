import { test } from 'node:test';
import assert from 'node:assert/strict';
import { day, fresh, nextProjectTask, nextRecurringOccurrence, parseBackup, recordRecurring, validateRecurrence } from '../src/model.js';
import { missions } from '../src/view.js';

const template = (pattern, start, weekday) => ({
  id: 'routine', name: 'Revisar agenda', description: '', attrs: ['intelligence'], xp: 15, difficulty: 'easy',
  recurrence: validateRecurrence({ pattern, start, weekday }),
});

test('a recurring series advances after completion or a missed date and grants XP once', () => {
  const series = template('fortnight', '2026-12-10');
  assert.equal(series.recurrence.weekday, 4);
  const state = { ...fresh(), recurringMissions: [series] };
  const date = new Date(2026, 11, 10, 15);
  const expected = nextRecurringOccurrence(series, [], '2026-12-10');
  const completed = recordRecurring(state, expected.id, date);
  assert.equal(completed.missions[0].xp, 15);
  assert.strictEqual(recordRecurring(completed, expected.id, date), completed);
  assert.equal(nextRecurringOccurrence(series, completed.missions, '2026-12-10').due, '2026-12-24');
  assert.equal(nextRecurringOccurrence(series, [], '2026-12-11').due, '2026-12-24');
  assert.deepEqual(parseBackup(JSON.stringify(completed)), completed);
});

test('early completion records the actual day and advances from the original due date', () => {
  const series = template('fortnight', '2026-12-22', 2);
  const state = { ...fresh(), recurringMissions: [series] };
  const now = new Date(2026, 11, 14, 12);
  const occurrence = nextRecurringOccurrence(series, [], day(now));
  assert.equal(occurrence.due, '2026-12-22');
  const done = recordRecurring(state, occurrence.id, now);
  assert.equal(done.missions[0].completedAt, now.toISOString());
  assert.equal(done.missions[0].due, occurrence.due);
  assert.equal(nextRecurringOccurrence(series, done.missions, day(now)).due, '2027-01-05');
  assert.strictEqual(recordRecurring(done, occurrence.id, now), done);
  assert.strictEqual(recordRecurring(state, occurrence.id, new Date(2026, 11, 23)), state);
  assert.deepEqual(parseBackup(JSON.stringify(done)), done);
});

test('the upcoming recurring mission can be completed from the open missions list', () => {
  const state = { ...fresh(), recurringMissions: [template('first', '2099-01-01')] };
  const html = missions(state, 'recurring', new Set(), 'open');
  assert.match(html, /data-action="complete-recurring" data-id="recurring:routine:2099-01-01">/);
});

test('weekly, fortnightly and monthly schedules respect their initial dates and short months', () => {
  assert.equal(nextRecurringOccurrence(template('weekly', '2026-12-10', 1), [], '2026-12-10').due, '2026-12-14');
  assert.equal(nextRecurringOccurrence(template('first', '2026-12-10'), [], '2026-12-12').due, '2027-01-01');
  const alternateMondays = template('fortnight', '2026-12-10', 1);
  assert.equal(nextRecurringOccurrence(alternateMondays, [], '2026-12-10').due, '2026-12-14');
  assert.equal(nextRecurringOccurrence(alternateMondays, [], '2026-12-15').due, '2026-12-28');
  const monthly = template('monthly', '2027-01-31');
  assert.equal(nextRecurringOccurrence(monthly, [], '2027-02-01').due, '2027-02-28');
  assert.equal(nextRecurringOccurrence(monthly, [], '2027-03-01').due, '2027-03-31');
});

test('project next action prefers a pinned pending task then falls back', () => {
  const project = { nextTaskId: 'b' };
  const tasks = [{ id: 'a' }, { id: 'b' }];
  assert.equal(nextProjectTask(project, tasks).id, 'b');
  assert.equal(nextProjectTask(project, [tasks[0], { ...tasks[1], completedAt: 'done' }]).id, 'a');
});
