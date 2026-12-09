import { attributes, journalEmotions } from './config.js';
import { dailyCompleted, journalActivity, journalMarkerNames, sleepMoods, sleepSettings, projectReady, randomMission, day, fromDay, monday, periodStart, progress, shift, summarize, trackName } from './model.js';

export const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const num = new Intl.NumberFormat('pt-BR');
const short = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const full = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const xp = value => num.format(value) + ' XP';
function tag(key, subcategory) {
  const { name, icon, color } = attributes[key];
  return `<span class="tag" style="--tone:${color}"><span aria-hidden="true">${icon}</span> ${name}${subcategory ? ' · ' + escape(subcategory) : ''}</span>`;
}
function bar(p, key) {
  const value = p.max ? p.cost : p.remaining;
  return `<progress data-xp-track="${key}" aria-label="XP de ${trackName(key)}" max="${p.cost}" value="${value}"></progress>
    <div class="bar-info"><span>${p.max ? xp(p.xp) : xp(p.remaining) + ' / ' + xp(p.cost)}</span>
    ${p.max ? '<span>Nível máximo</span>' : ''}</div>`;
}
function missionCard(mission, ready = true) {
  const done = Boolean(mission.completedAt);
  const id = escape(mission.id);
  const meta = [
    mission.id.startsWith('daily:') ? 'Diária' : mission.id.startsWith('random:') ? 'Aleatória'
      : mission.quick ? 'Registro rápido' : mission.project ? 'Bônus do projeto'
      : mission.projectId ? 'Tarefa do projeto' : '',
    mission.due ? 'Prazo ' + short.format(fromDay(mission.due)) : '',
    done ? 'Concluída em ' + full.format(new Date(mission.completedAt)) : '',
  ].filter(Boolean);
  return `<article class="card mission">
    <div class="row"><h3>${escape(mission.name)}</h3><strong class="xp">+${xp(mission.xp)}</strong></div>
    ${mission.description ? `<p class="description muted">${escape(mission.description)}</p>` : ''}
    <div class="tags">${mission.attrs.map(key => tag(key, mission.subcategories?.[key])).join('')}</div>
    ${meta.length ? `<p class="meta">${meta.join(' · ')}</p>` : ''}
    <div class="row mission-actions">
      <button class="${done ? 'soft' : 'primary'}" data-action="${done ? 'reopen' : 'complete'}" data-id="${id}"${!done && !ready ? ' disabled' : ''}>${done ? 'Desfazer conclusão' : mission.project ? 'Concluir projeto' : '✓ Concluir'}</button>
      <div class="actions"><button class="soft" data-action="edit" data-id="${id}">Editar</button>
      <button class="soft danger" data-action="delete" data-id="${id}">Excluir</button></div>
    </div>
  </article>`;
}
export function fixedList(templates, category) {
  return templates.filter(item => item.attrs.includes(category)).map(item =>
    `<article class="card mission"><h3>${escape(item.name)}</h3>
      <div class="tags">${item.attrs.map(key => tag(key, item.subcategories?.[key])).join('')}</div>
      <p class="meta">+${xp(item.xp)}</p>
      <button class="primary wide" data-template="${escape(item.id)}">Concluir</button>
    </article>`).join('') || '<p class="muted">Nenhuma missão fixa nesta categoria.</p>';
}

export function status(state, showDescriptions = false) {
  const { completed, totals } = summarize(state.missions);
  const general = progress(totals.general, 'general');
  return `<section class="hero card" aria-labelledby="player-title">
    <div class="row"><div><p class="eyebrow">STATUS DO JOGADOR</p>
    <h1 id="player-title">${escape(state.player)}</h1></div>
    <span class="level-orb" aria-label="Nível ${general.level}">${general.level}<small>NÍVEL</small></span></div>
    <p class="rank">${general.title}</p>
    ${bar(general, 'general')}
    <div class="hero-foot row"><span><strong>${completed.length}</strong> ${completed.length === 1 ? 'missão concluída' : 'missões concluídas'}</span>
    <div class="actions"><button class="soft" data-action="quick">Registro rápido</button><button class="primary" data-action="new">＋ Nova missão</button></div></div>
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
  ${missionsToday(state)}`;
}

function missionsToday(state, today = day()) {
  const done = new Set(state.missions.filter(item => item.completedAt).map(item => item.id));
  const dailies = state.dailyMissions ?? [];
  const due = state.missions.filter(item => item.due === today);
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
  return `<section class="card random-card" aria-labelledby="random-title">
    <div class="row"><h2 id="random-title">Missão aleatória</h2><strong class="xp">+${xp(mission.xp)}</strong></div>
    <p>${escape(mission.name)}</p>
    <div class="row mission-actions">
      ${tag(mission.attrs[0])}
      ${completed ? '<span class="muted">✓ Concluída hoje</span>' : `<button class="primary" data-action="complete-random" data-id="${mission.id}">✓ Concluir</button>`}
    </div>
  </section>`;
}

