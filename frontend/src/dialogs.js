// The pop-ups: focus timer, crisis planner, mission form and account.
import * as K from './logic.js';
import { S } from './logic.js';
import { $, confetti, duration, esc, fitSky, paintSky, SKY, toast, when } from './ui.js';
import { api } from './api.js';
import { ui } from './views.js';

let app; // { change(message, options), user() } from main.js
export const connect = (callbacks) => (app = callbacks);

/* ---------- Focus timer ---------- */
const FOCUS_KEY = 'kairos.focus';
let focus = null; // { mission, step, minutes, elapsed (ms), since (when it was last started), nudge, speed }
let ticker;

const elapsed = () => Math.min(focus.minutes * K.MIN, focus.elapsed + (focus.since ? (Date.now() - focus.since) * focus.speed : 0));
function remember() {
  try {
    if (focus && !ui.demo) sessionStorage.setItem(FOCUS_KEY, JSON.stringify(focus));
    else sessionStorage.removeItem(FOCUS_KEY);
  } catch { /* the timer still works, it just won't survive a reload */ }
}

export function openFocus(missionId, nudge = false) {
  const active = K.activeMissions();
  const mission = active.find((m) => m.id === missionId) || active[0];
  if (!mission) return toast('Add a mission first, then start a focus session.');
  focus = { mission: mission.id, step: K.nextStep(mission)?.id || '', minutes: 25, elapsed: 0, since: null, nudge, speed: 1 };
  showFocus();
}

/** Brings the timer back after a page reload. */
export function restoreFocus() {
  try {
    focus = JSON.parse(sessionStorage.getItem(FOCUS_KEY));
  } catch {
    focus = null;
  }
  if (!focus) return;
  if (K.activeMissions().some((m) => m.id === focus.mission)) showFocus();
  else {
    focus = null;
    remember();
  }
}

function showFocus() {
  const option = (m, id, name) => `<option value="${m.id}|${id}" ${m.id === focus.mission && id === focus.step ? 'selected' : ''}>${name}</option>`;
  const groups = K.activeMissions().map((m) => `<optgroup label="${esc(m.n)}">${m.subs.filter((u) => !u.done && !u.skip).map((u) => option(m, u.id, esc(u.n))).join('') || option(m, '', 'Wrap up')}</optgroup>`);
  $('#focus').innerHTML = `<div class="sky" aria-hidden="true">${SKY}</div>
    <div class="focus-page"><div class="row between"><button class="link" data-do="focus-exit">Exit without saving</button>${ui.demo ? '<button class="link" data-do="focus-speed">Speed up 60x (demo only)</button>' : ''}</div>
    <div class="clock-area"><div class="clock" id="clock" role="timer"></div><div class="tabs flat">${[15, 25, 50].map((n) => `<button data-do="focus-length" data-value="${n}">${n} min</button>`).join('')}</div></div>
    <div class="focus-controls"><label for="focus-step">Working on</label><select id="focus-step">${groups.join('')}</select>
    <div class="row"><button class="main" data-do="focus-toggle" id="focus-toggle"></button><button data-do="focus-save">Save session</button><button data-do="focus-done">Step finished</button></div></div></div>`;
  $('#focus').showModal();
  tick();
  clearInterval(ticker);
  ticker = setInterval(tick, 250);
}

function tick() {
  if (!focus) return;
  const total = focus.minutes * K.MIN;
  const used = elapsed();
  if (focus.since && used >= total) {
    focus.elapsed = total;
    focus.since = null;
    remember();
    confetti();
    toast('Session complete. Save it to update your plan.');
  }
  const left = Math.ceil((total - used) / 1000);
  const text = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  $('#clock').textContent = text;
  document.title = focus.since ? `${text} Kairos` : 'Kairos';
  $('#focus-toggle').textContent = focus.since ? 'Pause' : used ? 'Resume' : 'Start';
  $('#focus-toggle').disabled = used >= total;
  paintSky($('#focus .sky'), { mood: used / total > 0.8 ? 'dusk' : used / total > 0.4 ? 'gold' : 'day', fall: (used / total) * 1.25 });
  for (const b of document.querySelectorAll('[data-do=focus-length]')) b.setAttribute('aria-pressed', Number(b.dataset.value) === focus.minutes);
}

