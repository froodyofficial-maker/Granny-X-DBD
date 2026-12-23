// 1.9.0: what makes the executions touch: two-bone arm reach for any killer's skeleton and for the survivors, a lean from
// the waist, and the Father's tendrils as real ropes that go round wrists, ankles and the body. mori.js says who holds what.
import * as THREE from 'three';
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), t = V(), d = V(), p = V(), e = V(), v1 = V(), v2 = V(), q0 = Q(), q1 = Q(), q2 = Q(), q3 = Q();

// turn `node` so that the direction `from` (world) becomes `to` (world), by weight w
function turnWorld(node, from, to, w) {
  q0.setFromUnitVectors(v1.copy(from).normalize(), v2.copy(to).normalize()); node.parent.getWorldQuaternion(q1); node.getWorldQuaternion(q2);
  q3.copy(q0).multiply(q2).premultiply(q1.invert()); node.quaternion.slerp(q3, w); node.updateMatrixWorld(true);
}
// upper / fore / hand objects -> hand to `target` (world); the elbow (knee) points toward `pole` (world direction)
export function solve2(up, fo, ha, target, pole, w = 1) {
  if (w <= 0.001 || !up || !fo || !ha) return;
  a.setFromMatrixPosition(up.matrixWorld); b.setFromMatrixPosition(fo.matrixWorld); c.setFromMatrixPosition(ha.matrixWorld);
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c); d.copy(target).sub(a); const L = Math.max(Math.abs(l1 - l2) + 0.02, Math.min((l1 + l2) * 0.995, d.length())); d.normalize();
  p.copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, -1, 0).addScaledVector(d, d.y); p.normalize();
  const ca = Math.max(-1, Math.min(1, (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L))), sa = Math.sqrt(1 - ca * ca);
  e.copy(a).addScaledVector(d, l1 * ca).addScaledVector(p, l1 * sa); t.copy(a).addScaledVector(d, L);
  const el = e.clone(), tg = t.clone();
  turnWorld(up, b.clone().sub(a), el.clone().sub(a), w);
  b.setFromMatrixPosition(fo.matrixWorld); c.setFromMatrixPosition(ha.matrixWorld);
  turnWorld(fo, c.clone().sub(b), tg.sub(w > 0.99 ? el : b), w);
}

