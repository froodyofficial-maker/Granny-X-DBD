// 1.8.0: themes as one list (settings.theme), and the Christmas theme.
// A theme = how the menus look (html.theme-<id>), its loading screens, its menu music and, for Christmas, snow in the
// matches. Only one is equipped at a time. Owned themes stay owned (profile.themes[id]); the Christmas one is free for
// everyone. On the first start of 1.8.0 every player is switched to the Christmas theme once (profile.xmasSet); they can
// equip any theme they own again in Settings or the Store afterwards. Adding a theme later = an entry in THEMES, its CSS
// under html.theme-<id>, and (optionally) its loading art / music.
import { nowMs } from './config.js';
import { ownsViTheme } from './vi.js';

export const XMAS_FROM = Date.UTC(2026, 11, 1);
export const THEMES = {
  none: { id: 'none', name: 'Classic', desc: 'The original fog: dark menus and the 3D loading reel.' },
  xmas: { id: 'xmas', name: 'Christmas', desc: 'Snowy menus with lights and a Christmas tree, Christmas loading screens for every character, snow on every map and the Christmas menu music.', free: true },
  vi: { id: 'vi', name: 'GTA VI', desc: 'Neon sunset menus, GTA-style loading screens and the GTA VI menu music.' },
};
export const ownsTheme = (profile, id) => id === 'none' || (id === 'xmas' ? true : id === 'vi' ? ownsViTheme(profile) : !!(profile.themes && profile.themes[id]));
export const themesOwned = profile => Object.keys(THEMES).filter(id => ownsTheme(profile, id));

// the equipped theme (settings.theme; older saves only had settings.viTheme)
export function themeOf(settings, profile) {
  let t = settings.theme;
  if (!THEMES[t]) t = settings.viTheme !== false && ownsViTheme(profile) ? 'vi' : 'none';
  return ownsTheme(profile, t) ? t : 'none';
}
export function setTheme(settings, id) {
  settings.theme = id;
  settings.viTheme = id === 'vi'; // (vi.js reads this one)
}
// the one-time switch to the Christmas theme (themes bought before stay owned)
export function xmasMigrate(settings, profile) {
  // 2.0: Christmas is over: back to the plain look once (the theme stays owned and can be put on again)
  if (nowMs() >= Date.UTC(2027, 0, 1)) { if (profile.xmasOff) return false; (profile.themes ||= {}).xmas = true; if (profile.xmasSet && settings.theme === 'xmas') setTheme(settings, 'none'); profile.xmasSet = profile.xmasOff = 1; return true; }
  if (profile.xmasSet || nowMs() < XMAS_FROM) return false;
  (profile.themes ||= {}).xmas = true;
  if (ownsViTheme(profile)) profile.themes.vi = true;
  setTheme(settings, 'xmas');
  profile.xmasSet = 1;
  return true;
}

// the menu overlay for the Christmas theme: a string of lights along the top, falling snow, the moon, snowy drifts and
// pines along the bottom, a Santa hat on the Granny logo. All CSS-animated.
export function applyXmasTheme(on) {
  document.documentElement.classList.toggle('theme-xmas', on);
  const menu = document.getElementById('menu'), old = document.getElementById('xm-sky');
  if (!on) { if (old) old.remove(); return; }
  if (!menu || old) return;
  const sky = document.createElement('div'); sky.id = 'xm-sky'; sky.setAttribute('aria-hidden', 'true');
  sky.innerHTML = `<div class="xm-glow"></div><div class="xm-snow s1"></div><div class="xm-snow s2"></div><div class="xm-snow s3"></div>${lights()}`;
  menu.insertBefore(sky, menu.firstChild);
}
// a sagging wire with bulbs along the top of the screen (SVG, scales with the width)
function lights() {
  const n = 26, cols = ['#ff3a2a', '#ffc24a', '#48e06a', '#5aa8ff'];
  let wire = 'M0 6', bulbs = '';
  for (let i = 0; i < n; i++) {
    const x0 = i * 100 / n, x1 = (i + 1) * 100 / n, xm = (x0 + x1) / 2;
    wire += ` Q${xm.toFixed(2)} 22 ${x1.toFixed(2)} 6`;
    const bx = xm, by = 13.5, c = cols[i % 4];
    bulbs += `<g class="xb b${i % 4}" style="--c:${c}"><rect x="${(bx - 0.18).toFixed(2)}" y="${by - 1.6}" width="0.36" height="1.8" fill="#2a2a2a"/><ellipse cx="${bx.toFixed(2)}" cy="${by + 2.4}" rx="0.42" ry="2.4" fill="${c}"/></g>`;
  }
  return `<svg class="xm-lights" viewBox="0 0 100 24" preserveAspectRatio="none"><path d="${wire}" fill="none" stroke="#141414" stroke-width="0.35" vector-effect="non-scaling-stroke"/>${bulbs}</svg>`;
}
// snowy ground with pine silhouettes (their tops caught in snow)
function hills() {
  let pines = '';
  const P = [[3, 30], [8, 22], [12, 34], [86, 26], [91, 38], [96, 28], [99, 20]];
  for (const [x, h] of P) {
    const w = h * 0.36, y = 100;
    pines += `<path d="M${x} ${y - h} L${x + w / 2} ${y - h * 0.62} L${x + w * 0.3} ${y - h * 0.62} L${x + w * 0.62} ${y - h * 0.3} L${x + w * 0.36} ${y - h * 0.3} L${x + w * 0.7} ${y} L${x - w * 0.7} ${y} L${x - w * 0.36} ${y - h * 0.3} L${x - w * 0.62} ${y - h * 0.3} L${x - w * 0.3} ${y - h * 0.62} L${x - w / 2} ${y - h * 0.62} Z" fill="#0a0f1a"/>`
      + `<path d="M${x} ${y - h} L${x + w * 0.22} ${y - h * 0.84} L${x} ${y - h * 0.88} L${x - w * 0.22} ${y - h * 0.84} Z" fill="#dfe7f4" opacity=".85"/>`;
  }
  return `<svg class="xm-hills" viewBox="0 0 100 100" preserveAspectRatio="none">${pines}
    <path d="M0 86 C14 80 26 90 40 86 C55 82 66 92 80 87 C90 84 96 86 100 84 L100 100 L0 100 Z" fill="#cdd7e6" opacity=".14"/>
    <path d="M0 92 C18 87 30 95 48 92 C64 89 78 96 100 91 L100 100 L0 100 Z" fill="#e6edf7" opacity=".2"/></svg>`;
}

// the Christmas loading-screen tips
export const XMAS_TIPS = [
  "The Tournament: win a bot match as fast as you can. Any killer, any mode. The fastest player wins a Discord profile effect (worth under $8).",
  'The Tournament runs until 12 December, 11:59 PM. Join the official Discord to be able to claim the prize.',
  'Snow falls on every map while the Christmas theme is on. Switch themes in Settings or the Store.',
  'Every survivor has to die for a Tournament time to count: one escape and the run is void.',
  'Two Killers mode counts for the Tournament too, if all eight survivors die.',
  "Granny hears footsteps in the snow just as well as on her floorboards.",
  'Your Tournament claim code is in the Tournament panel. Post it in the Discord.',
  'Every character has their own Christmas loading screen: yours comes first.',
];
