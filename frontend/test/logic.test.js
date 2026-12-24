import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/logic.js';
import { skyFor, storyResult, storySky } from '../src/views.js';

const step = (id, est, extra = {}) => ({ id, n: id, est, core: 1, done: 0, skip: 0, ...extra });
const mission = (id, due, subs) => ({ id, n: id, pr: 'medium', due, c: 0, subs });
const lateAt = (start) => K.S.M.filter((m) => K.plan(start).finish[m.id] > m.due + K.MIN);
const always = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [17, 18, 20, 21]]));
let now;

beforeEach(() => {
  now = K.at(0, 12);
  K.setState({ ...K.blankState(), free: structuredClone(always) });
});

test('start time for one mission is counted back from its deadline', () => {
  K.S.M = [mission('a', K.at(0, 23), [step('s', 90)])];
  assert.equal(K.analyse(now).last.t, K.at(0, 20, 30));
});

test('starting at the safe time works and 15 minutes later fails, for many random plans', () => {
  let checked = 0;
  let seed = 7;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 300; i++) {
    K.S.M = Array.from({ length: 1 + random(5) }, (_, j) => mission(`m${j}`, K.at(random(6), 13 + random(11), random(4) * 15), [step(`s${i}x${j}`, 15 + random(40) * 5)]));
    const a = K.analyse(now);
    const total = Object.values(a.info).reduce((sum, x) => sum + x.short, 0);
    if (total > 0) assert.ok(lateAt(now).length > 0, 'work that cannot fit must be late');
    else {
      assert.deepEqual(lateAt(a.last.t), []);
      assert.ok(lateAt(a.last.t + K.SLOT).length > 0);
      checked++;
    }
  }
  assert.ok(checked > 50);
});

test('too much work is reported in minutes', () => {
  K.S.M = [mission('a', K.at(1), [step('s', 300)])]; // 4 free hours before midnight
  assert.equal(K.analyse(now).info.a.short, 60);
});

test('overdue missions are flagged and do not break the plan', () => {
  K.S.M = [mission('old', now - K.HOUR, [step('s', 60)])];
  const a = K.analyse(now);
  assert.equal(a.info.old.overdue, true);
  assert.equal(a.last, null);
  assert.equal(K.plan(now).finish.old, K.at(0, 18));
});

test('no free hours at all', () => {
  for (const d in K.S.free) K.S.free[d] = [];
  K.S.M = [mission('a', K.at(2), [step('s', 60)])];
  assert.equal(K.analyse(now).info.a.short, 60);
  assert.equal(K.plan(now).finish.a, Infinity);
});

test('pace is learned from three finished steps and used for time left', () => {
  const done = ['x', 'y', 'z'].map((id) => step(id, 60, { done: 1, doneAt: now }));
  K.S.M = [mission('a', K.at(3), [...done, step('todo', 60)])];
  K.S.L = ['x', 'y'].map((s) => ({ m: 'a', s, t: now, min: 90 }));
  assert.equal(K.pace(), 1);
  K.S.L.push({ m: 'a', s: 'z', t: now, min: 90 });
  assert.equal(K.pace(), 1.5);
  assert.equal(K.missionLeft(K.S.M[0]), 90);
});

test('crisis mode never keeps an optional step while a required one is cut', () => {
  const m = mission('a', K.at(1), [step('big', 120), step('extra', 20, { core: 0 }), step('small', 30)]);
  K.S.M = [m];
  assert.deepEqual([...K.triage(m, 60).keep], ['small']);
  assert.deepEqual([...K.triage(m, 170).keep], ['big', 'small', 'extra']);
});

test('reading typed steps', () => {
  const old = [step('a1', 30, { n: 'Read', done: 1 }), step('b1', 20, { n: 'Write', skip: 1 })];
  const { steps } = K.parseSteps('Read, 40\nWrite, the essay, 25 min, optional\nCheck, 10', old);
  assert.deepEqual(steps.map((s) => [s.id, s.n, s.est, s.core, s.done]).slice(0, 2), [['a1', 'Read', 40, 1, 1], ['b1', 'Write, the essay', 25, 0, 0]]);
  assert.ok(!['a1', 'b1'].includes(steps[2].id));
  assert.ok(K.parseSteps('Read').error);
  assert.ok(K.parseSteps('').error);
  assert.equal(K.parseSteps(K.stepsToText(steps), steps).steps[1].core, 0);
});

test('level and streak', () => {
  K.S.L = [1, 2, 3].map((d) => ({ m: 'a', s: 's', t: K.at(-d, 18), min: 50 }));
  assert.equal(K.streak(), 3);
  assert.equal(K.xp(), 150);
  assert.equal(K.level(), 2);
});

test('the landing page example adds up', () => {
  assert.equal(storyResult(18).title, 'Done by 10 PM');
  assert.equal(storyResult(18).text, '2 hours to spare.');
  assert.equal(storyResult(20).tone, 'warn');
  assert.equal(storyResult(21.5).text, '1½ hours of work left when time runs out.');
  assert.deepEqual([14, 18, 21].map((h) => storySky(h).mood), ['day', 'gold', 'dusk']);
});

test('the sky follows how much spare time is left', () => {
  assert.equal(skyFor(K.analyse(now)).mood, 'day');
  K.S.M = [mission('a', K.at(1), [step('s', 120)])]; // 2 of 4 free hours
  assert.deepEqual(skyFor(K.analyse(now)), { mood: 'day', fall: 0.5 });
  K.S.M[0].subs[0].est = 180;
  assert.equal(skyFor(K.analyse(now)).mood, 'gold');
  K.S.M[0].subs[0].est = 300;
  assert.equal(skyFor(K.analyse(now)).mood, 'dusk');
});
