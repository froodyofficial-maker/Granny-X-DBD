// 1.9.0 screens: node ui190.mjs <outprefix> <what,...>   what: store-<char>, loadout, settings, inbox, bots, hud-<survivor|killer>, howto
import { chromium } from 'playwright';
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, extname } from 'node:path';
const ROOT = '/home/user/granny-x-dbd', [out = '/tmp/u', what = 'store-mara'] = process.argv.slice(2), E = process.env;
const T = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const srv = http.createServer(async (q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); try { const b = await readFile(join(ROOT, u)); r.writeHead(200, { 'content-type': T[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await (await br.newContext({ viewport: { width: +(E.VW || 1280), height: +(E.VH || 720) } })).newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.addInitScript(([Q, MOB]) => { if (MOB) window.__forceTouch = true; window.__now = Date.UTC(2026, 11, 24); localStorage.setItem('gdbd_profile', JSON.stringify({ seen: { intro: true, help: true, tut: true }, killer: { char: 'granny', perks: [] }, survivor: { char: 'mara', perks: [] }, stats: { embers: 9000, matches: 4 }, lastVersion: '1.9.0', cupSeenFinal: 1 })); localStorage.setItem('gdbd_settings', JSON.stringify({ quality: Q, name: 'Tester', autoFs: false })); window.__nbNoRTC = true; window.__noTitle = true; window.__nbMqtt = ['ws://127.0.0.1:1']; }, [E.Q || 'low', E.MOB]);
await pg.goto(`http://localhost:${srv.address().port}/public/index.html`); await pg.waitForFunction(() => window.__nb && document.querySelector('#mainnav button'), null, { timeout: 60000 }); await pg.waitForTimeout(+(E.WAIT || 9000));
await pg.evaluate(() => { document.getElementById('cup-ann')?.remove(); document.getElementById('aw-ok')?.click(); });
for (const w of what.split(',')) {
  const [k, a] = w.split('-');
  if (k === 'hud') { await pg.evaluate(a => { document.querySelector(`#mainnav button[data-act="play-${a}"]`).click(); const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }; set('bots-map', 'granny'); document.getElementById('btn-bots-start').click(); }, a); await pg.waitForFunction(() => window.__nb.session && window.__nb.session.sim && window.__nb.session.sim.S.t > 6, null, { timeout: 90000 }); }
  else { const nav = { store: 'store', loadout: 'loadout', settings: 'settings', bots: 'play-survivor', howto: 'help' }[k]; if (k === 'inbox') await pg.evaluate(() => document.getElementById('inbox-btn').click()); else await pg.evaluate(n => { const b = [...document.querySelectorAll('#mainnav button')].find(b => b.dataset.act === n || b.textContent.trim().toLowerCase().startsWith(n)); b.click(); }, k === 'howto' ? 'how to' : nav); await pg.waitForTimeout(1500);
    if (a) { await pg.evaluate(a => { const b = [...document.querySelectorAll('button, .ccard, [data-char]')].find(b => b.offsetParent && (b.dataset.char === a || b.dataset.c === a)); if (b) b.click(); }, a); await pg.waitForTimeout(2500); } }
  await pg.screenshot({ path: `${out}_${w}.png` });
}
console.log('errors', errs.length, errs.slice(0, 4)); await br.close(); srv.close();
