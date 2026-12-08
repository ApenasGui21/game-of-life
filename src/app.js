import { attributes, difficulties } from './config.js';
import { complete, day, parseBackup, reopen, summarize, trackName } from './model.js';
import { load, update, watch } from './storage.js';
import { status, missions, evolution } from './view.js';

const $ = selector => document.querySelector(selector);
const screen = $('#screen');
const editor = $('#editor');
const form = $('#mission-form');
const settings = $('#settings');
const views = { status, missions, evolution };
let state;
let editing = null;
let filter = 'all';
let period = 'all';
let toastTimer;
let confirmAction;
let pendingInstall;
let busy = false;
const number = new Intl.NumberFormat('pt-BR');

function render() {
  const hash = location.hash.slice(1);
  const view = Object.hasOwn(views, hash) ? hash : 'status';
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (state) {
    screen.innerHTML = views[view](state, view === 'missions' ? filter : period);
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
async function save(transform) {
  const result = await update(transform);
  state = result.next;
  render();
  return result;
}

form.elements.difficulty.innerHTML = Object.entries(difficulties).map(([key, [label, xp]]) =>
  `<option value="${key}">${label} · ${xp} XP</option>`).join('');
$('#attribute-choices').innerHTML = Object.entries(attributes).map(([key, attr]) =>
  `<label class="choice" style="--tone:${attr.color}"><input type="checkbox" name="attrs" value="${key}"><span>${attr.icon} ${attr.name}</span></label>`).join('');
function openEditor(mission) {
  if (!state) return;
  editing = mission?.id ?? null;
  form.reset();
  $('#editor-title').textContent = mission ? 'Editar missão' : 'Nova missão';
  $('#form-error').textContent = mission?.completedAt ? 'Desfaça a conclusão para alterar a dificuldade ou os atributos.' : '';
  form.elements.name.value = mission?.name || '';
  form.elements.description.value = mission?.description || '';
  form.elements.due.value = mission?.due || '';
  form.elements.difficulty.value = mission?.difficulty || 'easy';
  form.elements.difficulty.disabled = Boolean(mission?.completedAt);
  for (const input of form.querySelectorAll('[name="attrs"]')) {
    input.checked = mission?.attrs.includes(input.value) || false;
    input.disabled = Boolean(mission?.completedAt);
  }
  editor.showModal();
  form.elements.name.focus();
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const name = form.elements.name.value.trim();
  const attrs = [...form.querySelectorAll('[name="attrs"]:checked')].map(input => input.value);
  if (!name || !attrs.length) {
    $('#form-error').textContent = !name ? 'Escreva o nome da missão.' : 'Escolha pelo menos um atributo.';
    return;
  }
  const details = { name, description: form.elements.description.value.trim(), due: form.elements.due.value };
  const difficulty = form.elements.difficulty.value;
  const id = editing;
  const draft = { ...details, difficulty, attrs, xp: difficulties[difficulty][1] };
  void perform(async () => {
    await save(current => {
      if (!id) {
        return { ...current, missions: [...current.missions, {
          ...draft, id: crypto.randomUUID(), createdAt: new Date().toISOString(), completedAt: null,
        }] };
      }
      const original = current.missions.find(item => item.id === id);
      if (!original) throw new Error('Esta missão já foi excluída.');
      if (!original.completedAt && form.elements.difficulty.disabled) {
        throw new Error('A missão foi reaberta. Abra a edição novamente.');
      }
      const changes = original.completedAt ? details : {
        ...draft, xp: difficulty === original.difficulty ? original.xp : draft.xp,
      };
      return { ...current, missions: current.missions.map(item => item.id === id ? { ...item, ...changes } : item) };
    });
    editor.close();
    notify(id ? 'Missão atualizada' : 'Missão cadastrada');
  });
});

function reward(mission, levels) {
  if (!levels.length) {
    notify('Missão concluída · +' + number.format(mission.xp) + ' XP');
    return;
  }
  $('#reward-xp').textContent = mission.name + ' · +' + number.format(mission.xp) + ' XP';
  $('#reward-list').replaceChildren(...levels.map(level => {
    const entry = document.createElement('li');
    const rank = document.createElement('strong');
    rank.textContent = level.title;
    const label = document.createElement('small');
    label.textContent = trackName(level.key) + ' · Nv. ' + level.level;
    entry.append(label, rank);
    return entry;
  }));
  $('#level-dialog').showModal();
}

screen.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || !state) return;
  const { action, id } = button.dataset;
  const mission = state.missions.find(item => item.id === id);
  if (action === 'filter' || action === 'period') {
    if (action === 'filter') filter = id;
    else period = id;
    render();
    screen.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  if (action === 'new' || (action === 'edit' && mission)) openEditor(mission);
  if (action === 'complete' && mission) {
    void perform(async () => {
      const result = await save(current => complete(current, id));
      if (result.next === result.previous) return;
      const updated = result.next.missions.find(item => item.id === id);
      reward(updated, summarize(result.next.missions).levels.filter(level => level.missionId === id));
    });
  }
  if (action === 'reopen' && mission) {
    chooseConfirmation('Desfazer conclusão?', 'A missão volta para a lista e o XP recebido é revertido.', async () => {
      await save(current => reopen(current, id));
      notify('Conclusão desfeita');
    });
  }
  if (action === 'delete' && mission) {
    chooseConfirmation('Excluir missão?', 'A missão será removida. Qualquer XP recebido por ela será revertido.', async () => {
      await save(current => ({ ...current, missions: current.missions.filter(item => item.id !== id) }));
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
    refresh();
    settings.close();
    notify('Backup restaurado');
  });
});

window.addEventListener('hashchange', () => {
  render();
  window.scrollTo(0, 0);
  screen.focus({ preventScroll: true });
});
window.addEventListener('pageshow', refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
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
