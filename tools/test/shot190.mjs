// 1.9.0 in-match pictures + sound check on the unbundled game: Q=high VW=1280 VH=720 MOB= node shot190.mjs <map> <killer> <outprefix>
import { chromium } from 'playwright';
import http from 'node:http'; import { readFile, writeFile } from 'node:fs/promises'; import { join, extname } from 'node:path';
const ROOT = '/home/user/granny-x-dbd', [map = 'granny', killer = 'granny', out = '/tmp/s'] = process.argv.slice(2), E = process.env, t0 = Date.now();
const T = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const srv = http.createServer(async (q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); try { const b = await readFile(join(ROOT, u)); r.writeHead(200, { 'content-type': T[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await br.newContext({ viewport: { width: +(E.VW || 1120), height: +(E.VH || 630) } });
await ctx.addInitScript(([Q, MOB, K, THEME]) => { window.__now = Date.UTC(2027, 0, 20); if (MOB) window.__forceTouch = true;
  localStorage.setItem('gdbd_profile', JSON.stringify({ seen: { intro: true, help: true, tut: true }, killer: { char: K, perks: [] }, survivor: { char: 'mara', perks: [] }, lastVersion: '1.9.0', cupSeenFinal: 1 }));
  localStorage.setItem('gdbd_settings', JSON.stringify({ quality: Q, name: 'Tester', matchTimer: false, theme: THEME || 'none', autoFs: false })); window.__nbNoRTC = true; window.__noTitle = true; window.__nbMqtt = ['ws://127.0.0.1:1']; }, [E.Q || 'high', E.MOB, killer, E.THEME]);
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (/error|warn/.test(m.type()) && !/WebSocket|GPU stall|404|ERR_/.test(m.text())) errs.push(m.text().slice(0, 200)); });
await pg.goto(`http://localhost:${srv.address().port}/public/index.html`);
await pg.waitForFunction(() => window.__nb && document.querySelector('#mainnav button'), null, { timeout: 60000 });
if (E.MENU) { await pg.waitForTimeout(+(E.MWAIT || 9000)); await pg.screenshot({ path: out + '_menu.png' }); }
await pg.evaluate(() => { document.getElementById('cup-ann')?.remove(); document.getElementById('aw-ok')?.click(); });
if (E.MENU !== 'only') {
await pg.evaluate(([m, k]) => { document.querySelector('#mainnav button[data-act="play-survivor"]').click(); const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }; set('bots-gm', 'classic'); set('bots-map', m); set('bots-killer', k); document.getElementById('btn-bots-start').click(); }, [map, killer]);
await pg.waitForFunction(() => window.__nb.session && window.__nb.session.game && window.__nb.session.sim && window.__nb.session.sim.S.t > 1.5, null, { timeout: 100000 });
console.log('in match', ((Date.now() - t0) / 1000).toFixed(0) + 's');
const R = await pg.evaluate(async (N) => {
  const s = window.__nb.session, g = s.game, S = s.sim.S, M = g.M, me = S.players.find(p => p.id === 'me'), K = S.players.find(p => p.role === 'killer'), oth = S.players.filter(p => p.role === 'survivor' && p !== me); s.sim.update = () => {}; s.bots.update = () => {};
  const out = {}, cr = g.composer && g.composer.render.bind(g.composer), rr = g.renderer.render; // settle(): the frame's logic without drawing
  const settle = n => { if (g.composer) g.composer.render = () => {}; else g.renderer.render = () => {}; for (let i = 0; i < n; i++) { g.drT = -1e9; g.frame(1 / 30); } if (g.composer) g.composer.render = cr; else g.renderer.render = rr; };
  const snap = () => { g.drT = -1e9; g.frame(1 / 30); return g.renderer.domElement.toDataURL('image/jpeg', 0.92); };
  // 0 a chase: me running from the killer; 1 a teammate at a generator, one wounded; 2 the hook; 3 wide
  const G = M.gens[0], gx = me.x, gz = me.z, f = { x: Math.sin(me.yaw), z: Math.cos(me.yaw) };
  out.play = (() => { settle(6); return snap(); })();
  let cam = null; window.__cine = gg => { if (!cam) return; gg.camera.position.set(...cam[0]); gg.camera.fov = cam[2] || 50; gg.camera.updateProjectionMatrix(); gg.camera.lookAt(...cam[1]); };
  const open = (x, z, r) => !M.boxes.some(b => Math.abs(b.x - x) < b.hx + r && Math.abs(b.z - z) < b.hz + r) && !(M.circles || []).some(c => Math.hypot(c.x - x, c.z - z) < c.r + r) && !(M.isIndoors && M.isIndoors(x, z));
  let c = null; for (let i = 0; i < 4000 && !c; i++) { const x = (Math.random() - 0.5) * M.half * 1.2, z = (Math.random() - 0.5) * M.half * 1.2; if ([0, 1, 2, 3, 4, 5].every(k => open(x + (k - 1) * 1.5, z, 1.2) && open(x + (k - 1) * 1.5, z + 2.5, 1.0))) c = { x, z }; }
  if (c) {
    Object.assign(me, { x: c.x + 3.4, z: c.z, yaw: Math.PI / 2, mv: 2, fl: 0 }); Object.assign(K, { x: c.x, z: c.z + 0.3, yaw: Math.PI / 2, mv: 1, fl: 0 }); oth[0] && Object.assign(oth[0], { x: c.x + 1.6, z: c.z - 1.4, yaw: Math.PI / 2, mv: 2, hp: 1, fl: 0 });
    window.__pin = [[me, me.x], [K, K.x], oth[0] && [oth[0], oth[0].x]].filter(Boolean);
    cam = [[c.x + 6.6, 1.25, c.z + 2.3], [c.x + 1.6, 1.2, c.z - 0.2], 48];
    for (let i = 0; i < 26; i++) { for (const [p, x0] of window.__pin) p.x = x0 - (26 - i) * 0.11; settle(1); } if (N < 2) out.chase = snap();
    if (N === 1) { const T = window.__THREE, rc = new T.Raycaster(), seen = {}; g.scene.updateMatrixWorld(true); for (let a = 0; a < 700; a++) { rc.setFromCamera(new T.Vector2(Math.random() * 2 - 1, Math.random() * 1.6 - 0.9), g.camera); const h = rc.intersectObjects(g.scene.children, true).filter(q => q.object.visible && !q.object.isSprite)[0]; if (!h) continue; let n = h.object.name || h.object.type; for (let q = h.object.parent, d = 0; q && d < 3; q = q.parent, d++) n += '<' + (q.name || q.type); const mt = h.object.material; n += ' ' + (mt && (mt.name || (mt.color && mt.color.getHexString()))) + ' v' + h.object.geometry.attributes.position.count + (h.object.isInstancedMesh ? ' inst' : '') + ' map:' + (mt && mt.map && (mt.map.name || (mt.map.image && mt.map.image.width))); seen[n] = (seen[n] || 0) + 1; } out.ray = JSON.stringify(Object.entries(seen).sort((x, y) => y[1] - x[1]).slice(0, 26), null, 0); }
    cam = [[me.x + 1.5, 1.62, me.z + 0.9], [me.x, 1.5, me.z], 38]; for (const [p] of window.__pin) p.mv = 0; settle(12); if (N < 2) out.face = snap();
  }
  const o = oth[1] || oth[0]; let a = Math.atan2(-G.x, -G.z); for (let i = 0; i < 24; i++) { const b = a + i * 0.26; if (open(G.x + Math.sin(b) * 1.1, G.z + Math.cos(b) * 1.1, 0.3) && open(G.x + Math.sin(b + 0.9) * 3.4, G.z + Math.cos(b + 0.9) * 3.4, 0.4)) { a = b; break; } }
  Object.assign(o, { x: G.x + Math.sin(a) * 1.05, z: G.z + Math.cos(a) * 1.05, yaw: a + Math.PI, fl: 0, act: { k: 'repair', i: 0, t: 0 }, mv: 0 }); S.gens[0].n = 1; S.gens[0].p = 0.6;
  cam = [[G.x + Math.sin(a + 0.95) * 3.3, 1.5, G.z + Math.cos(a + 0.95) * 3.3], [G.x + Math.sin(a) * 0.5, 0.95, G.z + Math.cos(a) * 0.5], 46]; settle(26); if (N < 2) out.gen = snap();
  cam = [[M.half * 0.55, 7, M.half * 0.6], [0, 1, 0], 55]; settle(4); if (N < 2) out.wide = snap();
  if (N > 1) { // the hook, a carry, and (Mistletoe Lane) two rooms with people in them
    const h = M.cages[0], v = oth[2] || oth[0]; Object.assign(v, { st: 'caged', cage: 0, x: h.x, z: h.z, act: null, mv: 0, hp: 1, fl: 0, stage: 1 }); S.cages[0] = v.id; const y0 = v.yaw || 0;
    let b = 0; for (let i = 0; i < 24; i++) { const q = y0 + i * 0.26; if (open(h.x + Math.sin(q) * 3, h.z + Math.cos(q) * 3, 0.4)) { b = q; break; } } cam = [[h.x + Math.sin(b) * 3, 1.5, h.z + Math.cos(b) * 3], [h.x, 1.45, h.z], 46]; settle(30); out.hook = snap();
    const w = oth[0]; Object.assign(K, { x: c ? c.x : 0, z: c ? c.z : 0, yaw: 0.4, carry: w.id, mv: 1, fl: 0 }); Object.assign(w, { st: 'carried', carriedBy: K.id, hp: 0, x: K.x, z: K.z, act: null }); cam = [[K.x + 2.2, 1.6, K.z + 2.6], [K.x, 1.3, K.z], 44]; settle(26); out.carry = snap();
    const R0 = (M.xhouses || []).filter(q => !q.garage); for (const i of [0, 1, 2]) if (R0[i]) { const r = R0[i].rooms[i % R0[i].rooms.length]; Object.assign(me, { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }); cam = [[r.x0 + 0.5, 1.9, r.z0 + 0.5], [(r.x0 + r.x1) / 2, 0.7, (r.z0 + r.z1) / 2], 78]; settle(8); out['room' + i] = snap(); }
  }
  g.frame(1 / 30); out.info = JSON.stringify({ calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, tex: g.renderer.info.memory.textures, geo: g.renderer.info.memory.geometries });
  return out;
}, +(E.RAY || 0));
for (const k in R) if (k === 'ray') console.log(R[k].replace(/\],\[/g, '\n')); else if (k === 'info') console.log(map, killer, E.Q || 'high', R[k]); else await writeFile(`${out}_${k}.jpg`, Buffer.from(R[k].split(',')[1], 'base64'));
}
if (E.SND) {
  const r = await pg.evaluate(async () => {
    const A = await import('/public/js/audio.js'), S = A.sound; S.init(); await S.ctx.resume(); await A.loadBank(); const an = S.ctx.createAnalyser(); an.fftSize = 32768; S.master.connect(an); const d = new Float32Array(32768), res = {};
    S.ambience(false); S.terror(0, 0); window.__nb.session && (window.__nb.session.game.updateAudio = () => {}); S.occ = null; await new Promise(q => setTimeout(q, 1500));
    for (const [n, o] of [['click'], ['reward'], ['hit', { pitch: 1.15 }], ['hit', { pitch: 0.75, down: true }], ['scream', { pitch: 1.3 }], ['scream', { pitch: 0.8 }], ['genfail'], ['gen'], ['drop'], ['vault', { fast: true }], ['caged'], ['whisper'], ['shotgun'], ['fade', { on: true }], ['trap'], ['sc-warn'], ['sc-great'], ['step', { surf: 'wood' }], ['lightsout'], ['powered']]) { S.live = 0; S.play(n, S.lx + 3, S.lz, o || {}); await new Promise(q => setTimeout(q, 420)); an.getFloatTimeDomainData(d); let p = 0; for (const v of d) p = Math.max(p, Math.abs(v)); res[n + (o ? JSON.stringify(o) : '')] = +p.toFixed(3); }
    return { info: A.bankInfo(), res };
  });
  console.log('sound', JSON.stringify(r));
}
console.log('errors', errs.length, [...new Set(errs)].slice(0, 6), ((Date.now() - t0) / 1000).toFixed(0) + 's'); await br.close(); srv.close();
