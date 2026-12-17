import { test } from 'node:test';
import assert from 'node:assert/strict';
import { day, fresh, shift } from '../src/model.js';
import { missions, status, projectsView } from '../src/view.js';

test('views order deadlines and group uncompleted missions by each selected attribute', () => {
  const now = new Date();
  const sample = (name, offset, attrs, done = false) => ({
    id: name, name, due: offset === null ? '' : day(shift(now, offset)),
    difficulty: 'easy', xp: 25, attrs, completedAt: done ? now.toISOString() : null,
  });
  const state = { ...fresh(), missions: [
    sample('Futura distante', 4, ['strength']),
    sample('Atraso antigo', -5, ['strength']),
    sample('Futura próxima', 1, ['strength', 'intelligence']),
    sample('Atraso recente', -1, ['strength']),
    sample('Livre', null, ['strength']),
    sample('Feita', null, ['strength'], true),
  ] };
  const ordered = missions(state, 'deadline', new Set(['done']));
  const labels = [...ordered.matchAll(/<h3>(?:<span[^>]*>✓<\/span> )?(.*?)<\/h3>/g)].map(match => match[1]);
  assert.deepEqual(labels, ['Futura próxima', 'Futura distante', 'Atraso recente', 'Atraso antigo', 'Livre', 'Feita']);
  assert.match(ordered, /data-group="done">/);
  assert.match(ordered, /data-action="mission-type" data-id="planned" aria-pressed="true"/);
  assert.match(ordered, /data-action="mission-visibility" data-id="all" aria-pressed="true"/);
  assert.match(ordered, /class="status-divider"/);
  assert.match(ordered, /mission-done-mark/);
  assert.match(ordered, /Feita em: \d{2}\/\d{2}\/\d{2}</);
  assert.doesNotMatch(ordered, /Desfazer conclusão/);
  assert.doesNotMatch(missions(state, 'daily'), /Registro rápido/);
  assert.match(ordered, /class="soft mission-pencil"/);
  assert.doesNotMatch(ordered, /data-action="delete"/);
  assert.doesNotMatch(missions(state, 'daily'), /data-action="mission-view"/);
  assert.doesNotMatch(ordered, /data-action="complete"[^>]*disabled/);
  assert.doesNotMatch(missions(state, 'deadline', new Set(), 'open'), / Feita<\/h3>/);
  const doneByCategory = missions(state, 'category', new Set(), 'completed');
  assert.match(doneByCategory, /data-group="strength"[\s\S]* Feita<\/h3>/);
  assert.doesNotMatch(doneByCategory, /<h3>Futura próxima<\/h3>/);
  const grouped = missions(state, 'category', new Set(['intelligence']));
  assert.equal((grouped.match(/<summary>/g) || []).length, 6);
  assert.match(grouped, /data-group="intelligence" style="--group-tone:#[a-f0-9]+">/);
  assert.match(grouped, /data-group="strength" style="--group-tone:#[a-f0-9]+" open>/);
  assert.match(grouped, /<span>Exploração<\/span><small>0<\/small><\/summary>\s*<\/details>/);
  assert.equal((grouped.match(/<h3>Futura próxima<\/h3>/g) || []).length, 2);
});

test('today shows recurring and due items beneath attributes, and project gating remains intentional', () => {
  const today = day();
  const base = { difficulty: 'easy', xp: 25, attrs: ['strength'], completedAt: null };
  const state = { ...fresh(),
    dailyMissions: [{ ...base, id: 'd', name: 'Diária de teste' }],
    missions: [
      { ...base, id: 'today', name: 'Entrega de hoje', due: today },
      { ...base, id: 'tomorrow', name: 'Outra data', due: day(shift(new Date(), 1)) },
      { ...base, id: "limit", name: "Quarto dia", due: day(shift(new Date(), 4)) },
      { ...base, id: "fifth", name: "Quinto dia", due: day(shift(new Date(), 5)) },
      { ...base, id: "outside", name: "Sexto dia", due: day(shift(new Date(), 6)) },
      { ...base, id: 'project', name: 'Projeto de teste', project: true, due: '' },
    ],
  };
  const html = status(state);
  assert.ok(html.indexOf('Atributos') < html.indexOf('profile-random'));
  assert.match(html, /Missão aleatória[\s\S]*Diária de teste[\s\S]*Entrega de hoje/);
  assert.match(html, /Prazo para hoje[\s\S]*Prazo nos próximos 5 dias[\s\S]*Outra data[\s\S]*Quarto dia[\s\S]*Quinto dia/);
  assert.doesNotMatch(html, /Sexto dia/);
  assert.match(status(state, false, new Set(["profile-daily"])), /data-group="profile-daily">/);
  assert.match(projectsView(state), /href="#projects\/project">/);
  assert.match(projectsView(state, 'project'), /data-id="project">Concluir projeto/);
  assert.doesNotMatch(missions(state), /Projeto de teste|data-id="projects"/);
  assert.match(missions(state), /data-id="category" aria-pressed="true"/);
});
