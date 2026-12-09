import { attributes, missionXpOptions, journalEmotions } from './config.js';
import { complete, day, fromDay, journalActivity, journalMarkerNames, saveJournalEntry, dailyEntryId, deleteMission, fixedMissions, fixedTimestamp, recordDaily, recordFixed, recordRandom, recordSleep, randomMission, parseBackup, progressPath, reopen, summarize, trackName } from './model.js';
import { load, loadStatusXp, saveStatusXp, update, watch } from './storage.js';
import { status, missions, evolution, fixedList, escape, sleepView, journalView } from './view.js';

const $ = selector => document.querySelector(selector);
const screen = $('#screen');
const editor = $('#editor');
const quick = $('#quick');
const quickCategory = $('#quick-category');
let editorMode = 'mission';
let taskParent = null;
const form = $('#mission-form');
const settings = $('#settings');
const views = { status, missions, evolution, sleep: sleepView, journal: journalView };
let state;
let editing = null;
let missionView = 'deadline';
let missionVisibility = 'all';
const collapsedGroups = new Set(['done', 'done-daily', 'done-random']);
let period = 'all';
let showAttributeDescriptions = false;
const opened = new Date();
let sleepDate = day(opened);
const journalFilter = { month: day(opened).slice(0, 7), category: '', subcategory: '', showXp: false, marker: '', recentLimit: 7 };
const sleepFilter = { period: 'week', month: opened.getMonth(), year: opened.getFullYear() };
let toastTimer;
let confirmAction;
let pendingInstall;
let busy = false;
const number = new Intl.NumberFormat('pt-BR');

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let seenStatusXp = loadStatusXp();
let statusRender = 0;

function currentView() {
  const hash = location.hash.slice(1);
  return Object.hasOwn(views, hash) ? hash : 'status';
}

function render() {
  const view = currentView();
  const version = ++statusRender;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (state) {
    screen.innerHTML = view === 'missions' ? missions(state, missionView, collapsedGroups, missionVisibility)
      : view === 'sleep' ? sleepView(state, sleepFilter, sleepDate)
      : view === 'journal' ? journalView(state, journalFilter)
      : view === 'status' ? status(state, showAttributeDescriptions) : views[view](state, period);
    if (view === 'status') void animateStatus(summarize(state.missions).totals, version);
  } else {
    screen.innerHTML = '<h1>Progresso indisponível</h1><p class="card empty">Confira o acesso ao armazenamento do navegador ou restaure um backup em Configurações.</p>';
  }
}
function refresh() {
  try { state = load(); } catch { state = undefined; }
  render();
}
function notify(message) {
  const toast = $('#toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('visible');
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4000);
}
function chooseConfirmation(title, copy, action) {
  $('#confirm-title').textContent = title;
  $('#confirm-copy').textContent = copy;
  confirmAction = action;
  $('#confirm-dialog').showModal();
}
async function perform(action) {
  if (busy) return;
  busy = true;
  try { await action(); }
  catch (error) { notify(error.message || 'Não foi possível salvar as alterações.'); }
  finally { busy = false; }
}
async function save(transform, { completion = false } = {}) {
  const result = await update(transform);
  state = result.next;
  if (!completion || currentView() !== 'status') render();
  return result;
}

$('#attribute-choices').innerHTML = Object.entries(attributes).map(([key, attr]) =>
  `<label class="choice" style="--tone:${attr.color}"><input type="checkbox" name="attrs" value="${key}"><span>${attr.icon} ${attr.name}</span></label>`).join('');
quickCategory.innerHTML = Object.entries(attributes).map(([key, attr]) =>
  `<option value="${key}">${attr.name}</option>`).join('');
function showFixedList() {
  if (state) $('#quick-list').innerHTML = fixedList(fixedMissions(state), quickCategory.value);
}
quickCategory.addEventListener('change', showFixedList);
const quickDate = $('#quick-date');
const subcategoryFields = $('#subcategory-fields');

$('#new-fixed').addEventListener('click', () => {
  quick.close();
  openEditor(null, { mode: 'fixed', fixedCategory: quickCategory.value });
});
$('#quick-list').addEventListener('click', event => {
  const button = event.target.closest('[data-template]');
  if (button) void perform(() => saveFixed(button.dataset.template, null, quick, quickDate.value));
});

