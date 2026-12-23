// 1.9.0: the survivors are real people. Models and motion capture: Microsoft Rocketbox (MIT licence, github.com/microsoft/
// Microsoft-Rocketbox), converted by tools/humans/convert.py and anims.py.
// The game's own procedural rig still runs, unseen, for every special pose (repair, vault, crawl, hook, executions, emotes...)
// and is copied onto the skeleton; standing, walking, running and limping are motion capture. The two are blended.
// R.j holds stand-ins with the procedural rig's axes (limbs hang along -Y), so hats, crows, torches and wounds attach as before.
import * as THREE from 'three';
import { b64buf, heavy } from './heavy.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { MORI } from './mori.js';
import { execVictim, handsUp } from './exec.js';
import { auraSkinMat } from './foremanGlb.js';

// sex picks the clips; h = standing height; bare = the sleeves are short (tints skip skin-coloured pixels)
export const HUMANS = {
  mara: { sex: 'f', h: 1.72 }, june: { sex: 'f', h: 1.70 }, eli: { sex: 'm', h: 1.83 }, tomas: { sex: 'm', h: 1.79 },
  civ1: { sex: 'm', h: 1.78 }, civ2: { sex: 'm', h: 1.76 }, civ3: { sex: 'f', h: 1.70 }, civ4: { sex: 'f', h: 1.68 },
};
const MODELS = {}, loading = {}; let CLIPS = null, clipsP = null;

async function bytes(id, file) {
  const el = document.getElementById(id);
  if (el && el.textContent.trim()) { const b = await b64buf(el.textContent.trim()); el.remove(); return b; } // (read once: frees the text)
  const dev = !!document.querySelector('script[type=importmap]'); let last;
  for (const url of dev ? ['models/' + file, 'public/models/' + file] : ['public/models/' + file, 'models/' + file]) {
    try { const r = await fetch(url); if (r.ok) return await r.arrayBuffer(); last = new Error(url + ' ' + r.status); } catch (e) { last = e; }
  }
  throw last;
}
function loadClips() {
  return clipsP ||= bytes('nb-human_anims-bin', 'human_anims.bin').then(buf => {
    const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n, C = {};
    for (const c of h.clips) { const nb = h.bones.length; C[c.id] = { ...c, dur: c.n / c.fps, q: new Int16Array(buf, base + c.off, c.n * nb * 4), p: new Int16Array(buf, base + c.off + c.n * nb * 8, c.n * 3) }; }
    CLIPS = { bones: h.bones, C };
  });
}
const BN = b => 'Bip01_' + b.replace(/ /g, '_');
export function loadHuman(name) {
  if (!HUMANS[name]) return Promise.resolve(null);
  return loading[name] ||= Promise.all([loadClips(), bytes('nb-h_' + name + '-glb', 'h_' + name + '.glb').then(buf => heavy(() => new Promise((res, rej) => new GLTFLoader().parse(buf, '', res, rej))))])
    .then(([, g]) => { MODELS[name] = prepare(name, g.scene); dispatchEvent(new CustomEvent('gdbd-human', { detail: name })); return MODELS[name]; })
    .catch(e => { console.warn('human ' + name, e); return null; });
}
export const humanReady = name => !!(MODELS[name] && CLIPS);

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
// which procedural joint each bone answers to, and the bone that shows its direction
const LIMB = { 'L UpperArm': 'L Forearm', 'L Forearm': 'L Hand', 'R UpperArm': 'R Forearm', 'R Forearm': 'R Hand', 'L Thigh': 'L Calf', 'L Calf': 'L Foot', 'R Thigh': 'R Calf', 'R Calf': 'R Foot' };

