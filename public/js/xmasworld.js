// 1.8.0: Mistletoe Lane (map 'xmas', laid out in xmasmap.js): draws the neighbourhood. Houses (siding or brick walls from
// world.js; here: floors, wallpaper, ceilings, gable roofs with snow, eave lights, icicles, chimneys, door and window frames,
// curtains), their rooms (fireplace, tree, sofa, the dinner table, sideboard, lamps) and what she left in them: the dead,
// posed once and baked into the map's merged meshes (models.js corpseParts), with the blood painted into their vertices,
// open wounds, guts, organs, pools and smears, writing on the walls. Outside: snowmen, lawn reindeer, a deflated Santa,
// candy canes, a sleigh, cars, the town tree, market stalls, carolers round a lamp post.
// Everything static goes into one Batch: one mesh per material for the whole map (a few dozen draw calls in all).
import * as THREE from 'three';
import { mat, mergeGeos, corpseParts, snowTop } from './models.js';
import { BODY_MATS } from './human.js';
import { makeVictimCar } from './grannyGlb.js';
import { tex } from './textures.js';
import { rng } from './map.js';

// wall styles of the houses (world.js draws the walls with these too)
export const XSTYLES = {
  siding: () => mat(0xd8d2c4, { map: 'boards', rough: 0.9, tint: 0 }),
  sidingb: () => mat(0x8a9cb0, { map: 'boards', rough: 0.9, tint: 0.35 }),
  sidingr: () => mat(0xa04a3c, { map: 'boards', rough: 0.9, tint: 0.45 }),
  sidingg: () => mat(0x8a9a7c, { map: 'boards', rough: 0.9, tint: 0.35 }),
  paper: () => mat(0xd8ccb0, { rough: 0.95 }),
  picket: () => mat(0xeeeae0, { map: 'boards', rough: 0.85, tint: 0 }),
};
const BRICK = () => mat(0xc0aca4, { map: 'brick', rough: 0.95, uvm: 1.6, tint: 0 });
const wallMat = st => (XSTYLES[st] || BRICK)();

const H = 3.0, T = 0.18;
const I4 = new THREE.Matrix4();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const p3 = (m, x, y, z) => V(x, y, z).applyMatrix4(m);
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
const col = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);
const BLOOD = new THREE.Color(0.12, 0.006, 0.006); // (linear: soaked cloth and skin, dark)

