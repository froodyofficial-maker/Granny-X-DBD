// 1.9.1: the front end's behaviour: a title screen, one gliding menu cursor with keyboard and gamepad control, picture pickers instead of
// drop-down boxes, tabbed settings, filled sliders and the fades between screens. The looks are in css/style.css ("1.9.1 front end").
import { sound } from './audio.js';
import { art } from './portraits.js';
const $ = id => document.getElementById(id), TOUCH = () => document.documentElement.classList.contains('mobile');

// ---------- fades ----------
let fadeEl = null;
export function dip(ms = 420, hold = 60) { // a short dip to black that hides a cut
  if (!fadeEl) { fadeEl = document.createElement('div'); fadeEl.id = 'fade'; document.body.appendChild(fadeEl); }
  fadeEl.getAnimations().forEach(a => a.cancel());
  fadeEl.animate([{ opacity: 1 }, { opacity: 1, offset: hold / (ms + hold) }, { opacity: 0 }], { duration: ms + hold, easing: 'ease-out' });
}

// ---------- title screen ----------
export const titleUp = () => document.body.classList.contains('title-up');
export function openTitle({ version, onGo, ready }) {
  const t = document.createElement('div'); t.id = 'title-screen';
  t.innerHTML = `<div class="ts-bars"></div><div class="ts-in"><div class="ts-logo logo-imgs"><span class="lg-granny"></span><i class="x-mark">×</i><span class="lg-dbd"></span></div>
    <div class="ts-go"><span>${TOUCH() ? 'Tap to enter' : 'Press any key'}</span></div></div><div class="ts-foot"><span>Fan-made game, not official</span><span>v${version}</span></div>`;
  document.body.appendChild(t); document.body.classList.add('title-up');
  let gone = false;
  const go = e => {
    if (gone || (e && e.type === 'keydown' && (e.key === 'F11' || e.key === 'F12' || e.metaKey || e.altKey))) return; if (ready && !ready()) return; gone = true;
    removeEventListener('keydown', go, true); if (e && e.preventDefault && e.type === 'keydown') { e.preventDefault(); e.stopPropagation(); }
    sound.init(); sound.play('click'); t.classList.add('out'); document.body.classList.remove('title-up'); enter(); if (onGo) onGo(); setTimeout(() => t.remove(), 900);
  };
  t.addEventListener('pointerup', go); addEventListener('keydown', go, true); return go;
}
export function enter() { const m = $('menu'); m.classList.remove('menu-enter'); void m.offsetWidth; m.classList.add('menu-enter'); setTimeout(() => m.classList.remove('menu-enter'), 1500); }

