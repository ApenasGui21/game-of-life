import { attributes, missionXpOptions, journalBadgeIcons, listIcons } from './config.js';
import { goalRewardId, goalProgress, dailyCompleted, quantitativeGoal, unifyRecurring, adjustGoalProgress, complete, day, fromDay, shift, journalActivity, journalBadgesByDay, visibleJournalBadges, validJournalBadge, journalMarkerNames, journalEmotionOptions, changeJournalEmotion, changeJournalMarker, saveJournalEntry, dailyEntryId, deleteMission, fixedMissions, fixedTimestamp, recordDaily, recurrenceLabels, validateRecurrence, recordRecurring, projectReady, setListItemDone, recordFixed, recordRandom, recordSleep, randomMission, parseBackup, progressPath, progress, reopen, summarize, missionHistoryKey, trackName, unlockedTitles, setMiniMission, subcategoryNames, updateSubcategory } from './model.js';
import { load, loadStatusXp, saveStatusXp, update, watch } from './storage.js';
import { readPhoto, putPhoto, removePhoto, compressPhoto, encodePhoto, decodePhoto } from './photos.js';
import { status, missions, plannedJournalActivities, evolution, fixedList, escape, sleepView, journalView, journalInlineBadges, projectsView, profileHeading, listsView, listItemMarkup, notebookCover } from './view.js';

const $ = selector => document.querySelector(selector);
const screen = $('#screen');
const evolutionHistory = $('#evolution-history');
const editor = $('#editor');
const quick = $('#quick');
const quickCategory = $('#quick-category');
let editorMode = 'mission';
let taskParent = null;
const form = $('#mission-form');
const settings = $('#settings');
const views = { status, missions, evolution, sleep: sleepView, journal: journalView, projects: projectsView, lists: listsView };
let state;
let editing = null;
let missionView = 'category';
let plannedView = 'category';
let missionVisibility = 'open';
const missionSearch = { open: false, query: '' };
const projectSort = { mode: 'name', descending: false };
const missionSort = { mode: 'name', descending: false };
const projectFilters = new Map();
const missionGroupKeys = [...Object.keys(attributes), ...Object.keys(recurrenceLabels).map(key => 'recurring-' + key),
  'daily', 'random', 'upcoming', 'late', 'undated', 'done', 'done-daily', 'done-random', 'done-recurring'];
const collapsedGroups = new Set(missionGroupKeys);
function collapseMissionGroups() {
  for (const key of missionGroupKeys) collapsedGroups.add(key);
}
let period = 'all';
let showAttributeDescriptions = false;
const opened = new Date();
let sleepDate = day(opened);
const journalModes = { 'journal-show-xp': 'showXp', 'journal-show-legend': 'showLegend', 'journal-show-photos': 'showPhotos',
  'journal-show-done': 'showDone', 'journal-show-pending': 'showPending', 'journal-show-records': 'showRecords',
  'journal-show-emotions': 'showEmotions' };
const journalPrefsKey = 'game-of-life:journal-view:' + location.pathname.replace(/index\.html$/, '');
function journalPreferences() {
  try {
    const prefs = JSON.parse(localStorage.getItem(journalPrefsKey));
    return Object.fromEntries(Object.values(journalModes).map(key => [key, typeof prefs?.[key] === "boolean" ? prefs[key] : key === "showDone" || (["showRecords", "showEmotions"].includes(key) && !prefs?.simplified)]));
  } catch { return {}; }
}
const journalFilter = { month: day(opened).slice(0, 7), category: '', subcategory: '', showXp: false, showLegend: false, showDone: true, showRecords: true, showEmotions: true, marker: '', recentLimit: 7, ...journalPreferences() };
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
  if (hash === 'lists/cool') return 'lists';
  if (hash.startsWith('projects/')) return 'projects';
  return Object.hasOwn(views, hash) ? hash : 'status';
}

function render() {
  const view = currentView();
  const version = ++statusRender;
  const scroll = screen.querySelector('.journal-carousel')?.scrollLeft ?? 0;
  for (const img of screen.querySelectorAll('[data-photo-id][src]')) URL.revokeObjectURL(img.src);
  const organizeToggle = $('.organize-toggle');
  if (view === 'projects' || view === 'lists') organizeToggle.setAttribute('aria-current', 'page');
  else organizeToggle.removeAttribute('aria-current');
  for (const link of document.querySelectorAll('.nav-inner a, .organize-panel a')) {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (state) {
    screen.innerHTML = view === 'missions' ? missions(state, missionView, collapsedGroups, missionVisibility, missionSearch, missionSort)
      : view === 'sleep' ? sleepView(state, sleepFilter, sleepDate)
      : view === 'journal' ? journalView(state, journalFilter)
      : view === 'projects' ? projectsView(state, location.hash.split('/')[1], projectFilters.get(location.hash), collapsedGroups, projectSort)
      : view === 'lists' ? listsView(state, location.hash === '#lists/cool')
      : view === 'status' ? status(state, showAttributeDescriptions, collapsedGroups) : views[view](state, period);
    if (evolutionHistory.open) {
      const list = screen.querySelector(`template[data-evolution-history="${evolutionHistory.dataset.kind}"]`);
      if (list) $('#evolution-history-list').replaceChildren(list.content.cloneNode(true));
      else evolutionHistory.close();
    }
    if (view === 'journal') {
      const carousel = screen.querySelector('.journal-carousel');
      if (carousel) carousel.scrollLeft = scroll;
    }
    for (const img of screen.querySelectorAll('[data-photo-id]')) {
      img.loading = 'lazy';
      readPhoto(img.dataset.photoId).then(blob => {
        if (blob && img.isConnected) img.src = URL.createObjectURL(blob);
      }).catch(() => {});
    }
    if (view === 'sleep') {
      for (const wheel of screen.querySelectorAll('[data-wheel]')) {
        setWheelValue(wheel, Number(wheel.getAttribute('aria-valuenow')));
      }
    }
    if (view === 'status') void animateStatus(summarize(state.missions).totals, version);
  } else {
    screen.innerHTML = '<h1>Progresso indisponível</h1><p class="card empty">Confira o acesso ao armazenamento do navegador ou restaure um backup em Configurações.</p>';
  }
}
function refresh() {
  try { state = unifyRecurring(load()); } catch { state = undefined; }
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
  const result = await update(current => transform(unifyRecurring(current)));
  state = result.next;
  if (!completion || currentView() !== 'status') render();
  return result;
}

function mountAttributePicker(container, compact = false) {
  let order = [];
  container.innerHTML = Object.entries(attributes).map(([key, { icon, name, color }]) =>
    `<label class="choice" style="--tone:${color}">
      <input type="checkbox" name="attrs" value="${key}" aria-label="${name}">
      <span aria-hidden="true">${icon}${compact ? '' : ' ' + name}</span>
      <small class="attribute-order" hidden></small>
    </label>`).join('');
  const inputs = [...container.querySelectorAll('input')];
  function renderOrder() {
    for (const input of inputs) {
      const index = order.indexOf(input.value);
      const badge = input.closest('label').querySelector('.attribute-order');
      input.checked = index >= 0;
      badge.hidden = index < 0;
      badge.textContent = index < 0 ? '' : String(index + 1);
      input.setAttribute('aria-label', attributes[input.value].name +
        (index < 0 ? '' : index === 0 ? ', atributo principal' : ', atributo ' + (index + 1)));
    }
  }
  container.addEventListener('change', event => {
    const input = event.target;
    if (!inputs.includes(input)) return;
    if (input.checked) order.push(input.value);
    else order = order.filter(key => key !== input.value);
    renderOrder();
  });
  return {
    set(values, disabled = false) {
      order = [...new Set(values)].filter(key => Object.hasOwn(attributes, key));
      for (const input of inputs) input.disabled = disabled;
      renderOrder();
    },
    values() { return [...order]; },
  };
}

const missionAttributePicker = mountAttributePicker($('#attribute-choices'));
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
  openEditor(null, { mode: 'fixed', fixedCategory: quickCategory.value, recordNote: $("#quick-note").value });
});
$('#quick-list').addEventListener('click', event => {
  const edit = event.target.closest('[data-edit-template]');
  if (edit) {
    const template = fixedMissions(state).find(item => item.id === edit.dataset.editTemplate);
    if (template) openEditor(template, { mode: 'fixed-template' });
    return;
  }
  const button = event.target.closest('[data-template]');
  if (button) void perform(() => saveFixed(button.dataset.template, null, quick, quickDate.value, $("#quick-note").value.trim()));
});

function withSubcategories(current, labels) {
  if (!labels || !Object.keys(labels).length) return current;
  const subcategories = { ...current.subcategories };
  for (const [key, label] of Object.entries(labels)) {
    subcategories[key] = [...new Set([...(subcategories[key] ?? []), label])];
  }
  return { ...current, subcategories };
}

async function saveFixed(templateId, draft, dialog, date, description) {
  const id = crypto.randomUUID();
  const timestamp = fixedTimestamp(date);
  const result = await save(current =>
    recordFixed(withSubcategories(current, draft?.subcategories), templateId, id, timestamp, draft, description),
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
    const options = subcategoryNames(state, key);
    return `<div class="subcategory-field" data-subcategory="${key}">
      <label>Subcategoria de <span class="subcategory-attribute" style="--tone:${attr.color}"><span aria-hidden="true">${attr.icon}</span> ${attr.name}</span>
        <select><option value="">Sem subcategoria</option>${options.map(label =>
          `<option value="${escape(label)}"${selected === label ? ' selected' : ''}>${escape(label)}</option>`).join('')}</select>
      </label>
      <details class="subcategory-create"><summary>＋ Nova subcategoria</summary>
        <div class="subcategory-input"><input type="text" maxlength="60" aria-label="Nova subcategoria de ${attr.name}" placeholder="Ex. Inglês"></div>
      </details>
    </div>`;
  }).join('');
  syncSubcategoryFields();
}

form.addEventListener('change', event => {
  if (event.target.name !== 'attrs') return;
  const field = subcategoryFields.querySelector('[data-subcategory="' + event.target.value + '"]');
  if (reducedMotion.matches) return syncSubcategoryFields();
  const moving = [...form.children].filter(item => item.compareDocumentPosition(subcategoryFields) & Node.DOCUMENT_POSITION_PRECEDING)
    .concat([...subcategoryFields.children].filter(item => !item.hidden && item !== field));
  const startingPositions = moving.map(item => item.getBoundingClientRect().top);
  syncSubcategoryFields();
  if (!field.hidden) field.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' });
  moving.forEach((item, index) => {
    const displacement = startingPositions[index] - item.getBoundingClientRect().top;
    if (displacement) item.animate([{ transform: 'translateY(' + displacement + 'px)' }, { transform: 'translateY(0)' }],
      { duration: 500, easing: 'ease-out' });
  });
});

const recurrencePattern = form.elements.recurrencePattern;
recurrencePattern.innerHTML = Object.entries(recurrenceLabels).map(([key, label]) =>
  `<option value="${key}">${label}</option>`).join('');
const weekdays = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
form.elements.recurrenceWeekday.innerHTML = weekdays.map((name, index) =>
  `<option value="${index}">${name}</option>`).join('');
