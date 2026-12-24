// Starts the app, handles every click, and decides what is on screen.
import * as K from './logic.js';
import { S, setState } from './logic.js';
import { api, hasToken, setToken } from './api.js';
import * as sync from './sync.js';
import { sampleState } from './sample.js';
import { currentSky, landing, pageOf, PAGES, screen, storyHtml, ui, whatifLabel, whatifResult } from './views.js';
import * as D from './dialogs.js';
import { startTheme, switchTheme, theme } from './theme.js';
import { $, confetti, esc, fitSky, hideToast, paintSky, SKY, toast } from './ui.js';

let user = null;
let saveStatus = '';
let before = null; // copy of the data before the last change, for Undo

/* ---------- Drawing ---------- */
const LOGO = '<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="14" fill="#ffbe3d"/><path d="M0 16a14 14 0 0 0 28 0q-7-5-14 0t-14 0" fill="#f0603f"/></svg>';

const ICONS = {
  light: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
  dark: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>'
};
const themeButton = () => {
  const label = theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  return `<button class="theme" data-do="theme" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[theme()]}</svg></button>`;
};

// Phones only show the save status when something needs attention.
const quiet = () => (['', 'Saved', 'Saving'].includes(saveStatus) ? 'quiet' : '');

function header() {
  if (!S) return `<div class="wrap"><button class="logo" data-do="home">${LOGO}Kairos</button><div class="row right">${themeButton()}<button data-do="signin">Sign in</button></div></div>`;
  const page = pageOf(ui.tab);
  const account = ui.demo ? '<button data-do="leave-demo">Leave demo</button>' : '<button data-do="account">Account</button>';
  return `<div class="wrap"><button class="logo" data-do="go" data-value="today">${LOGO}Kairos</button>
    <nav aria-label="Main">${PAGES.map(([key, name]) => `<button data-do="go" data-value="${key}" ${page === key ? 'aria-current="page"' : ''}>${name}</button>`).join('')}</nav>
    <div class="row right"><span id="save-status" class="small muted ${quiet()}" role="status">${esc(saveStatus)}</span><button data-do="focus">Focus</button><button class="crisis" data-do="crisis">Crisis</button>${account}${themeButton()}</div></div>`;
}

/** `entering` plays the page's opening animation. Small updates skip it. */
function render(entering = false) {
  $('#header').innerHTML = header();
  $('#view').dataset.page = S ? pageOf(ui.tab) : 'home';
  $('#view').innerHTML = S ? screen() : landing();
  if ($('#delay-label')) $('#delay-label').textContent = whatifLabel();
  $('#view').classList.toggle('enter', entering === true);
  document.body.dataset.page = $('#view').dataset.page;
  paintSky($('#sky'), currentSky());
  fitSky($('#sky'), $('#view'));
}

/* ---------- Landing page story ---------- */
let storyTimer;
function setStory(hour) {
  ui.story = hour;
  $('#story-result').innerHTML = storyHtml(hour);
  paintSky($('#sky'), currentSky());
}
/** Plays the evening once, then rests at golden hour. Any touch stops it. */
function playStory() {
  clearInterval(storyTimer);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const hours = [];
  for (let h = 14.5; h <= 22; h += 0.5) hours.push(h);
  hours.push(22, 22, 22, 20, 18);
  storyTimer = setInterval(() => {
    const hour = hours.shift();
    if (!hour || !$('#story')) return clearInterval(storyTimer);
    if (document.hidden) return hours.unshift(hour);
    if (hour === ui.story) return;
    $('#story').value = hour;
    setStory(hour);
  }, 480);
}
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, () => clearInterval(storyTimer));

function showStatus(text) {
  saveStatus = text;
  const el = $('#save-status');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('quiet', Boolean(quiet()));
}

/** Every change to the data goes through here: undo copy, save, redraw. */
function change(message, edit) {
  before = message ? JSON.stringify(S) : null;
  const level = K.level();
  const finished = K.doneMissions().length;
  edit();
  if (!ui.demo) sync.changed();
  render();
  if (K.doneMissions().length > finished) D.celebrateMission(K.doneMissions()[0], K.level() > level);
  else if (K.level() > level) D.celebrateLevel();
  if (message) toast(message, true);
}
D.connect({ change, user: () => user });

