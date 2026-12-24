// Each function returns the HTML of one screen. Text typed by people goes through esc().
import * as K from './logic.js';
import { S } from './logic.js';
import { bar, clock, COLOURS, dateLabel, dayName, dot, duration, esc, headlineTime, hourName, hoursBetween, longDuration, moodOf, tabs, when } from './ui.js';

export const ui = { tab: 'today', filter: 'all', day: 0, delay: 0, open: new Set(), demo: false, story: 14 };

export const PAGES = [['today', 'Today'], ['missions', 'Missions'], ['plan', 'Plan'], ['progress', 'Progress']];
const SUB = {
  plan: [['plan', 'Day'], ['hours', 'Free hours'], ['whatif', 'What if']],
  progress: [['progress', 'Overview'], ['insights', 'Insights'], ['reflection', 'Reflection'], ['awards', 'Awards']]
};
export const pageOf = (tab) => Object.keys(SUB).find((p) => SUB[p].some(([key]) => key === tab)) || tab;

export function status(info) {
  if (info.overdue) return ['Overdue', 'bad'];
  if (info.short > 0) return [`${duration(info.short)} too much`, 'bad'];
  if (info.load > 0.85) return ['Risky', 'bad'];
  if (info.load > 0.6) return ['Tight', 'warn'];
  return ['On track', 'good'];
}

/** Turns the state of all missions into a sky. */
export function skyFor(a) {
  if (a.late.length) return { mood: 'dusk', fall: 1.25 };
  if (a.active.some((m) => a.info[m.id].overdue)) return { mood: 'dusk', fall: 1.1 };
  const load = Math.max(0, ...a.upcoming.map((m) => a.info[m.id].load));
  return { mood: moodOf(load), fall: load };
}
export function currentSky() {
  if (!S) return storySky(ui.story);
  if (ui.tab !== 'whatif') return skyFor(K.analyse());
  return skyFor(K.analyse(Date.now() + ui.delay * K.HOUR));
}

const pick = (list, by) => list.slice().sort(by)[0];

/* ---------- Today ---------- */
function advice(a) {
  const overdue = a.active.find((m) => a.info[m.id].overdue);
  if (a.late.length) {
    const extra = a.late.reduce((sum, m) => sum + a.info[m.id].short, 0);
    return { mission: a.late[0], title: `${duration(extra)} too much work`, text: `${esc(a.late[0].n)} can't fully fit in your free hours before ${when(a.late[0].due)}. Cut something in Crisis mode, or add free hours in Plan.` };
  }
  if (a.last) {
    const now = a.last.t - a.now < K.SLOT;
    return { mission: a.last.mission, title: now ? 'Start now' : `Start by ${headlineTime(a.last.t)}`, wait: now ? '' : longDuration((a.last.t - a.now) / K.MIN), text: `${now ? 'You need every free hour from here' : 'Begin later and something will miss its deadline'}. First up: ${esc(a.last.mission.n)}, due ${when(a.last.mission.due)}.` };
  }
  if (overdue) return { mission: overdue, title: `${esc(overdue.n)} is overdue`, text: 'Finish it, or edit it in Missions to set a new deadline.' };
  return { title: "You're clear", text: 'No work is waiting. Add your next assignment to see when to start it.' };
}

function dayRow(offset, a, blocks) {
  const from = K.at(offset, 6);
  const x = (t) => Math.max(0, Math.min(100, ((t - from) / (18 * K.HOUR)) * 100));
  const free = S.free[new Date(from).getDay()].filter((h) => h >= 6).map((h) => `<i class="free" style="left:${((h - 6) / 18) * 100}%;width:${100 / 18 + 0.1}%"></i>`);
  const work = blocks.filter((b) => b.start >= K.at(offset) && b.start < K.at(offset + 1))
    .map((b) => `<i class="work" title="${esc(b.mission.n)}, ${clock(b.start)} to ${clock(b.end)}" style="left:${x(b.start)}%;width:calc(${x(b.end) - x(b.start)}% - 2px);background:${COLOURS[b.mission.c]}"></i>`);
  const due = a.active.filter((m) => m.due >= K.at(offset) && m.due < K.at(offset + 1)).map((m) => `<p>Due ${clock(m.due)}: ${esc(m.n)}</p>`);
  const name = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : dateLabel(from, { weekday: 'long' });
  return `<div class="day"><b>${name}</b><div class="track">${free.join('')}${work.join('')}${offset === 0 ? `<i class="now" style="left:${x(a.now)}%"></i>` : ''}</div>${due.join('')}</div>`;
}