function syncRecurrenceFields() {
  const isRecurring = !$('#recurrence-fields').hidden;
  const quantity = isRecurring && form.elements.recurrenceMode.value === 'quantity';
  const time = form.elements.recurrenceUnit.value === 'time';
  $('#recurrence-quantity').hidden = !quantity;
  form.elements.recurrenceTarget.disabled = !quantity;
  form.elements.recurrenceTarget.min = time ? String(1 / 60) : '1';
  form.elements.recurrenceTarget.step = time ? 'any' : '1';
  form.elements.recurrenceTarget.required = quantity;
  if (isRecurring) $('#mini-missions-field').hidden = quantity;
  const pattern = recurrencePattern.value;
  $('#recurrence-period-help').textContent = !quantity ? '' : ({
    daily: 'A contagem recomeça todos os dias.',
    weekly: 'A contagem recomeça toda segunda-feira.',
    fortnight: 'A contagem recomeça a cada duas semanas.',
  })[pattern] ?? 'A contagem recomeça no primeiro dia de cada mês.';
  const usesWeekday = recurrencePattern.value === 'fortnight' || (!quantity && recurrencePattern.value === 'weekly');
  const monthly = !$('#recurrence-fields').hidden && recurrencePattern.value === 'monthly' && !quantity;
  $('#recurrence-start').hidden = !monthly;
  form.elements.recurrenceStart.required = monthly;
  $('#recurrence-first-week').hidden = recurrencePattern.value !== 'fortnight';
  $('#recurrence-weekday').hidden = !usesWeekday;
  form.elements.recurrenceWeekday.required = !$('#recurrence-fields').hidden && usesWeekday;
}
recurrencePattern.addEventListener('change', syncRecurrenceFields);
form.elements.recurrenceMode.addEventListener('change', syncRecurrenceFields);
form.elements.recurrenceUnit.addEventListener('change', syncRecurrenceFields);

function syncRecordDate() {
  const dated = editorMode === 'fixed' || form.dataset.completed === 'true' || (!$('#complete-on-create-field').hidden && form.elements.completeOnCreate.checked);
  $('#fixed-editor-date').hidden = !dated;
  form.elements.recordDay.required = dated;
}
form.elements.completeOnCreate.addEventListener('change', syncRecordDate);

const miniEditor = $('#mini-missions-editor');

function addMiniMissionRow(item, focus = false) {
  const row = document.createElement('div');
  row.className = 'mini-editor-row';
  row.dataset.miniId = item?.id ?? crypto.randomUUID();
  const input = document.createElement('input');
  input.placeholder = 'Título da mini missão';
  input.setAttribute('aria-label', 'Título da mini missão');
  input.maxLength = 100;
  input.value = item?.title ?? '';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'soft';
  remove.textContent = '×';
  remove.setAttribute('aria-label', 'Remover mini missão');
  remove.addEventListener('click', () => {
    row.remove();
    $('#add-mini-mission').focus();
  });
  row.append(input, remove);
  miniEditor.append(row);
  if (focus) remove.focus();
}

$('#add-mini-mission').addEventListener('click', () => addMiniMissionRow(null, true));

form.elements.projectGroupPicker.addEventListener('change', event => {
  $('#project-group-new').hidden = event.target.value !== 'new';
});

let missionListSource;

function openEditor(mission, { mode = 'mission', fixedCategory, parent, recordNote = '', listSource } = {}) {
  if (!state) return;
  editorMode = mode;
  missionListSource = listSource;
  taskParent = parent?.id ?? mission?.projectId ?? null;
  editing = mission?.id ?? null;
  const undoButton = $('#undo-edited-mission');
  const completionId = mode === 'daily' && mission ? dailyEntryId(mission.id, day()) : editing;
  undoButton.dataset.id = completionId ?? '';
  undoButton.hidden = !state.missions.some(item => item.id === completionId && item.completedAt);
  const deleteButton = $('#delete-edited-mission');
  deleteButton.hidden = !editing;
  deleteButton.textContent = {
    'fixed-template': 'Excluir missão fixa', 'quick-record': 'Excluir registro', daily: 'Cancelar diária', recurring: 'Encerrar série', project: 'Excluir projeto', task: 'Excluir tarefa',
  }[mode] ?? (mission?.quick ? 'Excluir registro' : 'Excluir missão');
  const dated = mode === 'fixed';
  const labels = { 'fixed-template': 'missão fixa', 'quick-record': 'registro', mission: 'missão', fixed: 'missão fixa', daily: 'diária', recurring: 'recorrente', project: 'projeto', task: 'tarefa' };
  form.reset();
  $('#mini-missions-field').hidden = !['mission', 'task', 'recurring'].includes(mode) ||
    Boolean(mission?.quick || mission?.id.includes(':'));
  miniEditor.replaceChildren();
  if (!$('#mini-missions-field').hidden) {
    for (const item of mission?.miniMissions ?? []) addMiniMissionRow(item);
  }
  $("#project-group-field").hidden = mode !== "task";
  const groups = new Set(state.missions.filter(item => item.projectId === taskParent).map(item => item.projectGroup).filter(Boolean));
  const groupPicker = form.elements.projectGroupPicker;
  groupPicker.replaceChildren(new Option('Sem grupo', ''), ...[...groups].map(group => new Option(group, 'group:' + group)),
    new Option('＋ Novo grupo', 'new'));
  groupPicker.value = mission?.projectGroup ? 'group:' + mission.projectGroup : '';
  $('#project-group-new').hidden = true;
  const recurring = mode === 'recurring';
  $('#due-field').hidden = dated || mode === 'fixed-template' || mode === 'daily' || recurring || Boolean(mission?.quick);
  $('#recurrence-fields').hidden = !recurring;
  recurrencePattern.required = recurring;
  form.elements.recurrenceStart.value = mission?.recurrence?.start ?? day();
  recurrencePattern.value = mission?.recurrence?.pattern ?? 'weekly';
  form.elements.recurrenceMode.value = mission?.quantity ? 'quantity' : 'check';
  form.elements.recurrenceUnit.value = mission?.quantity?.unit ?? 'count';
  form.elements.recurrenceTarget.value = (mission?.quantity?.target ?? 1) / (mission?.quantity?.unit === 'time' ? 60 : 1);
  form.elements.recurrenceWeekday.value = String(mission?.recurrence?.weekday ?? new Date().getDay());
  syncRecurrenceFields();
  $('#complete-on-create-field').hidden = mode !== 'mission' || Boolean(mission);
  $('#fixed-record-note').hidden = !dated;
  form.elements.recordNote.value = recordNote;
  form.dataset.completed = String(Boolean(mission?.completedAt));
  $('#record-date-label').textContent = mission?.completedAt ? 'Data de conclusão' : 'Data da atividade';
  form.elements.recordDay.max = day();
  form.elements.recordDay.value = mission?.completedAt ? day(new Date(mission.completedAt)) : (dated ? quickDate.value || day() : day());
  syncRecordDate();
  const values = state.customMissionXp ?? missionXpOptions;
  const reward = mission?.xp ?? (values.includes(25) ? 25 : values[0]);
  const legacyOption = values.includes(reward) ? '' : `<option value="${reward}">${reward} XP (valor atual)</option>`;
  form.elements.missionXp.innerHTML = values.map(xp =>
    `<option value="${xp}">${xp} XP</option>`).join('') + legacyOption;
  form.elements.missionXp.value = String(reward);
  form.elements.missionXp.disabled = Boolean(mission?.completedAt);
  $('#save-mission').textContent = dated ? 'Salvar fixa e concluir' : 'Salvar ' + labels[mode];
  $('#editor-title').textContent = mission ? 'Editar ' + labels[mode]
    : (mode === 'project' ? 'Novo ' : 'Nova ') + labels[mode];
  $('#form-error').textContent = mission?.completedAt ? 'O XP desta conclusão já foi creditado.' : '';
  form.elements.name.value = mission?.name || listSource?.name || '';
  form.elements.description.value = mission?.description || '';
  form.elements.due.value = mission?.completedAt ? '' : mission?.due || '';
  const selectedAttrs = mission?.attrs ?? parent?.attrs ?? [];
  missionAttributePicker.set(fixedCategory ? [...selectedAttrs, fixedCategory] : selectedAttrs, Boolean(mission?.completedAt));
  setupSubcategoryFields(mission, parent);
  editor.showModal();

}

