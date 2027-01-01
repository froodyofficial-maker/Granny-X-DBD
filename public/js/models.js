// Procedural 3D models: rigged characters, killers, props. Every character mesh has an
// "aura" twin (fresnel glow, drawn through walls) that can be toggled on.
import { weaponBlood } from './bloodfx.js';
import * as THREE from 'three';
import { bloodBody } from './gore.js';
import { MORI } from './mori.js';
import { execKiller, endExec, unbend } from './exec.js';
import { tex } from './textures.js';
import { makeForemanGlb, animateGlb } from './foremanGlb.js';
import { makeChuckyGlb, animateChucky } from './chuckyGlb.js';
import { makeSlappy, animateSlappy } from './slappyGlb.js';
import { makeGrannyGlb, animateGranny, makeSlendrinaGlb, animateSlendrina, makeAngelineGlb, animateAngeline, makeNosferatuGlb, animateNosferatu, makeFatherGlb, animateFather, loadSkinModel, skinModelReady } from './grannyGlb.js';
import { makeRealism, loadRealism, realismReady } from './realism.js';
import { HUMANS, humanReady, makeHuman, humanCorpse } from './human.js';
import { makeStaticKiller, animateStaticKiller, cloneStatic } from './glbModels.js';
import { applySkinFx } from './skinfx.js';
import { GFX, realistic, surface } from './gfx.js';
import { photoMaterial } from './pbr.js';
import { boards } from './scans.js';
import { prop, propGeo, propMat, propsReady } from './props.js';

// ---------- aura material ----------
const auraMats = new Map();
// 1.5.1 (Ommm's suggestion): one continuous outline round the whole silhouette instead of a glow on every body part.
// Each aura mesh gets two children (auraParts): a mask that writes the silhouette into the stencil buffer (drawn with the
// opaque objects, so always first) and a faint fill inside it; the aura mesh itself is pushed out along its normals by a
// fixed number of pixels and only drawn where the mask isn't: what's left is the rim. Seen through walls like before.
export const AURA_W = 0.0016; // outline width, in NDC (about 1.4 px on a 720 px tall screen, 2.7 px at 1440p; 1.6.0: was twice that, too thick)
export const OUTLINE_VS = `
  vec4 outlineClip(vec4 mv, vec3 viewN) {
    vec4 clip = projectionMatrix * mv;
    vec2 d = (projectionMatrix * vec4(viewN, 0.0)).xy; float l = length(d);
    if (l > 1e-5) d /= l;
    d.x *= projectionMatrix[0][0] / projectionMatrix[1][1];
    clip.xy += d * ${AURA_W.toFixed(5)} * 2.0 * clip.w;
    return clip;
  }`;
export const OUTLINE_FS = `uniform vec3 color; uniform float opacity; uniform float time;
  void main(){ gl_FragColor = vec4(color * (0.95 + 0.10 * sin(time * 2.0)), 0.55 * opacity); }`;
export const STENCIL_OUT = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.GreaterStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp };
export const AURA_T = { value: 0 }; // (shared clock for the pulse)
export function auraMat(color) {
  const key = color;
  if (auraMats.has(key)) return auraMats.get(key);
  const m = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: 1 }, time: AURA_T },
    vertexShader: OUTLINE_VS + `
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = outlineClip(mv, normalize(normalMatrix * normal)); }`,
    fragmentShader: OUTLINE_FS,
    transparent: true, depthTest: false, depthWrite: false, ...STENCIL_OUT,
  });
  auraMats.set(key, m);
  return m;
}
const maskMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthTest: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp });
const fillMats = new Map();
const fillMat = color => { if (!fillMats.has(color)) fillMats.set(color, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.012, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.IncrementStencilOp })); return fillMats.get(color); };
// give an aura mesh its mask + fill children (once), and colour the fill like the outline. Children follow the aura's
// visibility, so the rest of the game keeps switching auras on and off exactly as before.
export function auraParts(a) {
  if (!a || !a.material || !a.material.uniforms || !a.material.uniforms.color) return;
  if (!a.userData.auraMask) {
    const mk = (mat, order) => {
      let o;
      if (a.isSkinnedMesh) { o = new THREE.SkinnedMesh(a.geometry, mat); o.bind(a.skeleton, a.bindMatrix); o.bindMode = a.bindMode; }
      else o = new THREE.Mesh(a.geometry, mat);
      o.frustumCulled = false; o.renderOrder = order; o.castShadow = false; o.receiveShadow = false; a.add(o); return o;
    };
    a.userData.auraMask = mk(maskMat, 9);
    a.userData.auraFill = mk(fillMat(0xffffff), 10);
  }
  const col = a.material.uniforms.color.value.getHex();
  if (a.userData.auraFillCol !== col) { a.userData.auraFillCol = col; a.userData.auraFill.material = fillMat(col); }
}

const stdCache = new Map();
// Graphics detail: 'lite' uses cheap Lambert materials and fewer polygons (for low-end laptops)
export const DETAIL = { lite: false, seg: 1 };
export function setDetail(quality) {
  const lite = quality === 'potato' || quality === 'low';
  GFX.lite = lite; // (1.6.0: grannyGlb skips the heavier character materials on low)
  // the realistic look rounds characters out with more polygons
  const seg = realistic() ? ({ potato: 0.5, low: 0.8, medium: 1.35, high: 1.7 }[quality] ?? 1) : quality === 'potato' ? 0.5 : quality === 'low' ? 0.7 : 1;
  const style = GFX.style;
  if (lite !== DETAIL.lite || style !== DETAIL.style) stdCache.clear();
  DETAIL.lite = lite; DETAIL.seg = seg; DETAIL.style = style;
}
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (stdCache.has(key)) return stdCache.get(key);
  if (DETAIL.lite) {
    const m = new THREE.MeshLambertMaterial({ color, ...(opts.emissive ? { emissive: opts.emissive, emissiveIntensity: opts.ei ?? 1 } : {}), ...(opts.map ? { map: tex(opts.map).map } : {}), ...(opts.transparent ? { transparent: true, opacity: opts.opacity } : {}), ...(opts.side ? { side: opts.side } : {}) });
    stdCache.set(key, m);
    return m;
  }
  const base = { color, roughness: opts.rough ?? 0.85, metalness: opts.metal ?? 0, ...(opts.emissive ? { emissive: opts.emissive, emissiveIntensity: opts.ei ?? 1 } : {}), ...(opts.map ? { map: tex(opts.map).map, normalMap: tex(opts.map).normalMap } : {}), ...(opts.transparent ? { transparent: true, opacity: opts.opacity } : {}), ...(opts.side ? { side: opts.side } : {}) };
  const m = (opts.map && surface(opts.map, base)) || new THREE.MeshStandardMaterial(base);
  if (realistic()) {
    if (m.normalMap) m.normalScale.set(1.6, 1.6);
    m.envMapIntensity = (opts.metal ?? 0) > 0.4 ? 1.2 : 0.55;
    // real photo-scanned surface (streams in; props keep about half of their own colour)
    if (opts.map && opts.photo !== false) photoMaterial(m, opts.photo || opts.map, opts.uvm ?? 2, opts.tint ?? 0.55);
  }
  stdCache.set(key, m);
  return m;
}

// ---------- rig ----------
// Characters are built from lathe-profiled limbs (organic tapering like real muscles),
// then every joint's parts are merged per material so a detailed body stays cheap to draw.
class Rig {
  constructor() { this.root = new THREE.Group(); this.j = {}; this.aura = []; this.meshes = []; this.pose = {}; this.phase = 0; this.t = Math.random() * 10; this.parts = []; }
  joint(name, parent, x = 0, y = 0, z = 0) { const g = new THREE.Bone(); g.position.set(x, y, z); // (1.6.0: bones, so the body can be one skinned mesh per material)
    (parent ? this.j[parent] : this.root).add(g); this.j[name] = g; return g; }
  // geometry placed on a joint; merged in finalize()
  mesh(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, aura = true) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    this.parts.push({ parent, geo, material, m, aura });
  }
  finalize() {
    const byJoint = new Map();
    for (const p of this.parts) { if (!byJoint.has(p.parent)) byJoint.set(p.parent, []); byJoint.get(p.parent).push(p); }
    // 1.6.0 (performance): the whole body is ONE skinned mesh per material, each part rigidly bound to its joint (a survivor
    // was ~45 draw calls, twice over with the shadow map; now ~6). The joints are bones, animated exactly as before.
    if (this.root.children.length && Object.values(this.j).every(j => j.isBone)) {
      this.root.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
      const names = [...byJoint.keys()], bones = names.map(n => this.j[n]), byMat = new Map();
      // materials that differ only in colour are drawn together: the colour goes into the vertices instead
      const bkey = m => { const o = []; for (const k of ['type', 'roughness', 'metalness', 'transparent', 'opacity', 'side', 'alphaTest', 'depthWrite', 'emissiveIntensity', 'sheen', 'clearcoat', 'flatShading', 'wireframe']) o.push(m[k]); for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap']) o.push(m[k] ? m[k].uuid : ''); o.push(m.emissive ? m.emissive.getHex() : ''); return o.join('|'); };
      const batchMats = this.batchMats ||= new Map();
      for (const p of this.parts) {
        const m0 = p.material, k = m0 && m0.color && !m0.vertexColors && !m0.isShaderMaterial ? bkey(m0) : m0.uuid;
        let bm = batchMats.get(k); if (!bm) { bm = m0.color && !m0.vertexColors && !m0.isShaderMaterial ? m0.clone() : m0; if (bm !== m0) { bm.color.set(0xffffff); bm.vertexColors = true; bm.userData.batch = true; } batchMats.set(k, bm); }
        p.color = bm === m0 ? null : m0.color.clone();
        if (!byMat.has(bm)) byMat.set(bm, []); byMat.get(bm).push(p);
      }
      // the skeleton needs every bone between the root and the used ones too
      const all = [], seen = new Set(); const addB = b => { if (!b || seen.has(b) || !b.isBone) return; seen.add(b); all.push(b); };
      for (const b of Object.values(this.j)) addB(b);
      const idxOf = new Map(all.map((b, i) => [b, i]));
      const skel = new THREE.Skeleton(all); this.skel = skel; this.boneIdx = idxOf;
      for (const [material, ps] of byMat) {
        const items = ps.map(p => ({ geo: p.geo, color: p.color || (material.userData.batch ? new THREE.Color(1, 1, 1) : undefined), matrix: new THREE.Matrix4().multiplyMatrices(inv, this.j[p.parent].matrixWorld).multiply(p.m), bone: idxOf.get(this.j[p.parent]) }));
        const geo = mergeGeos(items), n = geo.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
        let v = 0; for (const it of items) { const c = it.geo.attributes.position.count; for (let i = 0; i < c; i++, v++) { si[v * 4] = it.bone; sw[v * 4] = 1; } }
        geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
        const mesh = new THREE.SkinnedMesh(geo, material);
        mesh.castShadow = true; mesh.frustumCulled = false; this.root.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(skel, mesh.matrixWorld);
        this.meshes.push(mesh);
      }
      for (const [jn, list] of byJoint) {
        const jg = this.j[jn], ap = list.filter(p => p.aura);
        if (ap.length) {
          const am = new THREE.Mesh(mergeGeos(ap.map(p => ({ geo: p.geo, matrix: p.m.clone().scale(new THREE.Vector3(1.05, 1.05, 1.05)) }))), auraMat(0xffffff));
          am.visible = false; am.renderOrder = 10; am.frustumCulled = false; jg.add(am); this.aura.push(am);
        }
      }
      this.parts = null;
      return this;
    }
    for (const [jn, list] of byJoint) {
      const jg = this.j[jn];
      const byMat = new Map();
      for (const p of list) { if (!byMat.has(p.material)) byMat.set(p.material, []); byMat.get(p.material).push(p); }
      for (const [material, ps] of byMat) {
        const mesh = new THREE.Mesh(mergeGeos(ps.map(p => ({ geo: p.geo, matrix: p.m }))), material);
        mesh.castShadow = true; jg.add(mesh); this.meshes.push(mesh);
      }
      const ap = list.filter(p => p.aura);
      if (ap.length) {
        const am = new THREE.Mesh(mergeGeos(ap.map(p => ({ geo: p.geo, matrix: p.m.clone().scale(new THREE.Vector3(1.05, 1.05, 1.05)) }))), auraMat(0xffffff));
        am.visible = false; am.renderOrder = 10; am.frustumCulled = false; jg.add(am); this.aura.push(am);
      }
    }
    this.parts = null;
    return this;
  }
  // 1.6.0: loose meshes hanging on joints (wounds) -> one skinned mesh drawn in one call (null when the rig isn't skinned)
  skinned(meshes) {
    if (!this.skel || !meshes.length) return null;
    this.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const items = meshes.map(m => ({ geo: m.geometry, matrix: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), bone: this.boneIdx.get(m.parent) ?? 0 }));
    const geo = mergeGeos(items), n = geo.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    let v = 0; for (const it of items) { const c = it.geo.attributes.position.count; for (let i = 0; i < c; i++, v++) { si[v * 4] = it.bone; sw[v * 4] = 1; } }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const sm = new THREE.SkinnedMesh(geo, meshes[0].material); sm.frustumCulled = false; sm.castShadow = false;
    this.root.add(sm); sm.updateMatrixWorld(true); sm.bind(this.skel, sm.matrixWorld);
    for (const m of meshes) m.parent.remove(m);
    return sm;
  }
  setAura(color) {
    for (const a of this.aura) { if (color == null) a.visible = false; else { a.visible = true; a.material = auraMat(color); } }
  }
  setOpacity(o) {
    for (const m of this.meshes) {
      if (!m.userData.baseMat) m.userData.baseMat = m.material;
      if (o >= 0.999) { m.material = m.userData.baseMat; m.castShadow = true; continue; }
      if (!m.userData.fadeMat) { m.userData.fadeMat = m.userData.baseMat.clone(); m.userData.fadeMat.transparent = true; m.userData.fadeMat.depthWrite = false; }
      m.userData.fadeMat.opacity = o; m.material = m.userData.fadeMat; m.castShadow = o > 0.5;
    }
  }
}

const sg = n => Math.max(5, Math.round(n * DETAIL.seg));
const G = {
  cap: (r, l) => new THREE.CapsuleGeometry(r, l, sg(5), sg(14)),
  sph: (r, w = 20, h = 14) => new THREE.SphereGeometry(r, sg(w), sg(h)),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  cyl: (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, sg(s * 1.4)),
  cone: (r, h, s = 12) => new THREE.ConeGeometry(r, h, sg(s * 1.3)),
  tor: (r, t, a = Math.PI * 2) => new THREE.TorusGeometry(r, t, sg(8), sg(20), a),
};
// Lathe from a radius profile. prof: [[t, r], ...] with t 0..1 along the length.
// dir 'down': hangs from the joint (y 0 .. -len). 'up': grows upward (y 0 .. +len).
const latheCache = new Map();
function lathe(len, prof, dir = 'down', seg = 16) {
  const key = len + dir + JSON.stringify(prof) + DETAIL.seg;
  if (latheCache.has(key)) return latheCache.get(key);
  const pts = prof.map(([t, r]) => new THREE.Vector2(Math.max(0.0005, r), (dir === 'down' ? -t : t) * len));
  const r0 = prof[0], r1 = prof[prof.length - 1];
  pts.unshift(new THREE.Vector2(0.0005, (dir === 'down' ? -r0[0] : r0[0]) * len));
  pts.push(new THREE.Vector2(0.0005, (dir === 'down' ? -r1[0] : r1[0]) * len));
  if (dir === 'down') pts.reverse(); // bottom -> top for outward normals
  const g = new THREE.LatheGeometry(pts, sg(seg));
  latheCache.set(key, g);
  return g;
}

// o: { skin, top, sleeve, forearm, pants, shoes, hair, bulk, legLen, female, belly }
function buildBody(R, o) {
  const b = o.bulk || 1, L = (o.legLen || 0.45) / 0.45, fem = o.female ? 1 : 0, AL = o.arm || 1;
  const sh = b * (fem ? 0.92 : 1); // shoulder width
  R.joint('tilt', null, 0, 0, 0);
  R.joint('hips', 'tilt', 0, 0.885 * L, 0);
  R.joint('spine', 'hips');
  // pelvis + abdomen + chest
  R.mesh('hips', lathe(0.22, [[0, 0.135 * b], [0.35, (0.156 + fem * 0.012) * b], [0.7, (0.15 + fem * 0.01) * b], [1, 0.1 * b]]), o.pants, 0, 0.08, 0, 0, 0, 0, 1, 1, 0.7);
  const belly = o.belly || 0;
  R.mesh('spine', lathe(0.25, [[0, 0.14 * b], [0.5, (0.13 + belly) * b], [1, (0.142 - fem * 0.012) * b]], 'up'), o.top, 0, 0.0, 0, 0, 0, 0, 1, 1, 0.7 + belly * 1.2);
  R.mesh('spine', lathe(0.32, [[0, 0.142 * sh], [0.35, 0.163 * sh], [0.7, 0.173 * sh], [0.9, 0.148 * sh], [1, 0.07 * sh]], 'up'), o.top, 0, 0.22, 0, 0, 0, 0, 1.06, 1, 0.64);
  if (fem) for (const s of [-1, 1]) R.mesh('spine', G.sph(0.058, 12, 10), o.top, s * 0.062, 0.38, 0.072, 0, 0, 0, 1, 0.9, 0.75);
  for (const s of [-1, 1]) R.mesh('spine', G.sph(0.066 * sh, 12, 10), o.top, s * 0.185 * sh, 0.47, 0, 0, 0, 0, 1, 0.92, 0.95);
  R.mesh('spine', G.sph(0.1, 14, 10), o.top, 0, 0.5, -0.015, 0, 0, 0, 1.6 * sh, 0.45, 0.8);
  // neck + head
  R.mesh('spine', G.cyl(0.044, 0.05, 0.12, 9), o.skin, 0, 0.56, 0.005);
  R.joint('head', 'spine', 0, 0.6, 0);
  R.mesh('head', G.sph(0.1, 22, 16), o.skin, 0, 0.1, 0, 0, 0, 0, 0.86, 1.05, 1);
  R.mesh('head', G.sph(0.072, 16, 12), o.skin, 0, 0.045, 0.012, 0, 0, 0, 0.8, 0.66, 0.92);  // jaw
  R.mesh('head', G.sph(0.03, 10, 8), o.skin, 0, 0.022, 0.06, 0, 0, 0, 1.1, 0.7, 0.8, false); // chin
  if (!o.noFace) {
    R.mesh('head', G.sph(0.016, 10, 8), o.skin, 0, 0.088, 0.098, 0, 0, 0, 0.95, 1.5, 1.1, false);
    R.mesh('head', G.sph(0.013, 8, 6), o.skin, 0, 0.078, 0.104, 0, 0, 0, 1.3, 0.8, 0.9, false);
    for (const s of [-1, 1]) {
      R.mesh('head', G.sph(0.026, 8, 6), o.skin, s * 0.086, 0.095, -0.005, 0, 0, 0, 0.4, 1, 0.7, false);   // ears
      R.mesh('head', G.sph(0.0155, 10, 8), mat(0xe8e2da, { rough: 0.25 }), s * 0.034, 0.112, 0.08, 0, 0, 0, 1, 1, 1, false); // eyeballs
      R.mesh('head', G.sph(0.0085, 8, 6), mat(o.eye || 0x2a1e14, { rough: 0.2 }), s * 0.034, 0.112, 0.0935, 0, 0, 0, 1, 1, 0.5, false);
      R.mesh('head', G.sph(0.018, 8, 6), o.skin, s * 0.034, 0.122, 0.083, 0, 0, 0, 1.15, 0.55, 0.8, false);  // upper lids
      R.mesh('head', G.box(0.04, 0.008, 0.012), o.hair, s * 0.036, 0.137, 0.088, 0, 0, s * -0.12, 1, 1, 1, false); // brows
    }
    R.mesh('head', G.sph(0.02, 10, 6), mat(fem ? 0xb05a5a : 0x9a5a50, { rough: 0.5 }), 0, 0.052, 0.087, 0, 0, 0, 1.3, 0.4, 0.55, false); // lips
  }
  // arms with hands
  for (const s of [1, -1]) {
    const side = s > 0 ? 'L' : 'R';
    R.joint('sh' + side, 'spine', 0.2 * s * sh, 0.47, 0);
    R.mesh('sh' + side, lathe(0.29 * AL, [[0, 0.052 * b], [0.3, 0.05 * b], [0.75, 0.039 * b], [1, 0.035 * b]]), o.sleeve || o.top);
    R.joint('el' + side, 'sh' + side, 0, -0.29 * AL, 0);
    R.mesh('el' + side, lathe(0.27 * AL, [[0, 0.037 * b], [0.25, 0.042 * b], [0.75, 0.029 * b], [1, 0.024 * b]]), o.forearm || o.skin);
    R.mesh('el' + side, G.sph(0.038 * b, 10, 8), o.forearm || o.skin, 0, 0, 0, 0, 0, 0, 1, 1, 1, false);
    R.joint('hand' + side, 'el' + side, 0, -0.27 * AL, 0.01);
    if (o.claws) {
      R.mesh('hand' + side, G.box(0.075, 0.1, 0.04), o.hand || o.skin, 0, -0.04, 0);
      for (let i = 0; i < 3; i++) R.mesh('hand' + side, G.cyl(0.009, 0.005, 0.22, 5), o.hand || o.skin, (i - 1) * 0.026, -0.19, 0.012, 0.25, 0, (i - 1) * 0.06, 1, 1, 1, false);
    } else buildHand(R, 'hand' + side, s, o.hand || o.skin, b, o.nails);
    // legs
    R.joint('lg' + side, 'hips', 0.09 * s * b, -0.04, 0);
    const tl = 0.42 * L;
    R.mesh('lg' + side, lathe(tl, [[0, 0.08 * b], [0.15, 0.082 * b], [0.55, 0.066 * b], [0.88, 0.05 * b], [1, 0.047 * b]]), o.pants);
    R.joint('kn' + side, 'lg' + side, 0, -tl, 0);
    R.mesh('kn' + side, lathe(0.42 * L, [[0, 0.05 * b], [0.25, 0.057 * b], [0.55, 0.045 * b], [0.85, 0.031 * b], [1, 0.03 * b]]), o.pants);
    R.mesh('kn' + side, G.sph(0.05 * b, 10, 8), o.pants, 0, 0, 0, 0, 0, 0, 1, 1, 1, false);
    if (!o.noFeet) {
      R.mesh('kn' + side, G.sph(0.05, 12, 8), o.shoes, 0, -0.42 * L - 0.012, 0.05, 0, 0, 0, 0.95, 0.62, 2.0);
      R.mesh('kn' + side, G.cyl(0.048, 0.054, 0.12, 10), o.shoes, 0, -0.42 * L + 0.05, 0.0);
    }
  }
}
function buildHand(R, jn, s, skin, b = 1, nails = false) {
  R.mesh(jn, G.sph(0.042 * b, 10, 8), skin, 0, -0.04, 0, 0, 0, 0, 0.85, 1.15, 0.45);
  R.mesh(jn, G.cap(0.0105 * b, 0.032), skin, s * -0.03, -0.035, 0.016, 0.3, 0, s * 0.6, 1, 1, 1, false);
  for (let i = 0; i < 4; i++) {
    const len = [0.042, 0.05, 0.047, 0.036][i] * b;
    R.mesh(jn, G.cap(0.0085 * b, len), skin, (i - 1.5) * 0.017 * b, -0.1 * b, 0.004, 0.28, 0, 0, 1, 1, 1, false);
    if (nails) R.mesh(jn, G.cone(0.007, 0.07, 5), mat(0x141414), (i - 1.5) * 0.017 * b, -0.15 * b, 0.012, Math.PI + 0.3, 0, 0, 1, 1, 1, false);
  }
}