function endFocus() {
  clearInterval(ticker);
  focus = null;
  remember();
  document.title = 'Kairos';
  if ($('#focus').open) $('#focus').close();
}

function saveFocus(finished) {
  const minutes = Math.round(elapsed() / K.MIN);
  if (!minutes && !finished) return toast('Run the timer for at least a minute first.');
  const { mission, step, nudge } = focus;
  const m = S.M.find((x) => x.id === mission);
  const u = m?.subs.find((x) => x.id === step);
  endFocus();
  app.change(`${minutes ? `${duration(minutes)} logged` : 'Step finished'}. Your plan is updated.`, () => {
    if (minutes) {
      S.L.push({ m: mission, s: step, t: Date.now() - minutes * K.MIN, min: minutes });
      if (nudge) S.nudges++;
    }
    if (finished && u) {
      u.done = 1;
      u.doneAt = Date.now();
      if (m.subs.every((x) => x.done || x.skip)) m.doneAt = Date.now();
    }
  });
}

export const focusActions = {
  'focus-exit': endFocus,
  'focus-toggle': () => {
    if (focus.since) Object.assign(focus, { elapsed: elapsed(), since: null });
    else focus.since = Date.now();
    remember();
    tick();
  },
  'focus-length': ({ value }) => {
    if (elapsed() >= value * K.MIN) return toast("You've already worked longer than that.");
    focus.minutes = Number(value);
    remember();
    tick();
  },
  'focus-speed': (_, button) => {
    Object.assign(focus, { elapsed: elapsed(), since: focus.since && Date.now(), speed: focus.speed === 1 ? 60 : 1 });
    button.textContent = focus.speed === 1 ? 'Speed up 60x (demo only)' : 'Back to normal speed';
  },
  'focus-save': () => saveFocus(false),
  'focus-done': () => saveFocus(true)
};
export function chooseFocusStep(value) {
  [focus.mission, focus.step] = value.split('|');
  remember();
}

/* ---------- Crisis planner ---------- */
let crisis = null; // { mission, minutes, max }
let countdown;

export function openCrisis() {
  const a = K.analyse();
  if (!a.active.length) return toast('Nothing is due, so there is no crisis.');
  const mission = a.late[0] || a.upcoming.slice().sort((x, y) => a.info[y.id].load - a.info[x.id].load)[0] || a.active[0];
  const info = a.info[mission.id];
  const own = Math.ceil(K.missionLeft(mission) / 15) * 15;
  // Free time before the deadline, minus work that is due even earlier.
  const minutes = info.overdue ? K.freeSlots(a.now, a.now + K.DAY).length * 15 : Math.max(0, info.free - (info.need - own));
  crisis = { mission: mission.id, minutes, max: Math.max(minutes, own, 60) };
  $('#crisis').innerHTML = `<div class="sky" aria-hidden="true">${SKY}</div><div class="wrap crisis-page"><div class="row between"><b>Crisis mode</b><button data-do="crisis-exit">Exit</button></div>
    <h1>${esc(mission.n)}</h1><p class="lead">${info.overdue ? 'Overdue since' : 'Due'} ${when(mission.due)}</p><div class="clock" id="countdown" role="timer"></div>
    <label for="crisis-time" id="crisis-label"></label><input type="range" id="crisis-time" min="0" max="${crisis.max}" step="15" value="${minutes}"><div class="card" id="crisis-plan"></div></div>`;
  showCrisisPlan();
  showCountdown();
  $('#crisis').showModal();
  fitSky($('#crisis .sky'), $('#crisis'));
  clearInterval(countdown);
  countdown = setInterval(showCountdown, 1000);
}