form.addEventListener('submit', event => {
  event.preventDefault();
  const name = form.elements.name.value.trim();
  const attrs = missionAttributePicker.values();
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
  const details = { ...(editorMode === "task" ? { projectGroup: (form.elements.projectGroupPicker.value === 'new' ? form.elements.projectGroup.value.trim() : form.elements.projectGroupPicker.value.slice(6)) || undefined } : {}), name, description: form.elements.description.value.trim(), due: form.elements.due.value,
    subcategories: Object.keys(subcategories).length ? subcategories : undefined };
  const miniMissions = $('#mini-missions-field').hidden ? null :
    [...miniEditor.children].flatMap(row => {
      const title = row.querySelector('input').value.trim();
      return title ? [{ id: row.dataset.miniId, title }] : [];
    });
  const difficulty = 'easy';
  const id = editing;
  const mode = editorMode;
  const parentId = taskParent;
  const listSource = missionListSource;
  const xp = Number(form.elements.missionXp.value);
  const draft = { ...details, difficulty, attrs, xp };
  const pattern = recurrencePattern.value;
  const quantitative = mode === 'recurring' && form.elements.recurrenceMode.value === 'quantity';
  const unit = form.elements.recurrenceUnit.value;
  const amount = Number(form.elements.recurrenceTarget.value);
  const target = unit === 'time' ? Math.round(amount * 60) : amount;
  if (quantitative && (!Number.isSafeInteger(target) || target < 1)) {
    $('#form-error').textContent = 'Informe um objetivo válido.';
    return;
  }
  const weekday = quantitative && pattern === 'weekly' ? 1 : Number(form.elements.recurrenceWeekday.value);
  const following = pattern === 'fortnight' && form.elements.recurrenceFirstWeek.value === 'following';
  const now = new Date();
  const rule = mode === 'recurring' ? { pattern, weekday, start: pattern === 'monthly' && !quantitative
    ? form.elements.recurrenceStart.value : day(following ? shift(now, 7) : now) } : null;
  if (mode === 'fixed') {
    const date = form.elements.recordDay.value;
    void perform(() => saveFixed(crypto.randomUUID(), draft, editor, date, form.elements.recordNote.value.trim()));
    return;
  }
  const completeNow = mode === 'mission' && !id && form.elements.completeOnCreate.checked;
  const recordDay = form.elements.recordDay.value;
  void perform(async () => {
    const completedAt = completeNow ? fixedTimestamp(recordDay) : null;
    const newId = id ?? crypto.randomUUID();
    const result = await save(current => {
      const next = withSubcategories(current, details.subcategories);
      if (['daily', 'recurring', 'fixed-template'].includes(mode)) {
        const key = { daily: 'dailyMissions', recurring: 'recurringMissions', 'fixed-template': 'fixedMissions' }[mode];
        const templates = mode === 'fixed-template' ? fixedMissions(current) : current[key] ?? [];
        const original = templates.find(item => item.id === id);
        if (id && !original) throw new Error('Esta série já foi encerrada.');
        const { name, description, subcategories, difficulty, attrs, xp } = draft;
        const template = { id: id ?? crypto.randomUUID(), name, description, subcategories, difficulty, attrs, xp,
          ...(rule ? { recurrence: validateRecurrence(original?.recurrence.pattern === pattern &&
            (original.recurrence.weekday === undefined || original.recurrence.weekday === weekday) &&
            (pattern !== 'monthly' || quantitative) && !following ? original.recurrence : rule) } : {}),
          ...(original?.pinned ? { pinned: true } : {}),
          ...(quantitative ? { quantity: { target, unit, history: original?.quantity?.history ?? original?.archivedQuantity?.history ?? {} } }
            : original?.quantity || original?.archivedQuantity ? { archivedQuantity: original.quantity ?? original.archivedQuantity } : {}),
          ...(rule && miniMissions?.length ? { miniMissions: miniMissions.map(item => ({ ...item, done: false })) } : {}),
          ...(rule && original?.miniProgress && miniMissions?.length ? { miniProgress: { ...original.miniProgress,
            checked: original.miniProgress.checked.filter(id => miniMissions.some(item => item.id === id)) } } : {}) };
        return { ...next, [key]: id ? templates.map(item => item.id === id ? template : item) : [...templates, template] };
      }
      if (!id) {
        const parent = current.missions.find(item => item.id === parentId && item.project);
        if (parentId && (!parent || parent.completedAt)) throw new Error('O projeto não está disponível para novas tarefas.');
        const withList = listSource ? setListItemDone(next, listSource.cardId, listSource.itemId, true) : next;
        return { ...withList, missions: [...current.missions, {
          ...draft, ...(miniMissions?.length ? { miniMissions: miniMissions.map(item => ({ ...item, done: false })) } : {}),
          ...(mode === 'project' ? { project: true } : {}),
          ...(parent ? { projectId: parent.id } : {}),
          id: newId, createdAt: completedAt ?? new Date().toISOString(), completedAt,
        }] };
      }
      const original = current.missions.find(item => item.id === id);
      if (!original) throw new Error('Esta missão já foi excluída.');
      if (!original.completedAt && form.elements.missionXp.disabled) {
        throw new Error('A missão foi reaberta. Abra a edição novamente.');
      }
      const changes = original.completedAt ? { ...details, due: details.due || original.due } : { ...draft, difficulty: original.difficulty };
      if (original.completedAt && form.dataset.completed === 'true' && recordDay !== day(new Date(original.completedAt))) {
        changes.completedAt = fixedTimestamp(recordDay);
        if (changes.completedAt < original.createdAt) changes.createdAt = changes.completedAt;
      }
      if (miniMissions) {
        const checked = new Set(original.miniMissions?.filter(item => item.done).map(item => item.id));
        changes.miniMissions = miniMissions.length ? miniMissions.map(item => ({ ...item, done: checked.has(item.id) })) : undefined;
      }
      return { ...next, missions: current.missions.map(item => item.id === id ? { ...item, ...changes } : item) };
    }, { completion: completeNow });
    editor.close();
    if (mode === "fixed-template") showFixedList();
    if (completeNow) {
      const entry = result.next.missions.find(item => item.id === newId);
      await reward(entry, result.previous, result.next);
    } else notify(id ? 'Alterações salvas' : 'Cadastro salvo');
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
  for (const step of sequence) {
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
    await fillBar(bar, step.previous.remaining, step.previous.cost, 1200, active);
    if (!active()) break;
    level.textContent = 'Nível ' + step.next.level;
    rank.textContent = step.next.title;
    if (!reducedMotion.matches) {
      fireworks(colors);
      rank.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }],
        { duration: 660, easing: 'ease-in-out' });
    }
    await Promise.race([closed, new Promise(resolve => setTimeout(resolve, 1000))]);
    if (active()) await fillBar(bar, step.previous.cost, 0, 600, active);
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
let journalPhotoRemoved = false;
let photoPreviewVersion = 0;
const photoPreview = $('#journal-photo-preview');
const photoInput = journalForm.elements.photo;
const removePhotoButton = $('#journal-remove-photo');

function showPhotoPreview(blob) {
  if (photoPreview.hasAttribute('src')) URL.revokeObjectURL(photoPreview.src);
  photoPreview.removeAttribute('src');
  photoPreview.hidden = !blob;
  if (blob) photoPreview.src = URL.createObjectURL(blob);
}

let journalPhotoSaving = false;
const journalPhotoStatus = $('#journal-photo-status');
const journalSaveButton = journalForm.querySelector('button[type="submit"]');

photoInput.addEventListener('change', async () => {
  const [file] = photoInput.files;
  photoInput.value = '';
  if (!file || journalPhotoSaving) return;
  const date = journalDate;
  const photoId = crypto.randomUUID();
  journalPhotoSaving = true;
  photoInput.disabled = removePhotoButton.disabled = journalSaveButton.disabled = true;
  journalPhotoStatus.textContent = 'Salvando foto…';
  try {
    const blob = await compressPhoto(file);
    await putPhoto(photoId, blob);
    let result;
    try {
      result = await save(current => {
        const entry = current.journal?.[date] ?? { text: '', emotions: [] };
        return saveJournalEntry(current, date, { ...entry, photoId });
      });
    } catch (error) {
      await removePhoto(photoId).catch(() => {});
      throw error;
    }
    const replaced = result.previous.journal?.[date]?.photoId;
    if (replaced) await removePhoto(replaced).catch(() => {});
    if (journalEditor.open && journalDate === date) {
      photoPreviewVersion++;
      journalPhotoRemoved = false;
      showPhotoPreview(blob);
      removePhotoButton.hidden = false;
      journalPhotoStatus.textContent = 'Foto salva';
      if (journalForm.hidden) openJournalDay(date);
    }
  } catch (error) {
    if (journalDate === date) journalPhotoStatus.textContent = error.message || 'Não foi possível salvar a foto.';
  } finally {
    journalPhotoSaving = false;
    photoInput.disabled = removePhotoButton.disabled = journalSaveButton.disabled = false;
  }
});

removePhotoButton.addEventListener('click', () => {
  journalPhotoRemoved = true;
  journalPhotoStatus.textContent = '';
  photoPreviewVersion++;
  photoInput.value = '';
  showPhotoPreview();
  removePhotoButton.hidden = true;
});

journalEditor.addEventListener('close', () => {
  photoPreviewVersion++;
  showPhotoPreview();
});


let journalEmotionOrder = [];

function updateJournalEmotionChoices() {
  for (const input of journalChoices.querySelectorAll('input')) {
    const index = journalEmotionOrder.indexOf(input.value);
    input.checked = index >= 0;
    input.disabled = index < 0 && journalEmotionOrder.length === 2;
    const label = input.closest('label');
    const rank = label.querySelector('.journal-emotion-order');
    rank.textContent = index >= 0 ? String(index + 1) : '';
    rank.hidden = index < 0;
    if (index >= 0) input.setAttribute('aria-describedby', rank.id);
    else input.removeAttribute('aria-describedby');
  }
}
journalChoices.addEventListener('change', event => {
  const input = event.target;
  if (input.name !== 'emotion') return;
  if (input.checked) {
    journalEmotionOrder.push(input.value);
  } else {
    journalEmotionOrder = journalEmotionOrder.filter(key => key !== input.value);
  }
  updateJournalEmotionChoices();
});

const journalSummary = $('#journal-summary');
const journalEdit = $('#journal-edit-day');

function openJournalDay(date) {
  journalSummary.hidden = false;
  journalForm.hidden = true;
  journalEdit.hidden = false;
  journalDate = date;
  const entry = state.journal?.[date];
  const previewVersion = ++photoPreviewVersion;
  photoInput.value = '';
  journalPhotoRemoved = false;
  journalPhotoStatus.textContent = '';
  showPhotoPreview();
  removePhotoButton.hidden = !entry?.photoId;
  if (entry?.photoId) {
    readPhoto(entry.photoId).then(blob => {
      if (previewVersion === photoPreviewVersion) showPhotoPreview(blob);
    }).catch(() => notify('Não foi possível carregar a foto.'));
  }
  const summaryTags = $('#journal-summary-tags');
  const badges = journalBadgesByDay(state.missions, visibleJournalBadges(state, journalFilter.badgeFilter), date.slice(0, 7), state.journal).get(date);
  summaryTags.innerHTML = [
    ...(entry?.emotions ?? []).map(key => {
      const { label, color } = journalEmotionOptions(state)[key];
      return `<span class="journal-emotion" style="--tone:${color}">${escape(label)}</span>`;
    }),
    ...(entry?.markers ?? []).map(name => `<span class="journal-marker">${escape(name)}</span>`),
    journalInlineBadges(badges),
  ].join('');
  summaryTags.hidden = !summaryTags.children.length;
  const note = $('#journal-summary-note');
  note.textContent = entry?.text || (entry ? '' : 'Sem registro para este dia.');
  note.hidden = !note.textContent;
  const summary = journalActivity(state.missions).get(date) ?? { count: 0, xp: 0 };
  const local = fromDay(date);
  const weekday = historyWeekday.format(local);
  $('#journal-title').textContent = historyDate.format(local) + ' (' + weekday[0].toLocaleUpperCase('pt-BR') + weekday.slice(1) + ')';
  const today = day();
  const completed = state.missions.filter(item => item.completedAt &&
    (item.sleep?.date ?? day(new Date(item.completedAt))) === date)
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  const planned = date >= today ? plannedJournalActivities(state, today).filter(item => item.due === date) : [];
  $('#journal-activities').hidden = date > today;
  $('#journal-activities').open = false;
  $('#journal-day-summary').textContent = number.format(summary.count) +
    (summary.count === 1 ? ' atividade' : ' atividades') + ' · ' + number.format(summary.xp) + ' XP';
  $('#journal-planned').hidden = date < today;
  $('#journal-planned').open = date > today;
  $('#journal-planned-empty').hidden = planned.length > 0;
  for (const [selector, activities] of [['#journal-activity-list', completed], ['#journal-planned-list', planned]]) {
    const list = $(selector);
    list.hidden = !activities.length;
    list.replaceChildren(...activities.map(item => {
      const row = document.createElement('li');
      row.textContent = item.name;
      return row;
    }));
  }
  if (!journalEditor.open) journalEditor.showModal();
  $('#journal-title').focus({ preventScroll: true });
}

function selectedJournalMarkers() {
  return [...journalForm.querySelectorAll('[name="marker"]:checked')].map(input => input.value);
}

function renderJournalChoices(markers) {
  $('#journal-marker-choices').innerHTML = journalMarkerNames(state).map(name =>
    `<label class="choice"><input type="checkbox" name="marker" value="${escape(name)}"${markers.includes(name) ? ' checked' : ''}><span>${escape(name)}</span></label>`).join('');
  journalChoices.innerHTML = Object.entries(journalEmotionOptions(state))
    .filter(([key, emotion]) => !emotion.retired || journalEmotionOrder.includes(key))
    .map(([key, emotion]) => `<label class="choice" style="--tone:${emotion.color}">
      <input type="checkbox" name="emotion" value="${escape(key)}"><span>${escape(emotion.label)}</span><small class="journal-emotion-order" id="emotion-order-${escape(key)}" hidden></small>
    </label>`).join('');
  updateJournalEmotionChoices();
}

const journalOptions = $('#journal-options');
const journalOptionForm = $('#journal-options-form');
const journalOptionFields = journalOptionForm.elements;
let editingEmotions = true;

function syncJournalOption() {
  const value = journalOptionFields.option.value.slice(1);
  const emotion = editingEmotions ? journalEmotionOptions(state)[value] : null;
  journalOptionFields.label.value = emotion?.label ?? value;
  journalOptionFields.color.value = emotion?.color ?? '#9eafff';
  $('#journal-option-color').hidden = !editingEmotions;
  $('#journal-option-delete').hidden = !value;
}

function showJournalOptions(emotions) {
  editingEmotions = emotions;
  $('#journal-options-title').textContent = emotions ? 'Editar emoções' : 'Editar marcadores';
  const entries = emotions ? Object.entries(journalEmotionOptions(state))
    .filter(([key, item]) => !item.retired || Object.values(state.journal ?? {}).some(entry => entry.emotions.includes(key)))
    .map(([key, item]) => [key, item.label]) : journalMarkerNames(state).map(name => [name, name]);
  journalOptionFields.option.replaceChildren(new Option(emotions ? '＋ Nova emoção' : '＋ Novo marcador', ''),
    ...entries.map(([key, label]) => new Option(label, ':' + key)));
  syncJournalOption();
  journalOptions.showModal();
}
$('#manage-journal-emotions').addEventListener('click', () => showJournalOptions(true));
$('#manage-journal-markers').addEventListener('click', () => showJournalOptions(false));
journalOptionFields.option.addEventListener('change', syncJournalOption);

journalOptionForm.addEventListener('submit', event => {
  event.preventDefault();
  const previous = journalOptionFields.option.value.slice(1);
  const label = journalOptionFields.label.value.trim();
  if (!label) return notify('Informe um nome.');
  const color = journalOptionFields.color.value;
  const markers = selectedJournalMarkers();
  const emotions = editingEmotions;
  const key = emotions ? previous || 'custom-' + crypto.randomUUID() : previous;
  void perform(async () => {
    await save(current => emotions ? changeJournalEmotion(current, key, { label, color })
      : changeJournalMarker(current, previous, label));
    if (!emotions && previous && journalFilter.marker === previous) {
      journalFilter.marker = label;
      render();
    }
    renderJournalChoices(emotions ? markers : markers.map(name => name === previous ? label : name));
    journalOptions.close();
  });
});

$('#journal-option-delete').addEventListener('click', () => {
  const key = journalOptionFields.option.value.slice(1);
  if (!key) return;
  const emotions = editingEmotions;
  const label = emotions ? journalEmotionOptions(state)[key].label : key;
  const count = Object.values(state.journal ?? {}).filter(entry =>
    (emotions ? entry.emotions : entry.markers ?? []).includes(key)).length;
  const linked = !emotions && (state.journalBadges ?? []).some(badge => badge.marker === key);
  const type = emotions ? 'emoção' : 'marcador';
  chooseConfirmation('Excluir ' + label + '?',
    (count ? `Você perderá o registro desse ${emotions ? 'sentimento' : 'marcador'} em ${count} dia(s). O restante do diário será preservado.`
      : `Deseja excluir ${emotions ? 'esta' : 'este'} ${type}?`) +
      (linked ? ' Os broches vinculados a esse marcador também serão excluídos.' : ''), async () => {
    const markers = selectedJournalMarkers();
    await save(current => emotions ? changeJournalEmotion(current, key) : changeJournalMarker(current, key, ''));
    if (emotions) journalEmotionOrder = journalEmotionOrder.filter(id => id !== key);
    if (!emotions && journalFilter.marker === key) {
      journalFilter.marker = '';
      render();
    }
    renderJournalChoices(emotions ? markers : markers.filter(name => name !== key));
    journalOptions.close();
  });
});

journalEdit.addEventListener('click', () => {
  const entry = state.journal?.[journalDate];
  journalForm.elements.note.value = entry?.text ?? '';
  journalForm.elements.newMarkers.value = '';
  journalEmotionOrder = [...(entry?.emotions ?? [])];
  renderJournalChoices(entry?.markers ?? []);
  journalSummary.hidden = true;
  journalEdit.hidden = true;
  journalForm.hidden = false;
  $('#journal-title').focus({ preventScroll: true });
});

function journalEditDraft() {
  const data = new FormData(journalForm);
  const markers = [...data.getAll('marker'), ...data.get('newMarkers').split(',').map(item => item.trim()).filter(Boolean)];
  return { text: data.get('note').trim(), emotions: [...journalEmotionOrder], markers };
}

function journalHasUnsavedChanges() {
  if (!journalEditor.open || journalForm.hidden) return false;
  const draft = journalEditDraft();
  const saved = state.journal?.[journalDate];
  const markerKeys = names => JSON.stringify([...new Set(names.map(name => name.toLocaleLowerCase('pt-BR')))].sort());
  return journalPhotoRemoved || draft.text !== (saved?.text ?? '') ||
    draft.emotions.join(',') !== (saved?.emotions ?? []).join(',') ||
    markerKeys(draft.markers) !== markerKeys(saved?.markers ?? []);
}

function leaveJournalEdit(action) {
  if (journalHasUnsavedChanges()) {
    chooseConfirmation('Descartar alterações?', 'Há alterações no diário que ainda não foram salvas. Confirme para sair da edição.', action);
  } else action();
}

$('#journal-cancel-edit').addEventListener('click', () => leaveJournalEdit(() => openJournalDay(journalDate)));
journalEditor.addEventListener('cancel', event => {
  event.preventDefault();
  leaveJournalEdit(() => journalEditor.close());
});
window.addEventListener('beforeunload', event => {
  if (!journalHasUnsavedChanges() && !journalPhotoSaving) return;
  event.preventDefault();
  event.returnValue = '';
});

journalForm.addEventListener('submit', event => {
  event.preventDefault();
  if (journalPhotoSaving) return;
  const date = journalDate;
  const entry = journalEditDraft();
  const remove = journalPhotoRemoved;
  void perform(async () => {
    const result = await save(current => {
      const photoId = remove ? undefined : current.journal?.[date]?.photoId;
      return saveJournalEntry(current, date, { ...entry, photoId });
    });
    const replaced = remove && result.previous.journal?.[date]?.photoId;
    if (replaced) await removePhoto(replaced).catch(() => {});
    openJournalDay(date);
    notify('Diário salvo');
  });
});

function updateWheel(wheel) {
  const height = wheel.firstElementChild.offsetHeight;
  if (!height) return;
  const value = Math.max(0, Math.min(wheel.childElementCount - 1, Math.round(wheel.scrollTop / height)));
  const previous = Number(wheel.getAttribute('aria-valuenow'));
  wheel.children[previous]?.classList.remove('selected');
  wheel.children[value].classList.add('selected');
  wheel.setAttribute('aria-valuenow', value);
  wheel.closest('.sleep-picker').querySelector('input').value = value;
}

function setWheelValue(wheel, value) {
  wheel.scrollTop = value * wheel.firstElementChild.offsetHeight;
  updateWheel(wheel);
}

screen.addEventListener('scroll', event => {
  if (event.target.matches?.('[data-wheel]')) updateWheel(event.target);
}, true);
screen.addEventListener('keydown', event => {
  const wheel = event.target.closest('[data-wheel]');
  if (!wheel) return;
  const current = Number(wheel.getAttribute('aria-valuenow'));
  const max = wheel.childElementCount - 1;
  const values = { ArrowUp: current - 1, ArrowDown: current + 1,
    PageUp: current - 5, PageDown: current + 5, Home: 0, End: max };
  if (!Object.hasOwn(values, event.key)) return;
  event.preventDefault();
  setWheelValue(wheel, Math.max(0, Math.min(max, values[event.key])));
});

screen.addEventListener('submit', event => {
  if (event.target.id !== 'sleep-entry') return;
  event.preventDefault();
  for (const wheel of event.target.querySelectorAll('[data-wheel]')) updateWheel(wheel);
  const values = new FormData(event.target);
  const entry = { date: values.get('date'), mood: values.get('mood'),
    minutes: 60 * Number(values.get('hours')) + Number(values.get('minutes')) };
  void perform(async () => {
    sleepDate = entry.date;
    const result = await save(current => recordSleep(current, entry), { completion: true });
    const mission = result.next.missions.find(item => item.id === 'sleep:' + entry.date);
    await reward(mission, result.previous, result.next);
    notify('Sono registrado');
  });
});

screen.addEventListener('change', event => {
  const { id, value } = event.target;
  if (id === 'status-show-descriptions') {
    showAttributeDescriptions = event.target.checked;
    for (const item of screen.querySelectorAll('.attribute-description')) item.hidden = !showAttributeDescriptions;
    return;
  }
  if (id === 'journal-badge-filter') {
    journalFilter.badgeFilter = value;
    render();
    $('#journal-badge-filter').focus({ preventScroll: true });
    return;
  }
  if (id === 'journal-marker-filter') {
    journalFilter.marker = value;
    journalFilter.recentLimit = 7;
    render();
    $('#journal-marker-filter').focus({ preventScroll: true });
    return;
  }
  if (Object.hasOwn(journalModes, id)) {
    journalFilter[journalModes[id]] = event.target.checked;
    try {
      localStorage.setItem(journalPrefsKey, JSON.stringify(Object.fromEntries(
        Object.values(journalModes).map(key => [key, Boolean(journalFilter[key])]))));
    } catch { /* The selected view still works for this session. */ }
    if (id === "journal-show-legend" && !event.target.checked) journalFilter.emotion = "";
    render();
    document.getElementById(id).focus({ preventScroll: true });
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

});

function updateMissionResults() {
  const template = document.createElement('template');
  template.innerHTML = missions(state, missionView, collapsedGroups, missionVisibility, missionSearch, missionSort);
  $('#mission-results').replaceWith(template.content.querySelector('#mission-results'));
}

screen.addEventListener('input', event => {
  if (event.target.id !== 'mission-search') return;
  missionSearch.query = event.target.value;
  updateMissionResults();
});

screen.addEventListener('change', event => {
  const input = event.target;
  const { miniId, parentId } = input.dataset;
  if (!miniId || !state) return;
  const done = input.checked;
  void perform(async () => {
    await save(current => setMiniMission(current, parentId, miniId, done));
    [...screen.querySelectorAll('[data-mini-id]')].find(item =>
      item.dataset.miniId === miniId && item.dataset.parentId === parentId)?.focus({ preventScroll: true });
  });
});

screen.addEventListener('toggle', event => {
  if (currentView() === 'missions' && missionSearch.query.trim()) return;
  const group = event.target.dataset?.group;
  if (!group) return;
  if (event.target.open) collapsedGroups.delete(group);
  else collapsedGroups.add(group);
}, true);

async function collapseGroup(button) {
  const group = button.closest('details[data-group]');
  if (group.classList.contains('is-collapsing')) return;
  const summary = group.querySelector('summary');
  const stack = button.parentElement;
  summary.focus({ preventScroll: true });
  if (!reducedMotion.matches) {
    group.classList.add('is-collapsing');
    summary.scrollIntoView({ block: 'start', behavior: 'smooth' });
    const distance = Math.min(stack.offsetHeight, 72);
    await button.animate([{ transform: 'translateY(0)' }, { transform: `translateY(-${distance}px)`, opacity: 0 }], {
      duration: 240, easing: 'ease-in', fill: 'forwards',
    }).finished;
    const collapse = stack.animate([{ height: stack.offsetHeight + 'px' },
      { height: '0px', paddingBlock: '0px', marginBlock: '0px', opacity: 0 }], {
      duration: 180, easing: 'ease-out', fill: 'forwards',
    });
    await collapse.finished;
    group.open = false;
    collapse.cancel();
    button.getAnimations().forEach(animation => animation.cancel());
    group.classList.remove('is-collapsing');
  } else {
    group.open = false;
    summary.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}

function syncIconPicker(select) {
  const picker = select.closest('.icon-picker');
  const current = picker.querySelector('.icon-picker-current');
  current.textContent = select.value;
  picker.querySelector('summary').setAttribute('aria-label', 'Ícone: ' + select.selectedOptions[0].dataset.label);
  for (const button of picker.querySelectorAll('[data-icon]')) {
    button.setAttribute('aria-pressed', String(button.dataset.icon === select.value));
  }
  picker.open = false;
}

function mountIconPicker(select, icons) {
  const picker = select.closest('.icon-picker');
  const summary = picker.querySelector('summary');
  const grid = picker.querySelector('.icon-picker-grid');
  select.replaceChildren(...Object.entries(icons).map(([icon, label]) => {
    const option = new Option(icon, icon);
    option.dataset.label = label;
    return option;
  }));
  grid.innerHTML = Object.entries(icons).map(([icon, label]) =>
    `<button type="button" class="soft" data-icon="${escape(icon)}" aria-label="${escape(label)}">${icon}</button>`).join('');
  grid.addEventListener('click', event => {
    const button = event.target.closest('[data-icon]');
    if (!button) return;
    select.value = button.dataset.icon;
    syncIconPicker(select);
    summary.focus({ preventScroll: true });
  });
  syncIconPicker(select);
}

const journalBadgeDialog = $('#journal-badges');
const journalBadgeForm = $('#journal-badge-form');
const badgeFields = journalBadgeForm.elements;
const badgeList = $('#journal-badge-list');
const addBadge = $('#journal-badge-add');
const cancelBadgeEdit = $('#journal-badge-cancel');
badgeFields.category.replaceChildren(...Object.entries(attributes).map(([key, attr]) => new Option(attr.name, key)));
mountIconPicker(badgeFields.icon, journalBadgeIcons);

function syncBadgeSubcategories(selected = '') {
  const options = subcategoryNames(state, badgeFields.category.value);
  badgeFields.subcategory.replaceChildren(new Option('Toda a categoria', ''), ...options.map(name => new Option(name, name)));
  badgeFields.subcategory.value = options.includes(selected) ? selected : '';
}

function syncBadgeLinkType(marker = '') {
  const byMarker = badgeFields.linkType.value === 'marker';
  for (const label of journalBadgeForm.querySelectorAll('[data-badge-category], [data-badge-marker]')) {
    const active = label.hasAttribute('data-badge-marker') === byMarker;
    label.hidden = !active;
    label.querySelector('select').disabled = !active;
  }
  const names = journalMarkerNames(state);
  badgeFields.journalMarker.replaceChildren(
    new Option(names.length ? 'Selecione um marcador' : 'Nenhum marcador cadastrado', ''),
    ...names.map(name => new Option(name, name)));
  badgeFields.journalMarker.value = names.includes(marker) ? marker : '';
}

function setJournalBadgeForm(badge) {
  journalBadgeForm.reset();
  badgeFields.id.value = badge?.id ?? '';
  badgeFields.linkType.value = badge?.marker ? 'marker' : 'category';
  if (badge) {
    badgeFields.badgeName.value = badge.name || badge.marker || badge.subcategory || trackName(badge.category);
    if (badge.category) badgeFields.category.value = badge.category;
    badgeFields.icon.value = badge.icon;
    badgeFields.color.value = badge.color;
  }
  syncBadgeSubcategories(badge?.subcategory);
  syncBadgeLinkType(badge?.marker);
  syncIconPicker(badgeFields.icon);
}

function openJournalBadgeForm(badge) {
  setJournalBadgeForm(badge);
  journalBadgeForm.hidden = false;
  addBadge.hidden = true;
  badgeFields.badgeName.focus();
}

function closeJournalBadgeForm() {
  journalBadgeForm.hidden = true;
  addBadge.hidden = false;
}

function renderJournalBadges() {
  badgeList.innerHTML = (state.journalBadges ?? []).map(badge => `<li class="row">
    <span class="badge-config-label"><span class="journal-badge" style="--badge-color:${badge.color}" aria-hidden="true">${badge.icon}</span>
    <span><strong>${escape(badge.name || badge.marker || badge.subcategory || trackName(badge.category))}</strong><br>
      <small class="muted">${badge.marker ? 'Marcador · ' + escape(badge.marker) : escape(trackName(badge.category)) + (badge.subcategory ? ' · ' + escape(badge.subcategory) : '')}</small></span></span>
    <div class="actions"><button class="soft mission-pencil" type="button" data-edit-badge="${escape(badge.id)}" aria-label="Editar broche" title="Editar broche">✎</button>
      <button class="soft danger sleep-trash" type="button" data-remove-badge="${escape(badge.id)}" aria-label="Remover broche" title="Remover broche"><span aria-hidden="true"></span></button></div>
  </li>`).join('');
}

badgeFields.linkType.addEventListener('change', () => syncBadgeLinkType(badgeFields.journalMarker.value));
badgeFields.category.addEventListener('change', () => syncBadgeSubcategories());
addBadge.addEventListener('click', () => openJournalBadgeForm());
cancelBadgeEdit.addEventListener('click', () => {
  closeJournalBadgeForm();
  addBadge.focus();
});
journalBadgeForm.addEventListener('submit', event => {
  event.preventDefault();
  const id = badgeFields.id.value;
  const link = badgeFields.linkType.value === 'marker' ? { marker: badgeFields.journalMarker.value }
    : { category: badgeFields.category.value, subcategory: badgeFields.subcategory.value };
  const badge = { id: id || crypto.randomUUID(), name: badgeFields.badgeName.value.trim(),
    color: badgeFields.color.value, icon: badgeFields.icon.value, ...link };
  if (!badge.name || !validJournalBadge(badge)) return notify('Informe um nome para o broche.');
  void perform(async () => {
    await save(current => {
      const badges = current.journalBadges ?? [];
      if (badge.marker && !journalMarkerNames(current).includes(badge.marker)) throw new Error('Esse marcador não está mais disponível.');
      if (badge.subcategory && !subcategoryNames(current, badge.category).includes(badge.subcategory)) {
        throw new Error('Essa subcategoria não está mais disponível.');
      }
      return { ...current, journalBadges: id ? badges.map(item => item.id === id ? badge : item) : [...badges, badge] };
    });
    closeJournalBadgeForm();
    renderJournalBadges();
  });
});
badgeList.addEventListener('click', event => {
  const edit = event.target.closest('[data-edit-badge]');
  if (edit) {
    const badge = state.journalBadges.find(item => item.id === edit.dataset.editBadge);
    if (badge) {
      openJournalBadgeForm(badge);
    }
  }
  const remove = event.target.closest('[data-remove-badge]');
  if (remove) void perform(async () => {
    const id = remove.dataset.removeBadge;
    await save(current => ({ ...current, journalBadges: current.journalBadges.filter(item => item.id !== id) }));
    if (badgeFields.id.value === id) closeJournalBadgeForm();
    renderJournalBadges();
  });
});

const listEditor = $('#list-editor');
const listEditorForm = $('#list-editor-form');
const listEditorItems = $('#list-editor-items');
const listFields = listEditorForm.elements;
let editingListCard;
mountIconPicker(listFields.icon, listIcons);

function openListEditor(card) {
  editingListCard = card;
  listEditorForm.reset();
  $('#list-editor-title').textContent = card ? 'Editar cartão' : 'Novo cartão';
  $('#delete-list-card').hidden = !card;
  listFields.cardName.value = card?.name ?? '';
  if (card) {
    listFields.icon.value = card.icon;
    listFields.color.value = card.color;
  }
  listEditorItems.innerHTML = (card?.items ?? []).map(item => `<div class="row list-editor-item" data-list-item="${escape(item.id)}">
    <input aria-label="Nome do item" maxlength="100" required value="${escape(item.name)}">
    <button class="soft danger sleep-trash" type="button" data-delete-list-item aria-label="Excluir item" title="Excluir item"><span aria-hidden="true"></span></button>
  </div>`).join('');
  syncIconPicker(listFields.icon);
  listEditor.showModal();
}

listEditorItems.addEventListener('click', event => {
  event.target.closest('[data-delete-list-item]')?.closest('[data-list-item]').remove();
});
listEditorForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = listFields.cardName.value.trim();
  if (!name) return notify('Escreva o nome do cartão.');
  const original = editingListCard;
  const draft = { id: original?.id ?? crypto.randomUUID(), name, icon: listFields.icon.value, color: listFields.color.value, items: [] };
  const names = new Map([...listEditorItems.children].map(row => [row.dataset.listItem, row.querySelector('input').value.trim()]));
  if ([...names.values()].some(value => !value)) return notify('Escreva o nome do item ou use a lixeira para excluí-lo.');
  const initialIds = new Set(original?.items.map(item => item.id));
  void perform(async () => {
    await save(current => {
      const cards = current.listCards ?? [];
      if (!original) return { ...current, listCards: [...cards, draft] };
      if (!cards.some(card => card.id === draft.id)) throw new Error('O cartão foi excluído.');
      return { ...current, listCards: cards.map(card => card.id !== draft.id ? card : {
        ...draft, items: card.items.flatMap(item => names.has(item.id)
          ? [{ ...item, name: names.get(item.id) }] : initialIds.has(item.id) ? [] : [item]),
      }) };
    });
    listEditor.close();
  });
});
$('#delete-list-card').addEventListener('click', () => {
  const id = editingListCard?.id;
  if (!id) return;
  chooseConfirmation('Excluir cartão?', 'Todos os itens deste cartão serão removidos.', async () => {
    await save(current => ({ ...current, listCards: (current.listCards ?? []).filter(card => card.id !== id) }));
    listEditor.close();
  });
});

async function saveQuickListItem(quickForm) {
  if (quickForm.hidden || quickForm.dataset.saving) return;
  const field = quickForm.elements.itemName;
  const name = field.value.trim();
  const cardElement = quickForm.closest('[data-list-card]');
  const add = cardElement.querySelector('.list-add');
  if (!name) {
    quickForm.hidden = true;
    add.hidden = false;
    return;
  }
  const item = { id: crypto.randomUUID(), name, done: false };
  quickForm.dataset.saving = 'true';
  try {
    const result = await update(current => {
      const cards = current.listCards ?? [];
      if (!cards.some(card => card.id === cardElement.dataset.listCard)) throw new Error('O cartão foi excluído.');
      return { ...current, listCards: cards.map(card => card.id === cardElement.dataset.listCard
        ? { ...card, items: [...card.items, item] } : card) };
    });
    state = result.next;
    if (cardElement.isConnected) cardElement.querySelector('.list-card-items').insertAdjacentHTML('beforeend', listItemMarkup(item));
    else if (currentView() === 'lists') render();
    quickForm.reset();
    quickForm.querySelector('button').hidden = true;
    quickForm.hidden = true;
    add.hidden = false;
  } catch (error) {
    notify(error.message || 'Não foi possível adicionar o item.');
  } finally {
    delete quickForm.dataset.saving;
  }
}

screen.addEventListener('input', event => {
  const quickForm = event.target.closest('.list-quick-add');
  if (quickForm) quickForm.querySelector('button').hidden = !event.target.value.trim();
});
screen.addEventListener('focusout', event => {
  const quickForm = event.target.closest('.list-quick-add');
  if (quickForm && !quickForm.contains(event.relatedTarget)) void saveQuickListItem(quickForm);
});
screen.addEventListener('submit', event => {
  if (!event.target.matches('.list-quick-add')) return;
  event.preventDefault();
  void saveQuickListItem(event.target);
});

const notebookEditor = $('#notebook-editor');
const notebookMetadata = $('#notebook-metadata');
const notebookPage = $('#notebook-page');
const notebookWriting = $('#notebook-writing');
let editingNotebookId;
let openNotebookId;
let originalNotebookNotes;
mountIconPicker(notebookMetadata.elements.icon, listIcons);

function findNotebook(id, current = state) {
  return current.notebooks?.find(book => book.id === id);
}

function openNotebookEditor(book) {
  editingNotebookId = book?.id;
  notebookMetadata.reset();
  $('#notebook-editor-title').textContent = book ? 'Editar cartão' : 'Novo cartão';
  $('#notebook-delete').hidden = !book;
  if (book) for (const key of ['icon', 'color', 'description']) notebookMetadata.elements[key].value = book[key];
  notebookMetadata.elements.title.value = book?.name ?? '';
  syncIconPicker(notebookMetadata.elements.icon);
  notebookEditor.showModal();
}

notebookMetadata.addEventListener('submit', event => {
  event.preventDefault();
  const fields = notebookMetadata.elements;
  const name = fields.title.value.trim();
  if (!name) return notify('Escreva o título do cartão.');
  const isNew = !editingNotebookId;
  const id = editingNotebookId ?? crypto.randomUUID();
  const details = { id, name, icon: fields.icon.value, color: fields.color.value, description: fields.description.value.trim() };
  const chooseCover = event.submitter?.value === 'cover';
  void perform(async () => {
    await save(current => {
      const books = current.notebooks ?? [];
      if (isNew) return { ...current, notebooks: [...books, { ...details, notes: '' }] };
      if (!findNotebook(id, current)) throw new Error('O cartão foi excluído.');
      return { ...current, notebooks: books.map(book => book.id === id ? { ...book, ...details } : book) };
    });
    notebookEditor.close();
    if (chooseCover) void openPhotoEditor(id);
  });
});

$('#notebook-delete').addEventListener('click', () => {
  const id = editingNotebookId;
  chooseConfirmation('Excluir cartão?', 'As anotações e a capa deste cartão serão excluídas.', async () => {
    const { previous } = await save(current => ({ ...current, notebooks: (current.notebooks ?? []).filter(book => book.id !== id) }));
    const cover = findNotebook(id, previous)?.cover;
    if (cover) await removePhoto(cover.photoId).catch(() => {});
    notebookEditor.close();
  });
});

const notebookSaveStatus = $('#notebook-save-status');
let notebookDraftTimer;
let notebookPeriodicTimer;
let notebookSaveInFlight;
let notebookClosing = false;

function openNotebookPage(book) {
  openNotebookId = book.id;
  originalNotebookNotes = book.notes;
  $('#notebook-page-title').textContent = book.name;
  notebookWriting.elements.notes.value = book.notes;
  notebookSaveStatus.textContent = '';
  notebookPage.showModal();
  notebookPeriodicTimer = setInterval(() => void persistNotebookNotes(), 30000);
}

function persistNotebookNotes() {
  clearTimeout(notebookDraftTimer);
  if (notebookSaveInFlight) return notebookSaveInFlight;
  const notes = notebookWriting.elements.notes.value;
  if (notes === originalNotebookNotes) return Promise.resolve(true);
  const id = openNotebookId;
  notebookSaveStatus.textContent = 'Salvando…';
  notebookSaveInFlight = (async () => {
    try {
      const { next } = await update(current => {
        const book = findNotebook(id, current);
        if (!book) throw new Error('O cartão foi excluído.');
        if (book.notes !== originalNotebookNotes && book.notes !== notes) throw new Error('As notas mudaram em outra aba.');
        return { ...current, notebooks: current.notebooks.map(item => item.id === id ? { ...item, notes } : item) };
      });
      state = next;
      originalNotebookNotes = notes;
      notebookSaveStatus.textContent = notebookWriting.elements.notes.value === notes ? 'Salvo neste aparelho' : 'Alterações pendentes';
      return true;
    } catch (error) {
      notebookSaveStatus.textContent = error.message + ' Seu texto continua aberto.';
      return false;
    }
  })().finally(() => {
    notebookSaveInFlight = undefined;
    if (notebookSaveStatus.textContent === 'Alterações pendentes') scheduleNotebookSave();
  });
  return notebookSaveInFlight;
}

function scheduleNotebookSave() {
  clearTimeout(notebookDraftTimer);
  notebookDraftTimer = setTimeout(() => void persistNotebookNotes(), 750);
}

async function saveNotebookPage(event) {
  event.preventDefault();
  if (notebookClosing) return;
  notebookClosing = true;
  const notes = notebookWriting.elements.notes;
  notes.readOnly = true;
  try {
    if (!await persistNotebookNotes()) return;
    if (notes.value !== originalNotebookNotes && !await persistNotebookNotes()) return;
    notebookPage.close();
    render();
  } finally {
    notes.readOnly = false;
    notebookClosing = false;
  }
}

notebookWriting.elements.notes.addEventListener('input', () => {
  notebookSaveStatus.textContent = 'Alterações pendentes';
  scheduleNotebookSave();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && notebookPage.open) void persistNotebookNotes();
});
notebookPage.addEventListener('close', () => {
  clearTimeout(notebookDraftTimer);
  clearInterval(notebookPeriodicTimer);
});
notebookWriting.addEventListener('submit', saveNotebookPage);
notebookPage.addEventListener('cancel', saveNotebookPage);

screen.addEventListener('submit', event => {
  const form = event.target;
  if (!form.matches('.goal-progress-form')) return;
  event.preventDefault();
  const typed = form.elements.amount.value.trim();
  const isTime = form.dataset.amountUnit === 'time';
  const numberPattern = isTime ? /^(?:\d+(?:[,.]\d+)?|[,.]\d+)$/ : /^\d+$/;
  const numeric = numberPattern.test(typed) ? Number(typed.replace(',', '.')) : NaN;
  const amount = isTime ? Math.round(numeric * 60) : numeric;
  const direction = event.submitter?.value === 'subtract' ? -1 : 1;
  const { goalId, goalWindow } = form.dataset;
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    notify(isTime ? 'Digite uma quantidade válida de horas, como 0,5.' : 'Digite uma quantidade inteira maior que zero.');
    return;
  }
  void perform(async () => {
    const now = new Date();
    const result = await save(current => adjustGoalProgress(current, goalId, direction * amount, goalWindow, now), { completion: true });
    const goal = quantitativeGoal(result.next.recurringMissions.find(item => item.id === goalId));
    const id = goalRewardId(goal, now);
    const awarded = result.next.missions.find(item => item.id === id);
    if (awarded && !result.previous.missions.some(item => item.id === id)) {
      await reward(awarded, result.previous, result.next);
      notify('Objetivo atingido · +' + number.format(awarded.xp) + ' XP');
    } else if (currentView() === 'status') render();
  });
});

