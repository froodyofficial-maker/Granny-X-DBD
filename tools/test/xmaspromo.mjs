// 1.8.0 promo: the in-engine part (0 - 10.71 s at 24 fps) on Mistletoe Lane: node xmaspromo.mjs outdir [from] [to]
import { chromium } from 'playwright';
import http from 'node:http'; import { readFile, writeFile, mkdir } from 'node:fs/promises'; import { join, extname } from 'node:path';
const ROOT = '/home/user/granny-x-dbd';
const [out = 'promo', F0 = '0', F1 = '256'] = process.argv.slice(2), SET = +(process.env.SET || 1), DT = 1 / +(process.env.FPS || 24);
await mkdir(out, { recursive: true });
const srv = http.createServer(async (q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); try { const b = await readFile(join(ROOT, u)); r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const ctx = await br.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript((Q) => { window.__now = Date.UTC(2026, 11, 10, 16); localStorage.setItem('gdbd_profile', JSON.stringify({ seen: { intro: true, help: true, tut: true }, killer: { char: 'granny', perks: [] }, survivor: { char: 'mara', perks: [] }, lastVersion: '1.8.0', cupSeenFinal: 1 })); localStorage.setItem('gdbd_settings', JSON.stringify({ quality: Q, name: 'Tester', matchTimer: false, fps: false })); window.__nbNoRTC = true; window.__nbMqtt = ['ws://127.0.0.1:1']; }, process.env.Q || 'high');
await ctx.addInitScript(S => { window.__SET = S; }, SET);
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(`http://localhost:${srv.address().port}/public/index.html`);
await pg.waitForFunction(() => window.__nb && document.querySelector('#mainnav button'), null, { timeout: 200000 });
await pg.waitForTimeout(4000); await pg.evaluate(() => { document.getElementById('cup-ann')?.remove(); document.getElementById('aw-ok')?.click(); document.getElementById('announce')?.classList.add('hidden'); });
await pg.click('#mainnav button[data-act="play-survivor"]', { force: true }); await pg.waitForTimeout(800);
await pg.evaluate(() => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }; set('bots-gm', 'classic'); set('bots-map', 'xmas'); set('bots-killer', 'granny'); document.getElementById('btn-bots-start').click(); });
await pg.waitForFunction(() => window.__nb.session && window.__nb.session.game && window.__nb.session.sim && window.__nb.session.sim.S.t > 2, null, { timeout: 300000 });
const plan = await pg.evaluate(() => {
  const s = window.__nb.session, g = s.game, S = s.sim.S, M = s.sim.M || g.M; s.sim.update = () => {}; s.bots.update = () => {};
  const K = S.players.find(p => p.role === 'killer'); window.__K = K;
  for (const p of S.players) if (p !== K) { p.x = 900; p.z = 900; }
  const hs = M.xhouses.filter(h => !h.garage), lamps = M.visual.filter(v => v.k === 'xlamp'), snowmen = M.visual.filter(v => ['snowman', 'garland', 'deadsanta', 'carolers', 'towntree'].includes(v.k));
  // the street: the x-street at z=-30 or 30, whichever has more houses along it
  const along = z => hs.filter(h => Math.abs((h.z0 + h.z1) / 2 - z) < 14).length, sz = along(-30) >= along(30) ? -30 : 30;
  // a house on that street for the dinner
  const h = hs.slice().sort((a, b) => Math.abs((a.z0 + a.z1) / 2 - sz) - Math.abs((b.z0 + b.z1) / 2 - sz))[0];
  const r0 = h.rooms[0], r1 = h.rooms[1], c0 = [(r0.x0 + r0.x1) / 2, (r0.z0 + r0.z1) / 2], c1 = [(r1.x0 + r1.x1) / 2, (r1.z0 + r1.z1) / 2];
  const lamp = lamps.slice().sort((a, b) => Math.abs(a.z - sz) - Math.abs(b.z - sz) || Math.abs(a.x) - Math.abs(b.x))[0] || { x: 0, z: sz + 2.6 };
  window.__P = { sz, c0, c1, lamp: { x: lamp.x, z: lamp.z }, props: snowmen.slice(0, 6).map(v => ({ k: v.k, x: v.x, z: v.z, yaw: v.yaw })) };
  return window.__P;
});
console.log('plan', JSON.stringify(plan));
await pg.evaluate(() => {
  const s = window.__nb.session, g = s.game, P = window.__P, K = window.__K, T = window.__THREE;
  const ease = t => t * t * (3 - 2 * t), L = (a, b, t) => a + (b - a) * t, LV = (a, b, t) => a.map((v, i) => L(v, b[i], t));
  // shots: [from frame, to frame, cam0, cam1, look0, look1, fov, killer {x,z,yaw} | null]
  const sz = P.sz, side = sz < 0 ? 1 : -1, lx = P.lamp.x, lz = P.lamp.z, kx = lx + 1.2, kz = sz + side * 0.2;
  const toward = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  const pr = P.props[0] || { x: 10, z: 10 }, pr2 = P.props[1] || pr;
  window.__SHOTS = [
    [0, 77, [-50, 1.7, sz + 0.4], [-34, 1.5, sz + 0.2], [-30, 2.2, sz], [-14, 1.6, sz], 55, null],
    [77, 154, [L(P.c0[0], P.c1[0], -0.45), 1.75, L(P.c0[1], P.c1[1], -0.45)], [L(P.c0[0], P.c1[0], 0.15), 1.55, L(P.c0[1], P.c1[1], 0.15)], [P.c1[0], 0.85, P.c1[1]], [P.c1[0], 0.8, P.c1[1]], 55, null],
    [154, 206, [kx + 9, 1.2, kz - side * 0.8], [kx + 5.2, 1.35, kz - side * 0.5], [kx, 1.5, kz], [kx, 1.55, kz], 45, { x: kx, z: kz, yaw: toward(kx, kz, kx + 8, kz) }],
    [206, 220, [pr.x + 3, 1.6, pr.z + 3], [pr.x + 2.2, 1.4, pr.z + 2.2], [pr.x, 0.8, pr.z], [pr.x, 0.8, pr.z], 50, null],
    [220, 234, [pr2.x - 3, 1.8, pr2.z + 2.5], [pr2.x - 2.2, 1.6, pr2.z + 1.8], [pr2.x, 0.7, pr2.z], [pr2.x, 0.7, pr2.z], 50, null],
    [234, 257, [kx + 2.6, 1.55, kz - side * 0.1], [kx + 1.25, 1.62, kz], [kx, 1.62, kz], [kx, 1.66, kz], 38, { x: kx, z: kz, yaw: toward(kx, kz, kx + 8, kz) }],
  ];
  if (window.__SET === 2) {
    const M = s.sim.M || g.M, vis = k => M.visual.filter(v => v.type === 'xg' && v.k === k);
    const orbit = (v, f0, f1, d, h0, h1, ly, a0, a1, fov = 50) => { const y = v.yaw || 0; return [f0, f1, [v.x + Math.sin(y + a0) * d, h0, v.z + Math.cos(y + a0) * d], [v.x + Math.sin(y + a1) * d * 0.8, h1, v.z + Math.cos(y + a1) * d * 0.8], [v.x, ly, v.z], [v.x, ly, v.z], fov, null]; };
    const car = vis('carolers')[0], santa = vis('deadsanta')[0], snow = vis('snowman').find(v => v.head) || vis('snowman')[0], tree = vis('towntree')[0] || { x: 0, z: 0 };
    const gar = M.xhouses.find(h => h.garage), gc = gar ? [(gar.x0 + gar.x1) / 2, (gar.z0 + gar.z1) / 2] : [0, 0], gy = gar ? gar.yaw : 0, fx = Math.sin(gy), fz = Math.cos(gy);
    const S2 = [];
    if (car) S2.push(orbit(car, 0, 24, 5.2, 2.3, 1.7, 0.7, 0.5, 0.15));
    if (santa) S2.push(orbit(santa, 24, 48, 4.4, 2.0, 1.5, 0.3, 1.2, 0.8));
    S2.push([48, 72, [gc[0] + fx * 6.5, 1.7, gc[1] + fz * 6.5], [gc[0] + fx * 3.6, 1.5, gc[1] + fz * 3.6], [gc[0], 1.0, gc[1]], [gc[0], 0.95, gc[1]], 50, null]);
    if (snow) S2.push(orbit(snow, 72, 92, 3.4, 1.8, 1.6, 1.3, -0.3, 0.05, 45));
    S2.push([92, 128, [tree.x + 6, 2.2, tree.z - 14], [tree.x + 2, 30, tree.z - 52], [tree.x + 4, 2, tree.z], [tree.x, 0, tree.z - 4], 55, null]);
    window.__SHOTS = S2;
  }
  window.__F = 0;
  window.__cine = (gg) => {
    const f = window.__F, sh = window.__SHOTS.find(q => f >= q[0] && f < q[1]) || window.__SHOTS[window.__SHOTS.length - 1];
    const t = ease(Math.min(1, (f - sh[0]) / (sh[1] - sh[0]))), c = LV(sh[2], sh[3], t), l = LV(sh[4], sh[5], t);
    gg.camera.position.set(...c); gg.camera.fov = sh[6]; gg.camera.updateProjectionMatrix(); gg.camera.lookAt(...l);
  };
  window.__setK = () => { const sh = window.__SHOTS.find(q => window.__F >= q[0] && window.__F < q[1]); if (sh && sh[7]) { K.x = sh[7].x; K.z = sh[7].z; K.yaw = sh[7].yaw; } else { K.x = 950; K.z = 950; } };
  for (let i = 0; i < 30; i++) { window.__setK(); g.frame(1 / 24); }
  window.__shots = window.__SHOTS.map(q => [q[0], q[1]]);
});
for (let f = +F0; f <= +F1; f += +(process.env.STEP || 1)) {
  const d = await pg.evaluate(async ([f, DT]) => { const g = window.__nb.session.game; window.__F = f; window.__setK(); const W = await import('/public/js/world.js'); W.updateLightPool(g.W, g.camera.position, 0.5); g.frame(DT); return g.renderer.domElement.toDataURL('image/jpeg', 0.92); }, [f, DT]);
  await writeFile(join(out, 'f' + String(f).padStart(4, '0') + '.jpg'), Buffer.from(d.split(',')[1], 'base64'));
  if (f % 24 === 0) console.log('frame', f, errs.length ? errs : '');
}
console.log('done', errs); await br.close(); srv.close();
