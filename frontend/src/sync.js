// Saves the workspace after every change. Unsaved changes are also kept in this
// browser, so closing the tab or losing the connection does not lose work.
import { api } from './api.js';
import { S } from './logic.js';

const KEY = 'kairos.unsaved';
let userId = null;
let rev = 0;
let dirty = false;
let saving = null;
let timer;
let hooks = {};

const store = (fn) => { try { return fn(localStorage); } catch { return null; } };
const keepLocal = () => store((ls) => ls.setItem(KEY, JSON.stringify({ userId, rev, data: S })));
const dropLocal = () => store((ls) => ls.removeItem(KEY));

/** Loads the saved data. `on` = { status(text), replaced(data), signedOut() } */
export async function open(id, on) {
  hooks = on;
  const saved = await api('GET', '/workspace');
  userId = id;
  rev = saved.rev;
  dirty = false;
  const local = store((ls) => JSON.parse(ls.getItem(KEY)));
  if (local?.userId === id && local.rev === rev && local.data?.v === 2) {
    dirty = true;
    timer = setTimeout(push, 0);
    return local.data;
  }
  if (local?.userId === id) dropLocal(); // something newer was saved elsewhere
  return saved.data;
}

export function changed() {
  if (!userId) return;
  dirty = true;
  keepLocal();
  hooks.status('Saving');
  clearTimeout(timer);
  timer = setTimeout(push, 600);
}

export function push() {
  clearTimeout(timer);
  if (saving) return saving;
  if (!dirty || !userId) return Promise.resolve();
  saving = send().finally(() => (saving = null));
  return saving;
}

async function send() {
  while (dirty && userId) {
    dirty = false;
    try {
      rev = (await api('PUT', '/workspace', { rev, data: S })).rev;
      if (dirty) keepLocal();
      else {
        dropLocal();
        hooks.status('Saved');
      }
    } catch (err) {
      if (err.status === 409) {
        const latest = await api('GET', '/workspace').catch(() => null);
        if (latest) {
          rev = latest.rev;
          dirty = false;
          dropLocal();
          hooks.status('Saved');
          hooks.replaced(latest.data, 'Your data changed on another device, so the newest copy is shown. Please redo your last change.');
          return;
        }
      }
      dirty = true;
      if (err.status === 401) return hooks.signedOut();
      if (err.status === 400) return hooks.status(err.message);
      hooks.status('Not saved yet. Trying again soon.');
      timer = setTimeout(push, 8000);
      return;
    }
  }
}

/** Picks up changes made on another device when this tab is looked at again. */
export async function refresh() {
  if (!userId || dirty || saving) return;
  const latest = await api('GET', '/workspace').catch(() => null);
  if (latest && !dirty && !saving && latest.rev > rev) {
    rev = latest.rev;
    hooks.replaced(latest.data);
  }
}

export const hasUnsaved = () => dirty || Boolean(saving);

export function close(forget) {
  clearTimeout(timer);
  userId = null;
  dirty = false;
  if (forget) dropLocal();
}