// ---------- canvas textures ----------
const cnv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const canvasTex = (c, rep = true) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
function wallpaper(k) {
  const [c, x] = cnv(256), R = rng(91 + k);
  const base = ['#2c4a34', '#e6dcc2', '#5a1c22'][k], ink = ['#b89a50', '#a8282c', '#c8a050'][k];
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  if (k === 1) { // cream with red stripes and holly sprigs
    x.fillStyle = ink; for (let i = 0; i < 4; i++) { x.fillRect(i * 64 + 4, 0, 6, 256); x.fillRect(i * 64 + 14, 0, 2, 256); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const cx = i * 64 + 40, cy = j * 64 + (i % 2) * 32 + 16; x.fillStyle = '#2a5a34'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 6, cy, 7, 3.5, s * 0.5, 0, 7); x.fill(); } x.fillStyle = '#b01818'; x.beginPath(); x.arc(cx, cy + 3, 2.6, 0, 7); x.fill(); }
  } else { // damask diamonds
    x.strokeStyle = ink; x.fillStyle = ink; x.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const cx = i * 128 + (j % 2) * 64, cy = j * 128 - 64; if (cy > 300) continue;
      for (const [ox, oy] of [[0, 0], [128, 0], [0, 256], [-128, 0]]) {
        const X = cx + ox, Y = cy + oy;
        x.beginPath(); x.moveTo(X, Y - 46); x.bezierCurveTo(X + 30, Y - 20, X + 30, Y + 20, X, Y + 46); x.bezierCurveTo(X - 30, Y + 20, X - 30, Y - 20, X, Y - 46); x.stroke();
        x.beginPath(); x.arc(X, Y, 7, 0, 7); x.fill();
        for (const s of [-1, 1]) { x.beginPath(); x.ellipse(X + s * 12, Y - 18, 8, 3, s * 0.9, 0, 7); x.fill(); x.beginPath(); x.ellipse(X + s * 12, Y + 18, 8, 3, -s * 0.9, 0, 7); x.fill(); }
      }
    }
  }
  // age: stains, darker toward the floor
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(30,20,10,${R() * 0.06})`; x.beginPath(); x.arc(R() * 256, R() * 256, 10 + R() * 40, 0, 7); x.fill(); }
  return canvasTex(c);
}
function rugTex() {
  const [c, x] = cnv(256);
  x.fillStyle = '#6a1418'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#d8b060'; x.lineWidth = 6; x.strokeRect(14, 14, 228, 228); x.strokeStyle = '#1e3a26'; x.lineWidth = 10; x.strokeRect(28, 28, 200, 200);
  x.fillStyle = '#d8b060'; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const cx = 56 + i * 36, cy = 56 + j * 36; x.beginPath(); x.moveTo(cx, cy - 9); x.lineTo(cx + 9, cy); x.lineTo(cx, cy + 9); x.lineTo(cx - 9, cy); x.fill(); }
  return canvasTex(c, false);
}
function roadTex() {
  const [c, x] = cnv(256, 512), R = rng(5);
  x.fillStyle = '#1c1d20'; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(${R() < 0.6 ? '8,8,10' : '60,62,68'},${R() * 0.3})`; x.fillRect(R() * 256, R() * 512, 1 + R() * 3, 1 + R() * 3); }
  // 1.9.0: wheel tracks worn dark, thin slush between and beside them breaking up into crumbs, cracks, tar seams
  const id = x.getImageData(0, 0, 256, 512), d = id.data, h2 = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); };
  const ns = (u, v, pu, pv) => { const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, w = t => t * t * (3 - 2 * t), a = (m, k) => h2(((m % pu) + pu) % pu, ((k % pv) + pv) % pv); return (a(i, j) * (1 - w(f)) + a(i + 1, j) * w(f)) * (1 - w(g)) + (a(i, j + 1) * (1 - w(f)) + a(i + 1, j + 1) * w(f)) * w(g); };
  const fb = (u, v) => ns(u * 8, v * 16, 8, 16) * 0.5 + ns(u * 19, v * 38, 19, 38) * 0.3 + ns(u * 53, v * 106, 53, 106) * 0.2;
  for (let j = 0; j < 512; j++) for (let i = 0; i < 256; i++) {
    const u = i / 256, v = j / 512, k = (j * 256 + i) * 4, n = fb(u, v), e = Math.min(u, 1 - u), track = Math.min(Math.abs(u - 0.29), Math.abs(u - 0.71));
    let s = Math.max(0, 1 - e / 0.09) * 1.1 + Math.max(0, Math.min(1, (track - 0.09) / 0.07)) * 0.42; s = Math.max(0, Math.min(1, (s + n * 1.15 - 0.95) * 2.6));
    const g = 0.75 + h2(i, j) * 0.5; for (let q = 0; q < 3; q++) d[k + q] = d[k + q] * g * (1 - s) + [126, 134, 148][q] * (0.72 + n * 0.45) * s;
  }
  x.putImageData(id, 0, 0);
  x.strokeStyle = 'rgba(6,6,8,0.7)'; for (let i = 0; i < 7; i++) { let px = 40 + R() * 176, py = R() * 512; x.lineWidth = 0.7 + R(); x.beginPath(); x.moveTo(px, py); for (let q = 0; q < 9; q++) { px += (R() - 0.5) * 26; py += (R() - 0.3) * 22; x.lineTo(px, py); } x.stroke(); }
  return canvasTex(c);
}
const MSGS = ['SHE HEARD YOU', 'MERRY CHRISTMAS', 'NAUGHTY', 'SILENT NIGHT', 'HO HO HO'];
// the writing on the walls: one row each, painted in blood with drips
function msgTex() {
  const [c, x] = cnv(1024, 1280), R = rng(17);
  x.clearRect(0, 0, 1024, 1280);
  MSGS.forEach((m, i) => {
    const y = i * 256 + 150, fs = Math.min(170, 1900 / m.length);
    x.font = `900 ${fs}px Impact, "Arial Black", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.save(); x.translate(512, y); x.rotate((R() - 0.5) * 0.06); x.scale(1, 1.1);
    // a rough brush: the letters stamped a few times, slightly off, then drips
    for (let k = 0; k < 4; k++) { x.fillStyle = `rgba(${110 + R() * 40},${4 + R() * 8},${4 + R() * 6},${0.55 + R() * 0.3})`; x.fillText(m, (R() - 0.5) * 6, (R() - 0.5) * 6); }
    x.restore();
    const w = x.measureText(m).width;
    for (let k = 0; k < m.length * 2.2; k++) {
      const dx = 512 - w / 2 + R() * w, len = 12 + Math.pow(R(), 2) * 90, wd = 2 + R() * 4;
      x.fillStyle = `rgba(${100 + R() * 30},5,5,0.85)`; x.fillRect(dx, y - 8, wd, len); x.beginPath(); x.arc(dx + wd / 2, y - 8 + len, wd * 0.9, 0, 7); x.fill();
    }
    for (let k = 0; k < 30; k++) { x.fillStyle = 'rgba(110,6,6,0.8)'; x.beginPath(); x.arc(512 - w / 2 - 30 + R() * (w + 60), y - fs + R() * (fs + 40), 1 + R() * 4, 0, 7); x.fill(); }
  });
  const t = canvasTex(c, false); return t;
}
// hand prints and drag marks (2x2): open hand, smeared hand sliding down, four finger trails, a bare footprint
// ---------- blood that looks like blood ----------
// 2x2 atlas like the game's (0 impact splatter, 1 pool, 2 spray with runs, 3 drag smear), built from a thickness field:
// thin film = lighter and see-through, thick = near black-red, a darker dried rim, satellite drops elongated away from
// the impact. wet: glossy, with a normal map from the thickness (the meniscus catches the light); snow: soaked in, a
// pink halo bleeding into the crystals, grainy, matte (also used for blood soaked into cloth).
const BLOOD_TEX = {};
export function bloodTex(kind) {
  if (BLOOD_TEX[kind]) return BLOOD_TEX[kind];
  const snow = kind === 'snow', N = 1024, C = 512, R = rng(snow ? 7071 : 4243);
  const th = new Float32Array(N * N);
  // a wobbly outline: radius factor by angle (random harmonics)
  const wob = (amp, n = 9) => { const L = new Float32Array(512); for (let k = 2; k <= n; k++) { const ph = R() * 6.28, a = amp * (0.6 + R() * 0.8) / Math.pow(k, 0.9); for (let i = 0; i < 512; i++) L[i] += a * Math.sin(k * i / 512 * 6.2832 + ph); } return t => 1 + L[((t * 81.487 + 512) | 0) & 511]; };
  // an ellipse of blood (cell-local px): rx along ang, ry across; h = thickness; edge = how soft the meniscus is
  const drop = (ox, oy, cx, cy, rx, ry, ang, h, rough = 0.12, edge = 0.25) => {
    const W = wob(rough), ca = Math.cos(ang), sa = Math.sin(ang), rr = Math.max(rx, ry) * (1 + rough * 2) + 2;
    const x0 = Math.max(0, Math.floor(cx - rr)), x1 = Math.min(C - 1, Math.ceil(cx + rr)), y0 = Math.max(0, Math.floor(cy - rr)), y1 = Math.min(C - 1, Math.ceil(cy + rr));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x - cx, dy = y - cy, u = (dx * ca + dy * sa) / rx, v = (-dx * sa + dy * ca) / ry, d = Math.hypot(u, v), r = W(Math.atan2(v, u));
      if (d >= r) continue;
      const t = h * Math.pow(Math.min(1, (r - d) / (edge * r) + 0.02), 0.55), i = (oy + y) * N + ox + x;
      if (t > th[i]) th[i] = t;
    }
  };
  // cell 0: impact splatter: a blot, crown spikes, drops thrown outward getting smaller and longer with distance
  {
    const ox = 0, oy = 0, cx = 256, cy = 256;
    drop(ox, oy, cx, cy, 78, 70, R() * 6, 1, 0.32, 0.3);
    for (let k = 0; k < 7; k++) { const a = R() * 6.28, d = 40 + R() * 40; drop(ox, oy, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 30 + R() * 22, 18 + R() * 12, a, 0.9, 0.25); }
    for (let k = 0; k < 26; k++) { const a = R() * 6.28, d = 70 + R() * 50; drop(ox, oy, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 26 + R() * 30, 3 + R() * 4, a, 0.6, 0.15, 0.4); }
    for (let k = 0; k < 170; k++) {
      const a = R() * 6.28, d = 90 + Math.pow(R(), 1.6) * 150, s = Math.max(1.6, 13 * (1 - (d - 90) / 170) * (0.4 + R() * 0.8)), el = 1 + (d - 80) / 55;
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; drop(ox, oy, x, y, s * el, s, a, 0.75, 0.1);
      if (R() < 0.35) drop(ox, oy, x + Math.cos(a) * (s * el + 6 + R() * 10), y + Math.sin(a) * (s * el + 6 + R() * 10), s * 0.4, s * 0.35, a, 0.6, 0.05); // the tail bead
    }
  }
  // cell 1: a pool that has spread: thick dark middle, lobes where it ran, a few drips round it
  {
    const ox = C, oy = 0, cx = 256, cy = 256;
    drop(ox, oy, cx, cy, 175, 150, R() * 6, 1.25, 0.16, 0.35);
    for (let k = 0; k < 6; k++) { const a = R() * 6.28, d = 120 + R() * 40; drop(ox, oy, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 50 + R() * 40, 34 + R() * 22, a, 1.0, 0.25, 0.4); }
    for (let k = 0; k < 30; k++) { const a = R() * 6.28, d = 175 + R() * 60, s = 2 + R() * 9; drop(ox, oy, cx + Math.cos(a) * d, cy + Math.sin(a) * d, s * (1 + R()), s, a, 0.7, 0.1); }
  }
  // cell 2: a spray (cast off / arterial) along x; on walls the bigger drops run down (+y)
  {
    const ox = 0, oy = C, y0 = 190;
    for (let k = 0; k < 260; k++) {
      const t = Math.pow(R(), 0.8), x = 24 + t * 464, y = y0 + Math.sin(t * 3.2) * 40 + (R() - 0.5) * (16 + t * 110), s = Math.max(1.4, (1 - t) * 15 * (0.35 + R() * 0.9));
      drop(ox, oy, x, y, s * (1.3 + t * 2.4), s, (R() - 0.5) * 0.4, 0.8, 0.1);
      if (s > 7 && R() < 0.45) { const L = 40 + R() * 200, w = Math.min(5, s * 0.35); drop(ox, oy, x, y + L / 2, L / 2, w, Math.PI / 2, 0.55, 0.04, 0.6); drop(ox, oy, x, y + L, w * 1.5, w * 1.7, 0, 0.8, 0.05); }
    }
  }
  // cell 3: something dragged through it: a broad band with streaks, breaking up toward the end
  {
    const ox = C, oy = C, y0 = 256, str = []; for (let k = 0; k < 6; k++) str.push([0.05 + R() * 0.25, R() * 6.28]);
    const Wd = wob(0.5, 6), SK = new Float32Array(C);
    for (let y = 0; y < C; y++) { let s = 0; for (const [f, ph] of str) s += Math.sin(y * f + ph); SK[y] = 0.55 + 0.45 * Math.max(-1, Math.min(1, s / 2.2)); }
    for (let x = 0; x < C; x++) {
      const t = (x - 30) / 450; if (t < 0 || t > 1) continue;
      const half = (70 + 25 * Math.sin(t * 5 + 1)) * (1 - t * 0.35) * (0.85 + 0.15 * Wd(t * 6.28)), mid = y0 + Math.sin(t * 2.4) * 30, f = Math.max(0, (t - 0.5) / 0.5) * 0.97;
      for (let y = Math.max(0, Math.floor(mid - half)); y <= Math.min(C - 1, Math.ceil(mid + half)); y++) {
      const d = Math.abs(y - mid); if (d > half) continue;
      const strk = SK[y]; if (strk <= f) continue; // (toward the end only the heaviest streaks go on)
      const v = 0.8 * strk * ((strk - f) / (1 - f + 0.01)) * Math.pow(Math.min(1, (half - d) / 14), 0.6) * (1 - t * 0.4);
      const i = (oy + y) * N + ox + x; if (v > th[i]) th[i] = v;
    } }
    drop(ox, oy, 46, y0 + Math.sin(0.04) * 30, 40, 72, 0, 1, 0.2, 0.3); // where it started
  }
  // colour
  const blur = (src, r) => { // box blur twice, separable
    let a = src, b = new Float32Array(N * N);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < N; y++) { let s = 0; const o = y * N; for (let x = -r; x <= r; x++) s += a[o + Math.min(N - 1, Math.max(0, x))]; for (let x = 0; x < N; x++) { b[o + x] = s / (2 * r + 1); s += a[o + Math.min(N - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
      const c2 = new Float32Array(N * N);
      for (let x = 0; x < N; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[Math.min(N - 1, Math.max(0, y)) * N + x]; for (let y = 0; y < N; y++) { c2[y * N + x] = s / (2 * r + 1); s += b[Math.min(N - 1, y + r + 1) * N + x] - b[Math.max(0, y - r) * N + x]; } }
      a = c2;
    }
    return a;
  };
  const [c, x] = cnv(N), img = x.createImageData(N, N), d = img.data;
  const gr = () => R(); // grain
  if (!snow) {
    const sm = blur(th, 1);
    for (let i = 0; i < N * N; i++) {
      const t = th[i]; if (t <= 0.001) continue;
      const k = Math.min(1, t / 0.9), rim = Math.max(0, 1 - t / 0.18) * 0.5, n = 0.92 + gr() * 0.12;
      d[i * 4] = (118 - 66 * k - 30 * rim) * n; d[i * 4 + 1] = (9 - 6 * k) * n; d[i * 4 + 2] = (9 - 5 * k) * n;
      d[i * 4 + 3] = 255 * Math.min(0.97, 0.45 + t * 1.8);
    }
    x.putImageData(img, 0, 0);
    // normals from the (slightly blurred) thickness
    const [nc, nx] = cnv(N), ni = nx.createImageData(N, N), nd = ni.data, S = 5;
    for (let y = 0; y < N; y++) for (let x2 = 0; x2 < N; x2++) {
      const i = y * N + x2, l = sm[y * N + Math.max(0, x2 - 1)], r = sm[y * N + Math.min(N - 1, x2 + 1)], u = sm[Math.max(0, y - 1) * N + x2], dn = sm[Math.min(N - 1, y + 1) * N + x2];
      let ax = (l - r) * S, ay = (dn - u) * S, az = 1; const L = Math.hypot(ax, ay, az); ax /= L; ay /= L; az /= L;
      nd[i * 4] = (ax * 0.5 + 0.5) * 255; nd[i * 4 + 1] = (ay * 0.5 + 0.5) * 255; nd[i * 4 + 2] = (az * 0.5 + 0.5) * 255; nd[i * 4 + 3] = 255;
    }
    nx.putImageData(ni, 0, 0);
    const nt = new THREE.CanvasTexture(nc); nt.anisotropy = 4;
    return (BLOOD_TEX[kind] = { map: canvasTex(c, false), normalMap: nt });
  }
  // snow / cloth: it soaks in and spreads; the halo is pinker, everything grainy
  const halo = blur(th, 9);
  for (let i = 0; i < N * N; i++) {
    const t = th[i], h = Math.min(1, halo[i] * 2.4); if (t <= 0.001 && h < 0.02) continue;
    const g = 0.7 + gr() * 0.3, core = Math.min(1, t * 3) * g, k = Math.min(1, t / 0.9);
    const ha = h * 0.55 * g, a = core + ha * (1 - core);
    const cr = (150 - 70 * k), cg = 8 + 4 * (1 - k), cb = 14, hr = 185, hg = 52, hb = 64;
    d[i * 4] = (cr * core + hr * ha * (1 - core)) / Math.max(1e-3, a); d[i * 4 + 1] = (cg * core + hg * ha * (1 - core)) / Math.max(1e-3, a); d[i * 4 + 2] = (cb * core + hb * ha * (1 - core)) / Math.max(1e-3, a);
    d[i * 4 + 3] = 255 * Math.min(0.96, a);
  }
  x.putImageData(img, 0, 0);
  return (BLOOD_TEX[kind] = { map: canvasTex(c, false), normalMap: null });
}
function printTex() {
  const [c, x] = cnv(512), R = rng(23);
  const hand = (cx, cy, s, rot, smear) => {
    x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(s, s);
    x.fillStyle = 'rgba(120,6,6,0.9)';
    x.beginPath(); x.ellipse(0, 20, 34, 40, 0, 0, 7); x.fill();
    const f = [[-30, -30, 8, 26, -0.35], [-12, -50, 8, 34, -0.1], [6, -54, 8, 36, 0.05], [24, -46, 7.5, 31, 0.2], [42, 6, 8, 24, 0.9]];
    for (const [fx, fy, w, h, a] of f) { x.save(); x.translate(fx, fy); x.rotate(a); x.beginPath(); x.ellipse(0, 0, w, h, 0, 0, 7); x.fill(); x.restore(); }
    if (smear) for (let k = 0; k < 6; k++) { x.fillStyle = `rgba(110,6,6,${0.35 + R() * 0.4})`; x.fillRect(-36 + k * 13, 40, 9, 60 + R() * 70); }
    x.restore();
  };
  hand(128, 140, 1.4, 0.1, false);
  hand(384, 110, 1.3, -0.15, true);
  for (let k = 0; k < 4; k++) { x.strokeStyle = `rgba(120,6,6,${0.7 + R() * 0.2})`; x.lineWidth = 11; x.lineCap = 'round'; x.beginPath(); x.moveTo(60 + k * 34, 290); x.bezierCurveTo(70 + k * 32, 360, 50 + k * 36, 420, 64 + k * 33, 490); x.stroke(); }
  x.fillStyle = 'rgba(120,6,6,0.88)'; x.beginPath(); x.ellipse(384, 400, 34, 62, 0, 0, 7); x.fill();
  for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(352 + k * 15, 318 - (k === 0 ? 4 : Math.abs(k - 1) * 3), 9 - k, 0, 7); x.fill(); }
  return canvasTex(c, false);
}
function signTex(lines) {
  const [c, x] = cnv(512, 128);
  x.fillStyle = '#1e3a24'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#d8b060'; x.lineWidth = 8; x.strokeRect(6, 6, 500, 116);
  x.fillStyle = '#f2e8d0'; x.font = '700 64px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(lines, 256, 68);
  return canvasTex(c, false);
}

// ---------- geometry helpers ----------
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
// lumpy: a sphere pushed about by a seeded noise (organs, snow mounds, sacks)
function lumpy(r, k, seed, w = 12, h = 9) {
  const g = sph(r, w, h), p = g.attributes.position, R = rng(seed);
  const a = [R() * 6, R() * 6, R() * 6], f = [2 + R() * 3, 2 + R() * 3, 2 + R() * 3];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + k * (Math.sin(x / r * f[0] + a[0]) * Math.sin(y / r * f[1] + a[1]) * Math.sin(z / r * f[2] + a[2])); p.setXYZ(i, x * n, y * n, z * n); }
  g.computeVertexNormals(); return g;
}
// a tube through points (intestines, wire, candy canes)
function tube(pts, r, seg = 0, rs = 6) { const cv = new THREE.CatmullRomCurve3(pts); return new THREE.TubeGeometry(cv, seg || Math.max(8, Math.round(cv.getLength() * 14)), r, rs, false); }
// a frame for a set piece: local x/z/y -> world, facing yaw
function frameOf(v) {
  const base = new THREE.Matrix4().compose(V(v.x, 0, v.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, v.yaw || 0, 0)), V(1, 1, 1));
  return {
    m: (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => base.clone().multiply(M4(x, y, z, rx, ry, rz, sx, sy, sz)),
    p: (x, y, z) => V(x, y, z).applyMatrix4(base),
    yaw: a => (v.yaw || 0) + a, base,
  };
}

// ---------- the batch: geometry per material, merged at the end ----------
class Batch {
  constructor() { this.g = {}; }
  add(key, geo, m = I4, c) { (this.g[key] ||= []).push({ geo, matrix: m, color: c == null ? new THREE.Color(1, 1, 1) : c.isColor ? c : col(c) }); }
}

// ---------- the dead ----------
const SKINS = [0xe2b896, 0xc89070, 0x8a5a3a, 0xf0c8a8, 0x6a4028, 0xd8a888];
const HAIRS = [0x1a120c, 0x3a2414, 0x6a5030, 0x9a9a98, 0x2a1a10, 0xb08048, 0xd8d0c0];
const TOPS = [0x8a1e1e, 0x1e4a2a, 0x2a3a5a, 0x5a4a3a, 0x7a6a5a, 0x3a2a3a, 0xa83030, 0x26402e, 0xe0d8c8];
const PANTS = [0x22262e, 0x3a3226, 0x2a2a2a, 0x4a4a52, 0x1a1a22, 0x5a4a3a];
function civilian(R, o = {}) {
  const female = o.female ?? R() < 0.5;
  const d = { skin: R.pick(SKINS), hair: R.pick(HAIRS), top: R.pick(TOPS), pants: R.pick(PANTS), female, hairStyle: female ? R.pick(['long', 'long', 'bun', 'short']) : R.pick(['short', 'short', 'bald', 'short']), bulk: 0.94 + R() * 0.14 };
  if (R() < 0.45) d.sweater = R.pick([[0xf0ead8, 0x1e4a2a], [0xf0ead8, 0xa82020], [0xd8b040, 0xf0ead8], [0x1e4a2a, 0xa82020]]);
  return Object.assign(d, o);
}
// joint poses (body faces +z; rotation.x > 0 bends the spine forward, < 0 on a thigh lifts it forward)
const sit = j => { j.lgL.rotation.set(-1.5, 0, 0.06); j.lgR.rotation.set(-1.5, 0, -0.06); j.knL.rotation.x = j.knR.rotation.x = 1.45; };
const POSES = {
  // at the table: face down in the plate, arms out across the cloth
  slump: j => { sit(j); j.spine.rotation.x = 0.98; j.head.rotation.set(0.3, 0.55, 0.1); j.shL.rotation.set(-1.25, 0, 0.35); j.shR.rotation.set(-0.95, 0, -0.1); j.elL.rotation.x = -0.4; j.elR.rotation.x = -0.9; },
  // head thrown back over the chair, arms hanging
  back: j => { sit(j); j.spine.rotation.x = -0.28; j.head.rotation.set(-1.0, 0.2, 0); j.shL.rotation.set(0.3, 0, 0.12); j.shR.rotation.set(0.3, 0, -0.12); },
  // slid sideways in the chair
  side: j => { sit(j); j.spine.rotation.set(0.25, 0, 0.42); j.head.rotation.set(0.35, 0, 0.75); j.shL.rotation.set(0.1, 0, 0.3); j.shR.rotation.set(-0.6, 0, -0.15); j.elR.rotation.x = -0.7; },
  // sat on the floor against a wall / the tree, chin on chest, legs out
  wall: j => { j.lgL.rotation.set(-1.42, 0, 0.12); j.lgR.rotation.set(-1.35, 0, -0.16); j.knL.rotation.x = 0.1; j.knR.rotation.x = 0.35; j.spine.rotation.x = -0.12; j.head.rotation.set(0.75, 0, 0.35); j.shL.rotation.set(0.2, 0, 0.32); j.shR.rotation.set(-0.1, 0, -0.38); j.elR.rotation.x = -0.4; },
  // lying (the place turns the whole body: rx +PI/2 face down, -PI/2 face up)
  spread: j => { j.shL.rotation.set(0, 0, 1.25); j.shR.rotation.set(0, 0, -1.05); j.elR.rotation.x = -0.5; j.lgL.rotation.z = 0.2; j.lgR.rotation.z = -0.14; j.head.rotation.set(0, 0.7, 0); },
  crawl: j => { j.shL.rotation.set(-2.9, 0, 0.2); j.shR.rotation.set(-0.4, 0, -0.5); j.elR.rotation.x = -1.2; j.lgR.rotation.x = -0.5; j.knR.rotation.x = 0.9; j.head.rotation.set(-0.5, 0.6, 0); },
  curl: j => { j.spine.rotation.x = 0.55; j.head.rotation.x = 0.45; j.lgL.rotation.x = -1.25; j.lgR.rotation.x = -1.1; j.knL.rotation.x = 1.6; j.knR.rotation.x = 1.4; j.shL.rotation.set(-1.0, 0, 0.2); j.shR.rotation.set(-0.8, 0, -0.1); j.elL.rotation.x = -1.4; j.elR.rotation.x = -1.6; },
  // knelt and folded forward (the carolers)
  kneel: j => { j.lgL.rotation.set(-0.15, 0, 0.1); j.lgR.rotation.set(-0.05, 0, -0.1); j.knL.rotation.x = 1.75; j.knR.rotation.x = 1.7; j.spine.rotation.x = 0.95; j.head.rotation.set(0.6, 0.3, 0); j.shL.rotation.set(-0.85, 0, 0.25); j.shR.rotation.set(-0.9, 0, -0.2); },
  // hung up: limp, the head fallen to one side
  hang: j => { j.head.rotation.set(0.55, 0.2, 0.55); j.shL.rotation.set(0.05, 0, 0.1); j.shR.rotation.set(0.1, 0, -0.08); j.lgL.rotation.x = -0.15; j.knL.rotation.x = 0.3; j.lgR.rotation.x = 0.05; j.knR.rotation.x = 0.12; },
  // tied to a post: arms pulled back round it
  tied: j => { j.head.rotation.set(0.7, -0.3, 0.2); j.shL.rotation.set(0.5, 0, 0.35); j.shR.rotation.set(0.5, 0, -0.35); j.elL.rotation.x = -0.6; j.elR.rotation.x = -0.6; j.knL.rotation.x = 0.35; j.knR.rotation.x = 0.25; j.lgL.rotation.x = -0.2; j.lgR.rotation.x = -0.1; },
  // folded over a counter / a bonnet from behind it
  drape: j => { j.spine.rotation.x = 1.45; j.head.rotation.set(0.35, 0.5, 0); j.shL.rotation.set(-1.25, 0, 0.12); j.shR.rotation.set(-1.4, 0, -0.2); j.elL.rotation.x = -0.3; j.lgL.rotation.x = 0.1; j.lgR.rotation.x = -0.05; },
  // on the back with the legs still up in the car
  legsup: j => { j.lgL.rotation.set(-1.25, 0, 0.1); j.lgR.rotation.set(-1.35, 0, -0.06); j.knL.rotation.x = 0.7; j.knR.rotation.x = 0.55; j.shL.rotation.set(0, 0, 1.4); j.shR.rotation.set(-0.3, 0, -0.9); j.head.rotation.set(0, -0.6, 0); },
};
const WOUNDS = {
  chest: { j: 'spine', p: [0.05, 0.32, 0.13], r: 0.12, drip: 0.5 }, chest2: { j: 'spine', p: [-0.07, 0.24, 0.13], r: 0.1, drip: 0.45 },
  belly: { j: 'spine', p: [0, 0.07, 0.13], r: 0.13, drip: 0.6, guts: true }, throat: { j: 'head', p: [0, -0.01, 0.065], r: 0.075, drip: 0.6 },
  skull: { j: 'head', p: [0.05, 0.16, 0.05], r: 0.08, drip: 0.35 }, back: { j: 'spine', p: [0, 0.28, -0.14], r: 0.14, drip: 0.5 },
  arm: { j: 'elR', p: [0, -0.12, 0.02], r: 0.06, drip: 0.25 }, leg: { j: 'knL', p: [0, -0.12, 0.05], r: 0.07, drip: 0.3 },
};

export function buildXmas(W, M, quality, R0) {
  const scene = W.scene, lite = quality === 'potato' || quality === 'low', R = rng(M.seed * 13 + 5);
  const B = new Batch(), bulbs = W.fx.bulbs, lights = [], decals = [], wallDecals = [], msgs = [], prints = [];
  const signs = [], cars = []; // cars: { m: matrix, c: tint, snow } (one instanced mesh per material)
  const proxy = []; // roofs and ceilings: what the camera and the snow test against (W.glb)
  const keyOf = m => m.userData.ck || (m.metalness > 0.5 ? 'metal' : (m.roughness ?? 1) < 0.4 ? 'gloss' : 'satin');
  const light = (x, y, z, color, I0, d, kind = 'warm') => { const I = I0 * 1.9, L = new THREE.PointLight(color, I, d, 1.45); L.position.set(x, y, z); scene.add(L); lights.push({ L, base: I, kind, ph: R() * 10 }); return L; };
  // blood on the floor / in the snow: cell 0 splatter, 1 pool, 2 spray, 3 smear (the shared blood atlas)
  const blood = (x, z, s, cell = 1, rot = R() * 6.28, y = 0) => decals.push({ x, y: y + 0.018 + decals.length % 30 * 0.0003, z, s, cell, rot });
  // on a wall: centre, the wall's outward normal (yaw), size, cell
  const wblood = (p, yaw, s, cell = 2, rot = R() * 6.28) => wallDecals.push({ p, yaw, s, cell, rot });
  const print = (p, yaw, s, cell, rot = 0) => prints.push({ p, yaw, s, cell, rot });

  // a body: build, pose, place, paint the blood in, add the wounds' insides
  const tmpV = V();
  function corpse(o) {
    const def = o.def || civilian(R);
    for (const k of ['skin', 'top', 'pants', 'hair']) if (def[k] == null) def[k] = civilian(R)[k];
    const C = corpseParts(def, POSES[o.pose], { yaw: o.yaw || 0, rx: o.rx || 0, rz: o.rz || 0 });
    const hips = V().setFromMatrixPosition(C.j.hips.matrixWorld);
    let dy;
    if (o.anchor === 'hips') dy = o.y - hips.y;
    else if (o.anchor === 'feet') { let minY = 1e9; for (const p of C.parts) if (p.joint === 'knL' || p.joint === 'knR') { const b = (p.geo.boundingBox || (p.geo.computeBoundingBox(), p.geo.boundingBox)); for (let c = 0; c < 8; c++) { tmpV.set(c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z).applyMatrix4(p.matrix); minY = Math.min(minY, tmpV.y); } } dy = o.y - minY; }
    else { let minY = 1e9; for (const p of C.parts) { if (o.headless && p.joint === 'head') continue; const b = (p.geo.boundingBox || (p.geo.computeBoundingBox(), p.geo.boundingBox)); for (let c = 0; c < 8; c++) { tmpV.set(c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z).applyMatrix4(p.matrix); minY = Math.min(minY, tmpV.y); } } dy = (o.y || 0) + 0.005 - minY; }
    const Tm = new THREE.Matrix4().makeTranslation(o.x - hips.x, dy, o.z - hips.z);
    const wounds = (o.wounds || []).map(w => { const W0 = typeof w === 'string' ? WOUNDS[w] : w; return { ...W0, at: V(...W0.p).applyMatrix4(C.j[W0.j].matrixWorld).applyMatrix4(Tm) }; });
    if (o.headless) wounds.push({ at: V(0, 0.57, 0).applyMatrix4(C.j.spine.matrixWorld).applyMatrix4(Tm), r: 0.13, drip: 0.7 });
    const pale = new THREE.Color(0.8, 0.78, 0.84);
    const byKey = {};
    for (const p of C.parts) {
      const head = p.joint === 'head';
      if (head && o.headless && !o.headTo) continue;
      const m = head && o.headless ? o.headTo.clone().multiply(p.local) : Tm.clone().multiply(p.matrix);
      const k = keyOf(p.material), c = p.material.color ? p.material.color.clone() : new THREE.Color(1, 1, 1);
      if (k === 'skin') c.multiply(pale);
      (byKey[k] ||= []).push({ geo: p.geo, matrix: m, color: c });
    }
    const floorY = o.floor ?? (o.anchor === 'hips' ? 0.015 : (o.y || 0));
    for (const k in byKey) {
      const g = mergeGeos(byKey[k]); paintBlood(g, wounds, o.soak ?? 1); B.add(k, g);
    }
    // the wounds: dark glossy openings, guts out of the belly, a stump
    for (const w of wounds) {
      B.add('gore', lumpy(w.r * 0.55, 0.35, R() * 999), M4(w.at.x, w.at.y, w.at.z, R(), R(), R(), 1, 0.7, 1), col(0x420505));
      blood(w.at.x + (R() - 0.5) * 0.4, w.at.z + (R() - 0.5) * 0.4, 0.9 + R() * 0.9, 1, R() * 6.28, floorY);
      if (w.guts) guts(w.at, floorY, R() * 6.28);
    }
    if (o.headless) { const n = V(0, 0.6, 0).applyMatrix4(C.j.spine.matrixWorld).applyMatrix4(Tm); B.add('bone', cyl(0.018, 0.02, 0.05, 6), M4(n.x, n.y + 0.01, n.z), col(0xe8dcc0)); }
    blood(hips.x + o.x - hips.x, hips.z + o.z - hips.z, o.pool ?? 1.6 + R() * 0.8, 1, R() * 6.28, floorY);
    return { C, Tm };
  }
  function paintBlood(g, wounds, soak) {
    if (!wounds.length) return;
    const p = g.attributes.position, c = g.attributes.color, cc = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let k = 0;
      for (const w of wounds) {
        const dx = x - w.at.x, dy = y - w.at.y, dz = z - w.at.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        k = Math.max(k, 1 - Math.min(1, Math.max(0, (d - w.r * 0.7) / (w.r * 1.6 * soak))));
        // running down from it
        const hz = Math.hypot(dx, dz), wob = 0.6 + 0.4 * Math.sin(x * 37 + z * 23);
        if (dy < 0 && dy > -(w.drip || 0.4) * soak && hz < w.r * 0.9 * wob) k = Math.max(k, 0.95 * (1 + dy / ((w.drip || 0.4) * soak)));
      }
      if (k > 0.01) { cc.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(BLOOD, Math.min(0.95, k)); c.setXYZ(i, cc.r, cc.g, cc.b); }
    }
  }
  // intestines: out of the wound, down, a coil on the floor
  function guts(at, floorY, a) {
    const pts = [at.clone()], n = 9;
    let x = at.x + Math.cos(a) * 0.12, z = at.z + Math.sin(a) * 0.12;
    pts.push(V(x, at.y - 0.12, z));
    for (let i = 0; i < n; i++) { a += (R() - 0.5) * 2.4; x += Math.cos(a) * 0.16; z += Math.sin(a) * 0.16; pts.push(V(x, floorY + 0.03 + (i < 2 ? (at.y - floorY) * (0.5 - i * 0.25) : 0), z)); }
    B.add('guts', tube(pts, 0.026, 0, 7), I4, col(0xb05a58));
    blood(x, z, 0.7, 0, R() * 6.28, floorY);
  }
  // an organ on its own: heart, liver, kidney, lung, a coil of gut
  function organ(x, y, z, kind = R.pick(['heart', 'liver', 'kidney', 'lung', 'coil']), s = 1) {
    if (kind === 'coil') { const pts = []; for (let i = 0; i < 14; i++) { const a = i * 0.9, r = 0.05 + i * 0.012; pts.push(V(x + Math.cos(a) * r * s, y + 0.03 + (i % 3) * 0.012, z + Math.sin(a) * r * s)); } B.add('guts', tube(pts, 0.024 * s, 0, 7), I4, col(0xa85450)); }
    else if (kind === 'heart') B.add('organ', lumpy(0.06 * s, 0.25, R() * 99), M4(x, y + 0.05 * s, z, R(), R(), R(), 1, 1.2, 0.9), col(0x7a1010));
    else if (kind === 'liver') B.add('organ', lumpy(0.1 * s, 0.3, R() * 99), M4(x, y + 0.03 * s, z, 0, R() * 6, 0, 1.4, 0.4, 0.9), col(0x4a1012));
    else if (kind === 'kidney') B.add('organ', lumpy(0.05 * s, 0.2, R() * 99), M4(x, y + 0.03 * s, z, 0, R() * 6, 0, 1.3, 0.7, 0.8), col(0x5a1418));
    else B.add('organ', lumpy(0.1 * s, 0.3, R() * 99), M4(x, y + 0.04 * s, z, 0, R() * 6, 0, 0.9, 0.45, 1.2), col(0x9a4a58));
    blood(x, z, 0.5 + R() * 0.5, R() < 0.5 ? 0 : 1, R() * 6.28, y);
  }

  // ---------- streets: slushy asphalt between the blocks ----------
  if (M.xstreets) {
    const hf = M.half - 1;
    for (const c of M.xstreets) for (const along of ['x', 'z']) {
      const g = new THREE.PlaneGeometry(4.2, hf * 2, 1, 1); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * hf * 2 / 8);
      B.add('road', g, along === 'x' ? M4(0, 0.01 + (c > 0 ? 0.001 : 0), c, 0, Math.PI / 2, 0) : M4(c, 0.012, 0));
    }
  }

  // ---------- the rest of the street beyond the fence: lit houses looking in ----------
  {
    const Hh = M.half, styles = ['siding', 'sidingb', 'sidingr', 'sidingg', 'brick'];
    for (const side of [0, 1, 2, 3]) for (let a = -Hh - 4; a <= Hh + 4; a += 13) for (const row of [10, 26]) {
      const out = Hh + row + (R() - 0.5) * 2, x = side < 2 ? a + (R() - 0.5) * 2 : (side === 2 ? out : -out), z = side < 2 ? (side === 0 ? out : -out) : a + (R() - 0.5) * 2;
      if (M.gates.some(g => Math.abs(x - g.x) < 9 && Math.sign(z) === g.dir)) continue;
      const yaw = Math.atan2(-x * (side >= 2), -z * (side < 2)), w = 9 + R() * 2, d = 7, h = 3 + (R() < 0.3 ? 2.6 : 0), st = R.pick(styles);
      const base = M4(x, 0, z, 0, yaw, 0), at = (px, py, pz, rx = 0, ry = 0, rz = 0) => base.clone().multiply(M4(px, py, pz, rx, ry, rz));
      const bg = box(w, h, d), uv = bg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2, uv.getY(i) * h / 2);
      B.add('w:' + st, bg, at(0, h / 2, 0));
      const rise = 2.2, sl = Math.hypot(d / 2 + 0.4, rise), ang = Math.atan2(rise, d / 2 + 0.4);
      for (const s2 of [-1, 1]) { B.add('shingle', box(w + 0.8, 0.14, sl), at(0, h + rise / 2, s2 * (d / 4 + 0.1), s2 * ang), col(0x2e2a28)); B.add('snow', box(w + 0.7, 0.08, sl - 0.1), at(0, h + rise / 2 + 0.1, s2 * (d / 4 + 0.1), s2 * ang)); }
      const gs = new THREE.Shape(); gs.moveTo(-d / 2, 0); gs.lineTo(d / 2, 0); gs.lineTo(0, rise); gs.closePath(); const gg = new THREE.ShapeGeometry(gs);
      for (const e of [-1, 1]) B.add('w:' + st, gg, at(e * w / 2, h, 0, 0, e * Math.PI / 2, 0));
      for (let u = -w / 2 + 0.3; u < w / 2 - 0.2; u += 0.5) { const q = V(u, h - 0.1, d / 2 + 0.42).applyMatrix4(base); if (R() < 0.85) bulbs.push([q.x, q.y, q.z, Math.round(u * 2)]); }
      // windows (most lit), a door
      for (const fy of h > 4 ? [1.4, 4.0] : [1.4]) for (const u of [-3, -1.2, 1.8, 3.4]) {
        if (fy < 2 && u === -1.2) { B.add('wood', box(1.0, 2.1, 0.06), at(u, 1.05, d / 2 + 0.03), col(R.pick([0x7a1a18, 0x1e3a28, 0x22304a]))); continue; }
        const lit = R() < 0.75; B.add('emit', box(1.1, 1.2, 0.04), at(u, fy, d / 2 + 0.03), lit ? col(R() < 0.5 ? 0xffc070 : 0xffa850, 1.1 + R() * 0.5) : col(0x0a0c10));
        B.add('wood', box(1.25, 0.08, 0.1), at(u, fy - 0.64, d / 2 + 0.05), col(0xe8e4da));
      }
      if (R() < 0.5) light(...V(0, 2.2, d / 2 + 1.5).applyMatrix4(base).toArray(), 0xffb060, 2.5, 8, 'warm');
    }
  }

  // ---------- houses ----------
  const papers = [];
  for (const h of M.xhouses || []) {
    const cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2, along = h.ridgeX;
    const L = along ? h.x1 - h.x0 : h.z1 - h.z0, Wd = along ? h.z1 - h.z0 : h.x1 - h.x0;
    const ry = along ? 0 : Math.PI / 2, base = M4(cx, 0, cz, 0, ry, 0);
    const at = (x, y, z, rx = 0, ryy = 0, rz = 0, sx = 1, sy = 1, sz = 1) => base.clone().multiply(M4(x, y, z, rx, ryy, rz, sx, sy, sz));
    // gable roof: eaves level with the wall tops at the walls' outer faces
    const ov = 0.45, half = Wd / 2 + T + ov, pitch = h.garage ? 0.42 : 0.55, rise = half * pitch, ang = Math.atan(pitch);
    const yE = H - ov * pitch, len = L + 2 * T + 2 * ov, sl = Math.hypot(half, rise) + 0.06;
    const roofC = h.garage ? 0x3a3634 : R.pick([0x3a2a24, 0x2a2e34, 0x4a2a22, 0x30302c]);
    for (const s of [-1, 1]) {
      const nrm = V(0, Math.cos(ang), s * Math.sin(ang));
      const c0 = V(0, yE + rise / 2, s * half / 2).addScaledVector(nrm, 0.07);
      B.add('shingle', box(len, 0.14, sl), at(c0.x, c0.y, c0.z, s * ang), col(roofC));
      const c1 = V(0, yE + rise / 2, s * half / 2).addScaledVector(nrm, 0.17);
      B.add('snow', box(len - 0.1, 0.09, sl - 0.12), at(c1.x, c1.y, c1.z + s * 0.02, s * ang));
      proxy.push({ geo: box(len, 0.2, sl), matrix: at(c0.x, c0.y, c0.z, s * ang) });
      // icicles and the eave lights
      for (let u = -len / 2 + 0.25; u < len / 2 - 0.2; u += 0.3) {
        if (R() < 0.55) { const l = 0.08 + R() * 0.3; B.add('ice', new THREE.ConeGeometry(0.025, l, 5), at(u, yE - 0.03 - l / 2, s * (half - 0.06), Math.PI), col(0xd8ecff)); }
      }
      for (let u = -len / 2 + 0.3, k = 0; u < len / 2 - 0.2; u += 0.46, k++) { const p = V(u, yE - 0.1, s * (half - 0.04)).applyMatrix4(base); bulbs.push([p.x, p.y, p.z, k]); }
    }
    // gable ends (in the wall's own material) with a line of lights up each edge
    const gs = new THREE.Shape(); const hw = Wd / 2 + T; gs.moveTo(-hw, 0); gs.lineTo(hw, 0); gs.lineTo(0, (hw + ov) * pitch); gs.closePath();
    const gg = new THREE.ExtrudeGeometry(gs, { depth: T * 2, bevelEnabled: false }); gg.translate(0, 0, -T);
    const uvA = gg.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * 0.5, uvA.getY(i) * 0.5);
    for (const e of [-1, 1]) {
      B.add('w:' + h.style, gg, at(e * (L / 2), H, 0, 0, Math.PI / 2, 0));
      for (let f = 0.06; f < 0.97; f += 0.09) for (const s of [-1, 1]) { const p = V(e * (L / 2 + T + ov - 0.05), yE + rise * f - 0.08, s * half * (1 - f)).applyMatrix4(base); bulbs.push([p.x, p.y, p.z, Math.round(f * 20)]); }
    }
    // the ceiling (and what the camera bumps into)
    const cg = new THREE.PlaneGeometry(L - T * 2, Wd - T * 2); cg.rotateX(Math.PI / 2);
    B.add('plaster', cg, at(0, H - 0.005, 0), col(h.garage ? 0x7a7670 : 0xe8e0d0));
    proxy.push({ geo: box(L, 0.12, Wd), matrix: at(0, H + 0.06, 0) });
    // floors: boards in the rooms, concrete in the garage
    for (const r of h.rooms) {
      const fw = r.x1 - r.x0 - T * 2, fd = r.z1 - r.z0 - T * 2, fg = new THREE.PlaneGeometry(fw, fd); fg.rotateX(-Math.PI / 2);
      const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * fw / 1.6, uv.getY(i) * fd / 1.6);
      B.add(h.garage ? 'concrete' : 'floor', fg, M4((r.x0 + r.x1) / 2, 0.012, (r.z0 + r.z1) / 2), col(h.garage ? 0x8a8680 : 0x9a7454));
      if (!h.garage) wallpaperRoom(r, h);
    }
  }
  // wallpaper on the inside faces of a room's walls, round the doors and windows; skirting along the bottom
  function wallpaperRoom(r, h) {
    const key = 'paper' + (h.paper || 0), opens = M.xopen || [];
    const sides = [
      { line: r.z0, a0: r.x0, a1: r.x1, alongX: true, off: T + 0.006, yaw: 0 }, { line: r.z1, a0: r.x0, a1: r.x1, alongX: true, off: -(T + 0.006), yaw: Math.PI },
      { line: r.x0, a0: r.z0, a1: r.z1, alongX: false, off: T + 0.006, yaw: Math.PI / 2 }, { line: r.x1, a0: r.z0, a1: r.z1, alongX: false, off: -(T + 0.006), yaw: -Math.PI / 2 },
    ];
    for (const s of sides) {
      const ops = opens.filter(o => o.alongX === s.alongX && Math.abs((s.alongX ? o.z : o.x) - s.line) < 0.05 && (s.alongX ? o.x : o.z) > s.a0 && (s.alongX ? o.x : o.z) < s.a1).sort((p, q) => (s.alongX ? p.x - q.x : p.z - q.z));
      let u = s.a0 + T;
      const panel = (u0, u1, y0, y1) => {
        if (u1 - u0 < 0.02 || y1 - y0 < 0.02) return;
        const g = new THREE.PlaneGeometry(u1 - u0, y1 - y0), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (u0 + uv.getX(i) * (u1 - u0)) / 0.9, (y0 + uv.getY(i) * (y1 - y0)) / 0.9);
        const m = (u0 + u1) / 2, wx = s.alongX ? m : s.line + s.off, wz = s.alongX ? s.line + s.off : m;
        B.add(key, g, M4(wx, (y0 + y1) / 2, wz, 0, s.yaw, 0), col(0xffffff, 0.85 + R() * 0.15));
        if (y0 < 0.01) B.add('wood', box(u1 - u0, 0.12, 0.02), M4(s.alongX ? m : s.line + s.off * 1.06, 0.06, s.alongX ? s.line + s.off * 1.06 : m, 0, s.yaw, 0), col(0x3a2418));
        if (y1 > H - 0.01) B.add('wood', box(u1 - u0, 0.07, 0.04), M4(s.alongX ? m : s.line + s.off * 1.08, H - 0.04, s.alongX ? s.line + s.off * 1.08 : m, 0, s.yaw, 0), col(0xe8e0d0));
      };
      for (const o of ops) {
        const c = s.alongX ? o.x : o.z, a = c - o.w / 2 + T, b = c + o.w / 2 - T;
        panel(u, a, 0, H);
        if (o.kind === 'window') { panel(a, b, 0, 0.95); panel(a, b, 2.15, H); } else panel(a, b, 2.2, H);
        u = b;
      }
      panel(u, s.a1 - T, 0, H);
      s.room = r; papers.push(s);
    }
  }

  // ---------- door and window frames, doors, curtains, broken glass ----------
  const inside = (x, z) => (M.xhouses || []).find(h => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1);
  for (const o of M.xopen || []) {
    const yaw = o.alongX ? 0 : Math.PI / 2, fr = M4(o.x, 0, o.z, 0, yaw, 0), at = (x, y, z, rx = 0, ryy = 0, rz = 0) => fr.clone().multiply(M4(x, y, z, rx, ryy, rz));
    const hw = o.w / 2 - T, top = o.kind === 'window' ? 2.15 : 2.2, y0 = o.kind === 'window' ? 0.95 : 0;
    const trim = o.style === 'paper' ? 0x4a3020 : 0xf0ece4;
    for (const s of [-1, 1]) B.add('wood', box(0.08, top - y0, T * 2 + 0.04), at(s * (hw - 0.04), (top + y0) / 2, 0), col(trim));
    B.add('wood', box(hw * 2, 0.08, T * 2 + 0.04), at(0, top - 0.04, 0), col(trim));
    // which side is in (a point a little to local +z)?
    const pin = V(0, 0, 0.6).applyMatrix4(fr), inS = inside(pin.x, pin.z) ? 1 : -1, hs = inside(o.x + (o.alongX ? 0 : 0.6 * inS), o.z + (o.alongX ? 0.6 * inS : 0));
    if (o.kind === 'window') {
      B.add('wood', box(0.05, top - y0, 0.05), at(0, (top + y0) / 2, 0), col(trim)); B.add('wood', box(hw * 2, 0.05, 0.05), at(0, (top + y0) / 2 + 0.1, 0), col(trim));
      // shards left in the frame
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const sg = new THREE.BufferGeometry(); const yy = k ? top - 0.05 : y0 + 0.05, dy = k ? -1 : 1, xx = s * (hw - 0.06); sg.setAttribute('position', new THREE.Float32BufferAttribute([xx, yy, 0, xx - s * (0.12 + R() * 0.2), yy, 0, xx, yy + dy * (0.15 + R() * 0.35), 0], 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); B.add('glass', sg, fr); }
      // curtains inside, pulled to the sides (one torn down)
      if (o.style !== 'paper') {
        const cc = R.pick([0x7a1a1a, 0x2a4a2a, 0xd8ccb0, 0x3a2a4a]);
        for (const s of [-1, 1]) {
          if (R() < 0.15) continue;
          const g = new THREE.PlaneGeometry(0.5, top - 0.2 + 0.15, 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 26) * 0.035); g.computeVertexNormals();
          B.add('cloth2', g, at(s * (hw + 0.12), (top + 0.15) / 2 + 0.05, inS * (T + 0.08)), col(cc));
        }
        B.add('wood', cyl(0.015, 0.015, hw * 2 + 0.9, 6), at(0, top + 0.18, inS * (T + 0.08), 0, 0, Math.PI / 2), col(0x2a2018));
      }
    } else if (hs || o.style === 'paper') {
      // a door leaf: the front door swung in against the wall, the back one kicked off its hinges into the snow, the inner one ajar
      const dc = o.style === 'paper' ? 0x6a4a30 : R.pick([0x7a1a18, 0x1e3a28, 0x22304a, 0xe8e4da]);
      const leaf = box(hw * 2 - 0.04, 2.12, 0.05), panel = box(hw * 0.7, 0.7, 0.02);
      const front = o.style !== 'paper' && hs && Math.abs((o.alongX ? o.x : o.z) - (o.alongX ? (hs.x0 + hs.x1) / 2 : (hs.z0 + hs.z1) / 2)) > 0 && R() < 2;
      if (o.style === 'paper') { const m = at(-hw, 1.07, 0, 0, inS * 1.2, 0).multiply(M4(hw - 0.02, 0, 0)); B.add('wood', leaf, m, col(dc)); }
      else if (front && R() < 0.5) { // kicked in: flat on the floor inside, footprints of blood across it
        const m = at(0, 0.04, inS * 1.4, -Math.PI / 2, (R() - 0.5) * 0.5, 0); B.add('wood', leaf, m, col(dc)); B.add('wood', panel, m.clone().multiply(M4(0, 0.45, 0.03)), col(dc, 0.8)); B.add('wood', panel, m.clone().multiply(M4(0, -0.45, 0.03)), col(dc, 0.8));
        const p = V(0, 0.05, inS * 1.4).applyMatrix4(fr); blood(p.x, p.z, 1.1, 3, yaw + R(), 0.065);
      } else { const m = at(-hw, 1.07, 0, 0, inS * 1.75, 0).multiply(M4(hw - 0.02, 0, 0)); B.add('wood', leaf, m, col(dc)); B.add('wood', panel, m.clone().multiply(M4(0, 0.45, 0.03 * inS)), col(dc, 0.8)); B.add('wood', panel, m.clone().multiply(M4(0, -0.45, 0.03 * inS)), col(dc, 0.8)); B.add('metal', sph(0.03, 6, 5), m.clone().multiply(M4(hw - 0.12, 0, 0.05 * inS)), col(0xc8a050)); }
      // a hand print on the frame, a smear on the floor going out
      if (R() < 0.7) { const p = V(-hw - 0.02, 1.2, inS * (T + 0.01)).applyMatrix4(fr); print(p, yaw + (inS > 0 ? 0 : Math.PI), 0.32, R() < 0.5 ? 0 : 1); }
      if (R() < 0.6) { const p = V(0, 0, inS * 0.9).applyMatrix4(fr); blood(p.x, p.z, 1.4, 3, yaw + Math.PI / 2 + (R() - 0.5) * 0.4, 0.015); }
    }
  }

  // ---------- picket fences (their collision boxes are style 'picket'; world.js leaves them to us) ----------
  for (const b of M.boxes) if (b.style === 'picket') {
    const alongX = b.hx > b.hz, len = (alongX ? b.hx : b.hz) * 2, n = Math.floor(len / 0.16), ry = alongX ? 0 : Math.PI / 2;
    const at = (u, y, w, h, d) => B.add('w:picket', box(w, h, d), M4(b.x + (alongX ? u : 0), y, b.z + (alongX ? 0 : u), 0, ry, 0));
    for (let k = 0; k < n; k++) { const u = -len / 2 + (k + 0.5) * len / n; at(u, b.h / 2 - 0.05, 0.095, b.h - 0.1, 0.03); B.add('w:picket', new THREE.ConeGeometry(0.067, 0.1, 4), M4(b.x + (alongX ? u : 0), b.h - 0.05, b.z + (alongX ? 0 : u), 0, Math.PI / 4 + ry, 0, 1, 1, 0.32)); }
    for (const y of [0.3, b.h - 0.3]) at(0, y, len, 0.07, 0.035);
    for (let u = -len / 2; u <= len / 2 + 0.01; u += Math.max(1.2, len / Math.ceil(len / 2))) at(u, b.h / 2, 0.09, b.h + 0.05, 0.09);
    B.add('snow', box(len, 0.04, 0.06), M4(b.x, 0.3 + 0.055, b.z, 0, ry, 0)); B.add('snow', box(len, 0.04, 0.06), M4(b.x, b.h - 0.3 + 0.055, b.z, 0, ry, 0));
  }

  // ---------- the set pieces ----------
  for (const v of M.visual) if (v.type === 'xg') setPiece(v);
  function setPiece(v) {
    const F = frameOf(v), m = F.m, p = F.p;
    switch (v.k) {
      case 'fireplace': {
        // the room is to local +z; the box is 0.76 deep, 1.7 wide, 1.25 high
        B.add('stone', box(1.7, 1.25, 0.76), m(0, 0.625, 0), col(0x9a9088));
        B.add('matte', box(0.9, 0.75, 0.2), m(0, 0.42, 0.3), col(0x0c0a08));
        B.add('wood', box(1.95, 0.1, 0.5), m(0, 1.3, 0.12), col(0x4a2e1c));
        B.add('brick', box(1.5, H - 1.35, 0.5), m(0, 1.35 + (H - 1.35) / 2, -0.12), col(0xb0988c));
        // embers and a log
        B.add('emit', lumpy(0.2, 0.3, 4), m(0, 0.12, 0.28, 0, 0, 0, 1.6, 0.4, 0.8), col(0xff5010, 2.2));
        B.add('bark', cyl(0.07, 0.07, 0.6, 7), m(0, 0.2, 0.3, 0, 0, Math.PI / 2 + 0.1), col(0x2a1a10));
        const lp = p(0, 0.5, 0.6); light(lp.x, lp.y, lp.z, 0xff7020, 3.2, 6, 'fire');
        // the chimney stack through the roof
        const cp = p(0, 0, -0.12); B.add('brick', box(0.85, 3.6, 0.7), M4(cp.x, H + 1.7, cp.z, 0, v.yaw, 0), col(0x8a6a5a)); B.add('snow', box(0.95, 0.12, 0.8), M4(cp.x, H + 3.55, cp.z, 0, v.yaw, 0));
        proxy.push({ geo: box(0.85, 3.6, 0.7), matrix: M4(cp.x, H + 1.7, cp.z, 0, v.yaw, 0) });
        // garland on the mantel
        const gp = []; for (let k = 0; k <= 8; k++) gp.push(V(-0.9 + k * 0.225, 1.3 - Math.sin(k / 8 * Math.PI) * 0.12 - (k % 2) * 0.05, 0.36));
        B.add('needles', tube(gp.map(q => q.applyMatrix4(F.base)), 0.05, 40, 6), I4, col(0x2a4a2a));
        break;
      }
      case 'stockings': {
        // stockings on the mantel, stuffed with what's left of someone, dripping (the fireplace is behind: local -z)
        const fx = M.visual.find(q => q.type === 'xg' && q.k === 'fireplace' && Math.hypot(q.x - v.x, q.z - v.z) < 4);
        if (fx) { const G = frameOf(fx); for (let k = 0; k < 4; k++) { const sx = -0.6 + k * 0.4, sc = [0xb01818, 0xf0ece0, 0x1e5a2a, 0xb01818][k];
          B.add('cloth2', cyl(0.07, 0.065, 0.36, 8), G.m(sx, 1.05, 0.42), col(sc)); B.add('cloth2', sph(0.075, 8, 6), G.m(sx + 0.06, 0.85, 0.42, 0, 0, 0, 1.4, 0.8, 1), col(sc)); B.add('cloth2', cyl(0.08, 0.08, 0.08, 8), G.m(sx, 1.22, 0.42), col(0xf4f0e8));
          if (k !== 1) organ(...G.p(sx, 1.24, 0.42).toArray(), R.pick(['heart', 'coil', 'kidney']), 0.8);
          const dp = G.p(sx + 0.05, 0, 0.6); blood(dp.x, dp.z, 0.35 + R() * 0.3, 0, R() * 6, 0.015); } }
        corpse({ pose: 'crawl', x: v.x, z: v.z, yaw: F.yaw(R() * 6.28), rx: Math.PI / 2, anchor: 'ground', y: 0.015, wounds: ['back', 'leg'] });
        blood(v.x, v.z, 2.2, 3, R() * 6.28, 0.015);
        break;
      }
      case 'itree': {
        tree(m, 2.35, 0.8, false, 24);
        // presents
        for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28 + R(), r = 0.6 + R() * 0.2, s = 0.18 + R() * 0.16; present(m(Math.cos(a) * r, s / 2, Math.sin(a) * r, 0, R() * 3, 0), s, R() < 0.25); }
        const lp = p(0, 1.4, 0); light(lp.x, lp.y, lp.z, 0xffa860, 2.6, 6.5, 'tree');
        break;
      }
      case 'treebody': {
        // someone sat against the tree among the presents, wrapped in its lights, one of the gifts opened: their heart in it
        const tv = M.visual.find(q => q.type === 'xg' && q.k === 'itree' && Math.hypot(q.x - v.x, q.z - v.z) < 3) || v, dx = v.x - tv.x, dz = v.z - tv.z, dl = Math.hypot(dx, dz) || 1;
        corpse({ pose: 'wall', x: tv.x + dx / dl * 0.85, z: tv.z + dz / dl * 0.85, yaw: Math.atan2(dx, dz), anchor: 'ground', y: 0.015, wounds: ['belly', 'throat'] });
        for (let k = 0; k < 16; k++) { const q = p(Math.cos(k * 0.8) * 0.28, 0.35 + k * 0.035, Math.sin(k * 0.8) * 0.28); B.add('emit', sph(0.025, 5, 4), M4(q.x, q.y, q.z), col([0xff3020, 0xffd040, 0x40ff60, 0x4080ff][k % 4], 2.5)); }
        present(m(0.7, 0.12, 0.5, 0, 0.4, 0), 0.24, true); organ(...p(0.7, 0.24, 0.5).toArray(), 'heart');
        print(p(-0.2, 1.1, -0.95), F.yaw(0), 0.3, 2);
        break;
      }
      case 'presents': {
        // the presents torn open and kicked about; one of them holds a hand
        for (let k = 0; k < 6; k++) { const q = m((R() - 0.5) * 2, 0.1, (R() - 0.5) * 1.6, 0, R() * 3, 0); present(q, 0.16 + R() * 0.14, true); }
        organ(...p(0.4, 0.015, 0.3).toArray(), 'liver'); organ(...p(-0.5, 0.015, -0.2).toArray(), 'coil');
        corpse({ pose: 'spread', x: p(0.6, 0, 0.9).x, z: p(0.6, 0, 0.9).z, yaw: F.yaw(R() * 6.28), rx: -Math.PI / 2, anchor: 'ground', y: 0.015, wounds: ['chest', 'chest2', 'belly'] });
        blood(v.x, v.z, 2.4, 3, R() * 6.28, 0.015);
        break;
      }
      case 'sofa': {
        const sc = R.pick([0x5a2a2a, 0x3a4a3a, 0x6a5a48, 0x2a3446]);
        B.add('cloth2', box(1.9, 0.42, 0.84), m(0, 0.21, 0), col(sc, 0.8));
        B.add('cloth2', box(1.9, 0.5, 0.22), m(0, 0.62, -0.31), col(sc));
        for (const s of [-1, 1]) { B.add('cloth2', box(0.2, 0.62, 0.84), m(s * 0.85, 0.31, 0), col(sc)); B.add('cloth2', box(0.84, 0.14, 0.6), m(s * 0.43, 0.48, 0.07), col(sc, 1.05)); }
        // one of them died here, watching the tree
        if (R() < 0.6) { const q = p(0.4, 0, 0.12); corpse({ pose: 'side', x: q.x, z: q.z, y: 0.6, yaw: F.yaw(0), anchor: 'hips', wounds: ['throat', 'chest'] }); blood(...[p(0.4, 0, 0.6).x, p(0.4, 0, 0.6).z], 1.0, 1, R() * 6, 0.015); }
        break;
      }
      case 'dinner': {
        // table 2.5 x 1.9 x 0.8 with a white cloth soaked red; six chairs; the family in four of them
        B.add('wood', box(2.5, 0.06, 1.9), m(0, 0.77, 0), col(0x5a3a24));
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add('wood', box(0.08, 0.74, 0.08), m(sx * 1.15, 0.37, sz * 0.85), col(0x4a2e1c));
        B.add('cloth', box(2.62, 0.012, 2.02), m(0, 0.806, 0), col(0xece6da)); for (const s of [-1, 1]) { B.add('cloth', box(2.62, 0.3, 0.012), m(0, 0.66, s * 1.01), col(0xe4ded2)); B.add('cloth', box(0.012, 0.3, 2.02), m(s * 1.31, 0.66, 0), col(0xe4ded2)); }
        B.add('wood', box(2.0, 0.6, 1.6), m(0, 0.3, 0), col(0x8a6040, 0.001)); // (shadow under the cloth)
        const rug = new THREE.PlaneGeometry(3.4, 2.6); rug.rotateX(-Math.PI / 2); B.add('rug', rug, m(0, 0.016, 0));
        const seats = [[-0.6, -1.38, 0], [0.6, -1.38, 0], [-0.6, 1.38, Math.PI], [0.6, 1.38, Math.PI], [-1.72, 0, Math.PI / 2], [1.72, 0, -Math.PI / 2]];
        const who = R.shuffle([0, 1, 2, 3, 4, 5]).slice(0, 4), poses = R.shuffle(['slump', 'back', 'side', 'slump']), santa = v.scene === 'santa';
        const headless = R() < 0.55 ? who[1] : -1;
        seats.forEach(([sx, sz, a], i) => {
          const fallen = !who.includes(i) && R() < 0.5;
          chair(m(sx, 0, sz, 0, a, 0).multiply(fallen ? M4(0, 0.22, -0.45, -1.45, 0, 0) : I4));
          // a plate, a glass, cutlery in front of each seat
          const px = sx * 0.62, pz = sz * 0.6; B.add('porcelain', cyl(0.13, 0.11, 0.02, 14), m(px, 0.822, pz), col(0xf4f0e8)); B.add('glass', cyl(0.035, 0.03, 0.14, 8), m(px + 0.18, 0.88, pz * 0.8));
          if (!who.includes(i)) return;
          const pose = poses[who.indexOf(i)], q = p(sx * 1.0, 0, sz * 1.0), def = santa && i === who[0] ? civilian(R, { santa: true, top: 0xb01818, pants: 0xb01818, female: false, bulk: 1.1 }) : civilian(R);
          const wounds = pose === 'back' ? ['throat', 'chest'] : pose === 'slump' ? ['back', 'skull'] : ['chest', 'belly'];
          const hl = i === headless;
          // the head: on the platter in the middle of the table, where the turkey should be
          const headTo = hl ? M4(...p(0, 0.86, 0).toArray(), 0, F.yaw(a + Math.PI), 0).multiply(M4(0, -0.035, 0, -0.15, 0, 0)) : null;
          corpse({ def, pose: hl ? 'back' : pose, x: q.x, z: q.z, y: 0.53, yaw: F.yaw(a), anchor: 'hips', wounds: hl ? ['chest'] : wounds, headless: hl, headTo });
        });
        // the middle of the table
        B.add('porcelain', cyl(0.3, 0.26, 0.03, 18), m(0, 0.83, 0, 0, 0, 0, 1.3, 1, 1), col(0xf0ece4));
        if (headless < 0) { B.add('gloss', lumpy(0.17, 0.12, 7), m(0, 0.91, 0, 0, 0, 0, 1.35, 0.62, 1.05), col(0xa8641e)); for (const s of [-1, 1]) { B.add('gloss', lumpy(0.06, 0.15, 8 + s), m(s * 0.15, 0.9, 0.15, 0.5, s * 0.5, 0, 1, 1.5, 1), col(0x9a5418)); B.add('satin', cyl(0.012, 0.012, 0.07, 6), m(s * 0.19, 0.93, 0.24, 0.5, s * 0.5, 0), col(0xf0ece0)); }
          for (let k = 0; k < 8; k++) B.add('needles', sph(0.05, 6, 5), m(Math.cos(k * 0.8) * 0.3, 0.85, Math.sin(k * 0.8) * 0.22, 0, 0, 0, 1, 0.4, 1), col(0x3a6a2a)); B.add('metal', box(0.02, 0.003, 0.3), m(0.1, 1.0, -0.05, 0.6, 0.4, 0), col(0xd8d8d8)); }
        else organ(...p(0.35, 0.82, 0.25).toArray(), 'heart');
        // candles, a wine bottle knocked over
        for (const s of [-1, 1]) { B.add('metal', cyl(0.04, 0.06, 0.18, 8), m(s * 0.75, 0.9, 0), col(0xc8a050)); B.add('satin', cyl(0.02, 0.02, 0.22, 8), m(s * 0.75, 1.1, 0), col(0xf0e8d0)); B.add('emit', sph(0.02, 6, 5), m(s * 0.75, 1.24, 0, 0, 0, 0, 0.7, 1.6, 0.7), col(0xffb040, 3)); }
        const lp = p(0, 1.5, 0); light(lp.x, lp.y, lp.z, 0xffa040, 2.4, 6, 'candle');
        B.add('glass', cyl(0.04, 0.04, 0.3, 8), m(0.4, 0.86, -0.2, 0, 0, Math.PI / 2), col(0x2a0a0a));
        // blood all over the cloth and down its sides, sprayed up the wall behind
        // (each one kept on the cloth: 2.62 x 2.02)
        for (const [sx, sz] of who.map(i => seats[i])) { const sz2 = 0.5 + R() * 0.35, lx = Math.max(-1.31 + sz2 * 0.48, Math.min(1.31 - sz2 * 0.48, sx * 0.55)), lz = Math.max(-1.01 + sz2 * 0.48, Math.min(1.01 - sz2 * 0.48, sz * 0.5)); const q = p(lx, 0, lz); blood(q.x, q.z, sz2, R() < 0.6 ? 1 : 0, R() * 6, 0.81); }
        for (let k = 0; k < 2; k++) { const sz2 = 0.35 + R() * 0.3, q = p((R() - 0.5) * (2.62 - sz2), 0, (R() - 0.5) * (2.02 - sz2)); blood(q.x, q.z, sz2, 0, R() * 6, 0.81); }
        for (let k = 0; k < 3; k++) { const q = p((R() - 0.5) * 3, 0, (R() - 0.5) * 2.6); blood(q.x, q.z, 0.8 + R() * 0.8, R() < 0.5 ? 1 : 3, R() * 6, 0.015); }
        // the one who tried to get away: on the floor by the back door
        const q = p(1.0, 0, -2.4); corpse({ pose: 'crawl', x: q.x, z: q.z, yaw: F.yaw(Math.PI + 0.6), rx: Math.PI / 2, anchor: 'ground', y: 0.015, wounds: ['back', 'leg'] });
        const tr = p(0.4, 0, -1.6); blood(tr.x, tr.z, 1.6, 3, F.yaw(0.9), 0.015);
        break;
      }
      case 'sideboard': {
        B.add('wood', box(1.8, 0.92, 0.5), m(0, 0.46, 0), col(0x4a2e1c)); for (const s of [-1, 0, 1]) B.add('wood', box(0.52, 0.32, 0.02), m(s * 0.58, 0.62, 0.26), col(0x5a3a24));
        for (let k = 0; k < 4; k++) { B.add('wood', box(0.16, 0.2, 0.02), m(-0.7 + k * 0.32, 1.02, -0.1, -0.15, (R() - 0.5) * 0.3, 0), col(0xc8a050)); B.add('satin', box(0.12, 0.16, 0.005), m(-0.7 + k * 0.32, 1.02, -0.087, -0.15, 0, 0), col(0xd8c8b0)); }
        B.add('glass', sph(0.1, 10, 8), m(0.5, 1.03, 0.08)); B.add('wood', cyl(0.08, 0.09, 0.06, 10), m(0.5, 0.95, 0.08), col(0x2a1a10)); // snow globe
        B.add('metal', box(0.035, 0.005, 0.32), m(-0.2, 0.93, 0.12, 0, 0.7, 0), col(0xd0d0d0)); B.add('wood', box(0.035, 0.03, 0.12), m(-0.29, 0.94, 0.02, 0, 0.7, 0), col(0x1a1008));
        blood(...[p(-0.2, 0, 0.1).x, p(-0.2, 0, 0.1).z], 0.35, 0, R() * 6, 0.93);
        break;
      }
      case 'lamp': {
        if (v.bare) { B.add('matte', cyl(0.005, 0.005, 0.6, 4), m(0, H - 0.3, 0), col(0x101010)); B.add('emit', sph(0.05, 8, 6), m(0, H - 0.62, 0), col(0xffe0a0, 2.5)); const lp = p(0, H - 0.7, 0); light(lp.x, lp.y, lp.z, 0xffe0a0, 3, 7, 'flicker'); break; }
        B.add('metal', cyl(0.006, 0.006, 0.5, 4), m(0, H - 0.25, 0), col(0x202020));
        B.add('cloth2', new THREE.CylinderGeometry(0.12, 0.26, 0.24, 14, 1, true), m(0, H - 0.6, 0), col(0xe8d8b0));
        B.add('emit', sph(0.05, 8, 6), m(0, H - 0.62, 0), col(0xffd8a0, 2.2));
        if (!v.candles) { const lp = p(0, H - 0.75, 0); light(lp.x, lp.y, lp.z, 0xffc888, 2.2, 6.5, R() < 0.3 ? 'flicker' : 'warm'); }
        break;
      }
      case 'wallmsg': case 'garagemsg': msgs.push({ p: p(0, v.y || 2.1, 0), yaw: F.yaw(0), i: Math.max(0, MSGS.indexOf(v.msg)), w: v.k === 'garagemsg' ? 3.6 : 1.3 }); break;
      case 'wreath': {
        const q = M4(...p(0, 2.62, 0.02).toArray(), 0, F.yaw(0), 0);
        const g = new THREE.TorusGeometry(0.24, 0.07, 6, 18); B.add('needles', g, q, col(0x2a4a2a));
        for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28; B.add('gloss', sph(0.025, 6, 5), q.clone().multiply(M4(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.06)), col(0xb01010)); }
        if (v.door === 'hand') { B.add('cloth2', box(0.14, 0.1, 0.04), q.clone().multiply(M4(0, -0.24, 0.06)), col(0xb01010)); handGeo(q.clone().multiply(M4(0.02, -0.42, 0.07, 0, 0, 0.15))); wblood(p(0, 2.0, 0.03), F.yaw(0), 0.5, 3, Math.PI / 2); }
        break;
      }
      case 'porch': {
        B.add('metal', box(0.18, 0.28, 0.18), m(0, 2.0, 0.05), col(0x1a1a1a)); B.add('emit', sph(0.05, 8, 6), m(0, 2.0, 0.08), col(0xffd090, 2.4));
        const lp = p(0, 2.0, 0.4); light(lp.x, lp.y, lp.z, 0xffd090, 1.6, 4.5, R() < 0.5 ? 'flicker' : 'warm');
        B.add('stone', box(2.4, 0.12, 0.9), m(-1.2, 0.06, 0.4), col(0x8a8680));
        break;
      }
      case 'canes': for (let k = 0; k < 5; k++) cane(p(k * 0.9 - 1.8, 0, 0), F.yaw(R() * 0.4)); break;
      case 'snowman': snowman(v, F); break;
      case 'reindeer': reindeer(v, F); break;
      case 'inflatable': inflatable(v, F); break;
      case 'pile': {
        const n = 3 + R.int(0, 2);
        for (let k = 0; k < n; k++) { const q = p((R() - 0.5) * 1.0, 0, (R() - 0.5) * 0.8); const kind = R.pick(['spread', 'curl', 'crawl']); corpse({ pose: kind, x: q.x, z: q.z, yaw: R() * 6.28, rx: kind === 'curl' ? 0 : (R() < 0.5 ? 1 : -1) * Math.PI / 2, rz: kind === 'curl' ? Math.PI / 2 : 0, anchor: 'ground', y: k * 0.18, wounds: [R.pick(['chest', 'belly', 'throat', 'back'])], headless: R() < 0.2, pool: 1.2 }); }
        if (!M.isIndoors || !M.isIndoors(v.x, v.z)) for (let k = 0; k < 3; k++) B.add('snow', lumpy(0.5, 0.3, R() * 99), m((R() - 0.5) * 1.2, 0, (R() - 0.5) * 1, 0, R() * 6, 0, 1.2, 0.45, 1), col(0xf0f4fa));
        blood(v.x, v.z, 3.0, 1, R() * 6.28, 0); blood(v.x + 0.6, v.z - 0.4, 1.4, 0, R() * 6.28, 0);
        break;
      }
      case 'organs': {
        const n = 5 + R.int(0, 3); for (let k = 0; k < n; k++) organ(...p((R() - 0.5) * 2.6, 0, (R() - 0.5) * 2.6).toArray());
        blood(v.x, v.z, 2.2, 1, R() * 6, 0); blood(v.x + 0.8, v.z + 0.3, 1.8, 2, R() * 6, 0);
        if (R() < 0.6) { const q = p(1.1, 0, -0.8); corpse({ pose: R.pick(['spread', 'curl']), x: q.x, z: q.z, yaw: R() * 6.28, rx: -Math.PI / 2, anchor: 'ground', y: 0, wounds: ['belly', 'chest'] }); }
        break;
      }
      case 'garland': { // guts strung along the top of a fence like tinsel, a few bulbs among them
        const n = Math.round(v.len / 1.1), pts = [];
        for (let k = 0; k <= n * 4; k++) { const f = k / (n * 4), u = (f - 0.5) * v.len, sag = Math.abs(Math.sin(f * n * Math.PI)) * 0.28; pts.push(p(u, 1.17 - sag, 0.12)); }
        B.add('guts', tube(pts, 0.028, n * 30, 6), I4, col(0xa85050));
        for (let k = 0; k <= n; k++) { const q = p((k / n - 0.5) * v.len, 1.17, 0.1); organ(q.x, q.y - 0.06, q.z, R.pick(['heart', 'kidney']), 0.8); const b2 = p((k / n - 0.5) * v.len + 0.4, 1.0, 0.13); B.add('emit', sph(0.03, 5, 4), M4(b2.x, b2.y, b2.z), col([0xff3020, 0x40ff60, 0xffd040][k % 3], 2.5)); }
        for (let k = 0; k < n; k++) { const q = p((k / n - 0.5) * v.len + 0.5, 0, 0.5); blood(q.x, q.z, 0.6 + R() * 0.5, 0, R() * 6, 0); }
        break;
      }
      case 'carolers': {
        // a lamp post hung with a wreath; one of them tied to it with the lights, the others round it in the snow
        B.add('metal', cyl(0.07, 0.1, 3.6, 10), m(0, 1.8, 0), col(0x1e1c1a)); B.add('metal', cyl(0.2, 0.26, 0.25, 10), m(0, 0.12, 0), col(0x1e1c1a));
        B.add('metal', new THREE.ConeGeometry(0.28, 0.25, 4), m(0, 3.95, 0, 0, Math.PI / 4, 0), col(0x1e1c1a)); B.add('emit', sph(0.11, 10, 8), m(0, 3.72, 0), col(0xffc070, 2.4));
        const lp = p(0, 3.5, 0); light(lp.x, lp.y, lp.z, 0xffb060, 5, 10, 'warm');
        B.add('needles', new THREE.TorusGeometry(0.3, 0.07, 6, 16), m(0, 2.6, 0.12), col(0x2a4a2a)); B.add('cloth2', box(0.2, 0.14, 0.05), m(0, 2.3, 0.2), col(0xb01010));
        const cloth = () => civilian(R, { coat: R.pick([0x2a2420, 0x3a2a2a, 0x1e2a3a]), scarf: R.pick([0xb01818, 0x1e5a2a, 0xe8e0d0]), beanie: R() < 0.6 ? R.pick([0xb01818, 0x2a4a2a, 0xe8e0d0]) : null });
        corpse({ def: cloth(), pose: 'tied', x: p(0, 0, 0.32).x, z: p(0, 0, 0.32).z, y: 0.02, yaw: F.yaw(0), anchor: 'feet', wounds: ['belly', 'throat'], floor: 0 });
        for (let k = 0; k < 14; k++) { const q = p(Math.cos(k * 0.9) * 0.3, 0.6 + k * 0.08, 0.2 + Math.sin(k * 0.9) * 0.2); B.add('emit', sph(0.026, 5, 4), M4(q.x, q.y, q.z), col([0xff3020, 0xffd040, 0x40ff60, 0x4080ff][k % 4], 2.5)); }
        const ring = [['kneel', 1.7, 0.4, 0], ['spread', 2.0, 2.3, -Math.PI / 2], ['curl', 1.6, 4.1, 0]];
        for (const [pose, r, a, rx] of ring) { const q = p(Math.cos(a) * r, 0, Math.sin(a) * r); corpse({ def: cloth(), pose, x: q.x, z: q.z, yaw: F.yaw(-a - Math.PI / 2), rx, rz: pose === 'curl' ? Math.PI / 2 : 0, anchor: 'ground', y: 0, wounds: [R.pick(['back', 'chest', 'throat']), R.pick(['belly', 'skull'])] }); }
        for (let k = 0; k < 4; k++) { const a = R() * 6.28, r = 1 + R() * 1.6; book(m(Math.cos(a) * r, 0.02, Math.sin(a) * r, 0, R() * 6, 0)); }
        blood(v.x, v.z, 3.2, 1, R() * 6, 0); for (let k = 0; k < 4; k++) blood(...[p((R() - 0.5) * 5, 0, (R() - 0.5) * 5).x, p((R() - 0.5) * 5, 0, (R() - 0.5) * 5).z], 1 + R(), R() < 0.5 ? 0 : 2, R() * 6, 0);
        break;
      }
      case 'sleigh': sleigh(F); break;
      case 'deadsanta': {
        // Santa, dragged from his sleigh across the yard; his sack beside him, full of what he took out of them
        corpse({ def: civilian(R, { santa: true, top: 0xb01818, pants: 0xb01818, female: false, bulk: 1.15 }), pose: 'crawl', x: v.x, z: v.z, yaw: F.yaw(0), rx: Math.PI / 2, anchor: 'ground', y: 0, wounds: ['back', 'leg', 'skull'] });
        for (let k = 1; k <= 4; k++) { const q = p(0, 0, -k * 1.1 - 0.6); blood(q.x, q.z, 1.5, 3, F.yaw(Math.PI / 2 + (R() - 0.5) * 0.3), 0); }
        const sp = p(-1.1, 0, -0.4); B.add('cloth', lumpy(0.45, 0.25, 31), M4(sp.x, 0.34, sp.z, 0, R() * 6, 0.5, 1, 0.75, 0.9), col(0x6a5238));
        for (let k = 0; k < 6; k++) organ(...p(-1.6 - R() * 0.9, 0, -0.2 + (R() - 0.5) * 1.2).toArray());
        blood(sp.x - 0.6, sp.z, 1.8, 1, R() * 6, 0);
        break;
      }
      case 'car': car(v, F); break;
      case 'xlamp': {
        // a street lamp: dark post, a lantern arm toward the street, wrapped in garland with lights, a wreath with a bow
        B.add('metal', cyl(0.07, 0.11, 4.2, 10), m(0, 2.1, 0), col(0x1a1c1e)); B.add('metal', cyl(0.18, 0.24, 0.3, 10), m(0, 0.15, 0), col(0x1a1c1e));
        B.add('metal', cyl(0.035, 0.035, 1.0, 6), m(0, 4.05, 0.45, Math.PI / 2, 0, 0), col(0x1a1c1e));
        B.add('metal', new THREE.ConeGeometry(0.3, 0.28, 8), m(0, 4.08, 0.95), col(0x1a1c1e)); B.add('emit', sph(0.12, 10, 8), m(0, 3.88, 0.95), col(0xffc878, 2.6));
        const lp = p(0, 3.6, 0.95); light(lp.x, lp.y, lp.z, 0xffb868, 5, 11, R() < 0.15 ? 'flicker' : 'warm');
        const pts = []; for (let k = 0; k <= 40; k++) { const a = k * 0.55, y = 0.5 + k * 0.085; pts.push(V(Math.cos(a) * 0.12, y, Math.sin(a) * 0.12)); }
        B.add('needles', tube(pts.map(q => p(q.x, q.y, q.z)), 0.045, 120, 5), I4, col(0x2a4a2a));
        for (let k = 2; k < 40; k += 3) { const q = p(pts[k].x * 1.4, pts[k].y, pts[k].z * 1.4); bulbs.push([q.x, q.y, q.z, k]); }
        B.add('needles', new THREE.TorusGeometry(0.28, 0.07, 6, 16), m(0, 2.9, 0.14), col(0x2a4a2a)); B.add('cloth2', box(0.22, 0.14, 0.05), m(0, 2.64, 0.22), col(0xb01010));
        blood(...[p(0.4, 0, 0.6).x, p(0.4, 0, 0.6).z], R() < 0.3 ? 1.6 : 0, 0, R() * 6, 0);
        break;
      }
      case 'towntree': {
        tree(m, 9, 2.2, true, 150);
        B.add('emit', star(), m(0, 9.25, 0), col(0xffd860, 3)); const lp = p(0, 8.6, 0); light(lp.x, lp.y, lp.z, 0xffd080, 3, 9, 'warm');
        for (let k = 0; k < 12; k++) { const a = k / 12 * 6.28 + R() * 0.3, r = 1.65 + R() * 0.5, s = 0.25 + R() * 0.25; present(m(Math.cos(a) * r, s / 2, Math.sin(a) * r, 0, R() * 3, 0), s, R() < 0.3); }
        const lp2 = p(0, 2.5, 2.8); light(lp2.x, lp2.y, lp2.z, 0xffa860, 2.2, 7, 'tree');
        break;
      }
      case 'treebodies': {
        // three hung from the branches by the light strings; two sat against the trunk; the snow round it red
        for (const a of [0.6, 2.7, 4.6]) {
          const q = p(Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5), yaw = F.yaw(-a + Math.PI / 2 + (R() - 0.5) * 0.8);
          const { C, Tm } = corpse({ pose: 'hang', x: q.x, z: q.z, y: 0.55 + R() * 0.25, yaw, anchor: 'feet', wounds: [R.pick(['belly', 'chest']), 'throat'], floor: 0, pool: 1.0 });
          const n = V(0, 0.62, 0).applyMatrix4(C.j.spine.matrixWorld).applyMatrix4(Tm), top = p(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2);
          const cord = []; for (let k = 0; k <= 6; k++) cord.push(V(n.x + (top.x - n.x) * k / 6 * 0.3, n.y + (k / 6) * 1.7, n.z + (top.z - n.z) * k / 6 * 0.3));
          B.add('matte', tube(cord, 0.008, 16, 4), I4, col(0x141414));
          cord.forEach((c, k) => { if (k) B.add('emit', sph(0.03, 5, 4), M4(c.x, c.y, c.z), col([0xff3020, 0xffd040, 0x40ff60][k % 3], 2.5)); });
          B.add('matte', new THREE.TorusGeometry(0.07, 0.012, 5, 12), M4(n.x, n.y + 0.02, n.z, Math.PI / 2, 0, 0), col(0x141414));
        }
        for (const a of [1.6, 3.8]) { const q = p(Math.cos(a) * 1.62, 0, Math.sin(a) * 1.62); corpse({ pose: 'wall', x: q.x, z: q.z, yaw: F.yaw(-a + Math.PI / 2), anchor: 'ground', y: 0, wounds: ['belly', 'chest'] }); }
        for (let k = 0; k < 6; k++) { const a = R() * 6.28, r = 1.6 + R() * 2; blood(...[p(Math.cos(a) * r, 0, Math.sin(a) * r).x, p(Math.cos(a) * r, 0, Math.sin(a) * r).z], 1 + R() * 1.4, R() < 0.5 ? 1 : 0, R() * 6, 0); }
        break;
      }
      case 'stall': {
        // a wooden market hut: back, sides, a counter, a snowy roof with lights, a sign; the seller folded over the counter
        const wd = 0x7a5a3a;
        B.add('wood', box(3.0, 2.3, 0.08), m(0, 1.15, -0.76), col(wd)); for (const s of [-1, 1]) B.add('wood', box(0.08, 2.3, 1.6), m(s * 1.46, 1.15, 0), col(wd));
        B.add('wood', box(3.0, 1.0, 0.1), m(0, 0.5, 0.72), col(0x6a4a2a)); B.add('wood', box(3.1, 0.06, 0.4), m(0, 1.02, 0.66), col(0x4a2e1c));
        for (const s of [-1, 1]) { B.add('shingle', box(3.4, 0.08, 1.05), m(0, 2.55, s * 0.45, s * 0.45, 0, 0), col(0x5a2420)); B.add('snow', box(3.3, 0.07, 0.95), m(0, 2.61, s * 0.45 + s * 0.02, s * 0.45, 0, 0)); }
        for (let k = 0; k < 14; k++) { const q = p(-1.6 + k * 0.245, 2.18, 0.95); bulbs.push([q.x, q.y, q.z, k]); }
        signs.push({ m: m(0, 2.05, 0.82), text: R.pick(['HOT COCOA', 'GINGERBREAD', 'MULLED WINE', 'ROASTED NUTS']) });
        for (let k = 0; k < 5; k++) B.add('porcelain', cyl(0.045, 0.04, 0.1, 10), m(-1.1 + k * 0.5 + (R() - 0.5) * 0.1, 1.1, 0.6), col(R.pick([0xb01818, 0xf0ece4, 0x1e5a2a])));
        const q = p(0.2, 0, 0.2); corpse({ pose: 'drape', x: q.x, z: q.z, y: 1.02, yaw: F.yaw(0), anchor: 'hips', wounds: ['back', 'skull'], floor: 0 });
        wblood(p(0.2, 0.55, 0.78), F.yaw(0), 0.8, 3, Math.PI / 2); blood(...[p(0.2, 0, 1.2).x, p(0.2, 0, 1.2).z], 1.3, 1, R() * 6, 0);
        const lp = p(0, 1.9, 0.3); light(lp.x, lp.y, lp.z, 0xffb070, 1.8, 5, 'warm');
        break;
      }
      case 'splat': blood(v.x, v.z, v.s || 1.4, v.cell ?? 0, v.yaw, 0); break;
    }
  }

  // ---------- pieces used above ----------
  function tree(m, h, r, snowy, nb) {
    B.add('bark', cyl(h * 0.02, h * 0.03, h * 0.25, 8), m(0, h * 0.125, 0), col(0x3a2a1e));
    const tiers = h > 4 ? 7 : 5;
    for (let k = 0; k < tiers; k++) {
      const f = k / tiers, rr = r * (1 - f * 0.82), y0 = h * (0.12 + f * 0.8), hh = h * 0.3 * (1 - f * 0.4);
      const g = new THREE.ConeGeometry(rr, hh, 14, 3), pp = g.attributes.position;
      for (let i = 0; i < pp.count; i++) { const yy = pp.getY(i); if (yy < -hh / 2 + 0.01) { const a = Math.atan2(pp.getZ(i), pp.getX(i)); pp.setY(i, yy + Math.sin(a * 7) * hh * 0.06); } }
      g.computeVertexNormals();
      B.add('needles', g, m(0, y0 + hh / 2, 0, 0, k * 0.4, 0), col(snowy ? 0x3a5a40 : 0x2a4a2c));
      if (snowy) B.add('snow', new THREE.ConeGeometry(rr * 0.86, hh * 0.5, 14, 1, true), m(0, y0 + hh * 0.78, 0, 0, k * 0.4, 0));
    }
    // baubles and lights round the tiers
    for (let k = 0; k < nb; k++) {
      const f = Math.pow(R(), 0.8) * 0.88, a = R() * 6.28, rr = r * (1 - f * 0.92) * 0.92 + 0.02, y = h * (0.15 + f * 0.82);
      const q = m(Math.cos(a) * rr, y, Math.sin(a) * rr);
      if (k % 2) B.add('gloss', sph(h * 0.018, 8, 6), q, col(R.pick([0xb01010, 0xd8b040, 0x2050a0, 0xe8e8f0, 0x1e6a2a])));
      else { const p2 = V().setFromMatrixPosition(q); bulbs.push([p2.x, p2.y, p2.z, k]); }
    }
  }
  function present(m, s, open) {
    const c = R.pick([0xb01818, 0x1e5a2a, 0x2050a0, 0xd8b040, 0xe8e4da, 0x5a2a6a]), rib = R.pick([0xd8b040, 0xf0ece4, 0xb01818]);
    B.add('satin', box(s, s * 0.8, s), m.clone().multiply(M4(0, -s * 0.1, 0)), col(c));
    B.add('satin', box(s * 1.01, s * 0.81, s * 0.15), m.clone().multiply(M4(0, -s * 0.1, 0)), col(rib)); B.add('satin', box(s * 0.15, s * 0.81, s * 1.01), m.clone().multiply(M4(0, -s * 0.1, 0)), col(rib));
    if (open) { B.add('satin', box(s * 1.05, s * 0.12, s * 1.05), m.clone().multiply(M4(s * 0.6, -s * 0.44, s * 0.3, 0, 0.6, 0.2)), col(c)); const q = V().setFromMatrixPosition(m); blood(q.x, q.z, s * 3, 0, R() * 6, 0.015); }
    else B.add('satin', new THREE.TorusGeometry(s * 0.12, s * 0.04, 5, 10), m.clone().multiply(M4(0, s * 0.33, 0, 0, 0, 0)), col(rib));
  }
  function chair(m) {
    const c = 0x5a3a24;
    B.add('wood', box(0.46, 0.05, 0.46), m.clone().multiply(M4(0, 0.45, 0)), col(c));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add('wood', box(0.045, 0.45, 0.045), m.clone().multiply(M4(sx * 0.2, 0.225, sz * 0.2)), col(c));
    B.add('wood', box(0.46, 0.55, 0.04), m.clone().multiply(M4(0, 0.75, -0.22)), col(c));
  }
  function cane(q, yaw) {
    const pts = []; for (let k = 0; k <= 8; k++) pts.push(V(0, k * 0.1, 0)); for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI; pts.push(V(0.09 - Math.cos(a) * 0.09, 0.8 + Math.sin(a) * 0.09, 0)); }
    const g = tube(pts, 0.025, 40, 6), uv = g.attributes.uv, c = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) { const red = Math.floor(uv.getX(i) * 14 + uv.getY(i) * 1) % 2; c.set(red ? [0.8, 0.06, 0.06] : [0.95, 0.93, 0.9], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    B.add('gloss', g, M4(q.x, 0, q.z, 0, yaw, 0.08 * (R() - 0.5)));
  }
  function book(m) {
    const c = R.pick([0x6a1414, 0x1e3a24, 0x1a1a2a]);
    for (const s of [-1, 1]) { B.add('satin', box(0.15, 0.01, 0.22), m.clone().multiply(M4(s * 0.075, 0, 0, 0, 0, s * -0.12)), col(c)); B.add('satin', box(0.14, 0.012, 0.2), m.clone().multiply(M4(s * 0.072, 0.008, 0, 0, 0, s * -0.12)), col(0xf0e8d0)); }
  }
  function handGeo(m) {
    const sk = col(0xd8b8a0).multiply(new THREE.Color(0.8, 0.78, 0.84));
    B.add('skin', sph(0.045, 8, 6), m.clone().multiply(M4(0, 0, 0, 0, 0, 0, 0.85, 1.1, 0.45)), sk);
    for (let k = 0; k < 4; k++) B.add('skin', new THREE.CapsuleGeometry(0.009, 0.045, 3, 6), m.clone().multiply(M4((k - 1.5) * 0.018, -0.07, 0.004, 0.3, 0, 0)), sk);
    B.add('gore', sph(0.035, 6, 5), m.clone().multiply(M4(0, 0.05, 0, 0, 0, 0, 1, 0.5, 0.6)), col(0x420505));
  }
  function star() {
    const s = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.14 : 0.34; k ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }); g.translate(0, 0, -0.04); return g;
  }
  function snowman(v, F) {
    const m = F.m, sc = col(0xf0f4fa);
    B.add('snow', lumpy(0.48, 0.06, 3), m(0, 0.42, 0), sc); B.add('snow', lumpy(0.36, 0.06, 4), m(0, 1.08, 0), sc);
    const human = v.head && !v.gore;
    if (!human) { B.add('snow', lumpy(0.25, 0.05, 5), m(0, 1.6, 0), sc); for (const s of [-1, 1]) B.add('matte', sph(0.03, 6, 5), m(s * 0.08, 1.66, 0.22), col(0x101010)); B.add('satin', new THREE.ConeGeometry(0.035, 0.22, 7), m(0, 1.6, 0.32, Math.PI / 2, 0, 0), col(0xe06a10)); B.add('matte', cyl(0.18, 0.18, 0.04, 14), m(0, 1.8, 0), col(0x141414)); B.add('matte', cyl(0.12, 0.13, 0.22, 14), m(0, 1.92, 0), col(0x141414)); }
    else {
      // a real head on it, in its scarf and a Santa hat
      const C = corpseParts(civilian(R), null, {}), q = F.m(0, 1.36, 0, 0.12, (R() - 0.5) * 0.6, 0.1);
      for (const pp of C.parts) if (pp.joint === 'head') { const k = keyOf(pp.material), c = pp.material.color.clone(); if (k === 'skin') c.multiply(new THREE.Color(0.75, 0.74, 0.82)); B.add(k, pp.geo, q.clone().multiply(pp.local), c); }
      B.add('cloth2', new THREE.ConeGeometry(0.11, 0.3, 12), q.clone().multiply(M4(0.03, 0.31, -0.03, -0.35, 0, -0.3)), col(0xb01818)); B.add('cloth2', cyl(0.11, 0.11, 0.05, 14), q.clone().multiply(M4(0, 0.17, -0.01)), col(0xf2eee6));
      const bp = p3(q, 0, 0, 0); B.add('gore', sph(0.07, 8, 6), M4(bp.x, bp.y, bp.z, 0, 0, 0, 1, 0.4, 1), col(0x5a0606));
      paintSnowBlood(F, 1.25, 0.25, 2);
    }
    B.add('cloth2', new THREE.TorusGeometry(0.2, 0.05, 6, 14), m(0, 1.36, 0, Math.PI / 2, 0, 0), col(R.pick([0xb01818, 0x1e5a2a])));
    for (let k = 0; k < 3; k++) B.add('matte', sph(0.03, 6, 5), m(0, 1.0 + k * 0.13, 0.34 - Math.abs(k - 1) * 0.02), col(0x101010));
    for (const s of [-1, 1]) B.add('bark', cyl(0.015, 0.02, 0.7, 5), m(s * 0.5, 1.2, 0, 0, 0, s * 1.0), col(0x3a2a1a));
    if (v.gore) {
      // somebody inside it: an arm out of the middle, a leg out of the bottom, the snow round them pink
      const sk = new THREE.Color(0xd8b8a0).multiply(new THREE.Color(0.78, 0.76, 0.84));
      B.add('cloth', new THREE.CapsuleGeometry(0.045, 0.32, 4, 8), m(0.38, 1.12, 0.12, 0, 0, -1.1), col(0x2a3a5a)); B.add('skin', sph(0.045, 8, 6), m(0.6, 1.25, 0.12, 0, 0, 0, 0.9, 1.2, 0.5), sk);
      for (let k = 0; k < 4; k++) B.add('skin', new THREE.CapsuleGeometry(0.009, 0.05, 3, 6), m(0.64 + k * 0.004, 1.32, 0.1 + (k - 1.5) * 0.018, 0, 0, -0.9), sk);
      B.add('cloth', new THREE.CapsuleGeometry(0.06, 0.42, 4, 8), m(-0.3, 0.2, 0.35, 1.1, 0.5, 0), col(0x22262e)); B.add('leather', sph(0.06, 8, 6), m(-0.42, 0.1, 0.62, 0, 0, 0, 0.9, 0.7, 1.6), col(0x2a221c));
      paintSnowBlood(F, 1.0, 0.5, 3); blood(v.x, v.z, 1.6, 1, R() * 6, 0);
    }
  }
  // blood soaking through the snowman (the snow batch keeps per-vertex colour: the last pieces added)
  function paintSnowBlood(F, y, k, n) {
    const list = B.g.snow, at = F.p(0, y, 0.2);
    for (const it of list.slice(-n)) { const g = it.geo.clone(); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.94), 3)); const pp = g.attributes.position, c = g.attributes.color; const v3 = V();
      for (let i = 0; i < pp.count; i++) { v3.fromBufferAttribute(pp, i).applyMatrix4(it.matrix); const d = v3.distanceTo(at), dy = at.y - v3.y, hz = Math.hypot(v3.x - at.x, v3.z - at.z); let s = Math.max(0, 1 - d / (0.35 + k * 0.5)); if (dy > 0 && hz < 0.25) s = Math.max(s, 0.7 * (1 - dy / 1.2)); if (s > 0) { const cc = new THREE.Color(0.94, 0.95, 0.97).lerp(new THREE.Color(0.55, 0.06, 0.07), Math.min(0.9, s)); c.setXYZ(i, cc.r, cc.g, cc.b); } }
      it.geo = g; it.color = new THREE.Color(1, 1, 1); }
  }
  function reindeer(v, F) {
    // a lawn reindeer of white wire and warm bulbs
    const m = F.m, wire = [], lines = [
      [[-0.5, 0.95, 0], [-0.2, 1.05, 0], [0.25, 1.05, 0], [0.5, 1.0, 0]], [[-0.5, 0.95, 0], [-0.45, 0.75, 0], [-0.1, 0.72, 0], [0.3, 0.74, 0], [0.5, 1.0, 0]],
      [[0.45, 1.0, 0], [0.6, 1.35, 0], [0.75, 1.45, 0], [0.9, 1.38, 0]], [[0.62, 1.4, 0], [0.55, 1.65, 0.1], [0.45, 1.8, 0.15]], [[0.66, 1.42, 0], [0.62, 1.68, -0.1], [0.72, 1.85, -0.15]],
      [[-0.4, 0.75, 0.12], [-0.42, 0.4, 0.12], [-0.4, 0, 0.12]], [[-0.4, 0.75, -0.12], [-0.38, 0.4, -0.12], [-0.42, 0, -0.12]], [[0.35, 0.75, 0.12], [0.37, 0.4, 0.12], [0.35, 0, 0.12]], [[0.35, 0.75, -0.12], [0.33, 0.4, -0.12], [0.36, 0, -0.12]],
    ];
    for (const l of lines) { const pts = l.map(([x, y, z]) => p3(F.base, x, y, z)); B.add('metal', tube(pts, 0.012, 20, 4), I4, col(0xe8e8e8)); const cv = new THREE.CatmullRomCurve3(pts), n = Math.max(2, Math.round(cv.getLength() / 0.14)); for (let k = 0; k <= n; k++) { const q = cv.getPoint(k / n); B.add('emit', sph(0.022, 5, 4), M4(q.x, q.y, q.z), col(0xfff0c8, 2.6)); } }
    if (v.gore) {
      // guts hung on the antlers like tinsel, a body at its feet
      const pts = [p3(F.base, 0.45, 1.8, 0.15), p3(F.base, 0.6, 1.4, 0.2), p3(F.base, 0.7, 1.3, 0), p3(F.base, 0.72, 1.85, -0.15), p3(F.base, 0.5, 1.1, -0.2), p3(F.base, 0.0, 0.9, -0.15), p3(F.base, -0.4, 0.95, 0.1)];
      B.add('guts', tube(pts, 0.026, 60, 6), I4, col(0xa85050));
      const q = F.p(0.9, 0, 0.7); corpse({ pose: 'spread', x: q.x, z: q.z, yaw: R() * 6.28, rx: -Math.PI / 2, anchor: 'ground', y: 0, wounds: ['belly', 'throat'] });
      blood(v.x, v.z, 1.8, 1, R() * 6, 0);
    }
  }
  function inflatable(v, F) {
    // a deflated Santa balloon in a heap on the lawn (slashed open: someone lies under it)
    const m = F.m, g = lumpy(1.0, 0.25, v.x * 7 + v.z, 18, 12);
    B.add('gloss', g, m(0, 0.08, 0, 0, 0, 0, 1.0, 0.12, 0.75), col(0xb01818)); B.add('gloss', lumpy(0.45, 0.2, 9, 14, 10), m(0.75, 0.1, 0, 0, 0, 0, 0.8, 0.18, 0.8), col(0xf0ece4));
    B.add('gloss', lumpy(0.3, 0.2, 11, 12, 8), m(0.95, 0.14, 0, 0, 0, 0, 1, 0.3, 1), col(0xe8c0a0)); B.add('emit', sph(0.04, 6, 5), m(0.1, 0.02, -0.7), col(0xfff0c0, 1.5));
    if (v.burst) { const q = F.p(-0.3, 0, 0.3); corpse({ pose: 'crawl', x: q.x, z: q.z, yaw: F.yaw(-1.2), rx: Math.PI / 2, anchor: 'ground', y: 0.06, wounds: ['back', 'skull'] }); blood(v.x, v.z, 2.4, 1, R() * 6, 0); }
  }
  function sleigh(F) {
    const m = F.m, s = new THREE.Shape();
    s.moveTo(-1.3, 0.25); s.lineTo(1.0, 0.25); s.quadraticCurveTo(1.55, 0.3, 1.5, 0.9); s.lineTo(1.25, 1.0); s.quadraticCurveTo(1.2, 0.55, 0.7, 0.6); s.lineTo(-0.3, 0.6); s.lineTo(-0.6, 1.25); s.lineTo(-1.3, 1.25); s.closePath();
    const sg = new THREE.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }); sg.translate(0, 0, -0.55);
    B.add('gloss', sg, m(0, 0, 0, 0, Math.PI / 2, 0), col(0x9a1010));
    for (const z of [-0.5, 0.5]) { const pts = [V(z, 0.05, -1.4), V(z, 0.05, 1.0), V(z, 0.2, 1.5), V(z, 0.45, 1.6), V(z, 0.55, 1.4)]; B.add('metal', tube(pts.map(q => q.applyMatrix4(F.base)), 0.03, 40, 6), I4, col(0xc8a050)); for (const zz of [-0.9, 0.6]) B.add('metal', cyl(0.02, 0.02, 0.25, 5), m(z, 0.15, zz), col(0xc8a050)); }
    B.add('cloth2', box(0.9, 0.12, 0.6), m(0, 0.66, -0.85), col(0x2a4a2a));
    const sk = m(0.1, 0.95, -0.5, 0.2, 0, 0.1); B.add('cloth', lumpy(0.38, 0.25, 17), sk.clone().multiply(M4(0, 0, 0, 0, 0, 0, 1, 1.1, 0.9)), col(0x6a5238));
    for (let k = 0; k < 4; k++) present(m((R() - 0.5) * 0.7, 0.75, 0.3 + R() * 0.4, 0, R() * 3, 0), 0.18 + R() * 0.1, false);
    wblood(F.p(0.6, 0.6, 0), F.yaw(Math.PI / 2), 0.9, 3, 0);
  }
  function car(v, F) {
    const m = F.m, cc = R.pick([0x6a1414, 0x1e2a3a, 0xc8c4b8, 0x2a3a2a, 0x3a3a3e]);
const real = makeVictimCar(); if (real) cars.push({ m: F.base.clone(), c: R.pick([0xffffff, 0xd8c8b8, 0xb8c4d0, 0xc8b0a0]), snow: !v.garage, proto: real }); else {
    const s = new THREE.Shape(); s.moveTo(-2.15, 0.35); s.lineTo(2.15, 0.35); s.lineTo(2.2, 0.75); s.lineTo(1.0, 0.85); s.lineTo(0.45, 1.38); s.lineTo(-0.95, 1.4); s.lineTo(-1.6, 0.92); s.lineTo(-2.2, 0.85); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.7, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); g.translate(0, 0, -0.85);
    B.add('gloss', g, m(0, 0, 0, 0, -Math.PI / 2, 0), col(cc));
    // windows (dark glass over the cabin), lights, wheels, snow on the roof and bonnet
    const w = new THREE.Shape(); w.moveTo(-1.5, 0.92); w.lineTo(0.9, 0.9); w.lineTo(0.4, 1.32); w.lineTo(-0.9, 1.34); w.closePath();
    const wg = new THREE.ExtrudeGeometry(w, { depth: 1.74, bevelEnabled: false }); wg.translate(0, 0, -0.87); B.add('gloss', wg, m(0, 0, 0, 0, -Math.PI / 2, 0), col(0x101418));
    for (const s2 of [-1, 1]) { B.add('emit', box(0.3, 0.1, 0.04), m(s2 * 0.6, 0.65, 2.21), col(0xfff0c8, 0.6)); B.add('emit', box(0.28, 0.1, 0.04), m(s2 * 0.6, 0.72, -2.21), col(0xff2010, 0.8)); }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { B.add('matte', cyl(0.34, 0.34, 0.24, 14), m(sx * 0.82, 0.34, sz * 1.35, 0, 0, Math.PI / 2), col(0x121212)); B.add('metal', cyl(0.18, 0.18, 0.25, 10), m(sx * 0.83, 0.34, sz * 1.35, 0, 0, Math.PI / 2), col(0x9a9a9a)); }
    if (!v.garage) B.add('snow', box(1.55, 0.08, 1.25), m(0, 1.42, -0.27)); if (!v.garage) { B.add('snow', box(1.6, 0.06, 1.0), m(0, 0.84, 1.6, 0.05, 0, 0)); B.add('snow', box(1.6, 0.06, 0.55), m(0, 0.89, -1.9, -0.05, 0, 0)); }
    }
    proxy.length; // (the car is solid: its collision box is in xmasmap)
    if (v.body) {
      if (v.garage || R() < 0.5) {
        // through the windscreen onto the bonnet
        const q = F.p(0.3, 0, 1.2); corpse({ pose: 'drape', x: q.x, z: q.z, y: 0.98, yaw: F.yaw(0), anchor: 'hips', wounds: ['skull', 'chest'], floor: v.garage ? 0.015 : 0 });
        wblood(F.p(0, 1.15, 0.75), F.yaw(0), 0.9, 2, R() * 6);
      } else {
        // pulled half out of the driver's door, legs still inside
        const q = F.p(1.45, 0, 0.1); corpse({ pose: 'legsup', x: q.x, z: q.z, yaw: F.yaw(-Math.PI / 2), rx: -Math.PI / 2, anchor: 'ground', y: 0, wounds: ['belly', 'throat'] });
        if (!cars.length) B.add('gloss', box(0.06, 0.8, 1.1), m(1.4, 0.75, 0.9, 0, -1.0, 0), col(cc));
      }
      blood(...[F.p(1.2, 0, 1.4).x, F.p(1.2, 0, 1.4).z], 2.0, 1, R() * 6, v.garage ? 0.015 : 0);
    }
  }

  // ---------- writing on the walls, hand prints, sprays ----------
  // wall decals go on the wallpaper near each corpse-filled room: a few sprays and smears per room
  for (const s of papers) if (R() < 0.35) {
    const u = s.a0 + 0.6 + R() * (s.a1 - s.a0 - 1.2), y = 0.6 + R() * 1.4, pnt = s.alongX ? V(u, y, s.line + s.off * 1.02) : V(s.line + s.off * 1.02, y, u);
    if ((M.xopen || []).some(o => Math.hypot(o.x - pnt.x, o.z - pnt.z) < o.w / 2 + 0.6)) continue;
    if (R() < 0.6) wblood(pnt, s.yaw, 0.7 + R() * 0.9, R() < 0.5 ? 2 : 3, R() * 6); else print(pnt, s.yaw, 0.32, R.int(0, 2), (R() - 0.5) * 0.6);
  }

  flush();

  // keep every floor decal on its own floor: inside a room it never reaches through a wall; outside it never runs under a
  // house (the room floors sit just above the snow); on a table it stays on the cloth (those are placed in 'dinner')
  function placeDecals(list) {
    const wetF = [], soakF = [], rooms = [], houses = M.xhouses || [];
    for (const h of houses) for (const r of h.rooms) rooms.push(r);
    const K = 0.48; // (how far a decal's content reaches from its centre, as a part of its size)
    for (const d of list) {
      if (d.y > 0.5) { soakF.push(d); continue; } // (on a tablecloth)
      const r = rooms.find(r => d.x > r.x0 && d.x < r.x1 && d.z > r.z0 && d.z < r.z1);
      if (r) {
        const m = T + 0.04;
        d.x = Math.min(r.x1 - m - 0.12, Math.max(r.x0 + m + 0.12, d.x)); d.z = Math.min(r.z1 - m - 0.12, Math.max(r.z0 + m + 0.12, d.z));
        const lim = Math.min(d.x - r.x0, r.x1 - d.x, d.z - r.z0, r.z1 - d.z) - m;
        d.s = Math.min(d.s, lim / K); if (d.s < 0.2) continue;
        wetF.push(d); continue;
      }
      // outside: shrink it away from any house it would reach under
      let s = d.s;
      for (const h of houses) {
        const dx = Math.max(h.x0 - T - d.x, 0, d.x - h.x1 - T), dz = Math.max(h.z0 - T - d.z, 0, d.z - h.z1 - T);
        if (dx === 0 && dz === 0) { s = 0; break; }
        s = Math.min(s, Math.max(dx, dz) / K);
      }
      if (s < 0.35) continue;
      d.s = s; soakF.push(d);
    }
    return { wetF, soakF };
  }

  function flush() {
    const CHUNK = /^(h:|gore|guts|organ|bone|gloss|satin|matte|metal|cloth|leather|skin)/, near = [], carMeshes = [];
    const std = (o = {}) => lite ? new THREE.MeshLambertMaterial({ vertexColors: true, map: o.map || null, side: o.side || THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1 })
      : new THREE.MeshStandardMaterial({ vertexColors: true, map: o.map || null, normalMap: o.normalMap || null, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, side: o.side || THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1, emissive: o.emissive ?? 0x000000, depthWrite: o.depthWrite ?? true });
    const T2 = n => tex(n), wp = [0, 1, 2].map(wallpaper);
    const MATS = {
      matte: () => std({ rough: 0.92 }), satin: () => std({ rough: 0.55 }), gloss: () => std({ rough: 0.16 }), metal: () => std({ rough: 0.35, metal: 0.8 }),
      emit: () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      wood: () => std({ map: T2('wood').map, rough: 0.75 }), floor: () => std({ map: T2('boards').map, normalMap: T2('boards').normalMap, rough: 0.7 }), concrete: () => std({ map: T2('stone').map, rough: 0.9 }),
      stone: () => std({ map: T2('stone').map, normalMap: T2('stone').normalMap, rough: 0.9 }), brick: () => std({ map: T2('brick').map, normalMap: T2('brick').normalMap, rough: 0.92 }), bark: () => std({ map: T2('bark').map, rough: 1 }),
      cloth: () => std({ map: T2('cloth').map, rough: 0.95 }), cloth2: () => std({ map: T2('cloth').map, rough: 0.95, side: THREE.DoubleSide }), skin: () => std({ map: T2('skin').map, rough: 0.62 }), leather: () => std({ map: T2('leather').map, rough: 0.6 }),
      snow: () => std({ map: T2('snow').map, normalMap: T2('snow').normalMap, rough: 0.8 }), needles: () => std({ map: T2('foliage').map, rough: 0.95 }), shingle: () => std({ map: T2('boards').map, rough: 0.9 }),
      plaster: () => std({ rough: 0.95 }), porcelain: () => std({ rough: 0.2 }), rug: () => std({ map: rugTex(), rough: 1 }), road: () => std({ map: roadTex(), rough: 0.62 }),
      glass: () => std({ rough: 0.05, metal: 0.3, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), ice: () => std({ rough: 0.05, transparent: true, opacity: 0.75 }),
      gore: () => std({ rough: 0.2, emissive: 0x120000 }), guts: () => std({ rough: 0.28, emissive: 0x100000 }), organ: () => std({ rough: 0.22, emissive: 0x100000 }), bone: () => std({ rough: 0.6 }),
      paper0: () => std({ map: wp[0], rough: 0.9 }), paper1: () => std({ map: wp[1], rough: 0.9 }), paper2: () => std({ map: wp[2], rough: 0.9 }),
    };
    for (const k in B.g) {
      const list0 = B.g[k]; if (!list0.length) continue;
      // 1.9.0: the dead and what's left of them, the furniture's small parts: one mesh per 20 m square, drawn only when it's near and in view
      const chunky = CHUNK.test(k), sq = new Map(); if (chunky) for (const it of list0) { if (!it.at) { const g = it.geo; if (!g.boundingSphere) g.computeBoundingSphere(); it.at = g.boundingSphere.center.clone().applyMatrix4(it.matrix); } const q = Math.floor(it.at.x / 20) + ',' + Math.floor(it.at.z / 20); if (!sq.has(q)) sq.set(q, []); sq.get(q).push(it); }
      for (const list of chunky ? sq.values() : [list0]) {
      const material = k.startsWith('w:') ? wallMat(k.slice(2)) : k.startsWith('h:') ? Object.assign(BODY_MATS[k].clone(), { vertexColors: true, onBeforeCompile: () => {} }) : (MATS[k] || MATS.satin)();
      if (k.startsWith('w:')) { material.vertexColors = true; material.needsUpdate = true; }
      const geo = mergeGeos(list), mesh = new THREE.Mesh(geo, material); mesh.name = 'x:' + k;
      mesh.castShadow = !['emit', 'glass', 'road', 'floor', 'rug', 'plaster', 'ice', 'concrete'].includes(k) && !k.startsWith('paper'); mesh.receiveShadow = k !== 'emit';
      if (k === 'glass' || k === 'ice') mesh.renderOrder = 2;
      scene.add(mesh); if (chunky) { const b = geo.boundingSphere; near.push({ m: mesh, x: b.center.x, z: b.center.z, r: b.radius }); }
      }
    }
    // 1.9.0: the parked cars: the real model, every car of a kind in one draw per material, snow lying on them outside
    for (const snow of [true, false]) {
      const list = cars.filter(c => c.snow === snow); if (!list.length) continue;
      const by = new Map(), P = list[0].proto; P.updateMatrixWorld(true); P.traverse(o => { if (o.isMesh && o.visible) { const mt = Array.isArray(o.material) ? o.material[0] : o.material; if (!by.has(mt)) by.set(mt, []); by.get(mt).push({ geo: o.geometry, matrix: o.matrixWorld.clone(), color: new THREE.Color(1, 1, 1) }); } });
      for (const [mt, items] of by) {
        let mm = lite ? new THREE.MeshLambertMaterial({ map: mt.map, color: mt.color, transparent: mt.transparent, opacity: mt.opacity, side: mt.side }) : mt.clone(); if (snow) snowTop(mm);
        const im = new THREE.InstancedMesh(mergeGeos(items), mm, list.length); list.forEach((c, i) => { im.setMatrixAt(i, c.m); im.setColorAt(i, new THREE.Color(c.c)); });
        im.castShadow = !mt.transparent; im.receiveShadow = true; im.name = 'x:car'; im.computeBoundingSphere(); im.frustumCulled = false; scene.add(im); carMeshes.push({ im, list });
      }
    }
    // the stall signs
    for (const sgn of signs) { const sm = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), lite ? new THREE.MeshLambertMaterial({ map: signTex(sgn.text) }) : new THREE.MeshStandardMaterial({ map: signTex(sgn.text), roughness: 0.8 })); sm.applyMatrix4(sgn.m); scene.add(sm); }
    // blood: floor and snow decals in one mesh (the shared atlas), wall decals in another, prints and writing
    const quads = (list, up) => {
      const items = [];
      for (const d of list) {
        const g = new THREE.PlaneGeometry(1, 1), uv = g.attributes.uv, cu = d.cell % 2 * 0.5, cv = d.cell < 2 ? 0.5 : 0;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, cu + uv.getX(i) * 0.5, cv + uv.getY(i) * 0.5);
        const mm = up ? new THREE.Matrix4().compose(V(d.x, d.y, d.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, d.rot, 0, 'YXZ')), V(d.s, d.s, 1))
          : new THREE.Matrix4().compose(d.p.clone().add(V(Math.sin(d.yaw), 0, Math.cos(d.yaw)).multiplyScalar(0.012)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, d.yaw, d.rot, 'YXZ')), V(d.s, d.s, 1));
        items.push({ geo: g, matrix: mm, color: new THREE.Color(0.85 + R() * 0.15, 0.85 + R() * 0.15, 0.85 + R() * 0.15) });
      }
      return items.length ? mergeGeos(items) : null;
    };
    const ba = tex('bloodatlas'), wet = ba, soaked = { map: ba.map.userData.snow() }; // (baked: painting them took phones a second or more)
    const decalMat = (map, o = {}) => lite ? new THREE.MeshLambertMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, emissive: 0x0a0000 })
      : new THREE.MeshStandardMaterial({ map, normalMap: o.normalMap || null, vertexColors: true, transparent: true, depthWrite: false, roughness: o.rough ?? 0.14, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, emissive: 0x080000 });
    // where each one lands: wet on floors, boards and walls; soaked into the snow and the tablecloths
    const { wetF, soakF } = placeDecals(decals);
    const fl = quads(wetF, true); if (fl) { const d = new THREE.Mesh(fl, decalMat(wet.map, { normalMap: wet.normalMap, rough: 0.12 })); d.renderOrder = 1; d.receiveShadow = true; scene.add(d); }
    const sk = quads(soakF, true); if (sk) { const d = new THREE.Mesh(sk, decalMat(soaked.map, { rough: 0.7 })); d.renderOrder = 1; d.receiveShadow = true; scene.add(d); }
    for (const d of wallDecals) if (d.cell === 2 || d.cell === 0) d.rot = (R() - 0.5) * 0.35; // (the runs go down the wall)
    const wl = quads(wallDecals, false); if (wl) { const d = new THREE.Mesh(wl, decalMat(wet.map, { normalMap: wet.normalMap, rough: 0.16 })); d.renderOrder = 1; scene.add(d); }
    const pt = quads(prints, false); if (pt) { const d = new THREE.Mesh(pt, decalMat(printTex())); d.renderOrder = 1; scene.add(d); }
    if (msgs.length) {
      const items = msgs.map(mg => { const g = new THREE.PlaneGeometry(mg.w, mg.w * 0.25), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (mg.i + 1 - uv.getY(i)) / 5); return { geo: g, matrix: new THREE.Matrix4().compose(mg.p.clone().add(V(Math.sin(mg.yaw), 0, Math.cos(mg.yaw)).multiplyScalar(0.015)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, mg.yaw, 0)), V(1, 1, 1)), color: new THREE.Color(1, 1, 1) }; });
      const d = new THREE.Mesh(mergeGeos(items), decalMat(msgTex())); d.renderOrder = 1; scene.add(d);
    }
    // what the camera and the snow test against: roofs, ceilings, chimneys (never drawn)
    if (proxy.length) { const pm = new THREE.Mesh(mergeGeos(proxy), new THREE.MeshBasicMaterial({ visible: false })); pm.updateMatrixWorld(true); W.glb = pm; }
    W.fx.xmas = { lights, near, carMeshes, reach: lite ? 24 : 48 };
  }
}

// the lights of the houses: candles and fires flicker, a few lamps stutter, the tree lights breathe
export function updateXmas(X, t, dk, eye) {
  if (eye && t - (X.cullT || -1) > 0.3) {
    X.cullT = t; const cm = new THREE.Matrix4(), cc = new THREE.Color();
    for (const n of X.near) n.m.visible = Math.hypot(n.x - eye.x, n.z - eye.z) - n.r < X.reach;
    for (const c of X.carMeshes) { // the nearest cars first, the rest not drawn at all
      const L = c.list.filter(q => Math.hypot(q.m.elements[12] - eye.x, q.m.elements[14] - eye.z) < X.reach * 1.5); c.im.count = L.length; c.im.visible = L.length > 0;
      const key = L.map(q => c.list.indexOf(q)).join(); if (key !== c.key) { c.key = key; L.forEach((q, i) => { c.im.setMatrixAt(i, q.m); c.im.setColorAt(i, cc.set(q.c)); }); c.im.instanceMatrix.needsUpdate = true; if (c.im.instanceColor) c.im.instanceColor.needsUpdate = true; }
    }
  }
  for (const o of X.lights) {
    let k = 1;
    if (o.kind === 'fire') k = 0.75 + Math.sin(t * 9 + o.ph) * 0.12 + Math.sin(t * 23 + o.ph * 2) * 0.1;
    else if (o.kind === 'candle') k = 0.85 + Math.sin(t * 11 + o.ph) * 0.08 + Math.sin(t * 29 + o.ph) * 0.06;
    else if (o.kind === 'flicker') k = Math.sin(t * 17 + o.ph) > 0.93 || Math.sin(t * 3.1 + o.ph) > 0.97 ? 0.15 : 1;
    else if (o.kind === 'tree') k = 0.8 + Math.sin(t * 1.6 + o.ph) * 0.2;
    o.L.intensity = o.base * k * (1 - dk * 0.9);
  }
}