function setMissionSearchOpen(open) {
  missionSearch.open = open;
  const field = $('#mission-search');
  const search = field.closest('.mission-search');
  const toggle = search.querySelector('button');
  search.classList.toggle('is-open', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Fechar busca' : 'Buscar missões');
  field.inert = !open;
  if (open) {
    $('.mission-examples-toggle').setAttribute('aria-expanded', 'false');
    field.focus();
  } else if (missionSearch.query) {
    field.value = missionSearch.query = '';
    updateMissionResults();
  }
}

function handleScreenClick(event) {
  const wheelOption = event.target.closest('[data-wheel-value]');
  if (wheelOption) {
    const wheel = wheelOption.closest('[data-wheel]');
    wheel.focus({ preventScroll: true });
    setWheelValue(wheel, Number(wheelOption.dataset.wheelValue));
    return;
  }

  const button = event.target.closest('[data-action]');
  if (!button || !state) return;
  const { action, id } = button.dataset;
  if (action === 'pin-mission') {
    void perform(() => save(current => {
      const mission = current.missions.find(item => item.id === id);
      if (mission?.completedAt) return current;
      if (mission) {
        const project = current.missions.find(item => item.project && item.id === mission.projectId);
        const olderPins = project?.pinnedTaskIds ?? (project?.nextTaskId ? [project.nextTaskId] : []);
        const pinned = mission.pinned || olderPins.includes(id);
        return { ...current, missions: current.missions.map(item => {
          if (item.id === id) return { ...item, pinned: !pinned };
          if (item === project && olderPins.includes(id)) {
            return { ...item, pinnedTaskIds: olderPins.filter(taskId => taskId !== id) };
          }
          return item;
        }) };
      }
      if (id === randomMission().id) return { ...current, pinnedRandomId: current.pinnedRandomId === id ? '' : id };
      return current;
    }));
    return;
  }
  if (action === 'pin-recurring') {
    void perform(() => save(current => {
      const item = current.recurringMissions?.find(series => series.id === id);
      if (!item) return current;
      const goal = item.quantity && quantitativeGoal(item);
      const done = goal ? goalProgress(goal).value >= goal.target
        : item.recurrence.pattern === 'daily' && dailyCompleted(current, id, day());
      if (done) return current;
      return { ...current, recurringMissions: current.recurringMissions.map(series =>
        series.id === id ? { ...series, pinned: !series.pinned } : series) };
    }));
    return;
  }
  if (action === 'notebook-edit' || action === 'notebook-open' || action === 'notebook-cover') {
    const book = findNotebook(id);
    if (action === 'notebook-edit') openNotebookEditor(book);
    if (action === 'notebook-open' && book) openNotebookPage(book);
    if (action === 'notebook-cover' && book) void openPhotoEditor(id);
    return;
  }
  if (action === 'list-edit') {
    openListEditor(state.listCards?.find(card => card.id === id));
    return;
  }
  if (action === 'list-add') {
    const quickForm = button.nextElementSibling;
    button.hidden = true;
    quickForm.hidden = false;
    quickForm.elements.itemName.focus();
    return;
  }
  if (action === 'list-strike' || action === 'list-mission') {
    const cardId = button.closest('[data-list-card]').dataset.listCard;
    const itemId = button.closest('[data-list-item]').dataset.listItem;
    const item = state.listCards?.find(card => card.id === cardId)?.items.find(item => item.id === itemId);
    if (action === 'list-strike' && item) void perform(() => save(current => setListItemDone(current, cardId, itemId, !item.done)));
    else if (item) openEditor(null, { listSource: { cardId, itemId, name: item.name } });
    return;
  }
  if (action === 'collapse-group') {
    void collapseGroup(button);
    return;
  }
  if (action === 'journal-badges') {
    closeJournalBadgeForm();
    renderJournalBadges();
    journalBadgeDialog.showModal();
    return;
  }
  if (action === 'show-evolution-history') {
    const list = screen.querySelector(`template[data-evolution-history="${id}"]`);
    if (!list) return;
    evolutionHistory.dataset.kind = id;
    $('#evolution-history-title').textContent = button.closest('section').querySelector('h2').textContent;
    $('#evolution-history-list').replaceChildren(list.content.cloneNode(true));
    evolutionHistory.showModal();
    evolutionHistory.scrollTop = 0;
    return;
  }
  const mission = state.missions.find(item => item.id === id);
  if (action === 'mission-order' || action === 'mission-direction') {
    const sort = currentView() === 'projects' ? projectSort : missionSort;
    const originalLetters = [...button.querySelectorAll('.mission-order-letters > span')];
    const positions = originalLetters.map(letter => letter.getBoundingClientRect().top);
    if (action === 'mission-order') sort.mode = id;
    else sort.descending = !sort.descending;
    render();
    const selector = '[data-action="' + action + '"]' + (id ? '[data-id="' + id + '"]' : '');
    const control = screen.querySelector(selector);
    control?.focus({ preventScroll: true });
    if (!reducedMotion.matches) control?.querySelectorAll('.mission-order-letters > span').forEach((letter, index) => {
      const offset = positions[index] - letter.getBoundingClientRect().top;
      letter.animate([{ transform: 'translateY(' + offset + 'px)' }, { transform: 'translateY(0)' }], { duration: 145 });
    });
  }
  if (action === 'mission-history' && mission?.completedAt) showMissionHistory(mission);
  if (action === 'mission-search') {
    setMissionSearchOpen(!missionSearch.open);
    return;
  }
  if (action === 'mission-examples') {
    if (button.getAttribute('aria-expanded') === 'true') {
      $('#mission-examples').showModal();
    } else {
      setMissionSearchOpen(false);
      button.setAttribute('aria-expanded', 'true');
    }
    return;
  }
  if (action === 'project-filter') {
    projectFilters.set(location.hash, projectFilters.get(location.hash) === id ? '' : id);
    render();
    screen.querySelector('[data-action=project-filter][data-id=' + id + ']').focus({ preventScroll: true });
  }
  if (action === 'journal-customize') {
    journalFilter.customize = !journalFilter.customize;
    button.setAttribute('aria-pressed', String(journalFilter.customize));
    $('#journal-customization').hidden = !journalFilter.customize;
  }
  if (action === 'journal-emotion') {
    journalFilter.emotion = journalFilter.emotion === id ? '' : id;
    render();
    screen.querySelector('[data-action="journal-emotion"][data-id="' + id + '"]')?.focus({ preventScroll: true });
  }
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
    const carousel = screen.querySelector(".journal-carousel");
    if (carousel) carousel.scrollLeft = 0;
    render();
    screen.querySelector('[data-action="journal-month"][data-id="' + id + '"]')?.focus({ preventScroll: true });
  }
  if (action === 'sleep-chart-day') {
    const wasSelected = button.getAttribute('aria-pressed') === 'true';
    button.closest('.sleep-chart').querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', String(!wasSelected));
    return;
  }
  if (action === 'sleep-period') {
    sleepFilter.period = id;
    render();
    screen.querySelector('[data-action="sleep-period"][aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  if (action === 'sleep-delete') {
    chooseConfirmation('Remover registro de sono?', 'O registro e o XP associado serão removidos.', async () => {
      await save(current => deleteMission(current, 'sleep:' + id));
      notify('Registro removido');
    });
  }
  if (['mission-type', 'mission-view', 'mission-visibility', 'period'].includes(action)) {
    if (action === 'mission-type') {
      missionView = id === 'planned' ? plannedView : id === 'all' ? 'all-' + plannedView : id;
      collapseMissionGroups();
    }
    if (action === 'mission-view') {
      plannedView = id;
      missionView = missionView.startsWith('all-') ? 'all-' + id : id;
    }
    if (action === 'period') period = id;
    if (action === 'mission-visibility') missionVisibility = id;
    render();
    screen.querySelector('[data-action="' + action + '"][aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  if (action === 'quick') {
    quickDate.max = day();
    quickDate.value = day();
    $("#quick-note").value = "";
    showFixedList();
    quick.showModal();
  }
  if (action === 'new') openEditor();
  if (action === 'new-project') openEditor(null, { mode: 'project' });
  if (action === 'new-task' && mission?.project) openEditor(null, { mode: 'task', parent: mission });
  if (action === 'new-recurring') openEditor(null, { mode: 'recurring' });
  const recurring = (state.recurringMissions ?? []).find(item => item.id === id);
  if (action === 'edit-recurring' && recurring) openEditor(recurring, { mode: 'recurring' });
  if (action === 'complete-recurring') {
    const form = $('#recurring-completion-form');
    form.reset();
    form.dataset.missionId = id;
    $('#recurring-completion').showModal();
  }
  if (action === 'new-daily') openEditor(null, { mode: 'daily' });
  if (action === 'edit-sleep') {
    if (evolutionHistory.open) evolutionHistory.close();
    sleepDate = id;
    const date = fromDay(id);
    sleepFilter.period = 'calendar';
    sleepFilter.month = date.getMonth();
    sleepFilter.year = date.getFullYear();
    location.hash = '#sleep';
  }
  if (action === 'edit' && mission) {
    openEditor(mission, { mode: mission.project ? 'project' : mission.projectId ? 'task' : mission.quick ? 'quick-record' : 'mission' });
  }
  const daily = (state.dailyMissions ?? []).find(item => item.id === id);
  if (action === 'edit-daily' && daily) openEditor(daily, { mode: 'daily' });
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
      if (result.next === result.previous) {
        if (mission.project && !projectReady(result.previous.missions, id)) {
          notify('Conclua todas as tarefas para finalizar o projeto');
        }
        return;
      }
      const updated = result.next.missions.find(item => item.id === id);
      await reward(updated, result.previous, result.next);
    });
  }
}
screen.addEventListener('click', handleScreenClick);
evolutionHistory.addEventListener('click', handleScreenClick);

