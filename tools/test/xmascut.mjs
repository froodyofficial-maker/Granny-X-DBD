// 1.8.0 trailer compositor: follows xmastrailer.json (1920x1080, 24 fps). In-engine shots come from xmaspromo.mjs (SET=1 -> ENG1,
// SET=2 -> ENG2; missing frames are blended from the nearest rendered ones, so STEP=2 / FPS=12 renders play smoothly), UI shots from
// ui180.mjs (UI dir), loading art from public/img/lsx. Then ffmpeg with trailer.wav (xmas-music.py trailer).
//   ENG1=... ENG2=... UI=... node xmascut.mjs outDir        (LIST=0,100,... renders only those frames)
import { chromium } from 'playwright';
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, extname, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = '/home/user/granny-x-dbd', [OUT] = process.argv.slice(2);
const CUT = JSON.parse(readFileSync(join(HERE, process.env.CUT || 'xmastrailer.json'), 'utf8')), FPS = CUT.fps, N = Math.round(CUT.dur * FPS), V2 = CUT.style === 2;
// engine frame dirs: ENG1, ENG2, ENG3 ... or ENG_<name> for a shot whose set is a name (trailer 2: one dir per killer)
const ENG = new Proxy({}, { get: (o, k) => process.env['ENG' + k] || process.env['ENG_' + k] }), UI = process.env.UI;
const have = s => (f => existsSync(join(ENG[s], 'f' + String(f).padStart(4, '0') + '.jpg')));
// the two rendered frames around a fractional source frame + the blend weight
function engSrc(s, x, f0, f1) {
  const h = have(s); let a = Math.floor(x), b = Math.ceil(x);
  while (a > f0 && !h(a)) a--; while (b < f1 && !h(b)) b++;
  if (!h(a)) a = b; if (!h(b)) b = a;
  const w = b > a ? (x - a) / (b - a) : 0, u = f => `/eng${s}/f${String(f).padStart(4, '0')}.jpg`;
  return { a: u(a), b: u(b), w };
}
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Rye; src: url(/tools/test/fonts/rye-400.woff2); } @font-face { font-family: Bebas; src: url(/public/fonts/bebas-neue.woff2); } @font-face { font-family: BC; font-weight: 600; src: url(/public/fonts/barlow-cond-600.woff2); }
* { margin: 0; box-sizing: border-box; } body { width: 1920px; height: 1080px; overflow: hidden; background: #000; position: relative; font-family: Bebas, Impact, sans-serif; color: #fff; }
.lay { position: absolute; inset: 0; display: none; } #stage { position: absolute; inset: 0; }
.full { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
#vig { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(0,0,0,0) 50%, rgba(0,0,0,.6) 100%); pointer-events: none; }
.bar { position: absolute; left: 0; right: 0; height: 74px; background: #000; } #bt { top: 0; } #bb { bottom: 0; }
#cap { position: absolute; left: 120px; bottom: 120px; font-family: Rye; font-size: 62px; color: #f4efe4; text-shadow: 0 4px 0 #4a0a0a, 0 0 24px rgba(0,0,0,.95); letter-spacing: .02em; white-space: nowrap; }
#cap2 { position: absolute; left: 0; right: 0; bottom: 70px; text-align: center; font-size: 58px; letter-spacing: .06em; color: #fff; text-shadow: 0 3px 0 rgba(0,0,0,.6), 0 0 22px rgba(0,0,0,.95); }
#cap2 span { background: linear-gradient(90deg, rgba(0,0,0,0), rgba(5,8,18,.82) 14%, rgba(5,8,18,.82) 86%, rgba(0,0,0,0)); padding: 10px 140px; }
#date { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-family: Rye; font-size: 72px; color: #d9d2c4; letter-spacing: .12em; }
#big { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
#big .s { font-size: 64px; letter-spacing: .5em; color: #ffd56a; text-shadow: 0 0 20px rgba(0,0,0,.9); padding-left: .5em; }
#big .t { font-family: Rye; font-size: 168px; color: #f6f1e6; text-shadow: 0 7px 0 #5a0d0d, 0 0 50px rgba(0,0,0,.95); line-height: 1.05; }
.gold { background: linear-gradient(180deg, #fff3c4 0%, #ffd56a 42%, #e59a1e 70%, #ffe08a 100%); -webkit-background-clip: text; background-clip: text; color: transparent;
  -webkit-text-stroke: 3px #2a0806; paint-order: stroke fill; filter: drop-shadow(0 6px 0 #3b0a07) drop-shadow(0 0 40px rgba(255,170,60,.45)); }
#tc { background: radial-gradient(ellipse at 50% 45%, #3a0c0c 0%, #12060a 55%, #000 100%); }
#tc .wrap { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
#tc svg.tr { width: 210px; height: 210px; filter: drop-shadow(0 0 40px rgba(255,190,80,.6)); }
#tc .h { font-size: 250px; line-height: .95; letter-spacing: .03em; margin-top: 10px; }
#tc .d { font-size: 64px; letter-spacing: .3em; margin-top: 18px; padding-left: .3em; color: #f4e6c8; } #tc .d b { color: #ff5a4f; font-weight: normal; }
#tc .rays { position: absolute; left: 50%; top: 42%; width: 2400px; height: 2400px; margin: -1200px; background: repeating-conic-gradient(rgba(255,200,110,.07) 0 6deg, rgba(0,0,0,0) 6deg 18deg);
  -webkit-mask: radial-gradient(circle, #000 0%, rgba(0,0,0,0) 55%); }
#ui .img { position: absolute; inset: 0; background-size: cover; background-position: center; }
#tm .hud { position: absolute; right: 70px; top: 90px; text-align: right; transform-origin: right top; }
#tm .l { font-size: 52px; letter-spacing: .14em; color: #ffd27a; text-shadow: 0 2px 8px rgba(0,0,0,.95); }
#tm .v { font-size: 190px; line-height: .9; color: #ffe6b0; letter-spacing: .02em; text-shadow: 0 0 34px rgba(255,190,80,.5), 0 4px 10px rgba(0,0,0,.95); font-variant-numeric: tabular-nums; }
#tm .rank { font-size: 60px; letter-spacing: .12em; margin-top: 10px; color: #fff; text-shadow: 0 2px 10px rgba(0,0,0,.95); }
#tm .rank b { color: #111; background: #ffd56a; padding: 0 16px; font-weight: normal; margin-left: 10px; }
#pz { background: radial-gradient(ellipse at 50% 50%, #1d2350 0%, #0b0d22 55%, #000 100%); }
#pz .wrap { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 90px; }
#pz .av { position: relative; width: 420px; height: 420px; }
#pz .av .ring { position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(#ff5a4f, #ffd56a, #7cf3ff, #b07cff, #ff5a4f); filter: blur(2px); }
#pz .av .in { position: absolute; inset: 18px; border-radius: 50%; background: url(/public/img/lsx/granny.jpg) 62% 30%/260% auto; box-shadow: inset 0 0 40px rgba(0,0,0,.8); }
#pz .av .glow { position: absolute; inset: -60px; border-radius: 50%; background: radial-gradient(circle, rgba(160,140,255,.45) 0%, rgba(0,0,0,0) 62%); }
#pz .sp { position: absolute; width: 46px; height: 46px; } #pz .sp path { fill: #fff6d0; }
#pz .txt { width: 1120px; } #pz .k { font-size: 54px; letter-spacing: .3em; color: #ffd56a; }
#pz .h { font-size: 150px; line-height: .95; margin-top: 8px; } #pz .p { font-size: 46px; letter-spacing: .05em; color: #d6dcff; margin-top: 22px; }
#pz .p b { color: #fff; font-weight: normal; } #pz .dc { display: inline-flex; align-items: center; gap: 18px; margin-top: 34px; background: #5865f2; padding: 14px 34px; font-size: 50px; letter-spacing: .08em; box-shadow: 0 0 40px rgba(88,101,242,.6); }
#card #bg { position: absolute; inset: 0; background: url(/public/img/lsx/granny.jpg) center/cover; transform-origin: 72% 40%; }
#card #sh { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(5,8,18,.94) 0%, rgba(5,8,18,.86) 44%, rgba(5,8,18,0) 66%); }
#card #col { position: absolute; left: 100px; top: 0; height: 1080px; width: 1200px; display: flex; flex-direction: column; justify-content: center; }
.logos { display: flex; align-items: center; gap: 24px; } .logos img { filter: drop-shadow(0 0 16px rgba(150,190,255,.55)); } .x { font-family: Rye; color: #ff4b45; font-size: 64px; }
#title { font-size: 168px; line-height: 1; margin-top: 22px; white-space: nowrap; transform-origin: left center; }
.ln { font-size: 50px; letter-spacing: .05em; margin-top: 12px; } .ln b { color: #ffd56a; font-weight: normal; }
#flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; }
#snow { position: absolute; inset: 0; pointer-events: none; }
#grain { position: absolute; inset: 0; width: 1920px; height: 1080px; opacity: 0; mix-blend-mode: overlay; pointer-events: none; image-rendering: pixelated; }
#wd { background: radial-gradient(ellipse at 50% 55%, #1a0606 0%, #070203 60%, #000 100%); }
body.v2 .bar { height: 138px; }
#hd { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
#hdz { position: absolute; right: 230px; top: 300px; text-align: right; font-family: BC; text-shadow: 0 4px 16px rgba(0,0,0,.95); transform-origin: right top; }
#hdz .l { font-size: 40px; letter-spacing: .22em; color: #ffd27a; } #hdz .v { font-size: 170px; font-weight: 600; line-height: 1; color: #ffe6b0; font-variant-numeric: tabular-nums; text-shadow: 0 0 40px rgba(255,190,80,.5), 0 6px 18px rgba(0,0,0,.95); } #hdz .v small { font-size: 100px; color: rgba(255,240,210,.75); }
</style></head><body>
<div id="stage">
<div class="lay" id="eng"><img id="ea" class="full"><img id="eb" class="full"><div id="vig"></div>
  <div id="big"><div class="s"></div><div class="t"></div></div><div class="bar" id="bt"></div><div class="bar" id="bb"></div><div id="cap"></div></div>
<div class="lay" id="blk"><div id="date"></div></div>
<div class="lay" id="tc"><div class="rays"></div><div class="wrap">
  <svg class="tr" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".5" stop-color="#ffc94a"/><stop offset="1" stop-color="#c77d12"/></linearGradient></defs><path fill="url(#g)" d="M18 6h28v4h9v6c0 8-6 14-13 15-2 5-5 8-8 9v7h7v5H23v-5h7v-7c-3-1-6-4-8-9-7-1-13-7-13-15v-6h9zm0 9h-5v1c0 4 3 8 6 9-1-3-1-6-1-10zm28 0c0 4 0 7-1 10 3-1 6-5 6-9v-1z"/></svg>
  <div class="h gold">TOURNAMENT</div><div class="d">10 – 12 DEC · <b>FASTEST WINS</b></div></div></div>
<div class="lay" id="ui"><img id="uii" class="full"></div>
<div class="lay" id="wd"></div>
<div class="lay" id="hdl"><img id="hd"><div id="hdz"><div class="l">TOURNAMENT RUN</div><div class="v"></div></div></div>
<div class="lay" id="tm"><img id="tmb" class="full" style="filter:brightness(.55) saturate(.9)"><div id="vig2" style="position:absolute;inset:0;background:radial-gradient(ellipse at 70% 30%,rgba(0,0,0,0) 30%,rgba(0,0,0,.7) 100%)"></div>
  <div class="hud"><div class="l">TOURNAMENT RUN</div><div class="v">0:00.00</div><div class="rank">NEW BEST<b>#1</b></div></div></div>
<div class="lay" id="pz"><div class="wrap"><div class="av"><div class="glow"></div><div class="ring"></div><div class="in"></div></div>
  <div class="txt"><div class="k">THE PRIZE</div><div class="h gold">DISCORD PROFILE EFFECT</div>
  <div class="p">Of your choice, <b>worth under $8</b> · for the fastest player<br>Only for members of the <b>Granny Cinematic Universe</b> Discord</div>
  <div class="dc"><svg viewBox="0 0 24 24" width="54" height="54"><path fill="#fff" d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.3 18.3 0 0 0-5.5 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2.1a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.8 19.8 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.7zM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.5 8 10.5s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4z"/></svg>discord.gg/WXvAJ2sgVP</div></div></div></div>
<div class="lay" id="card"><div id="bg"></div><div id="sh"></div><div id="col">
  <div class="logos"><img src="/public/img/granny-logo.png" style="height:150px"><span class="x">×</span><img src="/public/img/dbd-logo.png" style="height:118px"></div>
  <div id="title" class="gold">THE TOURNAMENT</div>
  <div class="ln" id="l1">FASTEST BOT MATCH WINS · <b>10 – 12 DEC</b></div>
  <div class="ln" id="l2">PRIZE: A <b>DISCORD PROFILE EFFECT</b> (UNDER $8)</div>
  <div class="ln" id="l3" style="color:#bcd2ff">UPDATE 1.8.0 · NEW MAP: MISTLETOE LANE · <b>OUT NOW</b></div>
  <div class="ln" id="l4" style="color:#9aa3ff;font-size:42px;margin-top:30px">JOIN THE DISCORD · DISCORD.GG/WXvAJ2sgVP</div>
</div></div>
</div>
<div id="cap2"><span></span></div>
<svg id="snow" viewBox="0 0 1920 1080"></svg><canvas id="grain" width="480" height="270"></canvas><div id="flash"></div>
<script>
const R0 = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const flakes = Array.from({ length: 240 }, () => ({ x: R0() * 1920, y: R0() * 1080, r: 1.2 + R0() * 3.8, v: 40 + R0() * 90, w: R0() * 6.28, a: .3 + R0() * .6 }));
const cl = x => Math.max(0, Math.min(1, x)), $ = s => document.querySelector(s), ease = x => 1 - Math.pow(1 - cl(x), 3);
const UIPOS = { 'x_announce.png': ['50% 45%', 1.0, 1.12], 'x_cup2.png': ['76% 52%', 1.02, 1.14], 'x_menu.png': ['30% 40%', 1.0, 1.08] };
const fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') + '.' + String(Math.floor(s * 100 % 100)).padStart(2, '0');
async function setImg(el, src) { if (el.getAttribute('src') !== src) { el.src = src; await el.decode().catch(() => {}); } }
window.frame = async (F) => {
  const { f, t, sh, k, kf, c2, c2a, flash, punch, N, src } = F;
  document.querySelectorAll('.lay').forEach(e => e.style.display = 'none');
  const kind = sh.kind, L = { eng: '#eng', black: '#blk', tcard: '#tc', ui: '#ui', lsx: '#ui', timer: '#tm', prize: '#pz', title: '#card', hud: '#hdl', words: sh.sub ? '#wd' : '#tc' }[kind];
  $(L).style.display = 'block'; let snow = 1;
  const dur = sh.t1 - sh.t0, kt = k * dur;  // seconds into the shot
  $('#stage').style.transform = 'scale(' + (1 + punch) + ')';
  if (kind === 'eng') {
    await setImg($('#ea'), src.a); await setImg($('#eb'), src.b); $('#eb').style.opacity = src.w;
    const cap = $('#cap'); cap.textContent = sh.cap || ''; cap.style.opacity = sh.cap ? Math.min(cl((kt - 0.25) / 0.35), cl((dur - kt - 0.1) / 0.3)) : 0;
    const big = $('#big'); big.style.display = sh.title ? 'flex' : 'none';
    if (sh.title) { big.querySelector('.s').textContent = sh.title; big.querySelector('.t').textContent = sh.sub;
      const a = cl(kt / 0.12) * cl((dur - kt) / 0.3); big.style.opacity = a; big.querySelector('.t').style.transform = 'scale(' + (1 + 0.25 * Math.pow(1 - cl(kt / 0.35), 3) + kt * 0.02) + ')'; }
  } else if (kind === 'words' && sh.sub) {
    // the words over a dark red fog, they flicker in like a bad bulb
    const wd = $('#wd'); if (!wd.firstChild) wd.innerHTML = '<div id="big" style="display:flex"><div class="s"></div><div class="t"></div></div>';
    wd.querySelector('.s').textContent = sh.title; wd.querySelector('.t').textContent = sh.sub;
    const fl = kt < 0.5 ? ((Math.sin(kt * 91) + Math.sin(kt * 57)) > 0.2 ? 1 : 0.15) : 1;
    wd.firstChild.style.opacity = fl * cl((dur - kt) / 0.25); wd.querySelector('.t').style.transform = 'scale(' + (1.04 + kt * 0.03) + ')';
  } else if (kind === 'hud') {
    // a real in-match frame: push in on the match timer, top right
    const im = $('#hd'); await setImg(im, '/ui/' + sh.img);
    // the real frame first (a slow push to the corner), then the timer pulled out big over the darkened frame, still running
    const split = 0.42, z = $('#hdz');
    if (k < split) { im.style.transformOrigin = '100% 0'; im.style.transform = 'scale(' + (1 + 0.12 * ease(k / split)) + ')'; im.style.filter = 'none'; z.style.opacity = 0; }
    else { const u = (k - split) / (1 - split); im.style.transformOrigin = '100% 0'; im.style.transform = 'scale(' + (1.12 + 0.05 * u) + ')'; im.style.filter = 'blur(' + 6 * ease(u * 3) + 'px) brightness(' + (1 - 0.55 * ease(u * 3)) + ')';
      const tv = 97.4 + (k - split) * dur; z.querySelector('.v').innerHTML = Math.floor(tv / 60) + ':' + String(Math.floor(tv % 60)).padStart(2, '0') + '<small>.' + Math.floor(tv * 10 % 10) + '</small>';
      z.style.opacity = ease(u * 4); z.style.transform = 'scale(' + (0.86 + 0.14 * ease(u * 3)) + ')'; }
  } else if (kind === 'black') {
    snow = 0; const d = $('#date'); d.textContent = sh.cap || ''; d.style.opacity = sh.cap ? Math.min(cl((kt - 0.15) / 0.4), cl((dur - kt) / 0.25)) : 0;
  } else if (kind === 'tcard' || kind === 'words') {
    const h = $('#tc .h'); h.style.transform = 'scale(' + (1 + 0.5 * Math.pow(1 - cl(kt / 0.25), 3) + kt * 0.03) + ')'; h.style.opacity = cl(kt / 0.08);
    $('#tc svg.tr').style.transform = 'translateY(' + (1 - ease(kt / 0.4)) * -60 + 'px)'; $('#tc svg.tr').style.opacity = cl(kt / 0.2);
    $('#tc .d').style.opacity = kind === 'words' ? 0 : cl((kt - 0.45) / 0.3); $('#tc .rays').style.transform = 'rotate(' + kt * 8 + 'deg)';
  } else if (kind === 'ui' || kind === 'lsx') {
    snow = kind === 'lsx' ? 1 : 0; const im = $('#uii');
    const [pos, s0, s1] = kind === 'lsx' ? ['60% 35%', 1.1, 1.0] : UIPOS[sh.img] || ['50% 50%', 1, 1.08];
    await setImg(im, (kind === 'lsx' ? '/public/img/lsx/' : '/ui/') + sh.img);
    const FOC = { 'x_cup.png': [1420, 790, 1.75, 1.95], 'x_settings.png': [1512, 400, 2.2, 2.45] }[sh.img];
    if (F.v2 && FOC && kind === 'ui') { const [fx, fy, a, b] = FOC, sc = a + (b - a) * ease(k); im.style.transformOrigin = '0 0'; im.style.transform = 'translate(' + (960 - fx * sc) + 'px,' + (540 - fy * sc) + 'px) scale(' + sc + ')'; }
    else {
    im.style.transformOrigin = pos; im.style.transform = 'scale(' + (s0 + (s1 - s0) * (kind === 'lsx' ? ease(k) : k)) + ')'; }
  } else if (kind === 'timer') {
    await setImg($('#tmb'), src.a); $('#tmb').style.transform = 'scale(' + (1.05 + k * 0.05) + ')';
    // fast-forwarded run: 1:52 -> 2:11.25, freezes on the last kill, then NEW BEST
    const stop = 0.62, v = kt < dur * stop ? 112 + (131.25 - 112) * Math.pow(kt / (dur * stop), 1.6) : 131.25;
    $('#tm .v').textContent = fmt(v); const hit = kt >= dur * stop;
    $('#tm .v').style.color = hit ? '#fff3c4' : '#ffe6b0'; $('#tm .hud').style.transform = 'scale(' + (hit ? 1 + 0.12 * Math.pow(1 - cl((kt - dur * stop) / 0.3), 3) : 1) + ')';
    $('#tm .rank').style.opacity = cl((kt - dur * stop - 0.1) / 0.2);
  } else if (kind === 'prize') {
    $('#pz .ring').style.transform = 'rotate(' + kt * 70 + 'deg)'; $('#pz .glow').style.opacity = 0.6 + 0.4 * Math.sin(kt * 5);
    $('#pz .av').style.transform = 'scale(' + (0.9 + 0.1 * ease(kt / 0.5)) + ')'; $('#pz .av').style.opacity = cl(kt / 0.15);
    $('#pz .k').style.opacity = cl((kt - 0.1) / 0.25); $('#pz .h').style.opacity = cl((kt - 0.2) / 0.2);
    $('#pz .h').style.transform = 'scale(' + (1 + 0.2 * Math.pow(1 - cl((kt - 0.2) / 0.3), 3)) + ')'; $('#pz .h').style.transformOrigin = 'left center';
    $('#pz .p').style.opacity = cl((kt - 0.6) / 0.3); $('#pz .dc').style.opacity = cl((kt - 1.0) / 0.3);
    if (F.v2) { $('#pz .k').textContent = 'WIN A'; $('#pz .p').innerHTML = 'Worth under $8 · Discord members only'; }
    const av = $('#pz .av'); av.querySelectorAll('.sp').forEach(e => e.remove());
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + kt * 0.8, r = 240 + 30 * Math.sin(kt * 3 + i), s = (Math.sin(kt * 6 + i * 2) + 1) / 2;
      av.insertAdjacentHTML('beforeend', '<svg class="sp" viewBox="0 0 24 24" style="left:' + (187 + Math.cos(a) * r) + 'px;top:' + (187 + Math.sin(a) * r) + 'px;opacity:' + s + ';transform:scale(' + (0.4 + s * 0.8) + ')"><path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z"/></svg>'); }
  } else if (kind === 'title') {
    if (sh.bg) $('#bg').style.backgroundImage = 'url(/public/img/lsx/' + sh.bg + ')';
    if (F.v2) { $('#title').textContent = 'MISTLETOE LANE'; $('#l1').innerHTML = 'THE TOURNAMENT IS LIVE · <b>10 – 12 DEC</b>'; $('#l2').style.display = 'none'; $('#l3').style.display = 'none'; }
    $('#bg').style.transform = (sh.flip ? 'scaleX(-1) ' : '') + 'scale(' + (1.0 + kt * 0.02) + ')';
    const ti = $('#title'), s = 1 + 0.35 * Math.pow(1 - cl(kt / 0.22), 3); ti.style.transform = 'scale(' + s + ')'; ti.style.opacity = cl(kt / 0.1);
    [['l1', 0.5], ['l2', 0.9], ['l3', 1.3], ['l4', 1.9]].forEach(([id, d]) => { const e = $('#' + id); e.style.opacity = cl((kt - d) / 0.25); e.style.transform = 'translateY(' + (1 - cl((kt - d) / 0.25)) * 18 + 'px)'; });
    $('.logos').style.opacity = cl(kt / 0.15);
  }
  const c = $('#cap2'); c.style.opacity = c2 ? c2a : 0; c.querySelector('span').textContent = c2 || '';
  $('#flash').style.opacity = flash;
  document.body.classList.toggle('v2', !!F.v2);
  if (F.v2) { const gc = $('#grain'), x = gc.getContext('2d'), d = x.createImageData(480, 270); let r = (f * 2654435761) >>> 0;
    for (let i = 0; i < d.data.length; i += 4) { r = (r * 1664525 + 1013904223) >>> 0; const v = r >>> 24; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); gc.style.opacity = kind === 'eng' || kind === 'hud' ? 0.2 : kind === 'black' ? 0 : 0.07;
    $('#stage').style.filter = kind === 'eng' || kind === 'hud' ? 'contrast(1.12) saturate(0.82) brightness(' + (0.97 + 0.03 * Math.sin(f * 1.7)) + ')' : 'none'; }
  document.body.style.filter = f >= N - 14 ? 'brightness(' + cl((N - 1 - f) / 14) + ')' : 'none';
  $('#snow').innerHTML = !snow ? '' : flakes.map(p => '<circle cx="' + ((p.x + Math.sin(t * 1.3 + p.w) * 14 + t * 25) % 1920) + '" cy="' + ((p.y + t * p.v) % 1080) + '" r="' + p.r + '" fill="#fff" opacity="' + p.a + '"/>').join('');
};
</script></body></html>`;
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const srv = http.createServer(async (q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/c.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(html); }
  try {
    const m = u.match(/^\/eng([a-z0-9]+)\/(.*)$/), b = m ? await readFile(join(ENG[m[1]], m[2])) : u.startsWith('/ui/') ? await readFile(join(UI, u.slice(4))) : await readFile(join(ROOT, u));
    r.writeHead(200, { 'content-type': TYPES[extname(u)] || 'application/octet-stream' }); r.end(b);
  } catch { r.writeHead(404); r.end(); }
}).listen(0);
// per frame: shot, progress, caption line (cap2 fades over its whole run of shots), flashes and punches on the stings
const shots = CUT.shots, STING = { boom: [1, 7, 0.05], braam: [0.5, 3, 0.03], big: [0.9, 5, 0.04], title: [0.85, 8, 0], mid: [0.4, 3, 0.02], small: [0.22, 2, 0.012], thud: [0.12, 3, 0.03], tick: [0.3, 1, 0.015] };
function frameInfo(f) {
  const t = f / FPS, i = Math.max(0, shots.findIndex(s => t >= s.t0 && t < s.t1)), sh = shots[t >= CUT.dur ? shots.length - 1 : i];
  const k = (t - sh.t0) / (sh.t1 - sh.t0);
  let src = null;
  if (sh.kind === 'eng') src = engSrc(sh.set, sh.f0 + (sh.f1 - sh.f0) * k, sh.f0, sh.f1);
  if (sh.kind === 'timer') src = engSrc(1, 40, 0, 76);
  let c2 = sh.cap2 || '', c2a = 0;
  if (c2) { let a = i, b = i; while (a > 0 && shots[a - 1].cap2 === c2) a--; while (b < shots.length - 1 && shots[b + 1].cap2 === c2) b++;
    const T0 = shots[a].t0, T1 = shots[b].t1; c2a = Math.min(Math.max(0, Math.min(1, (t - T0 - 0.2) / 0.3)), Math.max(0, Math.min(1, (T1 - t - 0.05) / 0.25))); }
  let flash = 0, punch = 0; const fs = Math.round(sh.t0 * FPS), d = f - fs, st = STING[sh.sting];
  if (st && d >= 0) { flash = d < st[1] ? st[0] * (1 - d / st[1]) : 0; punch = st[2] * Math.max(0, 1 - d / 6); }
  return { f, t, sh, k, c2, c2a, flash, punch, N, src, v2: V2 };
}
const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1920, height: 1080 } });
await pg.goto(`http://localhost:${srv.address().port}/c.html`); await pg.evaluate(() => document.fonts.ready);
mkdirSync(OUT, { recursive: true });
const list = process.env.LIST ? process.env.LIST.split(',').map(Number) : Array.from({ length: N }, (_, i) => i);
for (const f of list) {
  await pg.evaluate(F => window.frame(F), frameInfo(f));
  await pg.screenshot({ path: join(OUT, 'c' + String(f).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 93 });
  if (f % 100 === 0) console.log('frame', f);
}
console.log('frames', list.length); await br.close(); srv.close();
