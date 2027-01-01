// 1.7.0 gore overhaul.
//  - Blood that soaks into a survivor's clothes and skin (a shader on their own materials), with open gashes and
//    streaks running down from each wound, instead of the red ellipsoids stuck on the body.
//  - Flesh chunks that fly, bounce and stay (one instanced mesh).
//  - Blood pools, splatter, sprays and drag smears as ONE instanced mesh (it was up to 240 meshes, a draw call each),
//    on the floor the body is on (upper floors of the house too), wet and glossy, drying and fading over time.
import * as THREE from 'three';

// ---------------------------------------------------------------- wounds on the body
const N = 8; // wounds per survivor
const NOISE = `
float gH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gH(i), gH(i + vec3(1,0,0)), f.x), mix(gH(i + vec3(0,1,0)), gH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(gH(i + vec3(0,0,1)), gH(i + vec3(1,0,1)), f.x), mix(gH(i + vec3(0,1,1)), gH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// Each wound: uW = centre (rig rest space, metres) + radius; uC = gash direction + half length; uX = fresh, drip length,
// gash width, seed. Everything is computed from the rest-pose position of the surface, so the blood moves with the body.
const BODY_VS_HEAD = 'varying vec3 vGoreP; uniform mat4 uGM;\n';
// 1.9.0: a wound in layers, from the outside in: bruised skin, a torn lip, fat, muscle fibre along the cut, a wet dark hole, with
// real relief (the height field bends the normals). Blood is a film with a thickness: thin = bright and see-through, thick =
// nearly black; it soaks outward into cloth, runs down in threads that end in a bead, and throws a spray of tiny drops round it.
const BODY_FS_HEAD = `varying vec3 vGoreP;
uniform vec4 uGW[${N}]; uniform vec4 uGC[${N}]; uniform vec4 uGX[${N}]; uniform float uGAll; uniform float uGPale;
${NOISE}
float gThick, gFresh, gSoak, gH0, gCut, gLip, gBruise, gFib;
float gF(vec3 p){ return gN(p) * 0.55 + gN(p * 2.3 + 7.0) * 0.3 + gN(p * 5.1 + 3.0) * 0.15; }
float gDots(vec3 p, float s, float keep){ GWARP vec3 c = floor(p * s), f = fract(p * s) - 0.5; float h = gH(c); vec3 o = vec3(gH(c + 1.7), gH(c + 5.3), gH(c + 9.1)) - 0.5; float r = 0.05 + 0.27 * pow(gH(c + 2.9), 3.0); return h > keep ? 1.0 - smoothstep(r * 0.7, r, length(f - o * 0.45)) : 0.0; }
void goreEval(vec3 P){
  gThick = 0.0; gFresh = 0.0; gSoak = 0.0; gH0 = 0.0; gCut = 0.0; gLip = 0.0; gBruise = 0.0; gFib = 0.0;
  bool any = uGAll > 0.001; for (int i = 0; i < ${N}; i++) if (uGW[i].w > 0.0) any = true; if (!any) return;
  float n = gF(P * 21.0), fine = gN(P * 160.0);
  for (int i = 0; i < ${N}; i++) {
    vec4 W = uGW[i]; if (W.w <= 0.0) continue;
    vec3 d = P - W.xyz; float dl = length(d); if (dl > W.w * 2.6 + uGX[i].y + 0.05) continue;
    vec4 X = uGX[i]; float r = W.w * (0.55 + 0.8 * n);
    float film = 1.0 - smoothstep(r * 0.25, r, dl);                                             // where it welled up
    float soak = 1.0 - smoothstep(r * 0.8, r * 1.75, dl + (fine - 0.5) * 0.012);                 // drawn into the cloth round it
    // threads running down: columns that wander, thin out, and hold a bead at the end
    float dy = -d.y, wx = P.x + (gN(vec3(P.x * 9.0, P.y * 14.0, X.w)) - 0.5) * 0.02, wz = P.z + (gN(vec3(P.z * 9.0, P.y * 14.0, X.w + 4.0)) - 0.5) * 0.02;
    float id = gN(vec3(wx * 62.0 + X.w, 0.0, wz * 62.0 - X.w)), len = X.y * (0.35 + 0.9 * gN(vec3(floor(wx * 40.0), floor(wz * 40.0), X.w)));
    float on = step(0.0, dy) * (1.0 - smoothstep(W.w * 0.5, W.w * 1.1, length(d.xz))), taper = 0.6 + 0.16 * smoothstep(0.0, len, dy);
    float run = on * smoothstep(taper, taper + 0.12, id) * (1.0 - smoothstep(len * 0.92, len, dy)), bead = on * smoothstep(taper - 0.06, taper + 0.08, id) * smoothstep(len * 0.86, len * 0.95, dy) * (1.0 - smoothstep(len * 0.97, len * 1.02, dy));
    // cast-off specks
    float sp = (1.0 - smoothstep(W.w * 0.9, W.w * 2.5, dl)); float dots = max(gDots(P, 150.0, 1.02 - 0.5 * sp), gDots(P + 3.0, 62.0, 1.03 - 0.3 * sp)) * step(0.01, sp);
    float th = max(max(film * (0.5 + 0.7 * n), run * 0.6), max(bead * 1.15, dots * 0.5));
    gThick = max(gThick, th); gSoak = max(gSoak, soak * 0.75); gFresh = max(gFresh, max(th, soak * 0.5) * X.x);
    vec4 C = uGC[i];
    if (C.w > 0.0) {
      float t = clamp(dot(d, C.xyz), -C.w, C.w), q = abs(t) / C.w; vec3 off = d - C.xyz * t;
      float w = X.z * (1.0 - q * q * 0.92) * (0.75 + 0.55 * gN(P * 95.0 + X.w)) + 0.0006, x = length(off) / w;       // ragged edge
      float in1 = 1.0 - smoothstep(0.72, 1.0, x);
      if (in1 > gCut) { gCut = in1; gFib = gN(vec3(dot(P, C.xyz) * 26.0, off.x * 420.0 + off.z * 420.0, off.y * 420.0)); }
      gLip = max(gLip, smoothstep(0.68, 0.98, x) * (1.0 - smoothstep(1.05, 1.55, x)));
      gBruise = max(gBruise, 1.0 - smoothstep(1.0, 4.2, x));
      gH0 += -in1 * (0.0065 - 0.003 * smoothstep(0.3, 0.75, x)) * min(1.0, X.z / 0.012) + smoothstep(0.75, 1.02, x) * (1.0 - smoothstep(1.05, 1.7, x)) * 0.0032;
    }
  }
  if (uGAll > 0.0) { float k = uGAll; gThick = max(gThick, max(gDots(P, 170.0, 1.0 - k * 0.7), max(gDots(P + 11.0, 80.0, 1.0 - k * 0.45), gDots(P + 5.0, 36.0, 1.0 - k * 0.22))) * 0.62); gSoak = max(gSoak, smoothstep(0.78 - k * 0.35, 0.95 - k * 0.2, n) * 0.5); gFresh = max(gFresh, gThick * 0.8); }
  gH0 += gThick * 0.0011 + gCut * (gFib - 0.5) * 0.0022;
}
vec3 goreRelief(vec3 vp, vec3 N0, float face){ // Mikkelsen: normals from the height field
  vec3 sx = dFdx(vp), sy = dFdy(vp), r1 = cross(sy, N0), r2 = cross(N0, sx); float det = dot(sx, r1) * face; vec2 dh = vec2(dFdx(gH0), dFdy(gH0));
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); vec3 r = normalize(abs(det) * N0 - g * 1.1); return r; }
`;
const BODY_COLOR = `
  goreEval(vGoreP);
  if (uGPale > 0.0) { float L = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(L), diffuseColor.rgb, 0.45) * vec3(0.93, 0.97, 1.06), uGPale); } // the colour going out of them
  if (gThick + gSoak + gCut + gBruise > 0.001) {
    float fr = clamp(gFresh / max(0.001, max(gThick, gSoak * 0.5)), 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.42, 0.5), gBruise * 0.75);
    // soaked in: dark, the weave still there
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.24, 0.06, 0.045), vec3(0.3, 0.03, 0.03), fr) + mix(vec3(0.01, 0.002, 0.001), vec3(0.018, 0.0008, 0.0008), fr), smoothstep(0.08, 0.6, gSoak) * 0.95);
    // the film on top: light lost on the way through it and back
    vec3 through = exp(-gThick * mix(vec3(3.6, 13.0, 14.0), vec3(2.0, 15.0, 16.0), fr)), body = mix(vec3(0.085, 0.012, 0.007), vec3(0.115, 0.003, 0.003), fr) * (1.15 - 0.8 * clamp(gThick, 0.0, 1.0));
    float cov = smoothstep(0.05, 0.3, gThick); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * through + body, cov);
    // the opening
    vec3 lip = mix(vec3(0.42, 0.09, 0.075), vec3(0.6, 0.2, 0.16), gFib), fat = vec3(0.6, 0.34, 0.13) * (0.75 + 0.4 * gFib), mus = mix(vec3(0.17, 0.008, 0.008), vec3(0.42, 0.035, 0.028), gFib * gFib * 1.2);
    diffuseColor.rgb = mix(diffuseColor.rgb, lip, gLip * 0.85 * (1.0 - cov * 0.6));
    vec3 inside = mix(fat, mus, smoothstep(0.2, 0.55, gCut)); inside = mix(inside, vec3(0.03, 0.001, 0.001), smoothstep(0.86, 1.0, gCut) * (0.55 + 0.45 * (1.0 - gFib)));
    diffuseColor.rgb = mix(diffuseColor.rgb, inside, smoothstep(0.05, 0.3, gCut));
  }
