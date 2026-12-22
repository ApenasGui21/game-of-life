import { attributes } from './config.js';
import { goalProgress, dailyCompleted, dailyEntryId, journalActivity, journalBadgesByDay, visibleJournalBadges, journalMarkerNames, journalEmotionOptions, sleepMoods, sleepSettings, projectReady, nextProjectTask, pinnedProjectTasks, nextRecurringOccurrence, recurrenceLabels, randomMission, day, fromDay, monday, periodStart, progress, shift, summarize, missionHistoryKey, trackName, unlockedTitles } from './model.js';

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
function missionTags(item) {
  return item.attrs.map(key => tag(key, item.subcategories?.[key])).join('');
}
function auraTone(item) {
  return attributes[item.attrs?.[0]]?.color ?? '#bfa8f5';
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
    <div class="tags">${missionTags(mission)}</div>
    ${mission.description ? `<p class="description muted">${escape(mission.description)}</p>` : ''}
    ${completedAt && repetitions === 1 && mission.completionNote ? `<p class="description muted mission-completion-note">${escape(mission.completionNote)}</p>` : ''}
    ${actions}
    </div><div class="mission-reward${completedAt ? ' mission-reward-done' : ''}">
      <strong class="xp">+${xp(mission.xp)}</strong>
      ${date ? `<small>${date}</small>` : ''}
      ${editor}
    </div></div>`;
}

function missionPin(mission) {
  if (mission.completedAt) return '';
  const action = mission.seriesId ? 'pin-recurring' : 'pin-mission';
  const label = mission.pinned ? 'Desafixar' : 'Fixar';
  return `<button class="soft recurring-pin" type="button" data-action="${action}" data-id="${escape(mission.seriesId ?? mission.id)}" aria-pressed="${Boolean(mission.pinned)}" title="${label} no Perfil">${mission.pinned ? '★' : '☆'} ${label}</button>`;
}

function missionCard(mission, ready = true, repetitions = 1, secondary = '') {
  if (mission.goal) return quantitativeCard(mission);
  if (mission.dailyTemplate) return dailyCard(mission, false, true, mission.linkedSleep);
  const done = Boolean(mission.completedAt);
  const id = escape(mission.id);
  const meta = [
    mission.id.startsWith('recurring:') ? 'Recorrente' : mission.id.startsWith('daily:') ? 'Diária' : mission.id.startsWith('random:') ? 'Aleatória'
      : mission.quick ? 'Registro' : mission.project ? 'Bônus do projeto'
      : mission.projectId ? 'Tarefa do projeto' : '',
    mission.recurrence && mission.recurrence.pattern !== 'daily' ? recurrenceLabels[mission.recurrence.pattern] : '',
  ].filter(Boolean);
  const editor = mission.seriesId ? editPencil('edit-recurring', mission.seriesId, 'Editar série')
    : mission.sleep ? editPencil('edit-sleep', mission.sleep.date, 'Editar registro de sono')
    : mission.id.startsWith('goal:') ? '' : editPencil('edit', mission.id);
  const complete = mission.linkedSleep ? '<a href="#sleep">Registrar sono</a>' : mission.seriesId
    ? `<button class="primary" data-action="complete-recurring" data-id="${id}">✓ Concluir</button>`
    : `<button class="primary" data-action="complete" data-id="${id}"${!ready || mission.waitingForTasks ? ' disabled' : ''}>${mission.project ? 'Concluir projeto' : '✓ Concluir'}</button>`;
  return `<article class="card mission mission-aura" style="--mission-accent:${auraTone(mission)}">
    ${missionHeading(mission, mission.completedAt, editor + missionPin(mission) + (done ? '' : secondary),
      (meta.length ? `<p class="meta">${meta.join(' · ')}</p>` : '') +
      (mission.miniMissions?.length ? `<ul class="mini-missions" aria-label="Mini missões">${mission.miniMissions.map(item =>
        `<li><label><input type="checkbox" data-mini-id="${escape(item.id)}" data-parent-id="${id}"${done || item.done ? ' checked' : ''}${done ? ' disabled' : ''}>
          <span>${escape(item.title)}</span></label></li>`).join('')}</ul>` : '') +
      (done ? '' : `<div class="row mission-actions">${complete}</div>`), repetitions)}
  </article>`;
}
export function fixedList(templates, category) {
  return templates.filter(item => item.attrs.includes(category)).map(item =>
    `<article class="card mission quick-card mission-aura" style="--mission-accent:${auraTone(item)}"><div class="row"><h3>${escape(item.name)}</h3><button type="button" class="soft mission-pencil" data-edit-template="${escape(item.id)}" aria-label="Editar missão fixa">✎</button></div>
      <div class="quick-card-meta">${missionTags(item)}<strong class="meta">+${xp(item.xp)}</strong></div>
      <button class="primary wide" data-template="${escape(item.id)}">Concluir</button>
    </article>`).join('') || '<p class="muted">Nenhuma missão fixa nesta categoria.</p>';
}

function photoFrame(photo, preview) {
  return photo ? `<div class="profile-photo-layer" aria-hidden="true">
    <img alt=""${preview ? '' : ` data-photo-id="${escape(photo.photoId)}"`} class="${photo.rotation % 180 ? 'is-turned' : ''}"
      style="--zoom:${photo.zoom};--rotation:${photo.rotation}deg;--photo-x:${photo.x}%;--photo-y:${photo.y}%">
  </div>` : '';
}

export function profileHeading(player, level, photo, preview = false) {
  const image = photoFrame(photo, preview);
  return `<div class="row profile-heading${photo ? ' has-photo' : ''}">
    ${image}
    <div class="profile-identity"><p class="eyebrow"><span>PERFIL DO JOGADOR</span></p>
    <h1${preview ? '' : ' id="player-title"'}><span>${escape(player)}</span></h1></div>
    <span class="level-orb" aria-label="Nível ${level}">${level}<small>NÍVEL</small></span>
  </div>`;
}

function goalAmount(value, unit) {
  if (unit === 'count') return num.format(value);
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return hours ? `${hours} h${minutes ? ` ${minutes} min` : ''}` : `${minutes} min`;
}

function quantitativeCard(mission) {
  const goal = mission.goal;
  const now = new Date();
  const { start, end, value, key } = goalProgress(goal, now);
  const done = value >= goal.target;
  const history = Object.entries(goal.history ?? {}).filter(([id]) => id !== key)
    .sort(([, a], [, b]) => b.start.localeCompare(a.start));
  const range = (first, last) => short.format(fromDay(first)) + ' – ' + short.format(fromDay(last));
  return `<article class="card goal-card mission-aura${done ? ' goal-achieved' : ''}" style="--mission-accent:${auraTone(goal)}">
    <div class="goal-card-header">
      <div class="goal-card-title">
        <h2>${escape(goal.name)}</h2>
        ${goal.attrs?.length ? `<div class="tags">${missionTags(goal)}</div>` : ''}
      </div>
      <div class="goal-card-tools">
        <div class="goal-card-edit-row">
          <div class="goal-card-meta">
            ${goal.xp && !goal.noReward ? '<strong class="xp">+' + xp(goal.xp) + '</strong>' : ''}
            <small class="muted">${range(start, end)}</small>
          </div>
          ${editPencil('edit-recurring', goal.id, 'Editar recorrente')}
        </div>
        <div class="goal-card-options">${done ? '' : missionPin(mission)}</div>
      </div>
    </div>
    <div class="goal-progress-row">
      <form class="goal-progress-form" data-goal-id="${escape(goal.id)}" data-goal-window="${key}" data-amount-unit="${goal.unit}">
        <label class="goal-amount-field">
          <input name="amount" type="text" inputmode="${goal.unit === 'time' ? 'decimal' : 'numeric'}"
            aria-label="${goal.unit === 'time' ? 'Quantidade em horas' : 'Quantidade'}" required value="${goal.unit === 'time' ? '0,5' : '1'}">
        </label>
        <button type="submit" class="primary" value="add" aria-label="Adicionar progresso" title="Adicionar progresso">+</button>
        <button type="submit" class="primary" value="subtract" aria-label="Subtrair progresso" title="Subtrair progresso"${value ? '' : ' disabled'}>−</button>
      </form>
      <div class="goal-progress-track">
        <div class="row goal-progress-label"><strong>${goalAmount(value, goal.unit)} de ${goalAmount(goal.target, goal.unit)}${goal.unit === 'count' ? ' vezes' : ''}</strong>
          ${done ? '<span>✓ Objetivo atingido</span>' : ''}</div>
        <progress aria-label="Progresso da recorrente" max="${goal.target}" value="${Math.min(value, goal.target)}"></progress>
      </div>
    </div>
    ${history.length ? `<details class="goal-history"><summary>Histórico</summary><ul class="list">${history.map(([, entry]) =>
      `<li class="row"><span>${range(entry.start, entry.end)} · ${({ week: 'Semana', month: 'Mês', day: 'Dia', fortnight: 'Quinzena' })[entry.period]}</span><strong>${goalAmount(entry.value, entry.unit)} / ${goalAmount(entry.target, entry.unit)}</strong></li>`).join('')}</ul></details>` : ''}
  </article>`;
}

export function status(state, showDescriptions = false, collapsed = new Set()) {
  const { completed, totals } = summarize(state.missions);
  const general = progress(totals.general, 'general');
  const favorite = unlockedTitles(totals).find(item => item.id === state.favoriteTitle);
  const favoriteMission = completed.find(item => item.id === state.favoriteMission);
  return `<section class="hero card" aria-labelledby="player-title">
    ${profileHeading(state.player, general.level, state.profilePhoto)}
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
      <span class="symbol" aria-hidden="true">${attr.icon}</span>
      <div class="profile-attribute-body">
        <div class="row profile-attribute-heading"><h3>${attr.name}</h3><span class="level-chip">Nv. ${p.level}</span></div>
        <p class="attribute-rank">${p.title}</p>
        <p class="attribute-description"${showDescriptions ? '' : ' hidden'}>${attr.description}</p>
        ${bar(p, key)}
      </div>
    </article>`;
  }).join('')}</div>
  ${divider}
  ${missionsToday(state, collapsed)}
  ${divider}
  ${completedToday(state, completed)}
  ${recentlyCompleted(completed)}`;
}

