import { attributes, difficulties, balance, randomMissions, journalEmotions, journalBadgeIcons, listIcons } from './config.js';
import { titles } from './titles.js';

export const tracks = ['general', ...Object.keys(attributes)];
export const trackName = key => attributes[key]?.name || 'Nível geral';
export const fresh = () => ({ version: 1, player: 'Guilherme', missions: [] });
const fixedExamples = [
  ['intelligence', 'Estudar por 25 minutos'],
  ['strength', 'Treinar na academia'],
  ['charisma', 'Praticar oratória'],
  ['creativity', 'Trabalhar em um projeto criativo'],
  ['exploration', 'Visitar um lugar novo'],
  ['vitality', 'Organizar o dia seguinte'],
].map(([attribute, name]) => ({
  id: 'fixed-' + attribute, name, description: '', difficulty: 'easy',
  xp: difficulties.easy[1], attrs: [attribute],
}));

export const fixedMissions = state => state.fixedMissions ?? fixedExamples;

export function recordFixed(state, templateId, entryId, timestamp, draft, entryDescription) {
  if (state.missions.some(mission => mission.id === entryId)) return state;
  const templates = fixedMissions(state);
  const template = draft
    ? { id: templateId, name: draft.name, description: draft.description,
        difficulty: draft.difficulty, xp: draft.xp, attrs: draft.attrs,
        ...(draft.subcategories ? { subcategories: draft.subcategories } : {}) }
    : templates.find(item => item.id === templateId);
  if (!template || (draft && templates.some(item => item.id === templateId))) return state;
  const entry = {
    ...template, description: entryDescription ?? template.description, id: entryId, due: '', quick: true,
    createdAt: timestamp, completedAt: timestamp,
  };
  return {
    ...state,
    fixedMissions: draft ? [...templates, template] : templates,
    missions: [...state.missions, entry],
  };
}

export function projectReady(missions, id) {
  const tasks = missions.filter(item => item.projectId === id);
  return tasks.length > 0 && tasks.every(item => item.completedAt);
}

export function deleteMission(state, id) {
  const mission = state.missions.find(item => item.id === id);
  const next = mission?.projectId ? reopen(state, mission.projectId) : state;
  return { ...next, missions: next.missions.filter(item => item.id !== id && item.projectId !== id) };
}

export const dailyEntryId = (id, date) => 'daily:' + id + ':' + date;

export const sleepMoods = { tired: 'Cansado', ok: 'Ok', rested: 'Descansado' };
export const sleepSettings = state => ({ goal: 480, dailyId: '', ...state.sleepSettings });

export function dailyCompleted(state, id, date, ids) {
  const completed = ids ? ids.has(dailyEntryId(id, date))
    : state.missions.some(item => item.id === dailyEntryId(id, date) && item.completedAt);
  if (completed) return true;
  const { goal, dailyId } = sleepSettings(state);
  return id === dailyId && state.missions.some(item => item.sleep?.date === date && item.sleep.minutes >= goal);
}

export function sleepXp(minutes) {
  if (minutes >= 480) return 15;
  if (minutes >= 420) return 10;
  if (minutes >= 360) return 8;
  return 5;
}

export function recordSleep(state, entry, now = new Date()) {
  const { date, minutes, mood } = entry;
  if (!date || !validDue(date) || date > day(now) || !Number.isInteger(minutes) ||
      minutes < 1 || minutes > 1440 || (mood && !Object.hasOwn(sleepMoods, mood))) {
    throw new Error('Informe uma data até hoje e uma duração entre 1 minuto e 24 horas.');
  }
  const settings = sleepSettings(state);
  const prior = state.missions.find(item => item.id === 'sleep:' + date);
  const linkedId = settings.dailyId || prior?.sleep.dailyId || '';
  const existing = linkedId && state.missions.find(item =>
    item.id === dailyEntryId(linkedId, date) && item.completedAt);
  const xp = Math.max(0, sleepXp(minutes) - (existing?.xp ?? 0));
  const timestamp = prior?.completedAt ?? fixedTimestamp(date, now);
  const mission = {
    ...(prior?.pinned ? { pinned: true } : {}),
    id: 'sleep:' + date, name: 'Registro de sono', description: '',
    difficulty: 'trivial', xp, attrs: ['vitality'], due: '',
    quick: true, createdAt: timestamp, completedAt: timestamp,
    sleep: { date, minutes, mood, dailyId: linkedId },
  };
  const next = linkedId && minutes >= settings.goal ? unpinRecurring(state, linkedId) : state;
  return { ...next, missions: [...state.missions.filter(item => item.id !== mission.id), mission] };
}

export function recordDaily(state, id, now = new Date()) {
  const template = (state.dailyMissions ?? []).find(item => item.id === id);
  const entryId = dailyEntryId(id, day(now));
  if (!template || id === sleepSettings(state).dailyId || state.missions.some(item => item.id === entryId)) return state;
  const timestamp = now.toISOString();
  return { ...state, missions: [...state.missions, {
    ...template, id: entryId, due: '', quick: true, createdAt: timestamp, completedAt: timestamp,
  }] };
}

export function randomMission(date = day()) {
  // A calendar-day index keeps the selection stable across DST and reloads.
  const ordinal = Date.parse(date + 'T00:00:00Z') / 86400000;
  const index = ((ordinal % randomMissions.length) + randomMissions.length) % randomMissions.length;
  const [attribute, name] = randomMissions[index];
  return { id: 'random:' + date, name, description: '', difficulty: 'trivial',
    xp: 5, attrs: [attribute] };
}

