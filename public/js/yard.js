// 2.0: the grounds of Granny's House: lawn gone wild, a stone path to the porch, mud where people walk, the old brick wall round it all, the wood behind.
// Everything you can bump into comes from grannyhouse.js; this only draws.
import * as THREE from 'three';
import { boxGeo, mergeGeos } from './models.js';
import { scan } from './scans.js';
import { prop, propsReady } from './props.js';
import { b64buf } from './heavy.js';
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
export const fbm = (x, y) => vn(x, y) * .5 + vn(x * 2.03 + 7, y * 2.03) * .3 + vn(x * 4.1, y * 4.1 + 3) * .2;
const sd = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
// the house as it really stands (rooms, porch, shed), and the line of the outer wall
export const HOUSE = [[-12.1, -1.8, -11.8, -2.7], [-10.6, -1.8, -2.8, 16.5], [-2, 8.1, -10.5, 2.7], [5.4, 13.8, -10.5, -2.7], [-1.9, 8.1, 2.6, 6.9], [-17.6, -12.9, -20.3, -14.8], [-7.7, -4.6, 16.4, 18.4], [-7.7, -4.6, -13.7, -11.6], [13.6, 15.7, -8.3, -5.2], [-14.1, -12, -8.3, -5.2], [-11.9, -10.4, 2.6, 5.4]];
export const WALL = [[-30.2, -21.4], [-21.1, -30], [23.9, -29.8], [30.7, -23], [30.7, 20.4], [20.3, 30.5], [-21.2, 30.4], [-30.2, 21.4]];
const inHouse = (x, z, p = 0) => HOUSE.some(r => x > r[0] - p && x < r[1] + p && z > r[2] - p && z < r[3] + p);
const houseD = (x, z) => { let d = 99; for (const r of HOUSE) d = Math.min(d, Math.hypot(Math.max(r[0] - x, 0, x - r[1]), Math.max(r[2] - z, 0, z - r[3]))); return d; };
const wallD = (x, z) => { let d = 99; for (let i = 0; i < 8; i++) { const a = WALL[i], b = WALL[(i + 1) % 8]; d = Math.min(d, sd(x, z, a[0], a[1], b[0], b[1])); } return d; };
const inYard = (x, z) => { let c = false; for (let i = 0, j = 7; i < 8; j = i++) { const a = WALL[i], b = WALL[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const EXT = 40, MOON = [.81, .463, .347];

// ---------- low mist, and the moon lighting the haze in front of it ----------
let fogIn = false;
export function installMist() {
  if (fogIn) return; fogIn = true; const C = THREE.ShaderChunk;
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogW;');
  C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vFogW = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;');
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogW;');
  const old = C.fog_fragment, a = 'float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );', b = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
  if (!old.includes(a) || !old.includes(b)) { console.warn('fog chunk changed'); return; }
  C.fog_fragment = old.replace(a, `float fY0 = max(cameraPosition.y, 0.0), fY1 = max(vFogW.y, 0.0), fDy = fY1 - fY0, fE0 = exp(-fY0 / 1.1), fE1 = exp(-fY1 / 1.1);
    float fAvg = abs(fDy) < 0.02 ? fE0 : 1.1 * (fE0 - fE1) / fDy;
    float fIn = step(-10.6, vFogW.x) * step(vFogW.x, 8.0) * step(-11.8, vFogW.z) * step(vFogW.z, 2.6) + step(-10.6, vFogW.x) * step(vFogW.x, -1.8) * step(2.6, vFogW.z) * step(vFogW.z, 16.5);
    float fMist = clamp(fAvg, 0.0, 1.0) * max(0.0, vFogDepth - 3.0) * 0.95 * fogDensity * (1.0 - 0.85 * min(fIn, 1.0));
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth - fMist );`)
    .replace(b, `float fMoon = max(dot(normalize(vFogW - cameraPosition), vec3(${MOON.join(', ')})), 0.0);
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * (1.0 + 1.3 * pow(fMoon, 3.0)) + vec3(.045, .062, .1) * pow(fMoon, 9.0), fogFactor );`);
}

// ---------- what is where: stone path, mud, shade close to walls, how thick the grass is ----------
export function plan(M, trails, lite) {
  const N = lite ? 256 : 512, px = new Uint8Array(N * N * 4), d = new Float32Array(N * N), cell = EXT * 2 / N, near = new Float32Array(N * N).fill(9);
  const G = M.gates, front = G.find(g => g.dir > 0) || { x: 6, z: 30.7 }, back = G.find(g => g.dir < 0) || { x: -4, z: -29.9 };
  const walk = [[front.x, front.z + 9], [front.x, front.z - 3], [front.x - 1.5, 22], [3.4, 15], [3.0, 10.5], [4.4, 7.2]], lane = [[back.x, back.z - 9], [back.x, back.z + 2.5], [-9.5, -22], [-20.5, -13], [-20, -6], [-15, 1], [-13.5, 12], [-12, 21], [-3, 21], [3, 17]], east = [[3.2, 13], [11, 15.5], [19, 10], [20, 0], [18, -12], [10, -16], [0, -25]];
  const stamp = (x0, x1, z0, z1, f) => { const a = Math.max(0, Math.floor((x0 + EXT) / cell)), b = Math.min(N - 1, Math.ceil((x1 + EXT) / cell)), c = Math.max(0, Math.floor((z0 + EXT) / cell)), e = Math.min(N - 1, Math.ceil((z1 + EXT) / cell)); for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) f(j * N + i, (i + .5) * cell - EXT, (j + .5) * cell - EXT); };
  const S = new Float32Array(N * N), U = new Float32Array(N * N);
  const line = (pts, w, A, k, rough) => { for (let n = 0; n + 1 < pts.length; n++) { const [ax, az] = pts[n], [bx, bz] = pts[n + 1], p = w + 1.2; stamp(Math.min(ax, bx) - p, Math.max(ax, bx) + p, Math.min(az, bz) - p, Math.max(az, bz) + p, (i, x, z) => { const q = sd(x + (vn(x * .5, z * .5) - .5) * 1.1, z + (vn(x * .5 + 9, z * .5) - .5) * 1.1, ax, az, bx, bz) + (vn(x * 2.2, z * 2.2) - .5) * rough; A[i] = Math.max(A[i], k * (1 - ss(w * .72, w, q))); }); } };
  line(walk, 1.05, S, 1, .5); line(walk, 1.9, U, .6, .8); line(lane, .95, U, .95, .8); line(east, .8, U, .8, .9); for (const [ax, az, bx, bz] of trails) line([[ax, az], [bx, bz]], .6, U, .62, .7);
  for (const g of M.gens) stamp(g.x - 3, g.x + 3, g.z - 3, g.z + 3, (i, x, z) => { U[i] = Math.max(U[i], 1 - ss(.9, 2.4, Math.hypot(x - g.x, z - g.z) + (vn(x * 2, z * 2) - .5) * .9)); });
  for (const g of M.cages) stamp(g.x - 2, g.x + 2, g.z - 2, g.z + 2, (i, x, z) => { U[i] = Math.max(U[i], .9 - ss(.7, 1.7, Math.hypot(x - g.x, z - g.z) + (vn(x * 2, z * 2) - .5) * .7)); });
  for (const b of M.boxes) { if (b.hx > 20 || b.hz > 20) continue; stamp(b.x - b.hx - 1.3, b.x + b.hx + 1.3, b.z - b.hz - 1.3, b.z + b.hz + 1.3, (i, x, z) => { near[i] = Math.min(near[i], Math.hypot(Math.max(Math.abs(x - b.x) - b.hx, 0), Math.max(Math.abs(z - b.z) - b.hz, 0))); }); }
  for (const c of M.circles) if (c.kind !== 'mesh') stamp(c.x - c.r - 1.2, c.x + c.r + 1.2, c.z - c.r - 1.2, c.z + c.r + 1.2, (i, x, z) => { near[i] = Math.min(near[i], Math.max(0, Math.hypot(x - c.x, z - c.z) - c.r)); });
  stamp(-EXT, EXT, -EXT, EXT, (i, x, z) => {
    const n = fbm(x * .16, z * .16), h = houseD(x, z), w = wallD(x, z), nr = Math.min(near[i], h, w), bare = ss(.56, .7, fbm(x * .3 + 20, z * .3)) * .8;
    U[i] = Math.min(1, Math.max(U[i], bare * (1 - S[i]))); const u = U[i], in0 = h <= .02;
    d[i] = in0 || near[i] <= .03 ? 0 : Math.max(0, (1 - S[i] * 1.15) * (1 - u * .93)) * (.55 + .65 * ss(.3, .6, n)) * (nr < .9 ? 1.25 : 1); if (d[i] > 1) d[i] = 1;
    px[i * 4] = S[i] * 255; px[i * 4 + 1] = u * 255; px[i * 4 + 2] = (1 - .62 * (1 - ss(0, .95, nr))) * (1 - .5 * Math.min(1, d[i])) * 255; px[i * 4 + 3] = n * 255;
  });
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const at = A => (x, z) => { const i = Math.floor((x + EXT) / cell), j = Math.floor((z + EXT) / cell); return i < 0 || j < 0 || i >= N || j >= N ? 0 : A[j * N + i]; };
  return { t, dens: at(d), mud: at(U), stone: at(S), near: (x, z) => Math.min(at(near)(x, z), houseD(x, z), wallD(x, z)) };
}
const HEAD = `uniform sampler2D yS, yG, yM, yP; varying vec2 vY;
  vec4 y2(sampler2D t, vec2 u, float k){ return mix(texture2D(t, u), texture2D(t, mat2(.8, -.6, .6, .8) * u * .73 + .37), k); }`;
const COL = `vec4 ys = texture2D(yS, vY / ${EXT * 2}.0 + .5); float yo = step(max(abs(vY.x), abs(vY.y)), ${EXT}.0); ys = mix(vec4(0., .25, .8, .5), ys, yo);
  float yk = smoothstep(.35, .65, ys.a); vec2 uG = vY / 2.6, uM = vY / 2.2, uP = vY / 2.7;
  vec3 cG = y2(yG, uG, yk).rgb, cM = y2(yM, uM, yk).rgb, cP = texture2D(yP, uP).rgb; float hG = dot(cG, vec3(.333)), hP = dot(cP, vec3(.333));
  float mM = smoothstep(.38, .62, ys.g + (.34 - hG) * .7), mP = smoothstep(.36, .6, ys.r + (hP - .16) * 1.3 - .05);
  cG = mix(vec3(hG), cG, .62) * vec3(.46, .44, .33) * mix(.72, 1.12, ys.a); cM *= vec3(.82, .73, .64); cP *= vec3(.98, 1.0, 1.02) * 1.15;
  vec3 yC = mix(mix(cG, cM, mM), cP, mP) * ys.b;`;
export function ground(P, lite) {
  const g = new THREE.PlaneGeometry(340, 340, 68, 68); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.max(Math.abs(x), Math.abs(z)); void r; p.setY(i, landY(x, z)); } g.computeVertexNormals();
  const U = { yS: { value: P.t }, yG: { value: scan('y_grass') }, yM: { value: scan('y_mud') }, yP: { value: scan('y_stone') } };
  const m = lite ? new THREE.MeshLambertMaterial({ color: new THREE.Color(1.25, 1.25, 1.3) }) : new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: .4 });
  if (!lite) Object.assign(U, { nG: { value: scan('y_grass_n', 1, true) }, nM: { value: scan('y_mud_n', 1, true) }, nP: { value: scan('y_stone_n', 1, true) } });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD + (lite ? '' : 'uniform sampler2D nG, nM, nP;')).replace('#include <color_fragment>', COL + 'diffuseColor.rgb *= yC;');
    if (!lite) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= .68; reflectedLight.directSpecular *= .5;')
      .replace('#include <roughnessmap_fragment>', 'float yw = mM * (1. - mP) * smoothstep(.55, .85, ys.g) * smoothstep(.5, .3, hG); float roughnessFactor = mix(mix(.95, .8, mM), .66, mP); roughnessFactor = mix(roughnessFactor, .52, yw * .8);')
      .replace('#include <normal_fragment_maps>', 'vec3 yn = mix(mix(y2(nG, uG, yk).xyz, y2(nM, uM, yk).xyz, mM), texture2D(nP, uP).xyz, mP) * 2. - 1.; yn.xy *= 1.5; vec3 yW = normalize(vec3(yn.x, yn.z * 1.0, -yn.y)); normal = normalize((viewMatrix * vec4(normalize(yW + (inverseTransformDirection(normal, viewMatrix) - vec3(0., 1., 0.))), 0.)).xyz);');
  };
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.name = 'ground'; return o;
}