const FEMALE = { mara: true, june: true };
// 1.9.0: the joints alone, nothing to draw: they pose the real human models (human.js)
function bareRig() { const R = new Rig(); R.mesh = () => {}; buildBody(R, {}); R.kind = 'survivor'; return R; }
export function makeSurvivor(def, sk = {}) {
  const hu = def.human || def.id;
  if (HUMANS[hu] && humanReady(hu) && !sk.glb) {
    const H = makeHuman(hu, bareRig(), sk, DETAIL.lite);
    bloodBody(H); applySkinFx(H, sk); return H;
  }
  const R = new Rig();
  const fem = !!FEMALE[def.id];
  def = { ...def, shirt: sk.shirt ?? def.shirt, pants: sk.pants ?? def.pants, hair: sk.hair ?? def.hair };
  const skin = mat(def.skin, { map: 'skin', rough: 0.62 });
  const shirt = mat(def.shirt, { map: 'cloth', rough: 0.95 });
  const pants = mat(def.pants, { map: 'cloth', rough: 0.95 });
  const hair = mat(def.hair, { rough: 0.75 });
  const shoes = mat(0x2a221c, { map: 'leather', rough: 0.7 });
  const dark = mat(new THREE.Color(def.shirt).multiplyScalar(0.55).getHex(), { map: 'cloth', rough: 1 });
  const longSleeve = def.id !== 'eli';
  buildBody(R, { skin, top: shirt, sleeve: shirt, forearm: longSleeve ? shirt : skin, pants, shoes, hair, female: fem, eye: def.id === 'june' ? 0x3a5a7a : 0x2a1e14 });
  // cuffs / wrists
  for (const s of ['L', 'R']) R.mesh('el' + s, G.cyl(0.03, 0.028, 0.03, 10), longSleeve ? dark : skin, 0, -0.255, 0, 0, 0, 0, 1, 1, 1, false);
  // hair
  const hs = def.hairStyle;
  R.mesh('head', G.sph(0.104, 18, 12), hair, 0, 0.142, -0.012, 0, 0, 0, 0.92, 0.74, 1.05);
  if (hs === 'long') {
    R.mesh('head', lathe(0.3, [[0, 0.088], [0.3, 0.095], [0.75, 0.085], [1, 0.05]], 'down', 12), hair, 0, 0.16, -0.035, -0.12, 0, 0, 1.05, 1, 0.75);
    R.mesh('head', G.sph(0.03, 8, 6), hair, 0.06, 0.15, 0.075, 0, 0, 0.4, 1.4, 0.5, 0.6, false);
  }
  if (hs === 'bun') { R.mesh('head', G.sph(0.048, 12, 10), hair, 0, 0.2, -0.085); R.mesh('head', G.sph(0.022, 8, 6), hair, -0.05, 0.12, 0.075, 0, 0, 0, 0.8, 1.6, 0.6, false); }
  if (hs === 'short') R.mesh('head', G.sph(0.106, 14, 10), hair, 0, 0.125, -0.02, 0.15, 0, 0, 0.93, 0.6, 1.0);
  if (hs === 'cap') {
    const capM = mat(0x5e2020, { map: 'cloth', rough: 0.9 });
    R.mesh('head', G.sph(0.108, 16, 10, 0), capM, 0, 0.155, -0.005, 0, 0, 0, 0.95, 0.62, 1.05);
    R.mesh('head', G.cyl(0.08, 0.08, 0.012, 16), capM, 0, 0.165, 0.105, 0.18, 0, 0, 1, 1, 0.75);
  }
  // clothing details per character
  if (def.id === 'mara') { // red field jacket: collar, zipper, pockets
    R.mesh('spine', G.tor(0.085, 0.03), dark, 0, 0.53, 0.005, Math.PI / 2 - 0.15, 0, 0, 1.15, 1, 0.9);
    R.mesh('spine', G.box(0.012, 0.42, 0.01), mat(0x8a8a86, { metal: 0.6, rough: 0.4 }), 0, 0.31, 0.118, 0, 0, 0, 1, 1, 1, false);
    for (const s of [-1, 1]) R.mesh('spine', G.box(0.07, 0.07, 0.02), dark, s * 0.07, 0.15, 0.1, 0, 0, 0, 1, 1, 1, false);
  } else if (def.id === 'eli') { // hoodie with hood on the back + mechanic gloves
    R.mesh('spine', G.sph(0.11, 14, 10), dark, 0, 0.5, -0.09, 0.4, 0, 0, 1.05, 0.75, 0.8);
    R.mesh('spine', G.box(0.2, 0.09, 0.03), dark, 0, 0.12, 0.1, 0, 0, 0, 1, 1, 1, false);
    for (const s of [-1, 1]) R.mesh('spine', G.cyl(0.004, 0.004, 0.12, 4), mat(0xdcdcdc), s * 0.03, 0.45, 0.115, 0.1, 0, 0, 1, 1, 1, false);
  } else if (def.id === 'june') { // sweater + scarf + camera strap
    R.mesh('spine', G.tor(0.075, 0.035), mat(0xc8b48a, { map: 'cloth', rough: 1 }), 0, 0.535, 0.005, Math.PI / 2, 0, 0, 1.2, 1, 1);
    R.mesh('spine', G.box(0.06, 0.2, 0.03), mat(0xc8b48a, { map: 'cloth', rough: 1 }), 0.05, 0.42, 0.11, 0.1, 0, 0.1);
    R.mesh('spine', G.tor(0.2, 0.008, Math.PI), mat(0x1a1a1a), 0, 0.42, 0.0, 0, 0, -0.6, 1, 1.2, 0.7);
    R.mesh('spine', G.box(0.09, 0.06, 0.05), mat(0x222222, { metal: 0.3, rough: 0.5 }), -0.1, 0.18, 0.11, 0, 0, 0, 1, 1, 1, false);
  } else { // ranger jacket with shoulder patches and pockets
    for (const s of [-1, 1]) { R.mesh('spine', G.box(0.075, 0.08, 0.025), dark, s * 0.075, 0.37, 0.11, 0, 0, 0, 1, 1, 1, false); R.mesh('spine', G.box(0.07, 0.055, 0.02), dark, s * 0.075, 0.14, 0.1, 0, 0, 0, 1, 1, 1, false); }
    R.mesh('spine', G.tor(0.085, 0.028), dark, 0, 0.53, 0.005, Math.PI / 2 - 0.15, 0, 0, 1.15, 1, 0.9);
  }
  // skin extras
  if (sk.hood) { R.mesh('head', G.sph(0.13, 16, 12), shirt, 0, 0.13, -0.02, 0, 0, 0, 1.05, 1.08, 1.1); R.mesh('spine', G.tor(0.09, 0.035), shirt, 0, 0.54, 0, Math.PI / 2, 0, 0, 1.2, 1, 1); }
  if (sk.beanie) R.mesh('head', G.sph(0.112, 16, 10), mat(sk.beanie, { map: 'cloth', rough: 1 }), 0, 0.15, -0.01, 0, 0, 0, 0.95, 0.8, 1.04);
  if (sk.vest) { R.mesh('spine', lathe(0.3, [[0, 0.15], [0.5, 0.176], [1, 0.16]], 'up', 14), mat(sk.vest, { rough: 0.6 }), 0, 0.2, 0, 0, 0, 0, 1.08, 1, 0.68); for (const y of [0.3, 0.42]) R.mesh('spine', G.box(0.33, 0.025, 0.24), mat(0xd8d8c8, { rough: 0.3, emissive: 0x3a3a30, ei: 0.4 }), 0, y, 0, 0, 0, 0, 1, 1, 1, false); }
  if (sk.glasses) for (const s2 of [-1, 1]) R.mesh('head', G.tor(0.018, 0.004), mat(0x111111), s2 * 0.034, 0.112, 0.097, 0, 0, 0, 1, 1, 1, false);
  // belt + backpack
  R.mesh('hips', G.cyl(0.157, 0.157, 0.045, 18), mat(0x241a12, { map: 'leather', rough: 0.6 }), 0, 0.07, 0, 0, 0, 0, 1, 1, 0.72);
  R.mesh('hips', G.box(0.045, 0.035, 0.02), mat(0xb0a070, { metal: 0.6, rough: 0.4 }), 0, 0.07, 0.113, 0, 0, 0, 1, 1, 1, false);
  const pack = mat(0x3b3226, { map: 'cloth', rough: 1 });
  R.mesh('spine', G.box(0.25, 0.3, 0.11), pack, 0, 0.32, -0.15);
  R.mesh('spine', G.box(0.2, 0.09, 0.05), pack, 0, 0.22, -0.215, 0, 0, 0, 1, 1, 1, false);
  R.mesh('spine', G.cyl(0.038, 0.038, 0.24, 10), mat(0x5a5040, { map: 'cloth', rough: 1 }), 0, 0.5, -0.17, 0, 0, Math.PI / 2, 1, 1, 1, false);
  for (const s of [-1, 1]) R.mesh('spine', G.box(0.03, 0.3, 0.012), mat(0x2a2218, { rough: 0.8 }), s * 0.09, 0.35, 0.11, 0, 0, 0, 1, 1, 1, false);
  R.kind = 'survivor';
  R.finalize();
  // 1.7.0: wounds soak into the clothes and skin (gore.js); the old blobs only where that can't be done
  if (!bloodBody(R)) {
  const bloodM = new THREE.MeshStandardMaterial({ color: 0x6a0606, emissive: 0x2a0000, roughness: 0.18, metalness: 0.08 });
  const ws = new THREE.SphereGeometry(1, 10, 8);
  const part = (jn, x, y, z, sx, sy, sz, rz = 0) => { const m = new THREE.Mesh(ws, bloodM); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.z = rz; m.visible = false; R.j[jn].add(m); return m; };
  const group = list => { const sm = R.skinned(list); if (sm) { sm.visible = false; return sm; } return { set visible(v) { for (const m of list) m.visible = v; } }; }; // (1.6.0: one draw call per wound set)
  R.wounds = {
    light: group([part('spine', 0.04, 0.32, -0.108, 0.05, 0.12, 0.02, 0.3), part('spine', 0.158, 0.16, 0.02, 0.02, 0.09, 0.06), part('shL', 0.03, -0.16, 0.035, 0.03, 0.07, 0.03), part('spine', -0.06, 0.12, -0.1, 0.07, 0.05, 0.02, -0.4)]),
    heavy: group([part('spine', 0.02, 0.22, 0.106, 0.09, 0.14, 0.02, 0.2), part('lgR', 0.02, -0.22, 0.066, 0.035, 0.13, 0.025), part('handL', 0, -0.05, 0.01, 0.045, 0.055, 0.03), part('head', 0.05, 0.16, 0.08, 0.025, 0.05, 0.02, -0.5), part('kn' + 'L', 0.0, -0.12, 0.05, 0.03, 0.1, 0.02)]),
  };
  }
  if (def.big) R.root.scale.set(1.13, 1.05, 1.16);
  applySkinFx(R, sk);
  // realistic outfits: a rigged model posed from this (hidden) procedural rig
  if (sk.glb) { const X = makeRealism(sk.glb, R); if (X) return X; }
  return R;
}

// 1.8.0 (Mistletoe Lane): the dead. A body built like a survivor's (no backpack), posed once and handed back as static parts
// in world space ({ geo, material, joint, matrix }): xmasworld.js bakes them into the map's merged meshes (no bones, no
// animation, no draw calls of their own). def: { skin, hair, top, pants, hairStyle, female, bulk, sweater: [band colours],
// santa, coat, scarf, beanie }; pose(j) turns the joints; place: { x, y, z, yaw, rx, rz }
const ckm = (m, k = 'cloth') => { m.userData.ck = k; return m; };
export function corpseParts(def, pose, place = {}) {
  const H = humanCorpse(bareRig, def, pose, place, DETAIL.lite); if (H) return H; // 1.9.0: real people
  const seg0 = DETAIL.seg; DETAIL.seg = Math.min(seg0, 0.75); // (a lot of them: fewer polygons each)
  try {
    const R = new Rig();
    const skin = mat(def.skin, { map: 'skin', rough: 0.62 }), top = mat(def.top, { map: 'cloth', rough: 0.95 }), pants = mat(def.pants, { map: 'cloth', rough: 0.95 });
    const hair = mat(def.hair, { rough: 0.75 }), shoes = mat(0x2a221c, { map: 'leather', rough: 0.7 });
    skin.userData.ck = 'skin'; top.userData.ck = pants.userData.ck = 'cloth'; shoes.userData.ck = 'leather'; hair.userData.ck = 'satin';
    buildBody(R, { skin, top, sleeve: top, forearm: def.short ? skin : top, pants, shoes, hair, female: !!def.female, bulk: def.bulk || 1 });
    const hs = def.hairStyle;
    if (!def.santa && !def.beanie && hs !== 'bald') R.mesh('head', G.sph(0.104, 18, 12), hair, 0, 0.142, -0.012, 0, 0, 0, 0.92, 0.74, 1.05);
    if (hs === 'long' && !def.santa) R.mesh('head', lathe(0.3, [[0, 0.088], [0.3, 0.095], [0.75, 0.085], [1, 0.05]], 'down', 12), hair, 0, 0.16, -0.035, -0.12, 0, 0, 1.05, 1, 0.75);
    if (hs === 'bun') R.mesh('head', G.sph(0.048, 12, 10), hair, 0, 0.2, -0.085);
    if (hs === 'bald') R.mesh('head', G.sph(0.103, 14, 10), skin, 0, 0.13, -0.01, 0, 0, 0, 0.92, 0.72, 1.04);
    // a Christmas jumper: bands of colour round the chest and the cuffs
    if (def.sweater) def.sweater.forEach((c, i) => {
      const m = mat(c, { map: 'cloth', rough: 1 }); m.userData.ck = 'cloth';
      R.mesh('spine', G.cyl(0.168, 0.172, 0.045, 18), m, 0, 0.3 + i * 0.07, 0.005, 0, 0, 0, 1.06, 1, 0.67);
      for (const s of ['L', 'R']) R.mesh('el' + s, G.cyl(0.034, 0.032, 0.03, 10), m, 0, -0.22 + i * 0.035, 0);
    });
    // Santa: white fur trim, black belt with a gold buckle, beard, hat
    if (def.santa) {
      const fur = mat(0xf2eee6, { map: 'cloth', rough: 1 }), belt = mat(0x141210, { map: 'leather', rough: 0.5 }); fur.userData.ck = 'cloth'; belt.userData.ck = 'leather'; const gold = mat(0xd8b040, { metal: 0.8, rough: 0.3 }), red = top;
      R.mesh('hips', G.cyl(0.17, 0.17, 0.07, 18), belt, 0, 0.09, 0, 0, 0, 0, 1.05, 1, 0.76); R.mesh('hips', G.box(0.07, 0.06, 0.02), gold, 0, 0.09, 0.13);
      R.mesh('hips', G.cyl(0.18, 0.19, 0.06, 18), fur, 0, -0.02, 0, 0, 0, 0, 1.08, 1, 0.78);
      R.mesh('spine', G.box(0.06, 0.4, 0.03), fur, 0, 0.28, 0.115);
      for (const s of ['L', 'R']) { R.mesh('el' + s, G.cyl(0.045, 0.045, 0.06, 10), fur, 0, -0.24, 0); R.mesh('kn' + s, G.cyl(0.06, 0.06, 0.07, 10), fur, 0, -0.34, 0); }
      R.mesh('head', G.sph(0.085, 14, 10), fur, 0, 0.0, 0.055, 0, 0, 0, 1.05, 1.25, 0.8); // beard
      R.mesh('head', G.sph(0.03, 8, 6), fur, 0, 0.06, 0.1, 0, 0, 0, 1.8, 0.6, 0.8); // moustache
      R.mesh('head', G.cyl(0.112, 0.112, 0.05, 16), fur, 0, 0.17, -0.01, -0.1, 0, 0, 1, 1, 1.08);
      R.mesh('head', G.cone(0.1, 0.32, 12), red, 0.05, 0.31, -0.06, -0.5, 0, -0.5); R.mesh('head', G.sph(0.035, 8, 6), fur, 0.17, 0.36, -0.2);
      R.mesh('spine', G.sph(0.14, 14, 10), red, 0, 0.12, 0.05, 0, 0, 0, 1.05, 1, 0.95); // the belly
    }
    if (def.beanie) R.mesh('head', G.sph(0.112, 16, 10), ckm(mat(def.beanie, { map: 'cloth', rough: 1 })), 0, 0.15, -0.01, 0, 0, 0, 0.95, 0.8, 1.04);
    if (def.scarf) { const sm = ckm(mat(def.scarf, { map: 'cloth', rough: 1 })); R.mesh('spine', G.tor(0.08, 0.035), sm, 0, 0.54, 0.005, Math.PI / 2, 0, 0, 1.2, 1, 1); R.mesh('spine', G.box(0.06, 0.22, 0.03), sm, 0.05, 0.42, 0.11, 0.1, 0, 0.1); }
    if (def.coat) R.mesh('hips', lathe(0.5, [[0, 0.16], [0.6, 0.19], [1, 0.21]], 'down', 14), ckm(mat(def.coat, { map: 'cloth', rough: 0.95 })), 0, 0.12, 0, 0, 0, 0, 1.05, 1, 0.8);
    if (pose) pose(R.j);
    const o = R.root; o.position.set(place.x || 0, place.y || 0, place.z || 0); o.rotation.set(place.rx || 0, place.yaw || 0, place.rz || 0, 'YXZ');
    o.updateMatrixWorld(true);
    return { parts: R.parts.map(p => ({ geo: p.geo, material: p.material, joint: p.parent, local: p.m, matrix: new THREE.Matrix4().multiplyMatrices(R.j[p.parent].matrixWorld, p.m) })), j: R.j, root: o };
  } finally { DETAIL.seg = seg0; }
}

