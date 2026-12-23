// The maths behind Kairos. No page code here, so it can be tested on its own.
//
// S is the signed-in student's data:
//   M: missions  { id, n: name, pr: priority, due, c: colour, doneAt?, subs: [steps] }
//      steps     { id, n: name, est: guessed minutes, core: 1 if required, done, skip, doneAt? }
//   L: focus sessions { m: mission id, s: step id, t: start time, min }
//   free: { 0..6 (Sunday first): [free hours of that day] }
//   goal: daily focus goal in minutes. energy and notes are keyed by 'YYYY-MM-DD'.
export let S = null;
export const setState = (state) => (S = state);

export const MIN = 60 * 1000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
export const SLOT = 15 * MIN; // work is planned in 15 minute blocks

export const newId = (prefix) => prefix + Math.random().toString(36).slice(2, 12);

export const blankState = () => ({
  v: 2,
  M: [],
  L: [],
  free: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, d % 6 ? [18, 19, 20, 21] : [10, 11, 12, 16, 17, 18]])),
  goal: 120,
  energy: {},
  notes: {},
  nudges: 0
});

/* ---------- Dates ---------- */
export const startOfDay = (t) => new Date(t).setHours(0, 0, 0, 0);

/** The time `hour:minute` on the day that is `days` from today. */
export function at(days, hour = 0, minute = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute);
  return +d;
}

export function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/* ---------- Time spent and time left ---------- */
export const spent = (stepId) => S.L.reduce((sum, l) => sum + (l.s === stepId ? l.min : 0), 0);

/** Finished steps with logged time: the evidence for how well the student guesses. */
export const measuredSteps = () =>
  S.M.flatMap((m) => m.subs)
    .filter((u) => u.done && spent(u.id) > 0)
    .sort((a, b) => (a.doneAt || 0) - (b.doneAt || 0));

/** Real time divided by guessed time. 1 until three steps have been measured. */
export function pace() {
  const steps = measuredSteps();
  if (steps.length < 3) return 1;
  const guessed = steps.reduce((sum, u) => sum + u.est, 0);
  const real = steps.reduce((sum, u) => sum + spent(u.id), 0);
  return Math.min(2.5, Math.max(0.6, real / guessed));
}

export const timeLeft = (step) => (step.done || step.skip ? 0 : Math.max(10, step.est * pace() - spent(step.id)));
export const missionLeft = (m) => (m.doneAt ? 0 : m.subs.reduce((sum, u) => sum + timeLeft(u), 0));
export const nextStep = (m) => m.subs.find((u) => !u.done && !u.skip);
export const activeMissions = () => S.M.filter((m) => !m.doneAt).sort((a, b) => a.due - b.due);
const blocks = (m) => Math.ceil(missionLeft(m) / 15);

/** Every free 15 minute block between two times. */
export function freeSlots(from, to) {
  const out = [];
  for (let t = Math.ceil(from / SLOT) * SLOT; t + SLOT <= to + MIN; t += SLOT) {
    const d = new Date(t);
    if (S.free[d.getDay()].includes(d.getHours())) out.push(t);
  }
  return out;
}

/* ---------- The last safe start ----------
   Fill free time backwards from the furthest deadline. Each block goes to the
   unfinished mission with the latest deadline that still allows it. The earliest
   block used is the last moment the student can begin and still finish everything.
   Work that finds no block is exactly the work that cannot fit. */
export function analyse(now = Date.now()) {
  const active = activeMissions();
  const upcoming = active.filter((m) => m.due > now);
  const info = {};
  const remaining = {};
  let last = null;
  let workDue = 0;

  const slots = upcoming.length ? freeSlots(now, upcoming.at(-1).due) : [];
  for (const m of upcoming) {
    remaining[m.id] = blocks(m);
    workDue += remaining[m.id];
    const free = slots.filter((t) => t + SLOT <= m.due + MIN).length;
    info[m.id] = { need: workDue * 15, free: free * 15, load: free ? workDue / free : workDue ? Infinity : 0, short: 0 };
  }

  for (const t of slots.slice().reverse()) {
    const m = upcoming.findLast((x) => remaining[x.id] > 0 && x.due + MIN >= t + SLOT);
    if (!m) continue;
    remaining[m.id]--;
    info[m.id].start = t;
    last = { t, mission: m };
  }

  for (const m of upcoming) info[m.id].short = remaining[m.id] * 15;
  for (const m of active) if (m.due <= now) info[m.id] = { overdue: true, need: missionLeft(m), free: 0, load: Infinity, short: 0 };

  return { now, active, upcoming, info, last, late: upcoming.filter((m) => info[m.id].short > 0) };
}

