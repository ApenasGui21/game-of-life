import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh, journalActivity, parseBackup, saveJournalEntry } from '../src/model.js';
import { journalView } from '../src/view.js';

const date = '2026-12-09';
const now = new Date(2026, 11, 9, 12);

test('journal counts unique completed activities and shows only the attributed XP under a filter', () => {
  const study = { xp: 25, attrs: ['intelligence', 'charisma'], subcategories: { intelligence: 'Inglês' },
    completedAt: now.toISOString() };
  const missions = [study, { ...study, completedAt: null }];
  assert.deepEqual(journalActivity(missions).get(date), { count: 1, xp: 25 });
  assert.deepEqual(journalActivity(missions, 'intelligence', 'Inglês').get(date), { count: 1, xp: 13 });
  assert.equal(journalActivity(missions, 'intelligence', 'História').has(date), false);
});

test('journal stores notes and up to two emotions and restores from backup', () => {
  const saved = saveJournalEntry(fresh(), date, { text: '  Aprendi algo novo.  ', emotions: ['happy', 'calm'] });
  assert.equal(saved.journal[date].text, 'Aprendi algo novo.');
  assert.deepEqual(parseBackup(JSON.stringify(saved)), saved);
  assert.throws(() => saveJournalEntry(saved, date, { text: '', emotions: ['happy', 'calm', 'tired'] }));
  assert.equal(saveJournalEntry(saved, date, { text: '', emotions: [] }).journal[date], undefined);
  const html = journalView(saved, { month: '2026-12', category: '', subcategory: '' }, now);
  assert.equal((html.match(/data-action="journal-day"/g) || []).length, 31);
  assert.match(html, /Alegria e Tranquilidade, com anotação/);
  assert.match(html, /--emotion-one:#f7d36a;--emotion-two:#74dcc5/);
});

test('journal markers are reusable, mark the calendar, filter notes and survive backup', () => {
  const saved = saveJournalEntry(fresh(), date, { text: 'Treinei cedo', emotions: ['happy'], markers: ['Academia'] });
  const other = saveJournalEntry(saved, '2026-12-08', { text: 'Joguei com amigos', emotions: [], markers: ['Jogar', 'academia'] });
  assert.deepEqual(other.journal['2026-12-08'].markers, ['Jogar', 'Academia']);
  assert.deepEqual(parseBackup(JSON.stringify(other)), other);
  const html = journalView(other, { month: '2026-12', marker: 'Jogar' }, now);
  assert.match(html, /journal-note-mark" aria-hidden="true">\*<\/span>9<span class="journal-note-mark" aria-hidden="true">\*/);
  assert.match(html, /8\/dez/);
  assert.match(html, /Joguei com amigos/);
  assert.doesNotMatch(html, /Treinei cedo/);
});

test('recent journal shows seven entries and reveals ten more within the current marker', () => {
  let state = fresh();
  for (let i = 1; i <= 23; i++) {
    state = saveJournalEntry(state, '2026-12-' + String(i).padStart(2, '0'),
      { text: 'Registro ' + i, emotions: [], markers: [i === 1 ? 'Jogar' : 'Academia'] });
  }
  const filter = { month: '2026-12', category: '', subcategory: '', marker: 'Academia' };
  const count = html => (html.match(/class="journal-entry"/g) || []).length;
  for (const [limit, entries] of [[7, 7], [17, 17], [27, 22]]) {
    const html = journalView(state, { ...filter, recentLimit: limit }, now);
    assert.equal(count(html), entries);
    assert.equal(html.includes('>Mostrar mais<'), limit < 22);
    assert.match(html, /Registro 23/);
  }
});