export function makeKiller(id, sk = {}) {
  if (id === 'slimer') { const g = makeStaticKiller('slimer', sk); if (g) return g; }
  if (id === 'slimer') {
    const R = new Rig();
    // The Slimer (fan-made): a floating translucent green glutton with a huge mouth and a ghostly tail
    const ecto = mat(sk.color ?? 0x7aff4a, { rough: 0.22, emissive: 0x2a8a10, ei: 0.55, transparent: true, opacity: 0.84 });
    buildBody(R, { skin: ecto, top: ecto, sleeve: ecto, forearm: ecto, pants: ecto, shoes: ecto, hair: ecto, bulk: 1.55, legLen: 0.4, arm: 0.8, noFace: true, noFeet: true });
    R.mesh('spine', G.sph(0.42, 22, 16), ecto, 0, 0.18, 0.06, 0, 0, 0, 1.05, 1.0, 0.95);
    R.mesh('hips', lathe(0.95, [[0, 0.36], [0.4, 0.3], [0.75, 0.16], [1, 0.03]], 'down', 18), ecto, 0, 0.12, -0.04, 0.35, 0, 0);
    R.mesh('head', G.sph(0.3, 22, 16), ecto, 0, 0.1, 0.04, 0, 0, 0, 1.15, 0.95, 1.0);
    R.mesh('head', G.sph(0.2, 16, 12), mat(0x1a0a0a, { rough: 0.4 }), 0, 0.0, 0.2, 0, 0, 0, 1.25, 0.75, 0.6, false);
    R.mesh('head', G.sph(0.11, 12, 10), mat(0xe86a8a, { rough: 0.3 }), 0, -0.07, 0.27, 0.6, 0, 0, 1, 0.5, 1.5, false);
    for (let i = 0; i < 6; i++) R.mesh('head', G.box(0.04, 0.05, 0.03), mat(0xf0ecd8, { rough: 0.4 }), -0.13 + i * 0.052, 0.09, 0.27, 0, 0, 0, 1, 1, 1, false);
    for (const s of [-1, 1]) { R.mesh('head', G.sph(0.075, 12, 10), mat(0xf4f0e0, { rough: 0.3 }), s * 0.11, 0.25, 0.22, 0, 0, 0, 1, 1.2, 0.8, false); R.mesh('head', G.sph(0.03, 8, 6), mat(0x111111), s * 0.1, 0.25, 0.28, 0, 0, 0, 1, 1, 0.6, false); }
    R.float = true;
    R.root.scale.setScalar(1.1);
    R.kind = 'killer'; R.killer = id;
    R.finalize();
    for (const j of ['lgL', 'lgR']) if (R.j[j]) R.j[j].visible = false;
    applySkinFx(R, sk);
    return R;
  }
  if (id === 'bateman') return makeBateman(sk);
  if (id === 'chucky') return (sk.slappy && makeSlappy(sk, DETAIL.lite)) || makeChuckyGlb(sk, DETAIL.lite) || makeDoll(sk);
  // an outfit with its own model (1.4.4): fetched on first use; until then the plain look stands in, and everyone who
  // shows characters (menu, portraits, the match) hears 'gdbd-skin' when it's ready
  if (sk.glb && sk.glb !== 'freddy' && !skinModelReady(sk.glb)) loadSkinModel(sk.glb).then(m => { if (m) dispatchEvent(new CustomEvent('gdbd-skin', { detail: { glb: sk.glb, char: id } })); });
  if (sk.glb === 'freddy' && !realismReady('freddy')) loadRealism('freddy').then(m => { if (m) dispatchEvent(new CustomEvent('gdbd-skin', { detail: { glb: 'freddy', char: id } })); });
  if (id === 'granny') { const g = makeGrannyGlb(sk, DETAIL.lite); if (g) return g; }
  if (id === 'grandpa') { const g = makeGrannyGlb({ ...sk, grandpa: true }, DETAIL.lite); if (g) return g; id = 'granny'; } // (until his model is in: Granny's stand-in)
  if (id === 'slendrina') { const g = makeSlendrinaGlb(sk, DETAIL.lite); if (g) return g; id = 'wisp'; }
  if (id === 'angeline') { const g = makeAngelineGlb(sk, DETAIL.lite); if (g) return g; id = 'wisp'; }
  if (id === 'nosferatu') { const g = makeNosferatuGlb(sk, DETAIL.lite); if (g) return g; id = 'wisp'; }
  if (id === 'father') { const g = makeFatherGlb(sk, DETAIL.lite); if (g) return g; id = 'wisp'; }
  if (id === 'foreman') { const g = makeForemanGlb(sk, DETAIL.lite); if (g) { applySkinFx(g, sk); return g; } }
  const R = new Rig();
  if (id === 'foreman') {
    // The Foreman (OFFAL crossover): tall, starved, ribs showing, mask of bone, a jaw full of teeth, hook and blade
    const flesh = mat(sk.flesh ?? 0xb89990, { map: 'skin', rough: 0.55 });
    const bone = mat(sk.bone ?? 0xd8ccbc, { rough: 0.6 });
    const apron = mat(sk.apron ?? 0x5a4a3c, { map: 'leather', rough: 0.55, side: THREE.DoubleSide });
    const steel = mat(sk.steel ?? 0x8a8a88, { map: 'metal', metal: 0.8, rough: 0.35 });
    buildBody(R, { skin: flesh, top: flesh, sleeve: flesh, forearm: flesh, pants: flesh, shoes: mat(0x1a1612, { map: 'leather' }), hair: mat(0x111111), bulk: 0.8, legLen: 0.6, arm: 1.75, noFace: true, claws: true });
    for (let i = 0; i < 5; i++) R.mesh('spine', G.tor(0.15 - i * 0.008, 0.011, Math.PI), bone, 0, 0.44 - i * 0.065, 0.06, Math.PI / 2 + 0.25, 0, Math.PI, 1, 1, 0.75, false);
    R.mesh('spine', G.cyl(0.02, 0.02, 0.6, 5), bone, 0, 0.3, -0.1, 0, 0, 0, 1, 1, 1, false);
    for (let i = 0; i < 6; i++) R.mesh('spine', G.sph(0.022, 6, 4), bone, 0, 0.06 + i * 0.09, -0.11, 0, 0, 0, 1, 1, 1, false);
    // stained apron + straps
    R.mesh('spine', new THREE.CylinderGeometry(0.17, 0.2, 0.45, 14, 1, true, -Math.PI * 0.42, Math.PI * 0.84), apron, 0, 0.15, 0.01, 0, 0, 0, 1, 1, 0.85);
    R.mesh('hips', new THREE.CylinderGeometry(0.19, 0.27, 0.95, 14, 1, true, -Math.PI * 0.42, Math.PI * 0.84), apron, 0, -0.42, 0.0, 0, 0, 0, 1, 1, 0.82);
    R.mesh('hips', G.sph(0.12, 10, 8), mat(sk.blood ?? 0x4a0806, { rough: 0.3 }), 0.04, -0.3, 0.17, 0, 0, 0, 0.9, 1.6, 0.25, false);
    for (const s2 of [-1, 1]) R.mesh('spine', G.box(0.03, 0.4, 0.02), apron, s2 * 0.1, 0.42, 0.11, -0.3, 0, 0, 1, 1, 1, false);
    // elongated bone mask with sockets, pinprick eyes and a hinged jaw of teeth
    R.mesh('spine', G.cyl(0.045, 0.06, 0.26, 7), flesh, 0, 0.6, 0.02);
    R.mesh('head', G.sph(0.17, 22, 16), bone, 0, 0.2, 0.02, 0, 0, 0, 0.82, 1.18, 0.9);
    for (const s2 of [-1, 1]) {
      R.mesh('head', G.sph(0.038, 8, 6), mat(0x050403), s2 * 0.055, 0.25, 0.14, 0, 0, 0, 1, 1, 0.45, false);
      R.mesh('head', G.sph(0.011, 6, 4), mat(sk.eye ?? 0xfff2c8, { emissive: sk.eye ?? 0xffe8a0, ei: 3 }), s2 * 0.055, 0.25, 0.157, 0, 0, 0, 1, 1, 1, false);
    }
    R.mesh('head', G.box(0.2, 0.1, 0.05), mat(0x050403), 0, 0.11, 0.12, 0, 0, 0, 1, 1, 1, false);
    const teeth = mat(0xb8a878, { rough: 0.5 }), gum = mat(0xa07070, { rough: 0.4 });
    R.mesh('head', G.box(0.2, 0.025, 0.035), gum, 0, 0.165, 0.135, 0, 0, 0, 1, 1, 1, false);
    for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 1.7, h = 0.03 + ((i * 7) % 5) * 0.009; R.mesh('head', G.cone(0.009, h, 4), teeth, Math.sin(a) * 0.095, 0.155 - h / 2, Math.cos(a) * 0.06 + 0.09, Math.PI, i, 0, 1, 1, 1, false); }
    R.joint('jaw', 'head', 0, 0.12, 0.04);
    R.mesh('jaw', G.box(0.2, 0.035, 0.16), flesh, 0, -0.045, 0.06);
    R.mesh('jaw', G.box(0.2, 0.025, 0.035), gum, 0, -0.03, 0.135, 0, 0, 0, 1, 1, 1, false);
    for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 1.7, h = 0.028 + ((i * 3) % 4) * 0.01; R.mesh('jaw', G.cone(0.008, h, 4), teeth, Math.sin(a) * 0.09, -0.02 + h / 2, Math.cos(a) * 0.055 + 0.085, 0, i, 0, 1, 1, 1, false); }
    // hook (right) and blade (left)
    R.mesh('handR', G.tor(0.13, 0.016, Math.PI * 1.35), steel, 0, -0.42, 0.04, 0, 0, Math.PI * 0.85);
    R.mesh('handR', G.cyl(0.014, 0.014, 0.25, 5), steel, 0, -0.22, 0.02);
    R.mesh('handR', G.cyl(0.03, 0.03, 0.12, 8), apron, 0, -0.08, 0.02);
    R.mesh('handL', G.box(0.012, 0.32, 0.16), steel, 0, -0.26, 0.07);
    R.root.scale.setScalar(1.08);
    R.hunch = 0.5;
  } else if (id === 'butcher') {
    const skin = mat(sk.skin ?? 0xa07c6a, { map: 'skin', rough: 0.7 });
    const shirt = mat(0x4a4038, { map: 'cloth' });
    buildBody(R, { skin, top: skin, sleeve: shirt, forearm: skin, pants: mat(0x2a2622, { map: 'cloth' }), shoes: mat(0x161210, { map: 'leather' }), hair: mat(0x1a1410), bulk: 1.38, legLen: 0.5, belly: 0.05, noFace: true });
    // stained apron draped over the belly, straps, sack mask
    const apron = mat(sk.apron ?? 0x8c7b66, { map: 'cloth', rough: 1, side: THREE.DoubleSide });
    R.mesh('spine', new THREE.CylinderGeometry(0.235, 0.255, 0.6, 16, 1, true, -Math.PI * 0.42, Math.PI * 0.84), apron, 0, 0.2, 0.0, 0, 0, 0, 1, 1, 0.82);
    R.mesh('hips', new THREE.CylinderGeometry(0.235, 0.27, 0.62, 16, 1, true, -Math.PI * 0.4, Math.PI * 0.8), apron, 0, -0.2, 0.0, 0, 0, 0, 1, 1, 0.8);
    R.mesh('spine', G.sph(0.18, 12, 10), mat(0x5a1410, { rough: 0.5 }), 0.06, 0.18, 0.15, 0, 0, 0, 0.9, 1.1, 0.3, false);
    for (const s of [-1, 1]) R.mesh('spine', G.box(0.04, 0.3, 0.02), mat(0x3a2a1a, { map: 'leather' }), s * 0.1, 0.36, 0.2, -0.15, 0, s * 0.1, 1, 1, 1, false);
    const sack = mat(sk.mask ?? 0xb8a27a, { map: 'cloth', rough: 1 });
    R.mesh('head', G.sph(0.14, 16, 12), sack, 0, 0.11, 0.0, 0, 0, 0, 1.0, 1.18, 1.05);
    for (const s of [-1, 1]) { R.mesh('head', G.sph(0.028, 8, 6), mat(0x050505), s * 0.05, 0.14, 0.125, 0, 0, 0, 1, 0.75, 0.5, false); R.mesh('head', G.cyl(0.004, 0.004, 0.08, 4), mat(0x2a1a10), s * 0.05, 0.14, 0.13, 0, 0, Math.PI / 2, 1, 1, 1, false); }
    R.mesh('head', G.box(0.1, 0.012, 0.02), mat(0x301010), 0, 0.05, 0.13, 0, 0, 0, 1, 1, 1, false);
    R.mesh('head', G.cyl(0.1, 0.12, 0.05, 12), mat(0x3a2a1a, { map: 'leather' }), 0, 0.0, 0);
    // cleaver
    R.mesh('handR', G.cyl(0.022, 0.026, 0.2), mat(0x3a2414, { map: 'wood' }), 0, -0.05, 0, Math.PI / 2, 0, 0);
    R.mesh('handR', G.box(0.025, 0.26, 0.4), mat(0x8a8d90, { metal: 0.85, rough: 0.3 }), 0, -0.09, 0.29);
    R.mesh('handR', G.box(0.027, 0.11, 0.18), mat(0x5a1410, { rough: 0.5 }), 0, -0.16, 0.38, 0, 0, 0, 1, 1, 1, false);
    R.root.scale.setScalar(1.15);
  } else if (id === 'wisp') {
    const skin = mat(0xc9d6da, { map: 'skin', rough: 0.5 });
    const dress = mat(sk.dress ?? 0xd8dde0, { map: 'cloth', rough: 1, side: THREE.DoubleSide });
    buildBody(R, { skin, top: dress, sleeve: dress, forearm: skin, pants: dress, shoes: skin, hair: mat(0x0a0c0e), bulk: 0.82, legLen: 0.5, female: true, noFace: true, noFeet: true, nails: true });
    R.mesh('hips', lathe(1.12, [[0, 0.15], [0.3, 0.24], [0.7, 0.36], [1, 0.5]], 'down', 18), dress, 0, 0.06, 0);
    R.mesh('hips', lathe(1.0, [[0, 0.17], [0.5, 0.3], [1, 0.44]], 'down', 12), mat(0x7a8a90, { rough: 1, side: THREE.DoubleSide }), 0.03, 0.0, -0.04, 0, 0.4, 0);
    const hairM = mat(0x0a0c0e, { rough: 0.9, side: THREE.DoubleSide });
    R.mesh('head', G.sph(0.11, 14, 10), hairM, 0, 0.13, -0.01, 0, 0, 0, 0.95, 1, 1.08);
    R.mesh('head', lathe(0.62, [[0, 0.1], [0.2, 0.115], [0.8, 0.1], [1, 0.06]], 'down', 14), hairM, 0, 0.18, 0.0, 0, 0, 0, 1.05, 1, 1.12);
    for (const s of [-1, 1]) R.mesh('head', G.sph(0.016, 8, 6), mat(sk.eye ?? 0x9ff6ff, { emissive: sk.eye ?? 0x7ff0ff, ei: 4 }), s * 0.035, 0.11, 0.105, 0, 0, 0, 1, 1, 1, false);
    R.float = true;
    R.root.scale.setScalar(1.12);
  } else if (id === 'lamplighter') {
    const coat = mat(sk.coat ?? 0x1a1d1a, { map: 'cloth', rough: 1, side: THREE.DoubleSide });
    const skin = mat(0x8a8f86, { map: 'skin', rough: 0.8 });
    buildBody(R, { skin, top: coat, sleeve: coat, forearm: coat, hand: mat(0x111111, { map: 'leather' }), pants: mat(0x141614, { map: 'cloth' }), shoes: mat(0x0e0e0e, { map: 'leather' }), hair: mat(0x111111), bulk: 0.95, legLen: 0.56, noFace: true });
    R.mesh('hips', lathe(1.0, [[0, 0.17], [0.4, 0.26], [1, 0.4]], 'down', 16), coat, 0, 0.1, -0.02);
    R.mesh('spine', G.box(0.38, 0.06, 0.3), coat, 0, 0.52, 0);
    for (let i = 0; i < 4; i++) R.mesh('spine', G.sph(0.012, 6, 4), mat(0x8a7a40, { metal: 0.7 }), 0.03, 0.12 + i * 0.1, 0.11, 0, 0, 0, 1, 1, 1, false);
    // porcelain mask + wide hat
    R.mesh('head', G.sph(0.112, 18, 14), mat(0xe8e2d4, { rough: 0.25 }), 0, 0.105, 0.012, 0, 0, 0, 0.92, 1.18, 1);
    for (const s of [-1, 1]) R.mesh('head', G.sph(0.02, 8, 6), mat(0x050505), s * 0.04, 0.13, 0.1, 0, 0, s * 0.3, 1.5, 0.45, 0.5, false);
    R.mesh('head', G.box(0.05, 0.005, 0.02), mat(0x050505), 0, 0.05, 0.11, 0, 0, 0, 1, 1, 1, false);
    R.mesh('head', G.cyl(0.29, 0.3, 0.018, 20), mat(0x111311, { map: 'leather' }), 0, 0.23, 0);
    R.mesh('head', G.cyl(0.12, 0.13, 0.22, 16), mat(0x111311, { map: 'leather' }), 0, 0.34, 0);
    R.mesh('head', G.cyl(0.131, 0.131, 0.03, 16), mat(0x3a2a1a), 0, 0.26, 0, 0, 0, 0, 1, 1, 1, false);
    // hook pole (right) + lantern (left)
    const iron = mat(0x2a2a28, { metal: 0.7, rough: 0.5 });
    R.mesh('handR', G.cyl(0.017, 0.02, 1.9), mat(0x3a2c1e, { map: 'wood' }), 0, -0.05, 0.3, Math.PI / 2, 0, 0);
    R.mesh('handR', G.tor(0.12, 0.016, Math.PI * 1.2), iron, 0, 0.04, 1.27, 0, Math.PI / 2, 0);
    R.joint('lantern', 'handL', 0, -0.06, 0.05);
    R.mesh('lantern', G.cyl(0.008, 0.008, 0.16, 5), iron, 0, -0.08, 0);
    R.mesh('lantern', G.box(0.13, 0.17, 0.13), mat(0x1a2a1a, { transparent: true, opacity: 0.55 }), 0, -0.25, 0);
    R.mesh('lantern', G.sph(0.045), mat(sk.lamp ?? 0x9fffb0, { emissive: sk.lamp ?? 0x5aff7a, ei: 5 }), 0, -0.25, 0, 0, 0, 0, 1, 1.3, 1, false);
    R.mesh('lantern', G.cone(0.1, 0.07, 4), iron, 0, -0.13, 0, 0, Math.PI / 4, 0);
    R.root.scale.setScalar(1.18);
    R.hunch = 0.12;
  } else {
    // harrower
    const skin = mat(0x6b5a48, { map: 'skin', rough: 0.85 });
    const fur = mat(sk.fur ?? 0x3a2c20, { map: 'hay', rough: 1, side: THREE.DoubleSide });
    buildBody(R, { skin, top: mat(0x4a3a2a, { map: 'leather' }), sleeve: fur, forearm: skin, pants: mat(0x2e2620, { map: 'leather' }), shoes: mat(0x1c1612, { map: 'leather' }), hair: mat(0x2a2018), bulk: 1.2, legLen: 0.5, noFace: true });
    R.mesh('spine', lathe(0.75, [[0, 0.16], [0.25, 0.3], [0.7, 0.42], [1, 0.46]], 'down', 14), fur, 0, 0.6, -0.05, 0, 0, 0, 1, 1, 0.8);
    const bone = mat(sk.bone ?? 0xd8ccae, { rough: 0.55 });
    R.mesh('head', G.sph(0.12, 16, 12), bone, 0, 0.11, 0.03, 0, 0, 0, 0.9, 1.05, 1.22);
    R.mesh('head', G.box(0.09, 0.07, 0.12), bone, 0, 0.045, 0.12);
    for (const s of [-1, 1]) {
      R.mesh('head', G.sph(0.028, 8, 6), mat(0x000000), s * 0.042, 0.13, 0.135, 0, 0, 0, 1, 1, 0.6, false);
      R.mesh('head', G.sph(0.01, 6, 4), mat(sk.eye ?? 0xff3020, { emissive: sk.eye ?? 0xff2010, ei: 3 }), s * 0.042, 0.13, 0.15, 0, 0, 0, 1, 1, 1, false);
      R.mesh('head', G.cyl(0.013, 0.023, 0.32), bone, 0.1 * s, 0.31, -0.02, 0, 0, -0.55 * s);
      R.mesh('head', G.cyl(0.008, 0.014, 0.15), bone, 0.2 * s, 0.43, 0.02, 0.3, 0, -1.1 * s, 1, 1, 1, false);
      R.mesh('head', G.cyl(0.008, 0.014, 0.14), bone, 0.15 * s, 0.48, -0.04, -0.4, 0, -0.2 * s, 1, 1, 1, false);
      R.mesh('head', G.cyl(0.007, 0.012, 0.11), bone, 0.25 * s, 0.36, 0.04, 0.5, 0, -1.6 * s, 1, 1, 1, false);
    }
    for (let i = 0; i < 5; i++) R.mesh('spine', G.cone(0.012, 0.06, 5), bone, -0.12 + i * 0.06, 0.52, 0.09, -0.3, 0, 0, 1, 1, 1, false); // tooth necklace
    R.mesh('handR', G.cyl(0.018, 0.022, 1.5), bone, 0, -0.05, 0.1, Math.PI / 2, 0, 0);
    R.mesh('handR', G.cone(0.04, 0.2, 6), bone, 0, -0.05, 0.92, Math.PI / 2, 0, 0);
    for (let i = 0; i < 3; i++) R.mesh('spine', G.cyl(0.012, 0.016, 0.75), bone, -0.06 + i * 0.06, 0.32, -0.22, 0.15, 0, -0.35 + i * 0.3);
    R.root.scale.setScalar(1.12);
    R.hunch = 0.25;
  }
  R.kind = 'killer'; R.killer = id;
  R.finalize();
  applySkinFx(R, sk);
  return R;
}

