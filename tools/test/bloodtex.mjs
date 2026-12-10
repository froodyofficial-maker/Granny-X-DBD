// the Mistletoe Lane blood atlases on grey / snow / boards: node bloodtex.mjs out.png
import { chromium } from 'playwright';
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, extname } from 'node:path';
const ROOT = '/home/user/granny-x-dbd';
const page = `<!DOCTYPE html><html><head><script type="importmap">{ "imports": { "three": "/public/vendor/three/three.module.min.js", "three/addons/": "/public/vendor/three/addons/" } }</script></head><body style="margin:0;background:#000">
<script type="module">
import * as THREE from 'three'; import { bloodTex } from '/public/js/xmasworld.js';
const t0 = performance.now(); const w = bloodTex('wet'), s = bloodTex('snow'); window.ms = performance.now() - t0;
const R = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }); R.setSize(1600, 800); document.body.appendChild(R.domElement);
R.toneMapping = THREE.ACESFilmicToneMapping;
const sc = new THREE.Scene(); sc.background = new THREE.Color(0x111111);
const cam = new THREE.PerspectiveCamera(40, 2, 0.1, 100); cam.position.set(0, 7.5, 6.2); cam.lookAt(0, 0, 0.4);
sc.add(new THREE.HemisphereLight(0xb0c0e0, 0x302020, 0.6)); const L = new THREE.PointLight(0xffc890, 60, 20, 1.6); L.position.set(-2, 3, 2); sc.add(L);
const D = new THREE.DirectionalLight(0x8090c0, 0.8); D.position.set(3, 5, -2); sc.add(D);
const floor = (x, color) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.MeshStandardMaterial({ color, roughness: 0.85 })); m.rotation.x = -Math.PI / 2; m.position.x = x; sc.add(m); };
floor(-3.3, 0x6a4a30); floor(3.3, 0xe8eef8);
const quad = (T, x, z, cell, rough) => { const g = new THREE.PlaneGeometry(3, 3), uv = g.attributes.uv, cu = cell % 2 * 0.5, cv = cell < 2 ? 0.5 : 0; for (let i = 0; i < uv.count; i++) uv.setXY(i, cu + uv.getX(i) * 0.5, cv + uv.getY(i) * 0.5);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, transparent: true, depthWrite: false, roughness: rough, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.01, z); sc.add(m); };
for (let k = 0; k < 4; k++) { quad(w, -4.9 + (k % 2) * 3.2, -1.6 + (k >> 1) * 3.2, k, 0.1); quad(s, 1.7 + (k % 2) * 3.2, -1.6 + (k >> 1) * 3.2, k, 0.75); }
R.render(sc, cam); window.done = true;
</script></body></html>`;
const srv = http.createServer(async (q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/bt.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(page); } try { const b = await readFile(join(ROOT, u)); r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html' }[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await br.newPage({ viewport: { width: 1600, height: 800 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto(`http://localhost:${srv.address().port}/bt.html`); await pg.waitForFunction(() => window.done, null, { timeout: 120000 }).catch(() => {});
console.log('ms', await pg.evaluate(() => window.ms), errs); await pg.screenshot({ path: process.argv[2] || 'bt.png' });
await br.close(); srv.close();