function completedToday(state, completed, today = day()) {
  const entries = completed.filter(item => (item.sleep?.date ?? day(new Date(item.completedAt))) === today).reverse();
  const ids = new Set(entries.map(item => item.id));
  const linked = [...(state.dailyMissions ?? []), ...(state.recurringMissions ?? [])].find(item => item.id === sleepSettings(state).dailyId);
  if (linked && !ids.has(dailyEntryId(linked.id, today)) && dailyCompleted(state, linked.id, today, ids)) {
    entries.push({ name: linked.name, xp: 0 });
  }
  return `<section aria-labelledby="profile-completed-title">
    <h2 id="profile-completed-title" class="section-title">Missões feitas hoje <small class="profile-group-count">${num.format(entries.length)}</small></h2>
    ${completedList(entries, linked) || '<p class="card empty">Nenhuma missão feita hoje.</p>'}
  </section>`;
}

function recentlyCompleted(completed, today = day()) {
  const first = day(shift(fromDay(today), -3));
  const entries = [...completed].reverse().filter(item => {
    const date = item.sleep?.date ?? day(new Date(item.completedAt));
    return date >= first && date < today;
  });
  return `<section aria-labelledby="profile-recent-title">
    <h2 id="profile-recent-title" class="section-title">Missões feitas nos últimos 3 dias <small class="profile-group-count">${num.format(entries.length)}</small></h2>
    ${completedList(entries, null, true) || '<p class="card empty">Nenhuma missão feita nos três dias anteriores.</p>'}
  </section>`;
}