$('#undo-edited-mission').addEventListener('click', event => {
  const id = event.currentTarget.dataset.id;
  const mission = state?.missions.find(item => item.id === id && item.completedAt);
  if (!mission) return;
  chooseConfirmation('Desfazer conclusão?', mission.quick ?
    'O registro sai do histórico e o XP é revertido.' :
    mission.projectId ? 'A tarefa volta a ficar pendente. O XP dela e o bônus do projeto, se recebido, são revertidos.' :
    'A conclusão e o XP recebido serão revertidos.', async () => {
    await save(current => reopen(current, id));
    editor.close();
    notify('Conclusão desfeita');
  });
});

$('#delete-edited-mission').addEventListener('click', () => {
  const id = editing;
  if (!id || !state) return;
  const mode = editorMode;
  if (mode === 'fixed-template') {
    chooseConfirmation('Excluir missão fixa?', 'Os registros anteriores e o XP já recebido ficam no histórico.', async () => {
      await save(current => ({ ...current, fixedMissions: fixedMissions(current).filter(item => item.id !== id) }));
      editor.close();
      showFixedList();
      notify('Missão fixa excluída');
    });
    return;
  }
  const seriesKey = { daily: 'dailyMissions', recurring: 'recurringMissions' }[mode];
  if (seriesKey) {
    const label = mode === 'daily' ? 'Cancelar diária' : 'Encerrar série';
    chooseConfirmation(label + '?', 'As futuras ocorrências serão removidas e o XP já ganho ficará salvo.', async () => {
      await save(current => ({
        ...current, [seriesKey]: (current[seriesKey] ?? []).filter(item => item.id !== id),
        ...(current.sleepSettings?.dailyId === id
          ? { sleepSettings: { ...current.sleepSettings, dailyId: '' } } : {}),
      }));
      editor.close();
      notify(mode === 'daily' ? 'Diária cancelada' : 'Série encerrada');
    });
    return;
  }
  const mission = state.missions.find(item => item.id === id);
  if (!mission) return;
  const label = mission.project ? 'projeto' : mission.projectId ? 'tarefa' : 'missão';
  const copy = mission.project ? 'O projeto, suas tarefas e o XP recebido por eles serão removidos.'
    : mission.projectId ? 'A tarefa será removida. O XP dela e o bônus do projeto, se recebido, são revertidos.'
    : 'A missão será removida. Qualquer XP recebido por ela será revertido.';
  chooseConfirmation('Excluir ' + label + '?', copy, async () => {
    await save(current => deleteMission(current, id));
    editor.close();
    notify(mission.project ? 'Projeto excluído' : mission.projectId ? 'Tarefa excluída' : 'Missão excluída');
  });
});