function today() {
  const a = K.analyse();
  const { mission, title, text, wait } = advice(a);
  const start = mission ? `<button class="main" data-do="focus" data-mission="${mission.id}" data-nudge="1">Start focus session</button>` : '';
  const top = `<div class="hero"><h1>${title}</h1>${wait ? `<p class="wait"><b>${wait}</b> until you have to start</p>` : ''}<p class="lead">${text}</p><div class="row">${start}<button data-do="new" class="${mission ? '' : 'main'}">New mission</button></div></div>`;
  if (!S.M.length) {
    return `<div class="hero"><h1>Let's plan your first deadline</h1><p class="lead">Two quick things and Kairos can tell you exactly when to start.</p></div>
      <div class="card"><div class="item"><div><h3>Add an assignment</h3><p class="small muted">Its deadline, and roughly how long it will take.</p></div><button class="main" data-do="new">New mission</button></div>
      <div class="item"><div><h3>Check your free hours</h3><p class="small muted">We've guessed evenings and weekends. Change them to match your week.</p></div><button data-do="go" data-value="hours">Set hours</button></div></div>`;
  }
  const blocks = K.plan(a.now).blocks;
  const next = a.active.slice(0, 3).map((m) => {
    const [label, tone] = status(a.info[m.id]);
    return `<div class="item">${dot(m)}<div><h3>${esc(m.n)}</h3><p class="small muted">Due ${when(m.due)}, ${duration(K.missionLeft(m))} left</p></div><b class="${tone}">${label}</b></div>`;
  });
  return `${top}
    <div class="grid wide-left"><div class="card"><h2>Next three days</h2><div class="days">${[0, 1, 2].map((d) => dayRow(d, a, blocks)).join('')}
      <div class="day axis"><span></span><div><span>6 AM</span><span>Noon</span><span>6 PM</span><span>12 AM</span></div></div></div>
      <p class="small muted">The lower the <span class="by-day">sun</span><span class="by-night">moon</span> above, the less spare time you have. Here, grey is free time, colour is planned work and the thin line is now.</p></div>
    <div class="card"><h2>Due next</h2>${next.join('') || '<p class="muted">Nothing is due.</p>'}</div></div>`;
}

/* ---------- Missions ---------- */
const started = (m) => m.subs.some((u) => u.done || K.spent(u.id));
const FILTERS = {
  all: () => true,
  critical: (m) => m.pr === 'critical' && !m.doneAt,
  active: (m) => !m.doneAt && started(m),
  pending: (m) => !m.doneAt && !started(m),
  done: (m) => m.doneAt
};

function stepRow(m, u) {
  const cut = u.done || m.doneAt ? '' : `<button class="link small" data-do="cut" data-mission="${m.id}" data-step="${u.id}">${u.skip ? 'Restore' : 'Cut'}</button>`;
  return `<div class="step ${u.done || u.skip ? 'off' : ''}"><label><input type="checkbox" id="tick-${u.id}" data-mission="${m.id}" data-step="${u.id}" ${u.done ? 'checked' : ''} ${u.skip ? 'disabled' : ''}>${esc(u.n)}</label><span class="small muted">${duration(u.est)}</span>${cut}</div>`;
}

