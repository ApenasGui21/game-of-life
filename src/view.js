import { attributes, difficulties } from './config.js';
import { bucket, day, fromDay, monday, periodStart, progress, shift, summarize, trackName } from './model.js';

export const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const num = new Intl.NumberFormat('pt-BR');
const short = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const full = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const sections = {
  soon: 'Próximas do vencimento', active: 'Ativas', late: 'Atrasadas',
  bank: 'Banco de missões', done: 'Concluídas',
};
const xp = value => num.format(value) + ' XP';
function tag(key) {
  const { name, icon, color } = attributes[key];
  return `<span class="tag" style="--tone:${color}"><span aria-hidden="true">${icon}</span> ${name}</span>`;
}
function bar(p, key) {
  const value = p.max ? p.cost : p.remaining;
  return `<progress aria-label="XP de ${trackName(key)}" max="${p.cost}" value="${value}"></progress>
    <div class="bar-info"><span>${p.max ? xp(p.xp) : xp(p.remaining) + ' / ' + xp(p.cost)}</span>
    <span>${p.max ? 'Nível máximo' : 'Faltam ' + xp(p.cost - p.remaining)}</span></div>`;
}
function missionCard(mission) {
  const done = Boolean(mission.completedAt);
  const id = escape(mission.id);
  return `<article class="card mission">
    <div class="row"><h3>${escape(mission.name)}</h3><strong class="xp">+${xp(mission.xp)}</strong></div>
    ${mission.description ? `<p class="description muted">${escape(mission.description)}</p>` : ''}
    <div class="tags">${mission.attrs.map(tag).join('')}</div>
    <p class="meta">${difficulties[mission.difficulty][0]}${mission.due ? ' · Prazo ' + short.format(fromDay(mission.due)) : ''}
    ${done ? ' · Concluída em ' + full.format(new Date(mission.completedAt)) : ''}</p>
    <div class="row mission-actions">
      <button class="${done ? 'soft' : 'primary'}" data-action="${done ? 'reopen' : 'complete'}" data-id="${id}">${done ? 'Desfazer conclusão' : '✓ Concluir'}</button>
      <div class="actions"><button class="soft" data-action="edit" data-id="${id}">Editar</button>
      <button class="soft danger" data-action="delete" data-id="${id}">Excluir</button></div>
    </div>
  </article>`;
}
export function status(state) {
  const { completed, totals } = summarize(state.missions);
  const general = progress(totals.general, 'general');
  const upcoming = state.missions.filter(m => !m.completedAt && m.due)
    .sort((a, b) => a.due.localeCompare(b.due)).slice(0, 3);
  return `<section class="hero card" aria-labelledby="player-title">
    <div class="row"><div><p class="eyebrow">STATUS DO JOGADOR</p>
    <h1 id="player-title">${escape(state.player)}</h1></div>
    <span class="level-orb" aria-label="Nível ${general.level}">${general.level}<small>NÍVEL</small></span></div>
    <p class="rank">${general.title}</p>
    ${bar(general, 'general')}
    <div class="hero-foot row"><span><strong>${completed.length}</strong> ${completed.length === 1 ? 'missão concluída' : 'missões concluídas'}</span>
    <button class="primary" data-action="new">＋ Nova missão</button></div>
  </section>
  <h2 class="section-title">Atributos</h2>
  <div class="attributes">${Object.entries(attributes).map(([key, attr]) => {
    const p = progress(totals[key], key);
    return `<article class="card attribute" style="--tone:${attr.color}">
      <div class="row"><h3><span class="symbol" aria-hidden="true">${attr.icon}</span>${attr.name}</h3><span class="level-chip">Nv. ${p.level}</span></div>
      <p class="attribute-rank">${p.title}</p>${bar(p, key)}</article>`;
  }).join('')}</div>
  <div class="row section-title"><h2>Próximas missões</h2><a href="#missions">Ver todas</a></div>
  ${upcoming.length ? `<ul class="card list">${upcoming.map(m =>
    `<li class="row"><span>${escape(m.name)}</span><span class="muted">${m.due < day() ? 'Atrasada · ' : ''}${short.format(fromDay(m.due))}</span></li>`).join('')}</ul>` :
    '<p class="card empty">Nenhuma missão com prazo em aberto.</p>'}`;
}