// turn a hand so its fingers point at / lie over a spot
function aimHand(ha, fo, at, w) {
  if (ha._fd === undefined) { let f = null; ha.traverse(o => { if (!f && o !== ha && o.isBone && /finger1|mid1|finger2|pek1/i.test(o.name)) f = o; }); if (!f) f = ha.children.find(o => o.isBone) || null; ha._fd = f; }
  const hp = V().setFromMatrixPosition(ha.matrixWorld), dir = ha._fd ? V().setFromMatrixPosition(ha._fd.matrixWorld).sub(hp) : hp.clone().sub(V().setFromMatrixPosition(fo.matrixWorld)); const to = at.clone().sub(hp); if (to.lengthSq() < 1e-5 || dir.lengthSq() < 1e-8) return;
  const an = dir.angleTo(to); turnWorld(ha, dir, to, w * Math.min(1, 1.35 / Math.max(0.01, an))); // (a wrist only bends so far)
}
const NAMES = {
  L: [/L_UpperArm|^upArmL|^Bone004/, /L_Forearm|^lowArmL|^Bone005/, /L_Hand_|^handL|^Bone006/],
  R: [/R_UpperArm|^upArmR|^Bone007/, /R_Forearm|^lowArmR|^Bone008/, /R_Hand_|^handR|^Bone009/],
  spine: /Bip01_Spine1?_\d|^Bone002/, spine2: /Bip01_Spine2/, head: /Head_|granpaHead|^Bone003/,
};
// a killer's arms and spine, whatever its file calls them
export function rigOf(R) {
  if (R._ex) return R._ex; const X = R._ex = { L: [], R: [], spine: null, head: null };
  if (R.father) { for (const A of R.arm) { const k = A.sd < 0 ? 'R' : 'L', h = new THREE.Object3D(); h.position.copy(A.u).multiplyScalar(0.8); A.fo.add(h); X[k] = [A.up, A.fo, h]; } // (which side: checked against the shoulders just below)
    R.root.updateMatrixWorld(true); const x = k => R.root.worldToLocal(X[k][0].getWorldPosition(V())).x; if (x('L') < x('R')) [X.L, X.R] = [X.R, X.L]; return X; }
  R.root.traverse(o => { if (!o.isBone) return; for (const s of 'LR') NAMES[s].forEach((re, i) => { if (!X[s][i] && re.test(o.name)) X[s][i] = o; }); if (NAMES.spine.test(o.name) && (!X.spine || /Spine1_/.test(o.name))) X.spine = o; if (!X.spine2 && NAMES.spine2.test(o.name)) X.spine2 = o; if (!X.head && NAMES.head.test(o.name)) X.head = o; });
  return X;
}
// a target: { on: joint of the other one, off } | { at: [right, up, forward] in the killer's frame }
export function targetOf(T, killerRoot, other, out) {
  if (T.at) return out.set(-T.at[0], T.at[1], T.at[2]).applyMatrix4(killerRoot.matrixWorld);
  let o = null; if (other) { if (other.human) o = other.j[T.on]; else { const X = rigOf(other); o = T.on === 'handL' ? X.L[2] : T.on === 'handR' ? X.R[2] : T.on === 'elL' ? X.L[1] : T.on === 'elR' ? X.R[1] : X[T.on]; } }
  if (!o) return null; o.updateWorldMatrix(true, false);
  if (other.human) return out.set(...(T.off || [0, 0, 0])).applyMatrix4(o.matrixWorld);
  out.setFromMatrixPosition(o.matrixWorld); if (T.off) { killerRoot.getWorldQuaternion(q0); out.add(v1.set(-T.off[0], T.off[1], T.off[2]).applyQuaternion(q0)); } return out;
}
const tgt = V(), pol = V();
// after a killer's own animation: lean from the waist, then the hands go where the film wants them
// (three.js only rewrites a bone when its clip's value changed, so with a clip held still last frame's bends would pile up:
// models.js calls this before the killer's animation, every frame of an execution)
export function unbend(R) { if (R._bent) for (const [o, q] of R._bent) o.quaternion.copy(q); R._bent = null; }
export function execKiller(R, X, dt) {
  const J = rigOf(R); R._bent = [J.spine, J.spine2, J.head, ...J.L, ...J.R].filter(Boolean).map(o => [o, o.quaternion.clone()]); R.root.updateMatrixWorld(true);
  if (X.rise) { R.holder.position.y += X.rise; R.root.updateMatrixWorld(true); }
  if (X.step) { R.holder.position.z = X.step; R.root.updateMatrixWorld(true); }
  const bend = (o, a) => { if (!a || !o) return; R.root.getWorldQuaternion(q1); v1.set(1, 0, 0).applyQuaternion(q1); q0.setFromAxisAngle(v1, a); o.parent.getWorldQuaternion(q1); o.getWorldQuaternion(q2); o.quaternion.copy(q1.invert()).multiply(q0).multiply(q2); o.updateMatrixWorld(true); };
  bend(J.spine, X.lean); bend(J.spine2, X.lean2); bend(J.head, X.nod);
  const H = X.reach; if (H) for (const s of 'LR') { const T = H[s]; if (!T || !(T.w > 0.001) || !J[s][2]) continue; if (!targetOf(T, R.root, X.other, tgt)) continue;
    const pl = T.pole || [s === 'R' ? 0.8 : -0.8, -0.6, -0.1]; R.root.getWorldQuaternion(q1); pol.set(-pl[0], pl[1], pl[2]).applyQuaternion(q1); solve2(J[s][0], J[s][1], J[s][2], tgt, pol, T.w); if (T.aim && targetOf({ on: T.on, off: T.aim, at: T.aimAt }, R.root, X.other, tgt)) aimHand(J[s][2], J[s][1], tgt, T.w); }
  if (X.ropes && R.father) ropes(R, X, dt);
}
// the survivor's side: hands (and feet) on the killer, the floor, the trap
export function execVictim(N, ix, X, ik, J) {
  const kr = X.other && X.other.root; if (!kr) return;
  for (const [k, u, f, h] of [['L', 'L UpperArm', 'L Forearm', 'L Hand'], ['R', 'R UpperArm', 'R Forearm', 'R Hand'], ['FL', 'L Thigh', 'L Calf', 'L Foot'], ['FR', 'R Thigh', 'R Calf', 'R Foot']]) {
    const T = ik[k]; if (!T || !(T.w > 0.001)) continue; if (T.self) { const o = J[T.self]; o.updateWorldMatrix(true, false); tgt.set(...T.off).applyMatrix4(o.matrixWorld); } else if (!targetOf(T, kr, X.other, tgt)) continue;
    const pl = T.pole || [0, -1, 0]; kr.getWorldQuaternion(q1); pol.set(-pl[0], pl[1], pl[2]).applyQuaternion(q1); solve2(N[ix[u]], N[ix[f]], N[ix[h]], tgt, pol, T.w);
  }
}