function missionCard(m, a) {
  const steps = m.subs.filter((u) => !u.skip);
  const total = steps.reduce((sum, u) => sum + u.est, 0);
  const done = steps.reduce((sum, u) => sum + (u.done ? u.est : 0), 0);
  const [label, tone] = m.doneAt ? (m.doneAt <= m.due ? ['On time', 'good'] : ['Finished late', 'warn']) : status(a.info[m.id]);
  const button = (action, text, cls = '') => `<button class="${cls}" data-do="${action}" data-mission="${m.id}">${text}</button>`;
  return `<article class="card"><div class="row between"><h2>${dot(m)}${esc(m.n)}</h2><b class="${tone}">${label}</b></div>
    <p class="muted gap">${m.doneAt ? `Finished ${when(m.doneAt)}` : `Due ${when(m.due)}, ${duration(K.missionLeft(m))} left`}</p>${bar(total ? (done / total) * 100 : 0, COLOURS[m.c])}
    <details data-open="${m.id}" ${ui.open.has(m.id) ? 'open' : ''}><summary>${steps.filter((u) => u.done).length} of ${steps.length} steps done</summary>
      ${m.subs.map((u) => stepRow(m, u)).join('')}
      <div class="row">${m.doneAt ? button('reopen', 'Reopen') : button('focus', 'Focus', 'main') + button('finish', 'Accomplish') + button('edit', 'Edit')}${button('delete', 'Delete', 'link')}</div>
    </details></article>`;
}

function missions() {
  const a = K.analyse();
  const list = [...a.active, ...K.doneMissions()].filter(FILTERS[ui.filter]);
  const empty = S.M.length ? 'No missions match this filter.' : 'No missions yet. Add your next assignment to get started.';
  return `<div class="row between"><h1>Missions</h1><button class="main" data-do="new">New mission</button></div>
    ${tabs('filter', [['all', 'All'], ['critical', 'Critical'], ['active', 'In progress'], ['pending', 'Not started'], ['done', 'Accomplished']], ui.filter)}
    ${list.length ? `<div class="grid ${list.length > 1 ? 'halves' : ''}">${list.map((m) => missionCard(m, a)).join('')}</div>` : `<div class="card empty"><p class="big">${S.M.length ? 'Nothing here' : 'A clear horizon'}</p><p class="muted">${empty}</p></div>`}`;
}

/* ---------- Plan ---------- */
function planDay() {
  const from = K.at(ui.day);
  const to = K.at(ui.day + 1);
  const inDay = (t) => t >= from && t < to;
  const rows = [
    ...S.L.filter((l) => inDay(l.t)).map((l) => ({ t: l.t, mission: S.M.find((m) => m.id === l.m), note: `${duration(l.min)} logged` })),
    ...K.plan().blocks.filter((b) => inDay(b.start)).map((b) => ({ t: b.start, mission: b.mission, note: `${duration((b.end - b.start) / K.MIN)} planned`, start: true })),
    ...K.activeMissions().filter((m) => inDay(m.due)).map((m) => ({ t: m.due, mission: m, note: 'Deadline', due: true }))
  ].filter((r) => r.mission).sort((a, b) => a.t - b.t);
  return `<div class="row between"><h1>${dateLabel(from, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
    <div class="tabs flat"><button data-do="day" data-value="-1">Previous</button><button data-do="day" data-value="0" aria-pressed="${ui.day === 0}">Today</button><button data-do="day" data-value="1">Next</button></div></div>
    <div class="card">${rows.map((r) => `<div class="item"><b class="time">${clock(r.t)}</b>${dot(r.mission)}<div><h3>${esc(r.mission.n)}</h3><p class="small ${r.due ? 'bad' : 'muted'}">${r.note}</p></div>${r.start ? `<button data-do="focus" data-mission="${r.mission.id}">Start</button>` : ''}</div>`).join('') || '<p class="muted">Nothing on this day.</p>'}</div>`;
}

