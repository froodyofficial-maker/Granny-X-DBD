// 1.8.0 promo stills (HTML/CSS, the loading-screen art + in-game shots of Mistletoe Lane):
//   node xmaspost.mjs header out.png   (Game Jolt header 2560x640, 4:1, everything in the middle so the sides can be cropped)   |   node xmaspost.mjs devlog out.png (2560x1440)
import { chromium } from 'playwright';
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, extname } from 'node:path';
const ROOT = '/home/user/granny-x-dbd', [kind = 'devlog', out = 'post.png'] = process.argv.slice(2);
const css = `
@font-face { font-family: Rye; src: url(/tools/test/fonts/rye-400.woff2); }
@font-face { font-family: Bebas; src: url(/public/fonts/bebas-neue.woff2); }
* { box-sizing: border-box; margin: 0; } body { width: ${kind.startsWith('yt') ? 1280 : 2560}px; height: ${kind === 'header' ? 640 : kind.startsWith('yt') ? 720 : 1440}px; overflow: hidden; background: #050812; font-family: Bebas, 'Barlow Condensed', Impact, sans-serif; color: #fff; position: relative; }
.bg { position: absolute; inset: 0; background-size: cover; background-position: right center; }
.shade { position: absolute; inset: 0; }
.logos { display: flex; align-items: center; gap: .3em; } .logos img { display: block; filter: drop-shadow(0 0 18px rgba(150,190,255,.55)); } .logos .x { font-family: Rye; color: #ff4b45; }
.tag { font-family: Rye; color: #ffd56a; text-shadow: 0 4px 0 #5a0d0d, 0 0 30px rgba(255,190,80,.5); letter-spacing: .02em; }
.chip { display: inline-block; padding: .18em .55em .1em; border: 3px solid rgba(255,214,106,.85); border-radius: .25em; background: rgba(10,14,28,.72); color: #fff; letter-spacing: .04em; margin: 0 .3em .35em 0; }
.chip b { color: #ffd56a; font-weight: normal; }
.shot { position: absolute; border: 10px solid #f4efe4; box-shadow: 0 18px 50px rgba(0,0,0,.7); background-size: cover; background-position: center; }
.shot span { position: absolute; left: 0; right: 0; bottom: -62px; text-align: center; font-family: Rye; color: #20120c; font-size: 34px; }
.snow { position: absolute; inset: 0; pointer-events: none; }
`;
const snow = (W, H, n) => { let s = 7, R = () => (s = (s * 16807) % 2147483647) / 2147483647, o = ''; for (let i = 0; i < n; i++) { const r = 1.5 + R() * 4.5; o += `<circle cx="${R() * W}" cy="${R() * H}" r="${r}" fill="#fff" opacity="${0.35 + R() * 0.55}"/>`; } return `<svg class="snow" viewBox="0 0 ${W} ${H}">${o}</svg>`; };
const trophy = `<svg viewBox="0 0 64 64" style="height:1em;vertical-align:-.12em;margin-right:.2em"><path fill="#ffd56a" d="M18 6h28v4h9v6c0 8-6 14-13 15-2 5-5 8-8 9v7h7v5H23v-5h7v-7c-3-1-6-4-8-9-7-1-13-7-13-15v-6h9zm0 9h-5v1c0 4 3 8 6 9-1-3-1-6-1-10zm28 0c0 4 0 7-1 10 3-1 6-5 6-9v-1z"/></svg>`;
const header = `
<div class="bg" style="background-image:url(/public/img/lsx/granny.jpg);filter:blur(14px) brightness(.55);transform:scale(1.08)"></div>
<div style="position:absolute;left:860px;top:-25px;width:1200px;height:675px;background:url(/public/img/lsx/granny.jpg) center/cover;-webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 18%,#000 86%,transparent 100%)"></div>
<div class="shade" style="background:linear-gradient(90deg,rgba(5,8,18,.75) 0%,rgba(5,8,18,.9) 22%,rgba(5,8,18,.75) 52%,rgba(5,8,18,0) 66%)"></div>
<div style="position:absolute;left:510px;top:0;height:640px;width:1100px;display:flex;flex-direction:column;justify-content:center">
  <div class="logos" style="font-size:80px"><img src="/public/img/granny-logo.png" style="height:150px"><span class="x">×</span><img src="/public/img/dbd-logo.png" style="height:118px"></div>
  <div class="tag" style="font-size:90px;margin-top:16px;white-space:nowrap">${trophy}THE TOURNAMENT</div>
  <div style="font-size:44px;margin-top:8px;letter-spacing:.05em;white-space:nowrap">FASTEST BOT MATCH WINS · <span style="color:#ffd56a">10 – 12 DEC</span> · UPDATE 1.8.0</div>
</div>
${snow(2560, 640, 300)}`;
const devlog = `
<div class="bg" style="background-image:url(/public/img/lsx/granny.jpg)"></div>
<div class="shade" style="background:linear-gradient(90deg,rgba(5,8,18,.96) 0%,rgba(5,8,18,.9) 34%,rgba(5,8,18,.2) 60%,rgba(5,8,18,0) 80%),linear-gradient(0deg,rgba(5,8,18,.9),rgba(5,8,18,0) 40%)"></div>
<div style="position:absolute;left:120px;top:70px;width:1500px">
  <div class="logos" style="font-size:110px"><img src="/public/img/granny-logo.png" style="height:180px"><span class="x">×</span><img src="/public/img/dbd-logo.png" style="height:145px"></div>
  <div style="font-size:64px;letter-spacing:.12em;color:#bcd2ff;margin-top:28px">UPDATE 1.8.0 · THE CHRISTMAS UPDATE</div>
  <div class="tag" style="font-size:132px;line-height:1.05;margin-top:10px">${trophy}THE<br>TOURNAMENT</div>
  <div style="font-size:52px;line-height:1.22;margin-top:22px;max-width:1350px">Win a bot match <span style="color:#ffd56a">as fast as you can</span>: any killer, any mode. The fastest run wins a <span style="color:#ffd56a">Discord profile effect</span> (worth under $8, Discord members only).</div>
  <div style="font-size:42px;margin-top:30px;white-space:nowrap"><span class="chip"><b>10 – 12 DEC</b> · ENDS 11:59 PM</span><span class="chip"><b>NEW MAP</b> · MISTLETOE LANE</span><span class="chip"><b>MATCH TIMER</b></span><span class="chip"><b>CHRISTMAS</b> THEME</span></div>
</div>
<div class="shot" style="left:120px;top:1100px;width:480px;height:270px;transform:rotate(-2deg);background-image:url(/tools/test/art/x180/street.jpg)"></div>
<div class="shot" style="left:660px;top:1090px;width:480px;height:270px;transform:rotate(1.5deg);background-image:url(/tools/test/art/x180/dinner.jpg)"></div>
<div class="shot" style="left:1200px;top:1105px;width:480px;height:270px;transform:rotate(-1deg);background-image:url(/tools/test/art/x180/tree.jpg)"></div>
${snow(2560, 1440, 420)}`;
const yt = `
<div class="bg" style="background-image:url(/public/img/lsx/granny.jpg);background-size:auto 122%;background-position:30% 18%"></div>
<div class="shade" style="background:linear-gradient(90deg,rgba(5,8,18,.95) 0%,rgba(5,8,18,.82) 40%,rgba(5,8,18,0) 62%)"></div>
<div style="position:absolute;left:46px;top:30px;width:760px">
  <div class="logos" style="font-size:40px"><img src="/public/img/granny-logo.png" style="height:84px"><span class="x">×</span><img src="/public/img/dbd-logo.png" style="height:64px"></div>
  <div style="font-size:60px;letter-spacing:.1em;white-space:nowrap;margin-top:26px;color:#e8eefc;text-shadow:0 3px 12px #000">UPDATE 1.8.0 · <span style="color:#ff5a4e">10–12 DEC</span></div>
  <div style="position:relative;font-size:200px;line-height:.82;letter-spacing:.01em;margin-top:2px">
    <span style="position:absolute;left:0;top:0;color:transparent;-webkit-text-stroke:22px #120404;filter:drop-shadow(0 8px 18px rgba(0,0,0,.9))">TOURNAMENT</span>
    <span style="position:relative;background:linear-gradient(180deg,#fff4c8 0%,#ffd56a 38%,#e8902a 70%,#a8321c 100%);-webkit-background-clip:text;background-clip:text;color:transparent">TOURNAMENT</span>
  </div>
  <div style="display:inline-block;margin-top:26px;font-size:66px;letter-spacing:.04em;padding:.06em .4em 0;background:#b3141a;box-shadow:0 8px 24px rgba(0,0,0,.7);transform:rotate(-2deg)">${trophy}FASTEST WINS</div>
</div>
${snow(1280, 720, 140)}`;