/** Plan forwards from a time, earliest deadline first. */
export function plan(from = Date.now()) {
  const active = activeMissions();
  const remaining = Object.fromEntries(active.map((m) => [m.id, blocks(m)]));
  const finish = {};
  const out = [];
  const horizon = Math.min(180 * DAY, Math.max(21 * DAY, (active.at(-1)?.due ?? 0) - from + 7 * DAY));
  for (const t of active.length ? freeSlots(from, from + horizon) : []) {
    const m = active.find((x) => remaining[x.id] > 0);
    if (!m) break;
    remaining[m.id]--;
    finish[m.id] = t + SLOT;
    const prev = out.at(-1);
    if (prev && prev.mission === m && prev.end === t) prev.end = t + SLOT;
    else out.push({ mission: m, start: t, end: t + SLOT });
  }
  for (const m of active) if (remaining[m.id] > 0) finish[m.id] = Infinity;
  return { blocks: out, finish };
}

/** Crisis mode: which steps fit in `minutes`. Optional steps only join once every required one fits. */
export function triage(mission, minutes) {
  const steps = mission.subs.filter((u) => timeLeft(u) > 0);
  const keep = new Set();
  let spare = minutes;
  const take = (u) => {
    if (timeLeft(u) > spare) return;
    keep.add(u.id);
    spare -= timeLeft(u);
  };
  const required = steps.filter((u) => u.core);
  required.forEach(take);
  const requiredFit = required.every((u) => keep.has(u.id));
  if (requiredFit) steps.filter((u) => !u.core).forEach(take);
  return { steps, keep, spare, requiredFit };
}

/* ---------- Progress ---------- */
export const focusBetween = (a, b) => S.L.reduce((sum, l) => sum + (l.t >= a && l.t < b ? l.min : 0), 0);
export const focusOn = (days) => focusBetween(at(days), at(days + 1));

export function streak() {
  let day = focusOn(0) > 0 ? 0 : -1;
  let count = 0;
  while (focusOn(day) > 0) {
    count++;
    day--;
  }
  return count;
}

export function momentum() {
  const recent = Math.min(1, focusBetween(at(-3), at(1)) / (3 * S.goal));
  const activeDays = [0, 1, 2, 3, 4, 5, 6].filter((i) => focusOn(-i) > 0).length / 7;
  return Math.round(70 * recent + 30 * activeDays);
}

/** The two hours in a row with the most logged focus. */
export function peakWindow() {
  const hours = Array(24).fill(0);
  for (const l of S.L) for (let i = 0; i < l.min; i += 5) hours[new Date(l.t + i * MIN).getHours()] += Math.min(5, l.min - i);
  let best = 0;
  for (let h = 0; h < 23; h++) if (hours[h] + hours[h + 1] > hours[best] + hours[best + 1]) best = h;
  const total = hours.reduce((a, b) => a + b, 0);
  return { from: best, share: total ? Math.round((100 * (hours[best] + hours[best + 1])) / total) : 0 };
}

export const doneMissions = () => S.M.filter((m) => m.doneAt).sort((a, b) => b.doneAt - a.doneAt);
export const onTime = () => doneMissions().filter((m) => m.doneAt <= m.due);

export const xp = () => S.L.reduce((sum, l) => sum + l.min, 0) + 20 * S.M.flatMap((m) => m.subs).filter((u) => u.done).length + 100 * onTime().length;
export const level = () => Math.floor(Math.sqrt(xp() / 100)) + 1;

/* ---------- Reading steps typed by the student ---------- */
/** Turns "Name, minutes, optional" lines into steps, keeping progress on steps that already exist. */
export function parseSteps(text, old = []) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { error: 'Add at least one step.' };
  if (lines.length > 60) return { error: 'Use 60 steps or fewer.' };
  const parsed = [];
  for (const line of lines) {
    const match = line.match(/^(.+?),\s*(\d+)\s*(?:m|mins?|minutes)?\s*(,\s*optional)?$/i);
    const est = match && Number(match[2]);
    if (!match || est < 5 || est > 6000) return { error: `"${line}" needs a name, a comma, then at least 5 minutes.` };
    parsed.push({ n: match[1].trim().slice(0, 200), est, core: match[3] ? 0 : 1 });
  }
  const used = new Set();
  const claim = (step) => step && !used.has(step.id) && (used.add(step.id), step);
  const matches = parsed.map((p) => claim(old.find((u) => u.n === p.n && !used.has(u.id))));
  // A line whose name matches nothing is a rename of the step in the same place.
  const steps = parsed.map((p, i) => ({ id: newId('s'), done: 0, skip: 0, ...(matches[i] || claim(old[i]) || {}), ...p }));
  return { steps };
}
export const stepsToText = (steps) => steps.map((u) => `${u.n}, ${u.est}${u.core ? '' : ', optional'}`).join('\n');