function completedList(entries, linked, showDate = false) {
  if (!entries.length) return '';
  return `<ul class="list card">${entries.map(item =>
    `<li class="row"><span><span class="mission-done-mark" aria-hidden="true">✓</span> ${escape(item.name)}
      ${showDate ? `<br><small class="muted">${short.format(fromDay(item.sleep?.date ?? day(new Date(item.completedAt))))}</small>` : ''}</span>
      <div class="actions profile-completed-actions">
      ${item.xp ? `<strong class="xp">+${xp(item.xp)}</strong>` : ''}
      <div class="completed-mission-buttons">${item.sleep ? editPencil('edit-sleep', item.sleep.date, 'Editar registro de sono')
        : item.id?.startsWith('goal:') ? '' : item.id ? editPencil('edit', item.id) : editPencil(linked.recurrence ? 'edit-recurring' : 'edit-daily', linked.id, 'Editar diária vinculada')}
      </div>
      </div></li>`).join('')}</ul>`;
}

const collapseGroupButton = '<button class="soft collapse-group" type="button" data-action="collapse-group" aria-label="Recolher grupo" title="Recolher grupo"><span aria-hidden="true">⬆</span></button>';

function profileGroup(key, title, content, collapsed, count) {
  const group = 'profile-' + key;
  return `<details class="mission-group" data-group="${group}"${collapsed.has(group) ? '' : ' open'}>
    <summary><span>${title}</span><small class="profile-group-count">${num.format(count)}</small></summary>
    <div class="stack">${content}${collapseGroupButton}</div>
  </details>`;
}

function missionsToday(state, collapsed, today = day()) {
  const done = new Set(state.missions.filter(item => item.completedAt).map(item => item.id));
  const dailies = state.dailyMissions ?? [];
  const recurring = recurringOccurrences(state, today);
  const random = randomMission(today);
  const savedRandom = state.missions.find(item => item.id === random.id);
  const randomPinned = !savedRandom && state.pinnedRandomId === random.id;
  const isPinned = item => item.pinned && !item.completedAt &&
    (!item.goal || goalProgress(item.goal, fromDay(today)).value < item.goal.target);
  const pinned = [...recurring, ...state.missions.filter(item => item.id !== random.id)].filter(isPinned);
  const unpinned = recurring.filter(item => !isPinned(item));
  const daily = unpinned.filter(item => item.recurrence.pattern === 'daily' && item.due === today);
  const dated = [...state.missions.filter(item => !isPinned(item)), ...unpinned.filter(item => item.recurrence.pattern !== 'daily')];
  const due = dated.filter(item => item.due === today);
  const limit = day(shift(fromDay(today), 5));
  const upcoming = dated.filter(item => !item.completedAt && item.due > today &&
      (item.due <= limit || item.pinned || item.goal))
    .sort((a, b) => a.due.localeCompare(b.due));
  const cards = items => [...items].sort(pinnedFirst).map(item => missionCard(item, !item.project || projectReady(state.missions, item.id))).join('');
  return [
    pinned.length || randomPinned ? profileGroup('pinned', 'Fixadas', cards(pinned) + (randomPinned ? randomPanel(state, today) : ''), collapsed, pinned.length + Number(randomPinned)) : '',
    randomPinned ? '' : profileGroup('random', 'Aleatória', randomPanel(state, today), collapsed, 1),
    daily.length || dailies.length ? profileGroup('daily', 'Diárias', cards(daily) + dailies.map(item =>
      dailyCard(item, dailyCompleted(state, item.id, today, done), false, sleepSettings(state).dailyId === item.id)).join(''), collapsed, daily.length + dailies.length) : '',
    due.length ? profileGroup('due', 'Prazo para hoje', cards(due), collapsed, due.length) : '',
    profileGroup('upcoming', upcoming.some(item => item.due > limit) ? 'Próximas missões' : 'Prazo nos próximos 5 dias', cards(upcoming) ||
      '<p class="muted">Nenhuma missão com prazo nos próximos cinco dias.</p>', collapsed, upcoming.length),
  ].join('');
}

function randomPanel(state, today = day()) {
  const dailyMission = randomMission(today);
  const completed = state.missions.find(item => item.id === dailyMission.id && item.completedAt);
  const mission = completed ?? { ...dailyMission, pinned: state.pinnedRandomId === dailyMission.id };
  return `<section class="card random-card mission-aura" style="--mission-accent:${auraTone(mission)}" aria-label="Missão aleatória">
    <p class="meta">Missão aleatória</p>
    ${missionHeading(mission, mission.completedAt, (completed ? editPencil('edit', mission.id) : '') + missionPin(mission))}
    ${completed ? '' : `<div class="row mission-actions"><button class="primary" data-action="complete-random" data-id="${mission.id}">✓ Concluir</button></div>`}
  </section>`;
}