// Patrick Bateman (American Psycho, fan-made): a charcoal pinstripe double-breasted suit,
// crisp white shirt, red silk tie, slicked-back hair, a cigar in one hand and an axe in the other.
function makeBateman(sk) {
  const R = new Rig();
  const skinM = mat(0xe9c6a8, { map: 'skin', rough: 0.5 });
  const suit = mat(sk.suit ?? 0x30353c, { map: sk.suit ? 'cloth' : 'pinstripe', rough: 0.7 });
  const shirt = mat(sk.shirt ?? 0xf4f2ee, { map: 'cloth', rough: 0.6 });
  const tieM = mat(sk.tie ?? 0xc0262a, { map: 'cloth', rough: 0.45 });
  const hair = mat(0x241710, { rough: 0.35 });
  const shoes = mat(0x0c0c0c, { map: 'leather', rough: 0.25 });
  const robe = sk.id === 'morning';
  buildBody(R, { skin: skinM, top: suit, sleeve: suit, forearm: suit, hand: skinM, pants: robe ? skinM : sk.saw ? mat(0x26282c, { map: 'cloth', rough: 0.8 }) : suit, shoes: robe ? mat(0xf2efe8, { map: 'cloth' }) : shoes, hair, bulk: 1.04, legLen: 0.48, eye: 0x4a5a6a });
  // slicked-back hair with a little lift at the front
  R.mesh('head', G.sph(0.106, 18, 12), hair, 0, 0.14, -0.018, -0.12, 0, 0, 0.94, 0.7, 1.08);
  R.mesh('head', G.sph(0.07, 12, 8), hair, 0.008, 0.185, 0.035, 0.3, 0, 0.08, 1.25, 0.42, 1.0);
  for (const s of [-1, 1]) R.mesh('head', G.sph(0.03, 8, 6), hair, s * 0.085, 0.13, -0.02, 0, 0, 0, 0.5, 1.1, 1.2, false);
  // shirt collar and front, red tie
  R.mesh('spine', G.tor(0.056, 0.016), shirt, 0, 0.56, 0.01, Math.PI / 2 - 0.1, 0, 0, 1.1, 1, 0.85);
  if (sk.saw) {
    // Bloodbath: no jacket, a white shirt soaked through
    const blood = mat(0x7a0606, { rough: 0.2 }), dried = mat(0x4a0404, { rough: 0.4 });
    for (const [x, y, z, sx, sy, m] of [[0.04, 0.4, 0.12, 0.09, 0.14, blood], [-0.07, 0.25, 0.115, 0.06, 0.1, dried], [0.08, 0.12, 0.1, 0.05, 0.08, blood], [-0.02, 0.05, 0.11, 0.08, 0.05, dried], [0.12, 0.33, 0.07, 0.04, 0.07, blood]])
      R.mesh('spine', G.sph(1, 10, 8), m, x, y, z, 0, 0, 0, sx, sy, 0.012, false);
    for (const s of ['L', 'R']) R.mesh('el' + s, G.sph(1, 8, 6), blood, 0, -0.18, 0.03, 0, 0, 0, 0.035, 0.07, 0.03, false);
    R.mesh('head', G.sph(1, 8, 6), blood, 0.04, 0.06, 0.085, 0, 0, 0, 0.025, 0.035, 0.01, false);
  } else if (!robe) {
    R.mesh('spine', G.box(0.11, 0.2, 0.02), shirt, 0, 0.44, 0.105, -0.1, 0, 0);
    R.mesh('spine', G.box(0.04, 0.035, 0.03), tieM, 0, 0.53, 0.115, 0, 0, 0, 1, 1, 1, false);
    R.mesh('spine', G.box(0.05, 0.24, 0.012), tieM, 0, 0.4, 0.118, -0.1, 0, 0, 1, 1, 1, false);
    // double-breasted jacket: wide peaked lapels, six buttons, a pocket square
    for (const s of [-1, 1]) R.mesh('spine', G.box(0.075, 0.24, 0.02), suit, s * 0.068, 0.42, 0.112, -0.12, 0, s * -0.42, 1, 1, 1, false);
    R.mesh('spine', G.box(0.2, 0.3, 0.02), suit, 0.012, 0.18, 0.112, 0, 0, 0, 1, 1, 1, false);
    const btn = mat(0x15171a, { rough: 0.3 });
    for (let r = 0; r < 3; r++) for (const s of [-1, 1]) R.mesh('spine', G.sph(0.011, 6, 4), btn, s * 0.06, 0.27 - r * 0.075, 0.125, 0, 0, 0, 1, 1, 0.6, false);
    R.mesh('spine', G.box(0.05, 0.02, 0.01), shirt, -0.1, 0.4, 0.118, 0, 0, 0, 1, 1, 1, false);
    // white shirt cuffs
    for (const s of ['L', 'R']) R.mesh('el' + s, G.cyl(0.028, 0.027, 0.03, 10), shirt, 0, -0.255, 0, 0, 0, 0, 1, 1, 1, false);
  } else {
    // Morning Routine: towelling robe, herb-mint mask, Walkman headphones
    R.mesh('hips', lathe(0.62, [[0, 0.18], [0.5, 0.21], [1, 0.22]], 'down', 16), mat(0xf2efe8, { map: 'cloth', rough: 1, side: THREE.DoubleSide }), 0, 0.12, 0);
    R.mesh('spine', G.box(0.03, 0.4, 0.02), mat(0xe2ded6, { map: 'cloth' }), 0, 0.3, 0.12, 0, 0, 0.35, 1, 1, 1, false);
    R.mesh('head', G.sph(0.098, 16, 12), mat(sk.mask ?? 0xd8ead0, { rough: 0.9 }), 0, 0.085, 0.022, 0, 0, 0, 0.84, 0.9, 0.95);
    for (const s of [-1, 1]) {
      R.mesh('head', G.sph(0.022, 8, 6), mat(0x1a1a1a), s * 0.034, 0.112, 0.094, 0, 0, 0, 1.2, 0.8, 0.5, false);
      R.mesh('head', G.cyl(0.04, 0.04, 0.03, 12), mat(0x2a2a2e, { rough: 0.4 }), s * 0.1, 0.1, 0, 0, 0, Math.PI / 2, 1, 1, 1, false);
    }
    R.mesh('head', G.tor(0.105, 0.008, Math.PI), mat(0x2a2a2e, { metal: 0.5, rough: 0.4 }), 0, 0.12, 0, 0, Math.PI / 2, 0);
    R.mesh('hips', G.box(0.09, 0.12, 0.03), mat(0x3a3a40, { metal: 0.4, rough: 0.4 }), 0.14, 0.02, 0.1, 0, 0.5, 0, 1, 1, 1, false);
  }
  // Hip to Be Square: a clear plastic raincoat over everything
  if (sk.rain) {
    const plastic = mat(0xdfeaf0, { rough: 0.08, metal: 0.1, transparent: true, opacity: 0.32, side: THREE.DoubleSide });
    R.mesh('spine', lathe(0.62, [[0, 0.16], [0.4, 0.2], [0.85, 0.215], [1, 0.12]], 'up', 18), plastic, 0, -0.04, 0, 0, 0, 0, 1.12, 1, 0.82);
    R.mesh('hips', lathe(0.75, [[0, 0.2], [0.5, 0.25], [1, 0.3]], 'down', 18), plastic, 0, 0.1, 0, 0, 0, 0, 1.08, 1, 0.85);
    for (const s of ['L', 'R']) { R.mesh('sh' + s, lathe(0.3, [[0, 0.065], [1, 0.05]], 'down', 10), plastic); R.mesh('el' + s, lathe(0.25, [[0, 0.05], [1, 0.045]], 'down', 10), plastic); }
  }
  // right hand: the axe (or the chainsaw in the Bloodbath outfit)
  const steel = mat(0xb8bcc0, { map: 'metal', metal: 0.85, rough: 0.25 });
  if (sk.saw) {
    const g = chainsawParts();
    for (const [geo, m, x, y, z, rx, ry, rz] of g) R.mesh('handR', geo, m, x, y - 0.06, z + 0.1, rx, ry, rz);
  } else if (!cloneStatic('axe')) {
    R.mesh('handR', G.cyl(0.018, 0.022, 0.78, 8), mat(0x6a4a2a, { map: 'wood', rough: 0.6 }), 0, -0.05, 0.2, Math.PI / 2, 0, 0);
    R.mesh('handR', G.box(0.03, 0.18, 0.14), steel, 0, 0.03, 0.56);
    R.mesh('handR', G.box(0.022, 0.06, 0.05), steel, 0, -0.06, 0.62, 0.5, 0, 0, 1, 1, 1, false);
  }
  // left hand: a cigar
  if (!robe) {
    R.mesh('handL', G.cyl(0.009, 0.01, 0.13, 8), mat(0x5a3a1e, { rough: 0.8 }), 0.02, -0.09, 0.05, 1.3, 0, 0.3);
    R.mesh('handL', G.sph(0.011, 6, 4), mat(0xff6a20, { emissive: 0xff4a10, ei: 3 }), 0.035, -0.1, 0.115, 0, 0, 0, 1, 1, 1, false);
  }
  R.kind = 'killer'; R.killer = 'bateman';
  R.root.scale.setScalar(1.07);
  R.finalize();
  // the real fire axe (model) in his right hand
  if (!sk.saw) { const axe = cloneStatic('axe'); if (axe) { const fist = new THREE.Group(); fist.position.set(0, -0.05, 0.02); fist.add(gripAxe(axe, new THREE.Vector3(0, -0.5, 1), new THREE.Vector3(0, -1, 0), 0.14)); R.j.handR.add(fist); } }
  applySkinFx(R, sk);
  return R;
}
// stand-in Good Guy doll while the real model loads (or if it can't): overalls, a striped
// shirt, red hair and a kitchen knife, at doll size
function makeDoll(sk) {
  const R = new Rig();
  const skin = mat(sk.tint ?? 0xf0c8a8, { map: 'skin', rough: 0.45 });
  const denim = mat(0x3a5a9a, { map: 'cloth', rough: 0.9 }), shirt = mat(0xd84a3a, { map: 'cloth' }), hair = mat(0xd8501a, { rough: 0.8 });
  buildBody(R, { skin, top: shirt, sleeve: shirt, forearm: shirt, hand: skin, pants: denim, shoes: mat(0xe8e8e8, { rough: 0.6 }), hair, bulk: 1.1, legLen: 0.4, eye: 0x2a5aa0 });
  R.mesh('spine', G.box(0.3, 0.28, 0.24), denim, 0, 0.18, 0.005);
  R.mesh('head', G.sph(0.12, 14, 10), hair, 0, 0.15, -0.02, 0, 0, 0, 1, 0.7, 1.05);
  R.mesh('handR', G.box(0.012, 0.03, 0.24), mat(0xc8ccd0, { metal: 0.8, rough: 0.25 }), 0, -0.07, 0.15);
  R.root.scale.setScalar(0.55);
  R.kind = 'killer'; R.killer = 'chucky';
  R.finalize();
  return R;
}
// Put the axe model in a fist: works out which way its handle runs and which end is the head
// (the end with the wider cross-section) and which way the blade's edge faces, then turns it so
// the handle runs along `fwd` from the fist, the edge faces `edge`, and the grip (`grip` of the
// way up from the butt) sits exactly at the fist's origin.
const _axeInfo = { v: null };
function axeInfo(axe) {
  if (_axeInfo.v) return _axeInfo.v;
  axe.updateMatrixWorld(true);
  const pts = [], inv = new THREE.Matrix4().copy(axe.matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  axe.traverse(o => { if (!o.isMesh) return; m.multiplyMatrices(inv, o.matrixWorld); const P = o.geometry.attributes.position; const step = Math.max(1, Math.floor(P.count / 4000)); for (let i = 0; i < P.count; i += step) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(m).toArray()); });
  const lo = [0, 1, 2].map(k => Math.min(...pts.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...pts.map(p => p[k])));
  const a = [0, 1, 2].reduce((x, k) => hi[k] - lo[k] > hi[x] - lo[x] ? k : x, 0), len = hi[a] - lo[a];
  const others = [0, 1, 2].filter(k => k !== a);
  const band = (f0, f1) => pts.filter(p => p[a] >= lo[a] + f0 * len && p[a] <= lo[a] + f1 * len);
  const spread = (P, k) => P.length ? Math.max(...P.map(p => p[k])) - Math.min(...P.map(p => p[k])) : 0;
  const low = band(0, 0.2), high = band(0.8, 1), mid = band(0.3, 0.6);
  const head = spread(high, others[0]) + spread(high, others[1]) > spread(low, others[0]) + spread(low, others[1]) ? 1 : -1;
  const H = head > 0 ? high : low;
  const bAx = spread(H, others[0]) >= spread(H, others[1]) ? others[0] : others[1], cAx = others.find(k => k !== bAx);
  const med = k => { const s = mid.map(p => p[k]).sort((x, y) => x - y); return s[s.length >> 1] || 0; };
  const cb = med(bAx), cc = med(cAx);
  const edge = Math.max(...H.map(p => p[bAx])) - cb >= cb - Math.min(...H.map(p => p[bAx])) ? 1 : -1;
  const unit = (k, sgn) => { const u = new THREE.Vector3(); u.setComponent(k, sgn); return u; };
  _axeInfo.v = { along: unit(a, head), edge: unit(bAx, edge), butt: head > 0 ? lo[a] : hi[a], len, a, bAx, cAx, cb, cc };
  return _axeInfo.v;
}
function gripAxe(axe, fwd, edge, grip = 0.12, scale = 1) {
  const I = axeInfo(axe);
  const f = fwd.clone().normalize(), e = edge.clone().addScaledVector(f, -edge.dot(f)).normalize();
  const S = new THREE.Matrix4().makeBasis(I.along, I.edge, I.along.clone().cross(I.edge));
  const T = new THREE.Matrix4().makeBasis(f, e, f.clone().cross(e));
  axe.quaternion.setFromRotationMatrix(T.multiply(S.transpose()));
  axe.scale.setScalar(scale);
  const p = new THREE.Vector3(); p.setComponent(I.a, I.butt); p.setComponent(I.bAx, I.cb); p.setComponent(I.cAx, I.cc);
  p.addScaledVector(I.along, grip * I.len);
  axe.position.copy(p.applyQuaternion(axe.quaternion).multiplyScalar(-scale));
  return axe;
}
// chainsaw parts as [geo, material, x, y, z, rx, ry, rz] (shared by the prop and the outfit)
function chainsawParts() {
  const body = mat(0xd89a1e, { rough: 0.5 }), dark = mat(0x1a1a1a, { rough: 0.5 }), bar = mat(0x9a9ea2, { map: 'metal', metal: 0.8, rough: 0.3 });
  return [
    [G.box(0.12, 0.16, 0.3), body, 0, 0, 0, 0, 0, 0],
    [G.box(0.1, 0.05, 0.12), dark, 0, 0.1, -0.04, 0, 0, 0],
    [G.tor(0.06, 0.012, Math.PI), dark, 0, 0.1, 0.06, 0, Math.PI / 2, 0],
    [G.box(0.025, 0.06, 0.55), bar, 0, -0.02, 0.4, 0, 0, 0],
    [G.box(0.03, 0.075, 0.57), mat(0x2a2a2a, { metal: 0.6, rough: 0.4 }), 0, -0.02, 0.4, 0, 0, 0],
  ];
}
export function makeChainsaw() {
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  for (const [geo, m, x, y, z, rx, ry, rz] of chainsawParts()) { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z - 0.2); me.rotation.set(rx, ry, rz); me.castShadow = true; inner.add(me); }
  g.userData.inner = inner;
  return g;
}

