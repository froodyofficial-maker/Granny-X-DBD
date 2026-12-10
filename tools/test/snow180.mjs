// 1.8.0 Christmas theme in a match (unbundled game, date faked to 10 Dec 2026): node snow180.mjs killer map prefix
// shots: the player's own view (a survivor), the killer from the front, the map from above and from the side
import { chromium } from 'playwright';
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, extname } from 'node:path';
const ROOT = '/home/user/granny-x-dbd';
const [killer = 'granny', map = 'granny', pre = 'sn'] = process.argv.slice(2);
const srv = http.createServer(async (q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); try { const b = await readFile(join(ROOT, u)); r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const ctx = await br.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript((Q) => { window.__now = Date.UTC(2026, 11, 10, 16); localStorage.setItem('gdbd_profile', JSON.stringify({ seen: { intro: true, help: true, tut: true }, killer: { char: 'granny', perks: [] }, survivor: { char: 'mara', perks: [] }, lastVersion: '1.8.0', cupSeenFinal: 1 })); localStorage.setItem('gdbd_settings', JSON.stringify({ quality: Q, name: 'Tester' })); window.__nbNoRTC = true; window.__nbMqtt = ['ws://127.0.0.1:1']; }, process.env.Q || 'medium');
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(`http://localhost:${srv.address().port}/public/index.html`);
await pg.waitForFunction(() => window.__nb && document.querySelector('#mainnav button'), null, { timeout: 200000 });
await pg.waitForTimeout(4000); await pg.evaluate(() => { const c = document.getElementById('cup-ann'); if (c) c.remove(); });
await pg.evaluate(() => { const a = document.getElementById('aw-ok'); if (a) a.click(); document.getElementById('announce').classList.add('hidden'); }); await pg.waitForTimeout(500);
await pg.click('#mainnav button[data-act="play-survivor"]', { force: true }); await pg.waitForTimeout(800); await pg.screenshot({ path: pre + '_menu.png' }); await pg.waitForTimeout(500);
await pg.evaluate(([map, killer]) => { const A = document.getElementById('announce'); if (A) A.classList.add('hidden'); const set = (id, v) => { const e = document.getElementById(id); if (!e) return; const m = document.getElementById('bots-gm'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }; const m = document.getElementById('bots-gm'); if (m) { m.value = 'classic'; m.dispatchEvent(new Event('change', { bubbles: true })); } set('bots-map', map); set('bots-killer', killer); }, [map, killer]); await pg.waitForTimeout(300);
await pg.evaluate(() => document.getElementById('btn-bots-start').click());
await pg.waitForFunction(() => window.__nb.session && window.__nb.session.game && window.__nb.session.sim && window.__nb.session.sim.S.t > 3, null, { timeout: 300000 });
const shots = await pg.evaluate(async () => {
  const s = window.__nb.session, g = s.game, S = s.sim.S, K = S.players.find(p => p.role === 'killer');
  const out = []; for (let i = 0; i < 20; i++) g.frame(1 / 30);
  out.push(g.renderer.domElement.toDataURL('image/jpeg', 0.85));
  s.sim.update = () => {}; s.bots.update = () => {};
  const shoot = (x, y, z, lx, ly, lz) => { g.camera.position.set(x, y, z); g.camera.lookAt(lx, ly, lz); g.renderer.render(g.scene, g.camera); return g.renderer.domElement.toDataURL('image/jpeg', 0.85); };
  const f = { x: Math.sin(K.yaw), z: Math.cos(K.yaw) };
  out.push(shoot(K.x + f.x * 3, 1.7, K.z + f.z * 3, K.x, 1.2, K.z));
  out.push(shoot(0, 40, 62, 0, 0, 0)); out.push(shoot(34, 4, 34, 0, 3, 0));
  return { out, snow: !!(g.W.fx && g.W.fx.snow), winter: !!(g.W.look && g.W.look.winter) };
});
const fs = await import('node:fs'); shots.out.forEach((d, i) => fs.writeFileSync(`${pre}${i}.jpg`, Buffer.from(d.split(',')[1], 'base64')));
console.log('shots', shots.out.length, 'snow', shots.snow, 'winter', shots.winter, 'errors', errs);
await br.close(); srv.close();