export function recordRandom(state, now = new Date()) {
  const mission = randomMission(day(now));
  if (state.missions.some(item => item.id === mission.id)) return state;
  const timestamp = now.toISOString();
  return { ...state, ...(state.pinnedRandomId === mission.id ? { pinnedRandomId: '' } : {}), missions: [...state.missions, {
    ...mission, due: '', quick: true, createdAt: timestamp, completedAt: timestamp,
  }] };
}

export const recurrenceLabels = {
  daily: 'Diária',
  weekly: 'Semanal',
  fortnight: 'A cada 2 Semanas',
  monthly: 'Mensal',
  first: 'Primeiro dia do Mês',
  last: 'Último dia do Mês',
};

export function nextRecurringOccurrence(template, missions, today = day()) {
  const { start, pattern, weekday } = template.recurrence;
  const anchor = fromDay(start);
  const todayDate = fromDay(today);
  let due;
  let advance;
  if (template.quantity) {
    const goal = quantitativeGoal(template);
    const { end } = goalProgress(goal, todayDate);
    return { ...template, id: goalRewardId(goal, todayDate), seriesId: template.id, due: end, completedAt: null, goal };
  }
  if (pattern === 'daily') {
    due = todayDate < anchor ? anchor : todayDate;
  } else if (pattern === 'weekly' || pattern === 'fortnight') {
    const interval = pattern === 'weekly' ? 7 : 14;
    const first = shift(anchor, ((weekday ?? anchor.getDay()) - anchor.getDay() + 7) % 7);
    const serial = value => Date.parse(value + 'T00:00:00Z') / 86400000;
    const steps = Math.max(0, Math.ceil((serial(today) - serial(day(first))) / interval));
    due = shift(first, steps * interval);
    advance = date => shift(date, interval);
  } else {
    const dayOfMonth = pattern === 'first' ? 1 : pattern === 'last' ? 31 : anchor.getDate();
    const inMonth = (year, month) =>
      new Date(year, month, Math.min(dayOfMonth, new Date(year, month + 1, 0).getDate()));
    advance = date => inMonth(date.getFullYear(), date.getMonth() + 1);
    const earliest = todayDate > anchor ? todayDate : anchor;
    due = inMonth(earliest.getFullYear(), earliest.getMonth());
    if (due < earliest) due = advance(due);
  }
  const completed = new Set(missions.filter(item => item.completedAt).map(item => item.id));
  const occurrenceId = () => pattern === 'daily' ? dailyEntryId(template.id, day(due))
    : 'recurring:' + template.id + ':' + day(due);
  while (pattern !== 'daily' && completed.has(occurrenceId())) due = advance(due);
  const { miniProgress, ...series } = template;
  const date = day(due);
  return { ...series, id: occurrenceId(), seriesId: template.id, due: date, completedAt: null,
    ...(series.miniMissions?.length ? { miniMissions: series.miniMissions.map(item => ({
      ...item, done: miniProgress?.date === date && miniProgress.checked.includes(item.id),
    })) } : {}) };
}

export function recordRecurring(state, id, now = new Date(), completionNote = '') {
  const date = day(now);
  for (const template of state.recurringMissions ?? []) {
    const item = nextRecurringOccurrence(template, state.missions, date);
    if (item.id !== id || template.quantity) continue;
    if (template.recurrence.pattern === 'daily' && (item.due !== date || dailyCompleted(state, template.id, date))) return state;
    const { recurrence, seriesId, pinned, archivedQuantity, ...mission } = item;
    const timestamp = now.toISOString();
    const note = completionNote.trim();
    return { ...unpinRecurring(state, template.id), missions: [...state.missions, { ...mission, quick: true,
      ...(note ? { completionNote: note.slice(0, 1000) } : {}),
      createdAt: timestamp, completedAt: timestamp }] };
  }
  return state;
}

export function pinnedProjectTasks(project, tasks) {
  const ids = project.pinnedTaskIds ?? (project.nextTaskId ? [project.nextTaskId] : []);
  const pinnedIds = new Set([...ids, ...tasks.filter(task => task.pinned).map(task => task.id)]);
  return [...pinnedIds].flatMap(id => tasks.filter(task => task.id === id && !task.completedAt));
}

export function nextProjectTask(project, tasks) {
  return pinnedProjectTasks(project, tasks)[0] ??
    tasks.find(task => !task.completedAt);
}

export function validateRecurrence(rule) {
  if (!rule || !rule.start || !validDue(rule.start) || !Object.hasOwn(recurrenceLabels, rule.pattern)) {
    throw new Error('Escolha uma data inicial e uma frequência válidas.');
  }
  const { start, pattern } = rule;
  if (pattern !== 'weekly' && pattern !== 'fortnight') return { start, pattern };
  const weekday = pattern === 'fortnight' && rule.weekday === undefined ? fromDay(start).getDay() : rule.weekday;
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
    throw new Error('Escolha um dia da semana válido.');
  }
  return { start, pattern, weekday };
}

export function progress(xp, key) {
  let level = 1;
  let remaining = xp;
  const multiplier = key === 'general' ? balance.generalMultiplier : 1;
  const costAt = current => Math.ceil((balance.firstLevelCost + balance.growthPerLevel * (current - 1)) * multiplier);
  let cost = costAt(level);
  while (remaining >= cost && level < titles[key].length) {
    remaining -= cost;
    level++;
    cost = costAt(level);
  }
  const max = level === titles[key].length;
  return { xp, level, title: titles[key][level - 1], remaining, cost, max };
}