function missionGroup(key, title, items, collapsed) {
  const tone = attributes[key]?.color;
  return `<details class="mission-group" data-group="${key}"${tone ? ` style="--group-tone:${tone}"` : ''}${collapsed.has(key) ? '' : ' open'}>
    <summary><span>${title}</span><small>${items.length}</small></summary>
    ${items.length ? `<div class="stack">${items.map(item => missionCard(item)).join('')}</div>` : ''}
  </details>`;
}

function projectsPanel(state, collapsed, matches, showOpen) {
  const projects = state.missions.filter(item => item.project && matches(item));
  return `<details class="mission-group" data-group="projects"${collapsed.has('projects') ? '' : ' open'}>
    <summary><span>Projetos</span><small>${projects.length}</small></summary>
    <div class="stack">${showOpen ? '<button class="soft" data-action="new-project">＋ Novo projeto</button>' : ''}
    ${projects.map(project => {
      const tasks = state.missions.filter(item => item.projectId === project.id);
      const done = tasks.filter(item => item.completedAt).length;
      return `<div class="card project-card">
        <div class="row"><strong>Projeto</strong><small>${done}/${tasks.length} tarefas concluídas</small></div>
        ${missionCard(project, projectReady(state.missions, project.id))}
        ${project.completedAt ? '' : `<button class="soft" data-action="new-task" data-id="${escape(project.id)}">＋ Nova tarefa</button>`}
        <div class="stack">${tasks.map(task => missionCard(task)).join('')}</div>
      </div>`;
    }).join('')}</div></details>`;
}

function dailyCard(item, completed, manage = true, linked = false) {
  const id = escape(item.id);
  return `<article class="card mission">
    <div class="row"><h3>${escape(item.name)}</h3><strong class="xp">+${xp(item.xp)}</strong></div>
    ${item.description ? `<p class="description muted">${escape(item.description)}</p>` : ''}
    <div class="tags">${item.attrs.map(key => tag(key, item.subcategories?.[key])).join('')}</div>
    <div class="row mission-actions">
      ${completed ? '<span class="muted">✓ Concluída hoje</span>' : linked ? '<a href="#sleep">Registrar sono</a>' :
        `<button class="primary" data-action="complete-daily" data-id="${id}">✓ Concluir</button>`}
      ${manage ? `<div class="actions"><button class="soft" data-action="edit-daily" data-id="${id}">Editar</button>
      <button class="soft danger" data-action="delete-daily" data-id="${id}">Cancelar diária</button></div>` : ''}
    </div></article>`;
}

function dailiesPanel(state, collapsed, today, matches) {
  const done = new Set(state.missions.filter(item => item.completedAt).map(item => item.id));
  const dailies = (state.dailyMissions ?? []).map(item => ({
    item, completedAt: dailyCompleted(state, item.id, today, done),
  })).filter(matches);
  return `<details class="mission-group" data-group="daily"${collapsed.has('daily') ? '' : ' open'}>
    <summary><span>Diárias</span><small>${dailies.length}</small></summary>
    <div class="stack"><button class="soft" data-action="new-daily">＋ Nova diária</button>
    ${dailies.map(({ item, completedAt }) => dailyCard(item, completedAt, true, sleepSettings(state).dailyId === item.id)).join('')}</div></details>`;
}