for (const dialog of document.querySelectorAll('dialog:not(#level-dialog)')) {
  const outside = event => {
    const box = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < box.left - 8 || event.clientX > box.right + 8 ||
      event.clientY < box.top - 8 || event.clientY > box.bottom + 8);
  };
  let startedOutside = false;
  dialog.addEventListener('pointerdown', event => { startedOutside = outside(event); });
  dialog.addEventListener('click', event => {
    if (startedOutside && outside(event)) {
      if (dialog === journalEditor) leaveJournalEdit(() => dialog.close());
      else dialog.close();
    }
    startedOutside = false;
  });
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-close]');
  if (!button) return;
  const dialog = document.getElementById(button.dataset.close);
  if (dialog === journalEditor) leaveJournalEdit(() => dialog.close());
  else dialog.close();
});
$('#confirm-action').addEventListener('click', () => {
  const action = confirmAction;
  $('#confirm-dialog').close();
  if (action) void perform(action);
});
const subcategoryManager = $('#subcategory-manager');
const managedAttribute = $('#subcategory-manager-attribute');
const managedList = $('#subcategory-manager-list');
managedAttribute.replaceChildren(...Object.entries(attributes).map(([key, attr]) => new Option(attr.name, key)));

function renderSubcategoryManager() {
  const names = subcategoryNames(state, managedAttribute.value);
  managedList.innerHTML = names.map(name => `<form class="subcategory-manager-row" data-original="${escape(name)}">
    <label>Nome<input name="label" maxlength="60" required value="${escape(name)}"></label>
    <button class="soft" type="submit">Salvar</button>
    <button class="soft danger" type="button" data-remove-subcategory>Excluir</button>
  </form>`).join('') || '<p class="muted">Nenhuma subcategoria cadastrada.</p>';
}