// the second channel's thumbnail: an in-engine close-up (BG=path under the repo root), the map's name, almost nothing else
const yt2 = `
<div class="bg" style="background-image:url(${process.env.BG || '/public/img/lsx/nosferatu.jpg'});background-size:cover;background-position:${process.env.BGPOS || '70% 40%'};filter:contrast(1.15) saturate(1.05)"></div>
<div class="shade" style="background:linear-gradient(90deg,rgba(3,2,6,.94) 0%,rgba(3,2,6,.75) 36%,rgba(3,2,6,0) 60%),radial-gradient(ellipse at 70% 45%,rgba(0,0,0,0) 30%,rgba(0,0,0,.55) 100%)"></div>
<div style="position:absolute;left:52px;top:0;height:720px;display:flex;flex-direction:column;justify-content:center;width:700px">
  <div style="align-self:flex-start;font-size:54px;letter-spacing:.12em;padding:.06em .4em 0;background:#b3141a;box-shadow:0 8px 24px rgba(0,0,0,.7);transform:rotate(-2deg)">NEW MAP</div>
  <div style="font-size:196px;line-height:.84;margin-top:26px;letter-spacing:.01em;color:#f3f1ee;-webkit-text-stroke:3px #3a0505;paint-order:stroke fill;text-shadow:0 8px 0 #5c0a0a,0 0 40px rgba(180,20,20,.55),0 12px 30px rgba(0,0,0,.95)">MISTLETOE<br>LANE</div>
</div>
${snow(1280, 720, 110)}`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${kind === 'header' ? header : kind === 'yt' ? yt : kind === 'yt2' ? yt2 : devlog}</body></html>`;
const srv = http.createServer(async (q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/p.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(html); } try { const b = await readFile(join(ROOT, u)); r.writeHead(200, { 'content-type': { '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' }[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const br = await chromium.launch(); const pg = await br.newPage({ viewport: kind === 'header' ? { width: 2560, height: 640 } : kind.startsWith('yt') ? { width: 1280, height: 720 } : { width: 2560, height: 1440 } });
await pg.goto(`http://localhost:${srv.address().port}/p.html`); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(600);
await pg.screenshot({ path: out }); await br.close(); srv.close(); console.log('wrote', out);