function hours() {
  const days = [['Mon', 1], ['Tue', 2], ['Wed', 3], ['Thu', 4], ['Fri', 5], ['Sat', 6], ['Sun', 0]];
  const cell = (h) => ([name, d]) => `<button data-do="free" data-day="${d}" data-value="${h}" aria-label="${name} ${hourName(h)}" aria-pressed="${S.free[d].includes(h)}"></button>`;
  const rows = Array.from({ length: 18 }, (_, i) => i + 6).map((h) => `<span>${hourName(h).replace(' ', '').toLowerCase()}</span>${days.map(cell(h)).join('')}`);
  return `<h1>Your free hours</h1><p class="lead">Tap the hours you can really work each week. Your plan updates at once.</p>
    <div class="card"><div class="week-grid"><span></span>${days.map(([name]) => `<span>${name}</span>`).join('')}${rows.join('')}</div></div>`;
}

function whatif() {
  return `<h1>What if you wait?</h1><p class="lead">Drag to delay your start. Kairos replans every mission into the free hours that remain.</p>
    <label for="delay" id="delay-label"></label><input type="range" id="delay" min="0" max="72" value="${ui.delay}"><div id="delay-result" class="compare">${whatifResult()}</div>`;
}
export const whatifLabel = () => (ui.delay ? `Wait ${ui.delay} hours, until ${when(Date.now() + ui.delay * K.HOUR)}` : 'Start now');
export function whatifResult() {
  const now = Date.now();
  const active = K.activeMissions();
  if (!active.length) return '<div class="card muted">Add a mission to compare.</div>';
  const column = (title, { finish }) => {
    const missed = active.filter((m) => finish[m.id] > m.due + K.MIN).length;
    const line = (m) => {
      const f = finish[m.id] ?? now;
      if (f === Infinity) return "Doesn't fit in your free hours";
      const gap = Math.abs(hoursBetween(f, m.due));
      const size = gap ? `${gap}h` : 'under 1h';
      return f <= m.due + K.MIN ? `Done ${when(f)}, ${size} early` : `Done ${when(f)}, <b class="bad">${size} late</b>`;
    };
    return `<div class="card"><h2>${title}</h2><p>${missed ? `${missed} of ${active.length} missions miss the deadline.` : 'Every mission makes it.'}</p>${active.map((m) => `<div class="item"><div><h3>${esc(m.n)}</h3><p class="small">${line(m)}</p></div></div>`).join('')}</div>`;
  };
  return column('Start now', K.plan(now)) + (ui.delay ? column(`Wait ${ui.delay} hours`, K.plan(now + ui.delay * K.HOUR)) : '');
}

/* ---------- Progress ---------- */
function progress() {
  const a = K.analyse();
  const focus = K.focusOn(0);
  const steps = a.active.flatMap((m) => m.subs).filter((u) => !u.skip);
  const done = steps.filter((u) => u.done).length;
  const worst = Math.max(0, ...a.upcoming.map((m) => a.info[m.id].load));
  const fits = a.upcoming.length - a.late.length;
  const energy = S.energy[K.dayKey(Date.now())];
  const waiting = a.active[0]?.subs.filter((u) => K.timeLeft(u)) || [];
  const signal = (name, percent, value, note) => `<div class="signal"><span>${name}</span>${bar(percent)}<b>${value}</b><small>${note}</small></div>`;
  let tip = '';
  if (energy) {
    if (!waiting.length) tip = 'No steps are waiting.';
    else if (energy < 3) tip = `Try 15 minutes on something short: ${esc(pick(waiting, (x, y) => K.timeLeft(x) - K.timeLeft(y)).n)}.`;
    else if (energy > 3) tip = `Take the longest step first: ${esc(pick(waiting, (x, y) => K.timeLeft(y) - K.timeLeft(x)).n)}.`;
    else tip = 'A normal 25 minute session fits.';
  }
  return `<h1>Momentum ${K.momentum()}</h1><p class="lead">Out of 100. 70 points for focus in the last few days against your ${duration(S.goal)} daily goal, 30 for active days this week.</p>
    <div class="grid wide-left"><div class="card"><h2>Today's signal</h2>
      ${signal('Focus', (focus / S.goal) * 100, duration(focus), `of your ${duration(S.goal)} goal today`)}
      ${signal('Urgency', worst * 100, worst > 9.99 ? 'Max' : `${Math.round(worst * 100)}%`, 'of free time needed by your tightest deadline')}
      ${signal('Progress', steps.length ? (done / steps.length) * 100 : 0, `${done}/${steps.length}`, 'steps finished in active missions')}
      ${signal('Outlook', a.upcoming.length ? (fits / a.upcoming.length) * 100 : 100, `${fits}/${a.upcoming.length}`, 'missions that fit before their deadline')}</div>
    <div class="stack"><div class="card"><h2>How's your energy?</h2><div class="tabs flat">${['Drained', 'Low', 'Okay', 'Good', 'Sharp'].map((name, i) => `<button data-do="energy" data-value="${i + 1}" aria-pressed="${energy === i + 1}">${name}</button>`).join('')}</div>${tip && `<p class="tip">${tip}</p>`}</div>
    <div class="card"><h2>Track record</h2><div class="row stats"><p><span class="big">${K.onTime().length} of ${K.doneMissions().length}</span><br><span class="muted">missions on time</span></p><p><span class="big">${K.streak()}</span><br><span class="muted">day streak</span></p></div></div></div></div>`;
}