/* ---------- Signing in and out ---------- */
function leave(message) {
  user = null;
  before = null;
  setState(null);
  Object.assign(ui, { tab: 'today', filter: 'all', day: 0, delay: 0, demo: false });
  ui.open.clear();
  showStatus('');
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  render();
  scrollTo(0, 0);
  if (message) toast(message);
}

async function enter(account) {
  const saved = await sync.open(account.id, {
    status: showStatus,
    replaced(data, message) {
      setState(data);
      before = null;
      if (!document.querySelector('dialog[open]')) render();
      if (message) toast(message);
    },
    signedOut() {
      sync.close(false); // unsaved changes stay in this browser for the next sign-in
      setToken(null);
      leave('You were signed out. Sign in again to continue.');
    }
  });
  user = account;
  ui.demo = false;
  ui.tab = 'today';
  setState(saved || K.blankState());
  if (!saved) sync.changed();
  render(true);
  D.restoreFocus();
}

function showWaiting() {
  $('#header').innerHTML = `<div class="wrap"><span class="logo">${LOGO}Kairos</span></div>`;
  $('#view').innerHTML = '<div class="wrap loading"><h1>Opening your plan</h1><p class="lead" id="wait-note"></p></div>';
  return setTimeout(() => {
    if ($('#wait-note')) $('#wait-note').textContent = 'The server is waking up. This can take up to a minute.';
  }, 3000);
}

async function start() {
  if (!hasToken()) {
    render(true);
    return playStory();
  }
  const note = showWaiting();
  try {
    const { user: account } = await api('GET', '/auth/me');
    await enter(account);
  } catch (err) {
    if (err.status === 401) {
      setToken(null);
      return render();
    }
    $('#view').innerHTML = `<div class="wrap loading"><h1>Kairos couldn't open your plan</h1><p class="lead">${esc(err.message)}</p><button class="main" data-do="retry">Try again</button></div>`;
  } finally {
    clearTimeout(note);
  }
}

/* ---------- Buttons ---------- */
const mission = (id) => S.M.find((m) => m.id === id);
const actions = {
  ...D.focusActions,
  ...D.crisisActions,
  home: () => render(true),
  theme() {
    switchTheme(() => {
      $('#header').innerHTML = header();
    });
    $('[data-do=theme]').focus();
  },
  retry: start,
  go({ value }) {
    ui.tab = value;
    render(true);
    scrollTo(0, 0);
  },
  filter({ value }) {
    ui.filter = value;
    render();
  },
  day({ value }) {
    ui.day = Number(value) ? ui.day + Number(value) : 0;
    render();
  },
  signup: () => D.openAuth('register'),
  signin: () => D.openAuth('login'),
  account: D.openAccount,
  'show-password': D.showPassword,
  demo() {
    setState(sampleState());
    ui.demo = true;
    ui.open.add('react');
    render(true);
    scrollTo(0, 0);
  },
  'leave-demo': () => leave(),
  async signout() {
    await sync.push();
    if (sync.hasUnsaved()) return toast("Your last change isn't saved yet. Check your connection, then sign out.");
    await api('POST', '/auth/logout', {}).catch(() => {});
    sync.close(true);
    setToken(null);
    leave('Signed out');
  },
  'popup-close': () => $('#popup').close(),
  new: () => D.openMissionForm(),
  edit: (data) => D.openMissionForm(data.mission),
  'ai-steps': D.writeStepsWithAi,
  focus: (data) => D.openFocus(data.mission, Boolean(data.nudge)),
  crisis: D.openCrisis,
  finish(data) {
    change('Mission accomplished', () => {
      const m = mission(data.mission);
      const now = Date.now();
      for (const u of m.subs) if (!u.done && !u.skip) Object.assign(u, { done: 1, doneAt: now });
      m.doneAt = now;
    });
  },
  reopen: (data) => change('Mission reopened', () => delete mission(data.mission).doneAt),
  delete: (data) => change('Mission deleted', () => (S.M = S.M.filter((m) => m.id !== data.mission))),
  cut(data) {
    const step = mission(data.mission).subs.find((u) => u.id === data.step);
    change(step.skip ? 'Step restored' : 'Step cut', () => (step.skip = step.skip ? 0 : 1));
  },
  free(data) {
    const hour = Number(data.value);
    const list = S.free[data.day];
    change(null, () => (S.free[data.day] = list.includes(hour) ? list.filter((h) => h !== hour) : [...list, hour]));
    $(`[data-do=free][data-day="${data.day}"][data-value="${hour}"]`)?.focus();
  },
  energy: ({ value }) => change(null, () => (S.energy[K.dayKey(Date.now())] = Number(value))),
  note() {
    const text = $('#note').value.trim();
    change(null, () => {
      const key = K.dayKey(Date.now());
      if (text) S.notes[key] = text;
      else delete S.notes[key];
    });
    toast('Note saved');
  },
  undo() {
    if (before) {
      setState(JSON.parse(before));
      before = null;
      if (!ui.demo) sync.changed();
      if ($('#popup').open) $('#popup').close();
      render();
    }
    hideToast();
  },
  confetti
};