// ---------- animation ----------
const lerp = (a, b, k) => a + (b - a) * k;
// s: { anim, speed, crouch, injured, t, atk, vaultF, ... }
export function animate(R, s, dt) {
  if (R._bent) unbend(R);
  animate0(R, s, dt);
  if (s.exec && s.exec.role === 'killer' && MORI[s.exec.char]) { execKiller(R, s.exec, dt); R.inExec = true; } else if (R.inExec) { R.inExec = false; endExec(R); } // (1.9.0: hands that hold)
}
function animate0(R, s, dt) {
  if (R.fxTick) R.fxTick(dt, (R.t || 0) + dt);
  if (R.retarget) { animate0(R.proc, s, dt); if (R.human) R.update(s, dt); else R.copy(); return; }
  if (R.staticGlb) return animateStaticKiller(R, s, dt);
  if (R.slappy) return animateSlappy(R, s, dt);
  if (R.chucky) return animateChucky(R, s, dt);
  if (R.slendrina) return animateSlendrina(R, s, dt);
  if (R.angeline) return animateAngeline(R, s, dt);
  if (R.nosferatu) return animateNosferatu(R, s, dt);
  if (R.father) return animateFather(R, s, dt);
  if (R.granny) return animateGranny(R, s, dt);
  if (R.glb) return animateGlb(R, s, dt);
  R.t += dt;
  const t = R.t;
  const P = { roll: 0, tiltZ: 0, hipsY: 0, tiltX: 0, tiltY: 0, spineX: R.hunch || 0, spineY: 0, headX: 0, headY: 0, headZ: 0, shL: 0.08, shR: 0.08, shLz: 0.08, shRz: -0.08, elL: -0.15, elR: -0.15, lgL: 0, lgR: 0, knL: 0.05, knR: 0.05, lgLz: 0, lgRz: 0 };
  const a = s.anim;
  const sp = s.speed || 0;
  R.phase += dt * (sp * 2.6 + 0.0001);
  const ph = R.phase;
  const sw = Math.sin(ph), cw = Math.cos(ph);
  if (a === 'walk' || a === 'run' || a === 'crouchwalk') {
    const run = a === 'run';
    const amp = run ? 0.85 : a === 'crouchwalk' ? 0.35 : 0.5;
    P.lgL = -sw * amp; P.lgR = sw * amp;
    P.knL = 0.1 + Math.max(0, cw) * (run ? 1.3 : 0.7); P.knR = 0.1 + Math.max(0, -cw) * (run ? 1.3 : 0.7);
    P.shL = sw * amp * 0.8; P.shR = -sw * amp * 0.8;
    P.elL = run ? -1.3 : -0.35; P.elR = run ? -1.3 : -0.35;
    P.spineX += run ? 0.28 : 0.06;
    P.hipsY = run ? Math.abs(sw) * 0.06 - 0.03 : Math.abs(sw) * 0.03;
    if (a === 'crouchwalk') { P.hipsY = -0.36; P.spineX += 0.4; P.lgL -= 1.0; P.lgR -= 1.0; P.knL += 1.5; P.knR += 1.5; }
  } else if (a === 'crouch') {
    P.hipsY = -0.36; P.spineX += 0.45; P.lgL = -1.0; P.lgR = -1.0; P.knL = 1.66; P.knR = 1.66; P.shL = -0.3; P.shR = -0.3; P.elL = -0.8; P.elR = -0.8;
  } else if (a === 'idle') {
    P.spineX += Math.sin(t * 1.8) * 0.02; P.shL = 0.08 + Math.sin(t * 1.8) * 0.02;
  } else if (a === 'repair' || a === 'heal') {
    P.hipsY = -0.42; P.spineX += 0.45; P.lgL = -1.45; P.knL = 1.6; P.lgR = 0.15; P.knR = 1.75;
    const w = Math.sin(t * (a === 'repair' ? 9 : 4));
    P.shL = -1.05 + w * 0.15; P.shR = -1.05 - w * 0.15; P.elL = -0.6; P.elR = -0.6; P.headX = 0.25;
    if (a === 'heal') { P.shL = -0.9; P.shR = -0.9 + w * 0.1; }
  } else if (a === 'work') {
    const w = Math.sin(t * 6);
    P.shL = -1.35 + w * 0.12; P.shR = -1.35 - w * 0.12; P.elL = -0.35; P.elR = -0.35; P.spineX += 0.1;
  } else if (a === 'down') {
    P.tiltX = 1.45; P.hipsY = -0.75;
    const w = Math.sin(t * 2.2) * (sp > 0.1 ? 1 : 0.15);
    P.shL = -2.7 + w * 0.4; P.shR = -2.7 - w * 0.4; P.elL = -0.3; P.elR = -0.3; P.lgL = w * 0.2; P.lgR = -w * 0.2; P.knL = 0.3; P.knR = 0.3; P.headX = -0.6;
  } else if (a === 'carried') {
    P.tiltX = 1.57; P.shL = -1.5 + Math.sin(t * 7) * 0.2; P.shR = -1.6 + Math.sin(t * 7 + 1) * 0.2; P.lgL = -1.3; P.lgR = -1.4; P.knL = 0.6; P.knR = 0.4; P.headX = 0.4;
    if (s.struggle) { P.lgL += Math.sin(t * 14) * 0.4; P.lgR -= Math.sin(t * 14) * 0.4; }
  } else if (a === 'caged') {
    // hanging from the hook by the left shoulder: that hand clutches at the hook overhead, the
    // other arm and the legs dangle; in the struggle phase they thrash against the Entity's legs
    const sw = Math.sin(t * 1.1);
    if (s.hookPhase >= 2) {
      const f = Math.sin(t * 7), g = Math.sin(t * 9 + 1);
      P.shL = -2.85 + f * 0.15; P.elL = -0.5; P.shLz = 0.15; P.shR = -1.6 + g * 0.9; P.shRz = -0.5; P.elR = -0.9 + f * 0.4;
      P.lgL = -0.3 + f * 0.45; P.lgR = -0.3 - f * 0.45; P.knL = 0.6 + g * 0.3; P.knR = 0.6 - g * 0.3; P.headX = -0.35 + g * 0.1; P.spineX -= 0.1; P.spineY = f * 0.15;
    } else {
      P.shL = -2.8 + sw * 0.04; P.elL = -0.45; P.shLz = 0.2; P.shR = 0.12 + sw * 0.08; P.shRz = -0.12; P.elR = -0.25;
      P.lgL = 0.08 + sw * 0.06; P.lgR = -0.06 - sw * 0.06; P.knL = 0.25; P.knR = 0.35; P.headX = 0.45; P.spineX += 0.08; P.spineY = sw * 0.05;
    }
    P.tiltY = sw * 0.08;
  } else if (a === 'sit') {
    P.hipsY = -0.46; P.lgL = -1.5; P.lgR = -1.42; P.knL = 1.55; P.knR = 1.4; P.spineX += 0.28 + Math.sin(t * 1.4) * 0.015;
    P.shL = -0.75; P.shR = -0.62; P.elL = -0.95; P.elR = -1.05; P.headX = 0.12 + Math.sin(t * 0.4) * 0.06; P.lgLz = 0.1;
  } else if (a === 'menace') {
    P.spineX += 0.12 + Math.sin(t * 1.1) * 0.05; P.headX = 0.18 + Math.sin(t * 0.7) * 0.06; P.spineY = Math.sin(t * 0.35) * 0.12;
    P.shR = -0.35 + Math.sin(t * 1.1) * 0.05; P.elR = -0.5; P.shL = 0.15; P.elL = -0.3; P.knL = 0.12; P.knR = 0.2; P.lgR = 0.12;
  } else if (a === 'vault') {
    P.tiltX = 0.55; P.lgL = -1.5; P.lgR = -1.1; P.knL = 1.7; P.knR = 1.2; P.shL = -1.6; P.shR = -1.4; P.hipsY = 0;
  }
  // ---- emotes (survivors) ----
  if (s.emote && (a === 'idle' || a === 'walk')) {
    const e = s.emoteT || 0, k = Math.min(1, e * 4), T = {};
    if (s.emote === 1) { // dance: bounce on the beat, arms pumping, hips and shoulders swaying
      const b = e * 6.5, sb = Math.sin(b), hb = Math.sin(b / 2);
      Object.assign(T, { hipsY: -0.07 + Math.abs(sb) * 0.07, spineY: hb * 0.4, spineX: 0.05 + Math.abs(sb) * 0.08, headX: sb * 0.15, shL: -1.5 + sb * 1.1, shR: -1.5 - sb * 1.1, shLz: 0.35, shRz: -0.35, elL: -1.3, elR: -1.3, lgL: hb * 0.35, lgR: -hb * 0.35, knL: 0.15 + Math.max(0, sb) * 0.55, knR: 0.15 + Math.max(0, -sb) * 0.55, tiltY: hb * 0.12 });
    } else if (s.emote === 2) { // wave: arm up and out, hand swinging
      Object.assign(T, { shR: -2.5, shRz: -0.55, elR: -0.7 + Math.sin(e * 11) * 0.55, spineY: -0.15, headX: -0.08, shL: 0.1, elL: -0.2 });
    } else if (s.emote === 3) { // cheer: both fists pumping overhead with a hop
      const w = Math.sin(e * 9);
      Object.assign(T, { shL: -2.85 + w * 0.3, shR: -2.85 - w * 0.3, shLz: 0.25, shRz: -0.25, elL: -0.25, elR: -0.25, hipsY: Math.max(0, w) * 0.09, headX: -0.25, knL: 0.15 + Math.max(0, -w) * 0.3, knR: 0.15 + Math.max(0, -w) * 0.3 });
    } else if (s.emote === 4) { // bow: hand across the chest, deep bend, back up
      const d = Math.sin(Math.min(1, e / 2.4) * Math.PI);
      Object.assign(T, { spineX: (R.hunch || 0) + 0.95 * d, headX: 0.35 * d, shR: -0.85, shRz: 0.65, elR: -1.9, shL: 0.35 * d, shLz: 0.15, elL: -0.2, lgR: 0.2 * d, knL: 0.1 + 0.15 * d });
    }
    for (const key in T) P[key] = lerp(P[key] ?? 0, T[key], k);
  }
  if (s.injured && (a === 'walk' || a === 'run' || a === 'idle')) { P.spineX += 0.12; P.shL = -0.55; P.elL = -1.7; P.shLz = -0.2; }
  if (s.flash && R.kind !== 'killer') { P.shR = -1.45; P.elR = -0.12; P.shRz = -0.05; } // torch held out in front
  // hit reaction: jolt forward, arch back, arms flung out
  if (s.hitF != null && s.hitF < 1 && a !== 'down') {
    // the blow lands: snap forward and twist away, head whips back, arms fly, then a stumbling step
    const j = Math.sin(Math.min(1, s.hitF * 1.6) * Math.PI), st = Math.sin(Math.max(0, s.hitF - 0.3) / 0.7 * Math.PI);
    P.spineX -= 0.65 * j; P.spineY += 0.45 * j; P.headX -= 0.8 * j; P.shLz += 1.0 * j; P.shRz -= 1.0 * j; P.shL -= 0.7 * j; P.shR -= 0.6 * j; P.elL -= 0.8 * j; P.elR -= 0.7 * j;
    P.lgL -= 0.55 * st; P.knL += 0.7 * st; P.lgR += 0.25 * st; P.spineX += 0.35 * st; P.tiltX -= 0.08 * j;
  }
  // collapsing to the ground
  if (a === 'down' && s.fallF != null && s.fallF < 1) {
    const f = s.fallF;
    if (f < 0.35) { const k = f / 0.35; P.tiltX = 0.25 * k; P.hipsY = -0.35 * k; P.knL = 1.3 * k; P.knR = 1.1 * k; P.lgL = -0.6 * k; P.lgR = -0.4 * k; P.shL = -0.8; P.shR = -0.6; P.headX = 0.4; }
  }
  // killer specifics
  if (R.kind === 'killer') {
    if (s.carry) { P.shL = -2.5; P.elL = -0.9; }
    if (s.atk === 1) {
      // wind-up, then a diagonal strike across the body
      const f = s.atkF || 0;
      if (f < 0.22) { const w = f / 0.22; P.shR = lerp(-0.5, -2.95, w); P.shRz = lerp(-0.1, -0.7, w); P.elR = -1.1; P.spineY = -0.5 * w; P.spineX += 0.05; }
      else { const k = Math.min(1, (f - 0.22) / 0.4), e = 1 - (1 - k) * (1 - k); P.shR = lerp(-2.95, 0.65, e); P.shRz = lerp(-0.7, 0.55, e); P.elR = lerp(-1.1, -0.1, e); P.spineY = lerp(-0.5, 0.6, e); P.spineX += 0.4 * e; P.lgL = -0.5 * e; P.knL = 0.4 * e; }
      P.shL = -0.5; P.elL = -0.6;
    } else if (s.atk === 2 && s.atkHit) {
      // wipe the blood off the weapon
      P.shR = -1.25; P.shRz = 0.7; P.elR = -1.25; P.shL = -0.95 + Math.sin(t * 6) * 0.22; P.shLz = -0.35; P.elL = -1.35; P.headX = 0.4; P.spineX += 0.2; P.spineY = 0.15;
    } else if (s.atk === 2) {
      // missed: stumble through the follow-through and recover
      const f = s.recF || 0;
      P.spineX += 0.5 * (1 - f); P.shR = lerp(0.65, 0.1, f); P.shRz = 0.5 * (1 - f); P.elR = -0.2; P.headX = 0.25 * (1 - f); P.spineY = 0.5 * (1 - f); P.lgL = -0.4 * (1 - f); P.knL = 0.5 * (1 - f);
    }
    if (s.stun) { P.spineX = -0.3; P.shL = -2.3; P.shR = -2.1; P.elL = -1.9; P.elR = -1.8; P.shLz = 0.3; P.shRz = -0.3; P.headX = -0.5 + Math.sin(t * 9) * 0.2; P.knL = 0.4; P.knR = 0.2; P.lgL = -0.3; }
    if (s.tele) { P.shL = -1.6; P.elL = -0.4; P.shR = 0.3; P.spineX += 0.3; P.headX = 0.3; P.hipsY = -0.1; }
    if (s.act === 'kick') { P.lgR = -1.0 + Math.sin(t * 7) * 0.6; P.knR = 0.4; P.shL = -0.4; P.shR = -0.2; }
    if (s.act === 'break') { const w = (Math.sin(t * 5) + 1) / 2; P.shL = -2.8 + w * 2.4; P.shR = -2.8 + w * 2.4; P.spineX = 0.1 + w * 0.5; }
    if (s.act === 'pickup' || s.act === 'cage') { P.spineX += 0.7; P.shL = -1.3; P.shR = -1.3; P.knL = 0.6; P.knR = 0.6; P.lgL = -0.4; P.lgR = -0.4; P.hipsY = -0.12; }
    if (s.aim) { P.shR = -2.9; P.elR = -0.4; P.shL = -1.4; P.elL = -0.2; P.spineY = -0.3; }
    if (s.rampage) { P.spineX += 0.5; P.shL = 0.6; P.shR = -1.6; }
  }
  // ---- executions ----
  if (s.exec) {
    const f = s.exec.f, ch = s.exec.char;
    const ramp = (a0, a1) => Math.max(0, Math.min(1, (f - a0) / (a1 - a0)));
    const downPose = () => { P.tiltX = 1.45; P.hipsY = -0.75; P.shL = -2.5; P.shR = -2.4; P.elL = -0.3; P.elR = -0.3; P.lgL = 0.1; P.lgR = -0.1; P.knL = 0.3; P.knR = 0.3; P.headX = -0.5; P.spineX = 0; };
    if (s.exec.role === 'killer') {
      P.spineX = R.hunch || 0; P.spineY = 0; P.lgL = 0; P.lgR = 0; P.knL = 0.05; P.knR = 0.05; P.hipsY = 0;
      if (ch === 'butcher' || ch === 'bateman') {
        if (f < 0.2) { P.spineX += 0.75; P.knL = P.knR = 0.7; P.lgL = P.lgR = -0.45; P.hipsY = -0.14; P.shL = -1.2; P.shR = -0.5; }
        else {
          P.shL = -1.75; P.elL = -0.25;
          const sw = (a0, a1) => lerp(-2.95, 0.35, ramp(a0, a1));
          P.shR = f < 0.4 ? -2.95 : f < 0.5 ? sw(0.4, 0.5) : f < 0.6 ? lerp(0.35, -2.95, ramp(0.5, 0.6)) : f < 0.72 ? sw(0.6, 0.72) : 0.35;
          P.elR = -0.3; P.spineY = f > 0.4 && f < 0.8 ? 0.3 : 0; P.spineX += f > 0.4 && f < 0.8 ? 0.3 : 0.05;
        }
      } else if (ch === 'wisp') {
        const up = ramp(0.08, 0.4);
        P.shL = -1.6 - up * 0.55; P.shR = -1.55 - up * 0.6; P.elL = P.elR = -0.15; P.headX = -0.1 + up * 0.2; P.spineX -= up * 0.15;
      } else {
        if (f < 0.28) { P.shR = -2.95; P.shL = -2.9; P.elR = P.elL = -0.3; P.spineX -= 0.2 * ramp(0, 0.28); }
        else if (f < 0.42) { P.shR = 0.1; P.shL = 0.1; P.spineX += 0.75; P.hipsY = -0.18; P.knL = P.knR = 0.8; P.lgL = P.lgR = -0.55; }
        else if (f < 0.86) { const k2 = ramp(0.42, 0.86); P.shR = lerp(-0.6, -2.7, k2); P.shL = lerp(-0.6, -2.7, k2); P.elR = P.elL = -0.2; P.spineX -= k2 * 0.25; }
        else { P.shR = -1.2; P.shL = -0.5; P.spineY = -0.5; }
      }
    } else if (MORI[ch]) {
      MORI[ch].victim(P, f, t); // (1.7.0: each killer's own execution, mori.js)
    } else {
      if (ch === 'butcher' || ch === 'bateman') {
        if (f < 0.2 || f > 0.86) downPose();
        else {
          const alive = f < 0.6 ? 1 : 0.2;
          P.tiltX = 0; P.hipsY = 0; P.headX = -0.45 + (1 - alive) * 0.9; P.spineX = 0.1;
          P.shL = -2.2 * alive + Math.sin(t * 11) * 0.3 * alive; P.elL = -1.6 * alive; P.shR = -1.9 * alive; P.elR = -1.5 * alive;
          P.lgL = Math.sin(t * 13) * 0.5 * alive - 0.1; P.lgR = -Math.sin(t * 13) * 0.5 * alive - 0.1; P.knL = 0.5; P.knR = 0.4;
        }
      } else if (ch === 'granny') {
        // hauled onto their knees, then pushed face-first into the trap in front of them
        if (f < 0.1) downPose();
        else {
          const push = ramp(0.36, 0.55), alive = 1 - ramp(0.6, 0.85);
          P.tiltX = push * 0.35; P.hipsY = -0.48; P.lgL = P.lgR = 0.05; P.knL = P.knR = 1.55;
          P.spineX = 0.15 + push * 1.05; P.headX = -0.35 + push * 0.6;
          if (f < 0.36) { P.shL = -0.9 + Math.sin(t * 10) * 0.25; P.shR = -0.8 - Math.sin(t * 9) * 0.25; P.elL = P.elR = -1.2; }
          else { P.shL = -1.6 * alive - 0.2 + Math.sin(t * 17) * 0.4 * alive; P.shR = -1.5 * alive - 0.2 - Math.sin(t * 15) * 0.4 * alive; P.elL = P.elR = -0.3; }
        }
      } else if (ch === 'chucky') {
        downPose();
        if (f > 0.28 && f < 0.85) { P.shL = -2.6 + Math.sin(t * 18) * 0.35; P.shR = -2.5 - Math.sin(t * 15) * 0.35; P.knL = 0.5 + Math.sin(t * 13) * 0.3; P.headX = -0.7 + Math.sin(t * 20) * 0.1; }
      } else if (ch === 'wisp') {
        const life = 1 - ramp(0.45, 0.8);
        P.tiltX = 0; P.hipsY = 0; P.headX = -0.6 + (1 - life) * 1.0; P.spineX = -0.05;
        P.shL = -2.3 * life + 0.1; P.elL = -1.9 * life; P.shR = -2.1 * life + 0.1; P.elR = -1.7 * life;
        P.lgL = Math.sin(t * 15) * 0.6 * life + 0.05; P.lgR = -Math.sin(t * 15) * 0.6 * life + 0.05; P.knL = 0.4 * life + 0.1; P.knR = 0.3;
        if (f < 0.08) downPose();
      } else {
        downPose();
        if (f >= 0.42 && f < 0.86) { P.tiltX = 1.57; P.shL = -1.5; P.shR = -1.6; P.elL = P.elR = -0.1; P.lgL = -1.4; P.lgR = -1.5; P.knL = 0.3; P.knR = 0.4; P.headX = 0.6; P.hipsY = 0; }
        if (f >= 0.3 && f < 0.42) { P.shL = -1.0 + Math.sin(t * 25) * 0.4; P.shR = -1.0; P.headX = -1.0; }
      }
    }
  }
  if (R.j.jaw) {
    const jt = s.atk === 1 ? 0.95 : s.exec ? 0.7 : s.stun ? 0.9 : sp > 3 ? 0.35 + Math.sin(t * 9) * 0.12 : 0.08 + Math.sin(t * 1.7) * 0.04;
    R.j.jaw.rotation.x += (jt - R.j.jaw.rotation.x) * Math.min(1, dt * 10);
  }
  if (R.killer === 'foreman' && s.exec && s.exec.role === 'killer') {
    const f = s.exec.f;
    if (f < 0.25) { P.spineX = 0.9; P.shR = -0.9; P.elR = -0.3; P.shL = -0.5; P.knL = P.knR = 0.5; P.lgL = P.lgR = -0.35; P.hipsY = -0.12; }
    else if (f < 0.55) { const k2 = (f - 0.25) / 0.3; P.spineX = 0.9 - k2 * 0.7; P.shR = lerp(-0.9, -2.7, k2); P.elR = -0.2; P.shL = -0.4; }
    else { const k2 = Math.min(1, (f - 0.55) / 0.3); P.spineX = 0.2 + k2 * 0.3; P.shR = lerp(-2.7, 0.5, k2); P.elR = -0.4; P.spineY = -0.4 * k2; P.lgL = 0.3 * Math.sin(t * 6); P.lgR = -0.3 * Math.sin(t * 6); }
  }
  if (s.exec && s.exec.role === 'victim' && s.exec.char === 'foreman') {
    const f = s.exec.f;
    if (f >= 0.28) { P.tiltX = 0; P.hipsY = 0; P.headX = -0.9; P.spineX = -0.1; P.shL = 0.2 + Math.sin(t * 9) * (f < 0.5 ? 0.4 : 0.05); P.shR = 0.15; P.elL = -0.2; P.elR = -0.3; P.lgL = 0.1 + Math.sin(t * 11) * (f < 0.5 ? 0.5 : 0); P.lgR = -0.1; P.knL = 0.3; P.knR = 0.4; }
  }
  // executions blend more slowly between their beats (no snapping between poses)
  const k = 1 - Math.exp(-dt * (a === 'vault' ? 20 : s.exec ? 8 : (a === 'down' && s.fallF < 1) ? 5 : (s.atk === 1 ? 24 : 12)));
  // 1.9.0: the new executions are timed curves already: followed exactly, after a third of a second easing in from how they lay
  let kx = k; if (s.exec && s.exec.role === 'victim' && MORI[s.exec.char]) { R.exIn = Math.min(1, (R.exIn || 0) + dt * 3); kx = R.exIn >= 1 ? 1 : Math.max(k, R.exIn * R.exIn); } else R.exIn = 0;
  for (const key in P) R.pose[key] = lerp(R.pose[key] ?? P[key], P[key], kx);
  const q = R.pose, j = R.j;
  j.tilt.rotation.set(q.tiltX, q.roll || 0, q.tiltZ || 0);
  j.hips.position.y = (j.hips.userData.y0 ??= j.hips.position.y) + q.hipsY;
  j.spine.rotation.x = q.spineX; j.spine.rotation.y = q.spineY;
  j.head.rotation.x = q.headX; j.head.rotation.y = q.headY || 0; j.head.rotation.z = q.headZ || 0;
  j.shL.rotation.x = q.shL; j.shR.rotation.x = q.shR; j.shL.rotation.z = q.shLz; j.shR.rotation.z = q.shRz;
  j.elL.rotation.x = q.elL; j.elR.rotation.x = q.elR;
  j.lgL.rotation.x = q.lgL; j.lgR.rotation.x = q.lgR; j.lgL.rotation.z = q.lgLz || 0; j.lgR.rotation.z = q.lgRz || 0;
  j.knL.rotation.x = q.knL; j.knR.rotation.x = q.knR;
  if (R.float) j.tilt.position.y = 0.12 + Math.sin(t * 2) * 0.05;
}