function withSubcategories(current, labels) {
  if (!labels || !Object.keys(labels).length) return current;
  const subcategories = { ...current.subcategories };
  for (const [key, label] of Object.entries(labels)) {
    subcategories[key] = [...new Set([...(subcategories[key] ?? []), label])];
  }
  return { ...current, subcategories };
}

async function saveFixed(templateId, draft, dialog, date) {
  const id = crypto.randomUUID();
  const timestamp = fixedTimestamp(date);
  const result = await save(current =>
    recordFixed(withSubcategories(current, draft?.subcategories), templateId, id, timestamp, draft),
    { completion: true });
  const entry = result.next.missions.find(item => item.id === id);
  if (!entry) throw new Error('Não foi possível registrar essa missão fixa.');
  dialog.close();
  await reward(entry, result.previous, result.next);
}

function syncSubcategoryFields() {
  for (const checkbox of form.querySelectorAll('[name="attrs"]')) {
    subcategoryFields.querySelector('[data-subcategory="' + checkbox.value + '"]').hidden = !checkbox.checked;
  }
}

function setupSubcategoryFields(mission, parent) {
  subcategoryFields.innerHTML = Object.entries(attributes).map(([key, attr]) => {
    const selected = mission?.subcategories?.[key] ?? parent?.subcategories?.[key];
    const options = [...new Set([...(state.subcategories?.[key] ?? []), ...(selected ? [selected] : [])])];
    return `<div class="subcategory-field" data-subcategory="${key}">
      <label>Subcategoria de ${attr.name} <small>(opcional)</small>
        <select><option value="">Sem subcategoria</option>${options.map(label =>
          `<option value="${escape(label)}"${selected === label ? ' selected' : ''}>${escape(label)}</option>`).join('')}</select>
      </label>
      <details><summary>＋ Nova subcategoria</summary>
        <label>Nome<input type="text" maxlength="60" placeholder="Ex. Inglês"></label>
      </details>
    </div>`;
  }).join('');
  syncSubcategoryFields();
}

form.addEventListener('change', event => {
  if (event.target.name === 'attrs') syncSubcategoryFields();
});