// ---------- the menu cursor, keys and gamepad ----------
function setupNav() {
  const nav = $('mainnav'), cur = document.createElement('i'); cur.id = 'nav-cursor'; nav.prepend(cur);
  const items = () => [...nav.querySelectorAll('button:not(.hidden)')]; let at = null;
  const move = b => { if (!b || at === b && cur.style.height) return; at = b; cur.classList.toggle('b'); cur.style.transform = `translateY(${b.offsetTop}px)`; cur.style.height = b.offsetHeight + 'px'; { const sp = b.querySelector('span'), rg = document.createRange(); rg.selectNodeContents(sp); cur.style.width = Math.round(rg.getBoundingClientRect().width + 26) + 'px'; } for (const x of items()) x.classList.toggle('at', x === b); };
  nav.addEventListener('mouseover', e => { const b = e.target.closest('button'); if (b) move(b); });
  nav.addEventListener('focusin', e => { const b = e.target.closest('button'); if (b) { move(b); } });
  const first = () => { at = null; move(items().find(b => b.dataset.act === 'play-survivor') || items()[0]); };
  addEventListener('resize', () => { const b = at; at = null; cur.style.height = ''; move(b || items()[0]); }); setTimeout(first, 60); if (document.fonts && document.fonts.ready) document.fonts.ready.then(first);
  const inMenu = () => !titleUp() && !document.documentElement.classList.contains('ls-up') && !$('menu').classList.contains('hidden') && !$('menu').classList.contains('panel-open') && !$('menu').classList.contains('store-open') && $('announce').classList.contains('hidden');
  const step = d => { const l = items(), i = Math.max(0, l.indexOf(at)), b = l[(i + d + l.length) % l.length]; b.focus({ preventScroll: true }); move(b); sound.play('hover'); b.dispatchEvent(new Event('mouseenter')); };
  addEventListener('keydown', e => { if (!inMenu() || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) return; if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); step(1); } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); step(-1); } else if (e.key === 'Enter' && at && document.activeElement !== at) { e.preventDefault(); at.click(); } });
  // gamepad: d-pad / left stick to move, A to choose, B to go back (menus only)
  let held = {}; const focusables = () => { const root = !$('store').classList.contains('hidden') ? $('store') : $('panel'); return [...root.querySelectorAll('button, input, summary, [tabindex="0"]')].filter(b => b.offsetParent && !b.disabled); };
  setInterval(() => {
    const p = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); if (!p || document.hidden) return;
    const b = i => p.buttons[i] && p.buttons[i].pressed, S = { up: b(12) || p.axes[1] < -0.6, down: b(13) || p.axes[1] > 0.6, left: b(14) || p.axes[0] < -0.6, right: b(15) || p.axes[0] > 0.6, a: b(0), b: b(1) }, hit = k => S[k] && !held[k]; const was = held; held = S; held = { ...S }; const H = k => S[k] && !was[k]; void hit;
    if (titleUp()) { if (H('a') || b(9)) dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); return; }
    if ($('menu').classList.contains('hidden') || !$('announce').classList.contains('hidden')) return;
    if (inMenu()) { if (H('down')) step(1); if (H('up')) step(-1); if (H('a') && at) at.click(); return; }
    if (H('b')) { dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return; }
    const f = focusables(), i = f.indexOf(document.activeElement), d = H('down') || H('right') ? 1 : H('up') || H('left') ? -1 : 0;
    if (d) { const el = f[(i + d + f.length) % f.length]; if (el) { el.focus(); el.scrollIntoView({ block: 'nearest' }); sound.play('hover'); } } if (H('a') && document.activeElement) document.activeElement.click();
  }, 90);
}
function setupFoot() {
  const f = document.createElement('div'); f.id = 'menu-foot'; f.className = 'pc-only';
  const draw = () => { const sub = $('menu').classList.contains('panel-open') || $('menu').classList.contains('store-open'), h = (sub ? '' : '<span><kbd>↑</kbd><kbd>↓</kbd> Move</span><span><kbd>Enter</kbd> Select</span>') + (sub ? '<span><kbd>Esc</kbd> Back</span>' : '') + '<span><kbd>F11</kbd> Fullscreen</span>'; if (f.innerHTML !== h) f.innerHTML = h; };
  draw(); new MutationObserver(draw).observe($('menu'), { attributes: true, attributeFilter: ['class'] }); $('menu').appendChild(f);
}