// ---------- first-person killer viewmodel ----------
export function makeViewModel(id, vsk = {}, real = {}) {
  const g = new THREE.Group();
  const arm = new THREE.Group(); g.add(arm);          // right arm + weapon, animated as a whole
  const add = (parent, geo, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.scale.set(sx, sy, sz); parent.add(me); return me; };
  const skin = vsk.glb === 'freddy' ? 0x6a4628 : { butcher: 0x9a7a68, wisp: 0xc9d6da, harrower: 0x3a2c20, lamplighter: 0x1a1d1a, foreman: 0xb89990, slimer: 0x7aff4a, bateman: 0xe9c6a8, granny: 0x9a8a80 }[id];
  const bk = id === 'butcher' ? 1.5 : id === 'harrower' ? 1.25 : id === 'wisp' ? 0.85 : 1;
  // (Batman: black armoured sleeves and gauntlets)
  const armParts = [], leftParts = [];
  const armM = real.armM || (vsk.batman ? mat(0x1a1c20, { map: 'leather', rough: 0.45 }) : id === 'bateman' ? mat(0x30353c, { map: 'pinstripe', rough: 0.7 }) : mat(skin, { map: id === 'lamplighter' || id === 'harrower' ? 'cloth' : 'skin', rough: 0.75 }));
  const handM = real.handM || vsk.batman ? mat(0x121316, { map: 'leather', rough: 0.4 }) : id === 'lamplighter' ? mat(0x111111, { map: 'leather' }) : mat(skin, { map: 'skin', rough: 0.7 });
  armParts.push(add(arm, lathe(0.42, [[0, 0.03 * bk], [0.3, 0.04 * bk], [0.75, 0.05 * bk], [1, 0.055 * bk]]), armM, 0, -0.02, 0.03, -Math.PI / 2, 0, 0));
  armParts.push(add(arm, G.sph(0.045 * bk, 12, 10), handM, 0, -0.005, 0.0, 0, 0, 0, 1.0, 0.75, 1.15));
  for (let i = 0; i < 4; i++) armParts.push(add(arm, G.cap(0.011 * bk, 0.03), handM, -0.028 * bk + i * 0.019 * bk, 0.022, -0.012, 0, 0, Math.PI / 2, 1, 1, 1));
  armParts.push(add(arm, G.cap(0.012 * bk, 0.03), handM, 0.035 * bk, 0.015, 0.02, 0.6, 0, 0.4));
  const tip = new THREE.Object3D(), base = new THREE.Object3D();
  if (id === 'butcher') {
    add(arm, G.cyl(0.025, 0.03, 0.2), mat(0x3a2414), 0, 0.02, -0.05, Math.PI / 2, 0, 0);
    add(arm, G.box(0.025, 0.24, 0.42), mat(0x9a9da0, { metal: 0.85, rough: 0.3 }), 0, 0.1, -0.33);
    add(arm, G.box(0.027, 0.1, 0.16), mat(0x5a1410, { rough: 0.5 }), 0, 0.05, -0.42);
    tip.position.set(0, 0.2, -0.52); base.position.set(0, 0.0, -0.15);
  } else if (id === 'wisp') {
    for (let i = -1; i <= 1; i++) add(arm, G.cone(0.009, 0.16, 5), mat(0x161616), i * 0.022, 0, -0.1, -Math.PI / 2, 0, 0);
    tip.position.set(0, 0, -0.2); base.position.set(0, 0, 0);
  } else if (id === 'harrower') {
    add(arm, G.cyl(0.018, 0.022, 1.3), mat(0xd8ccae), 0, 0, -0.3, Math.PI / 2, 0, 0);
    add(arm, G.cone(0.04, 0.2, 6), mat(0xd8ccae), 0, 0, -1.04, -Math.PI / 2, 0, 0);
    tip.position.set(0, 0, -1.1); base.position.set(0, 0, -0.5);
  } else if (id === 'bateman') {
    add(arm, G.cyl(0.033, 0.032, 0.04, 10), mat(0xf4f2ee, { map: 'cloth' }), 0, -0.01, 0.03, -Math.PI / 2, 0, 0);
    const axe = cloneStatic('axe');
    if (axe) { const fist = new THREE.Group(); fist.position.set(0, 0.0, -0.01); arm.add(fist); fist.add(gripAxe(axe, new THREE.Vector3(0, Math.sin(0.3), -Math.cos(0.3)), new THREE.Vector3(0, -Math.cos(0.3), -Math.sin(0.3)), 0.1, 0.8)); }
    else {
      add(arm, G.cyl(0.018, 0.022, 0.7, 8), mat(0x6a4a2a, { map: 'wood', rough: 0.6 }), 0, 0.02, -0.25, Math.PI / 2, 0, 0);
      add(arm, G.box(0.03, 0.2, 0.15), mat(0xb8bcc0, { map: 'metal', metal: 0.85, rough: 0.25 }), 0, 0.09, -0.56);
    }
    tip.position.set(0, 0.18, -0.6); base.position.set(0, 0.02, -0.3);
  } else if (id === 'granny' && vsk.glb === 'freddy') {
    // Freddy Fazbear (1.3.3): no bat, a swipe of the paw
    tip.position.set(0, 0.02, -0.14); base.position.set(0, 0, 0.05);
  } else if (id === 'granny') {
    // her bloody baseball bat: one piece, gripped at the handle, tip raised a little
    const bat = new THREE.Group(); bat.position.set(0, 0.0, -0.02); bat.rotation.x = 0.28; arm.add(bat);
    const wood = mat(0xb08858, { map: 'wood', rough: 0.55 });
    add(bat, G.cyl(0.024, 0.02, 0.3, 10), mat(0x6a4426, { map: 'wood', rough: 0.6 }), 0, 0, -0.1, Math.PI / 2, 0, 0);
    add(bat, G.cyl(0.044, 0.026, 0.4, 12), wood, 0, 0, -0.45, Math.PI / 2, 0, 0);
    add(bat, G.cyl(0.046, 0.044, 0.2, 12), wood, 0, 0, -0.73, Math.PI / 2, 0, 0);
    add(bat, G.sph(0.046, 10, 8), wood, 0, 0, -0.83, 0, 0, 0, 1, 1, 0.6);
    { const sm = weaponBlood(new THREE.Vector3(0, 0, -0.55), new THREE.Vector3(0, 0, -0.86), 0.05); sm.material.opacity = 0.9; bat.add(sm); } // (old blood soaked in)
    tip.position.set(0, Math.sin(0.28) * 0.83, -Math.cos(0.28) * 0.83); base.position.set(0, Math.sin(0.28) * 0.25, -Math.cos(0.28) * 0.25);
  } else if (id === 'slimer') {
    // no weapon: he grabs with his slimy hands
    tip.position.set(0, 0.02, -0.12); base.position.set(0, 0, 0.05);
  } else if (id === 'foreman') {
    const steel = vsk.batman ? mat(0x1a1c20, { map: 'metal', metal: 0.85, rough: 0.3 }) : mat(0x8a8a88, { map: 'metal', metal: 0.8, rough: 0.35 });
    add(arm, G.cyl(0.014, 0.014, 0.25, 6), steel, 0, 0.03, -0.14, Math.PI / 2, 0, 0);
    add(arm, G.tor(0.13, 0.016, Math.PI * 1.35), steel, 0, 0.06, -0.38, Math.PI / 2, Math.PI, Math.PI * 0.35);
    tip.position.set(0, 0.12, -0.5); base.position.set(0, 0.02, -0.2);
  } else {
    add(arm, G.cyl(0.016, 0.018, 1.5), mat(0x3a2c1e), 0, 0, -0.4, Math.PI / 2, 0, 0);
    add(arm, G.tor(0.1, 0.014, Math.PI * 1.2), mat(0x2a2a28, { metal: 0.7 }), 0, 0.06, -1.15, 0, Math.PI / 2, 0);
    tip.position.set(0, 0.1, -1.2); base.position.set(0, 0, -0.6);
  }
  // the killer's own forearm and hand (and weapon, if the model holds one) from their model
  if (real.R) {
    for (const m of armParts) m.visible = false;
    if (real.R.weapon) { for (const o of arm.children) if (!armParts.includes(o)) o.visible = false; tip.position.copy(real.R.tip); base.position.copy(real.R.base); if (real.R.axis) g.userData.wAxis = real.R.axis.clone(); }
    arm.add(real.R.group);
  }
  arm.add(tip); arm.add(base);
  // blood smear on the business end, revealed after a hit
  // (1.6.0: a smear with drips round the end of the weapon, not a red blob)
  const bloodMesh = weaponBlood(base.position.clone().lerp(tip.position, 0.35), tip.position.clone().lerp(base.position, -0.04), id === 'granny' ? 0.05 : 0.045); bloodMesh.visible = false; if (id === 'granny') bloodMesh.scale.setScalar(1e-4); // (her bat has its blood baked in)
  arm.add(bloodMesh); g.userData.bloodMesh = bloodMesh;
  // left hand (holds the lantern for the Lamplighter)
  const left = new THREE.Group(); g.add(left);
  leftParts.push(add(left, lathe(0.4, [[0, 0.03 * bk], [0.3, 0.04 * bk], [0.75, 0.05 * bk], [1, 0.055 * bk]]), armM, 0, 0, 0.03, -Math.PI / 2, 0, 0));
  leftParts.push(add(left, G.sph(0.045 * bk, 12, 10), handM, 0, 0, 0, 0, 0, 0, 1.0, 0.7, 1.2));
  for (let i = 0; i < 4; i++) leftParts.push(add(left, G.cap(0.01 * bk, 0.045), handM, -0.026 * bk + i * 0.018 * bk, -0.005, -0.06, -Math.PI / 2 + 0.3, 0, 0));
  if (real.L) { for (const m of leftParts) m.visible = false; left.add(real.L.group); }
  if (id === 'lamplighter') {
    const lant = new THREE.Group(); lant.position.set(0, -0.12, -0.05); left.add(lant);
    add(lant, G.box(0.12, 0.16, 0.12), mat(0x1a2a1a, { transparent: true, opacity: 0.5 }), 0, 0, 0);
    add(lant, G.sph(0.04), mat(0x9fffb0, { emissive: 0x5aff7a, ei: 6 }), 0, 0, 0);
    add(lant, G.cone(0.09, 0.06, 4), mat(0x2a2a28), 0, 0.11, 0, 0, Math.PI / 4, 0);
    g.userData.lantern = lant;
  }
  if (id === 'bateman') {
    // the chainsaw rides in his left hand until he throws it
    const saw = makeChainsaw(); saw.position.set(0.0, -0.06, -0.1); saw.rotation.set(0, Math.PI, 0); saw.scale.setScalar(0.55); left.add(saw);
    g.userData.saw = saw;
  }
  g.userData = { ...g.userData, arm, left, tip, base, pose: null, id, bloodMesh, wAxis: g.userData.wAxis || null };
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.renderOrder = 5; } });
  return g;
}

