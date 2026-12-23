// 1.9.0 the human survivors: FRAMES=n PAGE=human-page.js OUTDIR=... node render-devlog.mjs  (0 line-up, 1.. pose sheets, 9 faces, 10 outfits)
import * as THREE from 'three';
import { makeSurvivor, animate, setDetail } from './js/models.js';
import { loadHuman } from './js/human.js';
import { SURVIVORS, SKINS } from './js/config.js';
import { hitWound, jointWound } from './js/gore.js';
let R, sc, cam, cur = [];
const N = ['mara', 'eli', 'june', 'tomas'];
window.setup = async () => {
  await Promise.all(N.map(loadHuman)); setDetail(window.__Q || 'high');
  sc = new THREE.Scene(); sc.background = new THREE.Color(0x2a2e36); sc.add(new THREE.HemisphereLight(0xbcc8e0, 0x40382e, 1.6));
  const d = new THREE.DirectionalLight(0xfff0dc, 2.6); d.position.set(3, 5, 6); d.castShadow = true; d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); sc.add(d);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x4a4e56 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; sc.add(g);
  R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(1600, 800); R.shadowMap.enabled = true; R.toneMapping = THREE.ACESFilmicToneMapping; R.outputColorSpace = THREE.SRGBColorSpace;
  cam = new THREE.PerspectiveCamera(30, 2, 0.05, 100);
};
const P = [
  [['idle', 0], ['walk', 2.2], ['run', 4], ['crouch', 0], ['crouchwalk', 1.1], ['repair', 0], ['heal', 0], ['vault', 0]],
  [['down', 0], ['caged', 0], ['carried', 0], ['idle', 0, { injured: 1 }], ['walk', 2, { injured: 1 }], ['run', 4, { injured: 1 }], ['idle', 0, { flash: 1 }], ['idle', 0, { emote: 1, emoteT: 1.3 }]],
];
window.frame = i => {
  for (const r of cur) sc.remove(r.root); cur = [];
  const put = (n, sk, x, y, z, yaw, st, steps = 50) => { const r = makeSurvivor(SURVIVORS[n], sk); r.root.position.set(x, y, z); r.root.rotation.y = yaw; sc.add(r.root); for (let k = 0; k < steps; k++) animate(r, st, 1 / 30); cur.push(r); return r; };
  cam.position.set(0, 1.3, 9.4); cam.lookAt(0, 0.95, 0); cam.fov = 30;
  if (i === 0) N.forEach((n, k) => put(n, {}, -1.8 + k * 1.2, 0, 3, 0.25, { anim: 'idle', speed: 0, calm: 1 }));
  else if (i <= 4) { const S = P[(i - 1) % 2], who = i > 2 ? ['june', 'tomas'] : ['mara', 'eli']; S.forEach(([a, sp, o], k) => put(who[k % 2], {}, -4.2 + k * 1.2, a === 'caged' ? 0.4 : 0, 0, i > 2 ? 1.2 : 0.6, { anim: a, speed: sp, ...(o || {}) }, 40 + k * 3)); }
  else if (i === 5) { N.forEach((n, k) => put(n, {}, -0.75 + k * 0.5, 0, 0, 0.15, { anim: 'idle', speed: 0, calm: 1 })); cam.position.set(0, 1.6, 3.4); cam.lookAt(0, 1.58, 0); cam.fov = 24; }
  else if (i <= 7) { let k = 0; for (const n of i === 6 ? ['mara', 'eli'] : ['june', 'tomas']) for (const s of SKINS[n]) put(n, s, -4.2 + k++ * 1.2, 0, 0, 0.3, { anim: 'idle', speed: 0, calm: 1 }); }
  else if (i === 8) N.forEach((n, k) => { const r = put(n, {}, -1.8 + k * 1.2, 0, 3, k % 2 ? 0.3 : 2.8, { anim: 'idle', speed: 0, injured: 1 }); if (r.gore) { for (let q = 0; q < 4; q++) hitWound(r.gore, q * 1.3, q % 2); for (let q = 0; q < 200; q++) r.gore.update(0.05); } });
  cam.updateProjectionMatrix(); R.render(sc, cam); window.__info = R.info.render.triangles + ' ' + R.info.render.calls; return R.domElement.toDataURL('image/png');
};
window.ready = true;
