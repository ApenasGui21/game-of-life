import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from '../src/model.js';
import { evolution } from '../src/view.js';

test('evolution lists rolling local dates and includes zero-activity days and months', () => {
  const now = new Date(2026, 7, 10, 15);
  const mission = (id, date) => ({ id, name: id, xp: 25, attrs: ['strength'], completedAt: date.toISOString() });
  const state = { ...fresh(), missions: [
    mission('Dentro da janela', new Date(2026, 7, 4, 12)),
    mission('Fora da janela de sete dias', new Date(2026, 7, 3, 12)),
  ] };
  const dates = html => [...html.matchAll(/<time datetime="([^"]+)"/g)].map(match => match[1]);
  const week = evolution(state, 'week', now);
  assert.deepEqual(dates(week), ['2026-08-10', '2026-08-09', '2026-08-08', '2026-08-07', '2026-08-06', '2026-08-05', '2026-08-04']);
  assert.match(week, /0 missões · 0 XP/);
  assert.doesNotMatch(week, /Fora da janela de sete dias/);
  const month = dates(evolution(state, 'month', now));
  assert.equal(month.length, 30);
  assert.equal(month.at(-1), '2026-07-12');
  const year = dates(evolution(state, 'year', now));
  assert.equal(year.length, 12);
  assert.deepEqual(year.slice(0, 3), ['2026-08', '2026-07', '2026-06']);
  assert.equal(year.at(-1), '2025-09');
});
