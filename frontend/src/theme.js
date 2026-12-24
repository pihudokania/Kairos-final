// Light or dark. Follows the device until the student picks one with the button.
const KEY = 'kairos.theme';
const device = matchMedia('(prefers-color-scheme: dark)');
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const apply = (theme) => (document.documentElement.dataset.theme = theme);

export const theme = () => document.documentElement.dataset.theme;

export function startTheme(redraw) {
  apply(['light', 'dark'].includes(saved()) ? saved() : device.matches ? 'dark' : 'light');
  device.addEventListener('change', () => {
    if (saved()) return;
    apply(device.matches ? 'dark' : 'light');
    redraw();
  });
}

/** The page fades across while the moon, or the sun, comes up. */
export function switchTheme(redraw) {
  const next = theme() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(KEY, next); } catch { /* lasts until the tab closes */ }
  const swap = () => {
    apply(next);
    redraw();
    const sky = document.querySelector('#sky');
    sky.classList.add('rising');
    setTimeout(() => sky.classList.remove('rising'), 1500);
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (document.startViewTransition && !still) document.startViewTransition(swap);
  else swap();
}
