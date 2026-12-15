import { attributes, journalEmotions } from './config.js';
import { dailyCompleted, dailyEntryId, journalActivity, journalMarkerNames, sleepMoods, sleepSettings, projectReady, nextProjectTask, nextRecurringOccurrence, recurrenceLabels, randomMission, day, fromDay, monday, periodStart, progress, shift, summarize, missionHistoryKey, trackName, unlockedTitles } from './model.js';

export const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const num = new Intl.NumberFormat('pt-BR');
const short = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const completionDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
const full = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const xp = value => num.format(value) + ' XP';
function tag(key, subcategory) {
  const { name, icon, color } = attributes[key];
  return `<span class="tag attribute-tag" style="--tone:${color}"><span aria-hidden="true">${icon}</span> ${name}${subcategory ? ' <span class="tag-subcategory">· ' + escape(subcategory) + '</span>' : ''}</span>`;
}
function bar(p, key) {
  const value = p.max ? p.cost : p.remaining;
  return `<progress data-xp-track="${key}" aria-label="XP de ${trackName(key)}" max="${p.cost}" value="${value}"></progress>
    <div class="bar-info"><span>${p.max ? xp(p.xp) : xp(p.remaining) + ' / ' + xp(p.cost)}</span>
    ${p.max ? '<span>Nível máximo</span>' : ''}</div>`;
}
const divider = '<div class="status-divider" aria-hidden="true"><span>◆</span></div>';
function editPencil(action, id, label = 'Editar missão') {
  return `<button class="soft mission-pencil" data-action="${action}" data-id="${escape(id)}"
    aria-label="${label}" title="${label}"><span aria-hidden="true">✎</span></button>`;
}
function missionHeading(mission, completedAt = mission.completedAt, editor = '', actions = '', repetitions = 1) {
  const date = completedAt
    ? 'Feita em: ' + completionDate.format(new Date(completedAt))
    : mission.due ? 'Prazo ' + short.format(fromDay(mission.due)) : '';
  return `<div class="row mission-heading"><div class="mission-identity">
    <h3>${repetitions > 1 ? `<button type="button" class="mission-repeat" data-action="mission-history" data-id="${escape(mission.id)}" aria-label="Ver ${repetitions} conclusões de ${escape(mission.name)}">${num.format(repetitions)}x</button> ` : ''}${completedAt ? '<span class="mission-done-mark" aria-label="Concluída">✓</span> ' : ''}${escape(mission.name)}</h3>
    <div class="tags">${mission.attrs.map(key => tag(key, mission.subcategories?.[key])).join('')}</div>
    ${mission.description ? `<p class="description muted">${escape(mission.description)}</p>` : ''}
    ${actions}
    </div><div class="mission-reward${completedAt ? ' mission-reward-done' : ''}">
      <strong class="xp">+${xp(mission.xp)}</strong>
      ${date ? `<small>${date}</small>` : ''}
      ${editor}
    </div></div>`;
}

function missionCard(mission, ready = true, repetitions = 1) {
  const done = Boolean(mission.completedAt);
  const id = escape(mission.id);
  const meta = [
    mission.id.startsWith('recurring:') ? 'Recorrente' : mission.id.startsWith('daily:') ? 'Diária' : mission.id.startsWith('random:') ? 'Aleatória'
      : mission.quick ? 'Registro' : mission.project ? 'Bônus do projeto'
      : mission.projectId ? 'Tarefa do projeto' : '',
    mission.recurrence ? recurrenceLabels[mission.recurrence.pattern] : '',
  ].filter(Boolean);
  const editor = mission.seriesId ? editPencil('edit-recurring', mission.seriesId, 'Editar série')
    : editPencil('edit', mission.id);
  const complete = mission.seriesId
    ? `<button class="primary" data-action="complete-recurring" data-id="${id}">✓ Concluir</button>`
    : `<button class="primary" data-action="complete" data-id="${id}"${!ready ? ' disabled' : ''}>${mission.project ? 'Concluir projeto' : '✓ Concluir'}</button>`;
  return `<article class="card mission">
    ${missionHeading(mission, mission.completedAt, editor,
      (meta.length ? `<p class="meta">${meta.join(' · ')}</p>` : '') +
      (mission.miniMissions?.length ? `<ul class="mini-missions" aria-label="Mini missões">${mission.miniMissions.map(item =>
        `<li><label><input type="checkbox" data-mini-id="${escape(item.id)}" data-parent-id="${id}"${done || item.done ? ' checked' : ''}${done ? ' disabled' : ''}>
          <span>${escape(item.title)}</span></label></li>`).join('')}</ul>` : '') +
      (done ? '' : `<div class="row mission-actions">${complete}</div>`), repetitions)}
  </article>`;
}
export function fixedList(templates, category) {
  return templates.filter(item => item.attrs.includes(category)).map(item =>
    `<article class="card mission quick-card"><div class="row"><h3>${escape(item.name)}</h3><button type="button" class="soft mission-pencil" data-edit-template="${escape(item.id)}" aria-label="Editar missão fixa">✎</button></div>
      <div class="quick-card-meta">${item.attrs.map(key => tag(key, item.subcategories?.[key])).join('')}<strong class="meta">+${xp(item.xp)}</strong></div>
      <button class="primary wide" data-template="${escape(item.id)}">Concluir</button>
    </article>`).join('') || '<p class="muted">Nenhuma missão fixa nesta categoria.</p>';
}

