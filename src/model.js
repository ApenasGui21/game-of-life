import { attributes, difficulties, balance } from './config.js';
import { titles } from './titles.js';

export const tracks = ['general', ...Object.keys(attributes)];
export const trackName = key => attributes[key]?.name || 'Nível geral';
export const fresh = () => ({ version: 1, player: 'Guilherme', missions: [] });
export function progress(xp, key) {
  let level = 1;
  let remaining = xp;
  let cost = balance.firstLevelCost;
  while (remaining >= cost && level < titles[key].length) {
    remaining -= cost;
    level++;
    cost += balance.growthPerLevel;
  }
  const max = level === titles[key].length;
  return { xp, level, title: titles[key][level - 1], remaining, cost, max };
}

export function summarize(missions, baseline = []) {
  const totals = Object.fromEntries(tracks.map(key => [key, 0]));
  const levels = [];
  const completed = missions.filter(mission => mission.completedAt)
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt) || a.id.localeCompare(b.id));
  for (const mission of baseline) {
    for (const key of ['general', ...mission.attrs]) totals[key] += mission.xp;
  }
  for (const mission of completed) {
    for (const key of ['general', ...mission.attrs]) {
      const before = progress(totals[key], key).level;
      totals[key] += mission.xp;
      const after = progress(totals[key], key).level;
      for (let level = before + 1; level <= after; level++) {
        levels.push({ key, level, title: titles[key][level - 1], date: mission.completedAt, missionId: mission.id });
      }
    }
  }
  return { completed, levels, totals };
}

export function complete(state, id, date = new Date().toISOString()) {
  const mission = state.missions.find(item => item.id === id);
  if (!mission || mission.completedAt) return state;
  return { ...state, missions: state.missions.map(item => item.id === id ? { ...item, completedAt: date } : item) };
}

export function reopen(state, id) {
  return { ...state, missions: state.missions.map(item => item.id === id ? { ...item, completedAt: null } : item) };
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
  if (period === 'week') return monday(today);
  if (period === 'month') return new Date(today.getFullYear(), today.getMonth(), 1);
  if (period === 'year') return new Date(today.getFullYear(), 0, 1);
  return null;
}

const validStamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
const validDue = value => value === '' || (typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) && day(fromDay(value)) === value);

export function parseBackup(raw) {
  const data = JSON.parse(raw);
  if (data?.version !== 1 || typeof data.player !== 'string' ||
      !data.player.trim() || data.player.length > 40 || !Array.isArray(data.missions)) {
    throw new Error('Formato de backup inválido ou versão incompatível.');
  }
  const ids = new Set();
  const missions = data.missions.map(item => {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id) ||
        typeof item.name !== 'string' || !item.name.trim() || item.name.length > 100 ||
        typeof item.description !== 'string' || item.description.length > 1000 ||
        !Object.hasOwn(difficulties, item.difficulty) || !Number.isSafeInteger(item.xp) ||
        item.xp < 1 || item.xp > 1000000 || !validDue(item.due) ||
        !validStamp(item.createdAt) || (item.completedAt !== null &&
          (!validStamp(item.completedAt) || item.completedAt < item.createdAt)) ||
        !Array.isArray(item.attrs) || !item.attrs.length || new Set(item.attrs).size !== item.attrs.length ||
        !item.attrs.every(key => Object.hasOwn(attributes, key))) {
      throw new Error('O backup contém uma missão inválida ou repetida.');
    }
    ids.add(item.id);
    const { id, name, description, due, difficulty, xp, attrs, createdAt, completedAt } = item;
    return { id, name, description, due, difficulty, xp, attrs, createdAt, completedAt };
  });
  return { version: 1, player: data.player, missions };
}