// ---------- grass ----------
// PC: blades. A tuft is a handful of curved blades near you and a few broad ones further off; each tuft shrinks out of one and into the other.
function tuft(n, segs, w, spread, seed) {
  const pos = [], nor = [], uv = [], idx = []; let q = seed; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let b = 0; b < n; b++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * spread, x0 = Math.cos(a) * d, z0 = Math.sin(a) * d, yaw = r() * 6.283, dx = Math.cos(yaw), dz = Math.sin(yaw), h = .55 + r() * .6, lean = (.1 + r() * r() * .75) * h, la = a + (r() - .5) * 2.2, lx = Math.cos(la), lz = Math.sin(la), i0 = pos.length / 3, tint = r(), ww = w * (.7 + r() * .6);
    for (let s = 0; s <= segs; s++) { const t = s / segs, y = h * (t - .18 * t * t * (lean / h)), o = lean * t * t, k = ww * (1 - t * t) * .5 + .0006, cx = x0 + lx * o, cz = z0 + lz * o, nx = -dz * .55 - lx * .2, nz = dx * .55 - lz * .2, L = Math.hypot(nx, .85, nz);
      for (const e of s === segs ? [0] : [-1, 1]) { pos.push(cx + dx * k * e, y, cz + dz * k * e); nor.push(nx / L, .85 / L, nz / L); uv.push(tint, t); } }
    for (let s = 0; s < segs; s++) { const i = i0 + s * 2; if (s === segs - 1) idx.push(i, i + 1, i + 2); else idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
function card(w, h, n) { const q = new THREE.PlaneGeometry(w, h); q.translate(0, h / 2 - .02, 0); const g = mergeGeos(Array.from({ length: n }, (_, i) => ({ geo: q, matrix: new THREE.Matrix4().makeRotationY(i * Math.PI / n + .3) }))), N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0); return g; }
function bladeMat(Y, near, map) {
  const lit = Y.lite, m = lit ? new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...(map ? { map, alphaTest: .5 } : {}) }) : new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .62, metalness: 0, envMapIntensity: .25, ...(map ? { map, alphaTest: .36 } : {}) });
  m.onBeforeCompile = s => {
    s.uniforms.yT = Y.T; s.uniforms.yC = Y.C; s.uniforms.yR = { value: near }; s.uniforms.yF = Y.F;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float yT; uniform vec3 yC; uniform vec4 yR; uniform vec3 yF[5]; varying vec2 vB;').replace('#include <begin_vertex>', `
      vec3 transformed = position; vec3 yo = instanceMatrix[3].xyz; float yh = ${map ? 'uv.y' : 'position.y'}; vB = uv;
      float yd = distance(yo.xz, yC.xz) + (fract(yo.x * 7.31 + yo.z * 3.17) - .5) * 2.; float ysz = smoothstep(yR.x, yR.y, yd) * (1. - smoothstep(yR.z, yR.w, yd)); transformed *= ysz;`)
      .replace('#include <project_vertex>', `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.); float yb = yh * yh;
      float g1 = sin(yT * .9 + yo.x * .23 + yo.z * .17), g2 = sin(yT * 2.7 + yo.x * 1.1 - yo.z * .8 + position.x * 9.), gu = .35 + .65 * smoothstep(-.2, 1., sin(yT * .31 + yo.x * .06 - yo.z * .04)); mvPosition.xz += vec2(.13, .055) * (g1 * .75 + .5 + g2 * .28) * gu * yb * ysz;
      for (int i = 0; i < 5; i++) { vec2 fd = mvPosition.xz - yF[i].xz; float fl = length(fd), fk = (1. - smoothstep(.12, .62, fl)) * step(abs(yF[i].y), .6) * step(.02, yh); mvPosition.xz += fd / max(fl, .05) * fk * .3 * yh * 1.6; mvPosition.y *= 1. - fk * .62; }
      mvPosition = viewMatrix * modelMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <color_fragment>', `#include <color_fragment>
      ${map ? 'diffuseColor.rgb *= mix(.5, 1.15, smoothstep(0., .8, vB.y));' : 'diffuseColor.rgb *= mix(.20, 1.2, pow(vB.y, .8)) * mix(vec3(.86, .94, .66), vec3(1.3, 1.08, .74), vB.x * vB.x) * mix(.82, 1.16, fract(vB.x * 7.3));'}`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= ' + (lit ? '.9' : '.50') + '; reflectedLight.directSpecular *= .22;');
  };
  m.customProgramCacheKey = () => 'yard' + !!map + lit; return m;
}
export function grass(W, M, P, R, q, quality) {
  const lite = quality === 'low' || quality === 'potato', hi = quality === 'high', Y = W.yard = { lite, T: { value: 0 }, C: { value: new THREE.Vector3() }, F: { value: Array.from({ length: 5 }, () => new THREE.Vector3(0, 99, 0)) }, tiles: [] };
  if (quality === 'potato' || q.grass === 0) return; const k = q.grass / (lite ? 1200 : hi ? 8000 : 4500), per = (lite ? 6.5 : hi ? 16 : 11) * Math.min(1.6, k), TS = lite ? 6 : 5, r1 = hi ? 13 : 9.5, r2 = lite ? 24 : hi ? 46 : 36;
  Object.assign(Y, { r1, r2, TS }); const gA = lite ? tuft(9, 2, .034, .3, 71) : tuft(hi ? 17 : 15, 3, .019, .27, 71), gB = lite ? null : tuft(6, 2, .062, .3, 37), mA = lite ? bladeMat(Y, new THREE.Vector4(-2, -1, r2 - 9, r2)) : bladeMat(Y, new THREE.Vector4(-2, -1, r1 - 2.5, r1)), mB = lite ? null : bladeMat(Y, new THREE.Vector4(r1 - 2.5, r1, r2 - 9, r2));
  const tall = card(.85, .8, 2), mT = bladeMat(Y, new THREE.Vector4(-2, -1, r2 - 6, r2 + 2), scan('g_grass'));
  const o = new THREE.Object3D(), c = new THREE.Color(), lo = new THREE.Color(0x353a24), dry = new THREE.Color(0x7c6f4c), dark = new THREE.Color(0x232b1d); let total = 0;
  for (let tz = -32; tz < 32; tz += TS) for (let tx = -32; tx < 32; tx += TS) {
    const L = [], H = [], n = Math.round(per * TS * TS);
    for (let i = 0; i < n; i++) { const x = tx + R() * TS, z = tz + R() * TS, d = P.dens(x, z); if (R() > d || !inYard(x, z)) continue; const nr = P.near(x, z), f = fbm(x * .16, z * .16), e = fbm(x * .55 + 40, z * .55), hgt = (.15 + .27 * ss(.33, .68, e) + (nr < 1.1 ? .16 * (1 - nr / 1.1) : 0)) * (.6 + .5 * d) * (.8 + R() * .45); L.push([x, z, hgt, f, e]); }
    const nt = TS * TS * (lite ? .16 : .42); for (let i = 0; i < nt; i++) { const x = tx + R() * TS, z = tz + R() * TS, nr = P.near(x, z), e = fbm(x * .55 + 40, z * .55); if (!inYard(x, z) || P.dens(x, z) < .45 || R() > (nr < .8 ? .95 : ss(.5, .66, e) * .75)) continue; H.push([x, z, .5 + R() * .55 + (nr < .8 ? .15 : 0), e]); }
    const mk = (geo, mat, list, f) => { if (!list.length || !geo) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((t, i) => f(im, t, i)); im.computeBoundingSphere(); im.boundingSphere.radius += .6; im.receiveShadow = true; im.castShadow = false; im.name = 'grass'; im.matrixAutoUpdate = false; W.scene.add(im); return im; };
    const put = (im, [x, z, h, f, e], i) => { const wd = .8 + h * .9; o.position.set(x, 0, z); o.rotation.set(0, R() * 6.283, 0); o.scale.set(wd, h * 1.25, wd); o.updateMatrix(); im.setMatrixAt(i, o.matrix); c.copy(lo).lerp(dry, ss(.34, .68, e) * .85 + R() * .2).lerp(dark, ss(.5, .3, f) * .6).multiplyScalar(lite ? .82 : 1.0); im.setColorAt(i, c); };
    const near = mk(gA, mA, L, put); let far = null; if (near && gB) { far = new THREE.InstancedMesh(gB, mB, L.length); far.instanceMatrix = near.instanceMatrix; far.instanceColor = near.instanceColor; far.boundingSphere = near.boundingSphere; far.receiveShadow = true; far.name = 'grass'; far.matrixAutoUpdate = false; W.scene.add(far); }
    const t2 = mk(tall, mT, H, (im, [x, z, h, e], i) => { o.position.set(x, 0, z); o.rotation.set(0, R() * 6.283, 0); o.scale.set(.8 + R() * .4, h, .8 + R() * .4); o.updateMatrix(); im.setMatrixAt(i, o.matrix); c.setRGB(.62, .60, .47).multiplyScalar(.5 + R() * .35 + e * .2); im.setColorAt(i, c); });
    if (near || t2) Y.tiles.push({ x: tx + TS / 2, z: tz + TS / 2, near, far, tall: t2 }); total += L.length;
  }
  Y.count = total;
}
export function updateYard(W, S, t, f, cam) {
  const Y = W.yard; if (!Y) return; Y.T.value = t; const c = cam || f; if (!c) return; Y.C.value.set(c.x, 0, c.z); const hf = Y.TS * .75;
  for (const k of Y.tiles) { const d = Math.hypot(k.x - c.x, k.z - c.z); if (k.near) k.near.visible = d < (Y.lite ? Y.r2 : Y.r1) + hf; if (k.far) k.far.visible = d > Y.r1 - 3.5 - hf && d < Y.r2 + hf; if (k.tall) k.tall.visible = d < Y.r2 + 2 + hf; }
  if (S && S.players) { let n = 0; const L = S.players.filter(p => !(p.fl > 0)).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)); for (let i = 0; i < 5; i++) { const p = L[i]; Y.F.value[i].set(p ? p.x : 0, p ? p.y || 0 : 99, p ? p.z : 0); } void n; }
}

// ---------- the outer wall: old brick on a plinth, piers, cap stones gone here and there, stretches where the top has come down ----------
export function outerWall(groups, M, R, lite) {
  const B = groups.brick ||= [], S = groups.stone ||= [], m4 = (x, y, z, ry, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)), col = (a, b) => { const k = a + (b - a) * R(); return new THREE.Color(k, k * (.97 + R() * .05), k * (.95 + R() * .07)); };
  const shift = g => { const u = g.attributes.uv, a = R(), b = R(); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + a, u.getY(i) + b); return g; }, H0 = 3.05, T = .46;
  for (let e = 0; e < 8; e++) {
    const [ax, az] = WALL[e], [bx, bz] = WALL[(e + 1) % 8]; if (e === 4) continue; // (the gatehouse stands in that corner)
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, ry = -Math.atan2(uz, ux), ox = uz, oz = -ux, at = (s, o) => [ax + ux * s + ox * o, az + uz * s + oz * o]; // (o: outwards)
    const gaps = M.gates.map(g => [(g.x - ax) * ux + (g.z - az) * uz, Math.abs((g.x - ax) * ox + (g.z - az) * oz)]).filter(g => g[1] < 2 && g[0] > 0 && g[0] < L).map(g => [g[0] - 3.1, g[0] + 3.1]), runs = []; let s = 0; for (const g of gaps) { runs.push([s, g[0]]); s = g[1]; } runs.push([s, L]);
    for (const [s0, s1] of runs) {
      const len = s1 - s0; if (len < .3) continue; const np = Math.max(1, Math.round(len / 4.9)), step = len / np;
      for (let i = 0; i <= np; i++) { const [x, z] = at(s0 + step * i, T / 2), h = H0 + .22; B.push({ geo: shift(boxGeo(.62, h, T + .3, 1.9)), matrix: m4(x, h / 2, z, ry), color: col(.8, .95) }); S.push({ geo: shift(boxGeo(.8, .15, T + .46, 1.1)), matrix: m4(x, h + .07, z, ry + (R() - .5) * .04), color: col(.6, .78) }); if (R() > .25) S.push({ geo: shift(boxGeo(.5, .14, T + .18, 1.1)), matrix: m4(x, h + .21, z, ry + (R() - .5) * .06), color: col(.6, .75) }); }
      for (let i = 0; i < np; i++) {
        const a = s0 + step * i + .3, w = step - .6, seg = lite ? 4 : 12, down = R() < .22, h = H0 - (down ? .5 + R() * .5 : R() * .1), g = new THREE.BoxGeometry(w, h, T, seg, lite ? 2 : 6, 1), p = g.attributes.position, u = g.attributes.uv, n = g.attributes.normal, sdv = R() * 40, bow = (R() - .4) * .09;
        for (let k = 0; k < p.count; k++) { const X = p.getX(k), yy = (p.getY(k) + h / 2) / h, j = Math.floor((X / w + .5) * 14), jag = down ? -Math.abs(Math.sin(X / w * 3.1 + sdv)) * .7 - (hash(j, sdv) > .5 ? .09 : 0) : 0, Y1 = p.getY(k) + (yy > .99 ? jag : 0); p.setY(k, Y1); p.setZ(k, p.getZ(k) + bow * Math.sin(yy * 2.6) * Math.cos(X / w * 3) * 1.4); const sx = Math.abs(n.getX(k)) > .5, top = Math.abs(n.getY(k)) > .5; u.setXY(k, (sx ? p.getZ(k) : X) / 1.9 + sdv, (top ? p.getZ(k) : Y1) / 1.9); }
        g.computeVertexNormals(); const [x, z] = at(a + w / 2, T / 2); B.push({ geo: g, matrix: m4(x, h / 2, z, ry), color: col(.84, .98) }); const [x2, z2] = at(a + w / 2, T / 2); B.push({ geo: shift(boxGeo(w, .42, T + .14, 1.9)), matrix: m4(x2, .21, z2, ry), color: col(.62, .74) });
        if (!down) { let c = a; while (c < a + w - .05) { const cw = Math.min(.62 + R() * .2, a + w - c); if (R() > .12) { const [cx, cz] = at(c + cw / 2, T / 2 + (R() - .5) * .03); S.push({ geo: shift(boxGeo(cw - .02, .1, T + .2, 1.1)), matrix: m4(cx, h + .045, cz, ry + (R() - .5) * .03, (R() - .5) * .03, (R() - .5) * .02), color: col(.58, .82) }); } c += cw; } }
        else for (let c = 0; c < (lite ? 5 : 14); c++) { const o = -.15 - R() * R() * .9, [cx, cz] = at(a + R() * w, o); B.push({ geo: shift(boxGeo(.23, .08, .11, .9)), matrix: m4(cx, .03 + R() * .03, cz, R() * 6.28, (R() - .5) * .5, (R() - .5) * .5), color: col(.7, 1) }); }
      }
    }
  }
}

// the land outside: flat to the wall, then rising into the wood
const landY = (x, z) => { const r = Math.max(Math.abs(x), Math.abs(z)); return r > 44 ? ss(44, 120, r) * 13 + (fbm(x * .05, z * .05) - .4) * 5 * ss(44, 70, r) : 0; };

// ---------- trees ----------
// The wood: photographed trees that turn to face you, each with three pictures of how it catches light (from its right, its left, the front), so the moon
// lights every one from the proper side. In the garden: the same bare tree with a real trunk, its crown on crossed cards that throw branch shadows.
const WOOD = [['bare1', 1, 24.66, .5], ['bare2', .5, 21, .5], ['fir1', .5, 17, 1], ['fir2', .5, 15, 1]];
function woodMat(n, asp, lite) {
  const m = new THREE.MeshBasicMaterial({ map: scan('t_' + n), alphaTest: .42, side: THREE.DoubleSide, color: new THREE.Color(1, 1, 1) });
  m.onBeforeCompile = s => {
    s.uniforms.tL = { value: scan('t_' + n + '_l', 1, true) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vL;').replace('#include <project_vertex>', `
      vec3 o = instanceMatrix[3].xyz; float sz = length(instanceMatrix[1].xyz), fl = instanceMatrix[0].x < 0. ? -1. : 1.; vec3 to = normalize(vec3(cameraPosition.x - o.x, 0., cameraPosition.z - o.z)), rt = vec3(to.z, 0., -to.x);
      vec3 wp = o + rt * position.x * sz * fl + vec3(0., position.y * sz, 0.); vec3 mo = vec3(${MOON.join(', ')}); float a = dot(mo, rt) * fl; vL = vec4(max(a, 0.), max(-a, 0.), max(dot(mo, to), 0.), max(-dot(mo, to), 0.));
      vec4 mvPosition = viewMatrix * vec4(wp, 1.); gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tL; varying vec4 vL;').replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      vec3 L3 = texture2D(tL, vMapUv).rgb; float li = dot(L3, vL.xyz) + vL.w * .12 * (L3.r + L3.g); diffuseColor.rgb *= vec3(.050, .068, .108) * ${lite ? '1.5' : '1.15'} + vec3(.62, .80, 1.15) * li * ${lite ? '.75' : '.85'};`);
  };
  m.customProgramCacheKey = () => 'wood' + lite; return m;
}
export function trees(W, M, R, lite) {
  const L = WOOD.map(() => []), n = lite ? 210 : 420, m = new THREE.Matrix4();
  for (let i = 0; i < n * 3 && L.reduce((a, b) => a + b.length, 0) < n; i++) {
    const a = R() * 6.283, near = i % 3 === 0, d = near ? 34 + R() * 7 : 38 + Math.pow(R(), .8) * 62, x = Math.cos(a) * d * 1.06, z = Math.sin(a) * d * 1.06; if (inYard(x, z) || wallD(x, z) < 2.4 || M.gates.some(g => Math.abs(x - g.x) < 5 && Math.sign(z) === g.dir && Math.abs(z) < 46)) continue;
    const k = R() < (near ? .5 : .24) ? (R() < .6 ? 0 : 1) : 2 + (R() < .5 ? 0 : 1), [, , h] = WOOD[k], s = h * (.72 + R() * .55) * (near && k > 1 ? .8 : 1); L[k].push([x, landY(x, z) - .25, z, s, R() < .5 ? -1 : 1]);
  }
  WOOD.forEach(([nm, asp], k) => { if (!L[k].length) return; const g = new THREE.PlaneGeometry(asp, 1); g.translate(0, .5, 0); const im = new THREE.InstancedMesh(g, woodMat(nm, asp, lite), L[k].length); L[k].sort((a, b) => Math.hypot(a[0], a[2]) - Math.hypot(b[0], b[2])).forEach(([x, y, z, s, f], i) => im.setMatrixAt(i, m.makeScale(s * f, s, s).setPosition(x, y, z))); im.frustumCulled = false; im.castShadow = false; im.name = 'wood'; im.renderOrder = -1; W.scene.add(im); });
  // the garden's own trees
  const H = 24.66, crown = mergeGeos([0, 1.05, 2.1].map(a => { const q = new THREE.PlaneGeometry(H, H * .74); q.translate(-.03 * H, H * .63, 0); const u = q.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, .26 + u.getY(i) * .74); /* (only what is above your head: the trunk below is real) */ return { geo: q, matrix: new THREE.Matrix4().makeRotationY(a) }; })), cn = crown.attributes.normal; for (let i = 0; i < cn.count; i++) cn.setXYZ(i, .5, .78, .2);
  const map = scan('t_bare1'), cm = lite ? new THREE.MeshLambertMaterial({ map, alphaTest: .45, side: THREE.DoubleSide, color: new THREE.Color(.62, .62, .62) }) : new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, color: new THREE.Color(.42, .42, .43), roughness: 1, envMapIntensity: .2 }); cm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'if (vMapUv.y < .33 + .055 * sin(vMapUv.x * 61.) + .05 * sin(vMapUv.x * 23. + 1.) + .03 * sin(vMapUv.x * 170.)) discard;\n#include <alphatest_fragment>').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  const bm = lite ? new THREE.MeshLambertMaterial({ map: scan('w_trunk'), color: 0xb0aaa2 }) : new THREE.MeshStandardMaterial({ map: scan('w_trunk'), normalMap: scan('w_trunk_n', 1, true), normalScale: new THREE.Vector2(1.4, 1.4), color: 0xa8a29a, roughness: 1, envMapIntensity: .3 });
  for (const t of M.yardTrees || []) { const o = new THREE.Mesh(crown, cm); o.position.set(t.x, -.1, t.z); o.rotation.y = t.rot; o.scale.setScalar(t.s); o.castShadow = true; o.name = 'crown'; o.userData.keep = true; W.scene.add(o); }
  trunk().then(g => { if (g) for (const t of M.yardTrees || []) { const o = new THREE.Mesh(g, bm); o.position.set(t.x, 0, t.z); o.rotation.y = t.rot; o.scale.setScalar(t.s); o.castShadow = o.receiveShadow = true; W.scene.add(o); } });
}
let TK = null;
function trunk() {
  return TK ||= (async () => { const el = document.getElementById('nb-tree-bin'); let ab = el && el.textContent.trim() ? await b64buf(el.textContent.trim()) : null; if (!ab) for (const u of document.querySelector('script[type=importmap]') ? ['models/tree.bin', 'public/models/tree.bin'] : ['public/models/tree.bin', 'models/tree.bin']) { try { const r = await fetch(u); if (r.ok) { ab = await r.arrayBuffer(); break; } } catch {} } if (!ab) return null;
    const [nv, ni] = new Uint32Array(ab, 0, 2), f = new Float32Array(ab, 8, nv * 8), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = f[i * 8 + k]; N[i * 3 + k] = f[i * 8 + 3 + k]; } U[i * 2] = f[i * 8 + 6]; U[i * 2 + 1] = 1 - f[i * 8 + 7]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ab.slice(8 + nv * 32, 8 + nv * 32 + ni * 2)), 1)); return g; })();
}