function prepare(name, scene) {
  const D = HUMANS[name], B = CLIPS.bones; scene.updateMatrixWorld(true);
  const nodes = {}; scene.traverse(o => { nodes[o.name] = o; });
  const box = new THREE.Box3(); scene.traverse(o => { if (o.isSkinnedMesh) { o.computeBoundingBox(); box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
  const s = D.h / (box.max.y - box.min.y); scene.scale.setScalar(s); scene.position.y = -box.min.y * s; scene.updateMatrixWorld(true);
  const T = { name, sex: D.sex, scene, s, bones: [], idx: {} };
  B.forEach((b, i) => { T.idx[b] = i; });
  for (const b of B) {
    const n = nodes[BN(b)], par = B.findIndex(x => BN(x) === n.parent.name);
    T.bones.push({ b, par, wr: n.getWorldQuaternion(Q()), wp: n.getWorldPosition(V()), rq: n.quaternion.clone(), rp: n.position.clone(), off: V(), fix: null });
  }
  for (const x of T.bones) if (x.par >= 0) { const P = T.bones[x.par]; x.off.copy(x.wp).sub(P.wp).applyQuaternion(P.wr.clone().invert()); } // offset in the parent's frame, metres
  const arm = nodes[BN('Pelvis')].parent; T.armQi = arm.getWorldQuaternion(Q()).invert(); T.armMi = arm.matrixWorld.clone().invert();
  const down = new THREE.Vector3(0, -1, 0);
  for (const [b, c] of Object.entries(LIMB)) { const x = T.bones[T.idx[b]], y = T.bones[T.idx[c]]; x.fix = Q().setFromUnitVectors(y.wp.clone().sub(x.wp).normalize(), down); }
  T.ankle = T.bones[T.idx['L Foot']].wp.y; T.toe = T.bones[T.idx['L Toe0']].wp.y; T.hipY = T.bones[0].wp.y;
  T.hipK = T.hipY / (CLIPS.C[D.sex + '_idle'].p[1] / 1e4);
  // the head's size, for hats and masks (in the head joint's own space)
  const hb = new THREE.Box3(), hp = T.bones[T.idx.Head].wp, v = V();
  scene.traverse(o => { if (o.isSkinnedMesh && /head/.test(o.material.name) && !/lo/.test(o.parent.name + o.name)) { const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); if (v.y > hp.y) hb.expandByPoint(v.sub(hp)); } } });
  T.head = { cy: (hb.max.y + hb.min.y) / 2 + 0.02, top: hb.max.y, r: Math.min(0.105, (hb.max.x - hb.min.x) / 2 + 0.012), front: hb.max.z - 0.012, back: hb.min.z, eyeY: hb.min.y + (hb.max.y - hb.min.y) * 0.5, eyeX: 0.032 };
  // which part of the body texture a vertex belongs to: 1 top, 0.5 trousers, 0 skin and shoes (for the outfits' colours)
  scene.traverse(o => {
    if (!o.isSkinnedMesh || !/body/.test(o.material.name)) return;
    // a garment = one island of the texture (the mesh is split along its seams); each island goes to the side most of its weight is on
    const reg = o.skeleton.bones.map(b => /Spine|Clavicle|UpperArm|Forearm/.test(b.name) ? 1 : /Pelvis|Thigh|Calf/.test(b.name) ? 2 : 0);
    const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, ix = o.geometry.index.array, n = si.count, a = new Float32Array(n * 2);
    const up = new Int32Array(n).map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let i = 0; i < ix.length; i += 3) { const r = root(ix[i]); up[root(ix[i + 1])] = r; up[root(ix[i + 2])] = r; }
    const sum = {}; for (let i = 0; i < n; i++) { const q = sum[root(i)] ||= [0, 0, 0]; for (let k = 0; k < 4; k++) q[reg[si.getComponent(i, k)]] += sw.getComponent(i, k); }
    for (let i = 0; i < n; i++) { const q = sum[root(i)], m = q[0] > q[1] + q[2] ? -1 : q[1] > q[2] ? 0 : 1; if (m >= 0) a[i * 2 + m] = 1; }
    o.geometry.setAttribute('aReg', new THREE.BufferAttribute(a, 2));
  });
  return T;
}
// phones: one small colour map per part, no normal / roughness maps, plain Lambert light
const small = new Map();
function shrink(t, size) {
  if (!t || !t.image) return t; if (small.has(t)) return small.get(t);
  const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(t.image, 0, 0, size, size);
  const n = new THREE.CanvasTexture(c); n.flipY = t.flipY; n.colorSpace = t.colorSpace; n.wrapS = t.wrapS; n.wrapT = t.wrapT; n.channel = t.channel; small.set(t, n); return n;
}
const matCache = new Map();
function material(src, lite, tint) {
  const hair = /opacity/.test(src.name), key = src.uuid + lite + (tint && /body/.test(src.name) ? tint.slice(0, 3).join() + src.uuid : '');
  if (matCache.has(key)) return matCache.get(key);
  let m;
  if (lite) m = new THREE.MeshLambertMaterial({ map: shrink(src.map, hair ? 256 : 512) });
  else {
    m = src.clone(); m.metalness = 0; m.metalnessMap = null; m.envMapIntensity = 0.6;
    if (m.normalScale) m.normalScale.set(1.15, 1.15); if (m.map) m.map.anisotropy = 8;
  }
  m.name = src.name; m.transparent = false; m.depthWrite = true; m.side = hair ? THREE.DoubleSide : THREE.FrontSide;
  if (hair) { m.alphaTest = 0.4; m.roughness = 0.55; if (!lite) m.alphaToCoverage = true; }
  m.color.setScalar(hair ? 0.8 : 0.86); // (studio-lit photos: taken down a little for the night)
  if (/body/.test(src.name) && tint) {
    const U = { uTop: { value: new THREE.Color(tint[0]) }, uBot: { value: new THREE.Color(tint[1]) }, uPat: { value: tint[2] || 0 }, uTM: { value: tint[3] } };
    m.userData.tint = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute vec2 aReg; varying vec2 vReg; varying vec3 vRP; uniform mat4 uTM;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vReg = aReg; vRP = (uTM * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = 'uniform vec3 uTop; uniform vec3 uBot; uniform float uPat; varying vec2 vReg; varying vec3 vRP;\nfloat tN(vec3 p){ return sin(p.x*7.1+sin(p.y*9.3+p.z*4.0)*1.7)*sin(p.y*8.3+sin(p.z*11.0+p.x*5.0)*1.5) + 0.5*sin(p.x*19.0+sin(p.y*23.0)*1.3)*sin(p.y*17.0+p.z*21.0); }\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float L = dot(c, vec3(0.3, 0.59, 0.11));
          float skin = smoothstep(0.03, 0.09, c.r - c.b) * smoothstep(0.12, 0.24, L) * smoothstep(1.1, 1.35, c.r / max(c.g, 0.01)); // bare arms and necks keep their colour
          float k = clamp(L / 0.16, 0.35, 1.9);
          vec3 tc = mix(uTop, uBot, step(0.5, vReg.y));
          if (uPat > 0.5 && uPat < 1.5) { float n = tN(vRP * 1.6); tc = n > 0.55 ? vec3(0.022, 0.03, 0.014) : n > 0.05 ? tc : n > -0.5 ? tc * 1.9 + 0.012 : vec3(0.11, 0.095, 0.05); } // woodland camo
          float band = 0.0;
          if (uPat > 1.5 && vReg.x > 0.5) { float y = vRP.y; band = step(abs(y - 1.10), 0.022) + step(abs(y - 1.24), 0.022); tc = mix(tc, vec3(0.75, 0.78, 0.72), min(1.0, band)); k = mix(k, 0.9, min(1.0, band)); } // reflective tape
          diffuseColor.rgb = mix(c, tc * k, step(0.5, vReg.x + vReg.y) * (1.0 - skin)); }`);
    };
    m.onBeforeCompile = m.userData.tint; m.customProgramCacheKey = () => 'gdbd-human-tint';
  }
  matCache.set(key, m); return m;
}

const S0 = Q().setFromEuler(new THREE.Euler(-0.04, 0, 0.09)), S1 = Q().setFromEuler(new THREE.Euler(-0.04, 0, -0.09)), I = Q(), XA = new THREE.Vector3(1, 0, 0);
// how thick the body is round each bone (metres): what rests on the floor when they fall
const BULK = [['Head', 0.115], ['Neck', 0.08], ['Spine2', 0.17], ['Spine1', 0.165], ['Pelvis', 0.16], ['L UpperArm', 0.06], ['R UpperArm', 0.06], ['L Forearm', 0.045], ['R Forearm', 0.045], ['L Hand', 0.035], ['R Hand', 0.035], ['L Calf', 0.06], ['R Calf', 0.06], ['L Foot', 0.06], ['R Foot', 0.06], ['L Toe0', 0.03], ['R Toe0', 0.03]];
const MOCAP = { idle: 1, walk: 1, run: 1 }, GROUND = { idle: 1, walk: 1, run: 1, crouch: 1, crouchwalk: 1, repair: 1, heal: 1, work: 1, sit: 1 };

export class HumanRig {
  constructor(name, proc, sk = {}, lite = false) {
    const T = this.T = MODELS[name];
    Object.assign(this, { kind: 'survivor', retarget: true, human: true, proc, lite, aura: [], meshes: [], phase: Math.random(), t: Math.random() * 20, wM: 1, wArm: 0, clip: {} });
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const model = this.model = cloneSkinned(T.scene); this.body.add(model);
    const nodes = {}; model.traverse(o => { nodes[o.name] = o; });
    this.nodes = T.bones.map(x => nodes[BN(x.b)]);
    this.jaw = nodes.Bip01_MJaw; this.jawR = this.jaw && this.jaw.quaternion.clone();
    this.lids = ['LEyeBlinkTop', 'REyeBlinkTop'].map(n => nodes['Bip01_' + n]).filter(Boolean).map(b => ({ b, p: b.position.clone() })); this.blink = 2;
    this.root.updateMatrixWorld(true); let m0 = null; model.traverse(o => { if (o.isSkinnedMesh && !m0) m0 = o; });
    const TM = this.goreM = m0.skeleton.bones[0].matrixWorld.clone().multiply(m0.skeleton.boneInverses[0]); // mesh space -> rig space at rest
    const tint = sk.shirt != null ? [sk.shirt, sk.pants ?? sk.shirt, sk.pat || 0, TM] : null;
    this.hi = []; this.lo = [];
    const all = []; model.traverse(o => { if (o.isSkinnedMesh) all.push(o); });
    for (const m of all) {
      const isLo = /^lo/.test(m.name) || /^lo/.test(m.parent.name);
      if (lite && !isLo) { m.parent.remove(m); continue; }
      m.material = material(m.material, lite, tint); m.castShadow = true; m.receiveShadow = !lite; m.frustumCulled = false;
      (isLo ? this.lo : this.hi).push(m); this.meshes.push(m);
    }
    if (!lite) for (const m of this.lo) m.visible = false;
    // (auras are drawn from the light mesh: only the outline shows)
    for (const m of this.lo) { const a = new THREE.SkinnedMesh(m.geometry, auraSkinMat(0xffffff)); a.bind(m.skeleton, m.bindMatrix); a.position.copy(m.position); a.quaternion.copy(m.quaternion); a.scale.copy(m.scale); a.visible = false; a.renderOrder = 10; a.frustumCulled = false; m.parent.add(a); this.aura.push(a); }
    // stand-ins with the procedural joints' axes
    this.j = {}; this.px = [];
    const px = (k, b, lift = 0) => { const o = new THREE.Bone(); this.body.add(o); this.j[k] = o; this.px.push({ o, i: T.idx[b], lift }); };
    px('hips', 'Pelvis'); px('spine', 'Spine2', T.bones[T.idx.Spine2].wp.y - T.bones[T.idx.Spine].wp.y); px('head', 'Head');
    for (const s of 'LR') { px('sh' + s, s + ' UpperArm'); px('el' + s, s + ' Forearm'); px('hand' + s, s + ' Hand'); px('lg' + s, s + ' Thigh'); px('kn' + s, s + ' Calf'); }
    const n = T.bones.length; this.W = T.bones.map(x => x.wr.clone()); this.P = T.bones.map(x => x.wp.clone()); this.D = Array.from({ length: n }, Q); this.L = T.bones.map(x => x.rq.clone()); this.K = Array.from({ length: n }, Q);
    this.place();
    this.hipsY0 = proc.j.hips.position.y;
  }
  // the light mesh from this far away (game.js, every frame)
  lod(d) { if (this.lite) return; const lo = this.isLo ? d > 13 : d > 15; if (lo === this.isLo) return; this.isLo = lo; for (const m of this.hi) m.visible = !lo; for (const m of this.lo) m.visible = lo; }
  // the clips of this moment, blended: local rotations into K, the pelvis (model space) into kp / kq
  mocap(s, dt) {
    const T = this.T, sp = s.speed || 0, a = s.anim, X = this.clip, sx = T.sex + '_', want = {};
    if (a === 'run' || (a === 'walk' && sp > 3)) { if (s.injured) want.hurtrun = 1; else { const k = Math.max(0, Math.min(1, (sp - 2.9) / 2.4)); want.jog = 1 - k; want.run = k; } }
    else if (a === 'walk') want[s.injured ? 'limp' : 'walk'] = 1;
    else want[s.injured ? 'nervous' : s.calm ? 'idle' : 'nervous'] = 1;
    // locomotion clips share one step phase, driven by the ground speed
    let rate = 0, tot = 0;
    for (const k in want) { const c = CLIPS.C[sx + k]; if (c.loop) { rate += want[k] * Math.max(0.55, sp / (c.speed * T.hipK)) / c.dur; tot += want[k]; } }
    this.phase = (this.phase + (tot ? rate / tot : 0.6) * dt) % 1; this.t += dt;
    const kf = 1 - Math.exp(-dt * 9); let W = 0;
    for (const k of new Set([...Object.keys(X), ...Object.keys(want)])) { X[k] = (X[k] || 0) + ((want[k] || 0) - (X[k] || 0)) * kf; if (X[k] < 0.004 && !want[k]) delete X[k]; else W += X[k]; }
    const nb = T.bones.length, q = this._q ||= new THREE.Quaternion(), q2 = this._q2 ||= new THREE.Quaternion(), p = this.kp ||= V(); let acc = 0; p.set(0, 0, 0);
    for (const k in X) {
      const c = CLIPS.C[sx + k], w = X[k] / W, x = c.loop ? this.phase * c.n : (() => { const m = (this.t * c.fps) % (2 * (c.n - 1)); return m > c.n - 1 ? 2 * (c.n - 1) - m : m; })();
      const i0 = Math.floor(x) % c.n, i1 = c.loop ? (i0 + 1) % c.n : Math.min(c.n - 1, i0 + 1), f = x - Math.floor(x); acc += w; const bl = w / acc;
      for (let i = 0; i < nb; i++) {
        const u = (i0 * nb + i) * 4, v = (i1 * nb + i) * 4; q.set(c.q[u] / 32767, c.q[u + 1] / 32767, c.q[u + 2] / 32767, c.q[u + 3] / 32767).normalize(); q2.set(c.q[v] / 32767, c.q[v + 1] / 32767, c.q[v + 2] / 32767, c.q[v + 3] / 32767).normalize();
        q.slerp(q2, f); if (bl >= 0.9999) this.K[i].copy(q); else this.K[i].slerp(q, bl);
      }
      const g = j => (c.p[i0 * 3 + j] * (1 - f) + c.p[i1 * 3 + j] * f) / 1e4 * w * T.hipK; p.x += g(0); p.y += g(1); p.z += g(2);
    }
  }
  update(s, dt) {
    const T = this.T, B = T.bones, P = this.proc.j, ix = T.idx, D = this.D, W = this.W, pos = this.P;
    this.mocap(s, dt);
    // how much of the pose is motion capture; one arm can be the procedural one (torch held out)
    const hit = s.hitF != null && s.hitF < 1 ? Math.sin(Math.min(1, s.hitF * 1.15) * Math.PI) : 0;
    const wt = MOCAP[s.anim] && !s.emote && !s.exec ? 1 - hit * 0.85 : 0; this.wM += (wt - this.wM) * (1 - Math.exp(-dt * (hit ? 22 : 10)));
    this.wArm += ((s.flash ? 1 : 0) - this.wArm) * (1 - Math.exp(-dt * 10));
    // ---- the procedural pose as world turns away from the rest pose
    const t = this._t ||= Array.from({ length: 8 }, Q), sp = P.spine.quaternion, hd = P.head.quaternion;
    const set = (b, q) => D[ix[b]].copy(q);
    const fold = Math.max(0, Math.min(1, (P.spine.rotation.x - 0.7) / 0.9)); // (folded right over: the hips tip too)
    set('Pelvis', t[0].copy(I).slerp(sp, 0.12 + fold * 0.45)); set('Spine', t[0].copy(I).slerp(sp, 0.4 + fold * 0.3)); set('Spine1', t[0].copy(I).slerp(sp, 0.72 + fold * 0.15)); set('Spine2', sp);
    set('Neck', t[0].copy(sp).multiply(t[1].copy(I).slerp(hd, 0.45))); set('Head', t[0].copy(sp).multiply(hd));
    for (const c of 'LR') {
      const ua = B[ix[c + ' UpperArm']], fa = B[ix[c + ' Forearm']], th = B[ix[c + ' Thigh']], ca = B[ix[c + ' Calf']];
      const sh = t[2].copy(P['sh' + c].quaternion).multiply(c === 'L' ? S0 : S1);
      set(c + ' Clavicle', t[0].copy(sp).multiply(t[1].copy(I).slerp(t[3].copy(sh).multiply(ua.fix), 0.16)));
      set(c + ' UpperArm', t[0].copy(sp).multiply(sh).multiply(ua.fix));
      set(c + ' Forearm', t[1].copy(sp).multiply(sh).multiply(P['el' + c].quaternion).multiply(fa.fix)); set(c + ' Hand', t[1]);
      const lg = P['lg' + c].quaternion; set(c + ' Thigh', t[0].copy(lg).multiply(th.fix)); const kx = P['lg' + c].rotation.x + P['kn' + c].rotation.x, over = GROUND[s.anim] ? Math.max(0, kx - 1.5) : 0; // (a kneeling shin lies flat, it doesn't stick up)
      t[1].copy(lg).multiply(P['kn' + c].quaternion).multiply(t[5].setFromAxisAngle(XA, -over));
      const lean = Math.abs(kx - over), flat = GROUND[s.anim] ? 1 - Math.max(0, Math.min(1, (lean - 0.9) / 0.5)) : 0.25;
      if (s.anim === 'down' || s.exec) { // lying or kneeling: the foot follows the shin, toes pointed
        const pitch = kx + P.tilt.rotation.x, up = Math.abs(P.tilt.rotation.x) < 0.6 && pitch < 0.9 && pitch > -0.9; const pf = up ? 0 : pitch > 0.9 ? 0.95 : 0.5; this['pf' + c] = (this['pf' + c] || 0) + (pf - (this['pf' + c] || 0)) * (1 - Math.exp(-dt * 9));
        set(c + ' Foot', t[4].copy(t[1]).slerp(I, up ? Math.max(0, 1 - Math.abs(pitch) * 0.8) * (1 - (this['pf' + c])) : 0).multiply(t[5].setFromAxisAngle(XA, this['pf' + c])));
      } else set(c + ' Foot', t[4].copy(t[1]).slerp(I, flat)); set(c + ' Calf', t[1].multiply(ca.fix));
    }
    // ---- blend with the capture, bone by bone, and walk down the skeleton
    const pel = this._p ||= V(); pel.copy(B[0].wp); pel.y += (P.hips.position.y - this.hipsY0) * T.hipY / 0.885;
    const mix = this.wM, qi = this._qi ||= Q(), lq = this._lq ||= Q();
    for (let i = 0; i < B.length; i++) {
      const x = B[i], par = x.par < 0 ? null : W[x.par];
      const fin = /Finger|Toe/.test(x.b);
      if (fin) lq.copy(this.K[i]); // (hands stay relaxed as in the capture)
      else { lq.copy(D[i]).multiply(x.wr); if (par) lq.premultiply(qi.copy(par).invert()); }
      const arm = /^R (Clav|Upper|Fore|Hand)/.test(x.b) ? mix * (1 - this.wArm) : mix;
      if (!fin && arm > 0.001) { if (arm > 0.999) lq.copy(this.K[i]); else lq.slerp(this.K[i], arm); }
      this.L[i].copy(lq); W[i].copy(lq); if (par) W[i].premultiply(par);
      if (i === 0) pos[0].copy(pel).lerp(this.kp, mix); else pos[i].copy(x.off).applyQuaternion(par).add(pos[x.par]);
    }
    // ---- feet (or knees) on the floor
    if (GROUND[s.anim] || s.anim == null) {
      const lf = pos[ix['L Foot']].y - T.ankle, rf = pos[ix['R Foot']].y - T.ankle, lt = pos[ix['L Toe0']].y - T.toe, rt = pos[ix['R Toe0']].y - T.toe, lk = pos[ix['L Calf']].y - 0.055, rk = pos[ix['R Calf']].y - 0.055;
      const low = Math.min(lf, rf, lt, rt, lk, rk), dy = low < 0 ? -low : -low * (1 - mix) * (s.emote ? 0 : 1); // never sunk in; procedural poses never float
      this.dy = (this.dy || 0) + (dy - (this.dy || 0)) * (1 - Math.exp(-dt * 25)); for (const p of pos) p.y += this.dy;
    } else this.dy = 0;
    this.place();
    const tilt = P.tilt; this.body.quaternion.copy(tilt.quaternion); this.body.position.copy(tilt.position);
    // ---- on the ground: the lowest part of the body rests on it, nothing goes through it
    const lying = s.anim === 'down' || s.exec;
    if (lying) {
      let low = 9; const y0 = this.root.position.y - (s.floor ?? this.root.position.y), pv = this._gv ||= V();
      for (const [b, r] of BULK) low = Math.min(low, pv.copy(pos[ix[b]]).applyQuaternion(this.body.quaternion).y - r);
      const lift = low + y0 < 0 ? -(low + y0) : y0 < 0.02 && !s.exec?.air ? -low : 0; this.gy = this.gy == null ? lift : this.gy + (lift - this.gy) * (1 - Math.exp(-dt * (lift > this.gy ? 40 : 28))); this.body.position.y += this.gy;
    } else this.gy = null;
    if (s.exec && s.exec.role === 'victim' && s.exec.other && MORI[s.exec.char]) { this.root.updateMatrixWorld(true); execVictim(this.nodes, ix, s.exec, MORI[s.exec.char].ik(s.exec.f), this.j); }
    if (lying && !this.lite) { this.root.updateMatrixWorld(true); handsUp(this.nodes, ix, s.floor ?? this.root.position.y); }
    // ---- the face: blinking, a jaw that drops when it hurts
    if (!this.lite) {
      this.blink -= dt; if (this.blink < -0.13) this.blink = 1.5 + Math.random() * 4; const c = s.anim === 'down' || (s.exec && s.exec.f > 0.75) ? 0.6 : this.blink < 0 ? 1 : 0;
      for (const l of this.lids) { l.b.position.copy(l.p); l.b.position.x -= c * 0.75; }
      if (this.jaw) { const o = hit ? 0.3 * hit : s.exec ? 0.28 : s.anim === 'caged' ? 0.16 + Math.sin(this.t * 5) * 0.08 : s.anim === 'run' ? 0.07 + Math.sin(this.t * 7) * 0.03 : s.injured ? 0.06 : 0; this.jaw.quaternion.copy(this.jawR).multiply(t[0].setFromAxisAngle(t.z ||= new THREE.Vector3(0, 0, 1), -o)); }
    }
  }
  place() {
    const T = this.T, B = T.bones, N = this.nodes, q = this._pq ||= Q();
    N[0].position.copy(this.P[0]).applyMatrix4(T.armMi); N[0].quaternion.copy(T.armQi).multiply(this.W[0]);
    for (let i = 1; i < B.length; i++) if (B[i].par >= 0) N[i].quaternion.copy(this.L[i]); // (their offsets never change)
    for (const x of this.px) { const b = B[x.i]; q.copy(b.wr).invert().premultiply(this.W[x.i]); if (b.fix) q.multiply(b.fi ||= b.fix.clone().invert()); x.o.quaternion.copy(q); x.o.position.copy(this.P[x.i]); if (x.lift) x.o.position.add((this._lv ||= V()).set(0, -x.lift, 0).applyQuaternion(q)); }
  }
  setAura(color) { for (const a of this.aura) { if (color == null) a.visible = false; else { a.visible = true; a.material = auraSkinMat(color); } } }
  setOpacity(o) {
    for (const m of this.meshes) {
      if (!m.userData.baseMat) m.userData.baseMat = m.material;
      if (o >= 0.999) { m.material = m.userData.baseMat; m.castShadow = true; continue; }
      if (!m.userData.fadeMat) { const f = m.userData.fadeMat = m.userData.baseMat.clone(); f.onBeforeCompile = m.userData.baseMat.onBeforeCompile; f.customProgramCacheKey = m.userData.baseMat.customProgramCacheKey; f.transparent = true; f.depthWrite = false; }
      m.userData.fadeMat.opacity = o; m.material = m.userData.fadeMat; m.castShadow = o > 0.5;
    }
  }
}
export const makeHuman = (name, proc, sk, lite) => humanReady(name) ? new HumanRig(name, proc, sk, lite) : null;

// 1.9.0: a body for Mistletoe Lane: one of the townspeople, posed once and turned into plain geometry (xmasworld.js merges them all).
// Same answer as models.js corpseParts: { parts: [{ geo, material, joint, local, matrix }], j, root }
export const BODY_MATS = {}; let bodyN = 0;
export function humanCorpse(bare, def, pose, place, lite) {
  const pool = (def.female ? ['civ3', 'civ4'] : def.santa ? ['civ2'] : ['civ1', 'civ2']).filter(humanReady); if (!pool.length) return null;
  const name = pool[bodyN++ % pool.length], proc = bare(); if (pose) pose(proc.j);
  const H = new HumanRig(name, proc, {}, lite); H.update({ anim: 'down', speed: 0, injured: false }, 9);
  H.body.quaternion.identity(); H.body.position.set(0, 0, 0);
  const o = H.root; o.position.set(place.x || 0, place.y || 0, place.z || 0); o.rotation.set(place.rx || 0, place.yaw || 0, place.rz || 0, 'YXZ'); o.updateMatrixWorld(true);
  const parts = [], use = lite ? H.lo : H.hi, headI = new THREE.Matrix4().copy(H.j.head.matrixWorld).invert(), v = V(), w = V(), n = V(), id = new THREE.Matrix4();
  // (clothes: the photo's colours pushed towards the one picked for this person)
  const top = def.santa ? new THREE.Color(1.5, 0.16, 0.14) : new THREE.Color(def.top ?? 0x888888).lerp(new THREE.Color(0xffffff), 0.55).multiplyScalar(1.05), pale = new THREE.Color(0.86, 0.84, 0.9);
  for (const m of use) {
    m.skeleton.update(); const g0 = m.geometry, P = g0.attributes.position, N = g0.attributes.normal, p = new Float32Array(P.count * 3), q = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); w.copy(v).addScaledVector(n, 0.5); m.applyBoneTransform(i, v); m.applyBoneTransform(i, w); v.applyMatrix4(m.matrixWorld); w.applyMatrix4(m.matrixWorld).sub(v).normalize();
      p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; q[i * 3] = w.x; q[i * 3 + 1] = w.y; q[i * 3 + 2] = w.z;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(q, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g0.attributes.uv.array), 2)); geo.setIndex(new THREE.BufferAttribute(g0.index.array.slice(), 1));
    const src = m.userData.baseMat || m.material, body = /body/.test(src.name), ck = 'h:' + name + ':' + src.name; BODY_MATS[ck] ||= src;
    const fake = { color: body ? top.clone() : pale.clone(), userData: { ck }, metalness: 0, roughness: 0.8 };
    parts.push({ geo, material: fake, joint: body ? 'knL' : 'head', local: headI, matrix: id });
  }
  return { parts, j: H.j, root: o, human: true };
}