export function status(state, showDescriptions = false) {
  const { completed, totals } = summarize(state.missions);
  const general = progress(totals.general, 'general');
  const favorite = unlockedTitles(totals).find(item => item.id === state.favoriteTitle);
  const favoriteMission = completed.find(item => item.id === state.favoriteMission);
  return `<section class="hero card" aria-labelledby="player-title">
    <div class="row"><div><p class="eyebrow">PERFIL DO JOGADOR</p>
    <h1 id="player-title">${escape(state.player)}</h1></div>
    <span class="level-orb" aria-label="Nível ${general.level}">${general.level}<small>NÍVEL</small></span></div>
    <p class="rank">${general.title}</p>
    ${bar(general, 'general')}
    <div class="hero-foot row"><span><strong>${completed.length}</strong> ${completed.length === 1 ? 'missão concluída' : 'missões concluídas'}</span>
    <span class="favorite-title"><small>Título favorito</small><strong>${favorite ? escape(favorite.title) : "Sem título favorito"}</strong></span>
    ${Object.hasOwn(attributes, state.favoriteAttribute) ? `<span class="favorite-title"><small>Atributo favorito</small>${tag(state.favoriteAttribute)}</span>` : ""}
    ${favoriteMission ? `<span class="favorite-title"><small>Missão concluída favorita</small><strong>${escape(favoriteMission.name)}</strong></span>` : ""}</div>
  </section>
  <div class="row section-title">
    <h2>Atributos</h2>
    <label class="display-toggle"><input id="status-show-descriptions" type="checkbox" role="switch"${showDescriptions ? ' checked' : ''}>
      <span class="switch-track" aria-hidden="true"></span>Mostrar descrições</label>
  </div>
  <div class="attributes">${Object.entries(attributes).map(([key, attr]) => {
    const p = progress(totals[key], key);
    return `<article class="card attribute" style="--tone:${attr.color}">
      <div class="row"><h3><span class="symbol" aria-hidden="true">${attr.icon}</span>${attr.name}</h3><span class="level-chip">Nv. ${p.level}</span></div>
      <p class="attribute-rank">${p.title}</p>
      <p class="attribute-description"${showDescriptions ? '' : ' hidden'}>${attr.description}</p>
      ${bar(p, key)}</article>`;
  }).join('')}</div>
  ${divider}
  ${missionsToday(state)}
  ${divider}
  ${completedToday(state, completed)}`;
}

function completedToday(state, completed, today = day()) {
  const entries = completed.filter(item => (item.sleep?.date ?? day(new Date(item.completedAt))) === today).reverse();
  const ids = new Set(entries.map(item => item.id));
  const linked = (state.dailyMissions ?? []).find(item => item.id === sleepSettings(state).dailyId);
  if (linked && !ids.has(dailyEntryId(linked.id, today)) && dailyCompleted(state, linked.id, today, ids)) {
    entries.push({ name: linked.name, xp: 0 });
  }
  return `<section aria-labelledby="completed-today-title">
    <h2 class="section-title" id="completed-today-title">Missões feitas hoje</h2>
    ${entries.length ? `<ul class="list card">${entries.map(item =>
      `<li class="row"><span><span class="mission-done-mark" aria-hidden="true">✓</span> ${escape(item.name)}</span>
        ${item.xp ? `<strong class="mission-done-mark">+${xp(item.xp)}</strong>` : ''}</li>`).join('')}</ul>` :
      '<p class="card empty">Nenhuma missão feita hoje.</p>'}
  </section>`;
}

function missionsToday(state, today = day()) {
  const done = new Set(state.missions.filter(item => item.completedAt).map(item => item.id));
  const dailies = state.dailyMissions ?? [];
  const due = [...state.missions, ...recurringOccurrences(state, today)].filter(item => item.due === today);
  return `<section aria-labelledby="today-title">
    <h2 class="section-title" id="today-title">Missões do dia</h2>
    ${randomPanel(state, today)}
    ${dailies.length ? `<h3 class="section-title">Diárias</h3>
      <div class="stack">${dailies.map(item => dailyCard(item, dailyCompleted(state, item.id, today, done), false, sleepSettings(state).dailyId === item.id)).join('')}</div>` : ''}
    ${due.length ? `<h3 class="section-title">Prazo para hoje</h3><div class="stack">
      ${due.map(item => missionCard(item, !item.project || projectReady(state.missions, item.id))).join('')}</div>` : ''}
  </section>`;
}

function randomPanel(state, today = day()) {
  const dailyMission = randomMission(today);
  const completed = state.missions.find(item => item.id === dailyMission.id && item.completedAt);
  const mission = completed ?? dailyMission;
  return `<section class="card random-card" aria-label="Missão aleatória">
    <p class="meta">Missão aleatória</p>
    ${missionHeading(mission, mission.completedAt, completed ? editPencil('edit', mission.id) : '')}
    ${completed ? '' : `<div class="row mission-actions"><button class="primary" data-action="complete-random" data-id="${mission.id}">✓ Concluir</button></div>`}
  </section>`;
}

function missionGroup(key, title, items, collapsed) {
  const tone = attributes[key]?.color;
  const grouped = new Map();
  for (const item of items) {
    const identity = item.completedAt ? missionHistoryKey(item) : item;
    const group = grouped.get(identity);
    if (group) group.count++;
    else grouped.set(identity, { item, count: 1 });
  }
  return `<details class="mission-group" data-group="${key}"${tone ? ` style="--group-tone:${tone}"` : ''}${collapsed.has(key) ? '' : ' open'}>
    <summary><span>${title}</span><small>${items.length}</small></summary>
    ${items.length ? `<div class="stack">${[...grouped.values()].map(({ item, count }) => missionCard(item, true, count)).join('')}</div>` : ''}
  </details>`;
}

function nextActionMarkup(task) {
  return task ? `<p class="project-next"><small>Próxima ação</small><strong>${escape(task.name)}</strong></p>` : '';
}

