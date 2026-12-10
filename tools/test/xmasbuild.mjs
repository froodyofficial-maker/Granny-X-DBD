// Mistletoe Lane: build the map + its world in a page (no match), report errors, time, meshes, triangles
import { chromium } from 'playwright';
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, extname } from 'node:path';
const ROOT = '/home/user/granny-x-dbd';
const srv = http.createServer(async (q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); try { const b = await readFile(join(ROOT, u)); r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await br.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto(`http://localhost:${srv.address().port}/public/index.html`);
await pg.waitForFunction(() => window.__nb, null, { timeout: 200000 });
const r = await pg.evaluate(async (Q) => {
  try {
    const { buildMap } = await import('/public/js/map.js'); const { buildWorld } = await import('/public/js/world.js');
    const t0 = performance.now(); const M = buildMap(+(window.__SEED || 1234), 'xmas'); const t1 = performance.now();
    const W = buildWorld(M, Q); const t2 = performance.now();
    let meshes = 0, tris = 0; W.scene.traverse(o => { if (o.isMesh) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.count || 1); } });
    return { map: t1 - t0, world: t2 - t1, meshes, tris: Math.round(tris), houses: M.xhouses.length, visuals: M.visual.filter(v => v.type === 'xg').length, glb: !!W.glb, lights: W.vLights && W.vLights.length };
  } catch (e) { return { err: e.message + '\n' + e.stack }; }
}, process.env.Q || 'medium');
console.log(JSON.stringify(r, null, 1)); console.log('errors', errs.slice(0, 8));
await br.close(); srv.close();
