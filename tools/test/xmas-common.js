// 1.8.0: shared painting for the Christmas art (lsxmas-page.js loading screens, the Cup banner / devlog / thumbnail / video,
// icons): a snowy night drawn on a 2D canvas: sky, aurora, moon, snowy hills and pines, Granny's house with Christmas lights,
// a decorated tree, a frozen lake, a graveyard, falling snow; plus the trophy and the logos.
export const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
export const mkRnd = seed => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

export function sky(x, W, horizon, aurora = true) {
  const g = x.createLinearGradient(0, 0, 0, horizon);
  g.addColorStop(0, '#02050f'); g.addColorStop(0.45, '#0a1530'); g.addColorStop(0.8, '#1b2f55'); g.addColorStop(1, '#3a5584');
  x.fillStyle = g; x.fillRect(0, 0, W, horizon + 2);
  if (aurora) {
    x.save(); x.globalCompositeOperation = 'screen';
    for (let k = 0; k < 3; k++) {
      const y0 = horizon * (0.18 + k * 0.09), a = x.createLinearGradient(0, y0 - 120, 0, y0 + 160);
      a.addColorStop(0, 'rgba(60,255,170,0)'); a.addColorStop(0.45, `rgba(60,230,170,${0.13 - k * 0.03})`); a.addColorStop(0.7, `rgba(90,140,255,${0.1 - k * 0.02})`); a.addColorStop(1, 'rgba(90,140,255,0)');
      x.fillStyle = a; x.beginPath(); x.moveTo(0, y0 + 80);
      for (let i = 0; i <= 24; i++) { const px = i / 24 * W; x.lineTo(px, y0 + Math.sin(i * 0.7 + k * 2) * 50 - 90 + Math.sin(i * 0.23 + k) * 40); }
      for (let i = 24; i >= 0; i--) { const px = i / 24 * W; x.lineTo(px, y0 + Math.sin(i * 0.7 + k * 2) * 50 + 110 + Math.sin(i * 0.31) * 30); }
      x.fill();
    }
    x.restore();
  }
}
export function stars(x, W, horizon, n = 260, seed = 3) {
  const r = mkRnd(seed);
  for (let i = 0; i < n; i++) { const px = r() * W, py = r() * horizon * 0.85, s = r() < 0.08 ? 2.2 : 1 + r() * 0.6; x.fillStyle = `rgba(220,232,255,${0.35 + r() * 0.6})`; x.beginPath(); x.arc(px, py, s, 0, 7); x.fill(); }
}
export function moon(x, cx, cy, r) {
  const g = x.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 5); g.addColorStop(0, 'rgba(200,220,255,.45)'); g.addColorStop(0.3, 'rgba(140,170,230,.14)'); g.addColorStop(1, 'rgba(120,150,220,0)');
  x.fillStyle = g; x.fillRect(cx - r * 6, cy - r * 6, r * 12, r * 12);
  const d = x.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r); d.addColorStop(0, '#ffffff'); d.addColorStop(0.7, '#e4ecf8'); d.addColorStop(1, '#bccadf');
  x.fillStyle = d; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  x.fillStyle = 'rgba(150,165,195,.25)'; for (const [a, b, c] of [[-0.3, -0.2, 0.18], [0.25, 0.1, 0.12], [-0.05, 0.35, 0.1], [0.35, -0.35, 0.08]]) { x.beginPath(); x.arc(cx + a * r, cy + b * r, c * r, 0, 7); x.fill(); }
}
export function hills(x, W, base, color, amp, seed, snowTop = null) {
  const r = mkRnd(seed), pts = [];
  for (let i = 0; i <= 16; i++) pts.push([i / 16 * W, base - amp * (0.4 + r() * 0.6)]);
  x.fillStyle = color; x.beginPath(); x.moveTo(0, base + 400);
  x.lineTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i]; x.quadraticCurveTo(a, b, (a + c) / 2, (b + d) / 2); }
  x.lineTo(W, base + 400); x.fill();
  if (snowTop) { x.strokeStyle = snowTop; x.lineWidth = 3; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i]; x.quadraticCurveTo(a, b, (a + c) / 2, (b + d) / 2); } x.stroke(); }
}
// a pine: layered tiers, snow lying on each tier
export function pine(x, cx, foot, h, color = '#0b1424', snow = '#dfe8f5', snowK = 1) {
  const w = h * 0.42;
  x.fillStyle = color; x.fillRect(cx - h * 0.025, foot - h * 0.14, h * 0.05, h * 0.14);
  for (let k = 0; k < 5; k++) {
    const t0 = 0.14 + k * 0.17, ty = foot - h * t0, top = foot - h * Math.min(1, t0 + 0.34), ww = w * (1 - k * 0.17);
    x.fillStyle = color; x.beginPath(); x.moveTo(cx, top); x.lineTo(cx + ww, ty); x.quadraticCurveTo(cx, ty - h * 0.05, cx - ww, ty); x.closePath(); x.fill();
    if (snowK > 0) {
      x.fillStyle = snow; x.globalAlpha = 0.9 * snowK; x.beginPath(); x.moveTo(cx, top); x.lineTo(cx + ww * 0.55, top + (ty - top) * 0.55); x.quadraticCurveTo(cx + ww * 0.2, top + (ty - top) * 0.45, cx, top + (ty - top) * 0.62);
      x.quadraticCurveTo(cx - ww * 0.25, top + (ty - top) * 0.5, cx - ww * 0.5, top + (ty - top) * 0.52); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(cx - ww, ty); x.quadraticCurveTo(cx, ty - h * 0.06, cx + ww, ty); x.quadraticCurveTo(cx, ty - h * 0.025, cx - ww, ty); x.fill(); x.globalAlpha = 1;
    }
  }
}
export function forest(x, W, base, n, hMin, hMax, color, snow, seed, snowK = 1, skip = null) {
  const r = mkRnd(seed), L = [];
  for (let i = 0; i < n; i++) L.push([r() * W, hMin + r() * (hMax - hMin)]);
  L.sort((a, b) => a[1] - b[1]);
  for (const [px, h] of L) { if (skip && skip(px)) continue; pine(x, px, base + r() * 10, h, color, snow, snowK); }
}
// Granny's house: two storeys, gable roof with snow, porch, lit windows, a wreath, string lights along the eaves
export function house(x, cx, base, s, t = 0) {
  const w = 420 * s, h = 250 * s, rh = 150 * s, L = cx - w / 2;
  x.fillStyle = '#121a2c'; x.fillRect(L, base - h, w, h);
  x.fillStyle = '#0d1322'; x.fillRect(L + w * 0.68, base - h - rh * 0.75, 30 * s, rh * 0.6); // chimney
  x.fillStyle = '#0f1626'; x.beginPath(); x.moveTo(L - 24 * s, base - h); x.lineTo(cx, base - h - rh); x.lineTo(L + w + 24 * s, base - h); x.fill();
  // snow on the roof and the chimney
  x.fillStyle = '#e4ecf7'; x.beginPath(); x.moveTo(L - 28 * s, base - h + 2); x.lineTo(cx, base - h - rh - 6 * s); x.lineTo(L + w + 28 * s, base - h + 2); x.lineTo(L + w + 10 * s, base - h + 12 * s); x.lineTo(cx, base - h - rh + 16 * s); x.lineTo(L - 10 * s, base - h + 12 * s); x.fill();
  x.fillRect(L + w * 0.68 - 3 * s, base - h - rh * 0.75 - 8 * s, 36 * s, 10 * s);
  // chimney smoke
  x.save(); x.filter = `blur(${10 * s}px)`; for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(170,185,210,${0.16 - i * 0.022})`; x.beginPath(); x.arc(L + w * 0.68 + 15 * s + Math.sin(i * 1.3) * 18 * s + i * 10 * s, base - h - rh * 0.8 - i * 34 * s, (16 + i * 9) * s, 0, 7); x.fill(); } x.restore();
  // windows: warm light with a glow
  const win = (wx, wy, ww, wh, lit) => {
    if (lit) { const g = x.createRadialGradient(wx + ww / 2, wy + wh / 2, 2, wx + ww / 2, wy + wh / 2, ww * 2.4); g.addColorStop(0, 'rgba(255,190,100,.45)'); g.addColorStop(1, 'rgba(255,160,80,0)'); x.fillStyle = g; x.fillRect(wx - ww * 2, wy - wh * 2, ww * 5, wh * 5); }
    x.fillStyle = lit ? '#ffc66e' : '#1c2740'; x.fillRect(wx, wy, ww, wh);
    x.fillStyle = '#0c1220'; x.fillRect(wx + ww / 2 - 2 * s, wy, 4 * s, wh); x.fillRect(wx, wy + wh / 2 - 2 * s, ww, 4 * s);
    x.fillStyle = '#e8eef8'; x.fillRect(wx - 4 * s, wy + wh, ww + 8 * s, 6 * s); // snow on the sill
  };
  win(L + w * 0.1, base - h * 0.85, 52 * s, 60 * s, true); win(L + w * 0.42, base - h * 0.85, 52 * s, 60 * s, false); win(L + w * 0.75, base - h * 0.85, 52 * s, 60 * s, true);
  win(L + w * 0.1, base - h * 0.42, 60 * s, 70 * s, true); win(L + w * 0.75, base - h * 0.42, 60 * s, 70 * s, true);
  win(cx - 18 * s, base - h - rh * 0.55, 36 * s, 40 * s, true);
  // door + wreath
  x.fillStyle = '#2a1a14'; x.fillRect(L + w * 0.43, base - 110 * s, 62 * s, 110 * s);
  x.strokeStyle = '#1f6a34'; x.lineWidth = 10 * s; x.beginPath(); x.arc(L + w * 0.43 + 31 * s, base - 74 * s, 16 * s, 0, 7); x.stroke();
  x.fillStyle = '#d4232b'; x.beginPath(); x.arc(L + w * 0.43 + 31 * s, base - 58 * s, 5 * s, 0, 7); x.fill();
  // porch roof + posts
  x.fillStyle = '#0e1524'; x.fillRect(L + w * 0.3, base - 130 * s, w * 0.4, 14 * s); x.fillRect(L + w * 0.31, base - 120 * s, 8 * s, 120 * s); x.fillRect(L + w * 0.68, base - 120 * s, 8 * s, 120 * s);
  x.fillStyle = '#e4ecf7'; x.fillRect(L + w * 0.29, base - 136 * s, w * 0.42, 7 * s);
  // the lights along the eaves (sagging)
  lightString(x, L - 20 * s, base - h + 10 * s, cx, base - h - rh + 22 * s, 9, s, 0);
  lightString(x, cx, base - h - rh + 22 * s, L + w + 20 * s, base - h + 10 * s, 9, s, 1);
  lightString(x, L + w * 0.3, base - 118 * s, L + w * 0.7, base - 118 * s, 7, s, 2);
}
const BULB = ['#ff3a2a', '#ffc24a', '#48e06a', '#5aa8ff'];
export function lightString(x, x0, y0, x1, y1, n, s = 1, off = 0, sag = 14) {
  x.strokeStyle = '#05070c'; x.lineWidth = 2 * s; x.beginPath();
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; x.moveTo(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a); x.quadraticCurveTo(x0 + (x1 - x0) * (a + b) / 2, y0 + (y1 - y0) * (a + b) / 2 + sag * s, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b); }
  x.stroke();
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n, bx = x0 + (x1 - x0) * a, by = y0 + (y1 - y0) * a + sag * s * 0.55, c = BULB[(i + off) % 4];
    x.save(); x.shadowColor = c; x.shadowBlur = 16 * s; x.fillStyle = c; x.beginPath(); x.ellipse(bx, by + 5 * s, 4 * s, 7 * s, 0, 0, 7); x.fill(); x.restore();
    x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(bx - 1 * s, by + 3 * s, 1.4 * s, 0, 7); x.fill();
  }
}
// a decorated Christmas tree with lights, baubles, a star and presents
export function xtree(x, cx, base, h, seed = 5) {
  const r = mkRnd(seed);
  const gl = x.createRadialGradient(cx, base - h * 0.45, 10, cx, base - h * 0.45, h * 0.9); gl.addColorStop(0, 'rgba(255,200,120,.28)'); gl.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = gl; x.fillRect(cx - h, base - h * 1.4, h * 2, h * 1.5);
  pine(x, cx, base, h, '#0f2a1c', '#e6eef8', 0.8);
  for (let i = 0; i < 70; i++) {
    const f = r(), y = base - h * (0.16 + f * 0.74), half = h * 0.4 * (1 - f * 0.9) * (0.2 + r() * 0.75), px = cx + (r() < 0.5 ? -1 : 1) * half, c = BULB[i % 4];
    x.save(); x.shadowColor = c; x.shadowBlur = 14; x.fillStyle = c; x.beginPath(); x.arc(px, y, 3.4 + r() * 1.6, 0, 7); x.fill(); x.restore();
  }
  for (let i = 0; i < 16; i++) { const f = r(), y = base - h * (0.18 + f * 0.65), half = h * 0.36 * (1 - f * 0.9) * r(), px = cx + (r() < 0.5 ? -1 : 1) * half; x.fillStyle = ['#c8161c', '#e8b040', '#2a6ad0'][i % 3]; x.beginPath(); x.arc(px, y, 7, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.arc(px - 2, y - 2, 2, 0, 7); x.fill(); }
  star(x, cx, base - h * 1.01, h * 0.07);
  const wrap = [['#b3201e', '#f0d070'], ['#1e6a3a', '#e8e0d0'], ['#2a4a9a', '#e8c050'], ['#8a1a5a', '#f0f0f0']];
  wrap.forEach(([c, rb], i) => { const w = h * (0.1 + (i % 2) * 0.04), hh = w * 0.75, px = cx - h * 0.32 + i * h * 0.17; x.fillStyle = c; x.fillRect(px, base - hh, w, hh); x.fillStyle = rb; x.fillRect(px + w / 2 - 3, base - hh, 6, hh); x.fillRect(px, base - hh * 0.6, w, 5); x.fillStyle = 'rgba(230,238,250,.85)'; x.fillRect(px - 2, base - hh - 3, w + 4, 5); });
}
export function star(x, cx, cy, r, color = '#ffd56a') {
  x.save(); x.shadowColor = color; x.shadowBlur = r * 2.2; x.fillStyle = color; x.beginPath();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.42 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  x.fill(); x.restore();
}
export function graves(x, W, base, seed, side) {
  const r = mkRnd(seed);
  for (let i = 0; i < 9; i++) {
    const px = side === 'l' ? 60 + r() * W * 0.45 : W * 0.5 + r() * W * 0.45, s = 0.6 + r() * 0.7, y = base + r() * 60;
    const sg = x.createLinearGradient(px - 26 * s, 0, px + 26 * s, 0); sg.addColorStop(0, '#46546e'); sg.addColorStop(1, '#232d42');
    x.fillStyle = sg; x.beginPath(); x.moveTo(px - 26 * s, y); x.lineTo(px - 26 * s, y - 60 * s); x.arc(px, y - 60 * s, 26 * s, Math.PI, 0); x.lineTo(px + 26 * s, y); x.fill();
    x.fillStyle = 'rgba(10,14,24,.55)'; x.fillRect(px - 10 * s, y - 62 * s, 20 * s, 4 * s); x.fillRect(px - 2 * s, y - 72 * s, 4 * s, 22 * s); // a cross cut in the stone
    x.fillStyle = '#e8eef8'; x.beginPath(); x.arc(px, y - 60 * s, 28 * s, Math.PI * 1.08, Math.PI * 1.92); x.arc(px, y - 52 * s, 25 * s, Math.PI * 1.85, Math.PI * 1.15, true); x.fill();
    x.fillStyle = 'rgba(230,238,250,.9)'; x.beginPath(); x.ellipse(px, y + 2, 40 * s, 8 * s, 0, 0, 7); x.fill();
  }
  // iron fence
  x.strokeStyle = '#0a0f1a'; x.lineWidth = 4; const f0 = side === 'l' ? 0 : W * 0.48, f1 = side === 'l' ? W * 0.52 : W;
  x.beginPath(); x.moveTo(f0, base - 30); x.lineTo(f1, base - 30); x.moveTo(f0, base - 80); x.lineTo(f1, base - 80); x.stroke();
  for (let px = f0; px < f1; px += 26) { x.beginPath(); x.moveTo(px, base + 10); x.lineTo(px, base - 100); x.stroke(); x.fillStyle = '#0a0f1a'; x.beginPath(); x.moveTo(px - 5, base - 100); x.lineTo(px, base - 112); x.lineTo(px + 5, base - 100); x.fill(); }
}
export function lake(x, W, top, bottom) {
  const g = x.createLinearGradient(0, top, 0, bottom); g.addColorStop(0, '#5d7aa8'); g.addColorStop(0.4, '#2c4370'); g.addColorStop(1, '#121e3a');
  x.fillStyle = g; x.fillRect(0, top, W, bottom - top);
  x.strokeStyle = 'rgba(220,235,255,.25)'; x.lineWidth = 2; const r = mkRnd(9);
  for (let i = 0; i < 26; i++) { const y = top + 6 + r() * (bottom - top - 10), px = r() * W, w = 60 + r() * 260; x.beginPath(); x.moveTo(px, y); x.lineTo(px + w, y + (r() - 0.5) * 6); x.stroke(); }
}
export function lantern(x, cx, base, h) {
  x.fillStyle = '#0a0e18'; x.fillRect(cx - 4, base - h, 8, h); x.fillRect(cx - 20, base - h - 6, 40, 8);
  const g = x.createRadialGradient(cx, base - h + 30, 4, cx, base - h + 30, 220); g.addColorStop(0, 'rgba(255,200,120,.55)'); g.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = g; x.fillRect(cx - 240, base - h - 200, 480, 480);
  x.fillStyle = '#ffd590'; x.fillRect(cx - 12, base - h + 4, 24, 30); x.fillStyle = '#e4ecf7'; x.fillRect(cx - 22, base - h - 10, 44, 6);
}
export function ground(x, W, H, top, seed = 4) {
  const g = x.createLinearGradient(0, top, 0, H); g.addColorStop(0, '#9fb3d2'); g.addColorStop(0.25, '#c6d4e8'); g.addColorStop(1, '#7e93b6');
  x.fillStyle = g; x.beginPath(); x.moveTo(0, top + 20); for (let i = 0; i <= 10; i++) x.lineTo(i * W / 10, top + Math.sin(i * 1.3 + seed) * 14); x.lineTo(W, H); x.lineTo(0, H); x.fill();
  // soft drifts + sparkle
  const r = mkRnd(seed);
  for (let i = 0; i < 10; i++) { const cx = r() * W, cy = top + 40 + r() * (H - top), rw = 160 + r() * 360; const d = x.createRadialGradient(cx, cy, 10, cx, cy, rw); d.addColorStop(0, 'rgba(240,246,255,.35)'); d.addColorStop(1, 'rgba(240,246,255,0)'); x.fillStyle = d; x.beginPath(); x.ellipse(cx, cy, rw, rw * 0.22, 0, 0, 7); x.fill(); }
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; x.fillRect(r() * W, top + 10 + r() * (H - top), 1.5, 1.5); }
}
// falling snow: flakes of three sizes; big soft ones in front
export function snowfall(x, W, H, n, seed, { min = 1.2, max = 3.2, alpha = 0.85, blur = 0, t = 0, speed = 120, wind = 30 } = {}) {
  const r = mkRnd(seed);
  x.save(); if (blur) x.filter = `blur(${blur}px)`;
  for (let i = 0; i < n; i++) {
    const s = min + r() * (max - min), sp = speed * (0.6 + s / max * 0.6);
    const px = ((r() * W + t * wind + Math.sin(t * 0.8 + i) * 12) % W + W) % W, py = ((r() * H + t * sp) % H + H) % H;
    x.fillStyle = `rgba(250,252,255,${alpha * (0.5 + r() * 0.5)})`; x.beginPath(); x.arc(px, py, s, 0, 7); x.fill();
  }
  x.restore();
}
// the gold trophy (same drawing as the game's CSS icon), centred on cx, h tall
export const TROPHY = new Path2D('M18 6h28v4h9v6c0 8-6 14-13 15-2 5-5 8-8 9v7h7v5H23v-5h7v-7c-3-1-6-4-8-9-7-1-13-7-13-15v-6h9zm0 9h-5v1c0 4 3 8 6 9-1-3-1-6-1-10zm28 0c0 4 0 7-1 10 3-1 6-5 6-9v-1z');
export function trophy(x, cx, cy, h) {
  const k = h / 64; x.save(); x.translate(cx - 32 * k, cy - 32 * k); x.scale(k, k);
  const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, '#8a5a12'); g.addColorStop(0.35, '#ffe08a'); g.addColorStop(0.55, '#f2b632'); g.addColorStop(1, '#7a4a0c');
  x.shadowColor = 'rgba(255,200,80,.8)'; x.shadowBlur = 18; x.fillStyle = g; x.fill(TROPHY); x.shadowBlur = 0;
  x.fillStyle = 'rgba(255,246,208,.9)'; x.beginPath(); const sp = [[32, 12], [34.4, 17], [39.8, 17.6], [35.8, 21.3], [36.9, 26.7], [32, 23.9], [27.1, 26.7], [28.2, 21.3], [24.2, 17.6], [29.6, 17]]; sp.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.fill();
  x.fillStyle = '#2a160a'; x.fillRect(19, 52, 26, 9); x.fillStyle = '#f2b632'; x.fillRect(23, 55, 18, 3);
  x.restore();
}
// GRANNY × DBD logos centred on cx (h = the Granny logo's height), with an optional Santa hat on the G
export function logoRow(x, granny, dbd, cx, y, h, { glow = 'rgba(150,190,255,.6)', hat = true, xColor = '#ff4b45' } = {}) {
  const gw = h * granny.width / granny.height, dh = h * 0.66, dw = dh * dbd.width / dbd.height, gap = h * 0.16;
  x.save(); x.font = `${Math.round(h * 0.6)}px "IM Fell English SC"`; x.textBaseline = 'middle'; const xw = x.measureText('×').width;
  const x0 = cx - (gw + gap + xw + gap + dw) / 2;
  x.shadowColor = glow; x.shadowBlur = h * 0.25;
  x.drawImage(granny, x0, y, gw, h);
  x.fillStyle = xColor; x.fillText('×', x0 + gw + gap, y + h * 0.5);
  x.drawImage(dbd, x0 + gw + gap + xw + gap, y + (h - dh) / 2, dw, dh);
  x.restore();
  if (hat) santaHat(x, x0 + gw * 0.04, y - h * 0.08, h * 0.62, -0.28);
  return { x0, w: gw + gap + xw + gap + dw };
}
export function santaHat(x, cx, cy, w, rot = 0) {
  const k = w / 100; x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(k, k); x.translate(-48, -40);
  x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 8; x.shadowOffsetY = 3;
  const g = x.createLinearGradient(0, 0, 100, 80); g.addColorStop(0, '#ff4a3a'); g.addColorStop(0.6, '#c8161c'); g.addColorStop(1, '#7a0a10');
  x.fillStyle = g; x.fill(new Path2D('M14 62 C22 30 44 10 70 8 C84 8 92 20 90 34 C86 26 80 22 72 24 C66 36 70 52 76 62 Z'));
  x.fillStyle = '#f4f6fa'; x.fill(new Path2D('M8 58 C30 50 62 50 84 58 C86 64 84 72 80 76 C58 68 32 68 10 74 C6 70 6 63 8 58 Z')); x.beginPath(); x.arc(88, 38, 9, 0, 7); x.fill();
  x.restore();
}
// candy-cane stripe band
export function candy(x, x0, y0, w, h, step = 18) {
  x.save(); x.beginPath(); x.rect(x0, y0, w, h); x.clip();
  x.fillStyle = '#f4f6fa'; x.fillRect(x0, y0, w, h); x.fillStyle = '#d4232b';
  for (let px = x0 - h; px < x0 + w + h; px += step * 2) { x.beginPath(); x.moveTo(px, y0 + h); x.lineTo(px + step, y0 + h); x.lineTo(px + step + h, y0); x.lineTo(px + h, y0); x.fill(); }
  x.restore();
}
// a whole backdrop by kind; side = where the character stands ('l' / 'r'), the set piece goes on the other side
export function backdrop(x, W, H, kind, side = 'r', t = 0) {
  const horizon = H * 0.62, far = side === 'r' ? 0.27 : 0.73;
  sky(x, W, horizon, kind !== 'house'); stars(x, W, horizon, 240, 3 + kind.length);
  moon(x, W * (side === 'r' ? 0.62 : 0.38), H * 0.16, 52);
  hills(x, W, horizon - 10, '#22355a', 110, 11, 'rgba(200,220,255,.35)');
  forest(x, W, horizon + 6, 90, 70, 170, '#101a30', '#9fb4d4', 21, 0.8);
  hills(x, W, horizon + 50, '#7d92b6', 40, 13);
  if (kind === 'lake') { lake(x, W, horizon + 30, H * 0.82); ground(x, W, H, H * 0.8, 6); }
  else ground(x, W, H, horizon + 40, 4 + kind.length);
  if (kind === 'house') { house(x, W * far, horizon + 130, 1.35, t); forest(x, W, horizon + 150, 8, 260, 420, '#0b1424', '#dfe8f5', 31, 1, px => Math.abs(px - W * far) < 360 || Math.abs(px - W * (1 - far)) < 260); }
  else if (kind === 'tree') { xtree(x, W * far, horizon + 210, 420, 7); fence(x, W, horizon + 150, 14); lightString(x, 0, horizon + 92, W, horizon + 92, 14, 1.6, 1, 22); forest(x, W, horizon + 120, 6, 260, 380, '#0b1424', '#dfe8f5', 41, 1, px => Math.abs(px - W * far) < 300 || Math.abs(px - W * (1 - far)) < 260); }
  else if (kind === 'woods') { forest(x, W, horizon + 170, 16, 300, 560, '#0a1222', '#dfe8f5', 51, 1, px => Math.abs(px - W * (1 - far)) < 300); lantern(x, W * far, horizon + 240, 300); }
  else if (kind === 'graves') { graves(x, W, horizon + 190, 61, side === 'r' ? 'l' : 'r'); lantern(x, W * (side === 'r' ? 0.47 : 0.53), horizon + 230, 260); forest(x, W, horizon + 140, 7, 280, 420, '#0b1424', '#dfe8f5', 71, 1, px => Math.abs(px - W * (1 - far)) < 320); }
  else if (kind === 'lake') { forest(x, W, horizon + 40, 10, 200, 320, '#0b1424', '#dfe8f5', 81, 1, px => Math.abs(px - W * (1 - far)) < 300); house(x, W * far, horizon + 30, 0.55, t); }
}

// a low wooden fence: posts with snow caps (the light string hangs between them)
export function fence(x, W, base, n) {
  for (let i = 0; i <= n; i++) {
    const px = i / n * W;
    x.fillStyle = '#1a1410'; x.fillRect(px - 6, base - 62, 12, 64);
    x.fillStyle = '#e8eef8'; x.beginPath(); x.ellipse(px, base - 62, 10, 5, 0, 0, 7); x.fill();
  }
  x.fillStyle = '#1a1410'; x.fillRect(0, base - 44, W, 7); x.fillStyle = 'rgba(232,238,248,.9)'; x.fillRect(0, base - 47, W, 3);
}
