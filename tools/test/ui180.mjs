// 1.8.0: the Christmas theme + the Christmas Cup, in the unbundled game (public/index.html), date faked to 10 Dec 2026 16:00 UTC,
// against the local relay (node broker.mjs first). A GTA VI theme owner whose theme was on: switched to Christmas once,
// still owns GTA VI. Screens: the announcement, the menu, the Cup panel with a board (fake entries published with real
// seals + one hand-made entry with a wrong seal that must not show), Settings > Theme, Store > Add-ons, the loading
// screen, then a Cup result. node ui180.mjs outdir
import { chromium } from 'playwright';
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, extname } from 'node:path';
const ROOT = '/home/user/granny-x-dbd', OUT = process.argv[2] || '.';
const NOW = +(process.env.NOW || Date.UTC(2026, 11, 10, 16));
const srv = http.createServer(async (q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); try { const b = await readFile(join(ROOT, u)); r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' }[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await br.newContext({ viewport: { width: +(process.env.VW || 1280), height: +(process.env.VH || 720) } });
await ctx.addInitScript(([now]) => {
  window.__now = now; window.__nbMqtt = ['ws://localhost:8883']; window.__nbNoRTC = true;
  if (!localStorage.getItem('gdbd_profile')) {
    localStorage.setItem('gdbd_profile', JSON.stringify({ seen: { intro: true, help: true, tut: true }, fid: 'TESTER01', killer: { char: 'granny', perks: [] }, survivor: { char: 'mara', perks: [] }, stats: { embers: 9000, matches: 12, escapes: 3, kills: 20 }, themes: { vi: true }, lastVersion: '1.8.0', readInbox: { gdbd180: true } }));
    localStorage.setItem('gdbd_settings', JSON.stringify({ quality: 'low', name: 'Tester', viTheme: true }));
  }
}, [NOW]);
const pg = await ctx.newPage(); pg.setDefaultTimeout(240000); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await pg.goto(`http://localhost:${srv.address().port}/public/index.html`);
await pg.waitForFunction(() => window.__nb && document.querySelector('#mainnav button'), null, { timeout: 200000 });
await pg.waitForFunction(() => document.getElementById('cup-ann'), null, { timeout: 60000 }).catch(() => errs.push('no announcement'));
await pg.waitForTimeout(1500);
await pg.screenshot({ path: OUT + '/x_announce.png' });
const st0 = await pg.evaluate(() => ({ theme: window.__nb.settings.theme, vi: window.__nb.settings.viTheme, xmasClass: document.documentElement.classList.contains('theme-xmas'), viClass: document.documentElement.classList.contains('theme-vi'), ownsVi: !!(window.__nb.profile.themes || {}).vi, set: window.__nb.profile.xmasSet }));
await pg.click('#ca-x'); await pg.waitForTimeout(1500);
for (let i = 0; i < 6; i++) { const aw = await pg.$('#aw-ok'); if (aw && await aw.isVisible()) { await pg.screenshot({ path: OUT + '/x_awards.png' }); await aw.click(); break; } await pg.waitForTimeout(1000); }
await pg.waitForTimeout(800);
await pg.screenshot({ path: OUT + '/x_menu.png' });
// a few rivals on the board (real seals), and one hand-made entry with a bad seal
await pg.evaluate(async () => {
  const { sha256 } = await import('/public/js/codes.js'); const { publishCup } = await import('/public/js/net.js'); const { CUP } = await import('/public/js/cup.js');
  const at = window.__now - 3600e3;
  const mk = (id, n, ms, k, gm, map, d) => { const e = { n, ms, k, gm, map, d, at, runs: 3, acc: '', v: '1.8.0' }; e.sg = sha256(`gdbd-cup-${CUP.id}:${id}:${e.ms}:${e.k}:${e.gm}:${e.at}`).slice(0, 12); publishCup(CUP.id, id, e); };
  mk('RIVAL001', 'GrannyMain', 131250, 'granny', 'glass', 'granny', 'hard');
  mk('RIVAL002', 'Slendy', 158400, 'slendrina', 'classic', 'forest', 'normal');
  mk('RIVAL003', 'Nosfer4tu', 201990, 'nosferatu', 'duo', 'granny1', 'easy');
  publishCup(CUP.id, 'CHEATER1', { n: 'Cheater', ms: 21000, k: 'granny', gm: 'classic', map: 'granny', d: 'normal', at, sg: 'deadbeef0000' });
});
await pg.waitForTimeout(2500);
await pg.click('#cup-card'); await pg.waitForTimeout(5000);
await pg.screenshot({ path: OUT + '/x_cup_empty.png' });
// a Cup result: a fake match end through cupRecord (the same call onMatchEnd makes)
const rec = await pg.evaluate(async () => {
  const C = await import('/public/js/cup.js'); const P = window.__nb.profile;
  const surv = k => ({ role: 'survivor', outcome: k });
  const me = { id: 'me', role: 'killer', char: 'grandpa', outcome: 'Merciless victory' };
  const S = { t: 143.37, players: [me, surv('sacrificed'), surv('killed'), surv('sacrificed'), surv('sacrificed')] };
  const sess = o => ({ kind: 'bots', map: 'granny', opts: { mode: 'classic', survDifficulty: 'normal', ...o } });
  const out = {};
  out.escape = C.cupRecord(P, { ...S, players: [me, surv('escaped'), surv('killed'), surv('sacrificed'), surv('sacrificed')] }, me, sess()).reason;
  out.custom = C.cupRecord(P, S, me, sess({ mode: 'custom' })).reason;
  out.three = C.cupRecord(P, { ...S, players: S.players.slice(0, 4) }, me, sess()).reason;
  out.surv = C.cupRecord(P, S, { ...me, role: 'survivor' }, sess()).reason;
  out.online = C.cupRecord(P, S, me, { ...sess(), kind: 'online' }).reason;
  out.ok = C.cupRecord(P, S, me, sess());
  out.slower = C.cupRecord(P, { ...S, t: 180 }, me, sess());
  C.publishCupEntry(P, 'Tester', '');
  out.code = C.claimCode(P.fid, P.cup.best);
  return out;
});
await pg.waitForTimeout(3000);
await pg.evaluate(() => { document.getElementById('panel-close').click(); }); await pg.waitForTimeout(400);
await pg.click('#cup-card'); await pg.waitForTimeout(5000);
await pg.screenshot({ path: OUT + '/x_cup.png' });
const board = await pg.evaluate(() => [...document.querySelectorAll('.cup-row')].map(r => r.innerText.replace(/\s+/g, ' ')));
await pg.evaluate(() => document.querySelector('#panel .panel-body').scrollTop = 1000); await pg.waitForTimeout(300);
await pg.screenshot({ path: OUT + '/x_cup2.png' });
await pg.evaluate(() => document.getElementById('panel-close').click()); await pg.waitForTimeout(500);
await pg.screenshot({ path: OUT + '/x_menu_card.png' });
// Settings > theme cards
await pg.click('#mainnav button[data-act="settings"]', { force: true }); await pg.waitForTimeout(800);
await pg.evaluate(() => document.getElementById('set-theme-row').scrollIntoView()); await pg.waitForTimeout(300);
await pg.screenshot({ path: OUT + '/x_settings.png' });
// equip GTA VI, then Christmas again
await pg.click('[data-theme="vi"]'); await pg.waitForTimeout(1500);
const stVi = await pg.evaluate(() => ({ theme: window.__nb.settings.theme, vi: document.documentElement.classList.contains('theme-vi'), xm: document.documentElement.classList.contains('theme-xmas') }));
await pg.screenshot({ path: OUT + '/x_settings_vi.png' });
await pg.click('[data-theme="xmas"]'); await pg.waitForTimeout(2500);
const stXm = await pg.evaluate(() => ({ theme: window.__nb.settings.theme, vi: document.documentElement.classList.contains('theme-vi'), xm: document.documentElement.classList.contains('theme-xmas') }));
await pg.evaluate(() => document.getElementById('panel-close').click()); await pg.waitForTimeout(300);
// Store > Add-ons
await pg.click('#mainnav button[data-act="store"]', { force: true }); await pg.waitForTimeout(800); await pg.evaluate(() => document.querySelector('#st-tabs [data-t="addons"]').click()); await pg.waitForTimeout(800);
await pg.screenshot({ path: OUT + '/x_store.png' });
await pg.evaluate(() => document.getElementById('st-close').click()); await pg.waitForTimeout(500);
// the loading screen
const ls = await import('node:fs');
await pg.evaluate(async () => { const L = await import('/public/js/loadscreen.js'); L.setLoadingCast(['grandpa', 'granny']); L.showLoading(true, 'Entering the fog…'); });
await pg.waitForTimeout(2500); await pg.screenshot({ path: OUT + '/x_loading.png' });
await pg.evaluate(async () => { const L = await import('/public/js/loadscreen.js'); L.showLoading(false); });
console.log(JSON.stringify({ st0, rec, board, stVi, stXm, errs }, null, 1));
await br.close(); srv.close();