function insights() {
  const week = [6, 5, 4, 3, 2, 1, 0].map((d) => ({ min: K.focusOn(-d), name: dateLabel(K.at(-d), { weekday: 'short' }) }));
  const most = Math.max(60, ...week.map((d) => d.min));
  const before = K.focusBetween(K.at(-13), K.at(-6));
  const peak = K.peakWindow();
  const steps = K.measuredSteps();
  const longest = Math.max(1, ...steps.flatMap((u) => [u.est, K.spent(u.id)]));
  const compare = (u) => `<div class="guess"><div class="row between small"><span>${esc(u.n)}</span><span class="muted">${duration(u.est)} guessed, ${duration(K.spent(u.id))} real</span></div>${bar((u.est / longest) * 100, 'var(--muted)')}${bar((K.spent(u.id) / longest) * 100)}</div>`;
  const note = steps.length < 3
    ? `Finish ${3 - steps.length} more ${steps.length === 2 ? 'step' : 'steps'} with focus time logged, and Kairos will learn how long things really take you.`
    : `Steps take ${K.pace().toFixed(2)} times as long as you guess. Every plan allows for it.`;
  return `<h1>${duration(week.reduce((sum, d) => sum + d.min, 0))} of focus this week</h1>
    <p class="lead">${before ? `${duration(before)} the week before. ` : ''}${S.L.length ? `You do ${peak.share}% of your work between ${hourName(peak.from)} and ${hourName(peak.from + 2)}.` : 'Log a focus session to see your patterns.'}</p>
    <div class="grid halves"><div class="card"><h2>Focus by day</h2><div class="week">${week.map((d) => `<div><span>${duration(d.min)}</span><i style="height:${(d.min / most) * 140}px"></i>${d.name}</div>`).join('')}</div></div>
    <div class="card"><h2>Your guess against real time</h2><p class="muted">${note}</p>${steps.slice(-4).reverse().map(compare).join('')}</div></div>`;
}

function daySummary(offset) {
  const from = K.at(offset);
  const to = K.at(offset + 1);
  const sessions = S.L.filter((l) => l.t >= from && l.t < to);
  const steps = S.M.flatMap((m) => m.subs).filter((u) => u.done && u.doneAt >= from && u.doneAt < to);
  if (!sessions.length && !steps.length) return offset ? 'Nothing logged.' : 'Nothing logged yet today. This fills itself in as you work.';
  const total = K.focusOn(offset);
  const longest = pick(sessions, (a, b) => b.min - a.min);
  const slow = steps.find((u) => K.spent(u.id) > u.est * 1.1);
  return [
    `You focused for ${duration(total)}, ${total >= S.goal ? 'reaching' : `${duration(S.goal - total)} short of`} your daily goal.`,
    steps.length ? `Finished: ${steps.map((u) => esc(u.n)).join(', ')}.` : 'No step was finished.',
    longest && `Longest session: ${duration(longest.min)} at ${clock(longest.t)}.`,
    slow && `${esc(slow.n)} took ${duration(K.spent(slow.id) - slow.est)} longer than you guessed.`
  ].filter(Boolean).join(' ');
}