export function projectsView(state, selected = '', attribute = '', collapsed = new Set()) {
  const projects = state.missions.filter(item => item.project);
  const project = selected && projects.find(item => encodeURIComponent(item.id) === selected);
  if (project) {
    const tasks = state.missions.filter(item => item.projectId === project.id);
    const done = tasks.filter(item => item.completedAt).length;
    const ready = projectReady(state.missions, project.id);
    const next = nextProjectTask(project, tasks);
    const grouped = new Map();
    for (const task of tasks) {
      if (attribute && !task.attrs.includes(attribute)) continue;
      const group = task.projectGroup || "";
      if (!grouped.has(group)) grouped.set(group, []);
      grouped.get(group).push(task);
    }
    const sections = [...grouped].sort(([a], [b]) => a.localeCompare(b, "pt-BR"));
    return `<div class="page-title"><a href="#projects">‹ Todos os projetos</a><h1>${escape(project.name)}</h1></div>
      <section class="card project-card">
        <div class="row"><strong>${done} de ${tasks.length} tarefas concluídas</strong><span class="xp">Bônus +${xp(project.xp)}</span></div>
        <progress aria-label="Progresso das tarefas" value="${done}" max="${tasks.length || 1}"></progress>
        ${nextActionMarkup(next)}
        ${project.description ? `<p class="description muted">${escape(project.description)}</p>` : ''}
        <div class="tags">${project.attrs.map(key => tag(key, project.subcategories?.[key])).join('')}</div>
        ${project.due ? `<p class="meta">Prazo ${short.format(fromDay(project.due))}</p>` : ''}
        ${project.completedAt ? '<p class="muted">✓ Projeto concluído</p>' :
          ready ? '<p class="muted">Todas as tarefas feitas. Conclua o projeto para receber o bônus.</p>' :
          '<p class="muted">Conclua todas as tarefas para liberar o bônus.</p>'}
        <div class="actions">
          ${project.completedAt ? '' : `<button class="primary" data-action="complete"
            data-id="${escape(project.id)}"${!ready ? ' disabled' : ''}>Concluir projeto</button>`}
          ${editPencil('edit', project.id, 'Editar projeto')}
        </div>
      </section>
      <div class="row section-title"><h2>Tarefas do projeto</h2>
        ${project.completedAt ? '' : `<button class="soft" data-action="new-task" data-id="${escape(project.id)}">＋ Nova tarefa</button>`}</div>
      <div class="actions project-filters" role="group" aria-label="Filtrar tarefas por atributo">
        ${Object.entries(attributes).map(([key, { name, icon, color }]) =>
          `<button class="soft" data-action="project-filter" data-id="${key}" aria-pressed="${key === attribute}" aria-label="${name}" title="${name}" style="--tone:${color}">${icon}</button>`).join('')}
      </div>
      ${sections.length ? sections.map(([group, groupTasks]) => {
        const key = 'project:' + JSON.stringify([project.id, group]);
        return `<details class="project-group" data-group="${escape(key)}"${collapsed.has(key) ? '' : ' open'}>
        <summary>${group ? escape(group) : 'Sem grupo'}</summary>
        <div class="stack">
        ${groupTasks.map(task => `<div class="project-task">
        ${missionCard(task)}
        ${task.completedAt ? '' : project.nextTaskId === task.id
          ? '<small class="project-pin">◆ Fixada como próxima ação</small>'
          : `<button class="soft project-pin" data-action="pin-task" data-id="${escape(task.id)}">Fixar como próxima ação</button>`}
      </div>`).join('')}</div></details>`;
      }).join('') : '<p class="muted">Nenhuma tarefa encontrada.</p>'}`;
  }
  return `<div class="page-title row"><h1>Projetos</h1><button class="primary" data-action="new-project">＋ Novo projeto</button></div>
    <div class="stack">${[...projects].sort((a, b) => Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt))).map(item => {
      const tasks = state.missions.filter(task => task.projectId === item.id);
      const done = tasks.filter(task => task.completedAt).length;
      return `<a class="card project-tile" href="#projects/${escape(encodeURIComponent(item.id))}">
        <div class="row"><span class="project-state">${item.completedAt ? 'Concluído' : 'Em andamento'}</span><span aria-hidden="true">›</span></div>
        <h2>${escape(item.name)}</h2>
        ${item.description ? `<p class="description muted">${escape(item.description)}</p>` : ''}
        ${nextActionMarkup(nextProjectTask(item, tasks))}
        <progress aria-label="Tarefas concluídas" value="${done}" max="${tasks.length || 1}"></progress>
        <div class="row"><small>${done} de ${tasks.length} tarefas</small><strong class="xp">Bônus +${xp(item.xp)}</strong></div>
      </a>`;
    }).join('') || '<p class="card empty">Crie um projeto para organizar um objetivo em tarefas.</p>'}</div>`;
}

function dailyCard(item, completed, manage = true, linked = false) {
  const id = escape(item.id);
  return `<article class="card mission">
    ${missionHeading(item, completed ? new Date() : null, manage ? editPencil('edit-daily', item.id, 'Editar diária') : '',
      completed ? '' : `<div class="row mission-actions">${linked ? '<a href="#sleep">Registrar sono</a>' :
        `<button class="primary" data-action="complete-daily" data-id="${id}">✓ Concluir</button>`}</div>`)}
  </article>`;
}

function dailiesPanel(state, collapsed, today, matches, order) {
  const done = new Set(state.missions.filter(item => item.completedAt).map(item => item.id));
  const dailies = (state.dailyMissions ?? []).map(item => ({
    item, completedAt: dailyCompleted(state, item.id, today, done),
  })).filter(matches);
  if (order) dailies.sort((a, b) => order(a.item, b.item));
  return `<details class="mission-group" data-group="daily"${collapsed.has('daily') ? '' : ' open'}>
    <summary><span>Diárias</span><small>${dailies.length}</small></summary>
    <div class="stack">
    ${dailies.map(({ item, completedAt }) => dailyCard(item, completedAt, true, sleepSettings(state).dailyId === item.id)).join('')}</div></details>`;
}

function recurringOccurrences(state, today) {
  return (state.recurringMissions ?? []).map(template => nextRecurringOccurrence(template, state.missions, today));
}

