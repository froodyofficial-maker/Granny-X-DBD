// 1.8.0: the Discord server icon for "Granny Cinematic Universe" (1024x1024, square; shown at ~48 px, so: big shapes only):
// Granny in a Santa hat holding the gold trophy up, a snowy night with Christmas lights behind, and GCU at the bottom in the
// Granny logo's lettering (Rye, OFL, squeezed to the logo's narrow Tuscan letters: tools/test/fonts), white with a black
// outline and drop shadow like the logo.
//   still:  PAGE=discord-page.js OUT=/path/discord.png node render-devlog.mjs
//   GIF:    FRAMES=48 OUTDIR=/tmp/dc PAGE=discord-page.js node render-devlog.mjs   (frame i of a seamless 48-frame loop: falling
//           snow, twinkling lights, a glint across the trophy), then ffmpeg palettegen -> 512x512 GIF
// APP=1 in the page URL is not possible here, so the app icon has its own page (appicon-page.js) built from the same pieces.
import * as THREE from 'three';
import { makeKiller, animate } from './js/models.js';
import { loadGranny } from './js/grannyGlb.js';
import { sky, stars, moon, hills, forest, mkRnd } from './__xmas-common.js';
import { makeTrophy, makeSantaHat, hatOn, holdTrophy, envMap } from './__xmas3d.js';