function missionGroup(key, title, items, collapsed) {
  const tone = attributes[key]?.color;
  const grouped = new Map();
  for (const item of items) {
    const identity = item.completedAt && !item.project && !item.projectId ? missionHistoryKey(item) : item;
    const group = grouped.get(identity);
    if (group) group.count++;
    else grouped.set(identity, { item, count: 1 });
  }
  return `<details class="mission-group" data-group="${key}"${tone ? ` style="--group-tone:${tone}"` : ''}${collapsed.has(key) ? '' : ' open'}>
    <summary><span>${title}</span><small>${items.length}</small></summary>
    ${items.length ? `<div class="stack">${[...grouped.values()].map(({ item, count }) => missionCard(item, true, count)).join('')}${collapseGroupButton}</div>` : ''}
  </details>`;
}

function nextActionMarkup(tasks, fallback) {
  const actions = tasks.length ? tasks : fallback ? [fallback] : [];
  return actions.length ? `<div class="project-next"><small>Próxima ação</small>
    <ul>${actions.map(task => `<li><span aria-hidden="true">→</span> <strong>${escape(task.name)}</strong></li>`).join('')}</ul></div>` : '';
}

function missionOrder(sort) {
  const byTitle = (a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base', numeric: true });
  const dateKey = item => item.due || item.completedAt || item.createdAt || '';
  return sort && ((a, b) => (sort.mode === 'date' ? Number(!a.due) - Number(!b.due) : 0) || (sort.descending ? -1 : 1) * (sort.mode === 'date'
    ? dateKey(a).localeCompare(dateKey(b)) || byTitle(a, b)
    : byTitle(a, b) || dateKey(b).localeCompare(dateKey(a))));
}

function sortControls(sort) {
  return `<div class="mission-order">
      <div class="mission-segments" role="group" aria-label="Ordenação">
        <button type="button" data-action="mission-order" data-id="name" aria-label="Ordem alfabética" aria-pressed="${sort?.mode !== 'date'}">A–Z</button>
        <button type="button" data-action="mission-order" data-id="date" aria-label="Ordem por data" aria-pressed="${sort?.mode === 'date'}">Data</button>
      </div>
      <button class="soft mission-order-direction" type="button" data-action="mission-direction" aria-label="${sort?.descending ? 'Ordem decrescente' : 'Ordem crescente'}" aria-pressed="${Boolean(sort?.descending)}"><span class="mission-order-letters" aria-hidden="true"><span>A</span><span>a</span></span><span aria-hidden="true">↓</span></button>
    </div>`;
}

export function projectsView(state, selected = '', attribute = '', collapsed = new Set(), sort = null) {
  const projects = state.missions.filter(item => item.project);
  const project = selected && projects.find(item => encodeURIComponent(item.id) === selected);
  if (project) {
    const tasks = state.missions.filter(item => item.projectId === project.id);
    const done = tasks.filter(item => item.completedAt).length;
    const pinned = pinnedProjectTasks(project, tasks);
    const pinnedIds = new Set(pinned.map(task => task.id));
    const order = missionOrder(sort);
    const grouped = new Map();
    for (const task of tasks) {
      if (attribute && !task.attrs.includes(attribute)) continue;
      const group = pinnedIds.has(task.id) ? null : task.projectGroup || '';
      if (!grouped.has(group)) grouped.set(group, []);
      grouped.get(group).push(task);
    }
    const sections = [...grouped].filter(([key]) => key !== null).sort(([a], [b]) => a.localeCompare(b, 'pt-BR'));
    if (grouped.has(null)) sections.unshift([null, grouped.get(null)]);
    return `<div class="page-title"><a class="project-back soft" href="#projects"><span aria-hidden="true">←</span> Todos os projetos</a><h1>${escape(project.name)}</h1></div>
      <section class="card project-card mission-aura" style="--mission-accent:${auraTone(project)}">
        <div class="row"><strong>${done} de ${tasks.length} tarefas concluídas</strong><span class="xp">Bônus +${xp(project.xp)}</span></div>
        <progress aria-label="Progresso das tarefas" value="${done}" max="${tasks.length || 1}"></progress>
        ${nextActionMarkup(pinned, nextProjectTask(project, tasks))}
        ${project.description ? `<p class="description muted">${escape(project.description)}</p>` : ''}
        <div class="tags">${missionTags(project)}</div>
        ${project.due ? `<p class="meta">Prazo ${short.format(fromDay(project.due))}</p>` : ''}
        ${project.completedAt ? '<p class="muted">✓ Projeto concluído</p>' : ''}
        <div class="actions">
          ${project.completedAt ? '' : `<button class="primary" data-action="complete"
            data-id="${escape(project.id)}">Concluir projeto</button>`}
          <div class="completed-mission-buttons">${editPencil('edit', project.id, 'Editar projeto')}${missionPin(project)}</div>
        </div>
      </section>
      <div class="row section-title"><h2>Tarefas do projeto</h2>
        ${project.completedAt ? '' : `<button class="soft" data-action="new-task" data-id="${escape(project.id)}">＋ Nova tarefa</button>`}</div>
      <div class="project-toolbar"><div class="actions project-filters" role="group" aria-label="Filtrar tarefas por atributo">
        ${Object.entries(attributes).map(([key, { name, icon, color }]) =>
          `<button class="soft" data-action="project-filter" data-id="${key}" aria-pressed="${key === attribute}" aria-label="${name}" title="${name}" style="--tone:${color}">${icon}</button>`).join('')}
      </div>${sortControls(sort)}</div>
      ${sections.length ? sections.map(([group, groupTasks]) => {
        const key = 'project:' + JSON.stringify([project.id, group]);
        return `<details class="project-group" data-group="${escape(key)}"${collapsed.has(key) ? '' : ' open'}>
        <summary>${group === null ? 'Fixados' : group ? escape(group) : 'Sem grupo'}</summary>
        <div class="stack">
        ${(order ? [...groupTasks].sort(order) : groupTasks).map(task =>
          missionCard({ ...task, pinned: pinnedIds.has(task.id) })).join('')}${collapseGroupButton}</div></details>`;
      }).join('') : '<p class="muted">Nenhuma tarefa encontrada.</p>'}`;
  }
  return `<div class="page-title row"><h1>Projetos</h1><button class="primary" data-action="new-project">＋ Novo projeto</button></div>
    <div class="stack">${[...projects].sort((a, b) => Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt))).map(item => {
      const tasks = state.missions.filter(task => task.projectId === item.id);
      const done = tasks.filter(task => task.completedAt).length;
      const pinned = pinnedProjectTasks(item, tasks);
      return `<a class="card project-tile mission-aura" style="--mission-accent:${auraTone(item)}" href="#projects/${escape(encodeURIComponent(item.id))}">
        <div class="row"><span class="project-state">${item.completedAt ? 'Concluído' : 'Em andamento'}</span><span aria-hidden="true">›</span></div>
        <h2>${escape(item.name)}</h2>
        ${item.description ? `<p class="description muted">${escape(item.description)}</p>` : ''}
        ${nextActionMarkup(pinned, nextProjectTask(item, tasks))}
        <progress aria-label="Tarefas concluídas" value="${done}" max="${tasks.length || 1}"></progress>
        <div class="row"><small>${done} de ${tasks.length} tarefas</small><strong class="xp">Bônus +${xp(item.xp)}</strong></div>
      </a>`;
    }).join('') || '<p class="card empty">Crie um projeto para organizar um objetivo em tarefas.</p>'}</div>`;
}

function dailyCard(item, completed, manage = true, linked = false) {
  const id = escape(item.id);
  return `<article class="card mission mission-aura" style="--mission-accent:${auraTone(item)}">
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
    ${dailies.map(({ item, completedAt }) => dailyCard(item, completedAt, true, sleepSettings(state).dailyId === item.id)).join('')}${dailies.length ? collapseGroupButton : ''}</div></details>`;
}

const pinnedFirst = (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));