// Keyframed first-person poses: [x, y, z, rx, ry, rz]
const VP = {
  idle:    [0.3, -0.36, -0.46, 0.12, 0.2, 0.05],
  windup:  [0.46, -0.06, -0.32, -0.75, 0.55, -1.0],
  strike:  [-0.28, -0.5, -0.5, 1.15, -0.7, 0.95],
  wipe:    [0.04, -0.3, -0.4, 0.15, 1.35, 1.5],
  aim:     [0.34, -0.02, -0.18, -1.25, 0.0, 0.0],
  stun:    [0.18, -0.2, -0.28, -0.7, 0.2, 0.5],
  rampage: [0.36, -0.22, -0.55, -0.35, 0.1, -0.3],
  carry:   [0.32, -0.4, -0.44, 0.25, 0.25, 0.1],
  act:     [0.2, -0.5, -0.5, 0.6, 0.1, 0.2],
  tele:    [0.25, -0.55, -0.4, 0.4, 0.3, 0.3],
};
const LP = { saw: [-0.4, -0.38, -0.6, 0.35, -0.35, 0.2], sawAim: [-0.34, -0.3, -0.8, 0.15, 0.45, -0.15], idle: [-0.34, -0.44, -0.5, 0.2, -0.1, 0], carry: [-0.3, -0.25, -0.42, -0.4, -0.2, 0.3], wipe: [-0.12, -0.3, -0.38, 0.4, -0.6, 0], stun: [-0.18, -0.2, -0.28, -0.7, -0.2, -0.5], act: [-0.2, -0.5, -0.5, 0.6, -0.1, -0.2], lantern: [-0.3, -0.2, -0.52, 0.1, 0.15, 0], tele: [-0.1, -0.15, -0.45, -0.6, 0, 0] };
const mixP = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
// 1.6.0: real swings for the weapon killers (Granny's bat, Grandpa's shotgun). Each key = where the hand is and which way the
// weapon points (camera space: x right, y up, -z ahead) + which way its 'up' faces; the arm is turned so the weapon's own
// axis (base -> tip, measured from the model) lands on that direction, and keys are blended with slerp, so the weapon sweeps
// through a real arc instead of tumbling through mixed euler angles.
const nv = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
const SWING = {
  granny: {
    windup: { p: [0.44, -0.1, -0.3], d: nv(0.3, 0.85, 0.42), u: nv(-1, 0.2, 0) },        // bat cocked over the right shoulder
    impact: { p: [0.08, -0.3, -0.5], d: nv(-0.62, 0.12, -0.78), u: nv(0, 1, -0.1) },     // through the middle of the screen
    follow: { p: [-0.16, -0.42, -0.46], d: nv(-0.78, -0.42, -0.2) },                  // low on the left
  },
  grandpa: {
    // a rifle-butt strike: the gun flat across the screen, stock driven forward-left, barrel out to the right
    windup: { p: [0.32, -0.27, -0.5], d: nv(0.9, 0.22, 0.38) },
    impact: { p: [-0.04, -0.2, -0.56], d: nv(0.78, 0.12, 0.62) },
    follow: { p: [-0.12, -0.3, -0.5], d: nv(0.85, -0.05, 0.52) },
    // aiming: the hand low on the right, the barrel angled in so the muzzle sits in the middle of the screen
    aim: { p: [0.1, -0.3, -0.5], d: nv(-0.13, 0.25, -1), roll: 1.57 },
  },
};
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function basisQ(d, up, out) { const z = d.clone(), y = up.clone().sub(z.clone().multiplyScalar(up.dot(z))).normalize(), x = new THREE.Vector3().crossVectors(y, z); return out.setFromRotationMatrix(_m1.makeBasis(x, y, z)); }
function swingSetup(u) {
  if (u.sw !== undefined) return u.sw;
  const S = SWING[u.id]; if (!S) return (u.sw = null);
  const ld = (u.wAxis && u.id === 'grandpa' ? u.wAxis.clone() : u.tip.position.clone().sub(u.base.position)); if (ld.lengthSq() < 1e-6) return (u.sw = null); ld.normalize(); // (Grandpa: his barrel's own axis)
  // the roll: the forearm always runs from the hand back to the shoulder (off-screen, bottom right), as in the idle pose
  const SH = new THREE.Vector3(0.34, -0.8, 0.2);
  const qi = new THREE.Quaternion().setFromEuler(_e.set(VP.idle[3], VP.idle[4], VP.idle[5]));
  const lu = SH.clone().sub(new THREE.Vector3(VP.idle[0], VP.idle[1], VP.idle[2])).normalize().applyQuaternion(qi.clone().invert());
  const lq = basisQ(ld, lu, new THREE.Quaternion()).invert(); // local -> canonical
  const key = k => {
    const hand = new THREE.Vector3(...(k.p || k.base)), q = basisQ(k.d, SH.clone().sub(hand).normalize(), new THREE.Quaternion()).multiply(lq);
    if (k.roll) q.premultiply(new THREE.Quaternion().setFromAxisAngle(k.d, k.roll)); // (a twist about the weapon's own axis)
    return { p: k.base ? hand.clone().sub(u.base.position.clone().applyQuaternion(q)) : hand, q };
  };
  const K = { idle: { p: new THREE.Vector3(VP.idle[0], VP.idle[1], VP.idle[2]), q: qi } };
  for (const n of Object.keys(S)) K[n] = key(S[n]);
  return (u.sw = K);
}
const ease = t => t * t * (3 - 2 * t), easeIn = t => t * t, easeOut = t => 1 - (1 - t) * (1 - t);
function blendKey(a, b, k, out) { out.p.copy(a.p).lerp(b.p, k); out.q.copy(a.q).slerp(b.q, k); return out; }
// s: { atk, atkF, atkHit, recF, aim, stun, rampage, carry, act, moving, speed, t, tele }
export function animateView(v, s, dt) {
  const u = v.userData;
  const K = !s.stun && !s.tele && !s.carry && !s.act ? swingSetup(u) : null;
  if (K && (s.atk === 1 || s.atk === 2 || (s.aim && K.aim))) {
    const cur = u.swCur ||= { p: new THREE.Vector3(), q: new THREE.Quaternion() };
    let tk = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, k = 18;
    if (s.atk === 1) {
      const f = s.atkF || 0;
      if (f < 0.24) blendKey(K.idle, K.windup, ease(f / 0.24), tk);
      else if (f < 0.42) blendKey(K.windup, K.impact, easeIn((f - 0.24) / 0.18), tk);
      else blendKey(K.impact, K.follow, easeOut(Math.min(1, (f - 0.42) / 0.2)), tk);
      k = 60;
    } else if (s.atk === 2 && s.atkHit) { blendKey(K.impact, K.follow, 0.6, tk); k = 10; }
    else if (s.atk === 2) { blendKey(K.follow, K.idle, ease(Math.min(1, (s.recF || 0) * 1.3)), tk); k = 14; }
    else { tk.p.copy(K.aim.p); tk.q.copy(K.aim.q); k = 16; }
    if (!u.swOn) { // coming from the euler poses: start from where the arm is now
      cur.p.copy(u.arm.position); cur.q.copy(u.arm.quaternion); u.swOn = true;
    }
    const kk = 1 - Math.exp(-dt * k);
    cur.p.lerp(tk.p, kk); cur.q.slerp(tk.q, kk);
    if (s.aim && !s.atk) { cur.p.y += Math.sin(s.t * 1.3) * 0.002; } // (a steady hold)
    u.arm.position.copy(cur.p); u.arm.quaternion.copy(cur.q);
    // keep the euler pose in step so leaving the swing doesn't jump
    _e.setFromQuaternion(cur.q); u.pose = [cur.p.x, cur.p.y, cur.p.z, _e.x, _e.y, _e.z];
    u.left.visible = false;
    return;
  }
  u.swOn = false;
  let target, k = 14;
  if (s.stun) target = VP.stun;
  else if (s.tele) target = VP.tele;
  else if (s.atk === 1) {
    const f = s.atkF || 0;
    if (f < 0.22) { target = mixP(VP.idle, VP.windup, f / 0.22); k = 40; }
    else { const e = Math.min(1, (f - 0.22) / 0.35); target = mixP(VP.windup, VP.strike, 1 - (1 - e) * (1 - e)); k = 45; }
  } else if (s.atk === 2 && s.atkHit) { target = VP.wipe; k = 8; }
  else if (s.atk === 2) { target = mixP(VP.strike, VP.idle, Math.min(1, (s.recF || 0) * 1.3)); k = 10; }
  else if (s.aim) target = VP.aim;
  else if (s.rampage) target = VP.rampage;
  else if (s.act) target = VP.act;
  else if (s.carry) target = VP.carry;
  else target = VP.idle;
  target = target.slice();
  // walk bob + idle sway
  const bob = Math.min(1, (s.speed || 0) / 4);
  target[0] += Math.sin(s.t * 4.5) * 0.012 * bob; target[1] += Math.abs(Math.sin(s.t * 4.5)) * 0.018 * bob + Math.sin(s.t * 1.3) * 0.004;
  if (s.atk === 2 && s.atkHit) { target[0] += Math.sin(s.t * 7) * 0.05; target[5] += Math.sin(s.t * 7) * 0.08; }
  if (s.act) { target[1] += Math.sin(s.t * 8) * 0.03; }
  const cur = u.pose || target;
  const kk = 1 - Math.exp(-dt * k);
  u.pose = mixP(cur, target, kk);
  u.arm.position.set(u.pose[0], u.pose[1], u.pose[2]); u.arm.rotation.set(u.pose[3], u.pose[4], u.pose[5]);
  let lt = s.stun ? LP.stun : s.tele ? LP.tele : (s.atk === 2 && s.atkHit) ? LP.wipe : s.act ? LP.act : s.carry ? LP.carry : u.id === 'lamplighter' ? LP.lantern : u.saw && s.saw ? (s.aim ? LP.sawAim : LP.saw) : LP.idle;
  lt = lt.slice(); lt[1] += Math.abs(Math.sin(s.t * 4.5 + 1)) * 0.015 * bob;
  if (s.atk === 2 && s.atkHit) lt[0] += Math.sin(s.t * 7) * 0.06;
  u.lpose = mixP(u.lpose || lt, lt, 1 - Math.exp(-dt * 12));
  u.left.position.set(u.lpose[0], u.lpose[1], u.lpose[2]); u.left.rotation.set(u.lpose[3], u.lpose[4], u.lpose[5]);
  u.left.visible = u.id === 'lamplighter' || (u.saw && s.saw) || s.carry || s.act || s.stun || (s.atk === 2 && s.atkHit) || s.tele;
  if (u.saw) { u.saw.visible = !!s.saw && !s.carry; if (s.aim) u.saw.rotation.z = Math.sin(s.t * 60) * 0.02; }
  if (u.lantern) u.lantern.rotation.z = Math.sin(s.t * 3) * 0.15;
}

export function makeLantern() {
  const g = new THREE.Group();
  const iron = mat(0x22221f, { metal: 0.7, rough: 0.5 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); g.add(me); return me; };
  add(G.cyl(0.03, 0.05, 1.7, 6), mat(0x3a2c1e), 0, 0.85, 0);
  add(G.box(0.4, 0.03, 0.03), iron, 0.18, 1.68, 0);
  add(G.box(0.16, 0.22, 0.16), mat(0x1a2a1a, { transparent: true, opacity: 0.5 }), 0.34, 1.45, 0);
  const core = add(G.sph(0.06), mat(0xb0ffc0, { emissive: 0x5aff7a, ei: 6 }), 0.34, 1.45, 0);
  add(G.cone(0.12, 0.08, 4), iron, 0.34, 1.6, 0, 0, Math.PI / 4, 0);
  const ring = add(G.tor(0.5, 0.02), new THREE.MeshBasicMaterial({ color: 0x3aff6a, transparent: true, opacity: 0.35 }), 0, 0.03, 0, Math.PI / 2, 0, 0);
  g.userData = { core, ring };
  return g;
}

// ---------- props ----------
let STRIPES = null;
export function makeGenerator() {
  // 1.6.0: a proper old generator: painted engine block on a skid frame, cooling fins, a fuel tank, a bent exhaust, a control
  // panel with dials, hazard stripes and a cable up to a caged work-lamp mast (pistons, bulbs, body and aura stay the same)
  const g = new THREE.Group();
  const paint = mat(0x7a2c1a, { map: 'metal', metal: 0.35, rough: 0.55 }), paint2 = mat(0x5a2014, { map: 'metal', metal: 0.4, rough: 0.6 });
  const steel = mat(0x2a2826, { map: 'metal', metal: 0.7, rough: 0.45 }), chrome = mat(0x9a9890, { metal: 0.9, rough: 0.25 });
  const tankM = mat(0x8a6a24, { map: 'metal', metal: 0.4, rough: 0.5 }), rubber = mat(0x141312, { rough: 0.8 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, par = g) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = true; me.receiveShadow = true; par.add(me); return me; };
  // 2.0: a scanned petrol generator; the cylinder head on top, the pistons and the lamp mast are ours (they show how far along it is)
  const scanned = propsReady() && prop('generator'); let body;
  if (scanned) { scanned.scale.setScalar(1.58); scanned.position.set(0, 0.01, 0); g.add(scanned); body = scanned.children[0]; const rm = propMat('drum') || steel; add(G.box(0.74, 0.1, 0.2), rm, -0.04, 0.93, 0.16); }
  else {
  // skid frame
  for (const z of [-0.4, 0.4]) add(G.box(1.4, 0.08, 0.1), steel, 0, 0.04, z);
  for (const x of [-0.55, 0, 0.55]) add(G.box(0.08, 0.06, 0.9), steel, x, 0.1, 0);
  // engine block + crankcase
  body = add(G.box(1.0, 0.62, 0.72), paint, 0.02, 0.45, 0);
  add(G.box(1.04, 0.08, 0.76), paint2, 0.02, 0.78, 0);                 // top lip
  add(G.box(0.3, 0.42, 0.62), steel, -0.62, 0.36, 0);                  // alternator housing
  add(G.cyl(0.24, 0.24, 0.12, 14), steel, -0.8, 0.38, 0, 0, 0, Math.PI / 2);
  for (let i = 0; i < 7; i++) add(G.box(0.025, 0.5, 0.66), paint2, 0.56 + i * 0.035, 0.45, 0);   // cooling fins
  // fuel tank on top, toward the back
  const tank = add(G.cap(0.15, 0.62), tankM, 0.05, 0.98, -0.18, 0, 0, Math.PI / 2);
  add(G.cyl(0.04, 0.04, 0.06, 8), steel, 0.25, 1.15, -0.18);           // filler cap
  // exhaust: up from the side, bent over
  add(G.cyl(0.045, 0.045, 0.5, 8), steel, 0.48, 1.0, 0.28);
  add(G.tor(0.09, 0.045, Math.PI / 2), steel, 0.57, 1.25, 0.28, 0, 0, 0);
  add(G.cyl(0.05, 0.04, 0.16, 8), rubber, 0.66, 1.25 - 0.09 + 0.0, 0.28, 0, 0, Math.PI / 2);
  // control panel with two dials and a switch
  const panel = add(G.box(0.36, 0.26, 0.04), steel, -0.12, 0.52, 0.38);
  for (const dx of [-0.08, 0.06]) {
    add(G.cyl(0.05, 0.05, 0.015, 14), mat(0xe8e2cc, { rough: 0.4, emissive: 0x302810, ei: 0.4 }), -0.12 + dx, 0.56, 0.405, Math.PI / 2, 0, 0);
    add(G.box(0.006, 0.04, 0.004), mat(0xb3201e), -0.12 + dx, 0.57, 0.414, 0, 0, 0.6);
  }
  add(G.box(0.03, 0.06, 0.03), chrome, -0.04, 0.45, 0.415, 0.5, 0, 0);
  // hazard stripes along the front of the base
  if (!STRIPES) { const c = document.createElement('canvas'); c.width = 128; c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#d8a420'; x.fillRect(0, 0, 128, 16); x.fillStyle = '#141210'; for (let k = -16; k < 128; k += 16) { x.beginPath(); x.moveTo(k, 16); x.lineTo(k + 8, 0); x.lineTo(k + 16, 0); x.lineTo(k + 8, 16); x.fill(); } STRIPES = new THREE.CanvasTexture(c); STRIPES.colorSpace = THREE.SRGBColorSpace; }
  add(G.box(1.0, 0.06, 0.01), new THREE.MeshStandardMaterial({ map: STRIPES, roughness: 0.7 }), 0.02, 0.2, 0.365);
  }
  const pistons = [];
  for (let i = 0; i < 4; i++) { const p = add(G.cyl(0.065, 0.065, 0.28, 12), chrome, -0.28 + i * 0.16, 1.02, 0.16); pistons.push(p); add(G.cyl(0.085, 0.085, 0.05, 12), steel, -0.28 + i * 0.16, 0.84, 0.16); }
  // work-lamp mast: a pole, a bracket and three caged bulbs, fed by a cable from the panel
  add(G.cyl(0.03, 0.035, 1.0, 8), steel, 0.3, 1.32, 0.3);
  add(G.box(0.55, 0.03, 0.05), steel, 0.3, 1.8, 0.3);
  const bulbs = [];
  for (let i = 0; i < 3; i++) {
    const bx = 0.3 + (i - 1) * 0.17, bm = new THREE.MeshStandardMaterial({ color: 0x332a1a, emissive: 0xffb050, emissiveIntensity: 0, roughness: 0.3 });
    bulbs.push(add(G.sph(0.055, 12, 10), bm, bx, 1.72, 0.3));
    for (const ry of [0, Math.PI / 2]) add(G.tor(0.07, 0.006, Math.PI), steel, bx, 1.72, 0.3, 0, ry, Math.PI);
  }
  const cab = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.12, 0.42, 0.4), new THREE.Vector3(0.0, 0.18, 0.55), new THREE.Vector3(0.22, 0.4, 0.42), new THREE.Vector3(0.3, 0.9, 0.32)]);
  add(new THREE.TubeGeometry(cab, 20, 0.016, 6, false), rubber, 0, 0, 0);
  // the aura (seen through walls) is the generator's own outline, not a box: a merged copy of its parts
  const parts = []; g.updateMatrixWorld(true);
  g.traverse(o => { if (o.isMesh && o.geometry) { const gg = o.geometry.index ? o.geometry : null; parts.push({ geo: gg || o.geometry, matrix: o.matrix.clone() }); } });
  let auraM;
  try { auraM = new THREE.Mesh(mergeGeos(parts.filter(q => q.geo.index)), auraMat(0xffffff)); auraM.scale.setScalar(1.03); }
  catch { auraM = new THREE.Mesh(G.box(1.1, 1.0, 0.85), auraMat(0xffffff)); auraM.position.y = 0.55; }
  auraM.visible = false; auraM.renderOrder = 10; g.add(auraM);
  g.userData = { pistons, bulbs, body, aura: auraM };
  return g;
}

// A sacrificial meat hook: a rough post with an arm, a chain and a curved hook whose point sits
// right over the hook's centre (where the survivor hangs), on a blood-stained base. The Entity's
// spider legs (hidden until the struggle phase) wait coiled around it.
export const HOOK_Y = 2.02; // height of the hook's point
export function makeHook() {
  const g = new THREE.Group();
  const iron = mat(0x2e2a27, { metal: 0.75, rough: 0.5, map: 'metal' }), rust = mat(0x5a3020, { metal: 0.4, rough: 0.75, map: 'metal' });
  const wood = boards(DETAIL.lite, true, 0x8e8070);
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.scale.set(sx, sy, sz); me.castShadow = true; g.add(me); return me; };
  // 2.0.1: what somebody would really have put up in a yard: a split beam rammed into the earth, stones kicked in round it, a rusted bracket, a slaughterhouse hook
  const rustM = propMat('drum') || rust, stoneM = propMat('boulder') || mat(0x4a4642, { map: 'rock' }), bg = propGeo('boulder');
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + 0.4, q = 0.19 + (i * 37 % 5) * 0.022; if (bg) { const k = 0.085 + (i * 53 % 7) * 0.012; add(bg, stoneM, -0.57 + Math.cos(a) * q * 1.35, -0.02, Math.sin(a) * q * 1.35, 0, i * 2.3, 0, k, k * 1.25, k * 1.3); } else add(new THREE.DodecahedronGeometry(0.1), stoneM, -0.57 + Math.cos(a) * q, 0.05, Math.sin(a) * q, i, i * 2, 0); }
  const post = new THREE.Group(); post.position.set(-0.57, 0, 0); post.rotation.z = -0.035; g.add(post);
  const pm = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = me.receiveShadow = true; post.add(me); return me; };
  const beam = (w, h, d, seed) => { const b = new THREE.BoxGeometry(w, h, d, 3, Math.ceil(h / 0.12), 3), P = b.attributes.position, U = b.attributes.uv, N = b.attributes.normal; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = Math.sin(y * 9 + seed) * 0.006 + Math.sin(y * 23 + x * 40 + seed * 2) * 0.004; U.setXY(i, (Math.abs(N.getX(i)) > 0.5 ? z : x) / 0.75 + seed, y / 0.75); P.setXYZ(i, x * (1 + n * 5) + n, y, z * (1 - n * 5) + n * 0.6); } b.computeVertexNormals(); return b; };
  pm(beam(0.17, 3.05, 0.16, 1), wood, 0, 1.42, 0); pm(beam(0.13, 0.92, 0.13, 2), wood, 0.38, 2.79, 0, 0, 0, -Math.PI / 2); pm(beam(0.085, 0.72, 0.085, 3), wood, 0.25, 2.5, 0, 0, 0, -0.78);
  for (const y of [0.55, 2.62]) pm(new THREE.BoxGeometry(0.2, 0.06, 0.19), rustM, 0, y, 0); for (const [x, y] of [[0.04, 2.79], [-0.03, 2.66], [0.72, 2.79]]) for (const z of [-0.085, 0.085]) pm(new THREE.CylinderGeometry(0.017, 0.02, 0.022, 6), rustM, x, y, z, Math.PI / 2);
  pm(new THREE.BoxGeometry(0.07, 0.15, 0.155), rustM, 0.57, 2.79, 0);
  for (let i = 0; i < 6; i++) add(new THREE.TorusGeometry(0.032, 0.0085, 6, 12), rustM, 0, 2.69 - i * 0.062, 0, 0, i % 2 ? Math.PI / 2 : 0, 0, 0.8, 1.25, 1);
  { const K = [[0, 2.35, 0], [0, 2.24, 0], [0, 2.17, -0.02], [0, 2.08, -0.085], [0, 1.985, -0.07], [0, HOOK_Y - 0.03, 0.01], [0, HOOK_Y - 0.02, 0.085], [0, HOOK_Y + 0.05, 0.125], [0, HOOK_Y + 0.13, 0.13]].map(p => new THREE.Vector3(...p)), cv = new THREE.CatmullRomCurve3(K), tg = new THREE.TubeGeometry(cv, 40, 0.0175, 8, false), P = tg.attributes.position, c = new THREE.Vector3(); for (let i = 0; i <= 40; i++) { const k = i > 29 ? Math.max(0.04, 1 - (i - 29) / 11) : 1; cv.getPointAt(i / 40, c); for (let j = 0; j <= 8; j++) { const q = i * 9 + j; P.setXYZ(q, c.x + (P.getX(q) - c.x) * k, c.y + (P.getY(q) - c.y) * k, c.z + (P.getZ(q) - c.z) * k); } } tg.computeVertexNormals(); add(tg, rustM, 0, 0, 0); add(new THREE.TorusGeometry(0.03, 0.011, 6, 12), rustM, 0, 2.37, 0); }
  // glow under the hook while someone hangs from it
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x220a04, emissive: 0xff3a10, emissiveIntensity: 0, roughness: 0.6, transparent: true, opacity: 0.85, depthWrite: false });
  const ring = add(new THREE.RingGeometry(0.5, 0.78, 32), ringMat, 0, 0.13, 0, -Math.PI / 2); ring.castShadow = false;
  // the Entity's legs: four jointed, spiked claws that rise out of the ground around the hook
  const legM = mat(0x0c0806, { rough: 0.35, metal: 0.2 }), spikeM = mat(0x2a120a, { rough: 0.4 });
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    const base = new THREE.Group(); base.position.set(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05); base.rotation.y = -a + Math.PI / 2; g.add(base);
    const seg = (parent, len, r0, r1) => { const j = new THREE.Group(); parent.add(j); const m = new THREE.Mesh(G.cyl(r1, r0, len, 6), legM); m.position.y = len / 2; m.castShadow = true; j.add(m); for (let k = 0; k < 2; k++) { const sp = new THREE.Mesh(G.cone(0.025, 0.14, 4), spikeM); sp.position.set(0, len * (0.35 + k * 0.3), r0 * 0.8); sp.rotation.x = 1.0; j.add(sp); } return { j, len }; };
    const s1 = seg(base, 1.1, 0.07, 0.05), s2 = seg(s1.j, 0.9, 0.05, 0.035), s3 = seg(s2.j, 0.6, 0.035, 0.004);
    s2.j.position.y = s1.len; s3.j.position.y = s2.len;
    base.scale.setScalar(0.001); base.visible = false;
    legs.push({ base, s1: s1.j, s2: s2.j, s3: s3.j, ph: i * 1.7 });
  }
  const auraM = new THREE.Mesh(G.cyl(0.5, 0.5, 2.9, 12), auraMat(0xffffff)); auraM.position.set(-0.3, 1.45, 0); auraM.visible = false; auraM.renderOrder = 10; g.add(auraM);
  g.userData = { ring, aura: auraM, legs, legF: 0 };
  return g;
}
// legs: f = 0 (gone) .. 1 (risen, curling over the survivor), stab = 0..1 (plunging in)
export function poseHookLegs(h, f, t, stab = 0) {
  for (const L of h.userData.legs) {
    L.base.visible = f > 0.01; L.base.scale.setScalar(Math.max(0.001, f));
    const w = Math.sin(t * 1.6 + L.ph) * 0.12;
    // rise almost straight up, then arch over and point down at the survivor's chest
    L.s1.rotation.x = -0.15 + w * 0.4 - stab * 0.1;
    L.s2.rotation.x = -0.7 + w * 0.6 - stab * 0.3;
    L.s3.rotation.x = -1.0 + Math.sin(t * 2.3 + L.ph) * 0.2 - stab * 0.7;
  }
}
export const makeCage = makeHook;

