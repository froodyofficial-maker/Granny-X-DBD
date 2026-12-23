// executions in a studio. FRAMES=12 PAGE=mori-page.js OUTDIR=.. node render-devlog.mjs
//  frames 0-5: contact sheets (killer i; two sides x 10 moments) + the clip meter on the console: deepest overlap between the two bodies, the floor, jumps
//  frames 6-11: the film as shot (12 moments through its own cameras)
import * as THREE from 'three';
import { makeKiller, makeSurvivor, animate, setDetail } from './js/models.js';
import { loadGranny, loadGrandpa, loadSlendrina, loadNosferatu, loadAngeline, loadFather } from './js/grannyGlb.js';
import { loadHuman } from './js/human.js';
import { SURVIVORS } from './js/config.js';
import { MORI, moriShot, TRAP } from './js/mori.js';
const KS = ['granny', 'grandpa', 'slendrina', 'angeline', 'nosferatu', 'father'], VS = ['mara', 'eli', 'june', 'tomas', 'mara', 'eli']; let R;
window.setup = async () => { await Promise.all([loadGranny(), loadGrandpa(), loadSlendrina(), loadNosferatu(), loadAngeline(), loadFather(), ...['mara', 'eli', 'june', 'tomas'].map(loadHuman)]); setDetail('high'); R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.toneMapping = THREE.ACESFilmicToneMapping; };
function build(i) {
  const k = KS[i % 6], sc = new THREE.Scene(); sc.background = new THREE.Color(0x3a3e46); sc.add(new THREE.HemisphereLight(0xbcc8e0, 0x50483e, 2)); const d = new THREE.DirectionalLight(0xfff0dc, 2.4); d.position.set(3, 5, 4); sc.add(d); const g = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color: 0x5a5e58 })); g.rotation.x = -Math.PI / 2; sc.add(g); sc.add(new THREE.GridHelper(8, 16, 0x222222, 0x333333));
  const K = makeKiller(k, {}), V = makeSurvivor(SURVIVORS[VS[i % 6]], {}), M = MORI[k]; sc.add(K.root, V.root);
  const tr = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 6, 20), new THREE.MeshStandardMaterial({ color: 0x884422 })); tr.rotation.x = Math.PI / 2; tr.position.set(-TRAP[0], 0.05, TRAP[2]); tr.visible = k === 'granny'; sc.add(tr);
  const step = (f, dt) => { const pl = M.place(f); V.root.position.set(-(pl.side || 0), pl.y || 0, pl.d); V.root.rotation.y = pl.yaw; animate(V, { anim: 'exec', floor: 0, exec: { f, char: k, role: 'victim', other: K }, speed: 0 }, dt); animate(K, { anim: 'idle', speed: 0, exec: { f, char: k, role: 'killer', other: V, ...M.killer(f) } }, dt); sc.updateMatrixWorld(true); };
  for (let q = 0; q < 20; q++) { V.root.position.z = 1.6; animate(V, { anim: 'down', speed: 0 }, 1 / 30); animate(K, { anim: 'idle', speed: 0 }, 1 / 30); }
  return { k, sc, K, V, step };
}
function verts(Rg, skip, max) { const out = [], v = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(); for (const m of Rg.meshes) { if (!m.isSkinnedMesh || !m.visible || m.userData.fx) continue; m.skeleton.update(); const P = m.geometry.attributes.position, N = m.geometry.attributes.normal; if (!N) continue; const st = Math.max(1, Math.round(P.count / max)); for (let i = skip; i < P.count; i += st) { v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); const sc = 0.01 / Math.max(1e-6, m.getWorldScale(w).x); w.copy(v).addScaledVector(n, sc); m.applyBoneTransform(i, v); m.applyBoneTransform(i, w); v.applyMatrix4(m.matrixWorld); w.applyMatrix4(m.matrixWorld).sub(v).normalize(); out.push([v.x, v.y, v.z, w.x, w.y, w.z]); } } return out; }
// solid: the skinned triangles of a body; inside(p) by the generalized winding number (right for coarse, open and doubled meshes)
function tris(Rg) { const T = [], v = new THREE.Vector3(); for (const m of Rg.meshes) { if (!m.isSkinnedMesh || m.userData.fx) continue; let vis = true; for (let o = m; o; o = o.parent) if (!o.visible) vis = false; if (!vis) continue; m.skeleton.update(); const P = m.geometry.attributes.position, I = m.geometry.index, W = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; } T.push([W, I ? I.array : null, I ? I.count : P.count]); } return T; }
function overlap(A, T) {
  let deep = 0, n = 0, at = null; for (const p of A) { let w = 0, near = 9; for (const [W, I, c] of T) for (let k = 0; k < c; k += 3) { const a = (I ? I[k] : k) * 3, b = (I ? I[k + 1] : k + 1) * 3, d = (I ? I[k + 2] : k + 2) * 3; const ax = W[a] - p[0], ay = W[a + 1] - p[1], az = W[a + 2] - p[2], bx = W[b] - p[0], by = W[b + 1] - p[1], bz = W[b + 2] - p[2], cx = W[d] - p[0], cy = W[d + 1] - p[1], cz = W[d + 2] - p[2]; const la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt(cx * cx + cy * cy + cz * cz); if (la < near) near = la;
      w += 2 * Math.atan2(ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb); }
    if (Math.abs(w) / 12.566 > 0.6 && near > 0.02) { n++; if (near > deep) { deep = near; at = p; } } }
  return { deep, pct: n / A.length * 100, at }; }