export function missions(state, filter) {
  const groups = Object.fromEntries(Object.keys(sections).map(key => [key, []]));
  for (const mission of state.missions) groups[bucket(mission)].push(mission);
  groups.done.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  for (const key of ['soon', 'active', 'late']) groups[key].sort((a, b) => a.due.localeCompare(b.due));
  const filters = { all: 'Todas', ...sections };
  const keys = filter === 'all' ? Object.keys(sections) : [filter];
  return `<div class="page-title row"><h1>Missões</h1><button class="primary" data-action="new">＋ Nova missão</button></div>
    <div class="filters" aria-label="Filtrar missões">${Object.entries(filters).map(([key, label]) =>
      `<button class="pill" data-action="filter" data-id="${key}" aria-pressed="${filter === key}">${label}${key === 'all' ? '' : ' · ' + groups[key].length}</button>`).join('')}</div>
    ${keys.filter(key => groups[key].length).map(key =>
      `<section><h2 class="section-title">${sections[key]}</h2><div class="stack">${groups[key].map(missionCard).join('')}</div></section>`).join('') ||
      '<p class="card empty">Nenhuma missão aqui por enquanto.</p>'}`;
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

function weekly(completed, start, now) {
  const weeks = new Map();
  for (const mission of completed) {
    const week = day(monday(new Date(mission.completedAt)));
    const totals = weeks.get(week) || { count: 0, xp: 0 };
    totals.count++;
    totals.xp += mission.xp;
    weeks.set(week, totals);
  }
  if (start) {
    for (let date = monday(start); day(date) <= day(now); date = shift(date, 7)) {
      const week = day(date);
      if (!weeks.has(week)) weeks.set(week, { count: 0, xp: 0 });
    }
  }
  if (!weeks.size) return '<p class="muted">Sem missões concluídas neste período.</p>';
  const max = Math.max(1, ...Array.from(weeks.values(), w => w.xp));
  return `<ul class="list weekly-list">${[...weeks.entries()].reverse().sort(([a], [b]) => b.localeCompare(a)).map(([week, total]) =>
    `<li><div class="row"><span>${escape(fullDate.format(fromDay(week)))}</span><span>${total.count} ${total.count === 1 ? 'missão' : 'missões'} · ${xp(total.xp)}</span></div>
    <progress aria-label="XP da semana de ${fullDate.format(fromDay(week))}" value="${total.xp}" max="${max}"></progress></li>`).join('')}</ul>`;
}
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
export function evolution(state, period) {
  const now = new Date();
  const start = periodStart(period, now);
  const prior = state.missions.filter(m => m.completedAt && start && new Date(m.completedAt) < start);
  const selected = state.missions.filter(m => m.completedAt && (!start || new Date(m.completedAt) >= start));
  const { completed, totals } = summarize(selected);
  const timeline = summarize(selected, prior);
  const assigned = Object.keys(attributes).reduce((sum, key) => sum + totals[key], 0);
  const periods = { week: 'Semana', month: 'Mês', year: 'Ano', all: 'Tudo' };
  return `<div class="page-title"><h1>Evolução</h1></div>
    <div class="filters" aria-label="Período">${Object.entries(periods).map(([key, label]) =>
      `<button class="pill" data-action="period" data-id="${key}" aria-pressed="${period === key}">${label}</button>`).join('')}</div>
    <div class="stat-grid"><article class="card"><span>XP no período</span><strong>${xp(totals.general)}</strong></article>
    <article class="card"><span>Missões concluídas</span><strong>${completed.length}</strong></article></div>
    <div class="charts">
      <section class="card chart"><h2>Por semana</h2>${weekly(completed, start, now)}</section>
      <section class="card chart"><h2>Radar dos atributos</h2>${radar(totals)}</section>
    </div>
    <section class="card chart"><h2>Evolução por atributo</h2><ul class="list distribution">${Object.keys(attributes).map(key => {
      const to = progress(timeline.totals[key], key).level;
      const from = progress(timeline.totals[key] - totals[key], key).level;
      const share = assigned ? 100 * totals[key] / assigned : 0;
      return `<li style="--tone:${attributes[key].color}"><div class="row">${tag(key)}<span>${xp(totals[key])} · ${num.format(Math.round(share * 10) / 10)}%</span></div>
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