export function missions(state, mode = 'category', collapsed = new Set(), visibility = 'all', search = {}, sort = null) {
  const byTitle = (a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base', numeric: true });
  const dateKey = item => item.completedAt || item.due || item.createdAt || '';
  const order = sort && ((a, b) => (sort.descending ? -1 : 1) * (sort.mode === 'date'
    ? dateKey(a).localeCompare(dateKey(b)) || byTitle(a, b)
    : byTitle(a, b) || dateKey(b).localeCompare(dateKey(a))));
  const ordered = items => order ? [...items].sort(order) : items;
  const showOpen = visibility !== 'completed';
  const showCompleted = visibility !== 'open';
  const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
  const query = normalize((search.query ?? '').trim());
  const byName = item => normalize(item.name).includes(query);
  const matches = ({ item, completedAt }) => byName(item) && (completedAt ? showCompleted : showOpen);
  const visibleGroups = query ? new Set() : collapsed;
  const today = day();
  const recurring = recurringOccurrences(state, today).filter(byName);
  const pending = state.missions.filter(mission => !mission.completedAt && !mission.project && !mission.projectId && byName(mission));
  const upcoming = pending.filter(m => m.due && m.due >= today).sort((a, b) => a.due.localeCompare(b.due));
  const late = pending.filter(m => m.due && m.due < today).sort((a, b) => b.due.localeCompare(a.due));
  const noDeadline = pending.filter(m => !m.due);
  const completed = state.missions.filter(m => m.completedAt)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  const deadlineGroups = [
    ['upcoming', 'Próximos prazos', upcoming],
    ['late', 'Atrasadas', late],
    ['undated', 'Sem prazo', noDeadline],
  ];
  const ordinary = completed.filter(item => byName(item) && !item.sleep && !item.project && !item.projectId &&
    !item.id.startsWith('daily:') && !item.id.startsWith('random:') && !item.id.startsWith('recurring:'));
  const categoryItems = [
    ...(showOpen ? [...upcoming, ...late, ...noDeadline] : []),
    ...(showCompleted ? ordinary : []),
  ];
  const groups = mode === 'category'
    ? Object.entries(attributes).map(([key, attr]) =>
        [key, attr.name, categoryItems.filter(item => item.attrs.includes(key))])
    : [...(showOpen ? deadlineGroups : []), ...(showCompleted ? [['done', 'Concluídas', ordinary]] : [])];
  const filters = [
    ['planned', 'Planejadas'], ['daily', 'Diárias'], ['recurring', 'Recorrentes'], ['random', 'Aleatórias'],
  ];
  const completedGroup = (key, prefix) => showCompleted
    ? missionGroup(key, 'Concluídas', ordered(completed.filter(item => item.id.startsWith(prefix) && byName(item))), visibleGroups)
    : '';
  const randomDone = completed.some(item => item.id === randomMission(today).id);
  const specialized = {
    recurring: () => (showOpen ? Object.entries(recurrenceLabels).map(([pattern, label]) => {
      const items = recurring.filter(item => item.recurrence.pattern === pattern);
      return items.length ? missionGroup('recurring-' + pattern, label, ordered(items), visibleGroups) : '';
    }).filter(Boolean).join(divider) || '<p class="muted">Nenhuma recorrente encontrada.</p>' : '') +
      completedGroup('done-recurring', 'recurring:'),
    daily: () => (showOpen ? dailiesPanel(state, visibleGroups, today, matches, order) : '') +
      completedGroup('done-daily', 'daily:'),
    random: () => (showOpen && byName(completed.find(item => item.id === randomMission(today).id) ?? randomMission(today)) && (!randomDone || visibility === 'all') ? randomPanel(state, today) : '') +
      completedGroup('done-random', 'random:'),
  };
  const options = [['open', 'Abertas'], ['completed', 'Concluídas'], ['all', 'Todas']];
  const type = mode === 'category' || mode === 'deadline' ? 'planned' : mode;
  const create = {
    planned: ['new', 'Nova missão'], daily: ['new-daily', 'Nova diária'],
    recurring: ['new-recurring', 'Nova recorrente'],
  }[type];
  return `<div class="page-title mission-page-title">
    <div class="row mission-page-heading"><h1>Missões</h1><div class="mission-order">
      <div class="mission-segments" role="group" aria-label="Ordenação das missões">
        <button type="button" data-action="mission-order" data-id="name" aria-label="Ordem alfabética" aria-pressed="${sort?.mode !== 'date'}">A–Z</button>
        <button type="button" data-action="mission-order" data-id="date" aria-label="Ordem por data" aria-pressed="${sort?.mode === 'date'}">Data</button>
      </div>
      <button class="soft mission-order-direction" type="button" data-action="mission-direction" aria-label="${sort?.descending ? 'Ordem decrescente' : 'Ordem crescente'}" aria-pressed="${Boolean(sort?.descending)}"><span aria-hidden="true">A<br>a</span><span aria-hidden="true">${sort?.descending ? '↑' : '↓'}</span></button>
    </div></div>
    <div class="actions mission-page-actions">${type === 'planned' ? '<button class="soft" data-action="quick">Registro</button>' : ''}
    ${create ? `<button class="primary" data-action="${create[0]}">＋ ${create[1]}</button>` : ''}</div></div>
    <div class="mission-toolbar">
      <div class="mission-types" role="group" aria-label="Tipo de missão">
        ${filters.map(([key, label]) =>
          `<button data-action="mission-type" data-id="${key}" aria-pressed="${type === key}">${label}</button>`).join('')}
      </div>
      ${type === 'planned' ? `<div class="mission-sort" role="group" aria-label="Organizar planejadas">
        ${[['category', 'Por categoria'], ['deadline', 'Por prazo']].map(([key, label]) =>
          `<button class="pill" data-action="mission-view" data-id="${key}" aria-pressed="${mode === key}">${label}</button>`).join('')}
      </div>` : ''}
      <div class="mission-situation"><span>Missões</span><div class="mission-segments" role="group" aria-label="Situação das missões">
        ${options.map(([key, label]) =>
          `<button data-action="mission-visibility" data-id="${key}" aria-pressed="${visibility === key}">${label}</button>`).join('')}
      </div>
      </div>
      <div class="mission-tools"><div class="mission-search${search.open ? ' is-open' : ''}">
        <button class="soft" type="button" data-action="mission-search" aria-label="${search.open ? 'Fechar busca' : 'Buscar missões'}" aria-expanded="${Boolean(search.open)}" aria-controls="mission-search">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        </button>
        <input id="mission-search" type="search" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome"${search.open ? '' : ' inert'} value="${escape(search.query ?? '')}">
      </div>
      <button class="soft mission-examples-toggle" type="button" data-action="mission-examples" aria-label="Missões de exemplo" aria-expanded="false" aria-controls="mission-examples"><span aria-hidden="true">ⓘ</span><span class="mission-examples-label">Missões de exemplo</span></button></div>
    </div>
    <div id="mission-results">${Object.hasOwn(specialized, mode) ? specialized[mode]() :
      groups.filter(([, , items]) => !query || items.length)
        .map(([key, title, items]) => missionGroup(key, title, ordered(items), visibleGroups)).join(divider) ||
        '<p class="muted">Nenhuma missão encontrada.</p>'}</div>`;
}

function radar(values) {
  const keys = Object.keys(attributes);
  const max = Math.max(1, ...keys.map(key => values[key]));
  const context = keys.map(key => trackName(key) + ': ' + xp(values[key])).join(', ');
  const point = (i, radius) => {
    const angle = i * Math.PI / 3 - Math.PI / 2;
    return [150 + Math.cos(angle) * radius, 106 + Math.sin(angle) * radius];
  };
  const polygon = radius => keys.map((_, i) => point(i, radius).join(',')).join(' ');
  return `<svg class="radar" viewBox="0 0 300 212" role="img" aria-label="${context}">
    ${[18, 36, 54, 72].map(r => `<polygon points="${polygon(r)}" class="radar-grid"/>`).join('')}
    ${keys.map((key, i) => {
      const [x,y] = point(i, 72);
      const [lx,ly] = point(i, 96);
      const align = i === 0 || i === 3 ? 'middle' : i < 3 ? 'start' : 'end';
      return `<line x1="150" y1="106" x2="${x}" y2="${y}" class="radar-grid"/><text x="${lx}" y="${ly}" text-anchor="${align}" dominant-baseline="middle">${attributes[key].name}</text>`;
    }).join('')}
    <polygon points="${keys.map((key, i) => point(i, 72 * values[key] / max).join(',')).join(' ')}" class="radar-data"/>
    ${keys.map((key, i) => {
      const [x,y] = point(i, 72 * values[key] / max);
      return `<circle cx="${x}" cy="${y}" r="3" fill="${attributes[key].color}"/>`;
    }).join('')}</svg>`;
}

const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const firstOfMonth = date => new Date(date.getFullYear(), date.getMonth(), 1);

function periodBreakdown(completed, period, start, now) {
  const groups = new Map();
  const monthly = period === 'year';
  const weekly = period === 'all';
  const groupDate = monthly ? firstOfMonth : weekly ? monday : date => date;
  for (const mission of completed) {
    const key = day(groupDate(new Date(mission.completedAt)));
    const totals = groups.get(key) ?? { count: 0, xp: 0 };
    totals.count++;
    totals.xp += mission.xp;
    groups.set(key, totals);
  }
  if (start) {
    const end = day(groupDate(now));
    for (let date = start; day(date) <= end; date = monthly
      ? new Date(date.getFullYear(), date.getMonth() + 1, 1) : shift(date, 1)) {
      const key = day(date);
      if (!groups.has(key)) groups.set(key, { count: 0, xp: 0 });
    }
  }
  if (!groups.size) return '<p class="muted">Sem missões concluídas neste período.</p>';
  const max = Math.max(1, ...Array.from(groups.values(), row => row.xp));
  return `<ul class="list weekly-list">${[...groups.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([key, total]) => {
    const date = fromDay(key);
    const label = monthly ? monthLabel.format(date) : fullDate.format(date);
    return `<li><div class="row"><time datetime="${monthly ? key.slice(0, 7) : key}">${label}</time><span>${total.count} ${total.count === 1 ? 'missão' : 'missões'} · ${xp(total.xp)}</span></div>
      <progress aria-label="XP de ${label}" value="${total.xp}" max="${max}"></progress></li>`;
  }).join('')}</ul>`;
}

export function evolution(state, period, now = new Date()) {
  const start = periodStart(period, now);
  const end = shift(fromDay(day(now)), 1);
  const prior = state.missions.filter(m => m.completedAt && start && new Date(m.completedAt) < start);
  const selected = state.missions.filter(m => {
    if (!m.completedAt) return false;
    const date = new Date(m.completedAt);
    return !start || (date >= start && date < end);
  });
  const { completed, totals } = summarize(selected);
  const timeline = summarize(selected, prior);
  const assigned = Object.keys(attributes).reduce((sum, key) => sum + totals[key], 0);
  const periods = { week: 'Últimos 7 dias', month: 'Últimos 30 dias', year: 'Últimos 12 meses', all: 'Tudo' };
  const breakdownTitle = period === 'year' ? 'Por mês' : period === 'all' ? 'Por semana' : 'Por dia';
  return `<div class="page-title"><h1>Evolução</h1></div>
    <div class="filters" aria-label="Período">${Object.entries(periods).map(([key, label]) =>
      `<button class="pill" data-action="period" data-id="${key}" aria-pressed="${period === key}">${label}</button>`).join('')}</div>
    <div class="stat-grid"><article class="card"><span>XP no período</span><strong>${xp(totals.general)}</strong></article>
    <article class="card"><span>Missões concluídas</span><strong>${completed.length}</strong></article></div>
    <div class="charts">
      <section class="card chart"><h2>${breakdownTitle}</h2>${periodBreakdown(completed, period, start, now)}</section>
      <section class="card chart"><h2>Radar dos atributos</h2>${radar(totals)}</section>
    </div>
    <section class="card chart" aria-labelledby="attribute-evolution-title">
      <div class="distribution-header">
        <h2 id="attribute-evolution-title">Evolução por atributo</h2>
        <p class="muted distribution-note">A % mostra a fatia de cada atributo no total de XP dos atributos neste período.</p>
      </div>
      <ul class="list distribution">${Object.keys(attributes).map(key => {
      const to = progress(timeline.totals[key], key).level;
      const from = progress(timeline.totals[key] - totals[key], key).level;
      const share = assigned ? 100 * totals[key] / assigned : 0;
      return `<li style="--tone:${attributes[key].color}"><div class="row">${tag(key)}<span>${xp(totals[key])} · ${num.format(Math.round(share))}%</span></div>
        <progress aria-label="Distribuição de XP de ${trackName(key)}" max="100" value="${share}"></progress>
        <small class="muted">${from === to ? 'Nível ' + to : 'Nível ' + from + ' → ' + to}</small></li>`;
    }).join('')}</ul></section>
    <div class="charts histories">
      <section class="card chart"><h2>Histórico de missões</h2>
      ${completed.length ? `<ul class="list">${[...completed].reverse().map(m =>
        `<li><div class="row"><strong>${escape(m.name)}</strong><span class="xp">+${xp(m.xp)}</span></div><small class="muted">${full.format(new Date(m.completedAt))}</small></li>`).join('')}</ul>` :
        '<p class="muted">Sem missões concluídas neste período.</p>'}</section>
      <section class="card chart"><h2>Níveis e títulos conquistados</h2>
      ${timeline.levels.length ? `<ul class="list">${[...timeline.levels].reverse().map(l =>
        `<li><strong>${l.title}</strong><br><small class="muted">${trackName(l.key)} · Nv. ${l.level} · ${full.format(new Date(l.date))}</small></li>`).join('')}</ul>` :
        '<p class="muted">Sem níveis conquistados neste período.</p>'}</section>
    </div>`;
}

const durationLabel = minutes => Math.floor(minutes / 60) + 'h' +
  (minutes % 60 ? String(minutes % 60).padStart(2, '0') : '');

function sleepWheel(name, label, max, selected) {
  const format = value => String(value).padStart(2, '0');
  return `<div class="sleep-picker"><span id="wheel-label-${name}">${label}</span>
    <div class="sleep-wheel-frame">
      <div class="sleep-wheel" tabindex="0" role="spinbutton" aria-labelledby="wheel-label-${name}"
        aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${selected}" data-wheel="${name}">
        ${Array.from({ length: max + 1 }, (_, value) =>
          `<button type="button" tabindex="-1" aria-hidden="true" data-wheel-value="${value}"${value === selected ? ' class="selected"' : ''}>${format(value)}</button>`).join('')}
      </div>
    </div>
    <input type="hidden" name="${name}" value="${selected}">
  </div>`;
}

export function sleepView(state, filter, editDate, now = new Date()) {
  const today = day(now);
  const todayStart = fromDay(today);
  const records = new Map(state.missions.filter(item => item.sleep).map(item => [item.sleep.date, item]));
  const { goal, dailyId } = sleepSettings(state);
  const custom = filter.period === 'calendar';
  const start = custom ? new Date(filter.year, filter.month, 1)
    : shift(todayStart, filter.period === 'month' ? -29 : -6);
  const end = custom ? new Date(filter.year, filter.month + 1, 0) : todayStart;
  const dates = [];
  for (let date = start; date <= end && date <= todayStart; date = shift(date, 1)) dates.push(day(date));
  const selected = dates.map(date => records.get(date)).filter(Boolean);
  const average = selected.length ? Math.round(selected.reduce((sum, item) => sum + item.sleep.minutes, 0) / selected.length) : null;
  const chartMax = Math.max(goal, ...selected.map(item => item.sleep.minutes));
  const editing = records.get(editDate)?.sleep;
  const months = new Intl.DateTimeFormat('pt-BR', { month: 'long' });
  const earliest = Math.min(now.getFullYear() - 10, ...[...records.keys()].map(date => Number(date.slice(0, 4))));
  const years = Array.from({ length: now.getFullYear() - earliest + 1 }, (_, index) => now.getFullYear() - index);
  const periods = [['week', 'Últimos 7 dias'], ['month', 'Últimos 30 dias'], ['calendar', 'Escolher mês']];
  const choices = Object.entries(sleepMoods);
  const dailies = (state.dailyMissions ?? []).filter(item => item.attrs.includes('vitality'));
  return `<div class="page-title"><h1>Sono</h1></div>
    <section class="card chart"><h2>Registrar sono</h2>
      <p class="muted meta">Até 5h59: 5 XP · 6h–6h59: 8 XP · 7h–7h59: 10 XP · 8h ou mais: 15 XP</p>
      <form id="sleep-entry">
        <label>Data em que acordou<input id="sleep-date" name="date" type="date" max="${today}" value="${escape(editDate)}" required></label>
        <div class="form-grid sleep-wheels">
          ${sleepWheel('hours', 'Horas', 24, editing ? Math.floor(editing.minutes / 60) : 8)}
          ${sleepWheel('minutes', 'Minutos', 59, editing ? editing.minutes % 60 : 0)}
        </div>
        <label>Como acordei <small>(opcional)</small><select name="mood"><option value="">Sem registro</option>
        ${choices.map(([key, label]) => `<option value="${key}"${editing?.mood === key ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
        <p class="muted">Cada hora completa vale 1 XP em Vitalidade e 1 XP geral.</p>
        <button class="primary wide">${editing ? 'Atualizar registro' : 'Salvar registro'}</button>
      </form>
    </section>
    <section class="card chart sleep-panel"><h2>Acompanhamento</h2>
      <div class="filters" aria-label="Período de sono">${periods.map(([key,label]) =>
        `<button class="pill" data-action="sleep-period" data-id="${key}" aria-pressed="${filter.period === key}">${label}</button>`).join('')}</div>
      ${custom ? `<div class="form-grid sleep-calendar">
        <label>Mês<select id="sleep-month">${Array.from({length:12}, (_, index) =>
          `<option value="${index}"${index === filter.month ? ' selected' : ''}>${months.format(new Date(2020, index, 1))}</option>`).join('')}</select></label>
        <label>Ano<select id="sleep-year">${years.map(year =>
          `<option value="${year}"${year === filter.year ? ' selected' : ''}>${year}</option>`).join('')}</select></label>
      </div>` : ''}
      <div class="row"><strong>Média do período</strong><strong class="xp">${average === null ? '—' : durationLabel(average)}</strong></div>
      <p class="muted sleep-summary">${selected.length} ${selected.length === 1 ? 'noite registrada' : 'noites registradas'} · Meta ${durationLabel(goal)}</p>
      ${dates.length ? `<div class="sleep-chart" style="--columns:${dates.length};--goal:${100 * goal / chartMax}%"
        role="group" aria-label="Duração do sono por dia. A linha tracejada marca a meta.">
        <div class="sleep-goal-line" aria-hidden="true"></div>
        ${dates.map((date, index) => {
          const minutes = records.get(date)?.sleep.minutes;
          const label = fullDate.format(fromDay(date)) + ': ' + (minutes ? durationLabel(minutes) : 'sem registro');
          return `<div class="sleep-chart-day" role="img" aria-label="${label}" title="${label}">
            ${minutes ? `<span class="sleep-chart-bar" style="--fill:${100 * minutes / chartMax}%"></span>` : ''}
            ${dates.length <= 7 || index % 5 === 0 || index === dates.length - 1 ? `<small>${Number(date.slice(-2))}</small>` : ''}
          </div>`;
        }).join('')}
      </div>` : '<p class="muted">Sem dias neste período.</p>'}
      ${selected.length ? `<ul class="list">${[...selected].reverse().map(item => {
        const { date, minutes, mood } = item.sleep;
        return `<li class="row"><div><strong>${fullDate.format(fromDay(date))} · ${durationLabel(minutes)}</strong><br>
          <small>${mood ? sleepMoods[mood] + ' · ' : ''}+${xp(item.xp)}</small></div>
          <button class="soft danger sleep-trash" type="button" data-action="sleep-delete" data-id="${date}"
            aria-label="Excluir registro de ${fullDate.format(fromDay(date))}" title="Excluir registro"><span aria-hidden="true"></span></button></li>`;
      }).join('')}</ul>` : '<p class="muted">Sem registros neste período.</p>'}
    </section>
    <details class="card mission-group sleep-panel"><summary>Meta e diária vinculada</summary>
      <form id="sleep-settings">
        <div class="form-grid">
          <label>Horas da meta<input name="goalHours" type="number" min="0" max="24" step="1" value="${Math.floor(goal / 60)}" required></label>
          <label>Minutos da meta<input name="goalMinutes" type="number" min="0" max="59" step="1" value="${goal % 60}" required></label>
        </div>
        <label>Diária de sono<select name="dailyId"><option value="">Sem vínculo</option>${dailies.map(item =>
          `<option value="${escape(item.id)}"${dailyId === item.id ? ' selected' : ''}>${escape(item.name)}</option>`).join('')}</select></label>
        <p class="muted">Ao alcançar a meta, a diária vinculada é marcada como concluída. O XP vem do registro de sono.</p>
        <button class="soft wide">Salvar preferências</button>
      </form>
    </details>`;
}

const journalWeekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' });
const journalDateShort = new Intl.DateTimeFormat('pt-BR', { month: 'short' });

function recentJournal(state, marker, limit) {
  const markers = journalMarkerNames(state);
  const matching = Object.entries(state.journal ?? {})
    .filter(([, entry]) => !marker || entry.markers?.includes(marker))
    .sort(([a], [b]) => b.localeCompare(a));
  const entries = matching.slice(0, limit);
  return `<section class="card journal-recent">
    <h2>Registros recentes</h2>
    ${markers.length ? `<label>Marcador<select id="journal-marker-filter">
      <option value="">Todos os marcadores</option>
      ${markers.map(name => `<option value="${escape(name)}"${marker === name ? ' selected' : ''}>${escape(name)}</option>`).join('')}
    </select></label>` : ''}
    ${entries.length ? `<ul class="list journal-entries">${entries.map(([date, entry]) => {
      const local = fromDay(date);
      const label = local.getDate() + '/' + journalDateShort.format(local).replace('.', '');
      const weekday = journalWeekday.format(local).split('-')[0];
      return `<li class="journal-entry" tabindex="-1">
        <div class="journal-entry-head"><time datetime="${date}" title="${fullDate.format(local)}">${label}</time>
        <span class="journal-weekday-label">- ${weekday[0].toUpperCase() + weekday.slice(1)}</span>
        ${entry.emotions.length ? '<span aria-hidden="true">-</span>' : ''}
        ${entry.emotions.map(key => `<span class="journal-emotion" style="--tone:${journalEmotions[key].color}">${journalEmotions[key].label}</span>`).join('')}</div>
        ${entry.markers?.length ? `<div class="tags journal-entry-markers">${entry.markers.map(name => `<span class="tag">${escape(name)}</span>`).join('')}</div>` : ''}
        ${entry.text ? `<p class="journal-entry-text">${escape(entry.text)}</p>` : ''}
      </li>`;
    }).join('')}</ul>` : '<p class="muted">Nenhum registro para mostrar.</p>'}
    ${matching.length > entries.length ? '<button class="soft wide" data-action="journal-more">Mostrar mais</button>' : ''}
  </section>`;
}

const photoDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', weekday: 'long' });
const photoIcon = `<svg class="journal-photo-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1"/><path d="m3 17 5-4 4 3 4-5 5 5"/></svg>`;

function journalPhotos(state, month) {
  const days = Object.entries(state.journal ?? {}).filter(([date, entry]) => date.startsWith(month + '-') && entry.photoId)
    .sort(([a], [b]) => b.localeCompare(a));
  if (!days.length) return '<p class="muted">Nenhuma foto neste mês.</p>';
  return `<div class="journal-carousel" aria-label="Fotos do mês">${days.map(([date, entry]) =>
    `<button class="journal-photo-card soft" data-action="journal-day" data-id="${date}">
      <span>${photoDate.format(fromDay(date))}</span>
      <img data-photo-id="${escape(entry.photoId)}" alt="" decoding="async">
    </button>`).join('')}</div>`;
}

export function plannedJournalActivities(state, today = day()) {
  return [...state.missions, ...recurringOccurrences(state, today)]
    .filter(item => !item.completedAt && !item.project && item.due && item.due >= today);
}

export function journalView(state, filter, now = new Date()) {
  const { month, category, subcategory, showXp = false, showLegend = false, showPhotos = false, showPending = false, showDone = true, showRecords = true, showEmotions = true, customize = false, emotion = '', marker = '', recentLimit = 7 } = filter;
  const highlight = showEmotions && showLegend && !showPhotos && Object.hasOwn(journalEmotions, emotion) && !journalEmotions[emotion].retired ? emotion : "";
  const first = fromDay(month + '-01');
  const monthName = monthLabel.format(first);
  const monthEnd = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const daily = journalActivity(state.missions, category, subcategory);
  const pendingByDate = new Map();
  const today = day(now);
  if (showPending && !showPhotos) {
    for (const item of plannedJournalActivities(state, today)) {
      if ((category && !item.attrs.includes(category)) ||
          (subcategory && item.subcategories?.[category] !== subcategory)) continue;
      pendingByDate.set(item.due, (pendingByDate.get(item.due) ?? 0) + 1);
    }
  }
  const subcategories = category ? [...new Set([
    ...(state.subcategories?.[category] ?? []),
    ...state.missions.map(item => item.subcategories?.[category]).filter(Boolean),
  ])].sort((a, b) => a.localeCompare(b, 'pt-BR')) : [];
  const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  return `<div class="page-title"><h1>Diário</h1></div>
    <section class="card journal-panel" aria-labelledby="journal-month-title">
      <div class="row journal-nav">
        <button class="soft" data-action="journal-month" data-id="-1" aria-label="Mês anterior">‹</button>
        <h2 id="journal-month-title">${monthName}</h2>
        <button class="soft" data-action="journal-month" data-id="1" aria-label="Mês seguinte">›</button>
      </div>
      <label class="journal-view-switch">
        <input id="journal-show-photos" type="checkbox" role="switch" aria-label="Visualização de fotos"${showPhotos ? ' checked' : ''}>
        <span aria-hidden="true">Resumo</span><span aria-hidden="true">Fotos</span>
      </label>
      <div class="form-grid journal-filters"${showPhotos ? " hidden" : ""}>
        <label>Categoria<select id="journal-category">
          <option value="">Todas as categorias</option>
          ${Object.entries(attributes).map(([key, item]) =>
            `<option value="${key}"${category === key ? ' selected' : ''}>${item.name}</option>`).join('')}
        </select></label>
        <label>Subcategoria<select id="journal-subcategory"${subcategories.length ? '' : ' disabled'}>
          <option value="">Todas as subcategorias</option>
          ${subcategories.map(label => `<option value="${escape(label)}"${subcategory === label ? ' selected' : ''}>${escape(label)}</option>`).join('')}
        </select></label>
      </div>
      <button class="soft journal-customize" type="button" data-action="journal-customize" aria-pressed="${customize}" aria-controls="journal-customization"${showPhotos ? ' hidden' : ''}>Personalização</button>
      <div class="row journal-tools" id="journal-customization"${showPhotos || !customize ? ' hidden' : ''}>
        ${[
          ['journal-show-done', 'Missões Feitas', showDone],
          ['journal-show-pending', 'Missões Pendentes', showPending],
          ['journal-show-records', 'Registros', showRecords],
          ['journal-show-xp', 'XP', showXp],
          ['journal-show-emotions', 'Emoções', showEmotions],
          ['journal-show-legend', 'Legenda', showLegend],
        ].map(([id, label, enabled]) => `<label class="display-toggle"><input id="${id}" type="checkbox" role="switch"${enabled ? ' checked' : ''}>
          <span class="switch-track" aria-hidden="true"></span>${label}</label>`).join('')}
      </div>
      ${showLegend && !showPhotos ? `<div class="tags journal-legend" aria-label="Cores das emoções">${Object.entries(journalEmotions).filter(([, item]) => !item.retired).map(([key, { label, color }]) =>
        `<button class="soft journal-emotion" type="button" data-action="journal-emotion" data-id="${key}" aria-pressed="${highlight === key}" style="--tone:${color}">
          <span class="emotion-swatch" aria-hidden="true"></span>${label}
        </button>`).join('')}</div>` : ''}
      ${showPhotos ? journalPhotos(state, month) : `<div class="journal-grid">
        ${weekdays.map(label => `<span class="journal-weekday">${label}</span>`).join('')}
        ${'<span aria-hidden="true"></span>'.repeat(offset)}
        ${Array.from({ length: monthEnd }, (_, index) => {
          const number = index + 1;
          const date = month + '-' + String(number).padStart(2, '0');
          const total = daily.get(date) ?? { count: 0, xp: 0 };
          const entry = state.journal?.[date];
          const emotions = (entry?.emotions ?? []).map(key => journalEmotions[key]);
          const mood = emotions.map(item => item.label).join(' e ');
          const keys = showEmotions ? entry?.emotions ?? [] : [];
          const pending = pendingByDate.get(date) ?? 0;
          const matches = highlight && keys.includes(highlight);
          const strength = key => !highlight ? '35%' : key === highlight ? '60%' : '10%';
          const [one, two = one] = keys;
          const style = one ? ` style="--emotion-one:${journalEmotions[one].color};--emotion-two:${journalEmotions[two].color};--emotion-one-strength:${strength(one)};--emotion-two-strength:${strength(two)};--emotion-border:${matches ? journalEmotions[highlight].color : highlight ? '#344362' : journalEmotions[one].color}"` : '';
          const label = fullDate.format(fromDay(date)) + (showDone ? ', ' + total.count + ' atividades' : '') + (showXp ? ', ' + xp(total.xp) : '') +
            (mood ? ', ' + mood : '') + (entry?.text ? ', com anotação' : entry ? ', com registro' : '') + (entry?.photoId ? ', com foto' : '') + (pending ? ', ' + pending + ' pendentes' : '');
          const mark = entry && showRecords ? '<span class="journal-note-mark" aria-hidden="true">*</span>' : '';
          return `<button class="journal-day${keys.length ? ' journal-colored' : ''}${matches ? ' journal-highlight' : ''}" data-action="journal-day"
            data-id="${date}" aria-label="${label}"${date === day(now) ? ' aria-current="date"' : ''}${style}>
            <span class="journal-date">${mark}${number}${mark}</span>
            ${entry?.photoId && showRecords ? photoIcon : ""}
            ${pending ? `<small class="journal-pending"><span aria-hidden="true">◷</span> ${num.format(pending)}</small>` : ''}
            ${showDone && total.count ? `<strong class="journal-count"><span aria-hidden="true">✓</span> ${num.format(total.count)}</strong>` : ''}
            ${showXp && total.xp ? `<small class="journal-xp">${xp(total.xp)}</small>` : ''}
          </button>`;
        }).join('')}
      </div>`}
    </section>
    ${recentJournal(state, marker, recentLimit)}`;
}