// hands lie on the ground, never in it: the arm bends until the lowest fingertip is above the floor
export function handsUp(N, ix, y) {
  for (const s of ['L', 'R']) {
    const h = N[ix[s + ' Hand']], fo = N[ix[s + ' Forearm']], up = N[ix[s + ' UpperArm']]; if (!h) continue; if (!h._tips) { h._tips = []; h.traverse(o => { if (!o.children.some(c => c.isBone)) h._tips.push(o); }); }
    for (let k = 0; k < 3; k++) { let low = 9; for (const o of h._tips) low = Math.min(low, tgt.setFromMatrixPosition(o.matrixWorld).y); low = Math.min(low, tgt.setFromMatrixPosition(h.matrixWorld).y - 0.02) - 0.016 - y; if (low > -0.002) break;
      const e = V().setFromMatrixPosition(fo.matrixWorld), a0 = V().setFromMatrixPosition(up.matrixWorld); tgt.setFromMatrixPosition(h.matrixWorld); tgt.y -= low * 1.05; pol.copy(e).sub(a0.add(tgt).multiplyScalar(0.5)); pol.y = Math.max(pol.y, 0.02) + 0.02; solve2(up, fo, h, tgt, pol, 1); }
  }
}

// ---------- the Father's tendrils ----------
const SEG = 30;
function ropes(R, X, dt) {
  const U = X.ropes; let W = R._ropes;
  if (!W) {
    const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 9, 1, true), m = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.32, metalness: 0.15 });
    W = R._ropes = { im: new THREE.InstancedMesh(g, m, SEG * 8), m4: new THREE.Matrix4(), s: V(), t: 0 }; W.im.frustumCulled = false; W.im.castShadow = true; W.im.count = 0; R.root.add(W.im); R.meshes.push(W.im); W.im.userData.fx = true;
  }
  W.t += dt; const inv = q3.clone(); void inv; let n = 0; const O = X.other; R.root.updateMatrixWorld(true);
  const pts = []; const toLocal = v => R.root.worldToLocal(v);
  for (let i = 0; i < U.length; i++) {
    const u = U[i]; if (!(u.w > 0.01) || !O) continue; const tw = targetOf(u, R.root, O, V()); if (!tw) continue; const T = toLocal(tw.clone());
    const A = V().set(-u.from[0], u.from[1], u.from[2]), side = Math.sign(A.x) || 1, sw = Math.sin(W.t * 1.7 + i * 2.1) * 0.07, B1 = V().set(A.x + side * 0.34 + sw, A.y + 0.12 + sw, A.z - 0.05), B2 = V().copy(T).add(v1.set(side * 0.22, 0.12 + sw, u.pierce ? 0.5 * u.pierce : -0.1));
    pts.length = 0; const reach = u.w, turns = u.wrap || 0, body = u.pierce ? SEG : Math.round(SEG * 0.68);
    for (let k = 0; k <= SEG; k++) {
      let P;
      if (k <= body) { const s = k / body * reach, r = 1 - s; P = V().addScaledVector(A, r * r * r).addScaledVector(B1, 3 * r * r * s).addScaledVector(B2, 3 * r * s * s).addScaledVector(T, s * s * s); }
      else { const s = (k - body) / (SEG - body), an = s * turns * 6.283; const ax = u.axis ? v2.set(...u.axis) : v2.set(0, 1, 0); const e1 = v1.set(1, 0, 0).addScaledVector(ax, -ax.x).normalize(), e2 = V().crossVectors(ax, e1); P = T.clone().addScaledVector(e1, Math.cos(an) * u.r * side).addScaledVector(e2, Math.sin(an) * u.r).addScaledVector(ax, (s - 0.5) * 0.16); if (reach < 0.98) P.lerp(pts[body], 1 - Math.max(0, (reach - 0.8) / 0.18)); }
      pts.push(P);
    }
    for (let k = 0; k < SEG; k++) { const A1 = pts[k], A2 = pts[k + 1], L = A1.distanceTo(A2); if (L < 1e-4) continue; const th = (u.thick || 0.075) * (1 - k / SEG * 0.62) * (1 + Math.sin(k * 0.9 - W.t * 5) * 0.05); q0.setFromUnitVectors(v1.set(0, 1, 0), v2.copy(A2).sub(A1).normalize()); W.m4.compose(a.copy(A1).add(A2).multiplyScalar(0.5), q0, W.s.set(th, L * 1.22, th)); W.im.setMatrixAt(n++, W.m4); }
  }
  W.im.count = n; W.im.visible = n > 0; W.im.instanceMatrix.needsUpdate = true;
}
export function endExec(R) { unbend(R); if (R.holder) R.holder.position.z = 0; if (R._ropes) R._ropes.im.visible = false; }
