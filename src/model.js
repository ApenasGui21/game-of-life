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
    id: 'sleep:' + date, name: 'Registro de sono', description: '',
    difficulty: 'trivial', xp, attrs: ['vitality'], due: '',
    quick: true, createdAt: timestamp, completedAt: timestamp,
    sleep: { date, minutes, mood, dailyId: linkedId },
  };
  return { ...state, missions: [...state.missions.filter(item => item.id !== mission.id), mission] };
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
  return { ...state, missions: [...state.missions, {
    ...mission, due: '', quick: true, createdAt: timestamp, completedAt: timestamp,
  }] };
}

export const recurrenceLabels = {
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
  if (pattern === 'weekly' || pattern === 'fortnight') {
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
  const occurrenceId = () => 'recurring:' + template.id + ':' + day(due);
  while (completed.has(occurrenceId())) due = advance(due);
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
    if (item.id !== id) continue;
    const { recurrence, seriesId, ...mission } = item;
    const timestamp = now.toISOString();
    const note = completionNote.trim();
    return { ...state, missions: [...state.missions, { ...mission, quick: true,
      ...(note ? { completionNote: note.slice(0, 1000) } : {}),
      createdAt: timestamp, completedAt: timestamp }] };
  }
  return state;
}

export function pinnedProjectTasks(project, tasks) {
  const ids = project.pinnedTaskIds ?? (project.nextTaskId ? [project.nextTaskId] : []);
  return ids.flatMap(id => tasks.filter(task => task.id === id && !task.completedAt));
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

const subcategoryLists = ['missions', 'fixedMissions', 'dailyMissions', 'recurringMissions'];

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
  const attributes = [...mission.attrs].sort().map(key => [key, mission.subcategories?.[key] ?? '']);
  return JSON.stringify([seriesType, mission.name, mission.description, mission.difficulty, mission.xp,
    seriesType === 'recurring' ? '' : mission.due, attributes,
    (mission.miniMissions ?? []).map(item => item.title), Boolean(mission.quick)]);
}

export function setMiniMission(state, missionId, miniId, done, today = day()) {
  if (missionId.startsWith('recurring:')) {
    const templates = state.recurringMissions ?? [];
    const template = templates.find(item => missionId.startsWith('recurring:' + item.id + ':') &&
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
  return { ...state, missions: state.missions.map(item => item.id === id ? { ...item, completedAt: date } : item) };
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

function validJournalEntry(date, entry) {
  return Boolean(date && validDue(date) && entry && typeof entry.text === 'string' &&
    entry.text.length <= 10000 && Array.isArray(entry.emotions) && entry.emotions.length <= 2 &&
    new Set(entry.emotions).size === entry.emotions.length &&
    entry.emotions.every(key => Object.hasOwn(journalEmotions, key)) &&
    (entry.photoId === undefined || (typeof entry.photoId === "string" && /^[a-z0-9-]{1,80}$/i.test(entry.photoId))) &&
    (entry.markers === undefined || (Array.isArray(entry.markers) && entry.markers.every(markerName))));
}

export function saveJournalEntry(state, date, entry) {
  if (!validJournalEntry(date, entry)) throw new Error('Revise a anotação e escolha até duas emoções.');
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
  if (data.journal !== undefined) {
    if (!data.journal || typeof data.journal !== 'object' || Array.isArray(data.journal)) {
      throw new Error('O backup contém um diário inválido.');
    }
    restored.journal = Object.fromEntries(Object.entries(data.journal).map(([date, entry]) => {
      if (!validJournalEntry(date, entry)) throw new Error('O backup contém uma anotação inválida.');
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