const crisisMission = () => S.M.find((m) => m.id === crisis.mission);
export function setCrisisTime(value) {
  crisis.minutes = Number(value);
  showCrisisPlan();
}
function showCrisisPlan() {
  const { steps, keep, spare, requiredFit } = K.triage(crisisMission(), crisis.minutes);
  const cut = steps.length - keep.size;
  const needed = steps.reduce((sum, u) => sum + K.timeLeft(u), 0);
  const load = crisis.minutes ? needed / crisis.minutes : 9;
  paintSky($('#crisis .sky'), { mood: 'dusk', fall: cut ? 1.2 : Math.max(0.6, load) });
  $('#crisis-label').textContent = `Time you really have: ${duration(crisis.minutes)}. Drag it down if that's too hopeful.`;
  $('#crisis-plan').innerHTML = `<h2>${cut ? `Do ${keep.size} ${keep.size === 1 ? 'step' : 'steps'}, cut ${cut}` : `Everything fits, with ${duration(spare)} spare`}</h2>
    ${steps.map((u) => `<div class="item ${keep.has(u.id) ? '' : 'cut'}"><div>${esc(u.n)}${u.core ? '' : ' (optional)'}</div><b>${duration(K.timeLeft(u))}</b></div>`).join('')}
    ${requiredFit ? '' : "<p>Even the required steps don't fit. Ask for an extension, or agree what you'll hand in without them.</p>"}
    <button class="main" data-do="crisis-start" ${keep.size || !steps.length ? '' : 'disabled'}>${cut ? 'Use this plan and start' : 'Start now'}</button>`;
}
function showCountdown() {
  const s = Math.max(0, Math.floor((crisisMission().due - Date.now()) / 1000));
  $('#countdown').textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
function endCrisis() {
  clearInterval(countdown);
  crisis = null;
  if ($('#crisis').open) $('#crisis').close();
}
export const crisisActions = {
  'crisis-exit': endCrisis,
  'crisis-start': () => {
    const mission = crisisMission();
    const { steps, keep } = K.triage(mission, crisis.minutes);
    endCrisis();
    if (keep.size < steps.length) {
      app.change('Plan applied. You can restore cut steps in Missions.', () => steps.forEach((u) => { if (!keep.has(u.id)) u.skip = 1; }));
    }
    openFocus(mission.id);
  }
};

/* ---------- Mission form ---------- */
const TEMPLATES = {
  Coding: [['Plan and set up', 0.15], ['Build the core', 0.45], ['Connect and fix bugs', 0.25], ['Polish and README', 0.15, 'optional']],
  Report: [['Research', 0.3], ['Outline', 0.1], ['Write draft', 0.4], ['Edit and format', 0.2]],
  Exam: [['List topics', 0.05], ['Learn weak topics', 0.45], ['Practice questions', 0.35], ['Final revision', 0.15]],
  Slides: [['Gather points', 0.25], ['Make slides', 0.45], ['Rehearse', 0.3]],
  Other: [['First half', 0.5], ['Second half', 0.5]]
};
let stepsTyped = false; // stops a template from replacing the student's own steps

export function fillTemplate() {
  if (stepsTyped || !$('#mission-type')) return;
  const hours = Math.min(100, Math.max(0.5, Number($('#mission-hours').value) || 1));
  $('#mission-steps').value = TEMPLATES[$('#mission-type').value].map(([name, part, optional]) => `${name}, ${Math.max(5, Math.round((hours * 60 * part) / 5) * 5)}${optional ? ', optional' : ''}`).join('\n');
}
export const markStepsTyped = () => (stepsTyped = true);
const inputTime = (t) => `${K.dayKey(t)}T${String(new Date(t).getHours()).padStart(2, '0')}:${String(new Date(t).getMinutes()).padStart(2, '0')}`;

export function openMissionForm(id) {
  const m = S.M.find((x) => x.id === id);
  stepsTyped = Boolean(m);
  const priorities = ['critical', 'high', 'medium', 'low'].map((p) => `<option value="${p}" ${p === (m?.pr || 'medium') ? 'selected' : ''}>${p[0].toUpperCase() + p.slice(1)}</option>`);
  const newOnly = `<div class="two"><label>Type<select id="mission-type">${Object.keys(TEMPLATES).map((t) => `<option>${t}</option>`).join('')}</select></label>
    <label>Your guess, in hours<input id="mission-hours" type="number" min="0.5" max="100" step="0.5" value="5" required></label></div>`;
  const aiButton = app.user()?.ai && !m ? `<label>Assignment details (optional, for AI)<textarea id="mission-details" rows="2" maxlength="3000" placeholder="Paste the brief or marking points"></textarea></label><div class="row"><button type="button" id="ai-button" data-do="ai-steps">Write steps with AI</button><span class="small muted">Sends the name and details to Google Gemini.</span></div>` : '';
  $('#popup').innerHTML = `<form data-form="mission" data-mission="${m?.id || ''}"><h2>${m ? 'Edit mission' : 'New mission'}</h2>
    <label>What do you need to finish?<input id="mission-name" required maxlength="200" value="${m ? esc(m.n) : ''}"></label>
    <div class="two"><label>Deadline<input id="mission-due" type="datetime-local" required value="${inputTime(m ? m.due : K.at(4, 23, 59))}"></label><label>Priority<select id="mission-priority">${priorities.join('')}</select></label></div>
    ${m ? '' : newOnly}${aiButton}
    <label>Steps<textarea id="mission-steps" rows="6">${m ? esc(K.stepsToText(m.subs)) : ''}</textarea></label>
    <p class="small muted">One per line: name, minutes. Add ", optional" to steps you could skip.</p>
    <p class="bad" id="form-error" role="alert"></p><div class="row"><button class="main">${m ? 'Save changes' : 'Add mission'}</button><button type="button" data-do="popup-close">Cancel</button></div></form>`;
  fillTemplate();
  $('#popup').showModal();
}

export async function writeStepsWithAi(_, button) {
  const error = $('#form-error');
  error.textContent = '';
  const name = $('#mission-name').value.trim();
  if (!name) return (error.textContent = 'Name the mission first, so the AI knows what to plan.');
  button.disabled = true;
  button.textContent = 'Writing steps';
  try {
    const { steps } = await api('POST', '/ai/breakdown', { name, details: $('#mission-details').value, hours: Number($('#mission-hours').value) });
    if (!button.isConnected) return; // the form was closed while waiting
    $('#mission-steps').value = K.stepsToText(steps.map((s) => ({ n: s.name, est: s.minutes, core: s.optional ? 0 : 1 })));
    markStepsTyped();
  } catch (err) {
    if (button.isConnected) error.textContent = err.message;
  }
  button.disabled = false;
  button.textContent = 'Write steps with AI';
}

export function submitMission(form) {
  const old = S.M.find((m) => m.id === form.dataset.mission);
  const fail = (message) => ($('#form-error').textContent = message);
  const n = $('#mission-name').value.trim();
  const typed = $('#mission-due').value;
  const due = old && typed === inputTime(old.due) ? old.due : new Date(typed).getTime();
  if (!n) return fail('Give the mission a name.');
  if (!(due > Date.now()) && due !== old?.due) return fail('Pick a deadline in the future.');
  if (due > Date.now() + 5 * 365 * K.DAY) return fail('Pick a deadline within the next 5 years.');
  const { steps, error } = K.parseSteps($('#mission-steps').value, old?.subs);
  if (error) return fail(error);
  if (!old && S.M.length >= 500) return fail('You have 500 missions. Delete some old ones first.');
  $('#popup').close();
  const fields = { n, due, pr: $('#mission-priority').value, subs: steps };
  app.change(old ? 'Changes saved' : 'Mission added', () => {
    if (old) return Object.assign(old, fields);
    const id = K.newId('m');
    S.M.push({ id, c: S.M.length % 6, ...fields });
    ui.open.add(id);
    Object.assign(ui, { tab: 'missions', filter: 'all' });
  });
}

/* ---------- Celebrations ---------- */
function celebrate(title, text) {
  $('#popup').innerHTML = `<div class="party"><div class="sunrise"><div class="sun"></div><div class="sea"></div></div><h2>${title}</h2><p>${text}</p><button class="main" data-do="popup-close">Nice</button></div>`;
  if (!$('#popup').open) $('#popup').showModal();
  confetti();
}
function headStart(ms) {
  if (ms >= 2 * K.DAY) return `${Math.floor(ms / K.DAY)} days early`;
  const hours = Math.floor(ms / K.HOUR);
  return hours ? `${hours} ${hours === 1 ? 'hour' : 'hours'} early` : 'on time';
}
export function celebrateMission(m, levelUp) {
  const early = m.due - m.doneAt;
  const timing = early >= 0 ? `You finished ${esc(m.n)} ${headStart(early)} and earned 100 bonus XP.` : `${esc(m.n)} is finished. Late still counts as done.`;
  celebrate('Mission accomplished', timing + (levelUp ? ` You reached level ${K.level()}.` : ''));
}
export const celebrateLevel = () => celebrate(`Level ${K.level()}`, `You have ${K.xp()} XP. Keep going.`);

/* ---------- Account ---------- */
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/><path class="slash" d="M4 4l16 16"/></svg>';
const passwordField = (id, label, attributes) => `<div class="field"><label for="${id}">${label}</label><div class="password"><input id="${id}" type="password" ${attributes} maxlength="200" required><button type="button" class="eye" data-do="show-password" aria-controls="${id}" aria-label="Show password" aria-pressed="false">${EYE}</button></div></div>`;
export function showPassword(_, button) {
  const input = button.previousElementSibling;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  button.setAttribute('aria-pressed', show);
  button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  input.focus();
}

export function openAccount() {
  const user = app.user();
  $('#popup').innerHTML = `<form data-form="goal"><h2>Account</h2><p class="muted">Signed in as ${esc(user.email)}</p>
      <label>Daily focus goal, in minutes<input id="goal" type="number" min="15" max="960" step="5" value="${S.goal}" required></label><div class="row"><button class="main">Save goal</button><button type="button" data-do="signout">Sign out</button><button type="button" class="link" data-do="popup-close">Close</button></div></form>
    <details><summary>Change password</summary><form data-form="password">${passwordField('password-now', 'Current password', 'autocomplete="current-password"')}${passwordField('password-next', 'New password, at least 8 characters', 'autocomplete="new-password" minlength="8"')}<p class="bad" data-error role="alert"></p><button>Change password</button></form></details>
    <details><summary>Delete account</summary><form data-form="delete-account"><p>This permanently deletes your account, missions and history. It can't be undone.</p>${passwordField('password-delete', 'Your password', 'autocomplete="current-password"')}<p class="bad" data-error role="alert"></p><button class="bad">Delete my account</button></form></details>`;
  $('#popup').showModal();
}

export function openAuth(mode) {
  const signup = mode === 'register';
  $('#popup').innerHTML = `<form data-form="auth" data-mode="${mode}"><h2>${signup ? 'Create your account' : 'Sign in'}</h2>
    <label>Email<input id="auth-email" type="email" autocomplete="email" maxlength="254" required></label>
    ${signup ? passwordField('auth-password', 'Password, at least 8 characters', 'autocomplete="new-password" minlength="8"') : passwordField('auth-password', 'Password', 'autocomplete="current-password"')}
    ${signup ? '<p class="small muted">Keep this password safe. Kairos can\'t reset it by email yet.</p>' : ''}
    <p class="bad" data-error role="alert"></p><div class="row"><button class="main">${signup ? 'Create account' : 'Sign in'}</button><button type="button" data-do="popup-close">Cancel</button></div>
    <button type="button" class="link" data-do="${signup ? 'signin' : 'signup'}">${signup ? 'I already have an account' : 'Create an account instead'}</button></form>`;
  if (!$('#popup').open) $('#popup').showModal();
  $('#auth-email').focus();
}

/** Esc closes a dialog without going through its buttons, so tidy up here too. */
export function watchDialogs() {
  $('#focus').addEventListener('close', () => focus && endFocus());
  $('#focus').addEventListener('cancel', (e) => {
    if (focus && elapsed() >= K.MIN) {
      e.preventDefault();
      toast('Save the session, or choose Exit without saving.');
    }
  });
  $('#crisis').addEventListener('close', () => crisis && endCrisis());
}