export function makeBarricade(half) {
  const pivot = new THREE.Group();
  const lean = new THREE.Group(); pivot.add(lean);
  const wood = boards(DETAIL.lite, true, 0xd8d0c4), rail = boards(DETAIL.lite, false, 0xc8c0b4);
  const w = half * 2 + 0.1, h = 1.1;
  const n = Math.max(3, Math.round(w / 0.36));
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(G.box(w / n - 0.04, h, 0.06), wood);
    m.position.set((i + 0.5) * w / n, h / 2, 0); m.rotation.z = (Math.random() - 0.5) * 0.04; m.castShadow = true; lean.add(m);
  }
  for (const y of [0.25, 0.85]) { const m = new THREE.Mesh(G.box(w, 0.12, 0.05), rail); m.position.set(w / 2, y, 0.06); m.castShadow = true; lean.add(m); }
  pivot.userData = { lean, w };
  return pivot;
}

export function makeGate() {
  const g = new THREE.Group();
  const metal = mat(0x4e4a46, { map: 'metal', metal: 0.6, rough: 0.5 });
  const doors = [];
  for (const s of [-1, 1]) {
    const d = new THREE.Group();
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(G.box(0.08, 4, 0.08), metal); b.position.set(s * (0.2 + i * 0.37), 2, 0); b.castShadow = true; d.add(b); }
    for (const y of [0.4, 2, 3.7]) { const b = new THREE.Mesh(G.box(2.3, 0.12, 0.1), metal); b.position.set(s * 1.15, y, 0); b.castShadow = true; d.add(b); }
    g.add(d); doors.push(d);
  }
  const arch = new THREE.Mesh(G.box(6.4, 0.6, 1.4), mat(0x55504a, { map: 'stone' })); arch.position.y = 5.1; arch.castShadow = true; g.add(arch);
  const lights = [];
  for (let i = 0; i < 3; i++) {
    const lm = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2020, emissiveIntensity: 0 });
    const l = new THREE.Mesh(G.sph(0.14), lm); l.position.set(-0.8 + i * 0.8, 4.65, 0.72); g.add(l); lights.push(l);
  }
  const auraM = new THREE.Mesh(G.box(5, 4.5, 0.6), auraMat(0xffffff)); auraM.position.y = 2.3; auraM.visible = false; auraM.renderOrder = 10; g.add(auraM);
  g.userData = { doors, lights, aura: auraM };
  return g;
}

export function makeSwitch() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(G.box(0.6, 0.8, 0.45), mat(0x5a5650, { map: 'metal', metal: 0.5 })); box.position.y = 1.1; box.castShadow = true; g.add(box);
  const post = new THREE.Mesh(G.box(0.15, 0.75, 0.15), mat(0x2a2826)); post.position.y = 0.37; g.add(post);
  const lever = new THREE.Group(); lever.position.set(0.32, 1.1, 0); g.add(lever);
  const lm = new THREE.Mesh(G.cyl(0.025, 0.025, 0.45), mat(0x8a1010)); lm.position.y = 0.2; lever.add(lm);
  const lights = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xff2a10, emissiveIntensity: 0 });
    const l = new THREE.Mesh(G.sph(0.045), m); l.position.set(-0.15 + i * 0.15, 1.55, 0); g.add(l); lights.push(l);
  }
  g.userData = { lever, lights };
  return g;
}

export function makeSpear() {
  const g = new THREE.Group();
  const bone = mat(0xd8ccae, { rough: 0.6 });
  const s = new THREE.Mesh(G.cyl(0.02, 0.025, 1.3), bone); s.rotation.x = Math.PI / 2; g.add(s);
  const tip = new THREE.Mesh(G.cone(0.045, 0.22, 6), bone); tip.rotation.x = Math.PI / 2; tip.position.z = 0.75; g.add(tip);
  return g;
}

// ---------- geometry helpers ----------
export function boxGeo(w, h, d, tile = 2) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile);
  }
  return geo;
}

export function mergeGeos(list) {
  // list of { geo, matrix } with indexed geometries carrying position/normal/uv
  let vCount = 0, iCount = 0;
  for (const { geo } of list) { vCount += geo.attributes.position.count; iCount += geo.index ? geo.index.count : geo.attributes.position.count; }
  const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), uv = new Float32Array(vCount * 2), idx = new Uint32Array(iCount);
  const col = list.some(l => l.color || l.geo.attributes.color) ? new Float32Array(vCount * 3) : null;
  let vo = 0, io = 0;
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { geo, matrix, color } of list) {
    const p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv;
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix); pos.set([v.x, v.y, v.z], (vo + i) * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (vo + i) * 3);
      if (u) uv.set([u.getX(i), u.getY(i)], (vo + i) * 2);
      if (col) { const va = geo.attributes.color; if (va) col.set([va.getX(i), va.getY(i), va.getZ(i)], (vo + i) * 3); else { const c = color || new THREE.Color(1, 1, 1); col.set([c.r, c.g, c.b], (vo + i) * 3); } }
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) idx[io + i] = geo.index.getX(i) + vo;
    else for (let i = 0; i < p.count; i++) idx[io + i] = vo + i;
    vo += p.count; io += geo.index ? geo.index.count : p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

export function treeGeos(kind) {
  const M = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
  if (kind === 'pine') {
    const trunk = mergeGeos([{ geo: G.cyl(0.08, 0.28, 9, 7), matrix: M(0, 4.5, 0) }]);
    const leaves = [];
    for (let i = 0; i < 5; i++) {
      const r = 1.9 - i * 0.33, h = 2.4 - i * 0.2;
      leaves.push({ geo: G.cone(r, h, 9), matrix: M(0, 2.6 + i * 1.35, 0, 0, i * 0.7, 0), color: new THREE.Color().setHSL(0.3, 0.25, 0.12 + i * 0.015) });
    }
    return { trunk, leaves: mergeGeos(leaves) };
  }
  // dead tree: trunk + crooked branches
  const parts = [{ geo: G.cyl(0.1, 0.32, 7, 7), matrix: M(0, 3.5, 0) }];
  const br = [[2.4, 0.9, 0], [3.2, -0.8, 1.2], [4.2, 0.7, 2.4], [5.0, -0.6, 3.6], [5.8, 0.5, 4.8], [6.4, -0.3, 0.6]];
  for (const [y, rz, ry] of br) {
    const len = 1.4 + (7 - y) * 0.15;
    const m = new THREE.Matrix4().makeRotationY(ry).multiply(M(Math.sin(rz) * -len * 0.5, y + Math.cos(rz) * len * 0.4, 0, 0, 0, rz));
    parts.push({ geo: G.cyl(0.025, 0.08, len, 5), matrix: m });
    const m2 = new THREE.Matrix4().makeRotationY(ry).multiply(M(Math.sin(rz) * -len * 1.05, y + Math.cos(rz) * len * 0.85, 0.1, 0.4, 0, rz * 1.6));
    parts.push({ geo: G.cyl(0.012, 0.03, len * 0.6, 4), matrix: m2 });
  }
  return { trunk: mergeGeos(parts), leaves: null };
}

// Pine with drooping, jagged branch skirts (much more natural than stacked cones)
export function pineGeo(seed) {
  let a = seed * 9301 + 49297; const rnd = () => { a = (a * 9301 + 49297) % 233280; return a / 233280; };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
  const trunk = mergeGeos([{ geo: new THREE.CylinderGeometry(0.07, 0.3, 9.5, 8), matrix: M(0, 4.75, 0) }]);
  const layers = [], n = 7;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), r = 2.3 - f * 1.75 + rnd() * 0.25, h = 2.1 - f * 0.7;
    const g = new THREE.ConeGeometry(r, h, 18, 2);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k), x = p.getX(k), z = p.getZ(k), rad = Math.hypot(x, z);
      if (rad < 1e-4) continue;
      const ang = Math.atan2(z, x), tip = (Math.round(ang / (Math.PI * 2) * 18) % 2 === 0) ? 1 : 0.62;
      const bottom = y < -h / 2 + 1e-3;
      const sc = bottom ? tip * (0.9 + rnd() * 0.2) : 1 + (rnd() - 0.5) * 0.15;
      p.setXYZ(k, x * sc, y - (bottom ? (tip === 1 ? h * 0.22 : -h * 0.05) : 0), z * sc);
    }
    g.computeVertexNormals();
    const shade = 0.75 + f * 0.35 + rnd() * 0.1;
    layers.push({ geo: g, matrix: M(0, 2.2 + i * 1.08, 0, (rnd() - 0.5) * 0.12, rnd() * 6, (rnd() - 0.5) * 0.12), color: new THREE.Color(0.085 * shade, 0.105 * shade, 0.05 * shade) });
  }
  return { trunk, leaves: mergeGeos(layers) };
}
// realistic pine: a trunk and ~80 drooping fir fronds (alpha cards, two crossed planes each),
// with normals bent outward from the crown so the tree lights softly like real foliage
export function pineCards(seed, snow = false, light = false) { // (light: phones, a tenth of the triangles)
  let a = seed * 9301 + 49297; const rnd = () => { a = (a * 9301 + 49297) % 233280; return a / 233280; };
  const trunk = mergeGeos([{ geo: new THREE.CylinderGeometry(0.06, 0.32, 10, light ? 6 : 10, light ? 1 : 4), matrix: new THREE.Matrix4().makeTranslation(0, 5, 0) }]);
  const parts = [], whorls = light ? 10 : 15, top = 10.4, bottom = light ? 2.5 : 1.7;
  const e = new THREE.Euler(), qq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  for (let w = 0; w < whorls; w++) {
    const f = w / (whorls - 1), y = bottom + f * (top - bottom - 0.4) + (rnd() - 0.5) * 0.25;
    const L = 0.45 + 2.5 * Math.pow(1 - f, 0.95) + rnd() * 0.3, n = light ? (f > 0.7 ? 3 : 5) : f > 0.8 ? 4 : 6, ph = rnd() * 6.28;
    for (let b = 0; b < n; b++) {
      const yaw = ph + b / n * Math.PI * 2 + (rnd() - 0.5) * 0.5, pitch = -(0.12 + f * 0.1 + rnd() * 0.18), droop = 0.18 + rnd() * 0.16;
      for (const roll of light ? [0.25] : [0, 1.15 + rnd() * 0.3]) {
        const g = new THREE.PlaneGeometry(L * (light ? 1.12 : 1), (L * 0.5 + 0.25) * (light ? 1.5 : 1), light ? 2 : 4, 1); g.translate(L / 2, 0, 0); g.rotateX(-Math.PI / 2 + roll);
        const p = g.attributes.position;
        for (let k = 0; k < p.count; k++) { const t = p.getX(k) / L; p.setY(k, p.getY(k) - droop * t * t * L); }
        e.set(0, yaw, pitch, 'YZX'); qq.setFromEuler(e);
        parts.push({ geo: g, matrix: new THREE.Matrix4().compose(new THREE.Vector3(0, y, 0), qq, one) });
      }
    }
  }
  // a few short fronds capping the tip
  for (let i = 0; i < 4; i++) { const g = new THREE.PlaneGeometry(0.9, 0.4); g.translate(0.45, 0, 0); g.rotateZ(1.1); parts.push({ geo: g, matrix: new THREE.Matrix4().makeRotationY(i * 1.57).setPosition(0, top - 0.6, 0) }); }
  const leaves = mergeGeos(parts);
  const p = leaves.attributes.position, nrm = leaves.attributes.normal, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  const mid = 4.8, snowC = new THREE.Color(0.86, 0.9, 0.96), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    v.set(x, (y - mid) * 0.45 + 0.9, z).normalize(); nrm.setXYZ(i, v.x, v.y, v.z);
    const crown = (y - bottom) / (top - bottom), inner = Math.min(1, r / (0.5 + 2.6 * (1 - crown)));
    const k = (0.45 + 0.55 * inner) * (0.72 + 0.4 * crown);
    c.setRGB(k, k * (0.98 + rnd() * 0.06), k * 0.95);
    if (snow) c.lerp(snowC, Math.max(0, Math.min(1, inner * 1.2 - 0.25)) * 0.75);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  leaves.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return { trunk, leaves };
}
// 1.9.0: a shrub: fronds fanned out of the ground (the pines' needle cards), dark inside, snow or age on the tips
export function bushGeo(seed, snow = false, dead = false) {
  let q = seed * 7919 + 13; const rr = () => { q = (q * 9301 + 49297) % 233280; return q / 233280; };
  const parts = [], n = DETAIL.lite ? 9 : 20, e = new THREE.Euler(), qq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) {
    const L = 0.55 + rr() * 0.5, g = new THREE.PlaneGeometry(L, L * 0.55, 2, 1); g.translate(L / 2, 0, 0); g.rotateX(rr() * 3.14);
    const P = g.attributes.position; for (let k = 0; k < P.count; k++) { const t = P.getX(k) / L; P.setY(k, P.getY(k) - t * t * 0.16); }
    e.set(0, i / n * 12.566 + rr() * 0.6, 0.25 + rr() * 1.05, 'YZX'); qq.setFromEuler(e); parts.push({ geo: g, matrix: new THREE.Matrix4().compose(new THREE.Vector3((rr() - 0.5) * 0.3, 0.02, (rr() - 0.5) * 0.3), qq, one) });
  }
  const g = mergeGeos(parts), P = g.attributes.position, N = g.attributes.normal, C = new Float32Array(P.count * 3), v = new THREE.Vector3(), c = new THREE.Color(), sn = new THREE.Color(0.8, 0.85, 0.92);
  for (let i = 0; i < P.count; i++) { v.set(P.getX(i), P.getY(i) + 0.25, P.getZ(i)); const k = Math.min(1, v.length() / 0.95); v.normalize(); N.setXYZ(i, v.x, v.y, v.z); dead ? c.setRGB(0.75, 0.6, 0.42) : c.setRGB(0.8, 0.86, 0.72); c.multiplyScalar(0.3 + 0.8 * k); if (snow) c.lerp(sn, Math.max(0, k - 0.45) * 1.3 * Math.max(0, v.y)); C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
}

// 1.9.0: boulders: a finely divided ball pushed about by a few octaves of noise and cut by flat faces, welded so it shades smoothly
export function rockGeo(seed) {
  const n = DETAIL.lite ? 14 : 26, geo = new THREE.SphereGeometry(1, n, Math.round(n * 0.7)), P = geo.attributes.position, UV = geo.attributes.uv, v = new THREE.Vector3(), pl = [];
  let q = seed * 9301 + 49297; const rr = () => { q = (q * 9301 + 49297) % 233280; return q / 233280; };
  for (let i = 0; i < 9; i++) { const a = rr() * 6.283, y = rr() * 1.6 - 0.6; pl.push([new THREE.Vector3(Math.cos(a), y, Math.sin(a)).normalize(), 0.72 + rr() * 0.2]); }
  const f = (x, y, z) => Math.sin(x * 2.1 + seed) * Math.sin(y * 2.7 + seed * 2) * Math.sin(z * 2.3 + seed * 3) * 0.16 + Math.sin(x * 5.3 + y * 3.1 + seed) * Math.sin(z * 5.9 - y * 4.3) * 0.055 + Math.sin(x * 13 + z * 7) * Math.sin(y * 12 - x * 5) * 0.02;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize(); let r = 1 + f(v.x, v.y, v.z);
    for (const [d, h] of pl) { const c = v.dot(d); if (c > 0.05) r = Math.min(r, h / c + 0.02 * f(v.z * 3, v.x * 3, v.y * 3)); }
    P.setXYZ(i, v.x * r, v.y * r * 0.8, v.z * r); UV.setXY(i, UV.getX(i) * 3, UV.getY(i) * 1.6);
  }
  geo.computeVertexNormals();
  const N = geo.attributes.normal, w = n + 1; for (let j = 0; j < P.count / w; j++) { const a = j * w, b = a + n; v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } // (close the seam)
  return geo;
}
// snow lying on whatever faces up (rocks, cars): in the material, so any model takes it
export function snowTop(m, k = 1) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { prev && prev(sh, r);
    sh.vertexShader = 'varying vec3 vSnN; varying vec3 vSnP;\n' + sh.vertexShader.replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n vSnN = inverseTransformDirection(transformedNormal, viewMatrix); vSnP = position;');
    sh.fragmentShader = 'varying vec3 vSnN; varying vec3 vSnP;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float n = sin(vSnP.x * 9.0 + sin(vSnP.z * 7.0)) * sin(vSnP.z * 11.0 + vSnP.y * 5.0) * 0.08; float s = smoothstep(0.52, 0.74, normalize(vSnN).y + n) * ${k.toFixed(2)}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.79, 0.87), s); diffuseColor.a = max(diffuseColor.a, s); }`);
  };
  m.customProgramCacheKey = () => 'gdbd-snowtop' + k + (m.map ? 1 : 0); return m;
}
