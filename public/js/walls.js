// 2.0: the yard's walls as things somebody built: board fences on posts and rails, brick with an uneven broken top and cap stones, stacked rubble.
// Same footprint and height as the boxes they stand for (what you can hide behind hasn't changed). Each returns [{ geo, matrix, color }] for mergeGeos.
import * as THREE from 'three';
import { boxGeo } from './models.js';
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
const tone = (R, a, b) => { const k = a + (b - a) * R(); return new THREE.Color(k, k * (.97 + R() * .05), k * (.94 + R() * .08)); };
const shiftUV = (g, R) => { const u = g.attributes.uv, a = R(), b = R(); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + a, u.getY(i) + b); return g; };
// a plank standing up: its grain runs along it (the scan's planks lie down, so turn the picture)
const plank = (w, h, d, R) => { const g = boxGeo(w, h, d, 1.6), u = g.attributes.uv, a = R(), b = R(); for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) + a, u.getX(i) + b); return g; };
export function woodWall(b, h, R, lite) {
  const along = b.hx >= b.hz, L = (along ? b.hx : b.hz) * 2, T = Math.min(.16, (along ? b.hz : b.hx) * 2), out = [], ry = along ? 0 : Math.PI / 2; const at = (s, y, o) => along ? [b.x + s, y, b.z + o] : [b.x + o, y, b.z - s];
  const np = Math.max(1, Math.round(L / 2.1)); for (let i = 0; i <= np; i++) { const s = -L / 2 + .08 + (L - .16) * i / np, hh = h + .06 + R() * .12; out.push({ geo: plank(.15, hh, .15, R), matrix: M4(...at(s, hh / 2, -.02), (R() - .5) * .02, ry, (R() - .5) * .03), color: tone(R, .5, .7) }); }
  if (h > .9) for (const y of [.32, h - .34]) out.push({ geo: shiftUV(boxGeo(L, .11, .06, 1.6), R), matrix: M4(...at(0, y, -.07), 0, ry, (R() - .5) * .006), color: tone(R, .5, .65) });
  let s = -L / 2, k = 0; const w0 = lite ? .26 : .175; while (s < L / 2 - .02) { const w = Math.min(w0 * (.8 + R() * .5), L / 2 - s), broke = R() < .07 && h > 1.6, hh = broke ? h * (.55 + R() * .3) : h - .10 + R() * .17; out.push({ geo: plank(w - .007, hh - .04, .03 + R() * .012, R), matrix: M4(...at(s + w / 2, .03 + (hh - .04) / 2, .035 + R() * .016), (R() - .5) * .02, ry, (R() - .5) * (R() < .1 ? .07 : .014)), color: tone(R, .62, 1.05) }); s += w; k++; }
  void T; return out;
}
export function brickWall(b, h, R, lite, tile = 1.6) {
  const along = b.hx >= b.hz, L = (along ? b.hx : b.hz) * 2, T = (along ? b.hz : b.hx) * 2, out = [], ry = along ? 0 : Math.PI / 2; const at = (s, y, o = 0) => along ? [b.x + s, y, b.z + o] : [b.x + o, y, b.z - s];
  out.push({ geo: boxGeo(L, h - .1, T, tile), matrix: M4(...at(0, (h - .1) / 2), 0, ry), color: new THREE.Color(.95, .95, .95) }); out.push({ geo: boxGeo(L + .07, .2, T + .07, tile), matrix: M4(...at(0, .1), 0, ry), color: new THREE.Color(.72, .72, .72) });
  if (h > 1.6 && L > 1.5) for (const e of [-1, 1]) out.push({ geo: boxGeo(.34, h + .02, T + .12, tile), matrix: M4(...at(e * (L / 2 - .17), (h + .02) / 2), 0, ry), color: new THREE.Color(.9, .9, .9) });
  // the top course: bricks missing here and there, then cap stones, some of them gone or askew
  let s = -L / 2; while (s < L / 2 - .05) { const w = Math.min(lite ? .46 : .23, L / 2 - s); if (R() > .14) { const hh = .075 + (R() < .3 ? .075 : 0); out.push({ geo: shiftUV(boxGeo(w - .012, hh, T - .01, tile), R), matrix: M4(...at(s + w / 2, h - .1 + hh / 2, (R() - .5) * .015), 0, ry + (R() - .5) * .03), color: tone(R, .7, 1.05) }); } s += w; }
  if (h > 1.2) { s = -L / 2 - .03; while (s < L / 2) { const w = Math.min(.55 + R() * .25, L / 2 + .05 - s); if (R() > .2 && w > .2) out.push({ geo: shiftUV(boxGeo(w - .018, .07, T + .1, 1.1), R), matrix: M4(...at(s + w / 2, h + .075, (R() - .5) * .03), (R() - .5) * .03, ry + (R() - .5) * .035, (R() - .5) * .025), color: tone(R, .62, .82) }); s += w; } }
  return out;
}
export function stoneWall(b, h, R, lite) {
  const along = b.hx >= b.hz, L = (along ? b.hx : b.hz) * 2, T = (along ? b.hz : b.hx) * 2, nx = lite ? Math.ceil(L * 2) : Math.ceil(L * 5), ny = lite ? Math.ceil(h * 2) : Math.ceil(h * 5), nz = lite ? 2 : Math.max(2, Math.ceil(T * 4)), g = new THREE.BoxGeometry(L, h, T, nx, ny, nz), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, sd = R() * 50, N = (x, y, z) => Math.sin(x * 3.1 + sd) * Math.sin(y * 3.7 + sd * 2) * Math.sin(z * 3.3 + sd) + .5 * Math.sin(x * 7.3 + y * 5.1 + sd) * Math.sin(z * 8.3 + y * 6.1 - sd);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = N(x, y, z), up = (y + h / 2) / h, top = up > .99 ? 1 : 0, k = .045; p.setXYZ(i, x + Math.sign(x) * (Math.abs(x) > L / 2 - .01 ? a * k : 0) * (up > .02 ? 1 : 0), y + (top ? a * .11 - .04 : 0), (z + Math.sign(z) * (Math.abs(z) > T / 2 - .01 ? a * k : 0)) * (1.08 - up * .16)); const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); u.setXY(i, (ax > .5 ? z : x) / 1.6 + sd, (ay > .5 ? z : y) / 1.6 + sd); }
  g.computeVertexNormals(); const out = [{ geo: g, matrix: M4(b.x, h / 2, b.z, 0, along ? 0 : Math.PI / 2), color: new THREE.Color(.92, .92, .92) }]; return out;
}
