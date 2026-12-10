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
const shots = await pg.evaluate(async (ONLY) => {
  const s = window.__nb.session, g = s.game, S = s.sim.S, K = S.players.find(p => p.role === 'killer');
  const out = []; for (let i = 0; i < 20; i++) g.frame(1 / 30);
  out.push(g.renderer.domElement.toDataURL('image/jpeg', 0.85));
  s.sim.update = () => {}; s.bots.update = () => {};
  const WM = await import('/public/js/world.js');
  const shoot = (x, y, z, lx, ly, lz) => { g.camera.position.set(x, y, z); g.camera.lookAt(lx, ly, lz); for (let i = 0; i < 12; i++) WM.updateLightPool(g.W, g.camera.position, 0.25); g.renderer.render(g.scene, g.camera); return g.renderer.domElement.toDataURL('image/jpeg', 0.85); };
  const f = { x: Math.sin(K.yaw), z: Math.cos(K.yaw) };
  out.push(shoot(K.x + f.x * 3, 1.7, K.z + f.z * 3, K.x, 1.2, K.z));
  out.push(shoot(0, 40, 62, 0, 0, 0)); out.push(shoot(34, 4, 34, 0, 3, 0));
  // Mistletoe Lane: inside every house (from the front door, from the dining room), the town tree, the set pieces
  const M = s.sim.M || g.M, info = { houses: (M.xhouses || []).length, draws: 0 };
  for (const h of (M.xhouses || []).slice(0, +(window.__NH || 3))) {
    const r0 = h.rooms[0], r1 = h.rooms[h.rooms.length - 1], c0 = [(r0.x0 + r0.x1) / 2, (r0.z0 + r0.z1) / 2], c1 = [(r1.x0 + r1.x1) / 2, (r1.z0 + r1.z1) / 2];
    if (h.door) out.push(shoot(h.door[0] + (h.door[0] - c0[0]) * 0.15, 1.7, h.door[1] + (h.door[1] - c0[1]) * 0.15, c0[0], 1.0, c0[1]));
    out.push(shoot(c0[0] + (c0[0] - c1[0]) * 0.35, 1.8, c0[1] + (c0[1] - c1[1]) * 0.35, c1[0], 0.8, c1[1]));
    out.push(shoot(c1[0] + (c1[0] - c0[0]) * 0.3, 2.2, c1[1] + (c1[1] - c0[1]) * 0.3, c0[0], 0.6, c0[1]));
    out.push(shoot(h.x1 + 7, 4, h.z1 + 7, (h.x0 + h.x1) / 2, 1.5, (h.z0 + h.z1) / 2));
    out.push(shoot(c1[0] + 0.01, 2.9, c1[1], c1[0], 0, c1[1]));
  }
  if (ONLY) return { out, info };
  for (const v of M.visual.filter(v => v.type === 'xg' && ['towntree', 'carolers', 'deadsanta', 'snowman', 'reindeer', 'stall', 'garagemsg', 'organs', 'garland'].includes(v.k)).slice(0, 12)) {
    const d = v.k === 'towntree' ? 10 : 4.5; out.push(shoot(v.x + Math.sin(v.yaw || 0) * d + 1, v.k === 'towntree' ? 4 : 2.2, v.z + Math.cos(v.yaw || 0) * d + 1, v.x, v.k === 'towntree' ? 3 : 0.6, v.z)); info[v.k] = (info[v.k] || 0) + 1;
  }
  info.draws = g.renderer.info.render.calls; info.tris = g.renderer.info.render.triangles;
  return { out, info, snow: !!(g.W.fx && g.W.fx.snow), winter: !!(g.W.look && g.W.look.winter) };
}, !!process.env.ONLY);
const fs = await import('node:fs'); shots.out.forEach((d, i) => fs.writeFileSync(`${pre}${i}.jpg`, Buffer.from(d.split(',')[1], 'base64')));
console.log('info', JSON.stringify(shots.info)); console.log('shots', shots.out.length, 'snow', shots.snow, 'winter', shots.winter, 'errors', errs);
await br.close(); srv.close();