export function missions(state, mode = 'deadline', collapsed = new Set(), visibility = 'all') {
  const showOpen = visibility !== 'completed';
  const showCompleted = visibility !== 'open';
  const matches = item => item.completedAt ? showCompleted : showOpen;
  const today = day();
  const pending = state.missions.filter(mission => !mission.completedAt && !mission.project && !mission.projectId);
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
  const ordinary = completed.filter(item => !item.sleep && !item.project && !item.projectId &&
    !item.id.startsWith('daily:') && !item.id.startsWith('random:'));
  const categoryItems = [
    ...(showOpen ? [...upcoming, ...late, ...noDeadline] : []),
    ...(showCompleted ? ordinary : []),
  ];
  const groups = mode === 'category'
    ? Object.entries(attributes).map(([key, attr]) =>
        [key, attr.name, categoryItems.filter(item => item.attrs.includes(key))])
    : [...(showOpen ? deadlineGroups : []), ...(showCompleted ? [['done', 'Concluídas', ordinary]] : [])];
  const filters = [
    ['deadline', 'Por Prazo'], ['category', 'Por Categoria'], ['projects', 'Projetos'],
    ['daily', 'Diárias'], ['random', 'Aleatório'],
  ];
  const completedGroup = (key, prefix) => showCompleted
    ? missionGroup(key, 'Concluídas', completed.filter(item => item.id.startsWith(prefix)), collapsed)
    : '';
  const randomDone = completed.some(item => item.id === randomMission(today).id);
  const specialized = {
    projects: () => projectsPanel(state, collapsed, matches, showOpen),
    daily: () => (showOpen ? dailiesPanel(state, collapsed, today, matches) : '') +
      completedGroup('done-daily', 'daily:'),
    random: () => (showOpen && (!randomDone || visibility === 'all') ? randomPanel(state, today) : '') +
      completedGroup('done-random', 'random:'),
  };
  const options = [['open', 'Missões Abertas'], ['completed', 'Missões Concluídas'], ['all', 'Todas as Missões']];
  return `<div class="page-title row"><h1>Missões</h1><div class="actions"><button class="soft" data-action="quick">Registro rápido</button><button class="primary" data-action="new">＋ Nova missão</button></div></div>
    <label class="mission-visibility">Situação
      <select id="mission-visibility">${options.map(([key, label]) =>
        `<option value="${key}"${visibility === key ? ' selected' : ''}>${label}</option>`).join('')}</select>
    </label>
    <div class="filters" aria-label="Visualização das missões">
      ${filters.map(([key, label]) =>
        `<button class="pill" data-action="mission-view" data-id="${key}" aria-pressed="${mode === key}">${label}</button>`).join('')}
    </div>
    ${Object.hasOwn(specialized, mode) ? specialized[mode]() :
      groups.map(([key, title, items]) => missionGroup(key, title, items, collapsed)).join('')}`;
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
      <form id="sleep-entry">
        <label>Data em que acordou<input id="sleep-date" name="date" type="date" max="${today}" value="${escape(editDate)}" required></label>
        <div class="form-grid">
          <label>Horas<input name="hours" type="number" min="0" max="24" step="1" value="${editing ? Math.floor(editing.minutes / 60) : ''}" required></label>
          <label>Minutos<input name="minutes" type="number" min="0" max="59" step="1" value="${editing ? editing.minutes % 60 : 0}" required></label>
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
          <div class="actions"><button class="soft" data-action="sleep-edit" data-id="${date}">Editar</button>
          <button class="soft danger" data-action="sleep-delete" data-id="${date}">Remover</button></div></li>`;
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
      return `<li class="journal-entry" tabindex="-1">
        <div class="journal-entry-head"><time datetime="${date}" title="${fullDate.format(local)}">${label}</time>
        ${entry.emotions.map(key => `<span class="journal-emotion" style="--tone:${journalEmotions[key].color}">${journalEmotions[key].label}</span>`).join('')}</div>
        ${entry.text ? `<p class="journal-entry-text">${escape(entry.text)}</p>` : ''}
        ${entry.markers?.length ? `<div class="tags">${entry.markers.map(name => `<span class="tag">${escape(name)}</span>`).join('')}</div>` : ''}
      </li>`;
    }).join('')}</ul>` : '<p class="muted">Nenhum registro para mostrar.</p>'}
    ${matching.length > entries.length ? '<button class="soft wide" data-action="journal-more">Mostrar mais</button>' : ''}
  </section>`;
}

export function journalView(state, filter, now = new Date()) {
  const { month, category, subcategory, showXp = false, marker = '', recentLimit = 7 } = filter;
  const first = fromDay(month + '-01');
  const monthName = monthLabel.format(first);
  const monthEnd = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const daily = journalActivity(state.missions, category, subcategory);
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
      <div class="row journal-tools">
        <small class="muted">✓ Atividades concluídas</small>
        <label class="display-toggle"><input id="journal-show-xp" type="checkbox" role="switch"${showXp ? ' checked' : ''}>
          <span class="switch-track" aria-hidden="true"></span>Mostrar XP</label>
      </div>
      <div class="journal-grid">
        ${weekdays.map(label => `<span class="journal-weekday">${label}</span>`).join('')}
        ${'<span aria-hidden="true"></span>'.repeat(offset)}
        ${Array.from({ length: monthEnd }, (_, index) => {
          const number = index + 1;
          const date = month + '-' + String(number).padStart(2, '0');
          const total = daily.get(date) ?? { count: 0, xp: 0 };
          const entry = state.journal?.[date];
          const emotions = (entry?.emotions ?? []).map(key => journalEmotions[key]);
          const mood = emotions.map(item => item.label).join(' e ');
          const colors = emotions.map(item => item.color);
          const style = colors.length ? ` style="--emotion-one:${colors[0]};--emotion-two:${colors[1] ?? colors[0]}"` : '';
          const label = fullDate.format(fromDay(date)) + ', ' + total.count + ' atividades' + (showXp ? ', ' + xp(total.xp) : '') +
            (mood ? ', ' + mood : '') + (entry?.text ? ', com anotação' : entry ? ', com registro' : '');
          return `<button class="journal-day${colors.length ? ' journal-colored' : ''}" data-action="journal-day"
            data-id="${date}" aria-label="${label}"${date === day(now) ? ' aria-current="date"' : ''}${style}>
            <span class="journal-date">${number}${entry ? '<span class="journal-note-mark" aria-hidden="true">**</span>' : ''}</span>
            ${total.count ? `<strong class="journal-count"><span aria-hidden="true">✓</span> ${num.format(total.count)}</strong>` : ''}
            ${showXp && total.xp ? `<small class="journal-xp">${xp(total.xp)}</small>` : ''}
          </button>`;
        }).join('')}
      </div>
    </section>
    ${recentJournal(state, marker, recentLimit)}`;
}