document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-do]');
  if (button && !button.disabled) actions[button.dataset.do]?.(button.dataset, button);
});

function tickStep(input) {
  const m = mission(input.dataset.mission);
  const step = m.subs.find((u) => u.id === input.dataset.step);
  const done = input.checked;
  const finishes = done && m.subs.every((u) => u === step || u.done || u.skip);
  change(finishes ? 'Mission accomplished' : done ? 'Step finished' : 'Step reopened', () => {
    step.done = done ? 1 : 0;
    if (done) step.doneAt = Date.now();
    else {
      delete step.doneAt;
      delete m.doneAt;
    }
    if (finishes) m.doneAt = Date.now();
  });
  document.getElementById(input.id)?.focus();
}

document.addEventListener('change', (e) => {
  if (e.target.dataset.step) tickStep(e.target);
  if (e.target.id === 'mission-type') D.fillTemplate();
  if (e.target.id === 'focus-step') D.chooseFocusStep(e.target.value);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'mission-hours') D.fillTemplate();
  if (e.target.id === 'mission-steps') D.markStepsTyped();
  if (e.target.id === 'crisis-time') D.setCrisisTime(e.target.value);
  if (e.target.id === 'story') setStory(Number(e.target.value));
  if (e.target.id === 'delay') {
    ui.delay = Number(e.target.value);
    $('#delay-label').textContent = whatifLabel();
    $('#delay-result').innerHTML = whatifResult();
    paintSky($('#sky'), currentSky());
  }
});
document.addEventListener('toggle', (e) => {
  const id = e.target.dataset?.open;
  if (id) e.target.open ? ui.open.add(id) : ui.open.delete(id);
}, true);

/* ---------- Forms ---------- */
const forms = {
  mission: D.submitMission,
  goal() {
    const goal = Number($('#goal').value);
    $('#popup').close();
    change('Goal saved', () => (S.goal = goal));
  },
  async auth(form) {
    const { token, user: account } = await api('POST', `/auth/${form.dataset.mode}`, { email: $('#auth-email').value, password: $('#auth-password').value });
    setToken(token);
    await enter(account);
    $('#popup').close();
  },
  async password() {
    const { token } = await api('POST', '/auth/password', { current: $('#password-now').value, next: $('#password-next').value });
    setToken(token);
    $('#popup').close();
    toast('Password changed. Other devices are signed out.');
  },
  async 'delete-account'() {
    await api('POST', '/auth/delete-account', { password: $('#password-delete').value });
    sync.close(true);
    setToken(null);
    leave('Your account and data are deleted.');
  }
};

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const button = form.querySelector('button:not([type=button])');
  const error = form.querySelector('[data-error]');
  if (error) error.textContent = '';
  button.disabled = true;
  const slow = setTimeout(() => error && (error.textContent = 'The server is waking up. This can take up to a minute.'), 4000);
  try {
    await forms[form.dataset.form](form);
  } catch (err) {
    if (error) error.textContent = err.message;
  }
  clearTimeout(slow);
  button.disabled = false;
});

/* ---------- Keeping things current ---------- */
startTheme(() => ($('#header').innerHTML = header()));
$('#sky').innerHTML = SKY;
new ResizeObserver(() => fitSky($('#sky'), $('#view'))).observe($('#view'));
D.watchDialogs();
// The message bar must not vanish with the dialog it was shown in.
for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', () => document.body.append($('#toast')));
setInterval(() => {
  if (S && ui.tab === 'today' && !document.querySelector('dialog[open]')) render();
}, K.MIN);
document.addEventListener('visibilitychange', () => {
  if (ui.demo || !user) return;
  if (document.hidden) sync.push();
  else sync.refresh();
});
addEventListener('online', () => sync.push());
addEventListener('beforeunload', (e) => {
  if (user && sync.hasUnsaved()) e.preventDefault();
});

start();
