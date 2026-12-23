// Checks everything a browser asks us to save, and keeps only known fields.
const { HttpError } = require('../middleware/errors');

const MAX_TIME = Date.UTC(2100, 0, 1);
const PRIORITIES = ['critical', 'high', 'medium', 'low'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const fail = (what) => {
  throw new HttpError(400, `Could not save: ${what} is not valid.`);
};
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const object = (v, what) => (isObject(v) ? v : fail(what));
const list = (v, max, what) => (Array.isArray(v) && v.length <= max ? v : fail(what));
const text = (v, max, what) => (typeof v === 'string' && v.trim() && v.length <= max ? v : fail(what));
const number = (v, min, max, what) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fail(what));
const time = (v, what) => number(v, 0, MAX_TIME, what);
const id = (v, what) => (typeof v === 'string' && /^[a-z0-9]{1,32}$/i.test(v) ? v : fail(what));

function step(raw) {
  const s = object(raw, 'a step');
  return {
    id: id(s.id, 'a step id'),
    n: text(s.n, 200, 'a step name'),
    est: number(s.est, 5, 6000, 'a step time'),
    core: s.core ? 1 : 0,
    done: s.done ? 1 : 0,
    skip: s.skip ? 1 : 0,
    ...(s.done && s.doneAt !== undefined && { doneAt: time(s.doneAt, 'a finish time') })
  };
}

function mission(raw) {
  const m = object(raw, 'a mission');
  return {
    id: id(m.id, 'a mission id'),
    n: text(m.n, 200, 'a mission name'),
    pr: PRIORITIES.includes(m.pr) ? m.pr : fail('a priority'),
    due: time(m.due, 'a deadline'),
    c: number(m.c, 0, 5, 'a colour'),
    subs: list(m.subs, 60, 'the list of steps').map(step),
    ...(m.doneAt !== undefined && { doneAt: time(m.doneAt, 'a finish time') })
  };
}

function session(raw) {
  const l = object(raw, 'a session');
  return {
    m: id(l.m, 'a session'),
    s: l.s === '' ? '' : id(l.s, 'a session'),
    t: time(l.t, 'a session time'),
    min: number(l.min, 1, 1440, 'a session length')
  };
}

function byDay(raw, what, check) {
  const entries = Object.entries(object(raw, what));
  if (entries.length > 4000) fail(what);
  return Object.fromEntries(entries.map(([day, v]) => (DAY.test(day) ? [day, check(v)] : fail(what))));
}

module.exports = function cleanWorkspace(raw) {
  const d = object(raw, 'the data');
  const free = object(d.free, 'free hours');
  return {
    v: 2,
    M: list(d.M, 500, 'the list of missions').map(mission),
    L: list(d.L, 10000, 'the list of sessions').map(session),
    free: Object.fromEntries(
      [0, 1, 2, 3, 4, 5, 6].map((day) => [
        day,
        [...new Set(list(free[day], 24, 'free hours').map((h) => (Number.isInteger(h) ? number(h, 0, 23, 'free hours') : fail('free hours'))))]
      ])
    ),
    goal: number(d.goal, 15, 960, 'the daily goal'),
    energy: byDay(d.energy, 'energy', (v) => number(v, 1, 5, 'energy')),
    notes: byDay(d.notes, 'notes', (v) => (typeof v === 'string' && v.length <= 2000 ? v : fail('a note'))),
    nudges: number(d.nudges, 0, 1e6, 'the session count')
  };
};