$('#manage-subcategories').addEventListener('click', () => {
  if (!state) return;
  renderSubcategoryManager();
  subcategoryManager.showModal();
});
managedAttribute.addEventListener('change', renderSubcategoryManager);

async function changeManagedSubcategory(attribute, previous, replacement) {
  if (journalFilter.category === attribute && journalFilter.subcategory === previous) journalFilter.subcategory = replacement;
  await save(current => updateSubcategory(current, attribute, previous, replacement));
  renderSubcategoryManager();
  notify(replacement ? 'Subcategoria atualizada' : 'Subcategoria excluída');
}

managedList.addEventListener('submit', event => {
  event.preventDefault();
  const replacement = event.target.elements.label.value.trim();
  if (!replacement) return notify('Escreva o nome da subcategoria.');
  const previous = event.target.dataset.original;
  const attribute = managedAttribute.value;
  void perform(() => changeManagedSubcategory(attribute, previous, replacement));
});
managedList.addEventListener('click', event => {
  const button = event.target.closest('[data-remove-subcategory]');
  if (!button) return;
  const previous = button.form.dataset.original;
  const attribute = managedAttribute.value;
  chooseConfirmation('Excluir subcategoria?', 'Ela será removida das missões e dos modelos que a usam. As missões e o XP serão preservados.',
    () => changeManagedSubcategory(attribute, previous, ''));
});

$('#settings-button').addEventListener('click', () => {
  const fields = $('#player-form').elements;
  fields.player.value = state?.player || '';
  const { totals, completed } = summarize(state?.missions ?? []);
  const byCategory = (a, b) => a.localeCompare(b, 'pt-BR');
  const titles = unlockedTitles(totals).map(({ id, key, title }) => ({
    id, category: trackName(key), name: title,
  })).sort((a, b) => byCategory(a.category, b.category));
  const byName = new Map();
  for (const item of [...completed].reverse()) {
    const key = item.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
    if (!byName.has(key) || item.id === state?.favoriteMission) byName.set(key, item);
  }
  fields.favoriteAttribute.replaceChildren(new Option('Sem atributo favorito', ''), ...Object.entries(attributes)
    .map(([key, attr]) => new Option(attr.icon + ' ' + attr.name, key)));
  fields.favoriteAttribute.value = state?.favoriteAttribute ?? '';
  const missions = [...byName.values()].map(({ id, name, attrs }) => ({
    id, name, category: attrs.map(trackName).sort(byCategory).join(' / '),
  })).sort((a, b) => byCategory(a.category, b.category) || byCategory(a.name, b.name));
  for (const [field, choices, placeholder] of [
    ['favoriteTitle', titles, 'Sem título favorito'],
    ['favoriteMission', missions, 'Sem missão favorita'],
  ]) {
    fields[field].replaceChildren(new Option(placeholder, ''), ...choices.map(
      ({ id, category, name }) => new Option(category + ' - ' + name, id)));
    fields[field].value = choices.some(item => item.id === state?.[field]) ? state[field] : '';
  }
  $('#mission-xp-form').elements.values.value = (state?.customMissionXp ?? missionXpOptions).join(', ');
  settings.showModal();
});
$('#mission-xp-form').addEventListener('submit', event => {
  event.preventDefault();
  const entries = event.currentTarget.elements.values.value.split(',').map(value => value.trim());
  const values = entries.map(Number);
  if (entries.some(value => !/^\d+$/.test(value)) || values.some(value => !Number.isSafeInteger(value) || value < 1 || value > 1000000)) {
    return notify('Use valores inteiros de 1 a 1.000.000 XP, separados por vírgula.');
  }
  const customMissionXp = [...new Set(values)].sort((a, b) => a - b);
  event.currentTarget.elements.values.value = customMissionXp.join(', ');
  void perform(async () => {
    await save(current => ({ ...current, customMissionXp }));
    notify('Valores de XP salvos');
  });
});
$('#player-form').addEventListener('submit', event => {
  event.preventDefault();
  const player = event.target.elements.player.value.trim();
  const favoriteTitle = event.target.elements.favoriteTitle.value;
  const favoriteMission = event.target.elements.favoriteMission.value;
  const favoriteAttribute = event.target.elements.favoriteAttribute.value;
  if (!player) return notify('Escreva o nome do jogador.');
  void perform(async () => {
    await save(current => ({ ...current, player, favoriteAttribute: favoriteAttribute || undefined, favoriteTitle: favoriteTitle || undefined,
      favoriteMission: current.missions.some(item => item.id === favoriteMission && item.completedAt) ? favoriteMission : undefined }));
    settings.close();
    notify('Perfil atualizado');
  });
});
const photoEditor = $('#profile-photo-editor');
const profilePhotoForm = $('#profile-photo-form');
const photoControls = profilePhotoForm.elements;
const profilePhotoMessage = $('#profile-photo-message');
let profilePhotoDraft;
let profilePhotoBlob;
let profilePhotoUrl;
let profilePhotoRequest = 0;
let photoNotebookId;

function currentPhoto(id, current = state) {
  return id ? findNotebook(id, current)?.cover : current.profilePhoto;
}

function changePhoto(current, id, photo) {
  if (!id) return { ...current, profilePhoto: photo };
  if (!findNotebook(id, current)) throw new Error('O cartão foi excluído.');
  return { ...current, notebooks: current.notebooks.map(book => book.id === id ? { ...book, cover: photo } : book) };
}

function setProfilePhotoBlob(blob) {
  if (profilePhotoUrl) URL.revokeObjectURL(profilePhotoUrl);
  profilePhotoBlob = blob;
  profilePhotoUrl = blob ? URL.createObjectURL(blob) : '';
}

function drawProfilePhotoPreview() {
  const preview = $('#profile-photo-preview');
  const level = progress(summarize(state.missions).totals.general, 'general').level;
  const photo = profilePhotoUrl ? profilePhotoDraft : null;
  const book = findNotebook(photoNotebookId);
  preview.classList.toggle('cover-photo-preview', Boolean(book));
  preview.innerHTML = book ? notebookCover(book, photo, true) : profileHeading(state.player, level, photo, true);
  const img = preview.querySelector('img');
  if (img) img.src = profilePhotoUrl;
  profilePhotoForm.hidden = !profilePhotoUrl;
  $('#profile-photo-remove').hidden = !currentPhoto(photoNotebookId);
}