function openEditor(mission, { mode = 'mission', fixedCategory, parent } = {}) {
  if (!state) return;
  editorMode = mode;
  taskParent = parent?.id ?? mission?.projectId ?? null;
  editing = mission?.id ?? null;
  const dated = mode === 'fixed';
  const labels = { mission: 'missão', fixed: 'missão fixa', daily: 'diária', project: 'projeto', task: 'tarefa' };
  form.reset();
  $('#due-field').hidden = dated || mode === 'daily' || Boolean(mission?.quick);
  $('#fixed-editor-date').hidden = !dated;
  form.elements.recordDay.max = day();
  form.elements.recordDay.value = quickDate.value || day();
  const reward = mission?.xp ?? 25;
  const legacyOption = missionXpOptions.includes(reward) ? '' : `<option value="${reward}">${reward} XP (valor atual)</option>`;
  form.elements.missionXp.innerHTML = missionXpOptions.map(xp =>
    `<option value="${xp}">${xp} XP</option>`).join('') + legacyOption;
  form.elements.missionXp.value = String(reward);
  form.elements.missionXp.disabled = Boolean(mission?.completedAt);
  $('#save-mission').textContent = dated ? 'Salvar fixa e concluir' : 'Salvar ' + labels[mode];
  $('#editor-title').textContent = mission ? 'Editar ' + labels[mode]
    : (mode === 'project' ? 'Novo ' : 'Nova ') + labels[mode];
  $('#form-error').textContent = mission?.completedAt ? 'O XP desta conclusão já foi creditado.' : '';
  form.elements.name.value = mission?.name || '';
  form.elements.description.value = mission?.description || '';
  form.elements.due.value = mission?.due || '';
  const lockAttributes = Boolean(mission?.completedAt || taskParent ||
    (mission?.project && state.missions.some(item => item.projectId === mission.id)));
  for (const input of form.querySelectorAll('[name="attrs"]')) {
    input.checked = Boolean((mission?.attrs ?? parent?.attrs)?.includes(input.value) || input.value === fixedCategory);
    input.disabled = lockAttributes;
  }
  setupSubcategoryFields(mission, parent);
  editor.showModal();
  form.elements.name.focus();
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const name = form.elements.name.value.trim();
  const attrs = [...form.querySelectorAll('[name="attrs"]:checked')].map(input => input.value);
  if (!name || !attrs.length) {
    $('#form-error').textContent = !name ? 'Escreva o nome.' : 'Escolha pelo menos um atributo.';
    return;
  }
  const subcategories = Object.fromEntries(attrs.flatMap(key => {
    const field = subcategoryFields.querySelector('[data-subcategory="' + key + '"]');
    const newLabel = field.querySelector('details[open] input')?.value.trim();
    const label = newLabel || field.querySelector('select').value;
    return label ? [[key, label]] : [];
  }));
  const details = { name, description: form.elements.description.value.trim(), due: form.elements.due.value,
    subcategories: Object.keys(subcategories).length ? subcategories : undefined };
  const difficulty = 'easy';
  const id = editing;
  const mode = editorMode;
  const parentId = taskParent;
  const xp = Number(form.elements.missionXp.value);
  const draft = { ...details, difficulty, attrs, xp };
  if (mode === 'fixed') {
    const date = form.elements.recordDay.value;
    void perform(() => saveFixed(crypto.randomUUID(), draft, editor, date));
    return;
  }
  void perform(async () => {
    await save(current => {
      const next = withSubcategories(current, details.subcategories);
      if (mode === 'daily') {
        const templates = current.dailyMissions ?? [];
        if (id && !templates.some(item => item.id === id)) throw new Error('Esta diária já foi cancelada.');
        const { name, description, subcategories, difficulty, attrs, xp } = draft;
        const template = { id: id ?? crypto.randomUUID(), name, description, subcategories, difficulty, attrs, xp };
        return { ...next, dailyMissions: id ? templates.map(item => item.id === id ? template : item) : [...templates, template] };
      }
      if (!id) {
        const parent = current.missions.find(item => item.id === parentId && item.project);
        if (parentId && (!parent || parent.completedAt)) throw new Error('O projeto não está disponível para novas tarefas.');
        return { ...next, missions: [...current.missions, {
          ...draft, ...(mode === 'project' ? { project: true } : {}),
          ...(parent ? { projectId: parent.id, attrs: parent.attrs } : {}),
          id: crypto.randomUUID(), createdAt: new Date().toISOString(), completedAt: null,
        }] };
      }
      const original = current.missions.find(item => item.id === id);
      if (!original) throw new Error('Esta missão já foi excluída.');
      if (!original.completedAt && form.elements.missionXp.disabled) {
        throw new Error('A missão foi reaberta. Abra a edição novamente.');
      }
      const keepAttributes = original.projectId || (original.project && current.missions.some(item => item.projectId === id));
      if (keepAttributes && original.attrs.join() !== attrs.join()) throw new Error('Os atributos do projeto mudaram. Abra a edição novamente.');
      const changes = original.completedAt ? details : { ...draft, difficulty: original.difficulty };
      return { ...next, missions: current.missions.map(item => item.id === id ? { ...item, ...changes } : item) };
    });
    editor.close();
    notify(id ? 'Alterações salvas' : 'Cadastro salvo');
  });
});

const levelDialog = $('#level-dialog');
levelDialog.addEventListener('cancel', event => event.preventDefault());
const barValue = position => position.max ? position.cost : position.remaining;