// Describe completed bars and the final position after an XP gain.
export function progressPath(fromXp, toXp, key) {
  const start = progress(fromXp, key);
  const end = progress(toXp, key);
  const crossings = [];
  let previous = start;
  while (previous.level < end.level) {
    const next = progress(previous.xp + previous.cost - previous.remaining, key);
    crossings.push({ previous, next });
    previous = next;
  }
  return { start, end, crossings };
}

export function summarize(missions, baseline = []) {
  const totals = Object.fromEntries(tracks.map(key => [key, 0]));
  const levels = [];
  const completed = missions.filter(mission => mission.completedAt)
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt) || a.id.localeCompare(b.id));
  for (const mission of baseline) {
    totals.general += mission.xp;
    const share = Math.ceil(mission.xp / mission.attrs.length);
    for (const key of mission.attrs) totals[key] += share;
  }
  for (const mission of completed) {
    const reward = mission.xp;
    const share = Math.ceil(reward / mission.attrs.length);
    for (const key of ['general', ...mission.attrs]) {
      const before = progress(totals[key], key).level;
      totals[key] += key === 'general' ? reward : share;
      const after = progress(totals[key], key).level;
      for (let level = before + 1; level <= after; level++) {
        levels.push({ key, level, title: titles[key][level - 1], date: mission.completedAt, missionId: mission.id });
      }
    }
  }
  return { completed, levels, totals };
}

export function unlockedTitles(totals) {
  return Object.entries(titles).flatMap(([key, names]) => names.slice(0, progress(totals[key] ?? 0, key).level)
    .map((title, index) => ({ id: key + ":" + (index + 1), title, key })));
}

const subcategoryLists = ['missions', 'fixedMissions', 'dailyMissions', 'recurringMissions', 'goals'];