const S = 1024, N = 48;
let R, sc, cam, gr, tro, glint, bg;
window.setup = async () => {
  await loadGranny();
  { const ff = new FontFace('Rye', await (await fetch('__fonts/rye-400.woff2')).arrayBuffer()); await ff.load(); document.fonts.add(ff); }
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(S, S); R.setClearColor(0, 0);
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.25; R.outputColorSpace = THREE.SRGBColorSpace;
  envMap(R);
  sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0x9ab4ff, 0x2a3450, 1.3));
  const moonL = new THREE.DirectionalLight(0xbcd4ff, 3.6); moonL.position.set(-4, 3.4, -5); sc.add(moonL);
  const rim = new THREE.DirectionalLight(0x8fb8ff, 3.2); rim.position.set(5, 2.5, -3); sc.add(rim);
  const key = new THREE.DirectionalLight(0xffc890, 3.8); key.position.set(0.6, 2.0, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1 }); sc.add(key);
  const red = new THREE.DirectionalLight(0xff5040, 0.6); red.position.set(-3, 0.5, 2); sc.add(red);
  glint = new THREE.PointLight(0xfff0c0, 0, 1.6, 1.2); sc.add(glint);
  gr = makeKiller('granny', {}); sc.add(gr.root); gr.root.rotation.y = 0.12;
  for (let k = 0; k < 18; k++) animate(gr, { anim: 'idle', speed: 0, aim: true }, 1 / 30);
  gr.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  hatOn(gr, makeSantaHat(1), { up: 0.175, fwd: -0.02, tilt: 0.2, size: 0.9 });
  tro = makeTrophy(R); holdTrophy(gr, tro, { size: 1.2, off: [0.0, 0.06, 0.12] });
  cam = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  // the painted night behind (drawn once)
  bg = document.createElement('canvas'); bg.width = bg.height = S; const x = bg.getContext('2d');
  sky(x, S, S * 0.72, true); stars(x, S, S * 0.7, 160, 5);
  hills(x, S, S * 0.7, '#22355a', 90, 11, 'rgba(200,220,255,.35)'); forest(x, S, S * 0.74, 40, 60, 150, '#101a30', '#9fb4d4', 21, 0.8); hills(x, S, S * 0.8, '#7d92b6', 30, 13);
  const gg = x.createLinearGradient(0, S * 0.78, 0, S); gg.addColorStop(0, '#b8c8e4'); gg.addColorStop(1, '#5a6c90'); x.fillStyle = gg; x.fillRect(0, S * 0.8, S, S * 0.2);
  { const hd = new THREE.Vector3(); gr.root.traverse(o => { if (/Head/.test(o.name) && !hd.y) o.getWorldPosition(hd); }); window.__info = { hand: tro.position.toArray(), head: hd.toArray() }; console.error('INFO', JSON.stringify(window.__info)); }
  return true;
};
function inked(x, img) {
  const c = document.createElement('canvas'); c.width = S; c.height = S; const y = c.getContext('2d'); y.drawImage(img, 0, 0);
  const ink = document.createElement('canvas'); ink.width = S; ink.height = S; const z = ink.getContext('2d');
  z.drawImage(c, 0, 0); z.globalCompositeOperation = 'source-in'; z.fillStyle = '#050a18'; z.fillRect(0, 0, S, S);
  for (let a = 0; a < 16; a++) x.drawImage(ink, Math.cos(a / 16 * 6.283) * 8, Math.sin(a / 16 * 6.283) * 8);
  x.save(); x.filter = 'saturate(1.12) contrast(1.08)'; x.drawImage(c, 0, 0); x.restore();
}
// snow that loops in N frames: every flake falls a whole number of screen heights per loop
function snow(x, f, n, seed, min, max, alpha, blur = 0) {
  const r = mkRnd(seed), u = f / N; x.save(); if (blur) x.filter = `blur(${blur}px)`;
  for (let i = 0; i < n; i++) {
    const s = min + r() * (max - min), laps = s > (min + max) / 2 ? 2 : 1, x0 = r() * S, y0 = r() * S, sw = 10 + r() * 20, ph = r() * 6.283;
    const px = x0 + Math.sin(u * 6.283 * laps + ph) * sw, py = (y0 + u * S * laps) % S;
    x.fillStyle = `rgba(250,252,255,${alpha * (0.55 + r() * 0.45)})`; x.beginPath(); x.arc(px, py, s, 0, 7); x.fill();
  }
  x.restore();
}
function arcText(x, txt, cx, cy, r, mid, size, top, spacing = 0.09) {
  x.save(); x.font = `${size}px "Bebas Neue"`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const ws = [...txt].map(ch => x.measureText(ch).width + size * spacing), tot = ws.reduce((a, b) => a + b, 0) - size * spacing;
  let a = mid - (top ? 1 : -1) * tot / 2 / r;
  [...txt].forEach((ch, i) => {
    const w = ws[i], ac = a + (top ? 1 : -1) * (w - size * spacing) / 2 / r;
    x.save(); x.translate(cx + Math.cos(ac) * r, cy + Math.sin(ac) * r); x.rotate(ac + (top ? Math.PI / 2 : -Math.PI / 2));
    x.fillStyle = '#ffe3a0'; x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 6; x.fillText(ch, 0, 0); x.restore();
    a += (top ? 1 : -1) * w / r;
  });
  x.restore();
}
window.frame = (f = 0) => {
  const u = (f % N) / N;
  // the glint: a small warm light sweeping across the cup once per loop (only in the first half)
  const k = Math.min(1, u * 2.2);
  glint.position.copy(tro.position).add(new THREE.Vector3(-0.5 + k, 0.55, 0.35)); glint.intensity = u < 0.46 ? Math.sin(k * Math.PI) * 5 : 0;
  const C = window.CAM || { p: [-0.33, 1.5, 2.25], at: [-0.335, 1.5, 0] };
  cam.position.set(...C.p); cam.lookAt(...C.at); cam.updateProjectionMatrix();
  R.render(sc, cam);
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.drawImage(bg, 0, 0);
  snow(x, f, 160, 11, 1, 2.4, 0.7);
  // a warm glow behind her (fire / window light)
  const wg = x.createRadialGradient(S * 0.55, S * 0.55, 30, S * 0.55, S * 0.55, S * 0.5); wg.addColorStop(0, 'rgba(255,170,90,.22)'); wg.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = wg; x.fillRect(0, 0, S, S);
  inked(x, R.domElement);
  snow(x, f, 60, 12, 3, 5.5, 0.85); snow(x, f, 10, 13, 10, 18, 0.45, 4);
  // vignette inside the circle
  const v = x.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.5); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(2,6,20,.55)'); x.fillStyle = v; x.fillRect(0, 0, S, S);
  // Christmas lights hanging across the top
  const cols = ['#ff3a3a', '#3aff6a', '#4a9cff', '#ffc83a', '#ff5ad8'];
  x.strokeStyle = '#0a0e18'; x.lineWidth = 4; x.beginPath();
  for (let i = 0; i <= 40; i++) { const px = i / 40 * S, py = 26 + Math.sin(i / 40 * Math.PI * 3) ** 2 * 34; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke();
  for (let i = 0; i < 15; i++) {
    const px = (i + 0.5) / 15 * S, py = 26 + Math.sin((i + 0.5) / 15 * Math.PI * 3) ** 2 * 34 + 16, col = cols[i % 5];
    const on = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(u * 6.283 * 2 + i * 1.9));
    x.save(); x.globalAlpha = on; const gl = x.createRadialGradient(px, py, 0, px, py, 40); gl.addColorStop(0, col); gl.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gl; x.fillRect(px - 40, py - 40, 80, 80); x.restore();
    x.fillStyle = '#1a1a1a'; x.fillRect(px - 5, py - 18, 10, 8); x.fillStyle = col; x.beginPath(); x.ellipse(px, py, 10, 15, 0, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.arc(px - 3, py - 4, 3, 0, 7); x.fill();
  }
  // a dark band under the letters so they read on top of her dress
  const bd = x.createLinearGradient(0, S * 0.66, 0, S); bd.addColorStop(0, 'rgba(4,8,20,0)'); bd.addColorStop(0.45, 'rgba(4,8,20,.82)'); bd.addColorStop(1, 'rgba(4,8,20,.95)'); x.fillStyle = bd; x.fillRect(0, S * 0.66, S, S * 0.34);
  // GCU in the Granny lettering: squeezed Rye, white, black outline, drop shadow; snow lying on top
  const txt = 'GCU', fs = 330, sq = 0.56, base = S * 0.97;
  x.save(); x.font = `${fs}px Rye`; x.letterSpacing = '18px'; x.textBaseline = 'alphabetic'; const tw = x.measureText(txt).width * sq; x.restore();
  const tx = (S - tw) / 2;
  const draw = (dx, dy, fn) => { x.save(); x.translate(tx + dx, base + dy); x.scale(sq, 1); x.font = `${fs}px Rye`; x.letterSpacing = '18px'; fn(); x.restore(); };
  draw(12, 12, () => { x.fillStyle = 'rgba(0,0,0,.85)'; x.fillText(txt, 0, 0); });
  draw(0, 0, () => { x.lineJoin = 'round'; x.lineWidth = 16; x.strokeStyle = '#050505'; x.strokeText(txt, 0, 0); });
  draw(0, 0, () => { const g = x.createLinearGradient(0, -fs * 0.75, 0, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e6e0d2'); x.fillStyle = g; x.fillText(txt, 0, 0); });
  return c.toDataURL('image/png');
};
window.ready = true;