async function openPhotoEditor(notebookId) {
  photoNotebookId = notebookId;
  $('#profile-photo-title').textContent = notebookId ? 'Foto da capa' : 'Foto do perfil';
  const request = ++profilePhotoRequest;
  profilePhotoDraft = { zoom: 1, rotation: 0, x: 50, y: 50, ...currentPhoto(notebookId) };
  for (const key of ['zoom', 'x', 'y']) photoControls[key].value = profilePhotoDraft[key];
  profilePhotoMessage.textContent = '';
  setProfilePhotoBlob(null);
  drawProfilePhotoPreview();
  photoEditor.showModal();
  if (!profilePhotoDraft.photoId) return;
  try {
    const blob = await readPhoto(profilePhotoDraft.photoId);
    if (request !== profilePhotoRequest) return;
    setProfilePhotoBlob(blob);
    drawProfilePhotoPreview();
  } catch {
    if (request === profilePhotoRequest) profilePhotoMessage.textContent = 'Não foi possível carregar a foto atual.';
  }
}
$('#open-profile-photo').addEventListener('click', () => void openPhotoEditor());
photoEditor.addEventListener('close', () => {
  ++profilePhotoRequest;
  setProfilePhotoBlob(null);
});
$('#profile-photo-file').addEventListener('change', async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  const request = ++profilePhotoRequest;
  profilePhotoMessage.textContent = 'Preparando foto…';
  try {
    const blob = await compressPhoto(file);
    if (request !== profilePhotoRequest) return;
    profilePhotoDraft = { zoom: 1, rotation: 0, x: 50, y: 50 };
    for (const key of ['zoom', 'x', 'y']) photoControls[key].value = profilePhotoDraft[key];
    setProfilePhotoBlob(blob);
    drawProfilePhotoPreview();
    profilePhotoMessage.textContent = '';
  } catch (error) {
    if (request === profilePhotoRequest) profilePhotoMessage.textContent = error.message;
  }
});
profilePhotoForm.addEventListener('input', event => {
  const { name, value } = event.target;
  profilePhotoDraft[name] = Number(value);
  drawProfilePhotoPreview();
});
$('#profile-photo-rotate').addEventListener('click', () => {
  profilePhotoDraft.rotation = (profilePhotoDraft.rotation + 90) % 360;
  drawProfilePhotoPreview();
});
profilePhotoForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!profilePhotoBlob) return;
  const blob = profilePhotoBlob;
  const id = photoNotebookId;
  const profilePhoto = { ...profilePhotoDraft, photoId: crypto.randomUUID() };
  void perform(async () => {
    await putPhoto(profilePhoto.photoId, blob);
    let result;
    try {
      result = await save(current => changePhoto(current, id, profilePhoto));
    } catch (error) {
      await removePhoto(profilePhoto.photoId).catch(() => {});
      throw error;
    }
    const previous = currentPhoto(id, result.previous);
    if (previous) await removePhoto(previous.photoId).catch(() => {});
    if (photoEditor.open) photoEditor.close();
    notify(id ? 'Capa salva' : 'Foto do perfil salva');
  });
});
$('#profile-photo-remove').addEventListener('click', () => {
  const id = photoNotebookId;
  void perform(async () => {
    const result = await save(current => changePhoto(current, id, undefined));
    const previous = currentPhoto(id, result.previous);
    if (previous) await removePhoto(previous.photoId).catch(() => {});
    photoEditor.close();
    notify(id ? 'Capa removida' : 'Foto do perfil removida');
  });
});

function exportBackup(includePhotos) {
  void perform(async () => {
    const data = load();
    const photos = {};
    if (!includePhotos) {
      delete data.profilePhoto;
      for (const book of data.notebooks ?? []) delete book.cover;
    }
    const photoEntries = [...Object.values(data.journal ?? {}), data.profilePhoto, ...(data.notebooks ?? []).map(book => book.cover)].filter(Boolean);
    for (const entry of photoEntries) {
      if (!entry.photoId) continue;
      if (!includePhotos) delete entry.photoId;
      else {
        const blob = await readPhoto(entry.photoId);
        if (blob) photos[entry.photoId] = await encodePhoto(blob);
        else throw new Error('Uma foto está indisponível. Tente exportar sem fotos.');
      }
    }
    if (Object.keys(photos).length) data.photos = photos;
    const backup = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(backup);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'game-of-life-' + day() + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    settings.close();
    notify('Backup exportado');
  });
}
$('#export').addEventListener('click', () => exportBackup(true));
$('#export-without-photos').addEventListener('click', () => exportBackup(false));
$('#import').addEventListener('click', () => $('#backup-file').click());
$('#backup-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  let backup;
  const importedPhotos = new Map();
  try {
    const data = JSON.parse(await file.text());
    backup = unifyRecurring(parseBackup(JSON.stringify(data)));
    for (const entry of [...Object.values(backup.journal ?? {}), backup.profilePhoto, ...(backup.notebooks ?? []).map(book => book.cover)].filter(Boolean)) {
      if (!entry.photoId) continue;
      const blob = decodePhoto(Object.hasOwn(data.photos ?? {}, entry.photoId) ? data.photos[entry.photoId] : null);
      entry.photoId = crypto.randomUUID();
      importedPhotos.set(entry.photoId, blob);
    }
  }
  catch {
    $('#offline-status').textContent = 'Arquivo inválido ou incompatível. O progresso foi preservado.';
    return;
  }
  chooseConfirmation('Restaurar backup?', 'O arquivo contém ' + backup.missions.length +
    ' missão(ões). Ele substituirá o progresso deste aparelho.', async () => {
    const savedPhotos = [];
    let oldPhotos = [];
    try {
      for (const [id, blob] of importedPhotos) {
        await putPhoto(id, blob);
        savedPhotos.push(id);
      }
      oldPhotos = [...Object.values(state?.journal ?? {}), state?.profilePhoto, ...(state?.notebooks ?? []).map(book => book.cover)].map(entry => entry?.photoId).filter(Boolean);
      await update(() => backup, { replace: true });
    } catch (error) {
      await Promise.allSettled(savedPhotos.map(removePhoto));
      throw error;
    }
    await Promise.allSettled(oldPhotos.map(removePhoto));
    seenStatusXp = {};
    saveStatusXp(seenStatusXp);
    refresh();
    settings.close();
    notify('Backup restaurado');
  });
});

$('#recurring-completion-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.dataset.missionId;
  const note = form.elements.completionNote.value;
  void perform(async () => {
    const result = await save(current => recordRecurring(current, id, new Date(), note), { completion: true });
    $('#recurring-completion').close();
    if (result.next === result.previous) {
      render();
      notify('Essa ocorrência já foi concluída ou expirou.');
      return;
    }
    await reward(result.next.missions.find(item => item.id === id), result.previous, result.next);
  });
});

const historyDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const historyWeekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' });

function showMissionHistory(mission) {
  const dialog = $('#mission-history');
  $('#mission-history-title').textContent = mission.name;
  const key = missionHistoryKey(mission);
  const records = state.missions.filter(item => item.completedAt && !item.sleep && !item.project && !item.projectId && missionHistoryKey(item) === key)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  $('#mission-history-dates').replaceChildren(...records.map(item => {
    const row = document.createElement('li');
    row.className = 'row';
    const date = new Date(item.completedAt);
    const weekday = historyWeekday.format(date);
    const label = historyDate.format(date) + ' - ' + weekday[0].toLocaleUpperCase('pt-BR') + weekday.slice(1);
    const time = document.createElement('time');
    time.dateTime = day(date);
    time.textContent = label;
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'soft mission-pencil';
    edit.textContent = '✎';
    edit.setAttribute('aria-label', 'Editar registro de ' + label);
    edit.addEventListener('click', () => {
      dialog.close();
      openEditor(item, { mode: item.quick ? 'quick-record' : 'mission' });
    });
    const detail = document.createElement('div');
    detail.append(time);
    if (item.completionNote) {
      const note = document.createElement('p');
      note.className = 'mission-completion-note muted';
      note.textContent = item.completionNote;
      detail.append(note);
    }
    row.append(detail, edit);
    return row;
  }));
  dialog.showModal();
}

const missionIdeas = {
  intelligence: ['Resolver um mini caso de crédito e justificar a decisão', 'Ler uma notícia e explicar o contexto em cinco linhas', 'Fazer uma aula de SQL e salvar uma consulta'],
  strength: ['Correr 5 km e anotar como me senti', 'Fazer uma sessão de mobilidade', 'Treinar barra e registrar as repetições'],
  charisma: ['Convidar um amigo para um rolê com dia e lugar', 'Praticar projeção vocal por dois minutos', 'Puxar assunto a partir de algo do ambiente'],
  creativity: ['Testar uma build do Roll of Chaos e anotar uma descoberta', 'Gravar um vídeo de 30 segundos', 'Inventar uma mecânica e desenhar como funciona'],
  exploration: ['Conhecer uma rua que nunca visitei', 'Fotografar um detalhe de um bairro novo', 'Ver o nascer do sol num lugar bonito'],
  vitality: ['Lavar o banheiro', 'Montar e fotografar um look', 'Escrever uma frase sobre o dia'],
};
$('#mission-examples-list').innerHTML = Object.entries(attributes).map(([key, {name, icon, color}]) =>
  `<section class="card"><h3 style="color:${color}">${icon} ${name}</h3><ul class="list">
    ${missionIdeas[key].map(title => `<li>${title}</li>`).join('')}</ul></section>`).join('');

const widgetDialog = $('#widget-entry');
const widgetForm = $('#widget-entry-form');
const widgetError = $('#widget-entry-error');
const widgetAttributePicker = mountAttributePicker($('#widget-attributes'), true);

function openWidgetEntry() {
  if (location.hash !== '#registrar-feita' || widgetDialog.open || !state) return;
  history.replaceState(null, '', '#status');
  render();
  widgetForm.reset();
  widgetAttributePicker.set([]);
  const values = state.customMissionXp ?? missionXpOptions;
  widgetForm.elements.xp.replaceChildren(...values.map(value => new Option(value + ' XP', value)));
  if (values.includes(25)) widgetForm.elements.xp.value = '25';
  widgetError.textContent = '';
  widgetDialog.showModal();
}

widgetForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(widgetForm);
  const name = data.get('title').trim();
  const attrs = widgetAttributePicker.values();
  if (!name || !attrs.length) {
    widgetError.textContent = !name ? 'Escreva o título.' : 'Escolha pelo menos uma categoria.';
    return;
  }
  void perform(async () => {
    const timestamp = new Date().toISOString();
    const mission = {
      id: crypto.randomUUID(), name, xp: Number(data.get('xp')), attrs, difficulty: 'easy',
      description: '', due: '', createdAt: timestamp, completedAt: timestamp,
    };
    const result = await save(current => ({ ...current, missions: [...current.missions, mission] }), { completion: true });
    widgetDialog.close();
    notify('Missão concluída');
    await reward(mission, result.previous, result.next);
  });
});

document.querySelector('nav a[href="#journal"]').addEventListener('click', () => {
  const carousel = screen.querySelector('.journal-carousel');
  if (carousel) carousel.scrollLeft = 0;
});
document.querySelector('nav a[href="#status"]').addEventListener('click', () => {
  if (location.hash === '#status') render();
});
const organizePanel = $('#organize-panel');
organizePanel.addEventListener('click', event => {
  if (event.target.closest('a')) organizePanel.hidePopover();
});
window.addEventListener('hashchange', () => {
  if (organizePanel.matches(':popover-open')) organizePanel.hidePopover();
  if (location.hash === '#registrar-feita') return openWidgetEntry();
  if (currentView() === 'missions') {
    missionVisibility = 'open';
    missionSearch.query = '';
    collapseMissionGroups();
  }
  if (currentView() === 'journal') {
    journalFilter.category = '';
    journalFilter.subcategory = '';
  }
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
openWidgetEntry();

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