// ---------- pickers: the drop-down box stays (hidden) and does the work, this is what you see ----------
const pickers = [];
function picker(id, { pic, sub, cls = '' } = {}) {
  const s = $(id); if (!s) return; const d = document.createElement('div'); d.className = 'pick ' + cls;
  d.innerHTML = `<div class="pk-pic"></div><button type="button" class="pk-b l" aria-label="Previous">‹</button><div class="pk-t"><b></b><small></small></div><button type="button" class="pk-b r" aria-label="Next">›</button><div class="pk-dots"></div>`;
  s.classList.add('pk-src'); s.after(d); let key = '', pics = '';
  const opts = () => [...s.options].filter(o => !o.disabled && !o.hidden);
  const draw = dir => {
    const l = opts(), i = Math.max(0, l.findIndex(o => o.value === s.value)), o = l[i]; if (!o) return; const url = pic ? pic(o.value) : '', k = l.length + '|' + i + '|' + o.textContent + '|' + (url || '').length; if (k === key) return; key = k;
    d.querySelector('b').textContent = o.textContent; d.querySelector('small').textContent = (sub && sub(o.value)) || ''; d.querySelector('.pk-dots').innerHTML = l.length > 14 ? '' : l.map((_, n) => `<i class="${n === i ? 'on' : ''}"></i>`).join('');
    if (pic && url !== pics) { pics = url; const w = d.querySelector('.pk-pic'), im = document.createElement('i'); if (url) im.style.backgroundImage = `url("${url}")`; else im.className = 'q'; w.appendChild(im); im.animate([{ opacity: 0, transform: `translateX(${(dir || 0) * 6}%) scale(1.06)` }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' }); while (w.children.length > 2) w.firstChild.remove(); setTimeout(() => { while (w.children.length > 1) w.firstChild.remove(); }, 400); }
    if (dir) d.querySelector('.pk-t').animate([{ opacity: 0, transform: `translateX(${dir * 18}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
  };
  const go = n => { const l = opts(), i = Math.max(0, l.findIndex(o => o.value === s.value)); s.value = l[(i + n + l.length) % l.length].value; sound.play('hover'); draw(n); s.dispatchEvent(new Event('change', { bubbles: true })); };
  d.querySelector('.l').onclick = e => { e.preventDefault(); go(-1); }; d.querySelector('.r').onclick = e => { e.preventDefault(); go(1); }; d.querySelector('.pk-t').onclick = () => go(1); if (pic) d.querySelector('.pk-pic').onclick = () => go(1);
  s.addEventListener('change', () => draw(0)); pickers.push(draw); draw(0);
}

// ---------- your flashlight: a pool of light on the menu, trailing the mouse a little, never quite still ----------
function torch() {
  const root = document.documentElement, P = { x: innerWidth * 0.3, y: innerHeight * 0.62, tx: innerWidth * 0.3, ty: innerHeight * 0.62 }; if (TOUCH()) return;
  addEventListener('pointermove', e => { P.tx = e.clientX; P.ty = e.clientY; }, { passive: true });
  addEventListener('focusin', e => { const r = e.target.getBoundingClientRect && e.target.matches(':focus-visible') && e.target.getBoundingClientRect(); if (r && r.width) { P.tx = Math.min(r.left + r.width * 0.5, r.left + 320); P.ty = r.top + r.height / 2; } });
  let last = 0; const run = now => {
    requestAnimationFrame(run); const on = !$('menu').classList.contains('hidden') || !$('results').classList.contains('hidden') || !$('pause').classList.contains('hidden'); if (!on || now - last < 15) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const k = 1 - Math.exp(-dt * 9); P.x += (P.tx - P.x) * k; P.y += (P.ty - P.y) * k; const s = now / 1000, x = P.x + Math.sin(s * 0.9) * 7 + Math.sin(s * 2.3) * 2.5, y = P.y + Math.sin(s * 1.2 + 1) * 6;
    root.style.setProperty('--mx', x.toFixed(1) + 'px'); root.style.setProperty('--my', y.toFixed(1) + 'px');
  }; requestAnimationFrame(run);
}
// ---------- a row of choices becomes one value with an arrow on each side (the buttons stay, hidden, and do the work) ----------
function stepper(seg) {
  seg.dataset.st = 1; const w = document.createElement('div'); w.className = 'stp'; w.innerHTML = '<button type="button" class="l" aria-label="Previous"></button><b></b><button type="button" class="r" aria-label="Next"></button><u></u>'; seg.after(w); seg.classList.add('seg-src');
  const list = () => [...seg.querySelectorAll('button')].filter(b => !b.classList.contains('hidden') && !b.disabled && b.style.display !== 'none'); let key = '';
  const draw = () => { const l = list(), i = l.findIndex(b => b.classList.contains('on')), k = l.length + '|' + i + '|' + (l[i] ? l[i].textContent : ''); if (k === key) return; key = k; w.querySelector('b').textContent = l[i] ? l[i].textContent : ''; w.querySelector('u').innerHTML = l.length > 9 ? '' : l.map((_, n) => `<i class="${n === i ? 'on' : ''}"></i>`).join(''); };
  const go = d => { const l = list(); if (!l.length) return; const i = Math.max(0, l.findIndex(b => b.classList.contains('on'))); l[(i + d + l.length) % l.length].click(); draw(); w.querySelector('b').animate([{ opacity: 0, transform: `translateX(${d * 14}px)` }, { opacity: 1, transform: 'none' }], { duration: 170, easing: 'ease-out' }); };
  w.querySelector('.l').onclick = e => { e.preventDefault(); go(-1); }; w.querySelector('.r').onclick = e => { e.preventDefault(); go(1); }; w.querySelector('b').onclick = () => go(1);
  new MutationObserver(draw).observe(seg, { attributes: true, subtree: true, childList: true, attributeFilter: ['class', 'disabled', 'style'] }); draw();
}
const steppers = () => document.querySelectorAll('#panel .seg:not([data-st]), #pause .seg:not([data-st])').forEach(stepper);

// ---------- settings in tabs ----------
const TABS = { game: ['Game', ['set-name', 'news-opt', 'set-mtimer', 'set-lb', 'set-theme-row', 'set-vimus-row', 'set-snow-row', 'set-backup', 'set-net', 'set-subs']], gfx: ['Graphics', ['set-quality', 'set-adv', 'set-style', 'set-dynres', 'set-afs', 'set-fps', 'set-bright', 'set-fov']], ctl: ['Controls', ['tc-edit', 'set-sens', 'set-invert', 'keybinds']], cam: ['Camera', ['[data-cam]']], snd: ['Audio', ['set-vol', 'set-music']] };
function setupSettings() {
  const P = $('p-settings'), bar = document.createElement('div'); bar.className = 'set-tabs';
  for (const c of [...P.children]) { let t = 'game'; for (const k in TABS) if (TABS[k][1].some(q => q[0] === '[' ? c.matches(q) || c.querySelector(q) : c.id === q || c.querySelector('#' + q))) { t = k; break; } c.dataset.tab = t; }
  bar.innerHTML = Object.entries(TABS).map(([k, v]) => `<button type="button" data-k="${k}">${v[0]}</button>`).join(''); P.prepend(bar);
  const show = k => { for (const b of bar.children) b.classList.toggle('on', b.dataset.k === k); for (const c of P.children) if (c !== bar) c.classList.toggle('tab-off', c.dataset.tab !== k); P.dataset.on = k; };
  for (const b of bar.children) b.onclick = () => { sound.play('click'); show(b.dataset.k); const body = P.parentElement; if (body) body.scrollTop = 0; }; show('gfx');
}
const fillRange = r => { const a = +r.min || 0, b = +r.max || 1; r.style.setProperty('--f', ((r.value - a) / (b - a) * 100).toFixed(1) + '%'); };

export function setupMenuUI({ mapImg, killers, modes }) {
  setupNav(); setupFoot(); setupSettings(); torch(); steppers();
  const face = k => { try { return k === 'random' || !k ? '' : art('portrait', k, 'default', 256, 256); } catch { return ''; } };
  picker('bots-gm');
  picker('bots-map', { cls: 'big', pic: v => v === 'random' ? '' : mapImg(v) });
  picker('bots-killer', { cls: 'big face', pic: face, sub: v => killers[v] ? killers[v].ability.name : '' });
  picker('bots-killer2', { cls: 'big face', pic: face, sub: v => killers[v] ? killers[v].ability.name : '' });
  const tick = () => { steppers(); if (!$('pause').classList.contains('hidden')) document.querySelectorAll('#pause input[type=range]').forEach(fillRange); if ($('menu').classList.contains('hidden') || $('panel').classList.contains('hidden')) return; if (!$('p-play').classList.contains('hidden')) for (const f of pickers) f(0); document.querySelectorAll('#panel input[type=range]').forEach(fillRange); };
  setInterval(tick, 250); document.addEventListener('input', e => { if (e.target.type === 'range') fillRange(e.target); });
  new MutationObserver(tick).observe($('panel'), { attributes: true, attributeFilter: ['class'] });
  document.querySelectorAll('input[type=range]').forEach(fillRange);
}