// ---------- graves, the well, the angel, the rocking chair ----------
export function dressing(W, groups, M, R, lite) {
  const S = groups.stone ||= [], D = groups.wood ||= [], m4 = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)), C = k => new THREE.Color(k, k, k * 1.02), uvm = (g, t) => { const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2), a = R(), b = R(); for (let i = 0; i < p.count; i++) { const X = Math.abs(n.getX(i)), Y = Math.abs(n.getY(i)); u[i * 2] = (X > .6 ? p.getZ(i) : p.getX(i)) / t + a; u[i * 2 + 1] = (Y > .6 ? p.getZ(i) : p.getY(i)) / t + b; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); if (!g.index) g.setIndex([...Array(p.count).keys()]); return g; };
  // a stone footing under the bay windows and round the walls (the old model hangs a hand's breadth over the ground there)
  for (const [x0, x1, z0, z1] of [[-7.45, -4.85, 15.9, 18.05], [-7.45, -4.85, -13.35, -11.4], [13.4, 15.35, -8.0, -5.5], [-13.75, -11.8, -8.0, -5.5], [-11.65, -10.3, 2.85, 5.2]]) S.push({ geo: boxGeo(x1 - x0, .5, z1 - z0, 1.15), matrix: m4((x0 + x1) / 2, .2, (z0 + z1) / 2), color: C(.6) });
  for (const g of M.graves || []) {
    const lean = (g.r - .5) * .22, side = (((g.r * 7.3) % 1) - .5) * .16, ry = (((g.r * 3.1) % 1) - .5) * .3, h = .72 + ((g.r * 5.7) % 1) * .34;
    if (g.k === 'cross') { const q = m4(g.x, 0, g.z, lean, ry, side), P = (w, hh, d, x, y) => S.push({ geo: uvm(new THREE.BoxGeometry(w, hh, d), .9), matrix: q.clone().multiply(m4(x, y, 0)), color: C(.86) }); P(.15, 1.25, .13, 0, .55); P(.66, .15, .13, 0, .84); P(.5, .2, .34, 0, .04); }
    else { const s = new THREE.Shape(), w = .3 + ((g.r * 9.1) % 1) * .06; s.moveTo(-w, -.2); s.lineTo(w, -.2); s.lineTo(w, h - w * .8); if (g.r > .5) s.absarc(0, h - w * .8, w, 0, Math.PI); else { s.quadraticCurveTo(w * .9, h, w * .35, h + .03); s.lineTo(-w * .35, h + .03); s.quadraticCurveTo(-w * .9, h, -w, h - w * .8); } const e = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .018, bevelThickness: .02, bevelSegments: 1, curveSegments: lite ? 6 : 12 }); e.translate(0, 0, -.05); S.push({ geo: uvm(e, .9), matrix: m4(g.x, 0, g.z, lean, ry, side), color: C(.8 + R() * .2) }); }
    const md = new THREE.SphereGeometry(1, 12, 6, 0, 6.283, 0, 1.57); md.scale(.42, .13, .95); (groups.mound ||= []).push({ geo: uvm(md, 1.4), matrix: m4(g.x + Math.sin(ry) * .9, -.01, g.z + Math.cos(ry) * 1.05, 0, ry), color: C(1) });
  }
  if (M.well) { const { x, z } = M.well, n = lite ? 10 : 14; for (let c = 0; c < 5; c++) for (let i = 0; i < n; i++) { const a = (i + (c % 2) * .5) / n * 6.283 + (R() - .5) * .04, r = .84 + (R() - .5) * .04; S.push({ geo: uvm(new THREE.BoxGeometry(.2 + R() * .05, .17, .26 + R() * .05), .8), matrix: m4(x + Math.cos(a) * r, .08 + c * .17, z + Math.sin(a) * r, (R() - .5) * .05, -a, (R() - .5) * .05), color: C(.72 + R() * .28) }); }
    for (const e of [-1, 1]) D.push({ geo: boxGeo(.13, 2.25, .13, 1.6), matrix: m4(x + e * .92, 1.12, z, 0, .1, e * .012), color: C(.75) }); D.push({ geo: boxGeo(2.1, .11, .11, 1.6), matrix: m4(x, 1.72, z), color: C(.7) }); for (const e of [-1, 1]) for (let i = 0; i < 6; i++) if (!(e > 0 && i === 2)) D.push({ geo: boxGeo(.39, .03, .95, 1.6), matrix: m4(x - 1.02 + i * .41, 2.28 - .1, z + e * .36, e * .72, 0, (R() - .5) * .03), color: C(.62 + R() * .3) });
    const hole = new THREE.Mesh(new THREE.CircleGeometry(.72, 20), new THREE.MeshBasicMaterial({ color: 0x020304 })); hole.rotation.x = -Math.PI / 2; hole.position.set(x, .5, z); W.scene.add(hole); const rope = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .8, 5), new THREE.MeshLambertMaterial({ color: 0x5a4c38 })); rope.position.set(x + .1, 1.33, z); W.scene.add(rope); }
  if (!propsReady()) return; const put = (n, x, y, z, ry, s) => { const g = prop(n); if (!g) return; g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); W.scene.add(g); return g; };
  if (M.well) put('bucket', M.well.x + .1, .8, M.well.z, .5, 1); if (M.statue) put('statue', M.statue.x - .25, 0, M.statue.z + .3, .6, 1.15); if (M.rocker) put('rocker', M.rocker.x, .12, M.rocker.z, 2.2, 1);
  for (const [x, z, s, r] of [[-28.6, 20.2, 1.1, .4], [-20.2, 28.9, 1.3, 2], [29.4, -20.6, 1.4, 4], [-27.6, -22.6, 1.5, 1]]) put('boulder', x, -.12, z, r, s * .8);
}