function fillBar(bar, from, to, duration, active) {
  bar.value = from;
  if (from === to || reducedMotion.matches) {
    bar.value = to;
    return Promise.resolve();
  }
  return new Promise(resolve => {
    let started;
    function frame(time) {
      if (!active()) return resolve();
      started ??= time;
      const fraction = Math.min((time - started) / duration, 1);
      bar.value = from + (to - from) * (fraction * fraction * (3 - 2 * fraction));
      if (fraction < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

async function animateTrack(bar, from, to, active) {
  const { start, end, crossings } = progressPath(from, to, bar.dataset.xpTrack);
  const duration = Math.max(36, 1400 / (crossings.length + 1));
  let position = start;
  for (const { previous, next } of crossings) {
    bar.max = previous.cost;
    await fillBar(bar, barValue(position), previous.cost, duration, active);
    if (!active()) return;
    position = next;
  }
  bar.max = end.cost;
  await fillBar(bar, barValue(position), barValue(end), duration, active);
}

async function animateStatus(totals, version) {
  const active = () => statusRender === version;
  const bars = [...screen.querySelectorAll('[data-xp-track]')].filter(bar => {
    const key = bar.dataset.xpTrack;
    return Number.isSafeInteger(seenStatusXp[key]) && seenStatusXp[key] >= 0 && totals[key] > seenStatusXp[key];
  });
  await Promise.all(bars.map(bar => {
    const key = bar.dataset.xpTrack;
    return animateTrack(bar, seenStatusXp[key], totals[key], active);
  }));
  if (!active()) return;
  seenStatusXp = totals;
  saveStatusXp(totals);
}

function fireworks(colors) {
  const particles = $('#reward-particles');
  particles.replaceChildren();
  for (let i = 0; i < 36; i++) {
    const spark = document.createElement('span');
    const angle = i * Math.PI * 2 / 36;
    const radius = 55 + (i % 5) * 18;
    spark.style.setProperty('--dx', Math.round(Math.cos(angle) * radius) + 'px');
    spark.style.setProperty('--dy', Math.round(Math.sin(angle) * radius) + 'px');
    spark.style.color = colors[i % colors.length];
    particles.append(spark);
  }
}

async function reward(mission, previous, next) {
  const before = summarize(previous.missions).totals;
  const after = summarize(next.missions).totals;
  const sequence = ['general', ...mission.attrs].flatMap(key =>
    progressPath(before[key], after[key], key).crossings.map(crossing => ({ key, ...crossing })));
  if (!sequence.length) {
    if (currentView() === 'status') render();
    return;
  }

  $('#reward-xp').textContent = mission.name + ' · +' + number.format(mission.xp) + ' XP';
  const bar = $('#reward-bar');
  const rank = $('#reward-rank');
  const level = $('#reward-level');
  const particles = $('#reward-particles');
  const allColors = Object.values(attributes).map(attr => attr.color);
  const continueButton = $('#reward-continue');
  continueButton.hidden = true;
  levelDialog.showModal();
  const closed = new Promise(resolve => levelDialog.addEventListener('close', resolve, { once: true }));
  const active = () => levelDialog.open;
  for (const [index, step] of sequence.entries()) {
    if (!active()) break;
    const colors = step.key === 'general' ? allColors : [attributes[step.key].color];
    levelDialog.style.setProperty('--reward-tone', step.key === 'general' ? '#bdadff' : colors[0]);
    levelDialog.toggleAttribute('data-attribute', step.key !== 'general');
    if (step.key === 'general') levelDialog.style.removeProperty('--tone');
    else levelDialog.style.setProperty('--tone', colors[0]);
    $('#reward-track').textContent = trackName(step.key);
    level.textContent = 'Nível ' + step.previous.level;
    rank.textContent = step.previous.title;
    particles.replaceChildren();
    bar.max = step.previous.cost;
    await fillBar(bar, step.previous.remaining, step.previous.cost, 650, active);
    if (!active()) break;
    level.textContent = 'Nível ' + step.next.level;
    rank.textContent = step.next.title;
    if (!reducedMotion.matches) {
      fireworks(colors);
      rank.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }],
        { duration: 660, easing: 'ease-in-out' });
    }
    if (index < sequence.length - 1) await new Promise(resolve => setTimeout(resolve, 1000));
  }
  if (active()) {
    continueButton.hidden = false;
    continueButton.focus();
  }
  await closed;
  particles.replaceChildren();
  if (currentView() === 'status') render();
}

const journalEditor = $('#journal-editor');
const journalForm = $('#journal-form');
const journalChoices = $('#journal-emotions');
let journalDate;
journalChoices.innerHTML = Object.entries(journalEmotions).map(([key, emotion]) =>
  `<label class="choice" style="--tone:${emotion.color}">
    <input type="checkbox" name="emotion" value="${key}"><span>${emotion.label}</span>
  </label>`).join('');

function limitJournalEmotions() {
  const boxes = [...journalChoices.querySelectorAll('input')];
  const limit = boxes.filter(input => input.checked).length >= 2;
  for (const input of boxes) input.disabled = limit && !input.checked;
}
journalChoices.addEventListener('change', limitJournalEmotions);

function openJournalDay(date) {
  journalDate = date;
  const entry = state.journal?.[date];
  journalForm.elements.note.value = entry?.text ?? '';
  journalForm.elements.newMarkers.value = '';
  $('#journal-marker-choices').innerHTML = journalMarkerNames(state).map(name =>
    `<label class="choice"><input type="checkbox" name="marker" value="${escape(name)}"${entry?.markers?.includes(name) ? ' checked' : ''}><span>${escape(name)}</span></label>`).join('');
  for (const input of journalChoices.querySelectorAll('input')) {
    input.checked = entry?.emotions.includes(input.value) ?? false;
  }
  limitJournalEmotions();
  const summary = journalActivity(state.missions).get(date) ?? { count: 0, xp: 0 };
  $('#journal-title').textContent = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(fromDay(date));
  $('#journal-day-summary').textContent = number.format(summary.count) +
    (summary.count === 1 ? ' atividade' : ' atividades') + ' · ' + number.format(summary.xp) + ' XP';
  const completed = state.missions.filter(item => item.completedAt &&
    (item.sleep?.date ?? day(new Date(item.completedAt))) === date)
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  const activityPanel = $('#journal-activities');
  activityPanel.hidden = !completed.length;
  activityPanel.open = true;
  $('#journal-activity-list').replaceChildren(...completed.map(item => {
    const row = document.createElement('li');
    row.textContent = item.name;
    return row;
  }));
  journalEditor.showModal();
  journalForm.elements.note.focus();
}

journalForm.addEventListener('submit', event => {
  event.preventDefault();
  const date = journalDate;
  const data = new FormData(journalForm);
  const markers = [...data.getAll('marker'), ...data.get('newMarkers').split(',').map(item => item.trim()).filter(Boolean)];
  const entry = { text: data.get('note'), emotions: data.getAll('emotion'), markers };
  void perform(async () => {
    await save(current => saveJournalEntry(current, date, entry));
    journalEditor.close();
    screen.querySelector('[data-action="journal-day"][data-id="' + date + '"]')?.focus({ preventScroll: true });
    notify('Diário salvo');
  });
});

screen.addEventListener('submit', event => {
  if (event.target.id !== 'sleep-entry' && event.target.id !== 'sleep-settings') return;
  event.preventDefault();
  const values = new FormData(event.target);
  if (event.target.id === 'sleep-entry') {
    const entry = { date: values.get('date'), mood: values.get('mood'),
      minutes: 60 * Number(values.get('hours')) + Number(values.get('minutes')) };
    void perform(async () => {
      sleepDate = entry.date;
      const result = await save(current => recordSleep(current, entry), { completion: true });
      const mission = result.next.missions.find(item => item.id === 'sleep:' + entry.date);
      await reward(mission, result.previous, result.next);
      notify('Sono registrado');
    });
    return;
  }
  const goal = 60 * Number(values.get('goalHours')) + Number(values.get('goalMinutes'));
  if (!Number.isInteger(goal) || goal < 1 || goal > 1440) { notify('Informe uma meta entre 1 minuto e 24 horas.'); return; }
  const dailyId = values.get('dailyId');
  void perform(async () => {
    await save(current => {
      if (dailyId && !(current.dailyMissions ?? []).some(item => item.id === dailyId && item.attrs.includes('vitality'))) {
        throw new Error('Escolha uma diária de Vitalidade disponível.');
      }
      return { ...current, sleepSettings: { goal, dailyId } };
    });
    notify('Preferências salvas');
  });
});

screen.addEventListener('change', event => {
  const { id, value } = event.target;
  if (id === 'status-show-descriptions') {
    showAttributeDescriptions = event.target.checked;
    for (const item of screen.querySelectorAll('.attribute-description')) item.hidden = !showAttributeDescriptions;
    return;
  }
  if (id === 'journal-marker-filter') {
    journalFilter.marker = value;
    journalFilter.recentLimit = 7;
    render();
    $('#journal-marker-filter').focus({ preventScroll: true });
    return;
  }
  if (id === 'journal-show-xp') {
    journalFilter.showXp = event.target.checked;
    render();
    $('#journal-show-xp').focus({ preventScroll: true });
    return;
  }
  if (id === 'journal-category' || id === 'journal-subcategory') {
    if (id === 'journal-category') {
      journalFilter.category = value;
      journalFilter.subcategory = '';
    } else journalFilter.subcategory = value;
    render();
    document.getElementById(id)?.focus({ preventScroll: true });
    return;
  }
  if (id === 'sleep-date' || id === 'sleep-month' || id === 'sleep-year') {
    if (!value || !event.target.validity.valid) return;
    if (id === 'sleep-date') sleepDate = value;
    if (id === 'sleep-month') sleepFilter.month = Number(value);
    if (id === 'sleep-year') sleepFilter.year = Number(value);
    render();
    document.getElementById(id)?.focus({ preventScroll: true });
    return;
  }
  if (id !== 'mission-visibility') return;
  missionVisibility = event.target.value;
  if (missionVisibility === 'completed') {
    for (const key of ['done', 'done-daily', 'done-random', 'projects']) collapsedGroups.delete(key);
  }
  render();
  $('#mission-visibility').focus({ preventScroll: true });
});

screen.addEventListener('toggle', event => {
  const group = event.target.dataset?.group;
  if (!group) return;
  if (event.target.open) collapsedGroups.delete(group);
  else collapsedGroups.add(group);
}, true);

screen.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || !state) return;
  const { action, id } = button.dataset;
  const mission = state.missions.find(item => item.id === id);
  if (action === 'journal-more') {
    const firstNew = journalFilter.recentLimit;
    journalFilter.recentLimit += 10;
    render();
    screen.querySelectorAll('.journal-entry')[firstNew]?.focus();
  }
  if (action === 'journal-day') openJournalDay(id);
  if (action === 'journal-month') {
    const month = fromDay(journalFilter.month + '-01');
    month.setMonth(month.getMonth() + Number(id));
    journalFilter.month = day(month).slice(0, 7);
    render();
    screen.querySelector('[data-action="journal-month"][data-id="' + id + '"]')?.focus({ preventScroll: true });
  }
  if (action === 'sleep-period') {
    sleepFilter.period = id;
    render();
    screen.querySelector('[data-action="sleep-period"][aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  if (action === 'sleep-edit') {
    sleepDate = id;
    render();
    $('#sleep-date').focus();
  }
  if (action === 'sleep-delete') {
    chooseConfirmation('Remover registro de sono?', 'O registro e o XP associado serão removidos.', async () => {
      await save(current => deleteMission(current, 'sleep:' + id));
      notify('Registro removido');
    });
  }
  if (action === 'mission-view' || action === 'period') {
    if (action === 'mission-view') missionView = id;
    else period = id;
    render();
    screen.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  if (action === 'quick') {
    quickDate.max = day();
    quickDate.value = day();
    showFixedList();
    quick.showModal();
  }
  if (action === 'new') openEditor();
  if (action === 'new-project') openEditor(null, { mode: 'project' });
  if (action === 'new-task' && mission?.project) openEditor(null, { mode: 'task', parent: mission });
  if (action === 'new-daily') openEditor(null, { mode: 'daily' });
  if (action === 'edit' && mission) {
    openEditor(mission, { mode: mission.project ? 'project' : mission.projectId ? 'task' : 'mission' });
  }
  const daily = (state.dailyMissions ?? []).find(item => item.id === id);
  if (action === 'edit-daily' && daily) openEditor(daily, { mode: 'daily' });
  if (action === 'delete-daily' && daily) {
    chooseConfirmation('Cancelar diária?', 'Ela sai da lista dos próximos dias. O XP das conclusões anteriores fica salvo.', async () => {
      await save(current => ({
        ...current, dailyMissions: (current.dailyMissions ?? []).filter(item => item.id !== id),
        ...(current.sleepSettings?.dailyId === id ? { sleepSettings: { ...current.sleepSettings, dailyId: '' } } : {}),
      }));
      notify('Diária cancelada');
    });
  }
  if (action === 'complete-random') {
    const now = new Date();
    if (id !== randomMission(day(now)).id) { render(); return; }
    void perform(async () => {
      const result = await save(current => recordRandom(current, now), { completion: true });
      if (result.next === result.previous) return;
      const entry = result.next.missions.find(item => item.id === id);
      await reward(entry, result.previous, result.next);
    });
  }
  if (action === 'complete-daily' && daily) {
    const now = new Date();
    void perform(async () => {
      const result = await save(current => recordDaily(current, id, now), { completion: true });
      if (result.next === result.previous) return;
      const entry = result.next.missions.find(item => item.id === dailyEntryId(id, day(now)));
      await reward(entry, result.previous, result.next);
    });
  }
  if (action === 'complete' && mission) {
    void perform(async () => {
      const result = await save(current => complete(current, id), { completion: true });
      if (result.next === result.previous) return;
      const updated = result.next.missions.find(item => item.id === id);
      await reward(updated, result.previous, result.next);
    });
  }
  if (action === 'reopen' && mission) {
    chooseConfirmation('Desfazer conclusão?', mission.quick ?
      'O registro sai do histórico e o XP é revertido. A missão fixa continua disponível.' :
      mission.projectId ? 'A tarefa volta a ficar pendente. O XP dela e o bônus do projeto, se recebido, são revertidos.' :
      'A missão volta para a lista e o XP recebido é revertido.', async () => {
      await save(current => reopen(current, id));
      notify('Conclusão desfeita');
    });
  }
  if (action === 'delete' && mission) {
    chooseConfirmation(mission.project ? 'Excluir projeto?' : 'Excluir missão?', mission.project
      ? 'O projeto, suas tarefas e o XP recebido por eles serão removidos.'
      : mission.projectId ? 'A tarefa será removida. O XP dela e o bônus do projeto, se recebido, são revertidos.'
      : 'A missão será removida. Qualquer XP recebido por ela será revertido.', async () => {
      await save(current => deleteMission(current, id));
      notify('Missão excluída');
    });
  }
});

document.addEventListener('click', event => {
  const button = event.target.closest('[data-close]');
  if (button) document.getElementById(button.dataset.close).close();
});
$('#confirm-action').addEventListener('click', () => {
  const action = confirmAction;
  $('#confirm-dialog').close();
  if (action) void perform(action);
});
$('#settings-button').addEventListener('click', () => {
  $('#player-form').elements.player.value = state?.player || '';
  settings.showModal();
});
$('#player-form').addEventListener('submit', event => {
  event.preventDefault();
  const player = event.target.elements.player.value.trim();
  if (!player) return notify('Escreva o nome do jogador.');
  void perform(async () => {
    await save(current => ({ ...current, player }));
    settings.close();
    notify('Nome atualizado');
  });
});
$('#export').addEventListener('click', () => {
  void perform(async () => {
    const backup = new Blob([JSON.stringify(load(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(backup);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'game-of-life-' + day() + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    settings.close();
    notify('Backup exportado');
  });
});
$('#import').addEventListener('click', () => $('#backup-file').click());
$('#backup-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  let backup;
  try { backup = parseBackup(await file.text()); }
  catch {
    $('#offline-status').textContent = 'Arquivo inválido ou incompatível. O progresso foi preservado.';
    return;
  }
  chooseConfirmation('Restaurar backup?', 'O arquivo contém ' + backup.missions.length +
    ' missão(ões). Ele substituirá o progresso deste aparelho.', async () => {
    await update(() => backup, { replace: true });
    seenStatusXp = {};
    saveStatusXp(seenStatusXp);
    refresh();
    settings.close();
    notify('Backup restaurado');
  });
});

document.querySelector('nav a[href="#status"]').addEventListener('click', () => {
  if (location.hash === '#status') render();
});
window.addEventListener('hashchange', () => {
  render();
  window.scrollTo(0, 0);
  screen.focus({ preventScroll: true });
});
let rolloverTimer;
function refreshAtMidnight() {
  clearTimeout(rolloverTimer);
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  rolloverTimer = setTimeout(() => {
    refresh();
    refreshAtMidnight();
  }, midnight - Date.now());
}
refreshAtMidnight();

window.addEventListener('pageshow', refresh);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  refresh();
  refreshAtMidnight();
});
watch(refresh);
refresh();

const offline = $('#offline-status');
if ('serviceWorker' in navigator) {
  offline.textContent = 'Preparando funcionamento offline…';
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready)
    .then(() => { offline.textContent = 'Pronto para usar offline.'; })
    .catch(() => { offline.textContent = 'Abra pelo endereço HTTPS para ativar o modo offline.'; });
} else {
  offline.textContent = 'Modo offline indisponível neste endereço.';
}
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  pendingInstall = event;
  $('#install').hidden = false;
});
$('#install').addEventListener('click', async () => {
  if (!pendingInstall) return;
  await pendingInstall.prompt();
  pendingInstall = null;
  $('#install').hidden = true;
});
window.addEventListener('appinstalled', () => {
  pendingInstall = null;
  $('#install').hidden = true;
});