function reflection() {
  const tomorrow = K.plan(K.at(1)).blocks.filter((b) => b.start < K.at(2));
  const note = (offset) => S.notes[K.dayKey(K.at(offset))] || '';
  const past = [-1, -2, -3, -4, -5, -6, -7].map((d) => `<div class="item"><div><h3>${dayName(K.at(d)).replace(/^./, (c) => c.toUpperCase())}</h3><p class="muted">${daySummary(d)}${note(d) ? `<br>Your note: ${esc(note(d))}` : ''}</p></div></div>`);
  return `<h1>Today's reflection</h1><p class="lead">${daySummary(0)}</p>
    <div class="grid halves"><div class="card"><label for="note"><h2>Your note</h2></label><textarea id="note" rows="3" maxlength="2000" placeholder="What helped, what got in the way">${esc(note(0))}</textarea><button class="main" data-do="note">Save note</button></div>
    <div class="card"><h2>Tomorrow, if you stop here today</h2>${tomorrow.map((b) => `<div class="item"><b class="time">${clock(b.start)}</b><div>${esc(b.mission.n)}, ${duration((b.end - b.start) / K.MIN)}</div></div>`).join('') || '<p class="muted">Tomorrow is free.</p>'}</div></div>
    <div class="card"><h2>Earlier days</h2>${past.join('')}</div>`;
}

function awards() {
  const xp = K.xp();
  const level = K.level();
  const from = 100 * (level - 1) ** 2;
  const to = 100 * level ** 2;
  const close = K.measuredSteps().filter((u) => Math.abs(K.spent(u.id) / u.est - 1) <= 0.1).length;
  const list = [
    ['Seven day streak', 'Focus 7 days in a row', K.streak(), 7],
    ['Focus master', 'Log 10 hours of focus', Number((S.L.reduce((sum, l) => sum + l.min, 0) / 60).toFixed(1)), 10],
    ['Deadline survivor', 'Finish 3 critical missions on time', K.onTime().filter((m) => m.pr === 'critical').length, 3],
    ['Mission commander', 'Reach level 5', level, 5],
    ['Good listener', "Start 5 sessions from Kairos's advice on Today", S.nudges, 5],
    ['Night owl', 'Log 5 sessions after 9 PM', S.L.filter((l) => new Date(l.t).getHours() >= 21).length, 5],
    ['Flawless five', 'Finish 5 missions on time', K.onTime().length, 5],
    ['Perfect predictor', 'Guess 5 steps within 10%', close, 5],
    ['Momentum master', 'Reach a momentum of 90', K.momentum(), 90]
  ];
  const badge = ([name, how, value, goal]) => {
    const won = value >= goal;
    return `<button class="award ${won ? 'won' : ''}" ${won ? 'data-do="confetti"' : 'disabled'}><span class="ring" style="background:conic-gradient(var(--accent) ${Math.min(1, value / goal) * 360}deg, var(--line) 0)"><b>${won ? 'Won' : `${Math.floor((value / goal) * 100)}%`}</b></span><span><b>${name}</b><br><span class="small muted">${how}. ${won ? '' : `${value} of ${goal} so far.`}</span></span></button>`;
  };
  return `<h1>Level ${level}</h1><p class="lead">${xp} XP, ${to - xp} to level ${level + 1}. You earn 1 per focus minute, 20 per finished step and 100 per mission finished on time.</p>${bar(((xp - from) / (to - from)) * 100)}
    <div class="card awards">${list.map(badge).join('')}</div>`;
}

const VIEWS = { today, missions, plan: planDay, hours, whatif, progress, insights, reflection, awards };
export function screen() {
  const sub = SUB[pageOf(ui.tab)];
  const demo = ui.demo ? '<p class="demo">You\'re trying the demo with sample data. Changes here aren\'t saved. <button class="link" data-do="signup">Create your account</button></p>' : '';
  return `<div class="wrap">${demo}${sub ? tabs('go', sub, ui.tab) : '<div class="space"></div>'}${VIEWS[ui.tab]()}</div>`;
}