export function subcategoryNames(state, attribute) {
  const labels = subcategoryLists.flatMap(key => (state[key] ?? []).map(item => item.subcategories?.[attribute]).filter(Boolean));
  return [...new Set([...(state.subcategories?.[attribute] ?? []), ...labels])]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function updateSubcategory(state, attribute, previous, replacement) {
  if (!Object.hasOwn(attributes, attribute) || !subcategoryNames(state, attribute).includes(previous)) return state;
  const name = replacement.trim();
  if (name.length > 60) throw new Error('Use até 60 caracteres para a subcategoria.');
  const next = { ...state, subcategories: { ...state.subcategories,
    [attribute]: [...new Set(subcategoryNames(state, attribute).map(label => label === previous ? name : label).filter(Boolean))],
  } };
  for (const key of subcategoryLists) {
    if (!state[key]) continue;
    next[key] = state[key].map(item => {
      if (item.subcategories?.[attribute] !== previous) return item;
      const subcategories = { ...item.subcategories };
      if (name) subcategories[attribute] = name;
      else delete subcategories[attribute];
      return { ...item, subcategories: Object.keys(subcategories).length ? subcategories : undefined };
    });
  }
  if (state.journalBadges) {
    next.journalBadges = state.journalBadges.flatMap(badge => {
      if (badge.category !== attribute || badge.subcategory !== previous) return [badge];
      return name ? [{ ...badge, subcategory: name }] : [];
    });
  }
  return next;
}

export function missionHistoryKey(mission) {
  const seriesType = ['daily', 'recurring', 'random'].find(type => mission.id.startsWith(type + ':')) ?? '';
  const attributes = mission.attrs.map(key => [key, mission.subcategories?.[key] ?? '']);
  return JSON.stringify([seriesType, mission.name, mission.description, mission.difficulty, mission.xp,
    seriesType === 'recurring' ? '' : mission.due, attributes,
    (mission.miniMissions ?? []).map(item => item.title), Boolean(mission.quick)]);
}

export function setMiniMission(state, missionId, miniId, done, today = day()) {
  if (/^(recurring|daily):/.test(missionId)) {
    const templates = state.recurringMissions ?? [];
    const template = templates.find(item => !item.quantity &&
      nextRecurringOccurrence(item, state.missions, today).id === missionId);
    if (!template?.miniMissions?.some(item => item.id === miniId)) return state;
    const date = missionId.slice(-10);
    const checked = new Set(template.miniProgress?.date === date ? template.miniProgress.checked : []);
    if (done) checked.add(miniId);
    else checked.delete(miniId);
    return { ...state, recurringMissions: templates.map(item => item === template
      ? { ...item, miniProgress: { date, checked: [...checked] } } : item) };
  }
  return { ...state, missions: state.missions.map(mission =>
    mission.id === missionId && !mission.completedAt && mission.miniMissions?.some(item => item.id === miniId)
      ? { ...mission, miniMissions: mission.miniMissions.map(item => item.id === miniId ? { ...item, done } : item) }
      : mission) };
}

export function complete(state, id, date = new Date().toISOString()) {
  const mission = state.missions.find(item => item.id === id);
  if (!mission || mission.completedAt || (mission.project && !projectReady(state.missions, id))) return state;
  return { ...state, missions: state.missions.map(item => {
    if (item.id === id) {
      const { pinned, ...task } = item;
      return { ...task, completedAt: date };
    }
    if (item.id === mission.projectId) {
      const ids = item.pinnedTaskIds ?? (item.nextTaskId ? [item.nextTaskId] : []);
      if (ids.includes(id)) return { ...item, pinnedTaskIds: ids.filter(taskId => taskId !== id) };
    }
    return item;
  }) };
}

export function reopen(state, id) {
  const projectId = state.missions.find(item => item.id === id)?.projectId;
  return { ...state, missions: state.missions.filter(item => item.id !== id || !item.quick)
    .map(item => item.id === id || item.id === projectId ? { ...item, completedAt: null } : item) };
}

export function day(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
export const fromDay = date => new Date(date + 'T00:00:00');
export function shift(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}
export const monday = date => shift(date, -((date.getDay() + 6) % 7));
export function quantitativeGoal(template) {
  const { pattern, start, weekday } = template.recurrence;
  const period = { daily: 'day', weekly: 'week', fortnight: 'fortnight' }[pattern] ?? 'month';
  return { ...template, ...template.quantity, period, anchor: start, weekday };
}

export function unifyRecurring(state) {
  if (!state.dailyMissions?.length && !state.goals?.length) return state;
  const { dailyMissions = [], goals = [], ...rest } = state;
  const recurringMissions = [...(state.recurringMissions ?? [])];
  const ids = new Set(recurringMissions.map(item => item.id));
  for (const daily of dailyMissions) {
    if (ids.has(daily.id)) continue;
    recurringMissions.push({ ...daily, recurrence: { pattern: 'daily', start: '2000-01-01' } });
    ids.add(daily.id);
  }
  for (const goal of goals) {
    if (ids.has(goal.id)) continue;
    const { id, name, xp, attrs, subcategories, period, target, unit, history } = goal;
    recurringMissions.push({ id, name, xp: xp ?? 25, attrs: attrs ?? ['intelligence'], subcategories, description: '',
      difficulty: 'easy', recurrence: period === 'week' ? { pattern: 'weekly', weekday: 1, start: '2000-01-01' }
        : { pattern: 'monthly', start: '2000-01-01' },
      quantity: { target, unit, history, ...(!xp ? { noReward: true } : {}) },
    });
  }
  return { ...rest, recurringMissions };
}

export function goalWindow(period, now = new Date(), goal = {}) {
  if (period === 'day') return { start: day(now), end: day(now) };
  if (period === 'fortnight') {
    const anchor = fromDay(goal.anchor);
    const first = shift(anchor, ((goal.weekday ?? anchor.getDay()) - anchor.getDay() + 7) % 7);
    const ordinal = date => Date.parse(day(date) + 'T00:00:00Z') / 86400000;
    const offset = Math.max(0, Math.floor((ordinal(now) - ordinal(first)) / 14));
    const start = shift(first, offset * 14);
    return { start: day(start), end: day(shift(start, 13)) };
  }
  const start = period === 'week' ? monday(now) : new Date(now.getFullYear(), now.getMonth(), 1);
  const end = period === 'week' ? shift(start, 6) : new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { start: day(start), end: day(end) };
}

export function goalProgress(goal, now = new Date()) {
  const window = goalWindow(goal.period, now, goal);
  const key = [goal.period, goal.unit, window.start].join(':');
  return { ...window, key, value: goal.history?.[key]?.value ?? 0 };
}

export function goalRewardId(goal, now = new Date()) {
  return 'goal:' + goal.id + ':' + goal.period + ':' + goalWindow(goal.period, now, goal).start;
}

export function adjustGoalProgress(state, id, delta, expectedWindow, now = new Date()) {
  const template = (state.recurringMissions ?? []).find(item => item.id === id && item.quantity);
  const goal = template ? quantitativeGoal(template) : (state.goals ?? []).find(item => item.id === id);
  if (!goal || !Number.isSafeInteger(delta) || !delta) throw new Error('Informe um valor válido.');
  const { key, start, end, value } = goalProgress(goal, now);
  if (day(now) < start) throw new Error('Esse período ainda não começou.');
  if (key !== expectedWindow) throw new Error('O período mudou. Atualize a tela e tente novamente.');
  const next = Math.max(0, value + delta);
  if (!Number.isSafeInteger(next)) throw new Error('Esse valor é muito alto.');
  if (next === value) return state;
  const entry = { start, end, value: next, target: goal.target, unit: goal.unit, period: goal.period };
  const missions = state.missions;
  const rewardId = goalRewardId(goal, now);
  const timestamp = now.toISOString();
  const reward = delta > 0 && next >= goal.target && !goal.noReward && goal.xp > 0 && goal.attrs?.length &&
    !missions.some(item => item.id === rewardId) ? [{
      id: rewardId, name: goal.name, description: '', due: '', difficulty: 'easy',
      xp: goal.xp, attrs: goal.attrs, subcategories: goal.subcategories,
      createdAt: timestamp, completedAt: timestamp,
    }] : [];
  const history = { ...goal.history, [key]: entry };
  const nextState = { ...state, missions: reward.length ? [...missions, ...reward] : missions };
  if (template) {
    const updated = { ...nextState, recurringMissions: state.recurringMissions.map(item => item.id === id
      ? { ...item, quantity: { ...item.quantity, history } } : item) };
    return value < goal.target && next >= goal.target ? unpinRecurring(updated, id) : updated;
  }
  return { ...nextState, goals: state.goals.map(item => item.id === id ? { ...item, history } : item) };
}

function unpinRecurring(state, id) {
  if (!state.recurringMissions?.some(item => item.id === id && item.pinned)) return state;
  return { ...state, recurringMissions: state.recurringMissions.map(item => {
    if (item.id !== id) return item;
    const { pinned, ...series } = item;
    return series;
  }) };
}

const validGoalUnit = unit => ['count', 'time'].includes(unit);
const validGoalPeriod = period => ['day', 'week', 'fortnight', 'month'].includes(period);
const positiveGoalNumber = value => Number.isSafeInteger(value) && value > 0;

function readQuantity(value) {
  if (!value || !validGoalUnit(value.unit) || !positiveGoalNumber(value.target)) return;
  const entries = Object.values(value.history ?? {}).filter(entry => entry && validGoalUnit(entry.unit) && validGoalPeriod(entry.period) &&
    typeof entry.start === 'string' && entry.start && validDue(entry.start) && typeof entry.end === 'string' &&
    entry.end >= entry.start && validDue(entry.end) && Number.isSafeInteger(entry.value) && entry.value >= 0 &&
    positiveGoalNumber(entry.target));
  return { unit: value.unit, target: value.target, ...(value.noReward === true ? { noReward: true } : {}),
    history: Object.fromEntries(entries.map(({ start, end, unit, period, value, target }) =>
      [[period, unit, start].join(':'), { start, end, unit, period, value, target }])) };
}

function readGoals(goals) {
  if (!Array.isArray(goals)) return [];
  return [...new Map(goals.filter(goal => goal && typeof goal.id === 'string' && /^[a-z0-9-]{1,80}$/i.test(goal.id) &&
    typeof goal.name === 'string' && goal.name.trim() && goal.name.length <= 100 && validGoalUnit(goal.unit) &&
    validGoalPeriod(goal.period) && positiveGoalNumber(goal.target)).map(({ id, name, unit, period, target, history, xp, attrs, subcategories }) => {
    const tracks = Array.isArray(attrs) ? [...new Set(attrs.filter(key => Object.hasOwn(attributes, key)))] : [];
    const labels = Object.fromEntries(tracks.flatMap(key => {
      const label = subcategories?.[key];
      return typeof label === 'string' && label.trim() && label.length <= 60 ? [[key, label]] : [];
    }));
    const reward = positiveGoalNumber(xp) && xp <= 1000000 && tracks.length
      ? { xp, attrs: tracks, ...(Object.keys(labels).length ? { subcategories: labels } : {}) } : {};

    const entries = Object.values(history ?? {}).filter(entry => entry && validGoalUnit(entry.unit) && validGoalPeriod(entry.period) &&
      typeof entry.start === 'string' && entry.start && validDue(entry.start) && typeof entry.end === 'string' &&
      entry.end >= entry.start && validDue(entry.end) && Number.isSafeInteger(entry.value) && entry.value >= 0 &&
      positiveGoalNumber(entry.target));
    return [id, { id, name, unit, period, target, ...reward, history: Object.fromEntries(entries.map(entry => [
      [entry.period, entry.unit, entry.start].join(':'),
      { start: entry.start, end: entry.end, value: entry.value, unit: entry.unit, period: entry.period, target: entry.target },
    ])) }];
  })).values()];
}

export function bucket(mission, now = new Date()) {
  if (mission.completedAt) return 'done';
  if (!mission.due) return 'bank';
  if (mission.due < day(now)) return 'late';
  return mission.due <= day(shift(now, balance.dueSoonDays)) ? 'soon' : 'active';
}
export function periodStart(period, now = new Date()) {
  const today = fromDay(day(now));
  if (period === 'week') return shift(today, -6);
  if (period === 'month') return shift(today, -29);
  if (period === 'year') return new Date(today.getFullYear(), today.getMonth() - 11, 1);
  return null;
}

export function fixedTimestamp(date, now = new Date()) {
  if (!date || date === day(now)) return now.toISOString();
  if (!validDue(date) || date > day(now)) throw new Error('Escolha uma data válida até hoje.');
  const local = fromDay(date);
  local.setHours(12);
  return local.toISOString();
}

const validStamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
const validDue = value => value === '' || (typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) && day(fromDay(value)) === value);

const markerName = name => typeof name === 'string' && Boolean(name.trim()) && name.length <= 40;

export function journalMarkerNames(state) {
  return [...new Set([
    ...(state.journalMarkers ?? []),
    ...Object.values(state.journal ?? {}).flatMap(entry => entry.markers ?? []),
  ])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function journalEmotionOptions(state) {
  return { ...journalEmotions, ...state.journalEmotionOverrides };
}

const validEmotionOption = (key, value) => /^(?:[a-z]+|custom-[a-z0-9-]+)$/.test(key) &&
  value && typeof value.label === 'string' && value.label.trim() && value.label.length <= 40 &&
  typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color);

export function changeJournalEmotion(state, key, option) {
  const previous = journalEmotionOptions(state)[key];
  if (option && !validEmotionOption(key, option)) throw new Error('Informe um nome e uma cor válidos.');
  if (!option && !previous) return state;
  const journalEmotionOverrides = { ...state.journalEmotionOverrides,
    [key]: option ?? { ...previous, retired: true } };
  const journal = option ? state.journal : Object.fromEntries(Object.entries(state.journal ?? {}).map(([date, entry]) =>
    [date, { ...entry, emotions: entry.emotions.filter(id => id !== key) }]));
  return { ...state, journalEmotionOverrides, journal };
}

export function changeJournalMarker(state, previous, name) {
  if (name && !markerName(name)) throw new Error('Informe um nome de até 40 caracteres.');
  const names = journalMarkerNames(state);
  if (name && names.some(item => item !== previous && item.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) {
    throw new Error('Já existe um marcador com esse nome.');
  }
  const journalMarkers = names.filter(item => item !== previous);
  if (name) journalMarkers.push(name);
  const journal = Object.fromEntries(Object.entries(state.journal ?? {}).map(([date, entry]) =>
    [date, { ...entry, markers: (entry.markers ?? []).map(item => item === previous ? name : item).filter(Boolean) }]));
  const journalBadges = (state.journalBadges ?? []).flatMap(badge =>
    !previous || badge.marker !== previous ? [badge] : name ? [{ ...badge, marker: name }] : []);
  return { ...state, journalMarkers, journal, journalBadges };
}

function validJournalEntry(date, entry, emotions) {
  return Boolean(date && validDue(date) && entry && typeof entry.text === 'string' &&
    entry.text.length <= 10000 && Array.isArray(entry.emotions) && entry.emotions.length <= 2 &&
    new Set(entry.emotions).size === entry.emotions.length &&
    entry.emotions.every(key => Object.hasOwn(emotions, key)) &&
    (entry.photoId === undefined || (typeof entry.photoId === "string" && /^[a-z0-9-]{1,80}$/i.test(entry.photoId))) &&
    (entry.markers === undefined || (Array.isArray(entry.markers) && entry.markers.every(markerName))));
}

export function saveJournalEntry(state, date, entry) {
  if (!validJournalEntry(date, entry, journalEmotionOptions(state))) throw new Error('Revise a anotação e escolha até duas emoções.');
  const journal = { ...state.journal };
  const text = entry.text.trim();
  const names = new Map(journalMarkerNames(state).map(name => [name.toLocaleLowerCase('pt-BR'), name]));
  const markers = new Set();
  for (const raw of entry.markers ?? []) {
    const name = raw.trim();
    const key = name.toLocaleLowerCase('pt-BR');
    if (!names.has(key)) names.set(key, name);
    markers.add(names.get(key));
  }
  if (text || entry.emotions.length || markers.size || entry.photoId) {
    journal[date] = { text, emotions: [...entry.emotions], ...(entry.photoId ? { photoId: entry.photoId } : {}), ...(markers.size ? { markers: [...markers] } : {}) };
  } else delete journal[date];
  return { ...state, journal, ...(names.size ? { journalMarkers: [...names.values()] } : {}) };
}

export function journalActivity(missions, category, subcategory) {
  const result = new Map();
  for (const mission of missions) {
    if (!mission.completedAt || (category && !mission.attrs.includes(category)) ||
        (category && subcategory && mission.subcategories?.[category] !== subcategory)) continue;
    const date = mission.sleep?.date ?? day(new Date(mission.completedAt));
    const daily = result.get(date) ?? { count: 0, xp: 0 };
    daily.count++;
    daily.xp += category ? Math.ceil(mission.xp / mission.attrs.length) : mission.xp;
    result.set(date, daily);
  }
  return result;
}

export function validJournalBadge(badge) {
  return badge && typeof badge.id === 'string' && Boolean(badge.id) &&
    (badge.name === undefined || (typeof badge.name === 'string' && Boolean(badge.name.trim()) && badge.name.length <= 40)) &&
    (badge.marker === undefined
      ? Object.hasOwn(attributes, badge.category) && typeof badge.subcategory === 'string' && badge.subcategory.length <= 60
      : markerName(badge.marker) && badge.category === undefined && badge.subcategory === undefined) &&
    /^#[0-9a-f]{6}$/i.test(badge.color) && Object.hasOwn(journalBadgeIcons, badge.icon);
}

export function visibleJournalBadges(state, filter = '') {
  const badges = state.journalBadges ?? [];
  if (filter === 'none') return [];
  const selected = badges.find(badge => 'badge:' + badge.id === filter);
  return selected ? [selected] : badges;
}

export function journalBadgesByDay(missions, badges, month, journal = {}) {
  const dates = new Map();
  for (const mission of missions) {
    if (!mission.completedAt) continue;
    const date = mission.sleep?.date ?? day(new Date(mission.completedAt));
    if (month && !date.startsWith(month + '-')) continue;
    const matched = badges.filter(badge => !badge.marker && mission.attrs.includes(badge.category) &&
      (!badge.subcategory || mission.subcategories?.[badge.category] === badge.subcategory));
    if (!matched.length) continue;
    if (!dates.has(date)) dates.set(date, new Set());
    for (const badge of matched) dates.get(date).add(badge);
  }
  const markerBadges = badges.filter(badge => badge.marker);
  if (markerBadges.length) {
    for (const [date, entry] of Object.entries(journal)) {
      if (month && !date.startsWith(month + '-')) continue;
      const matched = markerBadges.filter(badge => entry.markers?.includes(badge.marker));
      if (!matched.length) continue;
      if (!dates.has(date)) dates.set(date, new Set());
      for (const badge of matched) dates.get(date).add(badge);
    }
  }
  return dates;
}

export function setListItemDone(state, cardId, itemId, done) {
  return { ...state, listCards: (state.listCards ?? []).map(card => card.id === cardId
    ? { ...card, items: card.items.map(item => item.id === itemId ? { ...item, done } : item) }
    : card) };
}

function readListCards(cards) {
  const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 80;
  const validName = (value, length) => typeof value === 'string' && value.trim() && value.length <= length;
  const unique = entries => [...new Map(entries.map(entry => [entry.id, entry])).values()];
  return unique(cards.filter(card => card && validId(card.id) && validName(card.name, 60) &&
    Object.hasOwn(listIcons, card.icon) && typeof card.color === 'string' && /^#[0-9a-f]{6}$/i.test(card.color) &&
    Array.isArray(card.items)).map(({ id, name, icon, color, items }) => ({
    id, name, icon, color, items: unique(items.filter(item => item && validId(item.id) && validName(item.name, 100))
      .map(({ id, name, done }) => ({ id, name, done: done === true }))),
  })));
}

function readPhotoFrame(photo) {
  if (photo && typeof photo.photoId === 'string' && /^[a-z0-9-]{1,80}$/i.test(photo.photoId) &&
      Number.isFinite(photo.zoom) && photo.zoom >= 1 && photo.zoom <= 3 &&
      [0, 90, 180, 270].includes(photo.rotation) &&
      [photo.x, photo.y].every(value => Number.isFinite(value) && value >= 0 && value <= 100)) {
    const { photoId, zoom, rotation, x, y } = photo;
    return { photoId, zoom, rotation, x, y };
  }
}

export function parseBackup(raw) {
  const data = JSON.parse(raw);
  if (data?.version !== 1 || typeof data.player !== 'string' ||
      !data.player.trim() || data.player.length > 40 || !Array.isArray(data.missions)) {
    throw new Error('Formato de backup inválido ou versão incompatível.');
  }
  const readMission = (item, ids) => {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id) ||
        typeof item.name !== 'string' || !item.name.trim() || item.name.length > 100 ||
        typeof item.description !== 'string' || item.description.length > 1000 ||
        !Object.hasOwn(difficulties, item.difficulty) || !Number.isSafeInteger(item.xp) ||
        item.xp < (item.sleep ? 0 : 1) || item.xp > 1000000 || !validDue(item.due) ||
        (item.quick !== undefined && (item.quick !== true || item.completedAt === null)) ||
        !validStamp(item.createdAt) || (item.completedAt !== null &&
          (!validStamp(item.completedAt) || item.completedAt < item.createdAt)) ||
        !Array.isArray(item.attrs) || !item.attrs.length || new Set(item.attrs).size !== item.attrs.length ||
        !item.attrs.every(key => Object.hasOwn(attributes, key))) {
      throw new Error('O backup contém uma missão inválida ou repetida.');
    }
    let sleep;
    if (item.sleep !== undefined) {
      const { date, minutes, mood, dailyId } = item.sleep ?? {};
      if (!date || !validDue(date) || item.id !== 'sleep:' + date || !item.completedAt || item.quick !== true ||
          item.attrs.length !== 1 || item.attrs[0] !== 'vitality' || !Number.isInteger(minutes) || minutes < 1 ||
          minutes > 1440 || item.xp > Math.max(sleepXp(minutes), Math.floor(minutes / 60)) || typeof dailyId !== 'string' ||
          (mood !== '' && !Object.hasOwn(sleepMoods, mood))) throw new Error('O backup contém um registro de sono inválido.');
      sleep = { date, minutes, mood, dailyId };
    }
    ids.add(item.id);
    const { id, name, description, due, difficulty, xp, attrs, createdAt, completedAt } = item;
    const subcategories = Object.fromEntries(attrs.flatMap(key => {
      const label = item.subcategories?.[key];
      return typeof label === 'string' && label.trim() && label.length <= 60 ? [[key, label]] : [];
    }));
    const miniMissions = item.miniMissions;
    if (miniMissions !== undefined && (!Array.isArray(miniMissions) ||
      miniMissions.some(mini => !mini || typeof mini.id !== 'string' || !mini.id ||
        typeof mini.title !== 'string' || !mini.title.trim() || mini.title.length > 100 || typeof mini.done !== 'boolean') ||
      new Set(miniMissions.map(mini => mini.id)).size !== miniMissions.length)) {
      throw new Error('O backup contém uma mini missão inválida.');
    }
    return { id, name, description, due, difficulty, xp, attrs, createdAt, completedAt,
      ...(item.pinned === true && !completedAt ? { pinned: true } : {}),
      ...(typeof item.completionNote === 'string' && item.completionNote.length <= 1000 && item.completionNote.trim() ? { completionNote: item.completionNote.trim() } : {}),
      ...(miniMissions?.length ? { miniMissions: miniMissions.map(({ id, title, done }) => ({ id, title, done })) } : {}),
      ...(item.quick ? { quick: true } : {}),
      ...(sleep ? { sleep } : {}),
      ...(Object.keys(subcategories).length ? { subcategories } : {}),
      ...(item.project === true ? { project: true, ...(Array.isArray(item.pinnedTaskIds) ? { pinnedTaskIds: [...new Set(item.pinnedTaskIds.filter(id => typeof id === 'string'))].slice(0, 3) } : {}), ...(typeof item.nextTaskId === 'string' ? { nextTaskId: item.nextTaskId } : {}) } : {}),
      ...(typeof item.projectId === 'string' ? { projectId: item.projectId, ...(typeof item.projectGroup === "string" && item.projectGroup.trim() && item.projectGroup.length <= 60 ? { projectGroup: item.projectGroup.trim() } : {}) } : {}) };
  };
  const ids = new Set();
  const missions = data.missions.map(item => readMission(item, ids));
  const restored = { version: 1, player: data.player, missions };
  if (typeof data.pinnedRandomId === 'string' && /^random:\d{4}-\d{2}-\d{2}$/.test(data.pinnedRandomId)) restored.pinnedRandomId = data.pinnedRandomId;
  if (Array.isArray(data.goals)) restored.goals = readGoals(data.goals);
  if (Array.isArray(data.listCards)) restored.listCards = readListCards(data.listCards);
  const profilePhoto = readPhotoFrame(data.profilePhoto);
  if (profilePhoto) restored.profilePhoto = profilePhoto;
  if (Array.isArray(data.notebooks)) {
    restored.notebooks = [...new Map(data.notebooks.filter(book => book &&
      typeof book.id === 'string' && /^[a-z0-9-]{1,80}$/i.test(book.id) &&
      typeof book.name === 'string' && book.name.trim() && book.name.length <= 60 &&
      typeof book.description === 'string' && book.description.length <= 240 &&
      typeof book.notes === 'string' && book.notes.length <= 30000 &&
      typeof book.color === 'string' && /^#[0-9a-f]{6}$/i.test(book.color) &&
      Object.hasOwn(listIcons, book.icon)).map(({ id, name, description, notes, color, icon, cover }) => {
      const photo = readPhotoFrame(cover);
      return [id, { id, name, description, notes, color, icon, ...(photo ? { cover: photo } : {}) }];
    })).values()];
  }
  if (Array.isArray(data.journalBadges)) {
    restored.journalBadges = [...new Map(data.journalBadges.filter(validJournalBadge).map(
      ({ id, name, category, subcategory, marker, color, icon }) => [id, {
        id, name: name ?? (marker || subcategory || attributes[category].name), color, icon,
        ...(marker ? { marker } : { category, subcategory }),
      }])).values()];
  }
  if (Array.isArray(data.customMissionXp)) {
    const values = [...new Set(data.customMissionXp.filter(xp => Number.isSafeInteger(xp) && xp >= 1 && xp <= 1000000))].sort((a, b) => a - b);
    if (values.length) restored.customMissionXp = values;
  }
  if (missions.some(item => item.completedAt && item.id === data.favoriteMission)) restored.favoriteMission = data.favoriteMission;
  if (Object.hasOwn(attributes, data.favoriteAttribute)) restored.favoriteAttribute = data.favoriteAttribute;
  if (typeof data.favoriteTitle === "string" && /^(general|[a-z]+):[1-9][0-9]*$/.test(data.favoriteTitle)) restored.favoriteTitle = data.favoriteTitle;
  const projects = new Map(missions.filter(item => item.project).map(item => [item.id, item]));
  for (const item of missions) {
    if (!item.projectId) continue;
    const parent = projects.get(item.projectId);
    if (item.project || item.quick || !parent) {
      throw new Error('O backup contém uma tarefa de projeto incompatível.');
    }
  }
  for (const project of projects.values()) {
    if (project.completedAt && !projectReady(missions, project.id)) {
      throw new Error('O backup contém um projeto concluído com tarefas pendentes.');
    }
  }
  for (const key of ['fixedMissions', 'dailyMissions', 'recurringMissions']) {
    if (data[key] === undefined) continue;
    if (!Array.isArray(data[key])) throw new Error('Lista de modelos inválida.');
    const templateIds = new Set();
    restored[key] = data[key].map(item => {
      const { id, name, description, difficulty, xp, attrs, subcategories, miniMissions } = readMission({
        ...item, due: '', createdAt: '2000-01-01T00:00:00.000Z', completedAt: null, quick: undefined,
      }, templateIds);
      const template = { id, name, description, difficulty, xp, attrs, ...(subcategories ? { subcategories } : {}) };
      if (key === 'recurringMissions') {
        template.recurrence = validateRecurrence(item.recurrence);
        if (item.pinned === true) template.pinned = true;
        const quantity = readQuantity(item.quantity);
        if (quantity) template.quantity = quantity;
        const archivedQuantity = readQuantity(item.archivedQuantity);
        if (archivedQuantity) template.archivedQuantity = archivedQuantity;
        if (miniMissions?.length) template.miniMissions = miniMissions;
        const progress = item.miniProgress;
        if (typeof progress?.date === 'string' && progress.date && validDue(progress.date) && Array.isArray(progress.checked)) {
          template.miniProgress = { date: progress.date, checked: [...new Set(progress.checked)]
            .filter(id => miniMissions?.some(item => item.id === id)) };
        }
      }
      return template;
    });
  }
  if (data.subcategories !== undefined) {
    restored.subcategories = Object.fromEntries(Object.keys(attributes).flatMap(key => {
      const values = data.subcategories?.[key];
      return Array.isArray(values)
        ? [[key, [...new Set(values.filter(label => typeof label === 'string' && label.trim() && label.length <= 60))]]]
        : [];
    }));
  }
  if (data.sleepSettings !== undefined) {
    const { goal, dailyId } = data.sleepSettings ?? {};
    if (!Number.isInteger(goal) || goal < 1 || goal > 1440 || typeof dailyId !== 'string') {
      throw new Error('O backup contém uma configuração de sono inválida.');
    }
    restored.sleepSettings = { goal, dailyId };
  }
  if (data.journalEmotionOverrides && typeof data.journalEmotionOverrides === 'object') {
    restored.journalEmotionOverrides = Object.fromEntries(Object.entries(data.journalEmotionOverrides)
      .filter(([key, value]) => validEmotionOption(key, value))
      .map(([key, { label, color, retired }]) => [key, { label, color, ...(retired === true ? { retired: true } : {}) }]));
  }
  if (data.journal !== undefined) {
    if (!data.journal || typeof data.journal !== 'object' || Array.isArray(data.journal)) {
      throw new Error('O backup contém um diário inválido.');
    }
    restored.journal = Object.fromEntries(Object.entries(data.journal).map(([date, entry]) => {
      if (!validJournalEntry(date, entry, journalEmotionOptions(restored))) throw new Error('O backup contém uma anotação inválida.');
      return [date, { text: entry.text, emotions: entry.emotions,
        ...(entry.photoId ? { photoId: entry.photoId } : {}),
        ...(entry.markers?.length ? { markers: [...new Set(entry.markers)] } : {}) }];
    }));
  }
  if (data.journalMarkers !== undefined) {
    if (!Array.isArray(data.journalMarkers) || !data.journalMarkers.every(markerName)) {
      throw new Error('O backup contém marcadores inválidos.');
    }
    restored.journalMarkers = [...new Set(data.journalMarkers)];
  }
  return restored;
}
