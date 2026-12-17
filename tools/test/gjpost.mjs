// Plain Game Jolt art (owner, Dec 2026: the gold-gradient / slogan look read as "AI slop"): a real in-engine frame, the official
// logos, at most one plain line of text. node gjpost.mjs thumb|header|devlog out.png   (BG=/path/under/repo.jpg, TEXT=, SUB=)
import { chromium } from 'playwright';
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, extname } from 'node:path';
const ROOT = '/home/user/granny-x-dbd', [kind = 'thumb', out = 'gj.png'] = process.argv.slice(2);
const W = kind === 'thumb' ? 1920 : 2560, H = kind === 'thumb' ? 1080 : kind === 'header' ? 640 : 1440;
const BG = process.env.BG, ZOOM = +(process.env.ZOOM || 1), FX = +(process.env.FX || .5), FY = +(process.env.FY || .5), DARK = +(process.env.DARK || 1), SNOW = !!process.env.SNOW, TEXT = process.env.TEXT || '', SUB = process.env.SUB || '';
const logos = h => `<div class="logos"><img src="/public/img/granny-logo.png" style="height:${h}px"><span class="x">×</span><img src="/public/img/dbd-logo.png" style="height:${Math.round(h * 0.78)}px"></div>`;
const body = {
  // logos bottom left over the frame, nothing else
  thumb: `<canvas id="cv" width="${W}" height="${H}"></canvas><div class="sh" style="background:linear-gradient(0deg,rgba(0,0,0,.78) 0%,rgba(0,0,0,0) 45%)"></div>
    <div style="position:absolute;left:80px;bottom:70px">${logos(150)}</div>`,
  // the logos inside the safe zone (x 480-2080), left of the subject
  header: `<canvas id="cv" width="${W}" height="${H}"></canvas><div class="sh" style="background:linear-gradient(90deg,rgba(0,0,0,0) 10%,rgba(0,0,0,.55) 25%,rgba(0,0,0,.55) 40%,rgba(0,0,0,0) 52%)"></div>
    <div style="position:absolute;left:520px;top:0;height:640px;display:flex;align-items:center">${logos(118)}</div>`,
  // a notice: logos, one line, one small line
  devlog: `<canvas id="cv" width="${W}" height="${H}"></canvas><div class="sh" style="background:linear-gradient(90deg,rgba(0,0,0,.8) 0%,rgba(0,0,0,.35) 55%,rgba(0,0,0,0) 80%)"></div>
    <div style="position:absolute;left:150px;top:0;height:1440px;display:flex;flex-direction:column;justify-content:center">${logos(170)}
      <div class="t">${TEXT}</div><div class="s">${SUB}</div></div>`,
}[kind];
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: BC; font-weight: 600; src: url(/public/fonts/barlow-cond-600.woff2); } @font-face { font-family: Bebas; src: url(/public/fonts/bebas-neue.woff2); }
* { margin: 0; box-sizing: border-box; } body { width: ${W}px; height: ${H}px; overflow: hidden; background: #000; position: relative; color: #fff; font-family: BC, sans-serif; }
#cv { position: absolute; inset: 0; } .sh { position: absolute; inset: 0; }
.logos { display: flex; align-items: center; gap: 22px; } .logos img { display: block; filter: drop-shadow(0 4px 14px rgba(0,0,0,.8)); } .x { font-family: BC; font-size: 56px; color: #d8d8d8; }
.t { font-family: Bebas; font-size: 190px; line-height: 1; margin-top: 60px; letter-spacing: .02em; text-shadow: 0 4px 18px rgba(0,0,0,.8); }
.s { font-size: 64px; color: #d0d4dc; margin-top: 10px; letter-spacing: .02em; text-shadow: 0 3px 12px rgba(0,0,0,.8); }
</style></head><body>${body}</body></html>`;
const srv = http.createServer(async (q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/p.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(html); } try { const b = await readFile(join(ROOT, u)); r.writeHead(200, { 'content-type': { '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' }[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: W, height: H } });
await pg.goto(`http://localhost:${srv.address().port}/p.html`); await pg.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); });

// key-art grade, drawn in the page: cover-crop + zoom on (FX, FY), filmic contrast, cool shadows / warm highlights,
// bloom from the lights, haze near the ground, falling snow in three depths (near flakes out of focus), vignette, grain
await pg.evaluate(async ({ BG, W, H, ZOOM, FX, FY, DARK, SNOW }) => {
  const img = new Image(); img.src = BG; await img.decode();
  const cv = document.getElementById('cv'), c = cv.getContext('2d');
  const s = Math.max(W / img.width, H / img.height) * ZOOM, dw = img.width * s, dh = img.height * s;
  const dx = Math.min(0, Math.max(W - dw, W / 2 - FX * dw)), dy = Math.min(0, Math.max(H - dh, H / 2 - FY * dh));
  c.imageSmoothingQuality = 'high'; c.drawImage(img, dx, dy, dw, dh);
  const id = c.getImageData(0, 0, W, H), d = id.data;
  const tone = x => { x = Math.max(0, x * 1.0 - .03); const a = x * (2.51 * x + .03), b = x * (2.43 * x + .59) + .14; return Math.min(1, a / b * 1.02); };
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255; const L = .2126 * r + .7152 * g + .0722 * b;
    const sh = Math.max(0, 1 - L * 2.6), hi = Math.max(0, L * 1.6 - .5);       // split tone weights
    r += -.012 * sh + .05 * hi; g += .004 * sh + .02 * hi; b += .022 * sh - .03 * hi;
    const sat = 1.12; r = L + (r - L) * sat; g = L + (g - L) * sat; b = L + (b - L) * sat;
    d[i] = tone(r * DARK) * 255; d[i + 1] = tone(g * DARK) * 255; d[i + 2] = tone(b * DARK) * 255;
  }
  c.putImageData(id, 0, 0);
  // bloom: bright pass, blurred twice, screened on
  const bl = document.createElement('canvas'); bl.width = W / 4; bl.height = H / 4; const b2 = bl.getContext('2d');
  b2.filter = 'brightness(.9) contrast(3.2) saturate(1.3)'; b2.drawImage(cv, 0, 0, bl.width, bl.height); b2.filter = 'none';
  const glow = (r, a) => { c.save(); c.globalCompositeOperation = 'screen'; c.globalAlpha = a; c.filter = `blur(${r}px)`; c.drawImage(bl, 0, 0, W, H); c.restore(); };
  glow(W / 200, .4); glow(W / 60, .32);
  // ground haze
  const hz = c.createLinearGradient(0, H * .45, 0, H); hz.addColorStop(0, 'rgba(120,140,170,0)'); hz.addColorStop(.6, 'rgba(110,130,165,.05)'); hz.addColorStop(1, 'rgba(40,48,66,.12)');
  c.fillStyle = hz; c.fillRect(0, 0, W, H);
  // snow: far (sharp, tiny), mid, near (big, out of focus)
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const U = W / 1920;
  if (SNOW) for (const [n, r0, r1, blur, a] of [[700, .8, 1.6, 0, .55], [180, 2, 3.5, 1.2, .7], [26, 9, 20, 7, .45]]) {
    c.save(); c.filter = blur ? `blur(${blur * U}px)` : 'none';
    for (let k = 0; k < n; k++) { const x = rnd() * W, y = rnd() * H, r = (r0 + rnd() * (r1 - r0)) * U;
      c.globalAlpha = a * (.4 + .6 * rnd()); c.fillStyle = '#eef3ff'; c.beginPath(); c.ellipse(x, y, r, r * 1.15, 0, 0, 7); c.fill(); }
    c.restore();
  }
  // lens vignette
  const vg = c.createRadialGradient(W / 2, H * .48, Math.min(W, H) * .35, W / 2, H / 2, Math.hypot(W, H) * .6);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.72)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  // fine grain
  const gn = c.getImageData(0, 0, W, H), g = gn.data;
  for (let i = 0; i < g.length; i += 4) { const n = (rnd() - .5) * 14; g[i] += n; g[i + 1] += n; g[i + 2] += n; }
  c.putImageData(gn, 0, 0);
}, { BG, W, H, ZOOM, FX, FY, DARK, SNOW });
await pg.waitForTimeout(300); await pg.screenshot({ path: out }); console.log('wrote', out); await br.close(); srv.close();