function recurringOccurrences(state, today) {
  return (state.recurringMissions ?? []).map(template => {
    const item = nextRecurringOccurrence(template, state.missions, today);
    if (template.recurrence.pattern === 'daily' && !template.quantity) {
      if (dailyCompleted(state, template.id, item.due)) item.completedAt = item.due + 'T12:00:00';
      item.linkedSleep = sleepSettings(state).dailyId === template.id;
    }
    return item;
  });
}

export function missions(state, mode = 'category', collapsed = new Set(), visibility = 'all', search = {}, sort = null) {
  const allTypes = mode.startsWith('all-');
  if (allTypes) mode = mode.slice(4);
  const order = missionOrder(sort);
  const ordered = items => [...items].sort((a, b) => pinnedFirst(a, b) || (order?.(a, b) ?? 0));
  const showOpen = visibility !== 'completed';
  const showCompleted = visibility !== 'open';
  const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
  const query = normalize((search.query ?? '').trim());
  const byName = item => normalize(item.name).includes(query);
  const matches = ({ item, completedAt }) => byName(item) && (completedAt ? showCompleted : showOpen);
  const visibleGroups = query ? new Set() : collapsed;
  const today = day();
  const recurring = recurringOccurrences(state, today).filter(byName);
  const recordedIds = new Set(state.missions.filter(item => item.completedAt).map(item => item.id));
  const dailyItems = allTypes ? (state.dailyMissions ?? []).filter(item =>
    byName(item) && !dailyCompleted(state, item.id, today, recordedIds)).map(item => ({
      ...item, dailyTemplate: true, due: today, linkedSleep: sleepSettings(state).dailyId === item.id,
    })) : [];
  const pending = state.missions.filter(mission => !mission.completedAt &&
    (allTypes || (!mission.project && !mission.projectId)) && byName(mission))
    .map(mission => mission.project ? { ...mission, waitingForTasks: !projectReady(state.missions, mission.id) } : mission);
  if (allTypes) pending.push(...dailyItems, ...recurring.filter(item => !item.completedAt));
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
  const ordinary = completed.filter(item => byName(item) && !item.sleep && !item.id.startsWith('random:') && (allTypes || !item.id.startsWith('goal:')) &&
    (allTypes || (!item.project && !item.projectId && !item.id.startsWith('daily:') && !item.id.startsWith('recurring:'))));
  const categoryItems = [
    ...(showOpen ? [...upcoming, ...late, ...noDeadline] : []),
    ...(showCompleted ? ordinary : []),
  ];
  const groups = mode === 'category'
    ? Object.entries(attributes).map(([key, attr]) =>
        [key, attr.name, categoryItems.filter(item => item.attrs.includes(key))])
    : [...(showOpen ? deadlineGroups : []), ...(showCompleted ? [['done', 'Concluídas', ordinary]] : [])];
  const filters = [
    ['planned', 'Planejadas'], ['recurring', 'Recorrentes'], ['all', 'Todas'],
  ];
  const completedGroup = (key, prefix) => showCompleted
    ? missionGroup(key, 'Concluídas', ordered(completed.filter(item => item.id.startsWith(prefix) && byName(item))), visibleGroups)
    : '';
  const specialized = {
    recurring: () => (showOpen ? Object.entries(recurrenceLabels).map(([pattern, label]) => {
      const items = recurring.filter(item => item.recurrence.pattern === pattern);
      return items.length ? missionGroup('recurring-' + pattern, label, ordered(items), visibleGroups) : '';
    }).filter(Boolean).join(divider) || '<p class="muted">Nenhuma recorrente encontrada.</p>' : '') +
      (showCompleted ? missionGroup('done-recurring', 'Concluídas', ordered(completed.filter(item =>
        /^(recurring|daily|goal):/.test(item.id) && byName(item))), visibleGroups) : ''),
    daily: () => (showOpen ? dailiesPanel(state, visibleGroups, today, matches, order) : '') +
      completedGroup('done-daily', 'daily:'),
  };
  const options = [['open', 'Abertas'], ['completed', 'Feitas'], ['all', 'Todas']];
  const type = allTypes ? 'all' : mode === 'category' || mode === 'deadline' ? 'planned' : mode;
  const create = {
    all: ['new', 'Nova missão'], planned: ['new', 'Nova missão'],
    recurring: ['new-recurring', 'Nova recorrente'],
  }[type];
  return `<div class="page-title mission-page-title">
    <h1>Missões</h1>
    <div class="actions mission-page-actions">${(type === 'planned' || allTypes) ? '<button class="soft" data-action="quick">Registro</button>' : ''}
    ${create ? `<button class="primary" data-action="${create[0]}">＋ ${create[1]}</button>` : ''}</div></div>
    <div class="mission-toolbar">
      <div class="mission-types" role="group" aria-label="Tipo de missão">
        ${filters.map(([key, label]) =>
          `<button data-action="mission-type" data-id="${key}" aria-pressed="${type === key}">${label}</button>`).join('')}
      </div>
      <div class="mission-situation"><span>Missões</span><div class="mission-segments" role="group" aria-label="Situação das missões">
        ${options.map(([key, label]) =>
          `<button data-action="mission-visibility" data-id="${key}" aria-pressed="${visibility === key}">${label}</button>`).join('')}
      </div>
      ${sortControls(sort)}
      </div>
      <div class="mission-filter-row">
      ${(type === 'planned' || allTypes) ? `<div class="mission-sort" role="group" aria-label="Organizar planejadas">
        ${[['category', 'Por Categoria'], ['deadline', 'Por Prazo']].map(([key, label]) =>
          `<button class="pill" data-action="mission-view" data-id="${key}" aria-pressed="${mode === key}">${label}</button>`).join('')}
      </div>` : ''}
      <div class="mission-tools"><div class="mission-search${search.open ? ' is-open' : ''}">
        <button class="soft" type="button" data-action="mission-search" aria-label="${search.open ? 'Fechar busca' : 'Buscar missões'}" aria-expanded="${Boolean(search.open)}" aria-controls="mission-search">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        </button>
        <input id="mission-search" type="search" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome"${search.open ? '' : ' inert'} value="${escape(search.query ?? '')}">
      </div>
      <button class="soft mission-examples-toggle" type="button" data-action="mission-examples" aria-label="Missões de exemplo" aria-expanded="false" aria-controls="mission-examples"><span aria-hidden="true">ⓘ</span><span class="mission-examples-label">Missões de exemplo</span></button></div>
      </div>
    </div>
    <div class="mission-results-divider" aria-hidden="true"><span>◇</span></div>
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
  const periods = { week: '7 dias', month: '30 dias', year: '12 meses', all: 'Tudo' };
  const breakdownTitle = period === 'year' ? 'Por mês' : period === 'all' ? 'Por semana' : 'Por dia';
  return `<div class="page-title row"><h1>Evolução</h1><a class="project-back soft" href="#status">← Perfil</a></div>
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
      ${historySection('missions', 'Histórico de missões', [...completed].reverse(), missionHistoryRow,
        'Sem missões concluídas neste período.')}
      ${historySection('levels', 'Níveis e títulos conquistados', [...timeline.levels].reverse(), levelHistoryRow,
        'Sem níveis conquistados neste período.')}
    </div>`;
}

function missionHistoryRow(mission) {
  return `<li class="row"><div><strong>${escape(mission.name)}</strong><br><small class="muted">${full.format(new Date(mission.completedAt))}</small></div>
    <div class="actions profile-completed-actions"><span class="xp">+${xp(mission.xp)}</span>
      ${mission.sleep ? editPencil('edit-sleep', mission.sleep.date, 'Editar registro de sono') : mission.id.startsWith('goal:') ? '' : editPencil('edit', mission.id)}
    </div></li>`;
}

function levelHistoryRow(level) {
  return `<li><strong>${escape(level.title)}</strong><br><small class="muted">${trackName(level.key)} · Nv. ${level.level} · ${full.format(new Date(level.date))}</small></li>`;
}

function historySection(key, title, entries, row, empty) {
  const limit = 10;
  return `<section class="card chart"><h2>${title}</h2>
    ${entries.length ? `<ul class="list">${entries.slice(0, limit).map(row).join('')}</ul>` : `<p class="muted">${empty}</p>`}
    ${entries.length > limit ? `<button type="button" class="soft history-more" data-action="show-evolution-history" data-id="${key}">Exibir mais</button>
      <template data-evolution-history="${key}"><ul class="list">${entries.map(row).join('')}</ul></template>` : ''}
  </section>`;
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
  const { goal } = sleepSettings(state);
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
  const latestDate = [...records.keys()].sort().at(-1);
  const wheelMinutes = editing?.minutes ?? records.get(latestDate)?.sleep.minutes ?? 480;
  const months = new Intl.DateTimeFormat('pt-BR', { month: 'long' });
  const earliest = Math.min(now.getFullYear() - 10, ...[...records.keys()].map(date => Number(date.slice(0, 4))));
  const years = Array.from({ length: now.getFullYear() - earliest + 1 }, (_, index) => now.getFullYear() - index);
  const periods = [['week', 'Últimos 7 dias'], ['month', 'Últimos 30 dias'], ['calendar', 'Escolher mês']];
  const choices = Object.entries(sleepMoods);
  return `<div class="page-title"><h1>Sono</h1></div>
    <section class="card chart"><h2>Registrar sono</h2>
      <form id="sleep-entry">
        <label>Data do Registro<input id="sleep-date" name="date" type="date" max="${today}" value="${escape(editDate)}" required></label>
        <div class="form-grid sleep-wheels">
          ${sleepWheel('hours', 'Horas', 24, Math.floor(wheelMinutes / 60))}
          ${sleepWheel('minutes', 'Minutos', 59, wheelMinutes % 60)}
        </div>
        <label>Como acordei <small>(opcional)</small><select name="mood"><option value="">Sem registro</option>
        ${choices.map(([key, label]) => `<option value="${key}"${editing?.mood === key ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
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
          return `<div class="sleep-chart-day">
            ${minutes ? `<button type="button" class="sleep-chart-bar" data-action="sleep-chart-day" aria-label="${label}" aria-pressed="false" style="--fill:${100 * minutes / chartMax}%"><span class="sleep-chart-duration" aria-hidden="true">${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}</span></button>` : ''}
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
    </section>`;
}

const journalWeekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' });
const journalDateShort = new Intl.DateTimeFormat('pt-BR', { month: 'short' });

function recentJournal(state, marker, limit, badgesByDate) {
  const journalEmotions = journalEmotionOptions(state);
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
      const badges = journalInlineBadges(badgesByDate.get(date));
      const label = local.getDate() + '/' + journalDateShort.format(local).replace('.', '');
      const weekday = journalWeekday.format(local).split('-')[0];
      return `<li class="journal-entry" tabindex="-1">
        <div class="journal-entry-head"><time datetime="${date}" title="${fullDate.format(local)}">${label}</time>
        <span class="journal-weekday-label">- ${weekday[0].toUpperCase() + weekday.slice(1)}</span>
        ${entry.emotions.length ? '<span aria-hidden="true">-</span>' : ''}
        ${entry.emotions.map(key => `<span class="journal-emotion" style="--tone:${journalEmotions[key].color}">${escape(journalEmotions[key].label)}</span>`).join('')}</div>
        ${entry.markers?.length || badges ? `<div class="tags journal-entry-markers">${(entry.markers ?? []).map(name => `<span class="tag">${escape(name)}</span>`).join('')}${badges}</div>` : ''}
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

const journalBadgeName = badge => badge.name || badge.marker || badge.subcategory || trackName(badge.category);

export function journalInlineBadges(badges = []) {
  return Array.from(badges, badge => {
    const label = escape(journalBadgeName(badge));
    return `<span class="journal-badge" style="--badge-color:${badge.color}" title="${label}" role="img" aria-label="${label}">${badge.icon}</span>`;
  }).join('');
}

function journalBadgeColumn(badges, position) {
  return badges.length ? `<span class="journal-day-badges journal-badges-${position}" aria-hidden="true">${journalInlineBadges(badges)}</span>` : '';
}

export function journalView(state, filter, now = new Date()) {
  const journalEmotions = journalEmotionOptions(state);
  const { month, category, subcategory, showXp = false, showLegend = false, showPhotos = false, showPending = false, showDone = true, showRecords = true, showEmotions = true, customize = false, emotion = '', marker = '', recentLimit = 7, badgeFilter = '' } = filter;
  const highlight = showEmotions && showLegend && !showPhotos && Object.hasOwn(journalEmotions, emotion) && !journalEmotions[emotion].retired ? emotion : "";
  const first = fromDay(month + '-01');
  const monthName = monthLabel.format(first);
  const monthEnd = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const daily = journalActivity(state.missions, category, subcategory);
  const allBadges = state.journalBadges ?? [];
  const badgesByDate = journalBadgesByDay(state.missions, visibleJournalBadges(state, badgeFilter), undefined, state.journal);
  const overflowRows = showPhotos ? 0 : Math.max(0, ...[...badgesByDate]
    .filter(([date]) => date.startsWith(month + '-'))
    .map(([, badges]) => Math.ceil((badges.size - 6) / 3)));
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
      <button class="soft journal-customize" type="button" data-action="journal-customize" aria-pressed="${customize}" aria-controls="journal-customization"${showPhotos ? ' hidden' : ''}>Personalização</button>
      <div class="row journal-tools" id="journal-customization"${showPhotos || !customize ? ' hidden' : ''}>
        <div class="journal-badge-controls">
          <button class="soft" type="button" data-action="journal-badges">Vincular broches</button>
          <select id="journal-badge-filter" aria-label="Filtrar broches">
            <option value="">Todos</option>
            ${allBadges.map(badge => `<option value="badge:${escape(badge.id)}"${badgeFilter === 'badge:' + badge.id ? ' selected' : ''}>${escape(journalBadgeName(badge))}</option>`).join('')}
            <option value="none"${badgeFilter === 'none' ? ' selected' : ''}>Nenhum</option>
          </select>
        </div>
      <div class="form-grid journal-filters">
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
          <span class="emotion-swatch" aria-hidden="true"></span>${escape(label)}
        </button>`).join('')}</div>` : ''}
      ${showPhotos ? journalPhotos(state, month) : `<div class="journal-grid"${overflowRows ? ` style="--badge-overflow:${overflowRows * 15}px"` : ''}>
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
          const badges = [...(badgesByDate.get(date) ?? [])];
          const badgeLabels = badges.map(journalBadgeName);
          const label = fullDate.format(fromDay(date)) + (badgeLabels.length ? ', broches: ' + badgeLabels.join(', ') : '') + (showDone ? ', ' + total.count + ' atividades' : '') + (showXp ? ', ' + xp(total.xp) : '') +
            (mood ? ', ' + mood : '') + (entry?.text ? ', com anotação' : entry ? ', com registro' : '') + (entry?.photoId ? ', com foto' : '') + (pending ? ', ' + pending + ' pendentes' : '');
          const mark = entry && showRecords ? '<span class="journal-note-mark" aria-hidden="true">*</span>' : '';
          return `<button class="journal-day${keys.length ? ' journal-colored' : ''}${matches ? ' journal-highlight' : ''}" data-action="journal-day"
            data-id="${date}" aria-label="${escape(label)}"${date === day(now) ? ' aria-current="date"' : ''}${style}>
            <span class="journal-date">${mark}${number}${mark}</span>
            ${entry?.photoId && showRecords ? photoIcon : ""}
            ${pending ? `<small class="journal-pending"><span aria-hidden="true">◷</span> ${num.format(pending)}</small>` : ''}
            ${showDone && total.count ? `<strong class="journal-count"><span aria-hidden="true">✓</span> ${num.format(total.count)}</strong>` : ''}
            ${showXp && total.xp ? `<small class="journal-xp">${xp(total.xp)}</small>` : ''}
            ${journalBadgeColumn(badges.slice(0, 3), 'left')}
            ${journalBadgeColumn(badges.slice(3, 6), 'right')}
            ${journalBadgeColumn(badges.slice(6), 'bottom')}
          </button>`;
        }).join('')}
      </div>`}
    </section>
    ${recentJournal(state, marker, recentLimit, badgesByDate)}`;
}

export function listItemMarkup(item) {
  return `<li class="row list-card-item" data-list-item="${escape(item.id)}">
    <span class="list-item-name">${item.done ? `<s>${escape(item.name)}</s>` : escape(item.name)}</span>
    <div class="actions list-item-actions">
      <button class="soft" type="button" data-action="list-mission" aria-label="Criar missão" title="Criar missão">☷</button>
      <button class="soft" type="button" data-action="list-strike" aria-label="${item.done ? 'Desfazer riscado' : 'Riscar item'}" title="${item.done ? 'Desfazer riscado' : 'Riscar item'}">${item.done ? '↶' : '✓'}</button>
    </div>
  </li>`;
}

export function listsView(state, notebooks = false) {
  return `<div class="page-title row"><h1>Lista</h1><button class="primary" type="button" data-action="${notebooks ? 'notebook-edit' : 'list-edit'}">＋ Novo cartão</button></div>
    <div class="list-switch" role="group" aria-label="Tipos de lista">
      <a href="#lists"${notebooks ? '' : ' aria-current="page"'}>Quero Fazer</a>
      <a href="#lists/cool"${notebooks ? ' aria-current="page"' : ''}>Coisas Legais</a>
    </div>
    ${notebooks ? notebookShelf(state.notebooks ?? []) : taskCardList(state)}`;
}

function taskCardList(state) {
  return `
    <div class="list-cards">${(state.listCards ?? []).map(card => `<article class="card list-card" data-list-card="${escape(card.id)}" style="--tone:${card.color}">
      <div class="row list-card-heading">
        <h2><span class="list-card-icon" aria-hidden="true">${card.icon}</span> ${escape(card.name)}</h2>
        ${editPencil('list-edit', card.id, 'Editar cartão')}
      </div>
      <ul class="list list-card-items">${card.items.map(listItemMarkup).join('')}</ul>
      <button class="soft list-add" type="button" data-action="list-add" aria-label="Adicionar item" title="Adicionar item">＋</button>
      <form class="list-quick-add" hidden>
        <input name="itemName" maxlength="100" placeholder="Nome do item" aria-label="Nome do item" autocomplete="off">
        <button class="soft list-quick-confirm" type="submit" aria-label="Salvar item" title="Salvar item" hidden>✓</button>
      </form>
    </article>`).join('') || '<p class="card empty">Crie um cartão para guardar suas ideias.</p>'}</div>`;
}

export function notebookCover(book, photo = book.cover, preview = false) {
  return `<div class="notebook-cover" style="--book-color:${book.color}">
    ${photoFrame(photo, preview)}
    <span class="notebook-icon" aria-hidden="true">${book.icon}</span>
    <div class="notebook-label"><strong>${escape(book.name)}</strong>
      ${book.description ? `<span>${escape(book.description)}</span>` : ''}
    </div>
  </div>`;
}

function notebookShelf(books) {
  return `<div class="notebook-shelf">${books.map(book => `<article class="notebook-card">
    <button type="button" class="notebook-open" data-action="notebook-open" data-id="${escape(book.id)}">${notebookCover(book)}</button>
    <div class="notebook-actions">
      <button type="button" class="soft" data-action="notebook-cover" data-id="${escape(book.id)}" aria-label="Editar foto da capa" title="Editar foto da capa">▧</button>
      ${editPencil('notebook-edit', book.id, 'Editar cartão')}
    </div>
  </article>`).join('') || '<p class="card empty">Crie um cartão para guardar suas anotações.</p>'}</div>`;
}