window.frame = i => {
  const { k, sc, K, V, step } = build(i), sheet = i < 6, n = sheet ? 10 : 12, W = sheet ? 340 : 480, H = sheet ? 300 : 270, c = document.createElement('canvas'); c.width = W * (sheet ? 10 : 4); c.height = H * (sheet ? 2 : 3); const x = c.getContext('2d'), cam = new THREE.PerspectiveCamera(k === 'father' ? 44 : 38, W / H, 0.03, 50); R.setSize(W, H);
  let f = 0; const log = [], jumps = []; let last = null; const dt = 1 / 30, df = dt / 6.2, marks = sheet ? [0.03, 0.12, 0.2, 0.32, 0.45, 0.555, 0.68, 0.8, 0.88, 0.99] : [0.04, 0.14, 0.26, 0.36, 0.45, 0.52, 0.57, 0.66, 0.76, 0.84, 0.92, 0.99]; let mi = 0, fr = 0;
  const J = ['head', 'spine', 'handL', 'handR', 'knL', 'knR'], pv = new THREE.Vector3();
  while (mi < n) { step(f, dt); fr++;
    if (sheet) { const now = J.map(j => V.j[j].getWorldPosition(new THREE.Vector3())); if (last && f > 0.02) now.forEach((p, q) => { const d = p.distanceTo(last[q]); if (d > 0.2) jumps.push(f.toFixed(3) + ':' + J[q] + ' ' + d.toFixed(2)); }); last = now;
      if (fr % 10 === 0) { const A = verts(V, 0, 260), B = verts(K, 0, 260), o1 = overlap(A, tris(K)), o2 = overlap(B, tris(V)); let fl = 0; let fp = null; for (const p of A) if (p[1] < fl) { fl = p[1]; fp = p; } if (fl < -0.03 && sheet) { let bj = '', bd = 9; for (const [n, j] of Object.entries(V.j)) if (j && j.isObject3D) { const d = j.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(...fp)); if (d < bd) { bd = d; bj = n; } } console.error('FLOOR ' + k + ' ' + f.toFixed(2) + ' ' + bj + ' ' + (fl * 100).toFixed(0) + ' CLIP'); } log.push([f.toFixed(2), Math.max(o1.deep, o2.deep), Math.max(o1.pct, o2.pct), fl, o1.deep > o2.deep ? o1.at : o2.at, o2.deep > o1.deep]); } }
    if (f >= marks[mi]) {
      if (sheet) [[3.1, 1.6, 2.9], [-3.7, 1.4, 1.1]].forEach((p, r) => { cam.position.set(...p); cam.lookAt(0, k === 'father' ? 1.45 : 0.95, 0.85); cam.updateProjectionMatrix(); R.render(sc, cam); x.drawImage(R.domElement, mi * W, r * H); });
      else { const s = moriShot(k, f); cam.position.set(-s.cam[0], s.cam[1], s.cam[2]); cam.fov = s.fov; cam.updateProjectionMatrix(); cam.lookAt(-s.look[0], s.look[1], s.look[2]); R.render(sc, cam); x.drawImage(R.domElement, (mi % 4) * W, Math.floor(mi / 4) * H); }
      x.fillStyle = '#fff'; x.font = '14px sans-serif'; x.fillText(k + ' ' + f.toFixed(2), (sheet ? mi : mi % 4) * W + 6, (sheet ? 0 : Math.floor(mi / 4)) * H + 16); mi++;
    } f += df; }
  if (sheet) { const bad = log.filter(l => l[1] > 0.045 || l[3] < -0.03); console.error('CLIP ' + k + ': deepest ' + (Math.max(...log.map(l => l[1])) * 100).toFixed(1) + ' cm, floor ' + (Math.min(...log.map(l => l[3])) * 100).toFixed(1) + ' cm, bad moments ' + bad.length + '/' + log.length + ' ' + bad.slice(0, 40).map(l => l[0] + '(' + (l[1] * 100).toFixed(0) + 'cm ' + l[2].toFixed(1) + '%' + (l[5] ? 'k' : 'v') + (l[3] < -0.03 ? ' floor' + (l[3] * 100).toFixed(0) : '') + (l[4] ? ' @' + l[4].slice(0, 3).map(q => q.toFixed(1)).join('/') : '') + ')').join(' ') + ' | JUMPS ' + jumps.slice(0, 14).join(', ')); }
  return c.toDataURL('image/png');
};
window.ready = true;