/* ---------- Landing page ----------
   One essay, due at midnight, needing 4 hours. Visitors drag the start time. */
const STORY = { open: 14, need: 4, due: 24 };
const storyTime = (h) => (h === 24 ? 'midnight' : `${Math.floor(h) % 12 || 12}${h % 1 ? ':30' : ''} ${h < 12 ? 'AM' : 'PM'}`);
const hoursText = (h) => `${h % 1 ? (h < 1 ? 'half an hour' : `${Math.floor(h)}½ hours`) : `${h} ${h === 1 ? 'hour' : 'hours'}`}`;
export function storyResult(start) {
  const spare = STORY.due - STORY.need - start;
  if (spare > 0) return { title: `Done by ${storyTime(start + STORY.need)}`, text: `${hoursText(spare)} to spare.`, tone: 'good' };
  if (spare === 0) return { title: 'Done at midnight', text: 'This is the last safe moment to start.', tone: 'warn' };
  return { title: 'It no longer fits', text: `${hoursText(-spare)} of work left when time runs out.`, tone: 'bad' };
}
export function storySky(start) {
  const load = STORY.need / Math.max(0.1, STORY.due - start);
  return { mood: moodOf(load), fall: (start - STORY.open) / (STORY.due - STORY.need - STORY.open) };
}
export function storyHtml(start) {
  const { title, text, tone } = storyResult(start);
  return `<span class="muted">Start at ${storyTime(start)}</span><p class="big">${title}</p><p class="${tone}">${text[0].toUpperCase()}${text.slice(1)}</p>`;
}

export function landing() {
  const x = (h) => ((h - STORY.open) / (STORY.due - STORY.open)) * 100;
  const evening = (name, start, note, tone) => `<div class="evening"><h3>${name}</h3><div class="track"><i class="work" style="left:${x(start)}%;width:${x(24) - x(start)}%"></i></div><p class="${tone}">${note}</p></div>`;
  const feature = (title, text) => `<div><h3>${title}</h3><p class="muted">${text}</p></div>`;
  return `<div class="wrap landing">
    <div class="hero"><h1>Know the last safe moment to start</h1>
    <p class="lead">Kairos compares the work you have left with the hours you're really free, then tells you exactly when to begin.</p>
    <div class="row"><button class="main" data-do="signup">Create free account</button><button data-do="demo">Try the demo</button></div></div>
    <section class="card story"><div><h2>An essay is due at midnight</h2><p class="muted">It needs 4 hours. Drag to put it off.</p></div>
      <div id="story-result" aria-live="polite">${storyHtml(ui.story)}</div>
      <div class="story-slider"><input type="range" id="story" min="14" max="24" step="0.5" value="${ui.story}" aria-label="When you start the essay"><div class="row between small muted"><span>2 PM</span><span>Midnight</span></div></div></section>
    <section class="split"><div><h2 class="big">Same evening, two endings</h2><p class="lead">A reminder tells you the essay is due at midnight. By the time that feels urgent, it's too late to finish.</p></div>
      <div>${evening('Reminded at 10 PM', 22, 'Only 2 of the 4 hours fit.', 'bad')}${evening('Told to start by 8 PM', 20, 'All 4 hours fit.', 'good')}<div class="row between small muted"><span>2 PM</span><span>Midnight</span></div></div></section>
    <section class="features">
      ${feature('Plans around your week', 'Mark your free hours once. Every assignment is fitted into them, earliest deadline first.')}
      ${feature('Shows the cost of waiting', 'Delay your start and see exactly which deadlines you would miss.')}
      ${feature('Helps when it gets tight', 'Crisis mode shows what to finish and what to cut in the time you have.')}
      ${feature('Learns your real pace', 'Focus sessions compare your guesses with real time, so later plans get better.')}
    </section>
    <p class="muted closing">Kairos is an ancient Greek word for the right moment.</p></div>`;
}
