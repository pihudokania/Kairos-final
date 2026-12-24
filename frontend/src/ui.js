// Small helpers shared by every screen.
import { HOUR, at, startOfDay, DAY } from './logic.js';

export const $ = (selector) => document.querySelector(selector);
export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const COLOURS = ['#dd5a45', '#23898d', '#5a6bc4', '#b9477f', '#c08320', '#7d569f'];

export function duration(minutes) {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}
// The space before AM or PM must not break across lines.
export const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '\u00a0');
export const hourName = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
export function dayName(t) {
  const days = Math.round((startOfDay(t) - at(0)) / DAY);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  const far = Math.abs(days) > 300;
  return new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(far && { year: 'numeric' }) });
}
/** For waits that can be days long: "2 days 19h" instead of "67h 32m". */
export function longDuration(minutes) {
  const days = Math.floor(minutes / 1440);
  if (!days) return duration(minutes);
  const hours = Math.floor((minutes % 1440) / 60);
  return `${days} ${days === 1 ? 'day' : 'days'}${hours ? ` ${hours}h` : ''}`;
}
/** Short enough for a headline: "8:15 PM today", "Sunday 12:00 PM" or "12:00 PM 9 Jan". */
export function headlineTime(t) {
  const days = Math.round((startOfDay(t) - at(0)) / DAY);
  if (days < 2) return `${clock(t)} ${dayName(t)}`;
  if (days < 7) return `${dateLabel(t, { weekday: 'long' })} ${clock(t)}`;
  return `${clock(t)} ${dateLabel(t, { day: 'numeric', month: 'short' })}`;
}
export const when = (t) => `${clock(t)} ${dayName(t)}`;
export const dateLabel = (t, options) => new Date(t).toLocaleDateString('en-GB', options);
export const hoursBetween = (a, b) => Math.round((b - a) / HOUR);

export const bar = (percent, colour = '') =>
  `<div class="bar"><i style="width:${Math.max(0, Math.min(100, percent))}%;${colour ? `background:${colour}` : ''}"></i></div>`;
export const dot = (mission) => `<i class="dot" style="background:${COLOURS[mission.c]}"></i>`;
export const tabs = (action, items, current) =>
  `<div class="tabs">${items.map(([key, label]) => `<button data-do="${action}" data-value="${key}" aria-pressed="${key === current}">${label}</button>`).join('')}</div>`;

/* ---------- The sky ----------
   The app's main signal: the lower the sun, the less spare time is left.
   In dark mode the same element is drawn as a moon.
   mood is 'day' (on track), 'gold' (tight) or 'dusk' (risky or too late).
   fall is 0 with the sun high, 1 on the horizon, and more once it has set. */
export const SKY = `<div class="air day"></div><div class="air gold"></div><div class="air dusk"></div>
  <div class="stars"></div><div class="sun"></div><div class="sea"><div class="air day"></div><div class="air gold"></div><div class="air dusk"></div>
  <div class="glints">${'<i></i>'.repeat(6)}</div></div>`;
export const moodOf = (load) => (load > 0.85 ? 'dusk' : load > 0.6 ? 'gold' : 'day'); // same limits as the status labels
export function paintSky(sky, { mood, fall }, page = sky.parentElement) {
  sky.style.setProperty('--fall', Math.max(0, Math.min(1.3, fall)).toFixed(3));
  sky.dataset.mood = mood;
  page.dataset.mood = mood;
}
/** Puts the horizon just above the first card, however long the text on the sky is. */
export function fitSky(sky, content) {
  const card = content.querySelector('.card');
  if (!card) return sky.style.removeProperty('--horizon');
  const top = card.getBoundingClientRect().top - sky.getBoundingClientRect().top;
  sky.style.setProperty('--horizon', `${Math.max(150, Math.round(top - 26))}px`);
}

let toastTimer;
export function toast(message, undo = false) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(message)}</span>${undo ? '<button data-do="undo">Undo</button>' : ''}`;
  // Pop-ups cover the page, so the message moves inside the open one.
  (document.querySelector('dialog[open]') || document.body).append(el);
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 6000);
}
export function hideToast() {
  $('#toast').classList.remove('on');
  document.body.append($('#toast'));
}

export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 50; i++) {
    const piece = document.createElement('i');
    piece.className = 'confetti';
    piece.style.cssText = `left:${Math.random() * 100}%;background:${COLOURS[i % 6]};animation-delay:${Math.random() * 0.5}s`;
    (document.querySelector('dialog[open]') || document.body).append(piece);
    setTimeout(() => piece.remove(), 3200);
  }
}