`;
const BODY_ROUGH = `
  { float fr = clamp(gFresh / max(0.001, max(gThick, gSoak * 0.5)), 0.0, 1.0); roughnessFactor = mix(roughnessFactor, mix(0.8, 0.42, fr), smoothstep(0.08, 0.6, gSoak) * 0.8); roughnessFactor = mix(roughnessFactor, mix(0.62, 0.07, fr), smoothstep(0.05, 0.3, gThick)); roughnessFactor = mix(roughnessFactor, 0.16 + 0.2 * gFib, max(gCut, gLip * 0.6)); }
`;
const BODY_NORMAL = `
  if (gThick + gCut + gLip > 0.001) normal = goreRelief(-vViewPosition, normal, faceDirection);
`;

export function bloodBody(R) {
  if (!R || !R.meshes || !R.meshes.length || R.gore) return null;
  // rest-pose joint positions, in the rig's own space (the space the merged body geometry was built in)
  R.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(R.root.matrixWorld).invert(), jp = {}, jq = {};
  for (const [k, j] of Object.entries(R.j || {})) if (j && j.isObject3D) { jp[k] = j.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv); if (R.human) jq[k] = j.getWorldQuaternion(new THREE.Quaternion()); }
  const U = {
    uGW: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uGC: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uGX: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uGAll: { value: 0 }, uGPale: { value: 0 },
    uGM: { value: R.goreM || new THREE.Matrix4() }, // (1.9.0: mesh space -> rig space at rest, for the human models)
  };
  for (const mesh of R.meshes) {
    if (!mesh.isSkinnedMesh || !mesh.material || Array.isArray(mesh.material) || !(mesh.material.isMeshStandardMaterial || (R.human && mesh.material.isMeshLambertMaterial))) continue;
    const tint = mesh.material.userData.tint, key0 = tint ? '-tint' : '', m = mesh.material = mesh.material.clone(); m.userData.tint = tint;
    m.onBeforeCompile = sh => {
      if (tint) tint(sh);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = BODY_VS_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGoreP = (uGM * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = BODY_FS_HEAD.replace('GWARP', m.isMeshStandardMaterial ? 'p += (vec3(gN(p * 90.0), gN(p * 90.0 + 5.0), gN(p * 90.0 + 11.0)) - 0.5) * 0.011;' : 'p += sin(p.yzx * 190.0) * 0.002;') + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY_COLOR)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + BODY_ROUGH)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (m.isMeshStandardMaterial ? BODY_NORMAL : ''));
    };
    m.customProgramCacheKey = () => 'gdbd-gore-body2' + key0;
  }
  const W = []; let skin = null;
  // 1.9.0: a wound sits exactly on the surface (the nearest point of the body or its clothes), or its opening is never seen
  const snap = p => {
    if (!skin) { skin = []; const v = new THREE.Vector3(), m4 = U.uGM.value; for (const m of R.meshes) { if (!m.isSkinnedMesh || !m.geometry.attributes.position) continue; if (R.human && skin.length && m.visible === false) continue; const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m4); skin.push(v.x, v.y, v.z); } } }
    let b = 0.0081, k = -1; for (let i = 0; i < skin.length; i += 3) { const d = (skin[i] - p.x) ** 2 + (skin[i + 1] - p.y) ** 2 + (skin[i + 2] - p.z) ** 2; if (d < b) { b = d; k = i; } }
    return k < 0 ? p.clone() : new THREE.Vector3(skin[k], skin[k + 1], skin[k + 2]);
  };
  const G = R.gore = {
    jp, jq, U, W,
    // add a wound at a rest-space point: r radius, cut = { dir, len, w } for an open gash
    add(at, r = 0.08, o = {}) {
      at = snap(at);
      let slot = W.length < N ? W.length : W.reduce((b, w, i) => (w.age > W[b].age ? i : b), 0);
      W[slot] = { at: at.clone(), r, r0: 0, fresh: 1, drip: 0, dripTo: o.drip ?? 0.25 + Math.random() * 0.3, cut: o.cut || null, seed: Math.random() * 50, age: 0, grow: o.grow ?? 1.4 };
      return W[slot];
    },
    heal() { for (const w of W) { w.fresh = 0; w.r *= 0.85; if (w.cut) w.cut = null; w.dripTo *= 0.6; } },
    clear() { W.length = 0; U.uGAll.value = 0; U.uGPale.value = 0; G.all = 0; },
    pale(k) { U.uGPale.value = k; }, // (dead: the blood leaves the face)
    all: 0, // whole-body soak (executions)
    update(dt) {
      for (const w of W) {
        w.age += dt;
        w.r0 = Math.min(w.r, w.r0 + dt * w.r / Math.max(0.05, w.grow * 0.5));
        w.drip = Math.min(w.dripTo, w.drip + dt * 0.035); // blood running down the clothes
        w.fresh = Math.max(0, w.fresh - dt / 140);
      }
      for (let i = 0; i < N; i++) {
        const w = W[i];
        if (!w) { U.uGW.value[i].w = 0; continue; }
        U.uGW.value[i].set(w.at.x, w.at.y, w.at.z, w.r0);
        if (w.cut) U.uGC.value[i].set(w.cut.dir.x, w.cut.dir.y, w.cut.dir.z, w.cut.len * Math.min(1, w.age * 6)); else U.uGC.value[i].w = 0;
        U.uGX.value[i].set(w.fresh, w.drip, w.cut ? w.cut.w : 0, w.seed);
      }
      U.uGAll.value = G.all;
    },
  };
  return G;
}

// 1.9.0: blood on the killer's own hands, sleeves and front; it stays for the match and builds up kill by kill. Their meshes keep
// their files' own units, so each spot is a bone's place in the bind pose, scaled to metres.
export function killerBlood(R, bones) {
  if (R.kGore !== undefined) return R.kGore; R.kGore = null;
  let M = null; for (const m of R.meshes || []) if (m.isSkinnedMesh && m.material && m.material.isMeshStandardMaterial && !m.material.transparent && bones.some(b => b && m.skeleton.bones.includes(b)) && (!M || m.geometry.attributes.position.count > M.geometry.attributes.position.count)) M = m;
  if (!M) return null; R.root.updateMatrixWorld(true);
  const b0 = bones.find(b => b && M.skeleton.bones.includes(b)), i0 = M.skeleton.bones.indexOf(b0), T = new THREE.Matrix4().copy(b0.matrixWorld).multiply(M.skeleton.boneInverses[i0]).multiply(M.bindMatrix), sc = new THREE.Vector3().setFromMatrixColumn(T, 0).length();
  const stub = { root: R.root, meshes: [M], j: {}, goreM: new THREE.Matrix4().makeScale(sc, sc, sc) }, G = bloodBody(stub); if (!G) return null;
  const inv = new THREE.Matrix4().copy(M.bindMatrix).invert();
  G.on = (bone, r, k = 1) => { const i = M.skeleton.bones.indexOf(bone); if (i < 0) return; const p = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(M.skeleton.boneInverses[i]).invert()).applyMatrix4(inv).multiplyScalar(sc); G.add(p, r, { drip: 0.001, grow: 0.3 }).fresh = k; };
  return (R.kGore = G);
}
// a point on the torso facing direction `a` (rig space: +z is the front), at height h (0 waist .. 1 shoulders)
export function torsoPoint(G, a, h) {
  const s = G.jp.spine || new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3(s.x + Math.sin(a) * 0.165, s.y + 0.04 + h * 0.46, s.z + Math.cos(a) * 0.105);
}
// a slash across the surface at angle a: along the tangent, tilted
export function slashAt(a, tilt = (Math.random() - 0.5) * 1.6, len = 0.07 + Math.random() * 0.06, w = 0.011 + Math.random() * 0.006) {
  const t = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), dir = t.multiplyScalar(Math.cos(tilt)).add(new THREE.Vector3(0, Math.sin(tilt), 0)).normalize();
  return { dir, len, w };
}
// a hit coming from local direction a (radians, 0 = from the front): a gash and the blood round it
export function hitWound(G, a, heavy = false) {
  const aa = a + (Math.random() - 0.5) * 0.9, h = 0.15 + Math.random() * 0.7;
  return G.add(torsoPoint(G, aa, h), heavy ? 0.1 + Math.random() * 0.04 : 0.065 + Math.random() * 0.03, { cut: slashAt(aa), drip: heavy ? 0.5 : 0.3 });
}
// near a joint (bites, the hook, the trap)
export function jointWound(G, joint, off, r, o) {
  const p = (G.jp[joint] || new THREE.Vector3()).clone().add(G.jq && G.jq[joint] ? off.clone().applyQuaternion(G.jq[joint]) : off);
  return G.add(p, r, o);
}

// ---------------------------------------------------------------- flesh chunks
export class Gibs {
  constructor(scene, max = 140, onLand = null) {
    // 1.9.0: torn pieces: a smooth ball pulled flat and ragged, wet, with fibre and fat in the material
    const geo = new THREE.SphereGeometry(1, 14, 10), P = geo.attributes.position, sn = (x, y, z) => Math.sin(x * 3.1 + 1) * Math.sin(y * 3.7 + 2) * Math.sin(z * 2.9 + 3) * 0.34 + Math.sin(x * 7.3 + y * 5) * Math.sin(z * 8.1 - y * 6) * 0.17 + Math.sin(x * 15 + z * 11) * Math.sin(y * 17) * 0.07;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + sn(x, y, z); P.setXYZ(i, x * k * 0.55, y * k * 0.2, z * k * 0.4); }
    geo.computeVertexNormals();
    const gm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0 });
    gm.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vGb;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGb = position + vec3(float(gl_InstanceID) * 1.37);');
      sh.fragmentShader = 'varying vec3 vGb;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float fb = gN(vec3(vGb.x * 3.0, vGb.y * 22.0, vGb.z * 22.0)), ft = smoothstep(0.62, 0.78, gN(vGb * 2.1 + 9.0)); diffuseColor.rgb *= 0.45 + 0.85 * fb; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.13, 0.07) * (0.5 + 0.6 * fb), ft * 0.35); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.003, 0.003), smoothstep(0.45, 0.7, gN(vGb * 5.0)) * 0.6);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = 0.3 + 0.3 * fb;'); };
    this.mesh = new THREE.InstancedMesh(geo, gm, max);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.castShadow = false; this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.max = max; this.list = []; this.onLand = onLand;
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
    this.cols = [new THREE.Color(0x4a0706), new THREE.Color(0x6a120e), new THREE.Color(0x8a2a24), new THREE.Color(0x2a0303), new THREE.Color(0xc8b8a0)];
  }
  // n chunks flung from (x, y, z) mostly along (dx, dz), floor at gy
  burst(x, y, z, n, dx = 0, dz = 0, speed = 3.2, gy = 0) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const a = Math.random() * 6.283, s = speed * (0.35 + Math.random() * 0.75);
      const ci = Math.random() < 0.06 ? 4 : Math.floor(Math.random() * 4);
      this.list.push({
        x, y, z, gy,
        vx: (dx * 0.8 + Math.cos(a) * 0.55) * s, vy: (0.5 + Math.random() * 0.9) * s * 0.7, vz: (dz * 0.8 + Math.sin(a) * 0.55) * s,
        rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 18, wy: (Math.random() - 0.5) * 18,
        r: ci === 4 ? 0.012 + Math.random() * 0.012 : 0.014 + Math.pow(Math.random(), 2) * 0.045, c: this.cols[ci], t: 0, rest: false, landed: false,
      });
    }
  }
  update(dt) {
    let k = 0;
    for (let i = this.list.length - 1; i >= 0; i--) { const g = this.list[i]; g.t += dt; if (g.t > 45) this.list.splice(i, 1); }
    for (const g of this.list) {
      if (!g.rest) {
        g.vy -= 9.8 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.rx += g.wx * dt; g.ry += g.wy * dt;
        if (g.y < g.gy + g.r * 0.6) {
          g.y = g.gy + g.r * 0.6;
          if (!g.landed) { g.landed = true; if (this.onLand) this.onLand(g.x, g.z, g.gy, g.r); }
          if (Math.abs(g.vy) < 0.6) { g.rest = true; g.vx = g.vz = g.vy = 0; }
          else { g.vy *= -0.22; g.vx *= 0.45; g.vz *= 0.45; g.wx *= 0.5; g.wy *= 0.5; }
        }
      }
      const fade = g.t > 38 ? Math.max(0.01, 1 - (g.t - 38) / 7) : 1;
      this.q.setFromEuler(this.e.set(g.rx, g.ry, 0));
      this.m4.compose(this.v.set(g.x, g.y, g.z), this.q, this.s.set(g.r * fade, g.r * fade, g.r * fade));
      this.mesh.setMatrixAt(k, this.m4);
      this.mesh.instanceColor.setXYZ(k, g.c.r, g.c.g, g.c.b);
      k++;
    }
    this.mesh.count = k;
    if (k) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------- pools, splatter, sprays, smears
// cell: 0 splatter, 1 pool, 2 spray, 3 smear (the blood atlas is 2x2)
export class BloodDecals {
  constructor(scene, max, atlas, lite) {
    this.max = max; this.i = 0; this.list = [];
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    this.aCell = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    this.aDry = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); // dryness, opacity
    this.aDry.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aCell', this.aCell); geo.setAttribute('aDry', this.aDry);
    const m = lite
      ? new THREE.MeshLambertMaterial({ map: atlas, color: 0xe0d8d8, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
      : new THREE.MeshStandardMaterial({ map: atlas, normalMap: atlas.userData.normal || null, color: 0xffffff, transparent: true, depthWrite: false, roughness: 0.16, metalness: 0, envMapIntensity: 0.28, normalScale: new THREE.Vector2(0.8, 0.8), polygonOffset: true, polygonOffsetFactor: -2 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute vec2 aCell; attribute vec2 aDry; varying vec2 vDry;\n' + sh.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = vMapUv * 0.5 + aCell;\n#endif\n#ifdef USE_EMISSIVEMAP\n  vEmissiveMapUv = vEmissiveMapUv * 0.5 + aCell;\n#endif\n#ifdef USE_NORMALMAP\n  vNormalMapUv = vNormalMapUv * 0.5 + aCell;\n#endif\n  vDry = aDry;');
      sh.fragmentShader = 'varying vec2 vDry;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.55, 0.42), vDry.x);\n  diffuseColor.a *= vDry.y;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= 1.0 - vDry.x * 0.75;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.78, vDry.x);');
    };
    m.customProgramCacheKey = () => 'gdbd-decals' + (lite ? 'L' : '');
    this.mesh = new THREE.InstancedMesh(geo, m, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.receiveShadow = true; this.mesh.count = 0;
    scene.add(this.mesh);
    this.landBudget = 0;
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  add(x, z, size, cell = 0, rot = Math.random() * 6.28, y = 0) {
    const k = this.i++ % this.max;
    this.list[k] = { x, z, y: y + 0.022 + (this.i % 40) * 0.0004, rot, size, grow: cell === 1 ? 0.3 : 1, age: 0 };
    this.aCell.setXY(k, (cell % 2) * 0.5, cell < 2 ? 0.5 : 0); this.aCell.needsUpdate = true;
    this.place(k);
    this.mesh.count = Math.max(this.mesh.count, k + 1);
  }
  place(k) {
    const d = this.list[k], s = d.size * d.grow;
    this.q.setFromEuler(this.e.set(0, d.rot, 0));
    this.m4.compose(this.v.set(d.x, d.y, d.z), this.q, this.s.set(s, 1, s));
    this.mesh.setMatrixAt(k, this.m4); this.mesh.instanceMatrix.needsUpdate = true;
  }
  update(dt) {
    this.landBudget = Math.min(6, this.landBudget + dt * 30);
    let any = false;
    for (let k = 0; k < this.list.length; k++) {
      const d = this.list[k]; if (!d) continue;
      d.age += dt;
      if (d.grow < 1) { d.grow = Math.min(1, d.grow + dt * 0.22); this.place(k); } // a pool spreads
      const dry = Math.min(1, d.age / 60), op = d.age > 100 ? Math.max(0, 0.96 - (d.age - 100) / 40) : 0.96;
      this.aDry.setXY(k, dry, op); any = true;
      if (op <= 0) { this.list[k] = null; this.v.set(0, -100, 0); this.m4.compose(this.v, this.q.identity(), this.s.set(0.001, 1, 0.001)); this.mesh.setMatrixAt(k, this.m4); this.mesh.instanceMatrix.needsUpdate = true; }
    }
    if (any) this.aDry.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the splash itself
// 1.9.0: for a fifth of a second after a blow, blood is a liquid sheet, not drops: a few torn sheets thrown the way the blow
// went, stretching, thinning and breaking up (an eroding alpha), turned to face the camera. The drops and stains follow.
export class BloodSheets {
  constructor(scene, atlas, max = 48) {
    const geo = new THREE.PlaneGeometry(1, 1); this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aS', this.a);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: atlas }, light: { value: 0.55 } },
      vertexShader: 'attribute vec4 aS; varying vec2 vUv; varying vec4 vS; void main(){ vUv = uv; vS = aS; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `float sH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float sN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sH(i), sH(i + vec2(1.0, 0.0)), f.x), mix(sH(i + vec2(0.0, 1.0)), sH(i + vec2(1.0, 1.0)), f.x), f.y); }
        uniform sampler2D map; uniform float light; varying vec2 vUv; varying vec4 vS;
        void main(){ vec2 c = vec2(mod(vS.y, 2.0), vS.y < 2.0 ? 1.0 : 0.0) * 0.5; vec4 t = texture2D(map, vUv * 0.5 + c); vec4 t2 = texture2D(map, vUv * 0.5 + c + vec2(0.004, 0.004));
          float e = vS.x * 0.95, a = smoothstep(e, e + 0.22, t.a * (0.35 + 0.95 * (sN(vUv * vec2(5.0, 9.0) + vS.z) * 0.6 + sN(vUv * vec2(13.0, 22.0) - vS.z) * 0.4)) + 0.12 * (1.0 - vS.x)); if (a < 0.02) discard;
          float thick = clamp((t.a - e) * 1.4, 0.0, 1.0), rim = clamp((t2.a - t.a) * 5.0 + 0.15, 0.0, 1.0); vec3 col = mix(vec3(0.42, 0.012, 0.01), vec3(0.09, 0.001, 0.001), thick) + vec3(0.5, 0.3, 0.28) * rim * rim * 0.16; gl_FragColor = vec4(col * light, a * 0.94); }` }), max);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 3; scene.add(this.mesh); this.max = max; this.list = []; this.m4 = new THREE.Matrix4(); this.x = new THREE.Vector3(); this.y = new THREE.Vector3(); this.z = new THREE.Vector3(); this.p = new THREE.Vector3();
  }
  burst(x, y, z, dx, dy, dz, n = 4, size = 0.5) {
    for (let i = 0; i < n; i++) { if (this.list.length >= this.max) this.list.shift(); const s = 2.2 + Math.random() * 3.2, j = () => (Math.random() - 0.5) * 1.1; this.list.push({ x, y, z, vx: dx * s + j(), vy: dy * s + j() * 0.8 + 0.5, vz: dz * s + j(), t: -Math.random() * 0.03, life: 0.2 + Math.random() * 0.16, s: size * (0.55 + Math.random() * 0.8), c: Math.random() < 0.6 ? 2 : 0, r: Math.random() * 99, a: (Math.random() - 0.5) * 0.7 }); }
  }
  update(dt, cam) {
    let k = 0; this.list = this.list.filter(g => g.t < g.life);
    for (const g of this.list) { g.t += dt; if (g.t < 0) continue; g.vy -= 7 * dt; const dr = Math.exp(-dt * 2.2); g.vx *= dr; g.vz *= dr; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
      const f = g.t / g.life; this.z.setFromMatrixPosition(cam.matrixWorld).sub(this.p.set(g.x, g.y, g.z)).normalize(); this.x.set(g.vx, g.vy, g.vz).addScaledVector(this.z, -(g.vx * this.z.x + g.vy * this.z.y + g.vz * this.z.z)); if (this.x.lengthSq() < 1e-4) this.x.set(1, 0, 0); this.x.normalize(); this.y.crossVectors(this.z, this.x);
      const w = g.s * (0.35 + 1.25 * Math.sqrt(f)), h = g.s * (0.3 + 0.75 * Math.sqrt(f)); this.x.multiplyScalar(w); this.y.multiplyScalar(h); this.m4.makeBasis(this.x, this.y, this.z).setPosition(g.x + this.x.x * 0.35, g.y + this.x.y * 0.35, g.z + this.x.z * 0.35); this.mesh.setMatrixAt(k, this.m4); this.a.setXYZW(k, f, g.c, g.r, 0); k++; }
    this.mesh.count = k; if (k) { this.mesh.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true; }
  }
}
