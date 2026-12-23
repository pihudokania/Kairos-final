// Small helpers shared by every screen.
import { HOUR, at, startOfDay, DAY } from './logic.js';

export const $ = (selector) => document.querySelector(selector);
export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const COLOURS = ['#f0603f', '#138a7f', '#4a6fdc', '#c04f8b', '#b67c12', '#7a5cd0'];

export function duration(minutes) {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}
export const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const hourName = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
export function dayName(t) {
  const days = Math.round((startOfDay(t) - at(0)) / DAY);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  const far = Math.abs(days) > 300;
  return new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(far && { year: 'numeric' }) });
}
export const when = (t) => `${clock(t)} ${dayName(t)}`;
export const dateLabel = (t, options) => new Date(t).toLocaleDateString('en-GB', options);
export const hoursBetween = (a, b) => Math.round((b - a) / HOUR);

export const bar = (percent, colour = '') =>
  `<div class="bar"><i style="width:${Math.max(0, Math.min(100, percent))}%;${colour ? `background:${colour}` : ''}"></i></div>`;
export const dot = (mission) => `<i class="dot" style="background:${COLOURS[mission.c]}"></i>`;
export const tabs = (action, items, current) =>
  `<div class="tabs">${items.map(([key, label]) => `<button data-do="${action}" data-value="${key}" aria-pressed="${key === current}">${label}</button>`).join('')}</div>`;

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
