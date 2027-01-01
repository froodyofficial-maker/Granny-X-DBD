// Client runtime: rendering, input, camera, HUD, audio. Works the same for host and remote clients.
import { prop, propsReady } from './props.js';
import { updateYard } from './yard.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { initPhoto, photosPending } from './pbr.js';
import { realistic, nightEnv } from './gfx.js';
import { KILLERS, SURVIVORS, SURV_PERKS, KILLER_PERKS, RULES, MODES, ITEMS, skinOf, HALF, SIDEKICKS, addonMods } from './config.js';
import { cupOpen } from './cup.js';
import { buildWorld, updateWorld, pointBlocked, QUALITY, qualityOf, GFXO } from './world.js';
import { chuckyReady } from './chuckyGlb.js';
import { realismReady } from './realism.js';
import { slappyReady } from './slappyGlb.js';
import { updateVice, SEAT_DROP, COLL, makeFlyingCase, makeGameDesk, loadViceModels } from './vice.js';
import { sawOffGun } from './grannyGlb.js';
import { makeCrow, loadCrow, crowReady, animateCrowPerched, animateCrowFlying, crowFlightOffset } from './crow.js';
import { grannyReady, grandpaReady, spiderMomReady, makeSpiderMom, slendrinaReady, angelineReady, nosferatuReady, childReady, makeChild, skinModelReady, fatherReady, makeTeddy } from './grannyGlb.js';
import { Sidekick, TED_LINES, TED_CAPTIONS, resetVoices } from './sidekicks.js';
import { remapCode, label as keyLabel, moveLabel } from './keybinds.js';
import { MOBILE, touchName, setTouchCtx, mobileText } from './touch.js';
// key names in the HUD: on phones and tablets, the on-screen button that does it instead
const KL = (s, id) => MOBILE ? touchName(id) : keyLabel(s, id);
const B = x => MOBILE ? touchName(x) : x;
import { bakeArm } from './fpArms.js';
import { BloodDecals, Gibs, hitWound, jointWound, torsoPoint, slashAt, BloodSheets, killerBlood } from './gore.js';
import { rigOf } from './exec.js';
import { MORI, moriShot, sm as moriSm, TRAP } from './mori.js';
import { foremanReady, batmanReady } from './foremanGlb.js';
let KB_SETTINGS = null;
const kbd = id => `<kbd>${KL(KB_SETTINGS, id).replace(/[<>&]/g, '')}</kbd>`;
import { staticReady, cloneStatic } from './glbModels.js';
import { makeSurvivor, makeKiller, animate, makeViewModel, animateView, makeSpear, makeLantern, makeChainsaw, auraMat, auraParts, AURA_T, HOOK_Y } from './models.js';
import { stepMover, startVault } from './movement.js';
import { embersOf, findInteraction, findSpace, findExecute, vaultDuration, killerOf, killersOf, nearestKiller, playerById, has, terrorRadius, dist, angDiff, fwd, actionTime } from './rules.js';
import { losBlocked, heightAt, levelOf, levelsMeet } from './map.js';
import { sound } from './audio.js';
import { updateCity, cityHideFx } from './cityworld.js';
import { driveCar } from './city.js';
import { HIDE_KINDS } from './citymap.js';
import { tex } from './textures.js';
import { icon, STATE_ICON, POWER_ICON } from './icons.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// flashlight beam: an open cone fading with distance and toward its edges (additive, cheap)
const BEAM_GEO = new THREE.CylinderGeometry(1.35, 0.035, 9, 20, 1, true).translate(0, 4.5, 0).rotateX(Math.PI / 2);
let BEAM_MAT_UV = null;
const BEAM_MAT = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
    void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying float vY; varying vec3 vN; varying vec3 vV;
    void main(){ float e = abs(dot(normalize(vN), normalize(vV))); float a = pow(1.0 - vY, 2.4) * pow(e, 2.6) * 0.055 * smoothstep(0.0, 0.03, vY); gl_FragColor = vec4(1.0, 0.93, 0.80, a); }`,
});

// proton stream: a hot orange stream wrapped round a white-blue core
const PROTON_MAT = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: BEAM_MAT.vertexShader,
  fragmentShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float a = (1.0 - vY * 0.6) * 0.75; gl_FragColor = vec4(1.0, 0.42, 0.12, a); }` });
const PROTON_CORE = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: BEAM_MAT.vertexShader,
  fragmentShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ gl_FragColor = vec4(0.7, 0.85, 1.0, (1.0 - vY * 0.5) * 0.9); }` });

const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 v = c.rgb;
      bvec3 bad = bvec3(!(v.r == v.r) || abs(v.r) > 6e4, !(v.g == v.g) || abs(v.g) > 6e4, !(v.b == v.b) || abs(v.b) > 6e4);
      if (any(bad)) v = vec3(0.0);
      gl_FragColor = vec4(clamp(v, 0.0, 48.0), 1.0); }`,
};
// moonlight shafts (realistic look): bright sky pixels around the moon are smeared toward it, so
// the light breaks through branches and over walls as visible rays
const RaysShader = {
  uniforms: { tDiffuse: { value: null }, moon: { value: new THREE.Vector2(0.5, 0.5) }, on: { value: 0 }, aspect: { value: 1.7 }, col: { value: new THREE.Color(0.55, 0.65, 0.9) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 moon; uniform float on, aspect; uniform vec3 col; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      if (on > 0.001) {
        vec2 d = moon - vUv; vec2 st = d / 32.0;
        float j = fract(sin(dot(vUv * 913.0, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 uv = vUv + st * j; float acc = 0.0, w = 1.0;
        for (int i = 0; i < 32; i++) {
          vec3 s = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;
          float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
          acc += smoothstep(0.035, 0.4, l) * w; w *= 0.97; uv += st;
        }
        float fall = exp(-length(d * vec2(aspect, 1.0)) * 1.6);
        c.rgb += col * acc / 32.0 * fall * on * 0.55;
      }
      gl_FragColor = c;
    }`,
};

// the torch's beam as a real reflector throws it: a hot middle, a soft spill and faint rings (only the light with the torch's own cone angle)
const TORCH_A = 0.5;
{ const a = 'light.color = spotLight.color * spotAttenuation;', C = THREE.ShaderChunk; if (C.lights_pars_begin.includes(a)) C.lights_pars_begin = C.lights_pars_begin.replace(a, `light.color = spotLight.color * spotAttenuation;
      if (abs(spotLight.coneCos - ${Math.cos(TORCH_A).toFixed(5)}) < 0.0002) { float q = acos(clamp(angleCos, -1.0, 1.0)) / ${TORCH_A.toFixed(2)};
        light.color *= min(1.0, 0.06 + lightDistance * 0.155) * (0.060 + 0.75 * exp(-q * q * 20.0) + 0.24 * exp(-q * q * 5.0) + 0.05 * exp(-pow((q - 0.47) * 24.0, 2.0)) + 0.035 * exp(-pow((q - 0.70) * 30.0, 2.0)) + 0.06 * exp(-pow((q - 0.9) * 22.0, 2.0))); }`); else console.warn('spot chunk changed'); }
const PostShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, red: { value: 0 }, desat: { value: 0 }, flash: { value: 0 }, vig: { value: 0.9 }, grain: { value: 0 }, pulse: { value: 0 }, real: { value: 0 }, px: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, sharp: { value: 0.4 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, red, desat, flash, vig, grain, pulse, real, sharp; uniform vec2 px; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time*7.0) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      // light sharpening (unsharp mask): crisper textures and edges after the soft bloom / AA
      vec3 blur = (texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb) * 0.25;
      c.rgb = max(c.rgb + (c.rgb - blur) * sharp, 0.0);
      if (real > 0.0) {
        // lens: faint colour fringing toward the frame edges
        vec2 ca = (vUv - 0.5) * 0.0012 * real;
        c.r = texture2D(tDiffuse, vUv + ca).r; c.b = texture2D(tDiffuse, vUv - ca).b;
        // night vision (Purkinje shift): in the dark the eye loses colour and sees blue-grey
        float lq = dot(max(c.rgb, 0.0), vec3(0.2126, 0.7152, 0.0722));
        c.rgb = mix(c.rgb, vec3(0.62, 0.72, 1.0) * lq, (1.0 - smoothstep(0.0, 0.16, lq)) * 0.5 * real);
      }
      float l = dot(max(c.rgb, 0.0), vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(c.rgb, vec3(l), desat);
      // grade (scene is still linear HDR here): slightly cool shadows, warm highlights,
      // and contrast around mid-grey that can never push a channel negative
      float lg = dot(max(c.rgb, 0.0), vec3(0.2126, 0.7152, 0.0722));
      // 1.6.0: a stronger film grade: teal-blue shadows, warm lamp-lit highlights, more contrast and a little more colour
      c.rgb = max(c.rgb, 0.0) * mix(vec3(0.90, 0.98, 1.06), vec3(1.08, 1.0, 0.88), smoothstep(0.02, 0.45, lg));
      c.rgb = pow(c.rgb / 0.18, vec3(1.16)) * 0.18;
      float ls = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); c.rgb = max(mix(vec3(ls), c.rgb, 0.96), 0.0);
      vec2 d = vUv - 0.5; float r = length(d*vec2(1.25,1.0));
      float v = smoothstep(0.85, 0.25, r*(vig + pulse*0.25));
      c.rgb *= mix(0.16, 1.0, v);
      float edge = smoothstep(0.25, 0.8, r);
      // 2.0.1: hurt = the edges close in and the colour drains (there was a red wash over everything)
      c.rgb *= 1.0 - edge * min(1.0, red * 1.25) * 0.85; c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.03, 0.98, 0.95), min(0.75, red * 0.7) * (0.35 + 0.65 * edge)); c.rgb *= 1.0 - flash * 0.55;
      c.rgb += (rnd(vUv*vec2(1920.0,1080.0)) - 0.5) * grain;
      gl_FragColor = c;
    }`,
};

// ambient occlusion for the realistic look: soft contact shadows where walls meet the ground,
// under props and in corners. Only solid surfaces feed it (no grass cards, fog, sky or particles).
class NightAO extends GTAOPass {
  constructor(scene, camera, w, h, k) { super(scene, camera, w * k, h * k); this.k = k; }
  setSize(w, h) { super.setSize(Math.max(1, Math.round(w * this.k)), Math.max(1, Math.round(h * this.k))); }
  overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse(o => {
      cache.set(o, o.visible);
      const m = o.material;
      if (o.isPoints || o.isLine || o.isSprite || (m && !Array.isArray(m) && (m.transparent || m.alphaTest > 0 || m.isShaderMaterial || m.depthWrite === false || m.side === THREE.BackSide))) o.visible = false;
    });
  }
}

// ---------- particles ----------
export class Particles {
  constructor(scene, blending, size, max = 600, texName = 'glow') {
    this.max = max; this.n = 0; this.onLand = null; this.landed = new Uint8Array(max);
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grav = new Float32Array(max);
    this.fy = new Float32Array(max); this.ground = 0; // (1.7.0: each particle lands on the floor it was spawned over)
    this.pos.fill(-1000); // (1.9.0: unused particles used to sit at the world's origin as a black dome on the ground)
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.pts = new THREE.Points(this.geo, new THREE.PointsMaterial({ size, map: tex(texName).map, vertexColors: true, transparent: true, depthWrite: false, blending, sizeAttenuation: true, alphaTest: texName === 'droplet' ? 0.3 : 0 }));
    this.pts.frustumCulled = false;
    scene.add(this.pts);
  }
  spawn(x, y, z, n, color, speed, life, grav = -9, spread = 1, up = 1) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const k = this.n < this.max ? this.n++ : Math.floor(Math.random() * this.max);
      this.pos.set([x + (Math.random() - 0.5) * 0.2 * spread, y, z + (Math.random() - 0.5) * 0.2 * spread], k * 3);
      const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.6);
      this.vel.set([Math.cos(a) * s * spread, (0.5 + Math.random()) * s * up, Math.sin(a) * s * spread], k * 3);
      this.col.set([c.r, c.g, c.b], k * 3);
      this.life[k] = this.maxLife[k] = life * (0.6 + Math.random() * 0.4); this.grav[k] = grav; this.landed[k] = 0; this.fy[k] = this.ground;
    }
  }
  // directional spray (e.g. arterial blood thrown away from the killer)
  spray(x, y, z, n, color, dx, dz, speed, life) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const k = this.n < this.max ? this.n++ : Math.floor(Math.random() * this.max);
      this.pos.set([x, y + (Math.random() - 0.5) * 0.3, z], k * 3);
      const s = speed * (0.4 + Math.random() * 0.8), sp = 0.45;
      this.vel.set([(dx + (Math.random() - 0.5) * sp) * s, (0.2 + Math.random() * 0.6) * s * 0.6, (dz + (Math.random() - 0.5) * sp) * s], k * 3);
      const v = 0.7 + Math.random() * 0.5; this.col.set([c.r * v, c.g * v, c.b * v], k * 3);
      this.life[k] = this.maxLife[k] = life * (0.6 + Math.random() * 0.4); this.grav[k] = -9.8; this.landed[k] = 0; this.fy[k] = this.ground;
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] += this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const gy = this.fy[i] + 0.02;
      if (this.pos[i * 3 + 1] < gy) { if (!this.landed[i] && this.onLand && this.grav[i] < -5) { this.landed[i] = 1; this.onLand(this.pos[i * 3], this.pos[i * 3 + 2], this.fy[i]); } this.pos[i * 3 + 1] = gy; this.vel[i * 3] *= 0.3; this.vel[i * 3 + 2] *= 0.3; this.vel[i * 3 + 1] = 0; }
      if (this.life[i] <= 0) this.pos[i * 3 + 1] = -100;
      const f = Math.max(0, this.life[i] / this.maxLife[i]);
      if (f < 0.3) { this.col[i * 3] *= 0.92; this.col[i * 3 + 1] *= 0.92; this.col[i * 3 + 2] *= 0.92; }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
}

// ---------- blood droplets: lit, glossy and stretched along their flight (same API as Particles) ----------
export class BloodDrops extends Particles {
  constructor(scene, max = 900, lite = false) {
    super(scene, THREE.NormalBlending, 0.034, max, 'droplet');
    if (lite) { this.pts.material.color.setRGB(0.42, 0.3, 0.3); this.pts.material.alphaTest = 0.12; return; } // low-end: keep the cheap point sprites
    scene.remove(this.pts);
    this.size = new Float32Array(max); for (let i = 0; i < max; i++) this.size[i] = 0.0007 + Math.pow(Math.random(), 5) * 0.0034; // (2.0.1: real drops are millimetres: a fine spray with a few heavy ones)
    const geo = new THREE.SphereGeometry(1, 7, 5);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0, envMapIntensity: 0.3 }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    scene.add(this.mesh);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0); this.s = new THREE.Vector3(); this.p = new THREE.Vector3();
  }
  update(dt) {
    super.update(dt);
    if (!this.mesh) return;
    let k = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      const r = this.size[i], vx = this.vel[i * 3], vy = this.vel[i * 3 + 1], vz = this.vel[i * 3 + 2], sp = Math.hypot(vx, vy, vz);
      const onGround = this.pos[i * 3 + 1] <= this.fy[i] + 0.021;
      this.v.set(vx, vy, vz); if (sp > 0.01) this.q.setFromUnitVectors(this.up, this.v.multiplyScalar(1 / sp)); else this.q.identity();
      // in flight: a streak; on the ground: a flattened bead
      const lf = Math.min(1, this.life[i] / (this.maxLife[i] * 0.35)); // (landed drops shrink away: the decal stays)
      if (onGround) this.s.set(r * 1.5 * lf, r * 0.2, r * 1.5 * lf); else this.s.set(r, r * (1.1 + Math.min(5, sp * 0.9)), r);
      this.p.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      this.m4.compose(this.p, onGround ? this.q.identity() : this.q, this.s);
      this.mesh.setMatrixAt(k, this.m4);
      this.mesh.instanceColor.setXYZ(k, this.col[i * 3] * 0.34, this.col[i * 3 + 1] * 0.2, this.col[i * 3 + 2] * 0.2);
      k++;
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------- scratch marks: running survivors leave glowing claw-like streaks only the killer sees ----------
class ScratchMarks {
  constructor(scene, max = 360) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.strokeStyle = '#fff'; g.lineCap = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 6;
    for (let i = 0; i < 3; i++) { // three jagged streaks, like something dragged its nails
      g.lineWidth = 5 - i; g.beginPath();
      let x = 22 + i * 30 + Math.random() * 8, y = 12 + Math.random() * 10; g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 12; y += 16 + Math.random() * 4; g.lineTo(x, y); }
      g.stroke();
    }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.55).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }), max);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 3;
    scene.add(this.mesh);
    this.max = max; this.marks = []; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.col = new THREE.Color(0xff4a1c);
  }
  add(x, z, yaw) {
    if (this.marks.length >= this.max) this.marks.shift();
    this.marks.push({ x, z, yaw, t: 0, life: 9 + Math.random() * 2, s: 0.7 + Math.random() * 0.5 });
  }
  update(dt, visible) {
    this.mesh.visible = visible;
    let k = 0;
    for (let i = this.marks.length - 1; i >= 0; i--) { const m = this.marks[i]; m.t += dt; if (m.t >= m.life) this.marks.splice(i, 1); }
    if (!visible) return;
    for (const m of this.marks) {
      const f = m.t / m.life, a = Math.min(1, m.t * 6) * (1 - f * f) * 0.95; // bright, then fading out
      this.q.setFromEuler(this.e.set(0, m.yaw, 0));
      this.m4.compose(new THREE.Vector3(m.x, 0.03, m.z), this.q, new THREE.Vector3(m.s, 1, m.s * 1.2));
      this.mesh.setMatrixAt(k, this.m4);
      this.mesh.instanceColor.setXYZ(k, this.col.r * a, this.col.g * a * (1 - f * 0.6), this.col.b * a * (1 - f));
      k++;
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}

// how a player looks to everyone else: a body possessed by Chucky still looks like its survivor
const lookRole = p => p.disguise ? 'survivor' : p.role;
// killers played over the shoulder: Chucky, and Chucky inside a survivor's body
// killers drawn from a GLB model: their first-person arms are cut from it
const GLB_KILLERS = new Set(['granny', 'grandpa', 'foreman', 'slimer']);
const FP_OPT = { slimer: { region: { sign: -1, from: 0.55, wrist: 0.72 } }, foreman: { skip: /Foreman_14/ }, granny: { pitch: -0.35 }, grandpa: { pitch: -0.35 }, angeline: { pitch: -0.35 }, nosferatu: { pitch: -0.35 } };
function fpModelReady(id, sk) {
  if (id === 'granny') return sk.grandpa ? grandpaReady() : grannyReady();
  if (id === 'grandpa') return grandpaReady();
  if (id === 'angeline') return angelineReady();
  if (id === 'nosferatu') return nosferatuReady();
  if (id === 'father') return fatherReady();
  if (id === 'foreman') return sk.batman ? batmanReady() : foremanReady();
  if (id === 'slimer') return staticReady('slimer');
  return true;
}
function killerViewParts(id, sk, sawed) {
  let R = null;
  try { R = makeKiller(id, sk); } catch (e) { return {}; }
  if (!R) return {};
  if (sawed && id === 'grandpa') try { sawOffGun(R.root); } catch (e) {} // (1.7.0: the first-person gun is sawed off too)
  const out = {};
  if (R.glb || R.staticGlb) {
    if (!GLB_KILLERS.has(id) || sk.glb === 'freddy') return {}; // (Freddy: plain fur arms, made in makeViewModel)
    const o = FP_OPT[id] || {};
    try { out.R = bakeArm(R.root, 'R', o); out.L = bakeArm(R.root, 'L', { ...o, noRigid: true, pitch: 0 }); } catch (e) { console.warn('first-person arms:', e); }
    if (!out.R) delete out.R; if (!out.L) delete out.L;
  } else if (R.j) {
    // a procedural killer: use the materials of their own forearm and hand (outfit colours included)
    const first = j => j && j.children.find(c => c.isMesh && c.material && !Array.isArray(c.material));
    const fm = first(R.j.elR), hm = first(R.j.handR);
    if (fm) out.armM = fm.material; if (hm) out.handM = hm.material;
  }
  return out;
}
const hookTries = p => (SURVIVORS[p.char] && SURVIVORS[p.char].hookEscapes) || 3;
const isTpv = p => !!p && (p.disguise || !!(KILLERS[p.char] && KILLERS[p.char].tpv));
// Chucky's pounce arc
// Spider-Man: height along a web swing (an arc up toward the strand's anchor), or perched up high
function swingLift(p) {
  const W = p.swing;
  if (W) { const f = Math.min(1, W.t / W.d), base = (W.y0 || 0) + ((W.y1 || 0) - (W.y0 || 0)) * f; return base + Math.sin(f * Math.PI) * (W.up ? 1.2 : 0.9); }
  return p.perchT > 0 ? p.perchY || 0 : 0;
}
function leapLift(p) {
  const L = p.leap; if (L) return Math.sin(Math.min(1, L.t / L.d) * Math.PI) * (L.h || 0.6);
  const f = p.hop ? Math.min(1, p.hop.t / p.hop.d) : p.hopF || 0; // Chucky's jump
  return f > 0 ? Math.sin(f * Math.PI) * 0.8 : 0;
}
// height of a killer swinging on a high chain hook: up to the hook, then a drop at the end
function pullLift(p) {
  const P = p.pull;
  if (!P || !P.h) return 0;
  const f = Math.min(1, P.t / P.d);
  if (f < 0.7) { const u = f / 0.7; return P.h * (1 - (1 - u) * (1 - u)); }
  const u = (f - 0.7) / 0.3; return P.h * (1 - u * u);
}

export class Game {
  constructor(o) {
    this.o = o;
    this.renderer = o.renderer; this.M = o.M; this.myId = o.myId; this.isHost = o.isHost; this.session = o.session; this.settings = o.settings;
    this.chars = new Map();
    this.keys = new Set();
    this.mdx = 0; this.mdy = 0;
    this.camYaw = 0; this.camPitch = 0.25;
    this.me = null; this.myTp = 0; this.lastSnap = null;
    this.eHeld = false; this.aimHeld = false;
    this.posTimer = 0; this.t = 0;
    this.skill = null; this.skillCooldown = 3;
    this.feedItems = [];
    this.markers = [];
    this.shake = 0; this.flash = 0;
    this.spectate = null;
    this.ended = false; this.endShown = false;
    this.lastWigKey = '';
    this.pred = { atk: 0, ab: 0 };
    this.spears = [];
    this.disposed = false;
  }

  start() {
    resetVoices(); KB_SETTINGS = this.settings;
    let q = qualityOf(this.settings.quality); // (1.6.0: the preset + Settings > Advanced graphics)
    initPhoto(this.renderer, this.settings.quality);
    this.W = buildWorld(this.M, this.settings.quality);
    // Blood Moon mode: a red moon, red-tinged fog and moonlight
    { const S0 = this.session.state && this.session.state(); if (S0 && S0.mode === 'bloodmoon' && !this.M.indoor) {
      const W = this.W, red = new THREE.Color(0xff3a26);
      if (W.moon) W.moon.color.set(0xff8a70);
      if (W.scene.fog) W.scene.fog.color.lerp(new THREE.Color(0x3a0806), 0.6);
      if (W.scene.background && W.scene.background.isColor) W.scene.background.lerp(new THREE.Color(0x3a0806), 0.6);
      if (W.sky && W.sky.material.uniforms) { W.sky.material.uniforms.mid.value.lerp(new THREE.Color(0x3a0a08), 0.7); W.sky.material.uniforms.bot.value.lerp(new THREE.Color(0x3a0806), 0.6); }
      if (W.sky) W.sky.traverse(o => { if (o !== W.sky && o.material && o.material.color && (o.isSprite || o.geometry && o.geometry.type === 'CircleGeometry')) o.material.color.copy(red); });
    } }
    this.scene = this.W.scene;
    this.camera = new THREE.PerspectiveCamera(this.settings.fov || 75, innerWidth / innerHeight, 0.05, q.far);
    // 1.6.0: a pixel budget: laptop screens at 150% scaling made High draw 2.25x the pixels (2560x1600 and more, with 4x MSAA)
    { const budget = { high: 3.7e6, medium: 2.4e6, low: 1.6e6, potato: 1.0e6 }[this.settings.quality] || 2.4e6, cap = Math.sqrt(budget / Math.max(1, innerWidth * innerHeight));
      if (q.pixel > cap && !q.fixedRes) q = { ...q, pixel: Math.max(0.75, +cap.toFixed(2)), minPixel: Math.min(q.minPixel, Math.max(0.7, +cap.toFixed(2) - 0.1)) }; }
    this.q = q; this.pr = q.pixel; this.ftAvg = 1 / 60; this.drT = 0; this.fpsT = 0; this.fpsN = 0;
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.sparks = new Particles(this.scene, THREE.AdditiveBlending, 0.12);
    // one shared spotlight for flashlights (kept in the scene so the light count never changes)
    if (this.settings.quality === 'medium' || this.settings.quality === 'high') {
      // 2.0.1: a real torch: the reflector's hot middle and its rings thrown on the wall (a picture in the light), and everything in the way throws a shadow
      const TL = this.torchLight = new THREE.SpotLight(0xffe6c4, 0, 34, TORCH_A, 0.12, 1.5); TL.castShadow = true; TL.shadow.mapSize.set(1024, 1024); TL.shadow.camera.near = 0.35; TL.shadow.camera.far = 30; TL.shadow.bias = -0.0006; TL.shadow.normalBias = 0.02; TL.shadow.autoUpdate = false; TL.shadow.needsUpdate = true;
      this.scene.add(this.torchLight, this.torchLight.target);
      this.torchBest = Infinity;
      this.filmLight = new THREE.SpotLight(0xffe2c4, 0, 14, 0.62, 0.8, 1.3); this.scene.add(this.filmLight, this.filmLight.target); // (1.9.0: the key light of the execution films)
      // ...and one for Angeline's Yellow Eyes, there from the start when she's in the match (see updateBeam)
      const S0 = this.session.state && this.session.state();
      if (!S0 || S0.players.some(q => q.char === 'angeline')) { this.beamLight = new THREE.SpotLight(0xffd23a, 0, KILLERS.angeline.ability.range, KILLERS.angeline.ability.cone * 1.3, 0.4, 1.2); this.scene.add(this.beamLight, this.beamLight.target); }
    }
    this.blood = new BloodDrops(this.scene, 900, this.settings.quality === 'potato' || this.settings.quality === 'low');
    const lite = this.settings.quality === 'potato' || this.settings.quality === 'low';
    this.scratches = new ScratchMarks(this.scene);
    this.decals = new BloodDecals(this.scene, { potato: 60, low: 120, medium: 260, high: 400 }[this.settings.quality] || 200, tex('bloodatlas').map, lite); // (1.7.0: one instanced mesh)
    this.blood.onLand = (x, z, y) => { if (this.decals.landBudget >= 1 && Math.random() < 0.35) { this.decals.landBudget--; this.decals.add(x, z, 0.12 + Math.random() * 0.2, 0, undefined, y); } };
    this.sheets = lite ? null : new BloodSheets(this.scene, tex('bloodatlas').map); if (this.sheets) this.sheets.mesh.material.uniforms.light.value = 0.17; // (1.9.0: the splash itself)
    this.gibs = new Gibs(this.scene, lite ? 60 : 160, (x, z, y, r) => { if (r > 0.02) this.decals.add(x, z, 0.12 + r * 5, 0, undefined, y); });
    this.smoke = new Particles(this.scene, THREE.NormalBlending, 1.4, 300, 'puff');
    // renderer + post
    const r = this.renderer;
    r.shadowMap.enabled = !!q.shadow;
    r.setPixelRatio(q.pixel);
    r.setSize(innerWidth, innerHeight);
    const real = realistic() && !!q.post;
    // realistic look: faint night-sky reflections on every lit surface
    if (realistic() && q.shadow && !this.M.indoor) { const LK = this.W.look; this.scene.environment = nightEnv(r, LK && LK.sky ? LK.sky[0] : 0x1a2436, LK && LK.fog != null ? LK.fog : 0x0c1018); }
    else if (realistic() && q.shadow) this.scene.environment = nightEnv(r, 0x2a1a14, 0x100806);
    // Settings > Advanced graphics > Reflections: 0 = none (no night-sky reflections at all), else their strength
    if (GFXO.reflect != null) { if (+GFXO.reflect <= 0) this.scene.environment = null; else this.envK = +GFXO.reflect; }
    if (q.post) {
      // multisampled render target: the post-processing chain otherwise loses anti-aliasing
      // (with a stencil buffer: the aura outlines are masked with it)
      const rt = new THREE.WebGLRenderTarget(innerWidth * r.getPixelRatio(), innerHeight * r.getPixelRatio(), { type: THREE.HalfFloatType, samples: q.fixedAA ? (q.msaa || 0) : Math.min(q.msaa || 0, r.getPixelRatio() >= 1.25 ? 2 : 4), stencilBuffer: true }); // (dense screens need less MSAA)
      this.composer = new EffectComposer(r, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      if (real && this.settings.ao) { // (1.6.0: off unless asked for: it was the grain and a big cost)
        const hi = this.settings.quality === 'high';
        this.ao = new NightAO(this.scene, this.camera, innerWidth * r.getPixelRatio(), innerHeight * r.getPixelRatio(), hi ? 0.75 : 0.5);
        this.ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: hi ? 16 : 10, distanceFallOff: 1, screenSpaceRadius: false });
        this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: hi ? 16 : 8 });
        this.ao.blendIntensity = 0.9;
        this.composer.addPass(this.ao);
      }
      // guard: one bad (NaN / infinite) pixel would otherwise be smeared by bloom into growing black squares
      this.composer.addPass(new ShaderPass(SanitizeShader));
      if (real && q.rays && !this.M.indoor) { this.rays = new ShaderPass(RaysShader); this.composer.addPass(this.rays); }
      if (q.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), q.bloomK ?? 0.4, 0.5, 0.8); this.composer.addPass(this.bloom); } // (1.6.0: softer glow by default: 0.6 was busy)
      this.post = new ShaderPass(PostShader); this.post.uniforms.real.value = real ? 1 : 0; this.post.uniforms.sharp.value = q.sharp || 0; this.composer.addPass(this.post);
      this.composer.addPass(new OutputPass());
    } else { this.composer = null; this.post = null; }
    // HUD
    this.hud = $('hud'); this.hud.classList.remove('hidden');
    $('results').classList.add('hidden');
    $('pause').classList.add('hidden');
    $('feed').innerHTML = ''; $('markers').innerHTML = '';
    this.skillCanvas = $('skill'); this.skillCtx = this.skillCanvas.getContext('2d');
    // input
    this.bind();
    // initial camera
    const S = this.session.state();
    const me = playerById(S, this.myId);
    if (me) { this.camYaw = me.yaw; this.myTp = me.tp; }
    this.role = me ? me.role : 'survivor';
    if (this.role === 'killer' && !isTpv(me)) this.setupKillerView(me);
    this.buildStaticHUD(S);
    this.onResize();
  }
  // first-person weapon and swing trail for a killer
  setupKillerView(me) {
    {
      this.buildView(me);
      // weapon swing trail (camera space)
      const N = 14;
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
      tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
      const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      tg.setIndex(idx);
      this.trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      this.trail.frustumCulled = false; this.trail.renderOrder = 6;
      this.trailPts = [];
      this.camera.add(this.trail);
    }
  }
  // the first-person arms: cut from the killer's own model (and outfit) once it has loaded
  buildView(me) {
    if (this.view) this.camera.remove(this.view);
    const sk = skinOf(me.char, me.skin), real = killerViewParts(me.char, sk, !!me.sawed);
    this.viewSawed = !!me.sawed;
    this.view = makeViewModel(me.char, sk, real);
    this.view.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.userData.op = o.material.opacity; } });
    this.camera.add(this.view);
    this.viewFaded = false;
    // a model still loading: try again when it's in
    this.viewPending = GLB_KILLERS.has(me.char) && !real.R ? me.char + ':' + me.skin : null;
    this.viewReady = fpModelReady(me.char, sk);
  }
  // Infection: a survivor who turns becomes a killer mid-match
  switchRole(me, S) {
    this.role = me.role;
    if (this.view) { this.camera.remove(this.view); this.view = null; }
    if (this.trail) { this.camera.remove(this.trail); this.trail = null; }
    this.flashHeld = false; this.aimHeld = false; this.eHeld = false; this.skill = null; this.skillCanvas.classList.add('hidden');
    if (me.role === 'killer') { if (!isTpv(me)) this.setupKillerView(me); this.camYaw = me.yaw; }
    this.buildStaticHUD(S);
  }

  // ---------------- input ----------------
  bind() {
    const c = this.renderer.domElement;
    this.h = {
      kd: e => this.onKey(e, true), ku: e => this.onKey(e, false),
      md: e => this.onMouse(e, true), mu: e => this.onMouse(e, false),
      mm: e => {
        if (document.pointerLockElement !== c) return;
        // Chrome occasionally reports a huge bogus delta while pointer-locked, which flips the view; drop those
        if (Math.abs(e.movementX) > 280 || Math.abs(e.movementY) > 280) return;
        this.mdx += e.movementX; this.mdy += e.movementY;
      },
      click: () => { if (!this.paused && !this.endShown) this.lock(); },
      plc: () => { if (document.pointerLockElement !== c && !this.endShown && !this.disposed && !this.skipPause) this.pause(true); this.skipPause = false; },
      resize: () => this.onResize(),
      ctx: e => e.preventDefault(),
      blur: () => { this.keys.clear(); },
    };
    addEventListener('keydown', this.h.kd); addEventListener('keyup', this.h.ku);
    c.addEventListener('mousedown', this.h.md); addEventListener('mouseup', this.h.mu);
    addEventListener('mousemove', this.h.mm); c.addEventListener('click', this.h.click);
    document.addEventListener('pointerlockchange', this.h.plc);
    addEventListener('resize', this.h.resize); c.addEventListener('contextmenu', this.h.ctx);
    addEventListener('blur', this.h.blur);
  }
  unbind() {
    if (!this.h) return;
    const c = this.renderer.domElement;
    removeEventListener('keydown', this.h.kd); removeEventListener('keyup', this.h.ku);
    c.removeEventListener('mousedown', this.h.md); removeEventListener('mouseup', this.h.mu);
    removeEventListener('mousemove', this.h.mm); c.removeEventListener('click', this.h.click);
    document.removeEventListener('pointerlockchange', this.h.plc);
    removeEventListener('resize', this.h.resize); c.removeEventListener('contextmenu', this.h.ctx);
    removeEventListener('blur', this.h.blur);
  }
  lock() {
    const c = this.renderer.domElement;
    if (this.touch || document.body.classList.contains('touch') || !c.requestPointerLock) return;
    // raw, unaccelerated mouse input where supported (also avoids the delta spikes); fall back silently
    try {
      const p = c.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => { try { const p2 = c.requestPointerLock(); if (p2 && p2.catch) p2.catch(() => {}); } catch {} });
    } catch { try { c.requestPointerLock(); } catch {} }
  }
  // 1.8.0 (winter): no snow falling inside a building. A ray straight up from the camera, 4 times a second, against the
  // house model; under a roof the snow fades out, outside it fades back in
  snowRoof(dt) {
    const F = this.W && this.W.fx && this.W.fx.snow; if (!F) return;
    this.roofT = (this.roofT || 0) - dt;
    if (this.roofT <= 0 && this.W.glb) {
      this.roofT = 0.25;
      const rc = this.roofRay ||= new THREE.Raycaster(), c = this.camera.position;
      rc.set(new THREE.Vector3(c.x, c.y + 0.1, c.z), new THREE.Vector3(0, 1, 0)); rc.near = 0; rc.far = 25;
      this.underRoof = rc.intersectObject(this.W.glb, true).length > 0;
    }
    F.k = (F.k ?? 1) + ((this.underRoof ? 0 : 1) - (F.k ?? 1)) * Math.min(1, dt * 3);
    F.pts.material.opacity = 0.8 * F.k; F.pts.visible = F.k > 0.02;
  }
  pause(on) {
    this.paused = on;
    $('pause').classList.toggle('hidden', !on);
    if (on) { this.keys.clear(); if (document.pointerLockElement) { this.skipPause = true; document.exitPointerLock(); } }
    else this.lock();
  }

  // translate the key through the player's keybinds, then handle it as its default key
  onKey(raw, down) {
    const code = remapCode(this.settings, raw.code);
    if (code == null) return;
    if (code !== raw.code && !(raw.target && (raw.target.tagName === 'INPUT' || raw.target.tagName === 'SELECT'))) raw.preventDefault();
    this.onKeyCode({ code, repeat: raw.repeat, target: raw.target, preventDefault: () => raw.preventDefault() }, down);
  }
  onKeyCode(e, down) {
    if (this.paused && e.code !== 'Escape') return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (['Space', 'Tab', 'KeyE', 'ShiftLeft', 'ControlLeft', 'KeyC', 'KeyQ'].includes(e.code)) e.preventDefault();
    if (e.code === 'Tab') { $('scoreboard').classList.toggle('hidden', !down); if (down) this.renderScoreboard(); return; }
    if (down && e.code === 'F9' && !e.repeat) { this.runBench(); return; } // (1.6.0: Performance test)
    if (down) {
      if (e.repeat) return;
      this.keys.add(e.code);
      sound.init();
      if (e.code === 'Escape') { if (this.endShown) return; this.pause(!this.paused); return; }
      if (e.code === 'Space') this.onSpace();
      if (e.code === 'KeyQ') this.send({ t: 'act', a: 'drop-carry' });
      if (e.code === 'KeyG' && this.mine() && this.mine().role === 'killer' && this.mine().char === 'granny') { const m = this.mine(); if (m.teleCd <= 0 && !m.tele && m.carry == null) this.creepHeld = true; else this.feed(m.tele ? 'Already creeping…' : m.carry != null ? 'Not while carrying someone.' : `Creep recharging (${Math.ceil(m.teleCd)}s)`); }
      
      if (e.code === 'KeyR' && this.mine() && this.mine().role === 'survivor' && this.mine().char === 'spiderman') {
        const m = this.mine();
        if (m.st === 'ok' && !m.act && m.webs > 0) { m.yaw = this.camYaw; this.send({ t: 'act', a: 'web', yaw: this.camYaw }); }
        else if (!(m.webs > 0)) this.feed('Out of web fluid.');
      }
      if (e.code === 'KeyR' && this.mine() && this.mine().char === 'lamplighter') this.send({ t: 'act', a: 'teleport', yaw: this.mine().yaw });
      if (e.code === 'KeyR' && this.mine() && this.mine().role === 'killer' && KILLERS[this.mine().char].ability2) this.send({ t: 'act', a: 'ability2' });
      if (e.code === 'KeyG' && this.mine() && this.mine().role === 'killer' && (this.mine().char === 'chucky' || this.mine().disguise)) this.send({ t: 'act', a: 'possess' });
      if (e.code === 'KeyV' && this.mine() && this.mine().role === 'killer' && this.mine().char === 'chucky') this.send({ t: 'act', a: 'split' });
      if (e.code === 'KeyV' && this.mine() && this.mine().role === 'killer' && this.mine().char === 'granny') {
        const m = this.mine();
        if (!this.S.spider) this.feed('Spider Mom is not here.');
        else if (m.swapCd > 0) this.feed(`Body Swap in ${Math.ceil(m.swapCd)}s`);
        else if (m.carry != null) this.feed('Not while carrying someone.');
        else { this.swapHeld = true; this.swapT = this.t; }
      }
      if (e.code === 'KeyF' && this.mine() && this.mine().role === 'survivor' && this.mine().char === 'spiderman' && this.mine().st === 'ok') {
        const m = this.mine();
        if ((m.swingCd || 0) > 0) this.feed(`Web Swing recharging (${Math.ceil(m.swingCd)}s)`);
        else this.send({ t: 'act', a: 'swing', yaw: this.camYaw, pitch: this.camPitch });
      }
      if (e.code === 'KeyF' && this.mine() && this.mine().role === 'killer') { const ex = findExecute(this.M, this.S, this.mine()); if (ex) this.send({ t: 'act', a: 'execute', id: ex.id }); }
      if ((e.code === 'KeyA' || e.code === 'KeyD') && this.mine() && this.mine().st === 'carried') {
        if (e.code !== this.lastWigKey) { this.lastWigKey = e.code; this.send({ t: 'act', a: 'wig' }); this.wigFlash = 0.15; }
      }
      if (e.code === 'KeyF' || e.code === 'Digit1') this.cycleSpectate();
      if (e.code === 'KeyB' && !e.repeat) this.toggleEmotes();
      if (this.emoteBar && !this.emoteBar.classList.contains('hidden') && /^Digit[1-4]$/.test(e.code)) { this.playEmote(+e.code.slice(5)); return; }
      if (e.code === 'KeyH' && !e.repeat) { this.settings.camSide = (this.settings.camSide ?? 1) === 1 ? -1 : 1; window.dispatchEvent(new Event('nb-cam')); this.feed(this.settings.camSide === 1 ? 'Camera: right shoulder' : 'Camera: left shoulder'); }
      if (e.code === 'KeyT') { const b = this.takeoverTarget(); if (b) this.send({ t: 'act', a: 'takeover', id: b.id }); }
    } else {
      this.keys.delete(e.code);
      if (e.code === 'KeyV' && this.swapHeld) { this.swapHeld = false; this.send({ t: 'act', a: 'bodyswap' }); }
      if (e.code === 'KeyG' && this.creepHeld) { this.creepHeld = false; const t = this.creepSel; if (t) this.send({ t: 'act', a: 'creep', kind: t.kind, id: t.id }); this.clearCreep(); }
    }
  }
  onMouse(e, down) {
    if (this.paused || this.endShown) return;
    sound.init();
    const me = this.mine();
    if (!me) return;
    if (down && !this.touch && document.pointerLockElement !== this.renderer.domElement) return; // touch screens have no pointer lock
    if (me.role === 'killer') {
      if (e.button === 0 && down) {
        if (!me.atk && me.carry == null && me.stun <= 0 && !me.act && !(me.char === 'wisp' && me.ab) && !(me.char === 'butcher' && me.ab === 1)) { this.pred.atk = this.t + 0.4; if (this.isHost) {} }
        this.send({ t: 'act', a: 'attack' });
      }
      if (e.button === 2) {
        if (me.char === 'foreman') {
          if (down && me.abCd <= 0) { this.aimHeld = true; this.sendIn(); }
          else if (!down && this.aimHeld) { this.aimHeld = false; this.send({ t: 'act', a: 'chain', yaw: me.yaw, pitch: me.pitch }); this.sendIn(); }
        } else if (me.char === 'father') {
          // Tendril Lash: hold to grow them, let go to lash (the host lashes where he is facing)
          if (down && me.abCd <= 0) { this.aimHeld = true; this.sendIn(); }
          else if (!down && this.aimHeld) { this.aimHeld = false; this.sendIn(); }
        } else if (me.char === 'chucky' || me.char === 'nosferatu') {
          if (down && me.abCd <= 0 && !me.leap) { this.aimHeld = true; this.sendIn(); }
          else if (!down && this.aimHeld) { this.aimHeld = false; this.send({ t: 'act', a: 'pounce', yaw: me.yaw }); this.sendIn(); }
        } else if (me.char === 'bateman') {
          if (down && me.abCd <= 0 && me.ammo > 0) { this.aimHeld = true; this.sendIn(); }
          else if (!down && this.aimHeld) { this.aimHeld = false; this.send({ t: 'act', a: 'sawthrow', yaw: me.yaw, pitch: me.pitch }); this.sendIn(); }
        } else if (me.char === 'granny' || me.char === 'grandpa') {
          if (down && me.abCd <= 0 && !me.dash && !me.tele && me.carry == null) { this.aimHeld = true; this.sendIn(); }
          else if (!down && this.aimHeld) { this.aimHeld = false; this.send({ t: 'act', a: 'rush', yaw: me.yaw }); this.sendIn(); }
        } else if (me.char === 'angeline') {
          // Yellow Eyes: on while held
          if (down && me.abCd <= 0 && me.carry == null) { this.aimHeld = true; this.sendIn(); }
          else if (!down && this.aimHeld) { this.aimHeld = false; this.sendIn(); }
        } else if (me.char === 'slendrina') {
          if (down && me.abCd <= 0 && !me.tele && me.carry == null) { this.aimHeld = true; this.sendIn(); }
          else if (!down && this.aimHeld) { this.aimHeld = false; const t = this.hauntTarget(me); this.send({ t: 'act', a: 'haunt', x: +t.x.toFixed(2), z: +t.z.toFixed(2) }); this.sendIn(); }
        } else if (me.char === 'harrower') {
          if (down && me.abCd <= 0 && me.ammo > 0) { this.aimHeld = true; this.sendIn(); }
          else if (!down && this.aimHeld) { this.aimHeld = false; this.send({ t: 'act', a: 'throw', yaw: me.yaw, pitch: me.pitch }); this.sendIn(); }
        } else if (down) {
          if (me.char === 'butcher' && !me.ab && me.abCd <= 0 && me.charges > 0 && !me.atk && me.carry == null) this.pred.ab = this.t + 0.4;
          this.send({ t: 'act', a: 'ability' });
        }
      }
    } else if (e.button === 2 && me.item === 'pepper') {
      // Pepper Spray: click to spray where you're looking
      if (down && me.st === 'ok' && !me.act && me.pepper > 0) { me.yaw = this.camYaw; this.send({ t: 'act', a: 'pepper', yaw: this.camYaw }); }
      else if (down && me.st === 'ok' && !(me.pepper > 0)) this.feed('Your Pepper Spray is empty.');
    } else if (e.button === 2 && me.item === 'gtaps') {
      // GTA VI (PlayStation): click to throw it where you're looking
      if (down && me.st === 'ok' && !me.act && me.gtaps > 0 && !(me.psCd > 0)) { me.yaw = this.camYaw; this.send({ t: 'act', a: 'gtaps', yaw: this.camYaw, pitch: -this.camPitch + 0.25 }); }
      else if (down && me.st === 'ok' && !(me.gtaps > 0)) this.feed('No GTA VI left to throw.');
    } else if (e.button === 2 && me.item === 'teddy') {
      // the Teddy: hold it up (killers who see it are pacified)
      if (down && me.st === 'ok' && !me.act) { if (me.teddy > 0 && !(me.tedT > 0) && !(me.tedCd > 0)) { me.yaw = this.camYaw; this.send({ t: 'act', a: 'teddy' }); } else if (!(me.teddy > 0)) this.feed('Your Teddy is spent.'); }
    } else if (e.button === 2 && me.item === 'taser') {
      // survivor taser: click to fire where you're looking
      if (down && me.st === 'ok' && !me.act && me.tasers > 0) { me.yaw = this.camYaw; this.send({ t: 'act', a: 'taser', yaw: this.camYaw }); }
      else if (down && me.st === 'ok' && !(me.tasers > 0)) this.feed('Your Taser is out of shots.');
    } else if (e.button === 2) {
      // survivor flashlight: hold to shine
      const on = down && me.flash > 0 && me.st === 'ok';
      if (on !== !!this.flashHeld) { this.flashHeld = on; this.sendIn(); }
    } else if (e.button === 0 && down && (me.st === 'dead' || me.st === 'out')) this.cycleSpectate();
  }
  sendIn() { this.send({ t: 'in', e: this.eHeld, b: !!this.bHeld, aim: this.aimHeld, flash: !!this.flashHeld }); }
  updateBeam(c, p, R) {
    const on = !!p.aim && R.root.visible !== false;
    if (!c.beam) {
      const L = KILLERS.angeline.ability.range, geo = new THREE.ConeGeometry(Math.tan(KILLERS.angeline.ability.cone) * L, L, 24, 1, true);
      geo.translate(0, -L / 2, 0); geo.rotateX(-Math.PI / 2);   // apex at the eyes, opening along +z
      const m = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const cone = new THREE.Mesh(geo, m); cone.renderOrder = 6;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('glow').map, color: 0xffd23a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(0.5);
      // (1.7.0: no light of its own any more. A light added, or shown/hidden with the beam, changes the scene's light count, and
      // three.js then recompiles EVERY material: the whole game froze each time she used Yellow Eyes. One shared beam light that
      // is always in the scene (intensity 0 when unused) does the lighting instead.)
      const g = new THREE.Group(); g.add(cone, glow); this.scene.add(g);
      c.beam = { g, cone };
    }
    const B = c.beam; B.g.visible = on;
    const BL = this.beamLight;
    if (BL && BL.userData.owner === p.id && !on) { BL.intensity = 0; BL.userData.owner = null; }
    if (!on) return;
    const local = p.id === this.myId, yaw = local ? this.camYaw + Math.PI : p.yaw;
    B.g.position.set(R.root.position.x + Math.sin(p.yaw) * 0.15, R.root.position.y + 1.66, R.root.position.z + Math.cos(p.yaw) * 0.15);
    B.g.rotation.set(0.06, local ? p.yaw : yaw, 0, 'YXZ');
    B.cone.material.opacity = 0.22 + Math.sin(this.t * 17) * 0.04;
    if (BL && (!BL.userData.owner || BL.userData.owner === p.id || local)) {
      BL.userData.owner = p.id; BL.intensity = 40;
      B.g.updateMatrixWorld(true); BL.position.setFromMatrixPosition(B.g.matrixWorld); BL.target.position.copy(new THREE.Vector3(0, 0, 4).applyMatrix4(B.g.matrixWorld));
    }
  }
  // Slendrina's Haunt: where the camera's aim meets the floor, up to her range away
  hauntTarget(me) {
    const R = KILLERS.slendrina.ability.range, cam = this.camera, dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const y0 = (this.M.stairs ? heightAt(this.M, me) : 0) + 0.05;
    let d = R;
    if (dir.y < -0.02) d = Math.min(R, (cam.position.y - y0) / -dir.y * Math.hypot(dir.x, dir.z));
    const h = Math.hypot(dir.x, dir.z) || 1;
    // measured from the camera, then kept within range of her
    let x = cam.position.x + dir.x / h * d, z = cam.position.z + dir.z / h * d;
    const dx = x - me.x, dz = z - me.z, L = Math.hypot(dx, dz);
    if (L > R) { x = me.x + dx / L * R; z = me.z + dz / L * R; }
    return { x, z, d: Math.min(R, L) };
  }
  updateHauntMarker(me) {
    const on = me && me.role === 'killer' && me.char === 'slendrina' && this.aimHeld && !me.tele;
    if (!this.hauntMk) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 40), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; g.add(ring);
      const core = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ color: 0x5a7a9a, transparent: true, opacity: 0.25, depthWrite: false }));
      core.rotation.x = -Math.PI / 2; g.add(core);
      g.renderOrder = 5; this.scene.add(g); this.hauntMk = g;
    }
    this.hauntMk.visible = !!on;
    if (!on) return;
    const t = this.hauntTarget(me);
    this.hauntMk.position.set(t.x, (this.M.stairs ? heightAt(this.M, me) : 0) + 0.06, t.z);
    this.hauntMk.rotation.y = this.t * 1.5; this.hauntMk.scale.setScalar(1 + Math.sin(this.t * 6) * 0.06);
  }
  send(m) { this.session.send(m); }

  onSpace() {
    const S = this.S, me = this.mine();
    if (!me || !S) return;
    if (this.skill && this.skill.phase === 'active') { this.resolveSkill(); return; }
    if (me.st === 'caged') { if (me.stage === 1 && me.esc < hookTries(me)) this.send({ t: 'act', a: 'esc' }); return; }
    const v = findSpace(this.M, S, me);
    // Chucky: Space is a jump. Over a window or pallet it is a quick hop across, anywhere else a leap
    if (!v && me.role === 'killer' && me.char === 'chucky' && !me.hop && !me.vault && !me.leap && me.stun <= 0 && !me.act && me.carry == null) {
      me.hop = { t: 0, d: 0.5 }; sound.play('vault', me.x, me.z, { fast: true }); return;
    }
    if (!v) return;
    if (v.k === 'drop') { this.send({ t: 'act', a: 'drop', id: v.id }); return; }
    const running = me.role === 'survivor' && this.keys.has('ShiftLeft') && this.moveInput().mag > 0.1;
    startVault(me, v, vaultDuration(me, v.kind, running));
    this.send({ t: 'act', a: 'vault', kind: v.kind, id: v.id, fast: running });
    sound.play('vault', me.x, me.z, { fast: running });
  }

  moveInput() {
    const f = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const r = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    return { f, r, mag: Math.hypot(f, r) };
  }

  mine() { return this.S ? playerById(this.S, this.myId) : null; }

  // ---------------- state sync ----------------
  syncState() {
    const S = this.session.state();
    if (!S) return null;
    if (!this.isHost && S !== this.lastSnap) {
      this.lastSnap = S;
      const p = playerById(S, this.myId);
      if (p) {
        const forced = (p.role === 'survivor' && p.st !== 'ok' && p.st !== 'down' && p.st !== 'ghost') || !!p.reel || !!p.pull || !!p.leap || !!p.dash || !!p.swing || p.perchT > 0;
        if (!this.me || p.tp !== this.myTp || forced) {
          this.myTp = p.tp;
          this.me = { x: p.x, z: p.z, yaw: this.me ? this.me.yaw : p.yaw, pitch: this.me ? this.me.pitch : 0, vault: null, mv: 0, cr: 0, fl: p.fl || 0, sp: p.sp };
          if (forced && !p.dash) this.me.yaw = p.yaw; // (during a Bat Rush she still steers with her own aim)
        }
        Object.assign(p, this.me);
        if (this.t < this.pred.atk && !p.atk) p.atk = 1;
        if (this.t < this.pred.ab && !p.ab && p.char === 'butcher') { p.ab = 1; }
      }
    }
    this.S = S;
    return S;
  }

  // ---------------- main frame ----------------
  frame(dt) {
    if (this.disposed) return;
    // brief hit-stop when your strike connects
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.15; }
    this.t += dt; AURA_T.value = this.t;
    const S = this.syncState();
    if (!S) return;
    const me = this.mine();
    if (me && me.role !== this.role) this.switchRole(me, S);
    this.handleLocal(dt, S, me);
    this.updateChars(dt, S, me);
    this.updateSidekicks(dt, S, me);
    this.updateTorchLight();
    this.updateTraps(S);
    this.updateBears(S);
    this.updateSnapTraps(dt);
    this.updateHauntMarker(this.mine());
    this.updateChests(S, dt);
    this.updateZaps(S, dt);
    if (this.execTrap && !S.players.some(o => o.st === 'exec')) { this.execTrapT = (this.execTrapT || 0) + dt; if (this.execTrapT > 6) { this.scene.remove(this.execTrap); this.execTrap = null; this.execTrapT = 0; } } else this.execTrapT = 0;
    this.updateSpiderMom(dt, S);
    this.updateKids(dt, S);
    this.updateCrows(dt, S);
    if (S.cars) updateCity(this, S, dt, me);
    this.updateFatherFx(dt, S, me);
    // pepper-sprayed killer: eyes streaming (heavy until the last few seconds)
    { const k = me && me.role === 'killer' && me.peppered > 0 ? Math.min(1, me.peppered / 3) : 0; let pe = this.pepEl;
      if (!pe && k > 0) { pe = this.pepEl = document.getElementById('pepperov') || document.createElement('div'); pe.id = 'pepperov'; document.body.appendChild(pe); }
      if (pe) pe.style.opacity = (k * (0.9 + Math.sin(this.t * 5) * 0.05)).toFixed(2); }
    // a kicked generator spits sparks for as long as it keeps losing progress (1.5.1, WolfSpider)
    this.regSparkT = (this.regSparkT || 0) - dt;
    if (this.regSparkT <= 0) { this.regSparkT = 0.28; S.gens.forEach((gs, i) => { if (gs.reg && !gs.done && S.mode !== 'pages') { const g = this.M.gens[i]; this.sparks.spawn(g.x + (Math.random() - 0.5) * 0.6, 1.15, g.z + (Math.random() - 0.5) * 0.6, 7, 0xffb040, 2.2, 0.5, -7); } }); }
    if (S.mode === 'pages') this.updatePages(S, dt);
    this.updateCreep(S, me);
    this.updateSlime(S);
    this.updateSpears(dt, S);
    this.updateSaws(dt, S);
    updateVice(this, S, dt); // 1.5.3: collectables, GTA VI cases, desks
    this.updateDolls(S);
    this.updateChains(S);
    this.updateLanterns(dt, S, me);
    this.updateGore(dt, S, me);
    this.updateDark(dt, S, me);
    updateWorld(this.W, this.M, S, this.t, dt, this.camFocus || me); { const F = this.W.fill, o = this.camFocus || me, C = this.camera.position; if (F && o && this.q.shadow) { const t = this.torchLight && this.torchLight.intensity > 1 ? 1.7 : 1; F.position.set(o.x + (C.x - o.x) * 0.5, (o.y || 0) + 2.1, o.z + (C.z - o.z) * 0.5); F.intensity += ((this.fill0 ||= F.intensity * 1.25) * t - F.intensity) * 0.2; } } if (this.W.yard) updateYard(this.W, S, this.t, this.camFocus || me, this.camera.position);
    this.snowRoof(dt);
    this.updateCamera(dt, S, me);
    if (window.__cine) window.__cine(this, S, dt); // film camera (trailer capture)
    this.updateAuras(S, me);
    this.updateAudio(dt, S, me);
    this.updateHUD(dt, S, me);
    this.sparks.update(dt); this.blood.update(dt); this.smoke.update(dt); this.decals.update(dt); this.gibs.update(dt); if (this.filmOn && --this.filmOn <= 0) this.filmLight.intensity = 0; if (this.sheets) this.sheets.update(dt, this.camera); this.updateTracers(); this.updateBleeding(dt, S);
    { const m = this.mine(); this.scratches.update(dt, !!m && m.role === 'killer'); }
    if (this.rays) {
      const v = this._mv || (this._mv = new THREE.Vector3());
      v.set(30, 60, 20).normalize().multiplyScalar(400).add(this.camera.position).project(this.camera);
      const ru = this.rays.uniforms, inFront = v.z < 1;
      ru.moon.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); ru.aspect.value = this.camera.aspect;
      const off = Math.max(Math.abs(v.x), Math.abs(v.y));
      ru.on.value = inFront ? 1 - Math.min(1, Math.max(0, (off - 1) / 1.2)) : 0;
    }
    // Settings > Advanced graphics > Reflections strength (materials keep their own base value; characters join later, so re-checked)
    if (this.envK != null && ((this.envT = (this.envT || 0) - dt) <= 0)) { this.envT = 2; const k = this.envK; this.scene.traverse(o => { const m = o.material; if (m && !Array.isArray(m) && m.envMapIntensity != null && m.userData.envK !== k) { if (m.userData.envBase == null) m.userData.envBase = m.envMapIntensity; m.envMapIntensity = m.userData.envBase * k; m.userData.envK = k; } }); }
    // 1.6.0: the shadow map is redrawn every other frame (it re-renders every caster around the camera; at 60+ fps nobody sees it)
    { const sm = this.renderer.shadowMap; if (sm.enabled) { if (sm.autoUpdate) sm.autoUpdate = false; this.shTick = (this.shTick + 1) % 2 || 0; sm.needsUpdate = this.shTick === 0; } }
    if (this.benching) this.benchFrames = (this.benchFrames || 0) + 1;
    if (this.benchNoDraw) { /* (Performance test: nothing drawn) */ }
    else if (this.composer) {
      // 1.6.0: copy only the colour out of the multisampled buffer. three.js also resolves its depth + stencil by default; on Windows
      // (Chrome/Electron draw WebGL through Direct3D 11) that depth-stencil resolve goes through a slow CPU round trip that cost
      // ~25 ms a frame on an RTX 4070 whatever the resolution (owner's Performance test: 28 fps with post-processing, 95 without).
      // Nothing reads them afterwards (the outlines use the stencil while the scene is drawn). The flag is dropped whenever a target
      // is resized, so it's set every frame.
      const P = this.renderer.properties; for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) if (t && t.samples > 0) P.get(t).__ignoreDepthValues = true;
      this.post.uniforms.time.value = this.t; this.composer.render(dt);
    }
    else this.renderer.render(this.scene, this.camera);
    this.perf(dt);
    if (S.phase === 'end' && !this.ended) { this.ended = true; this.endAt = performance.now() + 2500; sound.play('end'); }
    if (this.ended && !this.endShown && performance.now() > this.endAt) this.showResults(S);
  }

  handleLocal(dt, S, me) {
    if (!me) return;
    // mouse look
    const sens = (this.settings.sens || 1) * 0.0022;
    const inv = this.settings.invert ? -1 : 1;
    if (me.car >= 0 || me.hide >= 0) {
      // City Mode: driving / hiding, the mouse looks round the car (it swings back behind after a moment)
      if (this.mdx || this.mdy) this.mouseT = this.t;
      this.carOrbit = Math.max(-2.8, Math.min(2.8, (this.carOrbit || 0) - this.mdx * sens));
      this.carPitch = Math.max(-0.4, Math.min(0.7, (this.carPitch ?? 0.22) + this.mdy * sens * inv));
    } else if (me.role === 'killer') {
      let dyaw = Math.max(-0.6, Math.min(0.6, -this.mdx * sens));
      if (me.char === 'butcher' && me.ab === 1) dyaw = Math.max(-1.3 * dt, Math.min(1.3 * dt, dyaw));
      if (me.stun > 0) dyaw = 0;
      me.yaw += dyaw;
      me.pitch = Math.max(-1.2, Math.min(1.2, me.pitch - this.mdy * sens * inv));
    } else {
      this.camYaw -= this.mdx * sens;
      this.camPitch = Math.max(-0.7, Math.min(1.1, this.camPitch + this.mdy * sens * inv));
    }
    this.mdx = 0; this.mdy = 0;

    // hold E / aim
    const eHeld = this.keys.has('KeyE') && !this.paused;
    // 1.6.0 (Battery Replacement): R held by a survivor with a taser = take a flashlight's batteries at a chest
    const bHeld = this.keys.has('KeyR') && !this.paused && me.role === 'survivor' && me.item === 'taser';
    if (eHeld !== this.eHeld || bHeld !== !!this.bHeld) { this.eHeld = eHeld; this.bHeld = bHeld; this.sendIn(); }

    // City Mode: at the wheel (the car is driven here, on my own machine, and its position sent like walking)
    if (me.car >= 0 && S.cars && S.phase === 'play') {
      const sc = S.cars[me.car];
      if (!this.drive || this.drive.id !== me.car) { this.drive = { id: me.car, x: sc ? sc.x : me.x, z: sc ? sc.z : me.z, y: sc ? sc.y : me.yaw, v: 0 }; this.carOrbit = 0; }
      const mi = this.paused ? { f: 0, r: 0 } : this.moveInput(), D = this.drive;
      const crash = driveCar(this.M, S, D, { f: mi.f, r: mi.r }, dt);
      if (crash > 5) { this.shake = Math.min(1, crash / 12); sound.play('thud', D.x, D.z); }
      me.x = D.x; me.z = D.z; me.yaw = D.y; me.mv = 0;
      if (sc) { sc.x = D.x; sc.z = D.z; sc.y = D.y; sc.v = D.v; }
    } else if (this.drive) { this.drive = null; this.carOrbit = 0; }
    if (me.hide < 0 && this.wasHiding) { this.wasHiding = false; this.carOrbit = 0; }
    if (me.hide >= 0) this.wasHiding = true;
    // movement
    const free = me.role === 'killer' || me.st === 'ok' || me.st === 'down';
    if (free && !this.paused && S.phase === 'play') {
      const mi = this.moveInput();
      const yaw = me.role === 'killer' ? me.yaw : this.camYaw;
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
      let mx = fx * mi.f + rx * mi.r, mz = fz * mi.f + rz * mi.r;
      const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
      const flashing = me.role === 'survivor' && this.flashHeld && me.flash > 0 && me.st === 'ok' && !me.act;
      if (this.flashHeld && !flashing && (me.flash <= 0 || me.st !== 'ok')) { this.flashHeld = false; this.sendIn(); }
      const sprint = !flashing && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
      const crouch = this.keys.has('ControlLeft') || this.keys.has('KeyC');
      const px = me.x, pz = me.z;
      stepMover(this.M, S, me, { mx, mz, sprint, crouch }, dt);
      if (flashing && !me.vault) me.yaw = this.camYaw;
      if (me.bump && me.char === 'butcher' && me.ab === 1 && !this.bumpSent) { this.bumpSent = true; this.send({ t: 'act', a: 'bump' }); }
      if (!(me.char === 'butcher' && me.ab === 1)) this.bumpSent = false;
      // footsteps for myself
      const moved = Math.hypot(me.x - px, me.z - pz);
      this.myStep = (this.myStep || 0) + moved;
      if (this.myStep > (sprint ? 1.6 : 1.2) && !(me.cr) && !has(me, 'hushed')) { this.myStep = 0; sound.play('step', me.x, me.z, { run: sprint, surf: this.groundAt(me.x, me.z, me.fl), rate: me.role === 'killer' ? 0.86 : 1, vol: me.role === 'killer' ? 0.35 : 0.18 }); }
    }
    if (!this.isHost) {
      this.me = { x: me.x, z: me.z, yaw: me.yaw, pitch: me.pitch, vault: me.vault, mv: me.mv, cr: me.cr, hop: me.hop, fl: me.fl || 0, sp: me.sp };
      // held keys (E, aim, flashlight) are only sent when they change: repeat them every half second
      // so one lost message can't leave a key stuck down or up on the host
      this.inTimer = (this.inTimer ?? 0.5) - dt;
      if (this.inTimer <= 0) { this.inTimer = 0.5; this.sendIn(); }
      this.posTimer -= dt;
      if (this.posTimer <= 0) {
        // 30/s on a steady cadence; ct (my clock) lets the host order and smooth the updates
        this.posTimer = Math.max(0, this.posTimer + 1 / 30);
        this.send({ t: 'pos', x: +me.x.toFixed(3), z: +me.z.toFixed(3), yaw: +me.yaw.toFixed(3), pitch: +me.pitch.toFixed(3), mv: me.mv, cr: me.cr, v: me.vault ? 1 : 0, h: me.hop ? +(me.hop.t / me.hop.d).toFixed(2) : 0, fl: me.fl || 0, sp: me.sp != null ? +me.sp.toFixed(1) : undefined, cy: this.drive ? +this.drive.y.toFixed(3) : undefined, cv: this.drive ? +this.drive.v.toFixed(2) : undefined, tp: this.myTp, ct: +(performance.now() / 1000).toFixed(3) });
      }
    }
    // skill checks
    this.updateSkill(dt, me);
  }

  // ---------------- skill checks ----------------
  updateSkill(dt, me) {
    const struggling = me.role === 'survivor' && me.st === 'caged' && me.stage >= 2; // fighting the Entity on the hook
    const working = struggling || (me.act && ((me.act.k === 'repair' && this.S.mode !== 'pages') || me.act.k === 'heal' || me.act.k === 'self') && me.role === 'survivor'); // (no skill checks on a page)
    if (!working) { if (this.skill) { this.skill = null; this.skillCanvas.classList.add('hidden'); } this.skillCooldown = Math.max(this.skillCooldown, 1.2); return; }
    if (!this.skill) {
      this.skillCooldown -= dt;
      if (this.skillCooldown <= 0 && Math.random() < dt * (struggling ? 0.7 : 0.22)) {
        const steady = has(me, 'steady');
        const start = 0.4 + Math.random() * 0.45;
        const w = 0.12 * (steady ? 1.4 : 1);
        this.skill = { phase: 'warn', t: 0, start, end: start + w, great: start + 0.035, dir: Math.random() < (struggling ? 0.4 : 0.25) ? -1 : 1 }; // (1.7.0: some run counter-clockwise, like DBD)
        sound.play('sc-warn');
      }
      return;
    }
    const s = this.skill;
    s.t += dt;
    if (s.phase === 'warn' && s.t > 0.55) { s.phase = 'active'; s.t = 0; this.skillCanvas.classList.remove('hidden'); }
    if (s.phase === 'active') {
      s.needle = s.t / 1.15;
      if (s.needle > s.end + 0.03) this.resolveSkill();
      this.drawSkill();
    }
    if (s.phase === 'done') { s.t2 = (s.t2 || 0) + dt; this.drawSkill(); if (s.t2 > 0.45) { this.skill = null; this.skillCanvas.classList.add('hidden'); this.skillCooldown = struggling ? 1.2 : 2.5; } }
  }
  resolveSkill() {
    const s = this.skill;
    if (!s || s.phase !== 'active') return;
    const n = s.needle;
    s.res = n >= s.start && n <= s.great ? 'great' : n >= s.start && n <= s.end ? 'good' : 'miss';
    s.phase = 'done';
    this.send({ t: 'act', a: 'sc', r: s.res });
    sound.play(s.res === 'great' ? 'sc-great' : s.res === 'good' ? 'sc-good' : 'genfail');
    if (s.res === 'miss') this.shake = 0.4;
  }
  // DBD-style skill check: a thin ring, the success zone as an outlined band with the great part filled in, a red needle
  // sweeping from the top, the key in the middle. Drawn at the screen's pixel density.
  drawSkill() {
    const cv = this.skillCanvas, s = this.skill, dpr = Math.min(2, window.devicePixelRatio || 1), CSS = 220;
    if (cv.width !== Math.round(CSS * dpr)) { cv.width = cv.height = Math.round(CSS * dpr); cv.style.width = cv.style.height = CSS + 'px'; }
    const ccw = s.dir === -1, c = this.skillCtx, C = CSS / 2, R = 76, a = f => -Math.PI / 2 + (ccw ? -f : f) * Math.PI * 2;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, CSS, CSS);
    const done = s.phase === 'done', fade = done ? Math.max(0, 1 - (s.t2 || 0) / 0.45) : Math.min(1, (s.t || 0) / 0.08);
    c.globalAlpha = fade;
    // a soft dark disc so it reads over anything
    const bg = c.createRadialGradient(C, C, R - 30, C, C, R + 24); bg.addColorStop(0, 'rgba(0,0,0,0.0)'); bg.addColorStop(0.55, 'rgba(0,0,0,0.35)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = bg; c.beginPath(); c.arc(C, C, R + 24, 0, 7); c.fill();
    // the ring
    const col = s.res === 'great' ? '#ffd23a' : s.res === 'good' ? '#ffffff' : s.res === 'miss' ? '#ff3a30' : '#ffffff';
    c.lineWidth = 2; c.strokeStyle = done ? col : 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(C, C, R, 0, Math.PI * 2); c.stroke();
    // the success zone: outlined band (good), filled band (great)
    const band = (f0, f1) => { c.beginPath(); c.arc(C, C, R + 8, a(f0), a(f1), ccw); c.arc(C, C, R - 8, a(f1), a(f0), !ccw); c.closePath(); };
    band(s.start, s.end); c.fillStyle = 'rgba(255,255,255,0.14)'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#ffffff'; c.stroke();
    band(s.start, s.great); c.fillStyle = '#ffffff'; c.fill();
    // the needle, from inside the ring to past it
    const n = Math.min(s.needle || 0, 1.2), cx = Math.cos(a(n)), sy = Math.sin(a(n));
    c.save(); c.shadowColor = '#ff2a1a'; c.shadowBlur = 10; c.strokeStyle = s.res === 'miss' ? '#ff3a30' : s.res ? col : '#ff3328'; c.lineWidth = 3.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(C + cx * (R - 26), C + sy * (R - 26)); c.lineTo(C + cx * (R + 16), C + sy * (R + 16)); c.stroke(); c.restore();
    // the key (or the result)
    if (s.res) {
      c.fillStyle = col; c.font = '600 26px "Bebas Neue", Oswald, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(s.res === 'great' ? 'GREAT' : s.res === 'good' ? 'GOOD' : 'FAILED', C, C);
    } else {
      const label = MOBILE ? 'TAP' : KL(KB_SETTINGS, 'space').toUpperCase(), w = Math.max(54, label.length * 13 + 22);
      c.fillStyle = 'rgba(10,8,8,0.75)'; c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1.5;
      c.beginPath(); c.roundRect(C - w / 2, C - 15, w, 30, 5); c.fill(); c.stroke();
      c.fillStyle = '#ffffff'; c.font = '600 18px "Barlow Condensed", Oswald, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(label, C, C + 1);
    }
    c.globalAlpha = 1;
  }

  // ---------------- characters ----------------
  updateChars(dt, S, me) {
    const viewerKiller = me && me.role === 'killer';
    if (this.chars.size > S.players.length) for (const [id, c] of this.chars) if (!S.players.some(p => p.id === id)) { this.dropChar(c); this.chars.delete(id); }
    const K = killerOf(S);
    for (const p of S.players) {
      let c = this.chars.get(p.id);
      // rebuild when the role changes (Infection) or Chucky's real model finishes loading mid-match
      if (c && (c.role !== lookRole(p) || c.char !== p.char || (p.char === 'chucky' && !c.rig.chucky && chuckyReady()) || (p.char === 'chucky' && p.skin === 'slappy' && lookRole(p) === 'killer' && !c.rig.slappy && slappyReady() && chuckyReady()) || (p.char === 'granny' && lookRole(p) === 'killer' && !c.rig.granny && grannyReady()) || (p.char === 'grandpa' && lookRole(p) === 'killer' && !c.rig.grandpa && grandpaReady()) || (p.char === 'slendrina' && lookRole(p) === 'killer' && !c.rig.slendrina && slendrinaReady()) || (p.char === 'angeline' && lookRole(p) === 'killer' && !c.rig.angeline && angelineReady()) || (p.char === 'nosferatu' && lookRole(p) === 'killer' && !c.rig.nosferatu && nosferatuReady()) || (p.char === 'father' && lookRole(p) === 'killer' && !c.rig.father && fatherReady()) || (lookRole(p) === 'killer' && skinOf(p.char, p.skin).glb && !c.rig.skinGlb && skinModelReady(skinOf(p.char, p.skin).glb)) || (lookRole(p) === 'killer' && skinOf(p.char, p.skin).glb === 'freddy' && !c.rig.freddy && realismReady('freddy')) || (p.char === 'slimer' && lookRole(p) === 'killer' && !c.rig.staticGlb && staticReady('slimer')))) { this.dropChar(c); this.chars.delete(p.id); c = null; }
      if (!c) {
        const rig = lookRole(p) === 'killer' ? makeKiller(p.char, skinOf(p.char, p.skin)) : makeSurvivor(SURVIVORS[p.char] || SURVIVORS.mara, skinOf(p.char, p.skin));
        this.scene.add(rig.root);
        c = { rig, x: p.x, z: p.z, yaw: p.yaw, spd: 0, step: 0, vaultT: 0, wasV: false, role: lookRole(p), char: p.char };
        this.chars.set(p.id, c);
      }
      const R = c.rig, local = p.id === this.myId;
      const execing = p.role === 'killer' && p.act && p.act.k === 'execute';
      const hidden = p.st === 'dead' || p.st === 'out' || (p.st === 'ghost' && !local) || (local && p.role === 'killer' && !execing && !isTpv(p));
      R.root.visible = !hidden && !(p.car >= 0 || p.hide >= 0); // (City Mode: in a car / a hiding spot)
      // smoothing. Other players are already interpolated between network updates (clients:
      // snapshots; host: the remote player's own position stream), so only a light filter is
      // added there; heavy smoothing would draw them behind where hits are actually checked.
      const view = !local && this.isHost && this.session.viewPos ? this.session.viewPos(p) : null;
      const tx = view ? view.x : p.x, tz = view ? view.z : p.z, tyaw = view ? view.yaw : p.yaw;
      const interp = !local && (this.isHost ? !!view : true);
      const jump = Math.hypot(tx - c.x, tz - c.z), ox = c.x, oz = c.z;
      if (local || jump > 4) { c.x = tx; c.z = tz; }
      else { const k = 1 - Math.exp(-dt * (interp ? 40 : 16)); c.x += (tx - c.x) * k; c.z += (tz - c.z) * k; }
      // speed of the smoothed motion (not of raw network updates, which arrive in steps)
      const spd = jump > 4 ? c.spd : Math.min(9, Math.hypot(c.x - ox, c.z - oz) / Math.max(dt, 1e-3));
      c.spd += (spd - c.spd) * Math.min(1, dt * 8);
      c.yaw += angDiff(c.yaw, tyaw) * (local ? 1 : 1 - Math.exp(-dt * (interp ? 30 : 12)));
      // scratch marks: a running survivor leaves a trail every half metre or so, scattered either side
      if (p.role === 'survivor' && p.st === 'ok' && !p.disguise && !p.vault && !p.fl && (p.mv === 2 || c.spd > 3.2) && jump <= 4) {
        c.scratchD = (c.scratchD || 0) + Math.hypot(c.x - ox, c.z - oz);
        if (c.scratchD > 0.55) {
          c.scratchD = 0;
          const side = (Math.random() - 0.5) * 1.3, back = 0.3 + Math.random() * 0.4, mv = Math.atan2(c.x - ox, c.z - oz);
          this.scratches.add(c.x - Math.sin(mv) * back + Math.cos(mv) * side, c.z - Math.cos(mv) * back - Math.sin(mv) * side, mv + (Math.random() - 0.5) * 1.2);
        }
      } else c.scratchD = 0;
      // the Foreman flung up to a high hook point, then dropping back down
      c.lift = (c.lift || 0) + (pullLift(p) + leapLift(p) + swingLift(p) - (c.lift || 0)) * Math.min(1, dt * 20);
      // floors (Granny's House): how high they stand, eased so a level change never pops
      const hTo = this.M.stairs ? heightAt(this.M, { x: c.x, z: c.z, fl: p.fl, sp: p.sp }) : 0;
      if (c.h != null && hTo < c.h - 0.4) { c.vy = (c.vy || 0) - 13 * dt; c.h = Math.max(hTo, c.h + c.vy * dt); if (c.h === hTo) { c.vy = 0; if (p.id === this.myId) this.shake = Math.max(this.shake || 0, 0.35); } } // falling off a floor
      else { c.vy = 0; c.h = c.h == null || jump > 4 ? hTo : c.h + (hTo - c.h) * Math.min(1, dt * 14); }
      if (hidden) continue;
      // footsteps of others
      if (!local && p.mv && !p.cr && !(p.role === 'killer' && (p.char === 'wisp' || p.char === 'slimer' || p.char === 'chucky'))) {
        c.step += c.spd * dt;
        if (c.step > (p.role === 'killer' ? 1.5 : 1.3)) { c.step = 0; if (!has(p, 'hushed')) sound.play('step', c.x, c.z, { run: p.mv === 2, surf: this.groundAt(c.x, c.z, p.fl), rate: p.role === 'killer' ? 0.86 : 1, vol: p.role === 'killer' ? 0.5 : 0.25 }); }
      }
      // animation state
      let anim = 'idle', y = 0;
      const vaulting = !!p.vault;
      if (vaulting && !c.wasV) c.vaultT = 0;
      c.wasV = vaulting;
      if (vaulting) c.vaultT += dt;
      const st = { speed: c.spd, injured: p.role === 'survivor' && p.hp === 1, t: this.t };
      if (p.st === 'down' && c.prevSt !== 'down') c.downAt = this.t;
      c.prevSt = p.st;
      if (c.downAt != null) st.fallF = (this.t - c.downAt) / 0.8;
      if (c.hitAt != null) st.hitF = (this.t - c.hitAt) / 0.5;
      if (lookRole(p) === 'survivor') {
        if (p.st === 'exec') { anim = 'exec'; const EK = playerById(S, p.execBy) || K; const kk = EK && EK.act && EK.act.k === 'execute' ? EK : null; st.exec = { f: kk ? kk.act.t / RULES.execTime : 1, char: EK ? EK.char : 'butcher', role: 'victim', other: EK && this.chars.get(EK.id) ? this.chars.get(EK.id).rig : null }; st.floor = c.h || 0; }
        else if (p.st === 'down') anim = 'down';
        else if (p.st === 'carried') anim = 'carried';
        else if (p.st === 'caged') anim = 'caged';
        else if (p.swing) anim = 'vault';
        else if (p.perchT > 0) anim = 'crouch';
        else if (vaulting) { anim = 'vault'; const d = p.vault.d || 0.7; y = Math.sin(Math.min(1, c.vaultT / d) * Math.PI) * 0.55; }
        else if (p.act) anim = p.act.k === 'repair' ? 'repair' : (p.act.k === 'heal' || p.act.k === 'self') ? 'heal' : 'work';
        else if (p.cr) anim = c.spd > 0.3 ? 'crouchwalk' : 'crouch';
        else if (!local && (p.mv === 1 || p.mv === 2)) anim = p.mv === 2 ? 'run' : 'walk'; // what the player is doing, not network jitter
        else anim = c.spd > 3.0 ? 'run' : c.spd > (local ? 0.3 : 0.8) ? 'walk' : 'idle';
        st.struggle = p.st === 'carried';
        st.hookPhase = p.st === 'caged' ? p.stage : 0;
        if (p.emote !== c.emotePrev) { c.emoteAt = this.t; c.emotePrev = p.emote; }
        if (p.emote && p.st === 'ok') { st.emote = p.emote; st.emoteT = this.t - c.emoteAt; }
      } else {
        anim = vaulting ? 'vault' : (c.spd > 0.3 || (!local && p.mv >= 1 && p.mv <= 2)) ? 'walk' : 'idle';
        if (vaulting) { const d = p.vault.d || 1.7; y = Math.sin(Math.min(1, c.vaultT / d) * Math.PI) * 0.5; }
        if (execing) { { const vic = S.players.find(q => q.st === 'exec' && q.execBy === p.id), vc = vic && this.chars.get(vic.id); st.exec = { f: p.act.t / RULES.execTime, char: p.char, role: 'killer', other: vc ? vc.rig : null }; } if (MORI[p.char] && MORI[p.char].killer) Object.assign(st.exec, MORI[p.char].killer(st.exec.f)); }
        st.carry = p.carry != null; st.atk = p.atk; st.stun = p.stun > 0 && !(p.gamed > 0) && !(p.sawT > 0 && !p.sawed); st.act = p.act && p.act.k; st.aim = p.aim; st.rampage = p.char === 'butcher' && p.ab === 1;
        if (p.char === 'slendrina') { st.gaze = p.gaze > 0; st.speed = c.spd; }
        if (p.char === 'nosferatu' || p.char === 'father') st.speed = c.spd;
        if (p.char === 'granny' || p.char === 'grandpa') { st.listen = p.ab === 1 || !!p.tele; st.blind = p.blind > 0; st.aim = !!p.aim; st.dash = !!p.dash; st.shot = c.shotAt != null && this.t - c.shotAt < 0.7 ? (this.t - c.shotAt) / 0.7 : null; st.pump = p.char === 'grandpa' && c.shotAt != null && this.t - c.shotAt > 0.45 && this.t - c.shotAt < 1.35 ? (this.t - c.shotAt - 0.45) / 0.9 : null; }
        if (p.atk === 1) { c.atkT = (c.atkPrev === 1 ? c.atkT + dt : 0); st.atkF = c.atkT / (RULES.lungeTime * (p.atkAmbush ? 1.4 : 1)); }
        c.atkPrev = p.atk;
        st.atkHit = p.atkHit; st.tele = !!p.tele; st.dark = p.char === 'foreman' && p.ab === 1;
        st.leap = p.leap ? Math.min(1, p.leap.t / p.leap.d) : null; st.laughF = c.laughAt != null ? (this.t - c.laughAt) / 3 : null;
        if (p.atk === 2) { const tot = p.atkHit ? (p.char === 'butcher' && !p.atkT ? 2.2 : RULES.hitCooldown * (has(p, 'relentless') ? 0.65 : 1)) : RULES.missCooldown; st.recF = Math.max(0, Math.min(1, 1 - p.atkT / tot)); }
        c.st = st;
      }
      st.anim = anim;
      const flashOn = p.role === 'survivor' && p.st === 'ok' && !p.act && p.flash > 0 && (p.item || 'flashlight') === 'flashlight' && (local ? !!this.flashHeld : p.flashOn);
      st.flash = flashOn;
      animate(R, st, dt);
      if (R.lod && R.root.visible) R.lod(R.root.position.distanceTo(this.camera.position));
      if (p.sawed && !c.sawn) { c.sawn = true; sawOffGun(R.root); } // (1.6.0: Sawed-Off: the barrel gets short)
      // placement
      R.root.position.set(c.x, y + c.lift + c.h, c.z);
      R.root.rotation.set(0, c.yaw, 0);
      if (p.gamed > 0 && lookRole(p) === 'killer') { const d = this.viceDesk && this.viceDesk.get(p.id); R.root.position.y -= SEAT_DROP; if (d) R.root.rotation.y = d.userData.yaw; }
      if (anim === 'carried') {
        const CK = playerById(S, p.carriedBy) || K;
        const kc = CK && this.chars.get(CK.id);
        if (kc) {
          const f = fwd(kc.yaw), rgt = { x: -Math.cos(kc.yaw), z: Math.sin(kc.yaw) };
          // lying poses pivot at the feet: offset the root so the hips rest on the killer's shoulder
          const sh = CK.char === 'butcher' ? 1.78 : CK.char === 'chucky' ? 1.12 : 1.62;
          R.root.position.set(kc.x + f.x * 0.12 + rgt.x * 0.7, sh + (kc.h || 0), kc.z + f.z * 0.12 + rgt.z * 0.7);
          R.root.rotation.set(0, kc.yaw + Math.PI / 2, 0);
          if (local) R.root.visible = true;
        }
      } else if (anim === 'exec') {
        const EK = playerById(S, p.execBy) || K;
        const kc = EK && this.chars.get(EK.id);
        if (kc) {
          const f = st.exec.f, ch = st.exec.char, F = fwd(kc.yaw);
          const sm = (a0, a1) => { const x = Math.max(0, Math.min(1, (f - a0) / (a1 - a0))); return x * x * (3 - 2 * x); };
          let d = 1.05, yy = 0, side = 0, vyaw = Math.PI;
          if (MORI[ch]) { const pl = MORI[ch].place(f); d = pl.d; yy = pl.y; side = pl.side; vyaw = pl.yaw; } // (1.7.0)
          else if (ch === 'butcher' || ch === 'bateman') { d = 1.05 - sm(0.15, 0.25) * 0.35 + sm(0.86, 0.95) * 0.3; yy = (sm(0.18, 0.3) - sm(0.86, 0.93)) * 0.62; }
          else if (ch === 'wisp') { d = 0.72; yy = sm(0.08, 0.4) * 0.95; }
          else if (ch === 'chucky') { d = 0.8; yy = 0; }
          else if (ch === 'granny') { d = 0.95; yy = 0; }
          else if (ch === 'foreman') { const drag = sm(0.55, 0.92); d = 1.1 - sm(0.25, 0.35) * 0.25 - drag * 2.6; yy = sm(0.28, 0.4) * 1.05 - drag * 0.7; side = Math.sin(drag * Math.PI) * 0.9; }
          else { const up = sm(0.42, 0.62) - sm(0.86, 0.95); d = 1.25 - up * 0.3; yy = up * 1.75; side = sm(0.86, 1) * 1.2 + up * 0.95; }
          const rgt = { x: -Math.cos(kc.yaw), z: Math.sin(kc.yaw) };
          // glide from where they were into the execution spot instead of snapping there
          const ex = kc.x + F.x * d + rgt.x * side, ez = kc.z + F.z * d + rgt.z * side;
          if (!c.execFrom) { c.execFrom = R.root.position.clone(); c.execBlend = 0; }
          c.execBlend = Math.min(1, c.execBlend + dt * 3.5);
          const eb = c.execBlend * c.execBlend * (3 - 2 * c.execBlend);
          yy += kc.h || 0;
          R.root.position.set(c.execFrom.x + (ex - c.execFrom.x) * eb, c.execFrom.y + (yy - c.execFrom.y) * eb, c.execFrom.z + (ez - c.execFrom.z) * eb);
          if (c.execBlend <= dt * 3.5 + 1e-6) c.execYaw = c.yaw;
          R.root.rotation.set(0, MORI[ch] ? c.execYaw + angDiff(c.execYaw, kc.yaw + vyaw) * eb : ch === 'harrower' && f > 0.42 && f < 0.86 ? kc.yaw + Math.PI / 2 : kc.yaw + Math.PI, 0);
          if (ch === 'wisp') R.setOpacity(f > 0.78 ? Math.max(0.02, 1 - (f - 0.78) / 0.2) : 1);
          if (ch === 'foreman') R.setOpacity(f > 0.72 ? Math.max(0.0, 1 - (f - 0.72) / 0.2) : 1);
          this.execFx(p, EK, f, ch, R.root.position);
        }
      }
      if (anim !== 'exec') c.execFrom = null;
      if (anim === 'caged') {
        // hanging from the hook: shoulder on the point, feet off the ground, swaying a little
        const cg = this.M.cages[p.cage];
        // (the hook's point goes through the left shoulder, so the body hangs a little to the right of it)
        if (cg) { const yw = R.root.rotation.y; R.root.position.set(cg.x - Math.cos(yw) * 0.17, HOOK_Y - 1.62 + Math.sin(this.t * 1.1) * 0.015, cg.z + Math.sin(yw) * 0.17); }
      }
      if (p.role === 'survivor') this.placeTorch(c, R, p, flashOn && R.root.visible);
      if (p.role === 'survivor') this.placeHandItem(c, R, p);
      // Season 2: the Teddy, held up in both hands while it's raised
      if (p.role === 'survivor' && (p.tedT > 0 || c.teddy)) {
        if (!c.teddy) { const t = makeTeddy(); if (t) { c.teddy = t; this.scene.add(t); } }
        if (c.teddy) {
          const up = p.tedT > 0 && R.root.visible; c.teddy.visible = up;
          if (up) { const f = fwd(c.yaw); c.teddy.position.set(c.x + f.x * 0.42, 1.25 + (c.h || 0), c.z + f.z * 0.42); c.teddy.rotation.y = c.yaw; }
        }
      }
      if (p.role === 'survivor' && local && (p.st === 'ghost') !== !!c.ghostFx) { c.ghostFx = p.st === 'ghost'; R.setOpacity(c.ghostFx ? 0.35 : 1); } // you, as a ghost
      if (p.role === 'killer' && p.char === 'slimer') R.setOpacity(p.phase > 0 ? (viewerKiller ? 0.4 : 0.25 + Math.sin(this.t * 12) * 0.08) : 1);
      // Granny fading out on a Creep
      if (p.role === 'killer' && p.char === 'granny' && (p.tele || c.creepFade)) { c.creepFade = !!p.tele; R.setOpacity(p.tele ? Math.max(0.04, 1 - p.tele.t / KILLERS.granny.teleport.time) : 1); }
      // Angeline's Yellow Eyes: a cone of yellow light from her eyes while it's on
      if (p.role === 'killer' && p.char === 'angeline') this.updateBeam(c, p, R);
      // your own third-person Angeline fades when a wall pushes the camera up close (her sleeves would fill the view)
      if (local && p.role === 'killer' && (p.char === 'angeline' || p.char === 'nosferatu' || p.char === 'father')) {
        const o = p.act && p.act.k === 'execute' ? 1 : Math.round(Math.max(0.22, Math.min(1, ((this.camDist ?? 3) - 1.2) / 1.6)) * 20) / 20; // (never see-through in the execution films)
        if (o !== c.anOp) { c.anOp = o; R.setOpacity(o); }
      }
      // Slendrina vanishing on a Haunt (and, while her gaze is on, flickering)
      if (p.role === 'killer' && p.char === 'slendrina') {
        const o = p.tele ? Math.max(0.03, 1 - p.tele.t / KILLERS.slendrina.ability.time) : p.gaze > 0 ? 0.82 + Math.sin(this.t * 23) * 0.12 : 1;
        if (o !== c.slOp) { c.slOp = o; R.setOpacity(o); }
      }
      // wisp fade
      if (p.role === 'killer' && p.char === 'wisp') {
        const o = p.ab === 1 ? (viewerKiller ? 0.35 : 0.04 + Math.max(0, Math.sin(this.t * 3)) * 0.04) : p.ab ? 0.4 : 1;
        R.setOpacity(o);
      }
    }
    // viewmodel
    if (this.view && me && this.viewPending && (this.viewRetry = (this.viewRetry || 0) + dt) > 1) {
      this.viewRetry = 0;
      if (me.role !== 'killer' || isTpv(me)) this.viewPending = null;
      else if (fpModelReady(me.char, skinOf(me.char, me.skin)) && !this.viewReady) this.buildView(me);
    }
    if (this.view && me && me.role === 'killer' && !isTpv(me) && !!me.sawed !== !!this.viewSawed && this.viewReady) this.buildView(me); // (1.7.0: Sawed-Off in first person)
    if (this.view && me) {
      const c = this.chars.get(me.id), cs = (c && c.st) || {};
      animateView(this.view, { atk: me.dash ? 1 : me.atk, atkF: me.dash ? Math.min(1, me.dash.t / me.dash.d) : cs.atkF, atkHit: me.atkHit, recF: cs.recF, aim: me.aim, stun: me.stun > 0, rampage: me.char === 'butcher' && me.ab === 1, carry: me.carry != null, act: me.act && me.act.k !== 'execute', speed: c ? c.spd : 0, t: this.t, tele: !!me.tele, saw: me.char === 'bateman' && me.ammo > 0 }, dt);
      this.view.visible = !(me.car >= 0) && !(me.act && me.act.k === 'execute') && !(this.swapHeld && this.t - this.swapT > 0.18); // (hidden while looking through Spider Mom's eyes)
      const faded = me.char === 'wisp' && me.ab !== 0;
      if (faded !== this.viewFaded) { this.viewFaded = faded; this.view.traverse(o => { if (o.isMesh) { o.material.transparent = faded || o.userData.op < 1; o.material.opacity = faded ? 0.35 : o.userData.op; } }); }
      // swing trail
      const u = this.view.userData;
      const pts = this.trailPts;
      if (me.atk === 1 && (cs.atkF || 0) > 0.18) {
        const tp = u.tip.getWorldPosition(new THREE.Vector3()), bp = u.base.getWorldPosition(new THREE.Vector3());
        this.camera.worldToLocal(tp); this.camera.worldToLocal(bp);
        pts.unshift([tp, bp]); if (pts.length > 14) pts.pop();
      } else if (pts.length) pts.pop();
      const pos = this.trail.geometry.attributes.position, col = this.trail.geometry.attributes.color;
      const tc = me.char === 'wisp' ? [0.4, 0.9, 1] : me.char === 'lamplighter' ? [0.3, 1, 0.5] : [1, 0.85, 0.75];
      for (let i = 0; i < 14; i++) {
        const q = pts[Math.min(i, pts.length - 1)];
        const fade = pts.length ? Math.max(0, 1 - i / Math.max(1, pts.length)) : 0;
        if (q) { pos.setXYZ(i * 2, q[0].x, q[0].y, q[0].z); pos.setXYZ(i * 2 + 1, q[1].x, q[1].y, q[1].z); }
        col.setXYZ(i * 2, tc[0] * fade, tc[1] * fade, tc[2] * fade); col.setXYZ(i * 2 + 1, 0, 0, 0);
      }
      pos.needsUpdate = true; col.needsUpdate = true;
      this.trail.visible = pts.length > 1;
    }
  }

  // The Foreman's Lights Out: the map goes dark and the fog closes in
  updateDark(dt, S, me) {
    const W = this.W;
    if (W.base == null) W.base = { fog: this.scene.fog.density, hemi: W.hemi.intensity, amb: W.amb.intensity, moon: W.moon.intensity, fill: W.fill.intensity, exp: this.renderer.toneMappingExposure };
    // Lights Out mode keeps the map dark all match; the Foreman's power goes darker still
    const modeDark = S.mode === 'dark' ? (me && me.role === 'killer' ? 0.4 : 0.72) : 0;
    const target = Math.max(modeDark, S.dark > 0 ? (me && me.role === 'killer' ? 0.55 : 1) : 0);
    this.darkK = (this.darkK || 0) + (target - (this.darkK || 0)) * Math.min(1, dt * (target > (this.darkK || 0) ? 5 : 1.5));
    const k = this.darkK, B = W.base;
    this.scene.fog.density = B.fog * (1 + k * 1.6);
    W.hemi.intensity = B.hemi * (1 - k * 0.72); W.amb.intensity = B.amb * (1 - k * 0.8);
    W.moon.intensity = B.moon * (1 - k * 0.85); W.fill.intensity = B.fill * (1 - k * 0.6);
    W.darkK = k;
  }

  updateLanterns(dt, S, me) {
    this.lanterns ||= new Map();
    const seen = new Set();
    for (const L of S.lanterns || []) {
      seen.add(L.id);
      let o = this.lanterns.get(L.id);
      if (!o) { o = makeLantern(); o.position.set(L.x, 0, L.z); o.rotation.y = L.id * 1.7; this.scene.add(o); this.lanterns.set(L.id, o); }
      const u = o.userData;
      u.core.material.emissiveIntensity = 5 + Math.sin(this.t * 9 + L.id) * 1.5 + Math.random() * 0.8;
      u.ring.scale.setScalar(1 + ((this.t * 0.6 + L.id * 0.3) % 1) * 16);
      u.ring.material.opacity = 0.35 * (1 - ((this.t * 0.6 + L.id * 0.3) % 1));
    }
    for (const [id, o] of this.lanterns) if (!seen.has(id)) { this.scene.remove(o); this.lanterns.delete(id); }
  }

  // Butcher only: injured survivors leave fresh blood
  updateGore(dt, S, me) {
    if (!me || me.role !== 'killer' || me.char !== 'butcher') return;
    if (!this.gore) {
      this.gore = []; this.goreI = 0;
      const geo = new THREE.CircleGeometry(0.16, 7); geo.rotateX(-Math.PI / 2);
      for (let i = 0; i < 160; i++) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x8a0a06, transparent: true, opacity: 0, depthWrite: false }));
        m.visible = false; m.renderOrder = 1; this.scene.add(m); this.gore.push(m);
      }
      this.goreLast = new Map();
    }
    for (const p of S.players) {
      if (p.role !== 'survivor' || !((p.st === 'ok' && p.hp === 1) || p.st === 'down')) continue;
      const last = this.goreLast.get(p.id);
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < 1.0) continue;
      this.goreLast.set(p.id, { x: p.x, z: p.z });
      const m = this.gore[this.goreI++ % this.gore.length];
      m.position.set(p.x + (Math.random() - 0.5) * 0.4, 0.03 + Math.random() * 0.01, p.z + (Math.random() - 0.5) * 0.4);
      m.scale.setScalar(0.6 + Math.random() * 0.9); m.rotation.y = Math.random() * 6;
      m.userData.t = 0; m.visible = true;
    }
    for (const m of this.gore) if (m.visible) { m.userData.t += dt; m.material.opacity = Math.max(0, 0.85 - m.userData.t / 12); if (m.userData.t > 12) m.visible = false; }
  }

  updateChains(S) {
    this.chainMeshes ||= [];
    const list = S.chains || [];
    while (this.chainMeshes.length < list.length) {
      const g = new THREE.Group();
      const link = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6), new THREE.MeshStandardMaterial({ color: 0x5a5a58, metalness: 0.8, roughness: 0.45 }));
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 6, 14, Math.PI * 1.35), new THREE.MeshStandardMaterial({ color: 0x8a8a88, metalness: 0.85, roughness: 0.3 }));
      g.add(link); g.add(hook); g.userData = { link, hook };
      this.scene.add(g); this.chainMeshes.push(g);
    }
    while (this.chainMeshes.length > list.length) this.scene.remove(this.chainMeshes.pop());
    list.forEach((c, i) => {
      const g = this.chainMeshes[i], K = playerById(S, c.by), kc = K && this.chars.get(K.id);
      if (!kc) return;
      const rx = -Math.cos(kc.yaw), rz = Math.sin(kc.yaw);
      const a = new THREE.Vector3(kc.x + rx * 0.35, 1.55 + (kc.lift || 0), kc.z + rz * 0.35), b = new THREE.Vector3(c.x, c.y != null ? c.y : 1.25, c.z);
      const mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
      const u = g.userData;
      // Batman's grappling line: thin and black instead of a steel chain
      const bat = K.skin === 'batman';
      if (u.bat !== bat) { u.bat = bat; u.link.material.color.setHex(bat ? 0x0c0c0e : 0x5a5a58); u.link.material.metalness = bat ? 0.2 : 0.8; u.link.scale.x = u.link.scale.z = bat ? 0.45 : 1; if (u.hook) u.hook.material.color.setHex(bat ? 0x1a1c20 : 0x8a8a88); }
      u.link.position.copy(mid); u.link.scale.y = Math.max(0.01, len);
      u.link.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      u.hook.position.copy(b); u.hook.lookAt(a); u.hook.rotateX(Math.PI / 2);
    });
  }

  // ongoing bleeding: drag smears from the dying, drips from the injured and the carried
  updateBleeding(dt, S) {
    this.bleedPrev ||= new Map();
    for (const p of S.players) {
      if (p.role !== 'survivor') continue;
      const bleeding = (p.st === 'ok' && p.hp === 1) || p.st === 'down' || p.st === 'carried';
      const c = this.chars.get(p.id);
      if (c && c.rig.wounds) { c.rig.wounds.light.visible = bleeding || p.st === 'caged' || p.st === 'exec'; c.rig.wounds.heavy.visible = p.st === 'down' || p.st === 'carried' || p.st === 'caged' || p.st === 'exec'; }
      if (c && c.rig.gore) this.bodyGore(p, c, dt);
      if (c && c.rig.kGore && c.rig.kGore.W.length) c.rig.kGore.update(dt);
      if (!bleeding) { this.bleedPrev.delete(p.id); continue; }
      const prev = this.bleedPrev.get(p.id);
      if (!prev) { this.bleedPrev.set(p.id, { x: p.x, z: p.z }); continue; }
      const d = Math.hypot(p.x - prev.x, p.z - prev.z);
      const every = p.st === 'down' ? 0.7 : p.st === 'carried' ? 1.4 : 2.4;
      if (d >= every) {
        const gy = c ? c.h || 0 : 0; this.blood.ground = gy;
        if (p.st === 'down') this.decals.add(p.x, p.z, 0.7 + Math.random() * 0.3, 3, Math.atan2(p.x - prev.x, p.z - prev.z) + Math.PI / 2, gy);
        else { this.decals.add(p.x + (Math.random() - 0.5) * 0.3, p.z + (Math.random() - 0.5) * 0.3, 0.18 + Math.random() * 0.22, 0, undefined, gy); this.blood.spawn(p.x, gy + (p.st === 'carried' ? 1.3 : 0.9), p.z, 3, 0x5a0303, 0.3, 0.6, -9.8, 0.2); }
        this.blood.ground = 0;
        this.bleedPrev.set(p.id, { x: p.x, z: p.z });
      }
    }
    // the killer's first-person weapon stays bloody for a while after a hit
    if (this.view) {
      const u = this.view.userData;
      u.bloody = Math.max(0, (u.bloody || 0) - dt * 0.01);
      if (u.bloodMesh) { u.bloodMesh.visible = u.bloody > 0.05; u.bloodMesh.material.opacity = Math.min(0.95, u.bloody * 1.4); }
    }
  }

  // 1.7.0: the blood on a survivor's body follows what happens to them: hits open gashes (the 'hit' event), the hook goes
  // through the shoulder, healing leaves dried stains, someone injured whose hit we never saw (joined late) still bleeds
  // 1.9.0: the ground under a step, and whether a spot is inside a building
  indoorsAt(x, z) { return !!(this.M.isIndoors && this.M.isIndoors(x, z)); }
  snowy() { return this.M.mapId === 'xmas' || this.M.map === 'xmas' || !!(this.W.fx && this.W.fx.snow); }
  groundAt(x, z, fl) { return fl > 0 || this.indoorsAt(x, z) ? 'wood' : this.snowy() ? 'snow' : this.M.map === 'city' || this.M.mapId === 'city' ? 'stone' : this.W && this.W.plan ? (this.W.plan.stone(x, z) > 0.5 ? 'stone' : this.W.plan.mud(x, z) > 0.55 ? 'dirt' : 'grass') : 'grass'; }
  bodyGore(p, c, dt) {
    const G = c.rig.gore, prev = c.goreSt;
    const st = p.st + (p.hp === 1 ? '1' : '2');
    if (st !== prev) {
      c.goreSt = st;
      if (p.st === 'caged' && !(prev || '').startsWith('caged')) {
        // impaled through the left shoulder: in front and out the back, running down the chest and the back
        jointWound(G, 'shL', new THREE.Vector3(-0.02, -0.04, 0.09), 0.075, { drip: 0.7, cut: { dir: new THREE.Vector3(0, 1, 0), len: 0.035, w: 0.03 } });
        jointWound(G, 'shL', new THREE.Vector3(-0.02, -0.02, -0.09), 0.085, { drip: 0.75, cut: { dir: new THREE.Vector3(0, 1, 0), len: 0.03, w: 0.026 } });
        c.hookPool = 0;
      }
      if (p.st === 'ok' && p.hp === 2 && prev && /1$|^down|^caged|^carried/.test(prev)) G.heal();
      if ((p.st === 'ok' && p.hp === 1 || p.st === 'down') && !G.W.length) hitWound(G, Math.random() * 6.28, p.st === 'down');
    }
    // on the hook: drips off the feet and a pool that slowly grows under them
    if (p.st === 'caged') {
      const cg = this.M.cages[p.cage];
      if (cg) {
        c.hookPool = (c.hookPool || 0) + dt;
        if (c.hookPool > 2.5) { c.hookPool = 0; this.decals.add(cg.x + (Math.random() - 0.5) * 0.3, cg.z + (Math.random() - 0.5) * 0.3, 0.35 + Math.random() * 0.35, 1, undefined, c.h || 0); }
        if (Math.random() < dt * 3) { this.blood.ground = c.h || 0; this.blood.spawn(cg.x + (Math.random() - 0.5) * 0.2, (c.h || 0) + 0.9, cg.z + (Math.random() - 0.5) * 0.2, 1, 0x5a0303, 0.1, 1.2, -9.8, 0.1, 0.1); this.blood.ground = 0; }
      }
    }
    if (G.W.length) G.update(dt);
  }

  updateSpears(dt, S) {
    while (this.spears.length < S.spears.length) { const m = makeSpear(); this.scene.add(m); this.spears.push(m); }
    while (this.spears.length > S.spears.length) this.scene.remove(this.spears.pop());
    S.spears.forEach((s, i) => {
      const m = this.spears[i];
      m.position.set(s.x, s.y, s.z);
      m.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
    });
  }

  // sidekicks: one per owner, run locally on every client
  updateSidekicks(dt, S, me) {
    this.pets ||= new Map();
    for (const p of S.players) {
      let k = this.pets.get(p.id);
      if (p.pet && (!k || k.kind !== p.pet)) { if (k) k.dispose(); k = new Sidekick(this.scene, this.M, p.pet, p.id); this.pets.set(p.id, k); }
      else if (!p.pet && k) { k.dispose(); this.pets.delete(p.id); k = null; }
      if (!k) continue;
      // a disguised body's sidekick would give Chucky away: it stays with the doll; ghosts' pets wait
      const c = this.chars.get(p.id);
      const owner = c ? { ...p, x: c.x, z: c.z, yaw: c.yaw } : p;
      let killerD = null, survD = null;
      if (p.role === 'survivor') for (const q of S.players) if (q.role === 'killer' && !q.disguise) { const d = Math.hypot(q.x - owner.x, q.z - owner.z); if (killerD == null || d < killerD) killerD = d; }
      if (p.role === 'killer') for (const q of S.players) if (q.role === 'survivor' && q.st === 'ok') { const d = Math.hypot(q.x - owner.x, q.z - owner.z); if (survD == null || d < survD) survD = d; }
      k.update(dt, owner, { visible: !(p.st === 'ghost' && p.id !== this.myId), killerD, survD, say: (line, x, z) => this.petVoice(line, x, z) });
    }
    for (const [id, k] of this.pets) if (!S.players.some(p => p.id === id)) { k.dispose(); this.pets.delete(id); }
  }
  petReact(id, mood, time) { const k = this.pets && this.pets.get(id); if (k) k.react(mood, time); }
  petSay(id, line, gap) { const k = this.pets && this.pets.get(id); if (k) k.say(line, gap); }
  // a sidekick's voice line: played from where they stand, with a subtitle if you can hear it
  // returns the line's length in seconds, or -1 if it's out of earshot
  petVoice(line, x, z) {
    const heard = Math.hypot(x - sound.lx, z - sound.lz) < 40;
    if (!heard) return -1;
    const len = sound.clip('ted/' + line, x, z) || 2.5; // (2.5s of subtitle if audio is unavailable)
    if (this.settings.subs === false) return len;
    let el = document.getElementById('subs');
    if (!el) { el = document.createElement('div'); el.id = 'subs'; this.hud.appendChild(el); }
    const show = txt => { el.innerHTML = `<b>Ted:</b> ${String(txt).replace(/[<>&]/g, '')}`; el.classList.add('show'); };
    for (const h of this.capT || []) clearTimeout(h);
    this.capT = [];
    const caps = TED_CAPTIONS[line];
    if (caps && caps.length) for (const [at, txt] of caps) this.capT.push(setTimeout(() => show(txt), at * 1000));
    else show(TED_LINES[line]);
    clearTimeout(this.subsT); this.subsT = setTimeout(() => el.classList.remove('show'), (len + 0.8) * 1000);
    return len;
  }

  // Chucky's spare dolls (Soul Split), lying where they were dropped
  updateDolls(S) {
    this.dolls ||= new Map();
    const seen = new Set();
    for (const d of S.dolls || []) {
      seen.add(d.id);
      let o = this.dolls.get(d.id);
      // swap the stand-in for the real model once it has loaded
      if (o && !o.userData.real && chuckyReady()) { this.scene.remove(o); o = null; }
      if (!o) {
        const R = makeKiller('chucky', {});
        o = R.root; o.userData.real = !!R.chucky;
        o.rotation.set(-Math.PI / 2, 0, d.yaw, 'YXZ'); o.rotation.order = 'YXZ'; o.rotation.set(-Math.PI / 2 + 0.05, d.yaw, 0);
        o.position.set(d.x, 0.14, d.z);
        if (R.mixer) R.mixer.update(0);
        this.scene.add(o); this.dolls.set(d.id, o);
      }
    }
    for (const [id, o] of this.dolls) if (!seen.has(id)) { this.scene.remove(o); this.dolls.delete(id); }
  }

  // Patrick Bateman's thrown chainsaw: spinning in flight, idling on the ground until he fetches it
  updateSaws(dt, S) {
    this.saws ||= new Map();
    const seen = new Set();
    for (const sw of S.saws || []) {
      seen.add(sw.id);
      let m = this.saws.get(sw.id);
      if (!m) { m = makeChainsaw(); this.scene.add(m); this.saws.set(sw.id, m); m.userData.spin = 0; }
      const k = 1 - Math.exp(-dt * 25);
      m.position.x += (sw.x - m.position.x) * (m.userData.placed ? k : 1); m.position.z += (sw.z - m.position.z) * (m.userData.placed ? k : 1);
      m.position.y = sw.st === 'fly' ? sw.y : 0.1 + Math.abs(Math.sin(this.t * 40)) * 0.01;
      m.userData.placed = true;
      if (sw.st === 'fly') { m.userData.spin += dt * 22; m.rotation.set(0, Math.atan2(sw.vx, sw.vz), 0); m.userData.inner.rotation.set(m.userData.spin, 0, 0); }
      else { m.userData.inner.rotation.set(0, 0, Math.PI / 2 - 0.15); }
    }
    for (const [id, m] of this.saws) if (!seen.has(id)) { this.scene.remove(m); this.saws.delete(id); }
  }

  // ---------------- camera ----------------
  updateCamera(dt, S, me) {
    const cam = this.camera;
    if (!me) return;
    // the hiding-spot overlay (slats over the screen) follows the hiding state every frame: it used to be switched only
    // from cityCamera, which stops running the moment you climb out, so the slats stayed on the screen
    this.hideOverlay(!!(S && S.cars) && me.hide >= 0 && me.st === 'ok');
    let target = me;
    if (me.role === 'survivor' && (me.st === 'dead' || me.st === 'out')) {
      if (!this.spectate || !['ok', 'down', 'carried', 'caged'].includes(this.spectate.st)) this.cycleSpectate(true);
      this.spectate = this.spectate ? playerById(S, this.spectate.id) : null;
      target = this.spectate || nearestKiller(S, me) || me;
    }
    this.camFocus = target;
    // cinematic camera for executions (killer and victim)
    const K0 = killersOf(S).find(k => k.act && k.act.k === 'execute' && (k.id === me.id || k.act.id === me.id || k.act.id === target.id));
    const execVictim = K0 ? playerById(S, K0.act.id) : null;
    if (execVictim && (me.id === K0.id || me.id === execVictim.id || target.id === execVictim.id) && MORI[K0.char] && this.chars.get(K0.id)) {
      // 1.7.0: the execution as a short film (mori.js): cuts between shots, each shot a slow camera move
      const kc = this.chars.get(K0.id), f = K0.act.t / RULES.execTime, ms = moriShot(K0.char, f);
      const F = fwd(kc.yaw), Rx = -Math.cos(kc.yaw), Rz = Math.sin(kc.yaw), base = kc.h || 0;
      // a shot point in the killer's frame -> the world (m mirrors it to the killer's other side)
      const W = (v, m) => new THREE.Vector3(kc.x + Rx * v[0] * m + F.x * v[2], base + v[1], kc.z + Rz * v[0] * m + F.z * v[2]);
      // the camera for look point L: the shot's offset from L, turned round L by rot (the subject stays in frame), fallback = a safe angle
      const camAt = (L, c, l, m, rot) => { const o = W(c, m).sub(W(l, m)); if (rot) o.applyAxisAngle(new THREE.Vector3(0, 1, 0), rot); return L.clone().add(o); };
      if (this.moriShotI !== ms.i || this.moriFor !== execVictim.id) {
        // a new shot: film it from where there is room (walls, the house model, trees): as written, mirrored, or turned round
        // the subject; if none has room, a high wide angle over them
        const S0 = MORI[K0.char].shots[ms.i], lv = levelOf(this.M, K0.fl);
        // the two bodies: a camera inside a head or a shoulder is as bad as one inside a wall
        const vc = this.chars.get(execVictim.id), body = [];
        for (const h of [0.6, 1.25, 1.8]) body.push([new THREE.Vector3(kc.x, base + h, kc.z), 0.42]);
        if (vc && vc.rig.j) for (const jn of ['head', 'spine', 'hips']) if (vc.rig.j[jn]) body.push([vc.rig.j[jn].getWorldPosition(new THREE.Vector3()), jn === 'head' ? 0.4 : 0.36]);
        const clear = P => { let q = 1; for (const [b, r] of body) { const d = b.distanceTo(P); if (d < r) q = Math.min(q, 0.25 + 0.5 * d / r); } return q; };
        const room = (m, rot) => { let k = 1; for (const [c, l, nr] of [[S0.c0, S0.l0, true], [S0.c1, S0.l1, false]]) { const L = W(l, m), P = camAt(L, c, l, m, rot); const kr = this.camRoom(L, P, lv, nr); k = Math.min(k, kr * Math.min(1, L.distanceTo(P) / 0.9) * clear(P.clone().sub(L).multiplyScalar(kr).add(L))); } return k; }; // (a few ray casts at each cut, where a dropped frame doesn't show) // (a few ray casts at each cut, where a dropped frame doesn't show)
        let best = null;
        for (const [m, rot] of [[1, 0], [-1, 0], [1, 0.7], [-1, -0.7], [1, -0.7], [-1, 0.7], [1, 1.6], [-1, -1.6], [1, Math.PI]]) {
          const k = room(m, rot); if (!best || k > best.k + 0.02) best = { m, rot, k }; if (k >= 0.97) break;
        }
        this.moriMir = best.m; this.moriRot = best.rot; this.moriK = Math.max(0.12, best.k); this.moriHigh = best.k < 0.55;
        this.moriShotI = ms.i; this.moriFor = execVictim.id;
        if (ms.i === 0) this.moriTitle(MORI[K0.char].title, K0.id === this.myId);
      }
      let L, P;
      if (this.moriHigh) { // no room anywhere at eye level: look down on them from above, turning slowly
        L = W([0, 0.5, 0.55], 1); const a = kc.yaw + 2.4 + f * 0.6; P = new THREE.Vector3(L.x + Math.sin(a) * 1.6, base + 3.4, L.z + Math.cos(a) * 1.6);
        const k = this.camRoom(L, P, levelOf(this.M, K0.fl)); P.sub(L).multiplyScalar(Math.max(0.35, k)).add(L);
      } else { L = W(ms.look, this.moriMir); P = camAt(L, ms.cam, ms.look, this.moriMir, this.moriRot).sub(L).multiplyScalar(this.moriK).add(L); }
      P.y = Math.max(P.y, base + 0.12);
      const sh = this.shake * 0.06;
      cam.position.set(P.x + (Math.random() - 0.5) * sh, P.y + (Math.random() - 0.5) * sh, P.z + (Math.random() - 0.5) * sh);
      cam.up.set(0, 1, 0); cam.lookAt(L);
      if (ms.roll) cam.rotateZ(ms.roll * this.moriMir);
      cam.fov = ms.fov; cam.updateProjectionMatrix();
      this.shake = Math.max(0, this.shake - dt * 1.5);
      document.body.classList.add('mori');
      if (this.filmLight) { const L0 = W([0, 0.75, 0.7], 1), v = P.clone().sub(L0); v.y = 0; v.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.75 * this.moriMir); this.filmLight.position.set(L0.x + v.x * 3.4, base + 2.7, L0.z + v.z * 3.4); this.filmLight.target.position.copy(L0); this.filmLight.intensity = 8; this.filmOn = 2; }
      if (this.moriExp == null) { this.moriExp = this.renderer.toneMappingExposure; this.renderer.toneMappingExposure = this.moriExp * (this.filmLight ? 1.15 : 1.45); } // (lit a little, like a film)
      sound.listener(L.x, L.z, Math.atan2(L.x - P.x, L.z - P.z));
      return;
    }
    if (execVictim && (me.id === K0.id || me.id === execVictim.id || target.id === execVictim.id)) {
      const kc = this.chars.get(K0.id), f = K0.act.t / RULES.execTime;
      const mx = kc.x + Math.sin(kc.yaw) * 0.55, mz = kc.z + Math.cos(kc.yaw) * 0.55;
      if (this.execCamBase === undefined || this.execCamFor !== execVictim.id) { this.execCamBase = kc.yaw + Math.PI / 2 + (Math.random() < 0.5 ? 0.5 : -0.5); this.execCamFor = execVictim.id; }
      const a = this.execCamBase + f * 0.9, d = 4.6 - f * 1.2;
      let cx = mx + Math.sin(a) * d, cz = mz + Math.cos(a) * d, cy = 1.7 + Math.sin(f * Math.PI) * 0.5;
      for (let k = 0; k < 12 && pointBlocked(this.M, cx, cy, cz); k++) { cx = mx + (cx - mx) * 0.8; cz = mz + (cz - mz) * 0.8; }
      cam.position.set(cx + (Math.random() - 0.5) * this.shake * 0.1, cy, cz);
      cam.lookAt(mx, 1.25, mz);
      cam.fov = 55; cam.updateProjectionMatrix();
      this.shake = Math.max(0, this.shake - dt * 1.5);
      sound.listener(mx, mz, a + Math.PI);
      return;
    }
    this.execCamFor = null;
    if (this.moriFor != null) { this.moriFor = null; this.moriShotI = -1; document.body.classList.remove('mori'); if (this.moriExp != null) { this.renderer.toneMappingExposure = this.moriExp; this.moriExp = null; } }
    const shake = this.shake > 0 ? this.shake : 0;
    this.shake = Math.max(0, this.shake - dt * 1.5);
    const sx = (Math.random() - 0.5) * shake * 0.15, sy = (Math.random() - 0.5) * shake * 0.15;
    if (S.cars && (target.car >= 0 || target.hide >= 0)) { this.cityCamera(dt, S, me, target, sx, sy); return; }
    const tpv = me.role === 'killer' && isTpv(me);
    if (me.role === 'killer' && this.swapHeld && this.t - this.swapT > 0.18 && this.spider && S.spider) {
      // looking through Spider Mom's eyes: low to the floor, wherever she is
      const P = this.spider;
      cam.position.set(P.x + Math.sin(me.yaw) * 0.3, 0.55, P.z + Math.cos(me.yaw) * 0.3);
      cam.rotation.set(me.pitch * 0.6, me.yaw + Math.PI, 0);
      cam.fov = 95; cam.updateProjectionMatrix();
      this.teleFx = Math.max(this.teleFx || 0, 0.35);
      sound.listener(P.x, P.z, me.yaw);
      return;
    }
    if (me.role === 'killer' && !tpv) {
      const c = this.chars.get(me.id);
      const eye = me.char === 'butcher' ? 2.15 : me.char === 'wisp' ? 2.1 + Math.sin(this.t * 2) * 0.04 : 2.0;
      const bob = Math.sin(this.t * 8) * 0.035 * Math.min(1, (c?.spd || 0) / 4);
      let vy = 0;
      if (me.vault) { const v = me.vault; vy = Math.sin(Math.min(1, v.t / v.d) * Math.PI) * 0.4; }
      const stunTilt = me.stun > 0 && !(me.gamed > 0) && !(me.sawT > 0 && !me.sawed) ? Math.sin(this.t * 6) * 0.08 : 0;
      const lift = ((this.chars.get(me.id) || {}).lift || 0) - (me.gamed > 0 ? SEAT_DROP : 0); // (1.5.3: sat at the GTA VI desk)
      cam.position.set(me.x, eye + bob + vy + lift + ((c && c.h) || 0), me.z);
      cam.rotation.set(me.pitch + sy, me.yaw + Math.PI + sx, stunTilt);
      cam.fov = (this.settings.fov || 75) + (me.char === 'butcher' && me.ab === 1 ? 14 : 0) + (me.atk === 1 ? 4 : 0);
      cam.updateProjectionMatrix();
      sound.listener(me.x, me.z, me.yaw);
      return;
    }
    // third person (survivor or spectating)
    const tc = this.chars.get(target.id);
    let fx = tc ? tc.rig.root.position.x : target.x, fz = tc ? tc.rig.root.position.z : target.z;
    let h = 1.5;
    if (target.st === 'down') h = 0.75; else if (target.cr) h = 1.05; else if (target.st === 'carried') h = 1.9; else if (target.st === 'caged') h = 1.8;
    if (lookRole(target) === 'killer') h = isTpv(target) ? 1.05 : 2.2;
    if (target.disguise) h = 1.5;
    // Chucky is played over the shoulder: the camera follows his facing, mouse pitch tilts it
    // Angeline's wide sleeves fill the view from Slendrina's distance: sit higher, farther back and wider
    const wide = tpv && me.char === 'angeline';
    if (tpv) h = (me.disguise ? 1.5 : wide ? 1.12 : 1.05) + (tc && tc.lift || 0);
    else if (tc && tc.lift) h += tc.lift; // up on a web swing or a perch
    const floorH = (tc && tc.h) || 0, camL = levelOf(this.M, target.fl);
    h += floorH;
    const yaw = tpv ? me.yaw : this.camYaw, pitch = tpv ? Math.max(-0.35, Math.min(1.0, 0.28 - me.pitch * 0.8)) : this.camPitch;
    // player camera placement (Settings > Camera): shoulder, distance, height, orbit angle
    const cs = this.settings, side = cs.camSide ?? 1, orbit = (cs.camAngle || 0) * Math.PI / 180;
    h += cs.camHeight || 0;
    const dist = (tpv ? (wide ? 3.3 : 2.5) : target.st === 'caged' ? 3.6 : 3.1) * (cs.camDist || 1);
    const cy = yaw + orbit;
    const back = { x: -Math.sin(cy) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(cy) * Math.cos(pitch) };
    const right = { x: -Math.cos(yaw), z: Math.sin(yaw) };
    const sideOff = (tpv ? (wide ? 0.75 : 0.32) : 0.42) * side;
    const piv = { x: fx + right.x * sideOff, y: h, z: fz + right.z * sideOff };
    // pull in if a wall is in the way
    let dd = dist;
    for (let d = 0.3; d <= dist; d += 0.15) {
      // (also a little lower: some walls are drawn taller than their collision box, and the camera ended up inside them)
      const cx = piv.x + back.x * d, cy = piv.y + back.y * d - floorH, cz = piv.z + back.z * d;
      // (and the edge of the map counts as a wall: past it there's nothing to bump into but the outside of the yard wall)
      const edge = (this.M.half || HALF) - 0.5;
      if (pointBlocked(camL, cx, cy, cz) || pointBlocked(camL, cx, Math.max(0.06, cy - 0.7), cz) || Math.abs(cx) > edge || Math.abs(cz) > edge) { dd = Math.max(0.35, d - 0.25); break; }
    }
    // the house model itself (some of it, like the broken gate, has no collision box): a ray from her to the camera,
    // ~15 times a second
    if (this.W && this.W.glb) {
      this.camRayT = (this.camRayT || 0) - dt;
      if (this.camRayT <= 0) {
        this.camRayT = 0.066;
        const rc = this.camRay ||= new THREE.Raycaster(), o = new THREE.Vector3(piv.x, piv.y, piv.z), dv = new THREE.Vector3(back.x, back.y, back.z).normalize();
        rc.set(o, dv); rc.near = 0.2; rc.far = dist + 0.35;
        const hit = rc.intersectObject(this.W.glb, true)[0];
        this.camHit = hit ? hit.distance : null;
      }
      if (this.camHit != null) dd = Math.min(dd, Math.max(0.35, this.camHit - 0.35));
    }
    this.camDist = this.camDist === undefined ? dd : (dd < this.camDist ? dd : this.camDist + (dd - this.camDist) * Math.min(1, dt * 4));
    const d = this.camDist;
    cam.position.set(piv.x + back.x * d + sx, Math.max(0.25 + floorH, piv.y + back.y * d) + sy, piv.z + back.z * d);
    cam.lookAt(piv.x, piv.y + 0.05, piv.z);
    cam.fov = this.settings.fov || 75; cam.updateProjectionMatrix();
    sound.listener(fx, fz, yaw);
  }
  // Slendrina's Father: his lashes (a black whip of tendrils that snaps out and withers), and the static on a
  // survivor's screen while he is close and in sight (stronger the longer they look)
  updateFatherFx(dt, S, me) {
    for (const L of this.lashes || []) {
      L.t += dt; const f = L.t / 0.45;
      L.m.scale.set(Math.max(0.05, 1 - f), Math.min(1, L.t / 0.08), Math.max(0.05, 1 - f)); L.m.material.opacity = Math.max(0, 1 - f);
      if (f >= 1) { this.scene.remove(L.m); L.done = true; }
    }
    if (this.lashes) this.lashes = this.lashes.filter(L => !L.done);
    let st = 0;
    if (me && me.role === 'survivor' && me.st === 'ok') for (const K of S.players) {
      if (K.role !== 'killer' || K.char !== 'father') continue;
      const d = Math.hypot(K.x - me.x, K.z - me.z), R = KILLERS.father.feature.radius;
      if (d < R && levelsMeet(K, me) && !losBlocked(this.M, me.x, me.z, K.x, K.z, 1.2)) st = Math.max(st, (1 - d / R) * 0.55 + (me.sta || 0) / KILLERS.father.feature.need * 0.45);
    }
    this.staticK = (this.staticK || 0) + (st - (this.staticK || 0)) * Math.min(1, dt * 5);
    sound.noiseLoop(this.staticK > 0.02 ? Math.min(1, this.staticK) : 0);
    let ov = this.staticEl;
    if (!ov && this.staticK > 0.02) { ov = this.staticEl = document.getElementById('staticov') || document.createElement('div'); ov.id = 'staticov'; document.body.appendChild(ov); }
    if (ov) { ov.style.opacity = this.staticK > 0.02 ? Math.min(0.85, this.staticK).toFixed(2) : '0'; ov.style.backgroundPosition = `${(Math.random() * 200) | 0}px ${(Math.random() * 200) | 0}px`; }
  }
  // The Pages: each generator is drawn as a page nailed to a post (a light flickers on it until it is taken)
  updatePages(S, dt) {
    if (!this.pages) {
      const R = (i => () => ((i = (i * 16807) % 2147483647) / 2147483647))(7), lines = ['ALWAYS WATCHES', 'NO EYES', 'LEAVE ME ALONE', 'HE IS TALL', "DON'T LOOK", 'FOLLOWS', 'CAN\'T RUN', 'HELP ME'];
      this.pages = this.M.gens.map((g, i) => {
        const o = this.W.gens[i], au = o.userData.aura;
        o.traverse(m => { if (m.isMesh && m !== au) m.visible = false; });
        if (au) { au.geometry = new THREE.BoxGeometry(0.5, 0.62, 0.12); au.position.set(0, 1.35, 0.09); au.scale.setScalar(1); au.rotation.set(0, 0, 0); } // (the outline of the page)
        const c = document.createElement('canvas'); c.width = 128; c.height = 160; const x = c.getContext('2d');
        x.fillStyle = '#e8e4d8'; x.fillRect(0, 0, 128, 160); x.strokeStyle = '#1a1a1a'; x.lineWidth = 3;
        for (let k = 0; k < 14; k++) { x.beginPath(); x.moveTo(10 + R() * 108, 60 + R() * 90); x.lineTo(10 + R() * 108, 60 + R() * 90); x.stroke(); }
        x.beginPath(); x.ellipse(64, 95, 14, 40, 0, 0, 7); x.stroke(); x.beginPath(); x.arc(64, 48, 11, 0, 7); x.stroke();
        x.fillStyle = '#111'; x.font = 'bold 15px serif'; x.textAlign = 'center'; x.fillText(lines[i % lines.length], 64, 22);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        const grp = new THREE.Group(); grp.position.set(g.x, 0, g.z); grp.rotation.y = g.rot || 0;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.7, 0.16), new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 1 })); post.position.y = 0.85; post.castShadow = true; grp.add(post);
        const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x302820, emissiveMap: t })); paper.position.set(0, 1.35, 0.09); grp.add(paper);
        const glow = new THREE.PointLight(0xe8e0c8, 2.2, 5, 1.6); glow.position.set(0, 1.5, 0.6); grp.add(glow);
        this.scene.add(grp);
        return { grp, paper, glow };
      });
    }
    this.pages.forEach((P, i) => {
      const gs = S.gens[i]; P.paper.visible = !gs.done; P.glow.intensity = gs.done ? 0 : 2.2 * (0.8 + Math.sin(this.t * 3 + i) * 0.2);
      P.paper.rotation.z = gs.n > 0 ? Math.sin(this.t * 14) * 0.05 * gs.p : 0;
      this.W.genLights[i].intensity = 0; // (no generator glow)
    });
    // the fog closes in with every page
    if (this.scene.fog && this.scene.fog.density != null) { this.fog0 ??= this.scene.fog.density; this.scene.fog.density = this.fog0 * (1 + (S.gensDone || 0) * 0.12); }
  }
  lashFx(e) {
    const len = Math.max(0.6, e.len || 1), g = new THREE.CylinderGeometry(0.02, 0.09, len, 6); g.translate(0, len / 2, 0); g.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true }));
    const kc = this.chars.get(e.id), x = kc ? kc.x : e.x, z = kc ? kc.z : e.z;
    m.position.set(x + Math.sin(e.yaw) * 0.3, 1.75, z + Math.cos(e.yaw) * 0.3); m.rotation.y = e.yaw; m.rotation.x = 0.08;
    this.scene.add(m); (this.lashes ||= []).push({ m, t: 0 });
  }

  hideOverlay(on) {
    if (!on && !this.hideOvOn) return;
    let ov = document.getElementById('hideov');
    if (!ov) { ov = document.createElement('div'); ov.id = 'hideov'; document.body.appendChild(ov); }
    ov.classList.toggle('on', on); this.hideOvOn = on;
  }
  // City Mode: a chase camera behind the car; from inside a hiding spot, a peek out through the gap
  cityCamera(dt, S, me, target, sx, sy) {
    const cam = this.camera, C = this.W.city, mine = target === me;
    if (mine && this.t - (this.mouseT || 0) > 1.6) this.carOrbit = (this.carOrbit || 0) * Math.exp(-dt * 2.2);
    const orbit = mine ? this.carOrbit || 0 : 0, pitch = mine ? this.carPitch ?? 0.22 : 0.22;
    if (target.car >= 0) {
      const o = C && C.cars[target.car], cx = o ? o.x : target.x, cz = o ? o.z : target.z, yaw = (o ? o.y : target.yaw) + orbit;
      const dist = 6.6, bx = -Math.sin(yaw) * Math.cos(pitch), by = Math.sin(pitch), bz = -Math.cos(yaw) * Math.cos(pitch);
      let d = dist;
      for (let k = 0.8; k <= dist; k += 0.2) if (pointBlocked(this.M, cx + bx * k, 1.7 + by * k, cz + bz * k)) { d = Math.max(1.4, k - 0.3); break; }
      cam.position.set(cx + bx * d + sx, Math.max(0.7, 1.7 + by * d) + sy, cz + bz * d);
      cam.lookAt(cx + Math.sin(yaw) * 2.5, 1.15, cz + Math.cos(yaw) * 2.5);
      cam.fov = (this.settings.fov || 75) + Math.min(14, Math.abs(mine && this.drive ? this.drive.v : 0) * 0.9); cam.updateProjectionMatrix();
      sound.listener(cx, cz, yaw);
      return;
    }
    const h = this.M.hides[target.hide], K = HIDE_KINDS[h.kind], ext = (K.r || K.hz) + 0.06;
    const ey = h.kind === 'toilet' ? 1.55 : Math.max(0.75, K.h - 0.28), yaw = h.yaw + Math.max(-1.1, Math.min(1.1, orbit));
    const px = h.x + Math.sin(h.yaw) * ext, pz = h.z + Math.cos(h.yaw) * ext;
    cam.position.set(px, ey, pz);
    cam.lookAt(px + Math.sin(yaw) * 3, ey - 0.25 - (pitch - 0.22) * 1.5, pz + Math.cos(yaw) * 3);
    cam.fov = 70; cam.updateProjectionMatrix();
    sound.listener(px, pz, yaw);
  }

  // how much of the line from the subject L to the camera spot P is free (1 = all of it): walls, trees, the house model
  camRoom(L, P, lv = this.M, near = true) {
    let k = 1;
    for (let i = 1; i <= 14; i++) { const t = i / 14, x = L.x + (P.x - L.x) * t, y = L.y + (P.y - L.y) * t, z = L.z + (P.z - L.z) * t; if (pointBlocked(lv, x, y, z)) { k = Math.max(0.12, (i - 1.5) / 14); break; } }
    if (this.W && this.W.glb) {
      const rc = this.camRay ||= new THREE.Raycaster(), d = P.clone().sub(L), len = d.length();
      rc.set(L, d.normalize()); rc.near = 0.1; rc.far = len + 0.3;
      const hit = rc.intersectObject(this.W.glb, true)[0];
      if (hit) k = Math.min(k, Math.max(0.12, (hit.distance - 0.3) / len));
      // a wall or roof edge right beside the camera fills the frame with black: count it against the spot
      if (near) { const Pk = L.clone().add(P.clone().sub(L).multiplyScalar(k)), side = new THREE.Vector3(-(P.z - L.z), 0, P.x - L.x).normalize();
      for (const dv of [side, side.clone().negate(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0)]) {
        rc.set(Pk, dv); rc.near = 0; rc.far = 0.55;
        if (rc.intersectObject(this.W.glb, true).length) k *= 0.8;
      } }
    }
    return k;
  }
  // the execution's name in the corner as it starts, like a title card
  moriTitle(name, mine) {
    let el = document.getElementById('mori-title');
    if (!el) { el = document.createElement('div'); el.id = 'mori-title'; document.body.appendChild(el); }
    el.innerHTML = `<small>${mine ? 'Execution' : 'Executed'}</small><b>${esc(name)}</b>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  execFx(victim, K, f, ch, pos) {
    const key = victim.id + ':' + (victim.stage || 0);
    if (!this.execFired || this.execFired.key !== key) this.execFired = { key, s: new Set(), pool: 0 };
    const once = (k, at, fn) => { if (f >= at && !this.execFired.s.has(k)) { this.execFired.s.add(k); fn(); } };
    if (MORI[ch]) { this.moriFx(victim, K, f, ch, pos, once); return; } // (1.7.0)
    this.execGore(victim, K, f, ch, pos, once);
    const pitch = ({ mara: 1.15, eli: 0.75, june: 1.3, tomas: 0.8 }[victim.char] || 1);
    const mine = victim.id === this.myId || K.id === this.myId;
    const bloodAt = (n, y = 1.1) => { this.blood.spawn(pos.x, pos.y + y, pos.z, n, 0x6a0303, 3.2, 1.4, -9.8, 1.4); this.blood.spawn(pos.x, pos.y + y, pos.z, Math.floor(n / 3), 0x3a0101, 1.2, 1.4, -9.8, 0.5); if (this.decals) this.decals.add(pos.x + (Math.random() - 0.5) * 0.6, pos.z + (Math.random() - 0.5) * 0.6, 0.9 + n / 80, Math.random() < 0.5 ? 0 : 2); };
    if (ch === 'chucky') {
      once('hi', 0.03, () => { sound.play('laugh', pos.x, pos.z); if (mine) this.feed('"We\'re friends till the end!"', 'big'); });
      once('scream', 0.2, () => sound.play('scream', pos.x, pos.z, { pitch, len: 1.6 }));
      for (let i = 0; i < 7; i++) once('stab' + i, 0.3 + i * 0.075, () => { bloodAt(25, 0.25); sound.play('thunk', pos.x, pos.z); if (mine) this.shake = 0.4 + i * 0.06; });
      once('done', 0.92, () => { sound.play('laugh', pos.x, pos.z); if (mine) this.flash = 0.6; });
    } else if (ch === 'granny') {
      // Bedtime Trap: forced to their knees, a trap is set in front of them, face shoved into it
      const F = fwd(K.yaw || 0);
      once('kneel', 0.04, () => { sound.play('thud', pos.x, pos.z); if (mine) this.feed('"Time for bed…"', 'big'); });
      once('set', 0.14, () => {
        if (this.execTrap) this.scene.remove(this.execTrap);
        const g = makeExecTrap(); g.position.set(pos.x + F.x * 0.78, 0.02, pos.z + F.z * 0.78); g.rotation.y = K.yaw || 0;
        this.scene.add(g); this.execTrap = g; this.execTrapKey = key; sound.play('click', pos.x, pos.z);
      });
      once('scream', 0.32, () => sound.play('scream', pos.x, pos.z, { pitch, len: 1.4 }));
      once('shove', 0.42, () => sound.play('swing', pos.x, pos.z));
      once('snap', 0.55, () => {
        const tx = pos.x + F.x * 0.78, tz = pos.z + F.z * 0.78;
        this.blood.spawn(tx, 0.25, tz, 120, 0x6a0303, 3.4, 1.6, -9.8, 1.4); this.blood.spawn(tx, 0.25, tz, 40, 0x3a0101, 1.2, 1.4, -9.8, 0.5);
        if (this.decals) { this.decals.add(tx, tz, 1.4, 0); this.decals.add(tx + (Math.random() - 0.5) * 0.5, tz + (Math.random() - 0.5) * 0.5, 0.9, 2); }
        sound.play('thunk', tx, tz); sound.play('break', tx, tz); sound.play('hit', pos.x, pos.z, { pitch, down: true });
        if (mine) { this.shake = 1.1; this.flash = 0.8; }
      });
      if (this.execTrap && this.execTrap.userData.close) this.execTrap.userData.close(Math.max(0, Math.min(0.9, (f - 0.53) / 0.03 * 0.9)));
      if (f > 0.56 && f < 0.85 && Math.random() < 0.3) this.blood.spawn(pos.x + F.x * 0.78, 0.15, pos.z + F.z * 0.78, 3, 0x5a0404, 0.5, 1, -9, 0.3);
      once('done', 0.9, () => { if (mine) this.feed('"Sweet dreams."', 'big'); });
    } else if (ch === 'bateman') {
      once('lecture', 0.04, () => { if (mine) this.feed('"Do you like Huey Lewis and the News?"', 'big'); });
      once('scream', 0.22, () => sound.play('scream', pos.x, pos.z, { pitch, len: 1.2 }));
      once('hip', 0.35, () => { if (mine) this.feed('"Hip to be square!"', 'big'); sound.play('swing', pos.x, pos.z); });
      once('chop1', 0.5, () => { bloodAt(80); sound.play('thunk', pos.x, pos.z); sound.play('hit', pos.x, pos.z, { pitch, down: true }); if (mine) this.shake = 0.7; });
      once('chop2', 0.72, () => { bloodAt(130); sound.play('thunk', pos.x, pos.z); if (mine) { this.shake = 1; this.flash = 0.8; } });
      once('drop', 0.9, () => sound.play('drop', pos.x, pos.z));
    } else if (ch === 'butcher') {
      once('scream', 0.22, () => sound.play('scream', pos.x, pos.z, { pitch, len: 1.2 }));
      once('chop1', 0.5, () => { bloodAt(70); sound.play('thunk', pos.x, pos.z); sound.play('hit', pos.x, pos.z, { pitch, down: true }); if (mine) this.shake = 0.7; });
      once('chop2', 0.72, () => { bloodAt(120); sound.play('thunk', pos.x, pos.z); sound.play('break', pos.x, pos.z); if (mine) { this.shake = 1; this.flash = 0.8; } });
      once('drop', 0.9, () => sound.play('drop', pos.x, pos.z));
    } else if (ch === 'wisp') {
      once('scream', 0.12, () => sound.play('scream', pos.x, pos.z, { pitch: pitch * 1.1, len: 1.6 }));
      once('fade', 0.5, () => sound.play('fade', pos.x, pos.z, { on: true }));
      if (f > 0.3 && f < 0.95) this.sparks.spawn(pos.x, pos.y + 1.4, pos.z, 3, 0x7ff0ff, 0.8, 1.2, 0.6, 0.6, 1.5);
      once('burst', 0.95, () => { this.sparks.spawn(pos.x, pos.y + 1.0, pos.z, 120, 0x9ff6ff, 2.5, 1.6, 0.3, 1.5); sound.play('fade', pos.x, pos.z, { on: false }); if (mine) this.flash = 0.4; });
    } else if (ch === 'foreman') {
      once('reach', 0.12, () => sound.play('swing', pos.x, pos.z));
      once('hook', 0.3, () => { bloodAt(110, 0.9); sound.play('kick', pos.x, pos.z); sound.play('scream', pos.x, pos.z, { pitch, len: 1.8 }); if (mine) { this.shake = 1; this.flash = 0.7; } });
      once('lift', 0.45, () => sound.play('thud', pos.x, pos.z));
      if (f > 0.55 && f < 0.95) this.smoke.spawn(pos.x, pos.y + 0.6, pos.z, 2, 0x050505, 0.5, 2.2, 0.4, 0.5);
      if (f > 0.3 && f < 0.6 && Math.random() < 0.35) this.blood.spawn(pos.x, pos.y + 0.9, pos.z, 2, 0x5a0404, 0.4, 1, -9, 0.2);
      once('gone', 0.9, () => { sound.play('sacrifice'); if (mine) this.feed('HEADCOUNT MUST BE MAINTAINED.', 'big'); });
    } else {
      once('raise', 0.05, () => sound.play('swing', pos.x, pos.z));
      once('stab', 0.32, () => { bloodAt(90, 0.3); sound.play('thunk', pos.x, pos.z); sound.play('scream', pos.x, pos.z, { pitch, len: 1.5 }); if (mine) { this.shake = 0.9; this.flash = 0.6; } });
      once('hoist', 0.5, () => sound.play('roar', pos.x, pos.z));
      if (f > 0.42 && f < 0.86 && Math.random() < 0.3) this.blood.spawn(pos.x, pos.y + 0.9, pos.z, 2, 0x5a0404, 0.3, 1, -9, 0.2);
      once('toss', 0.88, () => { sound.play('drop', pos.x, pos.z); bloodAt(30, 0.2); });
    }
  }

  // 1.7.0: the sounds and the gore on each beat of the six killers' executions (their choreography and camera: mori.js)
  // 1.9.0: rewritten for the new films (mori.js): what the blows do, on the beat
  moriFx(victim, K, f, ch, pos, once) {
    const c = this.chars.get(victim.id), kc = this.chars.get(K.id); if (!c || !kc) return;
    const R = c.rig, G = R.gore, F = fwd(kc.yaw), Rt = { x: -Math.cos(kc.yaw), z: Math.sin(kc.yaw) }, gy = kc.h || 0;
    const mine = victim.id === this.myId || K.id === this.myId, pitch = ({ mara: 1.15, eli: 0.75, june: 1.3, tomas: 0.8 }[victim.char] || 1);
    const V = (x, y, z) => new THREE.Vector3(x, y, z), KJ = rigOf(kc.rig);
    const at = (r, u, d) => V(kc.x + Rt.x * r + F.x * d, gy + u, kc.z + Rt.z * r + F.z * d); // killer's frame -> world
    const jw = (n, up = 0, off = null) => { const j = R.j && R.j[n]; let v; if (j) { v = off ? V(...off).applyMatrix4((j.updateWorldMatrix(true, false), j.matrixWorld)) : j.getWorldPosition(V()); } else v = V(pos.x, pos.y + 1.2, pos.z); v.y += up; return v; };
    const say = t => { if (mine) this.feed(t, 'big'); };
    const hard = (s = 1, stop = 0.22) => { if (mine) { this.shake = Math.max(this.shake, s); this.hitStop = Math.max(this.hitStop || 0, stop); } };
    const KG = this.sheets || kc.rig.kGore !== undefined ? (kc.rig.kGore !== undefined ? kc.rig.kGore : this.sheets ? killerBlood(kc.rig, [KJ.R[2], KJ.L[2], KJ.spine2 || KJ.spine]) : null) : null;
    const stain = (...bones) => { if (KG) for (const [b, r2, k] of bones) if (b) KG.on(b, r2, k); if (K.id === this.myId && this.view) this.view.userData.bloody = 1; };
    this.blood.ground = gy;
    // blood leaving at p along (dx, up, dz): the sheet, the drops, the stains where it lands, pieces of them
    const gush = (p, dx, dz, n, sp = 4, gib = 0, up = 0.45, sheet = 0.45) => {
      if (this.sheets && sheet) this.sheets.burst(p.x, p.y, p.z, dx, up, dz, Math.min(7, 2 + Math.round(n / 22)), sheet);
      this.blood.spray(p.x, p.y, p.z, Math.ceil(n * 1.3), 0x7a0404, dx, dz, sp, 1.5); this.blood.spawn(p.x, p.y, p.z, Math.ceil(n / 5), 0x4a0202, sp * 0.4, 1.3, -9.8, 0.6, up);
      if (gib) this.gibs.burst(p.x, p.y, p.z, gib, dx, dz, sp * 0.7, gy);
      const a = Math.atan2(dx, dz); for (let i = 0; i < 2 + n / 45; i++) { const q = 0.4 + Math.random() * 1.5, w = (Math.random() - 0.5) * 0.7; this.decals.add(p.x + (dx + w * dz) * q, p.z + (dz - w * dx) * q, 0.45 + Math.random() * 0.75, i === 0 ? 0 : 2, a - Math.PI / 2, gy); }
    };
    const E = this.execFired;
    // a pool: one stain that keeps growing while they bleed (not a stack of them), fed at its edge
    const pool = (key, p, from, size, rate = 1) => { if (f < from) return; E.pools ||= {}; let P = E.pools[key]; if (!P) { P = E.pools[key] = { k: this.decals.i % this.decals.max }; this.decals.add(p.x, p.z, 0.05, 1, undefined, gy); P.d = this.decals.list[P.k]; P.d.grow = 1; } const s = size * Math.pow(Math.min(1, (f - from) * rate / (1 - from)), 0.55); if (this.decals.list[P.k] === P.d && s > P.d.size) { P.d.size = s; P.d.age = Math.min(P.d.age, 2); this.decals.place(P.k); } };
    const drip = (p, n = 1, sp = 0.12) => this.blood.spawn(p.x + (Math.random() - 0.5) * 0.05, p.y, p.z + (Math.random() - 0.5) * 0.05, n, 0x4a0202, sp, 1.4, -9.8, 0.08, 0.05);
    // a heart still going: each beat weaker than the last
    const pulse = (from, to) => { if (f < from || f > to) return 0; const b = (f - from) * RULES.execTime * 1.9, n = Math.floor(b), k = 1 - (f - from) / (to - from); if (E.beat !== n) { E.beat = n; return k; } return 0; };
    const dead = (from, by) => { if (G && G.pale) G.pale(Math.max(0, Math.min(1, (f - from) / by)) * 0.85); };
    if (ch === 'granny') {
      const tp = at(TRAP[0], 0.16, TRAP[2]), dx = Rt.x * TRAP[0] + F.x * 0.35, dz = Rt.z * TRAP[0] + F.z * 0.35, dl = Math.hypot(dx, dz) || 1, D = { x: dx / dl, z: dz / dl };
      once('kneel', 0.02, () => { sound.play('grunt', kc.x, kc.z); say('"Time for bed…"'); });
      once('grab', 0.17, () => { sound.play('pickup', pos.x, pos.z); });
      once('gasp', 0.23, () => sound.play('scream', pos.x, pos.z, { pitch, len: 0.6 }));
      once('set', 0.12, () => {
        if (this.execTrap) this.scene.remove(this.execTrap);
        const g = makeExecTrap(); g.position.set(tp.x, gy + 0.02, tp.z); g.rotation.y = Math.atan2(D.x, D.z);
        this.scene.add(g); this.execTrap = g; this.execTrapKey = victim.id; sound.play('trapset', tp.x, tp.z);
      });
      once('scream', 0.4, () => sound.play('scream', pos.x, pos.z, { pitch, len: 1.4 }));
      once('shove', 0.5, () => { sound.play('swing', pos.x, pos.z); sound.play('grunt', kc.x, kc.z); });
      if (this.execTrap && this.execTrap.userData.close) this.execTrap.userData.close(Math.max(0, Math.min(0.9, (f - 0.548) / 0.012 * 0.9)));
      once('snap', 0.555, () => {
        const p = jw('head', 0, [0, 0.08, 0.1]); gush(p, D.x, D.z, 130, 3.4, 12, 0.5, 0.5); gush(p, -D.z, D.x, 60, 2.6, 3, 0.35, 0.4); gush(p, D.z, -D.x, 60, 2.6, 3, 0.35, 0.4);
        if (G) { jointWound(G, 'head', V(0.045, 0.1, 0.075), 0.055, { drip: 0.3, grow: 0.1, cut: { dir: V(0.25, 1, -0.2).normalize(), len: 0.055, w: 0.016 } }); jointWound(G, 'head', V(-0.05, 0.09, 0.07), 0.055, { drip: 0.34, grow: 0.1, cut: { dir: V(-0.3, 1, -0.25).normalize(), len: 0.06, w: 0.018 } }); jointWound(G, 'head', V(0, 0.02, 0.09), 0.06, { drip: 0.4, grow: 0.4 }); jointWound(G, 'spine', V(0, 0.42, 0.11), 0.09, { drip: 0.35, grow: 0.8 }); G.all = 0.35; }
        sound.play('trap', tp.x, tp.z); sound.play('hit', pos.x, pos.z, { down: true }); hard(1.2, 0.3); if (victim.id === this.myId) this.splat(1); stain([KJ.L[2], 0.12], [KJ.R[2], 0.06]);
      });
      { const k = pulse(0.57, 0.8); if (k) { const p = jw('head', 0, [0, 0.07, 0.1]); this.blood.spray(p.x, p.y, p.z, Math.ceil(16 * k), 0x7a0404, D.x + (Math.random() - 0.5) * 0.6, D.z + (Math.random() - 0.5) * 0.6, 1.2 + 1.4 * k, 0.9); } }
      if (f > 0.57 && Math.random() < 0.5) drip(jw('head', 0, [0, 0.08, 0.1]));
      pool('a', tp, 0.565, 1.9); dead(0.62, 0.25);
      once('done', 0.86, () => say('"Sweet dreams."'));
    } else if (ch === 'grandpa') {
      once('pin', 0.03, () => { sound.play('grunt', kc.x, kc.z); say('"Stay down."'); }); once('roll', 0.12, () => sound.play('thud', pos.x, pos.z));
      once('beg', 0.24, () => sound.play('scream', pos.x, pos.z, { pitch, len: 0.6 })); once('pump1', 0.31, () => sound.play('rack', kc.x, kc.z)); once('beg2', 0.42, () => sound.play('scream', pos.x, pos.z, { pitch, len: 1.2 }));
      const blast = (pt, head) => {
        const m = at(0.05, 0.95, 0.75); this.sparks.spawn(m.x, m.y, m.z, 22, 0xffd27a, 3, 0.1, -2, 0.4); this.smoke.spawn(m.x, m.y, m.z, 4, 0x6a6a70, 0.7, 1.3, 0.5, 0.6);
        sound.one('shotgun', kc.x, kc.z); sound.play('hit', pt.x, pt.z, { down: true });
        gush(pt, F.x, F.z, 150, 4.6, head ? 11 : 9, 0.4, 0.6); for (const s of [-1, 1]) gush(pt, F.x * 0.5 + Rt.x * s * 0.85, F.z * 0.5 + Rt.z * s * 0.85, 60, 3.4, 3, 0.35, 0.4);
        hard(1.3, 0.3); if (victim.id === this.myId) this.splat(1); stain([KJ.spine2 || KJ.spine, 0.1, 0.8], [KJ.L[2], 0.07]);
      };
      once('blast1', 0.482, () => { blast(jw('spine', 0, [0, 0.3, 0.12]), false);
        if (G) { G.add(torsoPoint(G, 0.05, 0.55), 0.12, { cut: { dir: V(1, 0.3, 0).normalize(), len: 0.034, w: 0.034 }, drip: 0.3, grow: 0.3 }); for (let i = 0; i < 4; i++) { const a = -0.55 + i * 0.36; G.add(torsoPoint(G, a, 0.35 + Math.random() * 0.42), 0.04 + Math.random() * 0.02, { cut: { dir: V(1, 0, 0), len: 0.007, w: 0.008 }, drip: 0.16, grow: 0.5 }); } G.all = 0.3; } });
      once('gurgle', 0.55, () => sound.play('scream', pos.x, pos.z, { pitch, len: 0.5 })); once('pump2', 0.6, () => sound.play('rack', kc.x, kc.z));
      once('blast2', 0.742, () => { blast(jw('head', 0, [0, 0.12, 0.06]), true);
        if (G) { jointWound(G, 'head', V(0.03, 0.14, 0.07), 0.1, { drip: 0.25, grow: 0.15, cut: { dir: V(0.6, 0.8, 0).normalize(), len: 0.045, w: 0.036 } }); jointWound(G, 'head', V(-0.03, 0.1, -0.07), 0.12, { drip: 0.2, grow: 0.3 }); G.all = 0.45; } });
      { const k = pulse(0.5, 0.735); if (k) { const p = jw('spine', 0, [0, 0.3, 0.14]); this.blood.spawn(p.x, p.y, p.z, Math.ceil(12 * k), 0x7a0404, 0.6 + 0.8 * k, 0.9, -9.8, 0.2, 1.5 * k); } }
      pool('a', jw('spine', 0, [0, 0.25, 0]), 0.5, 1.7); pool('b', jw('head', 0, [0, 0.12, 0]), 0.755, 1.35, 1.3); dead(0.76, 0.2);
      once('done', 0.86, () => say('"Last round."'));
    } else if (ch === 'slendrina') {
      once('rise', 0.03, () => sound.play('whisper', kc.x, kc.z)); once('lift', 0.17, () => { sound.play('fade', pos.x, pos.z, { on: true }); sound.play('scream', pos.x, pos.z, { pitch, len: 0.6 }); });
      once('look', 0.32, () => { say('"Look at me."'); sound.play('whisper', kc.x, kc.z, { pitch: 0.8 }); }); once('choke', 0.46, () => sound.play('scream', pos.x, pos.z, { pitch, len: 0.5 }));
      once('eyes', 0.42, () => { if (G) for (const sx of [-0.033, 0.033]) jointWound(G, 'head', V(sx, 0.095, 0.092), 0.02, { drip: 0.22, grow: 1.4 }); });
      once('nose', 0.52, () => { if (G) { jointWound(G, 'head', V(0.004, 0.055, 0.105), 0.017, { drip: 0.16, grow: 1.4 }); jointWound(G, 'head', V(0.08, 0.075, 0.0), 0.017, { drip: 0.25, grow: 1.6 }); } });
      if (f > 0.5 && f < 0.74 && Math.random() < 0.18) drip(jw('head', 0, [0, 0, 0.1]));
      once('snap', 0.72, () => { sound.play('trap', pos.x, pos.z, { vol: 0.35 }); sound.play('hit', pos.x, pos.z, { down: true, vol: 0.8 }); const m = jw('head', 0, [0, 0.03, 0.1]); gush(m, -F.x * 0.4 + Rt.x * 0.8, -F.z * 0.4 + Rt.z * 0.8, 26, 1.6, 0, 0.05, 0.13);
        if (G) { jointWound(G, 'head', V(0.05, -0.045, 0.045), 0.045, { drip: 0.35, grow: 0.5, cut: { dir: V(1, 0.15, -0.4).normalize(), len: 0.035, w: 0.007 } }); jointWound(G, 'head', V(0, 0.025, 0.098), 0.026, { drip: 0.3, grow: 0.4 }); G.all = 0.06; } hard(1, 0.28); if (victim.id === this.myId) this.splat(0.7); });
      once('feet', 0.8, () => sound.play('step', pos.x, pos.z, { vol: 0.4 })); once('drop', 0.925, () => sound.play('thud', pos.x, pos.z)); pool('a', jw('head'), 0.935, 0.7); dead(0.74, 0.2);
    } else if (ch === 'angeline') {
      once('hush', 0.03, () => sound.play('whisper', kc.x, kc.z)); once('cry', 0.12, () => sound.play('scream', pos.x, pos.z, { pitch, len: 0.5 })); once('say', 0.24, () => say('"Hush now…"')); once('hum2', 0.36, () => sound.play('whisper', kc.x, kc.z, { pitch: 1.2 }));
      const back = () => jw('spine', 0, [0.03, 0.31, -0.13]);
      once('claws', 0.549, () => { const p = back(); gush(p, F.x, F.z, 130, 3.8, 8, 0.5, 0.55); const p2 = jw('spine', 0, [0, 0.3, 0.14]); gush(p2, -F.x, -F.z, 40, 1.8, 0, 0.2, 0.28);
        sound.play('hit', p.x, p.z, { down: true }); sound.play('trap', p.x, p.z, { vol: 0.3 }); sound.play('scream', pos.x, pos.z, { pitch, len: 1.4 });
        if (G) { for (let i = 0; i < 4; i++) G.add(torsoPoint(G, Math.PI - 0.42 + i * 0.27, 0.6 - i * 0.03), 0.055, { cut: { dir: V(0.12, 1, 0).normalize(), len: 0.05 + Math.random() * 0.02, w: 0.0105 }, drip: 0.45, grow: 0.25 }); jointWound(G, 'head', V(0, 0.025, 0.098), 0.022, { drip: 0.3, grow: 1.6 }); G.all = 0.2; }
        hard(1.1, 0.28); if (victim.id === this.myId) this.splat(1); stain([KJ.R[2], 0.2], [KJ.R[1], 0.12], [KJ.L[2], 0.08], [KJ.spine2 || KJ.spine, 0.16, 0.9]); });
      { const k = pulse(0.565, 0.82); if (k) { const p = back(); this.blood.spray(p.x, p.y, p.z, Math.ceil(16 * k), 0x7a0404, F.x + (Math.random() - 0.5) * 0.5, F.z + (Math.random() - 0.5) * 0.5, 1 + 1.6 * k, 0.8); } } if (f > 0.56 && f < 0.92 && Math.random() < 0.4) drip(back());
      once('knees', 0.84, () => sound.play('thud', pos.x, pos.z, { vol: 0.6 })); once('fall', 0.932, () => sound.play('thud', pos.x, pos.z)); pool('a', at(0, 0, 1.0), 0.58, 1.9); dead(0.7, 0.2);
    } else if (ch === 'nosferatu') {
      once('grab', 0.1, () => { sound.play('grunt', kc.x, kc.z); sound.play('pickup', pos.x, pos.z); }); once('up', 0.17, () => sound.play('scream', pos.x, pos.z, { pitch, len: 0.6 })); once('say', 0.22, () => say('"Be still."'));
      const neck = (o = 0) => jw('head', 0, [-0.06, -0.04, 0.02 + o]);
      once('bite', 0.325, () => { const p = neck(); gush(p, Rt.x * 0.9 + F.x * 0.4, Rt.z * 0.9 + F.z * 0.4, 46, 2.6, 0, 0.3, 0.26); sound.play('hit', p.x, p.z, { vol: 0.7 }); sound.play('scream', pos.x, pos.z, { pitch, len: 1.5 });
        if (G) { jointWound(G, 'head', V(-0.055, -0.045, 0.03), 0.045, { drip: 0.6, grow: 1.2, cut: { dir: V(0.3, 0.3, 1).normalize(), len: 0.018, w: 0.009 } }); jointWound(G, 'spine', V(-0.09, 0.42, 0.06), 0.06, { drip: 0.4, grow: 5 }); } hard(0.9, 0.2); if (victim.id === this.myId) this.splat(0.8); if (KJ.head) stain([KJ.head, 0.07]); });
      if (f > 0.34 && f < 0.8) { if (Math.random() < 0.35) drip(neck()); const b = pulse(0.34, 0.79); if (b) sound.one('heart', undefined, undefined, { vol: 0.25 + b * 0.8 }); }
      once('rip', 0.803, () => { const p = neck(); gush(p, Rt.x * 0.8 + F.x * 0.5, Rt.z * 0.8 + F.z * 0.5, 150, 4.2, 9, 0.7, 0.55); sound.play('hit', p.x, p.z, { down: true }); sound.play('roar', kc.x, kc.z);
        if (G) { jointWound(G, 'head', V(-0.05, -0.035, 0.045), 0.09, { drip: 0.6, grow: 0.15, cut: { dir: V(0.25, 0.9, 0.35).normalize(), len: 0.045, w: 0.03 } }); G.all = 0.28; } hard(1.2, 0.3); if (victim.id === this.myId) this.splat(1); stain([KJ.head, 0.14], [KJ.R[2], 0.12], [KJ.L[2], 0.1], [KJ.spine2 || KJ.spine, 0.14, 0.9]); });
      { const k = f > 0.81 ? pulse(0.81, 0.99) : 0; if (k) { const p = neck(); this.blood.spray(p.x, p.y, p.z, Math.ceil(18 * k), 0x7a0404, Rt.x + (Math.random() - 0.5) * 0.4, Rt.z + (Math.random() - 0.5) * 0.4, 1.2 + 1.6 * k, 0.8); } }
      once('knees', 0.87, () => sound.play('thud', pos.x, pos.z, { vol: 0.6 })); once('fall', 0.932, () => sound.play('thud', pos.x, pos.z)); pool('a', neck(), 0.94, 1.5, 1.4); dead(0.5, 0.3);
    } else if (ch === 'father') {
      once('static', 0.04, () => sound.play('whisper', kc.x, kc.z, { pitch: 0.75 })); once('take', 0.13, () => { sound.play('swing', pos.x, pos.z); sound.play('scream', pos.x, pos.z, { pitch, len: 0.5 }); }); once('scream', 0.3, () => sound.play('scream', pos.x, pos.z, { pitch, len: 1.8 })); once('creak', 0.44, () => sound.play('creak', pos.x, pos.z));
      once('pierce', 0.618, () => { for (const [x, u] of [[0.08, 0.3], [-0.07, 0.17]]) { const p = jw('spine', 0, [x, u, -0.14]), q = jw('spine', 0, [x, u, 0.14]); gush(p, F.x, F.z, 85, 3.8, 5, 0.25, 0.5); gush(q, -F.x, -F.z, 30, 1.8, 0, 0.1, 0.24); }
        sound.play('hit', pos.x, pos.z, { down: true }); sound.play('trap', pos.x, pos.z, { vol: 0.4 }); sound.play('scream', pos.x, pos.z, { pitch, len: 0.6 });
        if (G) { for (const [x, u] of [[0.08, 0.3], [-0.07, 0.17]]) for (const z of [0.115, -0.115]) jointWound(G, 'spine', V(x, u, z), 0.085, { cut: { dir: V(0, 1, 0), len: 0.03, w: 0.03 }, drip: 0.6, grow: 0.3 }); jointWound(G, 'head', V(0, 0.025, 0.098), 0.026, { drip: 0.3, grow: 1.4 }); G.all = 0.28; }
        hard(1.2, 0.3); if (victim.id === this.myId) this.splat(1); });
      { const k = pulse(0.63, 0.82); if (k) { const p = jw('spine', 0, [0, 0.2, -0.14]); this.blood.spray(p.x, p.y, p.z, Math.ceil(14 * k), 0x7a0404, F.x, F.z, 1 + 1.4 * k, 0.8); } } if (f > 0.62 && f < 0.88 && Math.random() < 0.7) drip(jw(Math.random() < 0.5 ? 'knL' : 'knR', 0, [0, -0.45, 0]), 1);
      pool('a', at(0, 0, 1.0), 0.66, 1.2); once('land', 0.913, () => { sound.play('thud', pos.x, pos.z); }); once('drop', 0.978, () => { sound.play('thud', pos.x, pos.z); const p = jw('spine'); gush(V(p.x, gy + 0.12, p.z), F.x, F.z, 40, 1.6, 0, 0.15, 0.25); }); pool('b', jw('spine'), 0.978, 1.6, 2); dead(0.66, 0.2);
    }
    this.blood.ground = 0;
  }
  execGore(victim, K, f, ch, pos, once) {
    const T = { butcher: [0.5, 0.72], bateman: [0.5, 0.72], chucky: [0.3, 0.75], foreman: [0.3, 0.55], harrower: [0.32, 0.5], lamplighter: [0.32, 0.5], wisp: [0.45, 0.8], slimer: [0.35, 0.75] }[ch] || [0.35, 0.7];
    const [wound, kill] = T, mine = victim.id === this.myId || K.id === this.myId;
    const y = ch === 'harrower' || ch === 'lamplighter' ? 1.2 : ch === 'chucky' ? 0.3 : 1.0;
    if (ch === 'wisp' || ch === 'slimer') { /* no blade: their deaths are frost and slime */ }
    else if (f > wound && f < 0.97) {
      // arterial spurts in time with a heartbeat, plus a steady drip
      const beat = Math.sin(this.t * 9) > 0.6;
      if (beat && Math.random() < 0.8) { const a = Math.random() * 6.28; this.blood.spray(pos.x, pos.y + y, pos.z, 6, 0x8a0505, Math.cos(a), Math.sin(a), 2.6, 0.9); }
      if (Math.random() < 0.5) this.blood.spawn(pos.x, pos.y + y - 0.2, pos.z, 2, 0x5a0303, 0.4, 0.3, -9.8, 0.25);
      const F = this.execFired;
      if (f - F.pool > 0.07 && this.decals) { F.pool = f; this.decals.add(pos.x + (Math.random() - 0.5) * 0.2, pos.z + (Math.random() - 0.5) * 0.2, 0.7 + (f - wound) * 2.4, 1); }
    }
    once('killblow', kill, () => {
      if (ch !== 'wisp' && ch !== 'slimer') {
        for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28; this.blood.spray(pos.x, pos.y + y, pos.z, 45, 0x7a0404, Math.cos(a), Math.sin(a), 5, 1.6); }
        this.blood.spawn(pos.x, pos.y + y, pos.z, 26, 0x2a0000, 3.4, 2.2, -12, 1.8); // chunks
        if (this.decals) for (let i = 0; i < 5; i++) this.decals.add(pos.x + (Math.random() - 0.5) * 2.4, pos.z + (Math.random() - 0.5) * 2.4, 0.4 + Math.random() * 0.8, 2, Math.random() * 6.28);
      }
      if (mine) { this.hitStop = 0.3; this.shake = Math.max(this.shake, 1.1); this.flash = Math.max(this.flash, 0.6); }
      if (victim.id === this.myId) this.splat(1);
      if (K.id === this.myId && this.view) this.view.userData.bloody = 1;
    });
  }

  // flashlight: a torch in the right hand with a soft volumetric beam (and a real spotlight on
  // medium/high for the beam nearest the camera)
  // a character's model and everything drawn beside it (torch, hand item, teddy) leave the scene together
  dropChar(c) { this.scene.remove(c.rig.root); for (const k of ['torch', 'handItem', 'teddy']) if (c[k]) { this.scene.remove(c[k]); c[k] = null; } c.handK = undefined; }
  // 1.6.0: the item a survivor carries, in the right hand (pepper spray, taser); the flashlight is placeTorch
  placeHandItem(c, R, p) {
    const k = (p.item === 'pepper' || p.item === 'taser') && p.st === 'ok' && !p.act && R.root.visible && (p.hide ?? -1) < 0 && (p.car ?? -1) < 0 ? p.item : null;
    if (c.handK !== k) { if (c.handItem) { this.scene.remove(c.handItem); c.handItem = null; } c.handK = k; if (k) { c.handItem = k === 'pepper' ? pepperModel() : itemModel('taser'); if (k === 'taser') c.handItem.scale.multiplyScalar(0.5); this.scene.add(c.handItem); } }
    if (!c.handItem) return;
    const hand = R.j && R.j.handR;
    if (hand) hand.getWorldPosition(c.handItem.position); else c.handItem.position.set(p.x, 1.0, p.z);
    c.handItem.rotation.set(0, c.yaw, 0); if (k === 'pepper') c.handItem.rotateX(0.35);
  }
  placeTorch(c, R, p, on) {
    if (!c.torch) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.2, 10), new THREE.MeshStandardMaterial({ color: 0x1a1a1c, metalness: 0.6, roughness: 0.4 }));
      body.rotation.x = Math.PI / 2; g.add(body); { const sc = propsReady() && prop('torch'); if (sc) { body.visible = false; sc.position.set(0, -0.07, -0.03); g.add(sc); } } // (2.0.1: a scanned flashlight)
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), new THREE.MeshBasicMaterial({ color: 0xfff4d0, toneMapped: false }));
      lens.position.z = 0.101; g.add(lens);
      const proton = !!(SURVIVORS[p.char] && SURVIVORS[p.char].gb);
      if (proton) body.visible = false;
      const uv = (p.addons || []).includes('uv'); // UV Torch add-on: a violet beam
      if (uv) lens.material = new THREE.MeshBasicMaterial({ color: 0xc8a0ff, toneMapped: false });
      const beam = new THREE.Mesh(BEAM_GEO, proton ? PROTON_MAT : uv ? (BEAM_MAT_UV ||= (() => { const m = BEAM_MAT.clone(); m.fragmentShader = BEAM_MAT.fragmentShader.replace('vec4(1.0, 0.95, 0.82, a)', 'vec4(0.62, 0.42, 1.0, a * 1.2)'); return m; })()) : BEAM_MAT);
      if (proton) { beam.scale.set(0.16, 0.16, 1); const core = new THREE.Mesh(BEAM_GEO, PROTON_CORE); core.scale.set(0.06, 0.06, 1); core.position.z = 0.1; core.frustumCulled = false; g.add(core); g.userData.proton = true; }
      beam.position.z = 0.1; beam.frustumCulled = false; g.add(beam);
      g.userData = { lens, beam, uv };
      this.scene.add(g); c.torch = g;
    }
    const g = c.torch;
    g.visible = on;
    if (!on) return;
    const hand = R.j && R.j.handR;
    if (hand) hand.getWorldPosition(g.position); else g.position.set(p.x, 1.2, p.z);
    g.rotation.set(0, p.yaw + (g.userData.proton ? (Math.random() - 0.5) * 0.05 : 0), g.userData.proton ? (Math.random() - 0.5) * 0.4 : 0, 'YXZ');
    g.rotateX(p.id === this.myId && !this.camFocus ? Math.max(-0.5, Math.min(0.5, 0.04 + (this.camPitch - 0.2) * 0.9)) : 0.06);
    if (this.torchLight) {
      const cam = this.camera.position, d = (cam.x - g.position.x) ** 2 + (cam.z - g.position.z) ** 2;
      if (d < this.torchBest) { this.torchBest = d; this.torchFrom = g; }
    }
  }
  updateTorchLight() {
    if (!this.torchLight) return;
    const L = this.torchLight, g = this.torchFrom;
    const k = g ? 380 * (0.97 + 0.03 * Math.sin(this.t * 31) * Math.sin(this.t * 13.7)) : 0; L.intensity += (k - L.intensity) * (g ? 0.5 : 1); if (g) L.shadow.needsUpdate = true;
    if (g) L.color.setHex(g.userData.uv ? 0xb08aff : 0xffe6c4);
    if (g) {
      L.position.copy(g.position);
      const f = new THREE.Vector3(0, 0, 9).applyQuaternion(g.quaternion);
      L.target.position.copy(g.position).add(f);
    }
    this.torchBest = Infinity; this.torchFrom = null;
  }

  // slime puddles: glossy green ectoplasm with a soft glow
  updateSlime(S) {
    this.slimeMeshes ||= new Map();
    const live = new Set((S.slime || []).map(t => t.id));
    for (const [id, m] of this.slimeMeshes) if (!live.has(id)) { this.scene.remove(m); this.slimeMeshes.delete(id); }
    for (const t of S.slime || []) {
      if (this.slimeMeshes.has(t.id)) continue;
      const g = new THREE.Group(); g.position.set(t.x, 0.02, t.z);
      const m = new THREE.Mesh(new THREE.CircleGeometry(2.1, 24), new THREE.MeshStandardMaterial({ color: 0x5aff2a, emissive: 0x1a8a08, emissiveIntensity: 0.9, roughness: 0.1, transparent: true, opacity: 0.8 }));
      m.rotation.x = -Math.PI / 2; m.scale.set(1, 0.8 + Math.random() * 0.3, 1); g.add(m);
      for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.08 + Math.random() * 0.1, 8, 6), m.material); b.position.set((Math.random() - 0.5) * 2, 0.03, (Math.random() - 0.5) * 2); b.scale.y = 0.5; g.add(b); }
      this.scene.add(g); this.slimeMeshes.set(t.id, g);
    }
  }

  // ghost traps on the ground ("HW Detail #4 GHOST TRAP" model; a striped box if it didn't load)
  // ---------------- Granny's bear traps ----------------
  updateBears(S) {
    this.bearMeshes ||= new Map();
    const live = new Set((S.bears || []).map(t => t.id));
    for (const [id, m] of this.bearMeshes) if (!live.has(id)) { this.scene.remove(m); this.bearMeshes.delete(id); }
    for (const t of S.bears || []) {
      if (this.bearMeshes.has(t.id)) continue;
      // the Granny bear trap model, set open (the procedural one only while the model loads)
      const g = makeExecTrap(); g.position.set(t.x, (t.fl ? heightAt(this.M, t) : 0) + 0.02, t.z); g.rotation.y = (t.id * 2.39) % 6.28;
      this.scene.add(g); this.bearMeshes.set(t.id, g);
    }
    // Grandpa's traps hide in the grass: survivors only spot one from a few metres away
    const me = this.mine(), seen = KILLERS.grandpa.ability2.seen;
    if (me && me.role === 'survivor') for (const t of S.bears || []) { const g = this.bearMeshes.get(t.id); if (g) g.visible = Math.hypot(t.x - me.x, t.z - me.z) < seen; }
  }
  // a trap that just caught someone: it snaps shut, then stays a few seconds
  updateSnapTraps(dt) {
    for (let i = (this.snapTraps || []).length - 1; i >= 0; i--) {
      const T = this.snapTraps[i]; T.t += dt;
      if (T.g.userData.close) T.g.userData.close(Math.min(1, T.t / 0.09));
      if (T.t > 6) { this.scene.remove(T.g); this.snapTraps.splice(i, 1); }
    }
  }
  // ---------------- chests: a wooden chest with iron bands; the lid swings up, the item floats inside ----------------
  updateChests(S, dt) {
    const M = this.M;
    if (!M.chests || !M.chests.length) return;
    if (!this.chestMeshes) {
      this.chestMeshes = [];
      const wood = new THREE.MeshStandardMaterial({ color: 0x6a4626, roughness: 0.8, map: (tex('wood') || {}).map || null }), iron = new THREE.MeshStandardMaterial({ color: 0x3a3836, metalness: 0.7, roughness: 0.45 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xc8a050, metalness: 0.8, roughness: 0.3, emissive: 0x3a2a08, emissiveIntensity: 0.4 });
      for (const c of M.chests) {
        const g = new THREE.Group(); g.position.set(c.x, 0, c.z); g.rotation.y = c.rot; g.scale.setScalar(1.15);
        const lid = new THREE.Group(), sc = propsReady() && prop('chest'); lid.position.set(0, 0.42, sc ? -0.257 : -0.28); g.add(lid);
        if (sc) { const top = sc.children.find(o => o.name === 'lid'); g.add(sc); lid.add(top); top.position.set(0, -0.42, 0.257); } // (2.0: a scanned chest, its own lid on the hinge)
        else {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.42, 0.56), wood); box.position.y = 0.21; g.add(box);
        for (const x of [-0.33, 0.33]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.58), iron); band.position.set(x, 0.21, 0); g.add(band); }
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.96, 16, 1, false, 0, Math.PI), wood); top.rotation.set(0, 0, Math.PI / 2); top.position.set(0, 0, 0.28); top.scale.set(1, 1, 0.8); lid.add(top); // (1.6.0: a bigger, rounder lid)
        // (1.7.0) the flat underside of the lid: a half cylinder is open there, so from below/when open you looked through it
        const under = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.025, 0.48), new THREE.MeshStandardMaterial({ color: 0x3e2814, roughness: 0.9, map: wood.map })); under.position.set(0, 0.012, 0.28); lid.add(under);
        for (const x of [-0.33, 0.33]) { const band = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.06, 14, 1, false, 0, Math.PI), iron); band.rotation.set(0, 0, Math.PI / 2); band.position.set(x, 0, 0.28); band.scale.set(1, 1, 0.82); lid.add(band); }
        const lock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.04), gold); lock.position.set(0, 0.4, 0.3); g.add(lock);
        }
        g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        const glow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        glow.rotation.x = -Math.PI / 2; glow.position.y = 0.43; glow.visible = false; g.add(glow); // (1.6.0: no glowing circle on the chest)
        const hold = new THREE.Group(); hold.position.y = 0.62; g.add(hold);
        this.scene.add(g); this.chestMeshes.push({ g, lid, glow, hold, k: null, open: 0 });
      }
    }
    M.chests.forEach((c, i) => {
      const cs = S.chests && S.chests[i], C = this.chestMeshes[i]; if (!cs || !C) return;
      C.open += ((cs.open ? 1 : 0) - C.open) * Math.min(1, dt * 4);
      C.lid.rotation.x = -C.open * 1.9;
      C.glow.material.opacity = cs.open && cs.it ? 0.6 + Math.sin(this.t * 3 + i) * 0.15 : 0.12 + Math.sin(this.t * 1.5 + i) * 0.06;
      const k = cs.open && cs.it ? cs.it.k + (cs.it.n > 0.05 ? '' : '-') : null;
      if (k !== C.k) {
        C.k = k; C.hold.clear();
        if (k) { const m = itemModel(cs.it.k); if (cs.it.n <= 0.05) m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color && o.material.color.multiplyScalar(0.45); } }); C.hold.add(m); }
      }
      C.hold.rotation.y += dt * 1.2; C.hold.position.y = 0.62 + Math.sin(this.t * 2 + i) * 0.04;
    });
  }
  // taser darts: a jagged electric line from the survivor to where it struck, crackling for a moment
  updateZaps(S, dt) {
    for (const st of (this.strands ||= [])) {
      st.t += dt; const c = this.chars.get(st.id), p = S && playerById(S, st.id);
      const pos = st.line.geometry.attributes.position;
      if (c) pos.setXYZ(0, c.rig.root.position.x, c.rig.root.position.y + 1.5, c.rig.root.position.z);
      pos.setXYZ(1, st.ax, st.ay, st.az); pos.needsUpdate = true;
      if (!(p && p.swing) && st.t > 0.15) st.line.material.opacity -= dt * 4;
    }
    for (const st of this.strands.filter(s => s.line.material.opacity <= 0 || s.t > 3)) { this.scene.remove(st.line); st.line.geometry.dispose(); }
    this.strands = this.strands.filter(s => s.line.material.opacity > 0 && s.t <= 3);
    for (const z of (this.zaps ||= [])) {
      z.t += dt;
      const pos = z.line.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const f = i / (pos.count - 1), j = i === 0 || i === pos.count - 1 ? 0 : 0.12;
        pos.setXYZ(i, z.x + (z.tx - z.x) * f + (Math.random() - 0.5) * j, 1.2 + (z.ty - 1.2) * f + (Math.random() - 0.5) * j, z.z + (z.tz - z.z) * f + (Math.random() - 0.5) * j);
      }
      pos.needsUpdate = true; z.line.material.opacity = Math.max(0, 1 - z.t / 0.45);
    }
    for (const z of this.zaps.filter(z => z.t > 0.45)) this.scene.remove(z.line);
    this.zaps = this.zaps.filter(z => z.t <= 0.45);
    // a tazed killer crackles with sparks
    for (const p of S.players) if (p.webK > 0 && Math.random() < 0.35) this.smoke.spawn(p.x + (Math.random() - 0.5) * 0.7, 0.3 + Math.random() * 1.5, p.z + (Math.random() - 0.5) * 0.7, 1, 0xf4f4ec, 0.2, 0.7, -0.5, 0.25);
    for (const p of S.players) if (p.zap > 0 && Math.random() < 0.6) this.sparks.spawn(p.x + (Math.random() - 0.5) * 0.6, 0.6 + Math.random() * 1.4, p.z + (Math.random() - 0.5) * 0.6, 2, 0x8ad8ff, 1.5, 0.3, 0, 0.6, 0.5);
  }
  // ---------------- Granny's Creep: markers on every window, pallet, generator and hook ----------------
  creepTargets(S) {
    const M = this.M, out = [];
    M.gens.forEach(g => out.push({ kind: 'gen', id: g.id, x: g.x, z: g.z, y: 1.2, n: 'Generator' }));
    M.cages.forEach(c => { if (!S.cageBroken[c.id]) out.push({ kind: 'hook', id: c.id, x: c.x, z: c.z, y: 2.2, n: 'Hook' }); });
    M.windows.forEach(w => out.push({ kind: 'win', id: w.id, x: w.x, z: w.z, y: 1.2, n: 'Window' }));
    M.bars.forEach(b => { if (S.bars[b.id] !== 2) out.push({ kind: 'bar', id: b.id, x: b.x, z: b.z, y: 1.0, n: 'Pallet' }); });
    return out;
  }
  updateCreep(S, me) {
    if (!this.creepHeld || !me || me.char !== 'granny' || me.role !== 'killer' || me.teleCd > 0 || me.tele) { if (this.creepEls) this.clearCreep(); this.creepHeld = this.creepHeld && me && !me.tele && me.teleCd <= 0; return; }
    const list = this.creepTargets(S), box = $('markers');
    this.creepEls ||= [];
    while (this.creepEls.length < list.length) { const el = document.createElement('div'); el.className = 'creep-mk'; box.appendChild(el); this.creepEls.push(el); }
    let best = null, bd = 0.5;
    const v = new THREE.Vector3();
    list.forEach((t, i) => {
      const el = this.creepEls[i];
      v.set(t.x, t.y, t.z).project(this.camera);
      const on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && Math.hypot(t.x - me.x, t.z - me.z) > 4;
      el.style.display = on ? '' : 'none'; t.el = el;
      if (!on) return;
      el.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; el.style.top = ((1 - v.y) / 2 * innerHeight) + 'px';
      el.dataset.n = t.n; el.classList.remove('sel');
      const dc = Math.hypot(v.x, v.y);
      if (dc < bd) { bd = dc; best = t; }
    });
    for (let i = list.length; i < this.creepEls.length; i++) this.creepEls[i].style.display = 'none';
    this.creepSel = best;
    if (best && best.el) best.el.classList.add('sel');
  }
  clearCreep() { for (const el of this.creepEls || []) el.remove(); this.creepEls = null; this.creepSel = null; }
  // ---------------- The Child of Slendrina (killer sidekick) ----------------
  updateKids(dt, S) {
    const live = S.kids || [];
    this.kids ||= new Map();
    for (const [id, P] of this.kids) if (!live.some(k => k.id === id)) { this.scene.remove(P.R.root); this.kids.delete(id); }
    for (const k of live) {
      let P = this.kids.get(k.id);
      if (!P && childReady()) { const R = makeChild(this.settings.quality === 'potato' || this.settings.quality === 'low'); if (R) { this.scene.add(R.root); P = { R, x: k.x, z: k.z, yaw: k.yaw, tp: k.tp }; this.kids.set(k.id, P); } }
      if (!P) continue;
      const R = P.R, kk = 1 - Math.exp(-dt * 10), jump = P.tp !== k.tp || Math.hypot(k.x - P.x, k.z - P.z) > 4;
      const px = P.x, pz = P.z;
      if (jump) { P.x = k.x; P.z = k.z; P.tp = k.tp; } else { P.x += (k.x - P.x) * kk; P.z += (k.z - P.z) * kk; }
      P.yaw += Math.atan2(Math.sin(k.yaw - P.yaw), Math.cos(k.yaw - P.yaw)) * Math.min(1, dt * 8);
      const y = this.M.stairs ? heightAt(this.M, { x: P.x, z: P.z, fl: k.fl, sp: k.sp }) : 0;
      R.root.position.set(P.x, y, P.z); R.root.rotation.y = P.yaw;
      // never in the way of the camera: fades out when it's close to it
      const cd = this.camera ? this.camera.position.distanceTo(R.root.position) : 9, op = Math.round(Math.max(0, Math.min(1, (cd - 0.9) / 1.2)) * 10) / 10;
      if (op !== P.op) { P.op = op; R.setOpacity(Math.max(0.001, op)); R.root.visible = op > 0.02; }
      const sp = jump ? 0 : Math.hypot(P.x - px, P.z - pz) / Math.max(dt, 1e-3);
      R.play(k.st === 2 ? 'attack' : sp > 0.4 || k.st === 1 ? 'walk' : 'idle', dt, k.st === 1 || sp > 0.4 ? Math.min(2, Math.max(0.8, sp / 2.5)) : 1);
    }
  }
  // 1.6.0: Tamed Crows on their survivors' left shoulders (or up in the sky while p.crowF > 0)
  updateCrows(dt, S) {
    this.crows ||= new Map();
    const FL = SIDEKICKS.crow.flight, v = this._cv ||= new THREE.Vector3(), o = this._co ||= new THREE.Vector3();
    for (const [id, C] of this.crows) if (!S.players.some(p => p.id === id && p.kid === 'crow')) { this.scene.remove(C.m); this.crows.delete(id); }
    for (const p of S.players) {
      if (p.kid !== 'crow' || p.role !== 'survivor') continue;
      const c = this.chars.get(p.id); if (!c) continue;
      let C = this.crows.get(p.id);
      if (!C) { if (!crowReady()) { loadCrow(); continue; } const m = makeCrow(); if (!m) continue; C = { m, pos: new THREE.Vector3(), yaw: 0, init: false }; this.scene.add(C.m); this.crows.set(p.id, C); }
      const R = c.rig, sh = R.j && R.j.shL;
      // the perch: on top of the left shoulder (or above the root for models without one)
      if (sh) { sh.getWorldPosition(v); v.y += 0.05; }
      else { R.root.getWorldPosition(v); const yw = R.root.rotation.y; v.x += Math.cos(yw) * 0.2; v.z -= Math.sin(yw) * 0.2; v.y += 1.45; }
      const gone = p.st === 'dead' || p.st === 'out' || p.st === 'exec'; // (1.7.0: it flies off during an execution, out of the shot)
      const flying = p.crowF > 0 || gone;
      if (flying) {
        const u = gone ? 0.5 : 1 - p.crowF / FL; crowFlightOffset(u, o); v.add(o);
        const k = 1 - Math.exp(-dt * 6), px = C.pos.x, pz = C.pos.z;
        if (!C.init) C.pos.copy(v); else C.pos.lerp(v, k);
        const mv = Math.hypot(C.pos.x - px, C.pos.z - pz); if (mv > 1e-3) C.yaw = Math.atan2(C.pos.x - px, C.pos.z - pz);
        animateCrowFlying(C.m, dt, gone ? 0 : u < 0.5 ? 1 : -0.5);
        if (!C.fly) { C.fly = true; if (!gone) sound.play('flap', p.x, p.z); }
      } else {
        // landing: glide in, then sit and face where its survivor faces
        const k = C.fly ? 1 - Math.exp(-dt * 9) : 1;
        if (!C.init) C.pos.copy(v); else C.pos.lerp(v, k);
        if (C.fly && C.pos.distanceTo(v) < 0.05) C.fly = false;
        C.yaw = R.root.rotation.y;
        if (C.fly) animateCrowFlying(C.m, dt, -0.3); else animateCrowPerched(C.m, dt);
      }
      C.init = true;
      C.m.position.copy(C.pos); C.m.rotation.y = C.yaw;
      // hidden with its survivor (lockers, cars), and never in the camera's face
      const cd = this.camera ? this.camera.position.distanceTo(C.pos) : 9;
      C.m.visible = (flying || R.root.visible) && cd > 0.45 && !(gone && false);
    }
  }
  // ---------------- Spider Mom ----------------
  updateSpiderMom(dt, S) {
    const sp = S.spider;
    if (!sp) { if (this.spider) this.spider.R.root.visible = false; return; }
    if (!this.spider && spiderMomReady()) { const R = makeSpiderMom(this.settings.quality === 'potato' || this.settings.quality === 'low'); if (R) { this.scene.add(R.root); this.spider = { R, x: sp.x, z: sp.z, yaw: sp.yaw }; } }
    if (!this.spider) return;
    const P = this.spider, R = P.R;
    R.root.visible = true;
    const k = 1 - Math.exp(-dt * 10), moved = Math.hypot(sp.x - P.x, sp.z - P.z);
    if (moved > 4) { P.x = sp.x; P.z = sp.z; } else { P.x += (sp.x - P.x) * k; P.z += (sp.z - P.z) * k; }
    P.yaw += Math.atan2(Math.sin(sp.yaw - P.yaw), Math.cos(sp.yaw - P.yaw)) * Math.min(1, dt * 6);
    R.root.position.set(P.x, 0, P.z); R.root.rotation.y = P.yaw;
    R.play(sp.st === 2 ? 'eat' : moved > 0.02 || sp.st === 0 ? 'walk' : 'idle', dt);
  }



  updateTraps(S) {
    this.trapMeshes ||= new Map();
    const live = new Set((S.traps || []).map(t => t.id));
    for (const [id, m] of this.trapMeshes) if (!live.has(id)) { this.scene.remove(m); this.trapMeshes.delete(id); }
    for (const t of S.traps || []) {
      if (this.trapMeshes.has(t.id)) { const m = this.trapMeshes.get(t.id); m.userData.glow.material.opacity = 0.5 + Math.sin(this.t * 6) * 0.3; continue; }
      const g = new THREE.Group(); g.position.set(t.x, 0, t.z);
      const model = cloneStatic('ghosttrap');
      if (model) { model.rotation.y = Math.random() * Math.PI * 2; g.add(model); }
      else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.3), new THREE.MeshStandardMaterial({ color: 0x2a2c2e, metalness: 0.6, roughness: 0.4 })); body.position.y = 0.07; g.add(body);
        for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.06), new THREE.MeshStandardMaterial({ color: 0xe0b020 })); st.position.set(0, 0.145, s * 0.1); g.add(st); }
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.05), new THREE.MeshBasicMaterial({ color: 0xffe080, toneMapped: false })); slot.position.y = 0.152; g.add(slot);
      }
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 4), new THREE.MeshStandardMaterial({ color: 0x111111 })); cord.rotation.z = Math.PI / 2; cord.position.set(0.5, 0.02, 0); g.add(cord);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(), color: 0xffd060, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.setScalar(model ? 0.4 : 0.7); glow.position.y = model ? 0.28 : 0.2; g.add(glow); g.userData.glow = glow;
      this.scene.add(g); this.trapMeshes.set(t.id, g);
    }
  }

  // ---- emotes (survivors): B opens the bar, 1-4 or a click picks one; moving cancels ----
  toggleEmotes(force) {
    const me = this.mine();
    if (!this.emoteBar) {
      const bar = this.emoteBar = document.createElement('div'); bar.id = 'emote-bar'; bar.className = 'hidden';
      bar.innerHTML = [['Dance', 1], ['Wave', 2], ['Cheer', 3], ['Bow', 4]].map(([n, i]) => `<button data-emote="${i}"><b>${i}</b>${n}</button>`).join('');
      // pointerdown: a tap on a phone as well as a click (phones never sent the mousedown, and the touch layer
      // sat on top of the HUD, so emotes could not be picked on mobile: the bar now sits above the touch controls)
      bar.addEventListener('pointerdown', ev => { const b = ev.target.closest('[data-emote]'); if (b) { ev.preventDefault(); ev.stopPropagation(); this.playEmote(+b.dataset.emote); } });
      if (MOBILE) { bar.classList.add('touch-emotes'); document.body.appendChild(bar); } else this.hud.appendChild(bar);
    }
    const open = force ?? this.emoteBar.classList.contains('hidden');
    if (open && (!me || me.role !== 'survivor' || me.st !== 'ok')) { if (me && me.role === 'killer') this.feed('Emotes are for survivors'); return; }
    this.emoteBar.classList.toggle('hidden', !open);
  }
  playEmote(n) {
    const me = this.mine();
    this.emoteBar && this.emoteBar.classList.add('hidden');
    if (!me || me.role !== 'survivor' || me.st !== 'ok') return;
    this.send({ t: 'act', a: 'emote', n: me.emote === n ? 0 : n });
  }

  // the bot this fallen player could take over: the one being watched, else the first alive
  takeoverTarget() {
    const S = this.S, me = this.mine();
    if (!S || !me || me.role !== 'survivor' || (me.st !== 'dead' && me.st !== 'out') || S.phase !== 'play') return null; // (1.7.0: escaped players can jump back in too)
    const ok = p => p && p.bot && p.role === 'survivor' && ['ok', 'down', 'carried', 'caged'].includes(p.st);
    if (this.spectate && ok(playerById(S, this.spectate.id))) return playerById(S, this.spectate.id);
    return S.players.find(ok) || null;
  }
  switchTo(id) {
    this.myId = id;
    if (this.session) this.session.myId = id;
    this.me = null; this.spectate = null; this.myTp = -1;
    const p = this.mine();
    if (p) { this.camYaw = p.yaw; this.camPitch = 0.15; this.buildStaticHUD(this.S); }
    sound.play('heal');
  }

  cycleSpectate(auto) {
    const S = this.S, me = this.mine();
    if (!S || !me || me.role !== 'survivor' || (me.st !== 'dead' && me.st !== 'out')) return;
    const alive = S.players.filter(p => p.role === 'survivor' && p.id !== me.id && ['ok', 'down', 'carried', 'caged'].includes(p.st));
    if (!alive.length) { this.spectate = null; return; }
    const i = this.spectate ? alive.findIndex(p => p.id === this.spectate.id) : -1;
    this.spectate = alive[(i + 1) % alive.length];
  }

  // ---------------- auras ----------------
  updateAuras(S, me) {
    if (!me) return;
    const K = killerOf(S);
    const killerView = me.role === 'killer';
    for (const p of S.players) {
      const c = this.chars.get(p.id);
      if (!c) continue;
      let col = null;
      if (p.id === me.id && !(me.st === 'dead' || me.st === 'out')) col = null;
      else if (killerView && p.role === 'survivor') {
        if (me.peppered > 0) col = null; // (pepper-sprayed: no outlines at all)
        else if (p.st === 'ok' && p.spied > 0) col = 0xc050ff; // Spider Mom found them: a purple outline
        else if (p.st === 'ok' && (p.reveal > 0 || (has(me, 'scent') && p.hp === 1 && dist(p, me) < 24) || (has(me, 'static') && p.act && p.act.k === 'repair'))) col = 0xff3030;
        else if (p.st === 'caged') col = 0xff8a2a; // caged survivors stay in sight until they are freed
      } else if (!killerView) {
        if (p.disguise && has(me, 'exorcist') && dist(p, me) < 20) col = 0xb06aff; // Exorcist: Chucky inside a survivor
        else if (lookRole(p) === 'survivor') {
          const far = dist(p, me) > 9 || me.st === 'dead' || me.st === 'out';
          col = !far ? null : p.st === 'caged' || p.st === 'exec' ? 0xff4a3a : p.st === 'down' ? 0xffa030 : p.st === 'carried' ? 0xff7030 : p.st === 'ok' ? 0xe8d8a0 : null;
          // (on another floor of the house, a teammate's outline would just hang in the air)
          if (col != null && this.M.stairs && !levelsMeet(p, me) && me.st !== 'dead' && me.st !== 'out') col = null;
        } else if (lookRole(p) === 'killer' && (p.exposed > 0 || me.crowSee > 0 || (has(me, 'sixth') && me.sixT < 4 && me.st !== 'dead') || me.st === 'dead' || me.st === 'out')) col = 0xff2020;
      }
      if (p.st === 'dead' || p.st === 'out') col = null;
      if ((S.dark > 0 || S.mode === 'dark') && !killerView && p.role === 'survivor') col = null; // Lights Out: you lose track of each other
      if (c.aura !== col) { c.rig.setAura(col); c.aura = col; if (col != null) for (const a of c.rig.aura || []) auraParts(a); }
    }
    // gens
    for (let i = 0; i < this.M.gens.length; i++) {
      const gs = S.gens[i], a = this.W.gens[i].userData.aura, g = this.M.gens[i];
      let on = false, col = 0xffe8a0;
      if (killerView) { if (gs.n > 0 && !gs.done) { on = true; col = 0xffd040; } } // the killer always knows which generators are being repaired
      else if (!gs.done && !S.gatesPowered && !(S.dark > 0) && S.mode !== 'dark') { on = Math.hypot(g.x - me.x, g.z - me.z) > 10; col = gs.reg ? 0xff6040 : 0xffe8a0; }
      // (the generators are on the ground: from an upper floor of the house their outlines only float in the air)
      if (on && this.M.stairs && (me.fl || 0) !== 0) on = false;
      a.visible = on; if (on) this.auraOn(a, col);
    }
    // cages for the killer while carrying
    for (let i = 0; i < this.M.cages.length; i++) {
      const a = this.W.cages[i].userData.aura;
      const on = killerView && me.carry != null && S.cages[i] == null && !S.cageBroken[i];
      a.visible = on; if (on) this.auraOn(a, 0xff3a2a);
    }
    for (let i = 0; i < this.M.gates.length; i++) {
      const a = this.W.gates[i].userData.aura;
      const on = (S.gatesPowered || (!killerView && has(me, 'pathfinder'))) && !S.gates[i].open && Math.hypot(this.M.gates[i].x - me.x, this.M.gates[i].z - me.z) > 8;
      a.visible = on; if (on) this.auraOn(a, 0xffffff);
    }
  }
  auraMatFor(col) { return auraMat(col); }
  // (gens, hooks, gates: the outline needs its mask + fill too)
  auraOn(a, col) { a.material = this.auraMatFor(col); auraParts(a); }

  // ---------------- audio ----------------
  updateAudio(dt, S, me) {
    if (!me) return;
    const K = nearestKiller(S, me);
    let intensity = 0, chase = 0;
    if (me.role === 'survivor' && K && (me.st === 'ok' || me.st === 'down' || me.st === 'caged')) {
      const tr = terrorRadius(K), d = dist(me, K);
      if (tr > 0 && d < tr) intensity = 1 - d / tr;
      if (d < 14 && tr > 0 && !losBlocked(this.M, me.x, me.z, K.x, K.z)) chase = 1 - d / 14 + 0.3;
    } else if (me.role === 'killer') {
      for (const s of S.players) if (s.role === 'survivor' && s.st === 'ok' && dist(s, me) < 14 && !losBlocked(this.M, me.x, me.z, s.x, s.z)) chase = Math.max(chase, 0.6);
    }
    sound.terror(intensity, chase);
    // 1.9.0: what is between you and a sound, the room you're in, the air round it (a few times a second)
this.earX = me.x; this.earZ = me.z;
    sound.occ ||= null; if (this.occFor !== this.M) { this.occFor = this.M; const M = this.M; sound.occ = (x, z) => { const inA = this.indoorsAt(this.earX, this.earZ), inB = this.indoorsAt(x, z); return losBlocked(M, this.earX, this.earZ, x, z) ? (inA !== inB ? 0.8 : 0.45) : inA !== inB ? 0.3 : 0; }; }
    if ((this.ambT = (this.ambT || 0) - 1) <= 0) { this.ambT = 15; sound.space(this.indoorsAt(me.x, me.z) || me.fl > 0); sound.ambience(true, { snow: this.snowy() }); }
    if (this.M.map === 'granny') sound.spot('clock', 13.1, -4.5, me.fl > 0 ? 0.25 : 0.9, 2.5, 15);
    sound.breath(me.role !== 'survivor' || me.st !== 'ok' ? 0 : Math.min(0.5, (me.hp < 2 ? 0.2 : 0) + (chase > 0.35 ? 0.24 : intensity > 0.55 ? 0.1 : 0)), me.char === 'mara' || me.char === 'june');
    this.terrorI = intensity;
    sound.gens(this.M.gens.map((g, i) => ({ x: g.x, z: g.z, rep: S.gens[i].n > 0, done: S.gens[i].done })));
  }

  // ---------------- events from the host ----------------
  onEvents(evs) {
    if (!evs || !evs.length || this.disposed) return;
    const S = this.S || this.session.state(), me = this.mine();
    const name = id => { const p = S && playerById(S, id); return p ? p.name : '?'; };
    const pitchOf = id => { const p = S && playerById(S, id); return p ? ({ mara: 1.15, eli: 0.75, june: 1.3, tomas: 0.8 }[p.char] || 1) : 1; };
    for (const e of evs) {
      switch (e.k) {
        case 'swing': { const p = S && playerById(S, e.id); if (p) sound.play('swing', p.x, p.z); break; }
        case 'phase': { const p = S && playerById(S, e.id); this.sparks.spawn(e.x, 1.2, e.z, 50, 0x7aff4a, 2.2, 1.2, 0.4, 1); sound.play('fade', e.x, e.z, { on: true }); break; }
        case 'slimespit': this.sparks.spawn(e.x, 0.3, e.z, 40, 0x7aff4a, 2, 0.8, 0.3, 1); sound.play('drop', e.x, e.z); break;
        case 'slimed': if (e.id === this.myId) { this.feed('You ran through slime! Slowed and revealed.', 'big'); this.flash = 0.3; } break;
        case 'chest': {
          const c = this.M.chests && this.M.chests[e.id]; if (c) sound.play('chest', c.x, c.z);
          if (e.by === this.myId) this.feed('The chest holds a ' + (ITEMS[e.item] || ITEMS.flashlight).name + (e.item === 'taser' ? '! Rare find.' : '.') + ' Hold E to swap it for yours.', e.item === 'taser' ? 'big' : '');
          break;
        }
        case 'chestswap': {
          const c = this.M.chests && this.M.chests[e.id]; if (c) sound.play('click', c.x, c.z);
          if (e.by === this.myId) { this.feed('You took the ' + (ITEMS[e.item] || ITEMS.flashlight).name + ' and left your ' + (ITEMS[e.left] || ITEMS.flashlight).name + '.'); this.flashHeld = false; }
          break;
        }
        case 'webswing': {
          sound.play('thwip', e.x, e.z);
          const c = this.chars.get(e.id);
          if (c) {
            const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
            const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xf2f2ea, transparent: true, opacity: 0.95, depthWrite: false })); line.frustumCulled = false;
            this.scene.add(line); (this.strands ||= []).push({ line, id: e.id, ax: e.ax, az: e.az, ay: e.up ? 3.2 : 1.6, t: 0 });
          }
          if (e.id === this.myId) this.feed(e.up ? 'Thwip! Up you go.' : 'Thwip!');
          break;
        }
        case 'perch': if (e.id === this.myId) this.feed('Perched up high for 5s: the killer can\'t reach you. Press F to swing on.', 'big'); break;
        case 'web': {
          // a pale strand shot from the wrist, and a splat where it lands
          const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(e.x, 1.35, e.z), new THREE.Vector3(e.tx, e.hit ? 1.3 : 1.1, e.tz)]);
          const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xf2f2ea, transparent: true, opacity: 0.95, depthWrite: false }));
          this.scene.add(line);
          const t0 = this.t, fade = () => { const k = (this.t - t0) / 0.7; if (k >= 1 || this.disposed) { this.scene.remove(line); g.dispose(); return; } /* (the material is not disposed: that would throw the shader away) */ line.material.opacity = 0.95 * (1 - k); requestAnimationFrame(fade); };
          requestAnimationFrame(fade);
          sound.play('thwip', e.x, e.z);
          this.smoke.spawn(e.tx, 1.2, e.tz, 8, 0xf0f0e8, 0.7, 0.8, -1, 0.3);
          if (e.id === this.myId && !e.hit) this.feed(`Missed. ${e.left} web${e.left === 1 ? '' : 's'} left.`);
          break;
        }
        case 'webhit': {
          sound.play('thunk', e.x, e.z);
          if (e.id === this.myId) { this.feed(e.freed != null ? 'Webbed! You dropped ' + name(e.freed) + '.' : 'Webbed! You are stuck in it.', 'big'); this.shake = 0.4; }
          else if (e.by === this.myId) this.feed(e.freed != null ? 'Thwip! ' + name(e.id) + ' dropped ' + name(e.freed) + '!' : 'Thwip! ' + name(e.id) + ' is webbed and slowed.', 'big');
          else if (e.freed === this.myId) this.feed('Spider-Man webbed the killer: you are free!', 'big');
          break;
        }
        case 'taser': {
          const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
          const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x9ae0ff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
          line.frustumCulled = false; this.scene.add(line);
          (this.zaps ||= []).push({ line, t: 0, x: e.x, z: e.z, tx: e.tx, tz: e.tz, ty: e.hit ? 1.2 : 1.0 });
          sound.play('zap', e.x, e.z, { len: 0.25 });
          this.sparks.spawn(e.tx, 1.1, e.tz, 25, 0x9ae0ff, 2.5, 0.4, -4, 0.5);
          break;
        }
        case 'tazed': {
          const K = S && playerById(S, e.id); if (K) sound.play('zap', K.x, K.z, { len: 1.2 });
          if (e.id === this.myId) { this.feed('You were tazed!', 'big'); this.shake = 0.8; this.flash = 0.3; }
          else if (e.by === this.myId) this.feed('Direct hit! ' + name(e.id) + ' is electrocuted.', 'big');
          break;
        }
        case 'taserdead': if (e.id === this.myId) this.feed('Your Taser is out of shots. Swap it at a chest.'); break;
        case 'trapset': break;
        case 'trapped': {
          const by = S && playerById(S, e.by);
          this.feed(`The killer is stunned!`, e.by === this.myId || e.id === this.myId ? 'big' : '');
          this.sparks.spawn(e.x, 0.4, e.z, 80, 0xffe080, 3, 1.2, 0.3, 1.5); this.sparks.spawn(e.x, 0.6, e.z, 60, 0x60c0ff, 2.5, 1.6, -0.5, 1.2);
          sound.play('fade', e.x, e.z, { on: false }); break;
        }
        case 'blind': {
          const by = S && playerById(S, e.by);
          this.feed(`${by ? by.name : 'A survivor'} blinded the killer${e.save ? ' and saved their friend' : ''}!`, e.id === this.myId || e.by === this.myId ? 'big' : '');
          const k = S && playerById(S, e.id); if (k) { this.sparks.spawn(k.x, 2.1, k.z, 40, 0xfff6d8, 2.2, 0.6, 0.2); sound.play('fade', k.x, k.z, { on: false }); }
          break;
        }
        case 'flashdead': if (e.id === this.myId) { this.feed('Your flashlight battery is dead.'); this.flashHeld = false; } break;
        case 'swap': if (e.from === this.myId) this.switchTo(e.to); break; // silent (Possession, Soul Split)
        case 'split':
          this.sparks.spawn(e.x, 0.5, e.z, 90, 0xff3a1a, 3, 1.5, 0.4, 1.4); this.smoke.spawn(e.x, 0.6, e.z, 14, 0x200808, 1.2, 2.2, 0.5, 0.8);
          sound.play('laugh', e.x, e.z);
          if (e.to === this.myId) { this.feed('Your soul jumps into another doll! Your old body keeps hunting: it can put survivors down, but not hook them.', 'big'); this.flash = 0.6; }
          break;
        case 'possessed':
          if (e.id === this.myId) { this.feed(`You are inside ${name(e.id)}. Nobody knows. Down a survivor and hook them, then press G to let go.`, 'big'); this.flash = 0.5; }
          if (e.ghost === this.myId) { this.feed('You have been possessed! Your ghost is frozen until Chucky leaves your body (at most 1:06).', 'big'); this.flash = 0.6; this.shake = 0.6; }
          break;
        case 'depossessed':
          if (e.by === this.myId) this.feed('You leave the body and return to your doll.', 'big');
          if (e.id === this.myId) { this.feed('You are back in your own body.', 'big'); this.flash = 0.4; }
          break;
        case 'takeover':
          if (e.from === this.myId) this.switchTo(e.to);
          this.feed(`${e.name} took over ${e.was}.`, e.to === this.myId ? 'big' : '');
          break;
        case 'hit': {
          const hc = this.chars.get(e.id); if (hc) hc.hitAt = this.t;
          this.petReact(e.id, e.down ? 'panic' : 'jump', e.down ? 3 : 1.2); this.petReact(e.by, 'cheer', 1.5);
          if (e.down) { // downed twice inside a minute: Ted has opinions
            const dl = ((this.downLog ||= {})[e.id] ||= []); dl.push(this.t); while (dl.length && dl[0] < this.t - 60) dl.shift();
            if (dl.length >= 2) this.petSay(e.id, 'cock', 20);
          }
          if (e.by === this.myId) { this.shake = 0.45; this.hitStop = 0.08; this.splat(0.8, true); }
          sound.play('hit', e.x, e.z, { pitch: pitchOf(e.id), down: e.down });
          {
            const kp = S && playerById(S, e.by);
            let dx = kp ? e.x - kp.x : Math.random() - 0.5, dz = kp ? e.z - kp.z : Math.random() - 0.5; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
            const gy = hc ? hc.h || 0 : 0; this.blood.ground = gy;
            // 1.7.0: the blow opens a gash where it landed, blood is thrown off the weapon's path, a mist and bits of flesh
            if (hc && hc.rig.gore) { const a = Math.atan2(-dx, -dz) - hc.yaw; hitWound(hc.rig.gore, a, !!e.down); if (e.down) hitWound(hc.rig.gore, a + 0.5, true); }
            this.blood.spray(e.x, gy + 1.2, e.z, e.down ? 210 : 150, 0x6a0303, dx, dz, 5, 1.4);
            this.blood.spray(e.x, gy + 1.15, e.z, 70, 0x7a0404, -dz * 0.6 + dx * 0.5, dx * 0.6 + dz * 0.5, 3.2, 1.1);
            this.blood.spawn(e.x, gy + 1.1, e.z, 50, 0x4a0202, 1.6, 1.2, -9.8, 0.6); // (2.0.1: no lumps of flesh from a blow with a bat)
            this.decals.add(e.x + dx * 1.05, e.z + dz * 1.05, 1.9 + Math.random() * 0.5, 2, Math.atan2(dx, dz), gy);
            this.decals.add(e.x + dx * 0.3, e.z + dz * 0.3, 0.9, 0, undefined, gy);
            if (e.down) this.decals.add(e.x, e.z, 1.3, 1, undefined, gy);
            this.blood.ground = 0;
          }
          if (e.id === this.myId) { this.flash = 1; this.shake = 0.6; this.splat(1); }
          if (e.by === this.myId && this.view) this.view.userData.bloody = Math.min(1, (this.view.userData.bloody || 0) + 0.5);
          break;
        }
        case 'chainthrow': sound.play('throw', e.x, e.z); sound.play('kick', e.x, e.z); break;
        case 'chainhit': sound.play('thud', e.x, e.z); this.blood.spawn(e.x, 1.2, e.z, 30, 0x6a0505, 2.4, 1.2, -9, 1.2); if (e.id === this.myId) { this.shake = 0.8; this.feed('Hooked! You are being reeled in.', 'big'); } break;
        case 'chaingrab': sound.play('kick', e.x, e.z); this.sparks.spawn(e.x, 1.25, e.z, 20, 0xffd080, 3, 0.5, -9); break;
        case 'nightfall': {
          sound.play(e.on ? 'lightsout' : 'lightson');
          if (e.on) { sound.play('fade', e.x, e.z, { on: true }); if (me && me.role === 'survivor') this.feed('Night falls. You can no longer hear him coming…', 'big'); else if (e.id === this.myId) this.feed('Nightfall: silent for 8s.'); }
          break;
        }
        case 'lightsout': {
          sound.play(e.on ? 'lightsout' : 'lightson');
          if (e.on && me && me.role === 'survivor') this.feed('The lights go out…', 'big');
          break;
        }
        case 'lantern': sound.play('lantern', e.x, e.z); this.sparks.spawn(e.x + 0.34, 1.45, e.z, 25, 0x6aff8a, 1.5, 1, 0.5); break;
        case 'snuff': sound.play('snuff', e.x, e.z); this.smoke.spawn(e.x + 0.34, 1.5, e.z, 6, 0x1a2a1a, 0.6, 2, 0.5, 0.4); if (e.by) this.feed(name(e.by) + ' snuffed a cursed lantern.'); break;
        case 'tele': this.smoke.spawn(e.x, 1, e.z, 18, 0x0a2a12, 1.2, 2, 0.5, 1); this.sparks.spawn(e.x, 1.2, e.z, 40, 0x5aff7a, 2, 1.2, 0.5); sound.play('fade', e.x, e.z, { on: true }); if (e.id === this.myId) this.teleFx = 1; break;
        case 'tele-end': if (e.haunt) { this.smoke.spawn(e.x, 1, e.z, 26, 0x0c1014, 1.2, 2.2, 0.5, 1.1); sound.play('fade', e.x, e.z, { on: false }); const me4 = this.mine(); if (me4 && me4.role === 'survivor' && dist(me4, e) < 10) { this.feed('She is right behind you…', 'big'); this.shake = 0.25; } break; } this.smoke.spawn(e.x, 1, e.z, 18, 0x0a2a12, 1.2, 2, 0.5, 1); this.sparks.spawn(e.x, 1.2, e.z, 50, 0x5aff7a, 2.5, 1.2, 0.5); sound.play('fade', e.x, e.z, { on: false }); break;
        case 'marked': if (e.id === this.myId) this.feed('You have been Marked — the Harrower can see you.', 'big'); break;
        case 'msg': this.feed(e.text); break;
        case 'gen': for (const p of S.players) if (p.role === 'survivor' && Math.hypot(p.x - e.x, p.z - e.z) < 3) this.petReact(p.id, 'cheer', 2);
          sound.play('gen', e.x, e.z);
          this.sparks.spawn(e.x, 1.6, e.z, 60, 0xffc060, 4, 1.2, -6);
          if (S.mode !== 'pages') this.feed(e.left > 0 ? `A generator has been repaired. ${e.left} to go.` : 'All required generators repaired!');
          if (me && me.role === 'killer') this.marker(e.x, 1.5, e.z, 'gen'); // the killer sees where it was finished
          break;
        case 'genfail': {
          if (e.by) this.petSay(e.by, Math.random() < 0.6 ? 'shit' : 'cock', 15);
          const g = this.M.gens[e.id];
          sound.play('genfail', g.x, g.z);
          this.sparks.spawn(g.x, 1.3, g.z, 70, 0xffaa40, 5, 0.8, -9);
          this.smoke.spawn(g.x, 1.4, g.z, 8, 0x202020, 0.8, 2.5, 0.6, 0.6);
          if (me && me.role === 'killer') this.marker(g.x, 1.5, g.z, 'gen');
          break;
        }
        case 'noise': if (me && me.role === 'killer') this.marker(e.x, 1.2, e.z, 'noise'); break;
        case 'powered': sound.play('powered'); this.feed('The exit gates are powered! Escape before the night closes in.', 'big'); break;
        case 'gateopen': { const g = this.M.gates[e.id]; sound.play('gateopen', g.x, g.z); this.feed('An exit gate has been opened!', 'big'); break; }
        case 'escaped': sound.play('escaped'); this.feed(name(e.id) + ' escaped.'); this.petReact(e.id, 'cheer', 3); break;
        case 'infected': {
          this.sparks.spawn(e.x, 0.6, e.z, 60, 0x9aff3a, 3, 1.6, 0.4, 1.2); this.smoke.spawn(e.x, 0.8, e.z, 12, 0x1a3a10, 1, 2.5, 0.6, 0.8);
          sound.play('caged', e.x, e.z);
          if (e.id === this.myId) { this.feed('You have turned! Hunt down the survivors.', 'big'); this.flash = 0.8; this.shake = 1; }
          break;
        }
        case 'pounce': sound.play('swing', e.x, e.z); sound.play('grunt', e.x, e.z, { pitch: 1.6 }); break;
        case 'pounce-hit': sound.play('hit', e.x, e.z); this.blood.spawn(e.x, 1.0, e.z, 45, 0x6a0303, 3, 1.2, -9.8, 1.2); if (e.id === this.myId) { this.shake = 0.9; this.flash = 0.5; this.feed(((this.S.players.find(q => q.id === e.by) || {}).char === 'nosferatu' ? 'Nosferatu leapt on you!' : 'Chucky pounced on you!'), 'big'); } break;
        case 'pounce-wall': sound.play('thud', e.x, e.z); this.sparks.spawn(e.x, 0.6, e.z, 12, 0xffffff, 2, 0.4, -6); if (e.id === this.myId) { this.shake = 0.7; this.feed('You slammed into a wall.'); } break;
        case 'pounce-land': sound.play('thud', e.x, e.z); break;
        case 'bearset': sound.play('trapset', e.x, e.z); if (e.id === this.myId) this.feed('Bear trap set.'); break;
        case 'bearfail': if (e.id === this.myId) this.feed('No room for a trap here.'); break;
        case 'haunt': {
          this.smoke.spawn(e.x, 1, e.z, 22, 0x101418, 1.1, 2, 0.5, 1); sound.play('fade', e.x, e.z, { on: true });
          if (e.id === this.myId) this.teleFx = 0.8;
          break;
        }
        case 'hauntfail': if (e.id === this.myId) this.feed("She can't reach that spot."); break;
        case 'beam': if (e.on) sound.play('fade', undefined, undefined, { on: true, vol: 0.5 }); break;
        case 'spotted': {
          const tp = S && playerById(S, e.id);
          if (e.id === this.myId) { this.feed("Angeline's eyes found you: her next hit puts you down.", 'big'); this.flash = 0.25; this.spotFx = 1; }
          else if (e.by === this.myId) this.feed(name(e.id) + ' is Spotted: one hit downs them.');
          if (tp) this.sparks.spawn(tp.x, 1.5, tp.z, 24, 0xffd23a, 1.6, 0.8, 0.5);
          break;
        }
        case 'lullaby': {
          sound.play('whisper', e.x, e.z, { vol: 1 });
          if (e.id === this.myId) this.feed(e.ids.length ? `Lullaby: ${e.ids.length} of them can't run.` : 'Lullaby… nobody close enough to hear it.');
          else if (e.ids.includes(this.myId)) this.feed("You hear her humming. You're too drowsy to run.", 'big');
          this.smoke.spawn(e.x, 1.2, e.z, 20, 0x3a2a5a, 2.2, 1.6, 0.2, 1.2);
          break;
        }
        case 'gaze': {
          const me3 = this.mine();
          if (e.on) {
            sound.play('whisper', e.x, e.z, { vol: 1 }); sound.play('scream', e.x, e.z, { pitch: 0.55, len: 0.9 });
            if (e.id === this.myId) this.feed('Cursed Gaze: whoever looks at you now is yours.', 'big');
            else if (me3 && me3.role === 'survivor') this.feed("Slendrina's eyes are open. Don't look at her.", 'big');
          }
          break;
        }
        case 'cursed': if (e.id === this.myId) { this.feed('You looked at her. You are Cursed.', 'big'); this.shake = 0.3; } break;
        case 'doomed': if (e.id === this.myId) { this.feed('The curse is complete: her next hit puts you down.', 'big'); this.flash = 0.4; sound.play('whisper', undefined, undefined, { vol: 1 }); } else if (e.by === this.myId) this.feed(name(e.id) + ' is fully Cursed: one hit puts them down.'); break;
        case 'bearclose': sound.play('trap', e.x, e.z); break;
        case 'bearsnap': {
          sound.play('trap', e.x, e.z); sound.play('scream', e.x, e.z, { pitch: pitchOf(e.id), len: 1.2 });
          this.blood.spawn(e.x, 0.3, e.z, 40, 0x6a0303, 2.2, 0.8, -9.8, 1); if (this.decals) this.decals.add(e.x, e.z, 0.7, 0);
          const bm = this.bearMeshes && [...this.bearMeshes.values()].find(m => Math.hypot(m.position.x - e.x, m.position.z - e.z) < 0.2);
          { const g = makeExecTrap(), tp = S && playerById(S, e.id); g.position.set(e.x, (tp && tp.fl ? heightAt(this.M, tp) : 0) + 0.02, e.z); g.rotation.y = bm ? bm.rotation.y : 0; this.scene.add(g); (this.snapTraps ||= []).push({ g, t: 0 }); }
          if (e.id === this.myId) { this.feed('You stepped in a bear trap!', 'big'); this.shake = 0.7; this.flash = 0.4; }
          else if (e.by === this.myId) this.feed(name(e.id) + ' is caught in your trap.', 'big');
          this.petReact(e.id, 'panic', 2.5);
          void bm; break;
        }
        case 'hearyou': {
          const p = S && playerById(S, e.id);
          if (e.id === this.myId) this.feed(e.ids.length ? `You hear ${e.ids.length} of them. Your next hit on them puts them down.` : 'Silence. For now.');
          else if (this.mine() && e.ids.includes(this.myId)) { this.feed('Granny heard you! Her next hit will put you down.', 'big'); this.shake = 0.3; sound.play('fade', e.x, e.z, { on: true }); }
          else if (this.mine() && this.mine().role === 'survivor') { this.feed('Granny is listening… keep quiet.', 'big'); sound.play('fade', p ? p.x : e.x, p ? p.z : e.z, { on: true }); }
          break;
        }
        case 'rush': {
          sound.play('swing', e.x, e.z); sound.play('roar', e.x, e.z, { pitch: 1.3 });
          if (e.id === this.myId) this.shake = 0.25 + (e.charge || 0) * 0.3;
          break;
        }
        case 'shot': {
          // Grandpa's shotgun: the blast, a muzzle flash, the pellets' path, and blood if it found someone
          sound.play('shotgun', e.x, e.z);
          const c = this.chars.get(e.id); if (c) c.shotAt = this.t;
          const dx = e.ex - e.x, dz = e.ez - e.z, L = Math.hypot(dx, dz) || 1, fx = dx / L, fz = dz / L;
          this.sparks.spawn(e.x + fx * 1.0, 1.45, e.z + fz * 1.0, 26, 0xffc060, 5, 0.18, 0, 0.6);
          this.smoke.spawn(e.x + fx * 1.1, 1.45, e.z + fz * 1.1, 6, 0x8a8478, 0.6, 1.4, 0.3, 0.5);
          this.tracer(e.x + fx * 1.0, e.z + fz * 1.0, e.ex, e.ez);
          if (e.to != null) {
            this.blood.spawn(e.ex, 1.2, e.ez, 14 + e.dmg, 0x6a0303, 2.2, 1.0, -9.8, 0.8);
            const tgt = S && playerById(S, e.to);
            if (e.to === this.myId) { this.shake = 0.35 + e.dmg / 60; this.flash = 0.18 + e.dmg / 120; this.feed(`Shot from ${e.d}m: -${e.dmg} (${tgt ? Math.max(0, tgt.shp ?? 100) : '?'} left)`); }
            if (e.id === this.myId) this.feed(`Hit ${tgt ? tgt.name : ''} from ${e.d}m: ${e.dmg} damage${e.d < 8 ? ' (too close: back off for more)' : ''}`);
          } else if (e.id === this.myId) this.feed('Missed.');
          if (e.id === this.myId) { this.shake = Math.max(this.shake, 0.45); if (this.view) this.view.userData.recoil = 1; }
          break;
        }
        case 'rushhit': {
          sound.play('thunk', e.x, e.z); this.blood.spawn(e.x, 1.1, e.z, 40, 0x6a0303, 2.6, 1.2, -9.8, 0.8);
          if (e.id === this.myId) { this.shake = 0.8; if (this.view) this.view.userData.bloody = 1; }
          break;
        }
        case 'bodyswap': {
          for (const [x, z] of [[e.x0, e.z0], [e.x1, e.z1]]) { this.smoke.spawn(x, 0.8, z, 22, 0x0a0a0a, 1.0, 1.8, 0.4, 0.9); sound.play('fade', x, z, { on: true }); }
          if (e.id === this.myId) { this.teleFx = 1; this.feed('Body Swap!'); }
          else if (this.mine() && this.mine().role === 'survivor' && Math.hypot(this.mine().x - e.x1, this.mine().z - e.z1) < 20) this.feed('Granny crawled out of nowhere…', 'big');
          break;
        }
        case 'rushvault': sound.play('break', e.x, e.z); this.sparks.spawn(e.x, 1.2, e.z, 20, 0xc8b090, 2, 0.6, -8, 0.6); if (e.id === this.myId) this.shake = 0.5; break;
        case 'rushsmash': this.sparks.spawn(e.x, 0.8, e.z, 30, 0xb08858, 2.5, 0.8, -9, 0.8); if (e.id === this.myId) this.shake = 0.6; break;
        case 'slam': {
          sound.play('thud', e.x, e.z); sound.play('kick', e.x, e.z);
          this.smoke.spawn(e.x, 0.3, e.z, 30, 0x6a5a48, 2.2, 1.2, 0.2, 1.4);
          if (e.id === this.myId) { this.shake = 1.0; this.flash = 0.25; this.feed(e.hit.length ? `Ground Slam! ${e.hit.length} struck.` : 'Ground Slam!'); }
          else if (this.mine() && e.hit.includes(this.myId)) this.shake = 0.8;
          break;
        }
        case 'rushwall': {
          sound.play('thud', e.x, e.z); sound.play('stun', e.x, e.z);
          if (e.id === this.myId) { this.feed('Into the wall!'); this.shake = 0.9; }
          break;
        }
        case 'creep': {
          this.smoke.spawn(e.x, 1, e.z, 16, 0x0a0a0a, 1.1, 2, 0.5, 1); sound.play('fade', e.x, e.z, { on: true });
          if (e.id === this.myId) this.teleFx = 1;
          break;
        }
        // ---- Slendrina's Father ----
        case 'lash': {
          this.lashFx(e); sound.play('whisper', e.x, e.z, { pitch: 0.6 });
          if (e.hit === this.myId) { this.shake = 0.5; this.feed('The tendrils caught you!', 'big'); }
          else if (e.id === this.myId && e.hit == null) this.feed('The lash missed.');
          break;
        }
        case 'fstep': {
          const kc = this.chars.get(e.id); if (kc) kc.rig.setOpacity && kc.rig.setOpacity(0.25);
          this.smoke.spawn(e.x, 1.3, e.z, 18, 0x060606, 1.2, 1.2, 0.3, 1);
          if (e.to === this.myId) { sound.play('whisper', e.x, e.z, { pitch: 0.5 }); this.feed('Something is behind you.', 'big'); }
          break;
        }
        case 'fstep-end': {
          const kc = this.chars.get(e.id); if (kc) { kc.rig.setOpacity && kc.rig.setOpacity(1); kc.x = e.x; kc.z = e.z; }
          this.smoke.spawn(e.x, 1.3, e.z, 22, 0x060606, 1.4, 1.2, 0.3, 1);
          if (e.to === this.myId) { sound.play('spotted'); this.staticK = 1; this.shake = 0.4; }
          break;
        }
        case 'teddy': sound.play('whisper', e.x, e.z, { pitch: 1.6 }); break;
        case 'pepper': {
          const f = { x: Math.sin(e.yaw), z: Math.cos(e.yaw) };
          for (let k = 1; k <= 6; k++) this.smoke.spawn(e.x + f.x * k * 0.55, 1.45, e.z + f.z * k * 0.55, 3, 0xd86a2a, 0.5, 0.7, 0.2, 0.5);
          sound.play('snuff', e.x, e.z, { pitch: 1.8 });
          if (e.id === this.myId && !e.hit) this.feed('You missed: get closer (3.6m).');
          break;
        }
        case 'peppered': {
          if (e.id === this.myId) { this.feed(`Pepper spray! You're blinded for ${e.t}s.`, 'big'); this.shake = 0.5; }
          else if (e.by === this.myId) this.feed(`Right in the eyes: ${name(e.id)} is blinded for ${e.t}s.`, 'big');
          { const kc = this.chars.get(e.id); if (kc) sound.play('grunt', kc.x, kc.z); }
          break;
        }
        case 'pepperdead': if (e.id === this.myId) this.feed('Your Pepper Spray is empty. Swap it at a chest.'); break;
        case 'pacify': {
          if (e.id === this.myId) { this.feed(`A Teddy! You're pacified for ${e.t}s.`, 'big'); this.shake = 0.3; }
          else if (e.by === this.myId) this.feed(`${name(e.id)} saw your Teddy: pacified for ${e.t}s!`, 'big');
          else this.feed(`${name(e.by)}'s Teddy pacified ${name(e.id)}.`);
          sound.play('stun', e.x, e.z);
          break;
        }
        case 'teddygone': if (e.id === this.myId) this.feed('Your Teddy is spent for this match.'); break;
        // 1.6.0: Sawed-Off (Grandpa perk)
        case 'sawing': if (e.id === this.myId) this.feed('Every generator is done: sawing the barrel off…', 'big'); else if (me && me.role === 'survivor') this.feed('You hear a hacksaw somewhere…'); sound.play('chainsaw', e.x, e.z, { pitch: 1.8, vol: 0.4 }); break;
        case 'sawedoff': if (e.id === this.myId) this.feed('Sawed-Off: two quick shots, 12m, deadlier up close.', 'big'); else this.feed(`${name(e.id)} sawed off his shotgun!`, 'big'); break;
        // 1.5.3: GTA VI (PlayStation), collectables
        case 'psthrow': sound.play('throw', e.x, e.z, { pitch: 1.3 }); break;
        case 'psland': sound.play('thunk', e.x, e.z); break;
        case 'psgone': if (e.id === this.myId) this.feed('No GTA VI left to throw this match.'); break;
        case 'gamed': {
          if (e.id === this.myId) { this.feed('GTA VI! You sit down to play for 5s…', 'big'); this.shake = 0.25; }
          else if (e.by === this.myId) this.feed(`Direct hit! ${name(e.id)} is playing GTA VI for 5s.`, 'big');
          else this.feed(`${name(e.id)} sat down to play GTA VI (${name(e.by)}).`);
          sound.play('stun', e.x, e.z); sound.play('escaped', e.x, e.z, { vol: 0.5 });
          break;
        }
        case 'coll': {
          const C = COLL[e.c], nm = C ? C.name : 'a collectable';
          if (e.by === this.myId) { this.feed(`You found ${nm}! (Profile > Collectables)`, 'big'); sound.play('escaped'); try { dispatchEvent(new CustomEvent('gdbd-coll', { detail: { c: e.c } })); } catch {} }
          else if (C && C.rarity === 'legendary') this.feed(`${name(e.by)} found ${nm}!`);
          else sound.play('pickup', e.x, e.z, { pitch: 1.5 });
          break;
        }
        case 'page': {
          sound.play('whisper', this.M.gens[e.id].x, this.M.gens[e.id].z, { pitch: 0.7 });
          this.feed(`${e.n} / ${e.of} pages${e.n >= e.of ? ': the gates have power!' : ''}`, 'big');
          if (me && me.role === 'survivor') this.staticK = 0.6; // (the static flares: he heard)
          break;
        }
        case 'shufwarn': this.feed('CHAOS SHUFFLE in 3…', 'big'); sound.play('whisper', me ? me.x : 0, me ? me.z : 0, { pitch: 0.5 }); break;
        case 'shuffle': {
          this.teleFx = 1; this.shake = 0.5; sound.play('roar', me ? me.x : 0, me ? me.z : 0, { vol: 0.5 });
          if (e.a === this.myId || e.b === this.myId) { const m2 = this.mine(); this.feed(m2 && m2.role === 'killer' ? 'CHAOS SHUFFLE: you are the killer now. Hunt!' : 'CHAOS SHUFFLE: you are a survivor now. Run!', 'big'); }
          break;
        }
        case 'fstep-none': if (e.id === this.myId) this.feed('Look at a survivor to step behind them.'); break;
        case 'staticrev': if (e.id === this.myId) this.feed("You stared too long. He knows where you are.", 'big'); else if (e.by === this.myId) this.feed(name(e.id) + ' looked at you. Revealed.'); break;
        // ---- City Mode ----
        case 'hidein': case 'hideout': {
          cityHideFx(this, e.id, false); sound.play('thunk', e.x, e.z, { vol: 0.5 });
          if (e.k === 'hidein' && e.by === this.myId) this.feed('You are hiding. The killer can still search it.');
          break;
        }
        case 'search': {
          cityHideFx(this, e.id, true); sound.play('thud', e.x, e.z);
          if (e.found === this.myId) { this.feed('The killer found you!', 'big'); this.shake = 0.6; }
          else if (e.by === this.myId && e.found == null) this.feed('Nobody in there.');
          else if (e.by === this.myId) this.feed('Found ' + name(e.found) + '!', 'big');
          break;
        }
        case 'pedkill': case 'runover': {
          this.blood.spawn(e.x, 1.0, e.z, 26, 0x6a0505, 2.6, 0.9);
          this.decals.add(e.x, e.z, 0.5 + Math.random() * 0.4, 0);
          sound.play(e.k === 'runover' ? 'thud' : 'hit', e.x, e.z, { down: true });
          sound.play('scream', e.x, e.z, { pitch: 1.25, len: 0.5 });
          if (e.by === this.myId) this.feed((e.k === 'runover' ? 'Ran over a pedestrian' : 'Pedestrian killed') + (e.got ? ` · +${e.got} Embers` : ' · (no more Embers for that this match)'));
          break;
        }
        case 'scream': sound.play('scream', e.x, e.z, { pitch: 1.3 + Math.random() * 0.3, len: 0.7 }); break;
        case 'carjack': sound.play('thunk', e.x, e.z); if (e.by === this.myId) this.feed("You pulled the driver out. It's yours."); break;
        case 'cardoor': sound.play('thunk', e.x, e.z, { vol: 0.4 }); if (e.in && e.by === this.myId) this.feed("Victim's Car: " + (MOBILE ? 'push the stick to drive and steer, USE to get out.' : 'W / S to drive, A / D to steer, hold E to get out.')); break;
        case 'carhit': {
          sound.play('thud', e.x, e.z);
          if (e.id === this.myId) { this.shake = 0.8; this.feed(e.ram ? 'Rammed by a car!' : 'Knocked over by a car!', 'big'); }
          else if (e.by === this.myId && e.ram) this.feed('You rammed the killer!', 'big');
          break;
        }
        case 'battswap': { const c = this.M.chests && this.M.chests[e.id]; if (c) sound.play('zap', c.x, c.z, { len: 0.25 }); if (e.by === this.myId) this.feed(`Batteries in: +${e.n} taser shot${e.n === 1 ? '' : 's'}.`); break; }
        case 'crowcaw': { // 1.6.0: the Tamed Crow
          const owner = S && playerById(S, e.id), K = S && playerById(S, e.by);
          if (owner) sound.play('caw', owner.x, owner.z, { n: 2 + (Math.random() < 0.4 ? 1 : 0) });
          if (e.id === this.myId && K) this.feed(`Your crow spotted ${K.name}! (${Math.round(dist(owner, K))}m)`, 'big');
          break;
        }
        case 'kidcry': {
          sound.play('scream', e.x, e.z, { pitch: 3.1, len: 0.6 });
          const me3 = this.mine();
          if (e.id === this.myId) { this.feed("The Child of Slendrina saw you and shrieked! The killer knows where you are.", 'big'); this.shake = 0.2; }
          else if (me3 && me3.role === 'killer') this.feed('The Child found ' + name(e.id) + '.');
          break;
        }
        case 'spidermom': {
          sound.play('scream', e.x, e.z, { pitch: 2.2, len: 0.5 });
          const me2 = this.mine();
          if (e.id === this.myId) { this.feed('Spider Mom saw you and webbed you! Granny knows where you are.', 'big'); this.shake = 0.25; }
          else if (me2 && me2.role === 'killer' && me2.char === 'granny') this.feed('Spider Mom found ' + name(e.id) + ' at a generator.');
          { const t = S && playerById(S, e.id); if (t) this.smoke.spawn(t.x, 0.8, t.z, 18, 0xe8e8e0, 0.8, 1.2, 0.2, 0.6); }
          break;
        }
        case 'laugh': {
          sound.play('laugh', e.x, e.z);
          const c = this.chars.get(e.id); if (c) c.laughAt = this.t;
          if ((e.ids || []).includes(this.myId)) { this.feed('"Hi, I\'m Chucky. Wanna play?" He heard you. You are revealed.', 'big'); this.flash = 0.2; }
          else if (e.id === this.myId) this.feed((e.ids || []).length ? `${(e.ids || []).length} survivor${(e.ids || []).length === 1 ? '' : 's'} revealed.` : 'Nobody close enough to hear.');
          break;
        }
        case 'sawthrow': { const p = S && playerById(S, e.id); sound.play('chainsaw', e.x, e.z); if (p && p.id !== this.myId) this.feed('Chainsaw!'); break; }
        case 'sawhit': sound.play('chainsaw', e.x, e.z); this.blood.spawn(e.x, 1.2, e.z, 70, 0x6a0303, 3.4, 1.4, -9.8, 1.4); if (e.id === this.myId) { this.shake = 1; this.flash = 0.8; this.feed('The chainsaw cut you down!', 'big'); } break;
        case 'sawland': sound.play('thud', e.x, e.z); this.sparks.spawn(e.x, 0.2, e.z, 14, 0xffd080, 2, 0.4, -9); break;
        case 'sawpickup': if (e.id === this.myId) this.feed(e.back ? 'Your chainsaw is back in your hand.' : 'Chainsaw picked up.'); break;
        case 'card': {
          sound.play('card', e.x, e.z);
          if ((e.ids || []).includes(this.myId)) { this.feed('"Look at that subtle off-white coloring. The tasteful thickness of it." You are intimidated: slowed and revealed.', 'big'); this.flash = 0.25; }
          else if (e.id === this.myId) this.feed((e.ids || []).length ? `Business card: ${(e.ids || []).length} intimidated.` : 'Nobody saw your card.');
          break;
        }
        case 'chainland': sound.play('thud', e.x, e.z); this.smoke.spawn(e.x, 0.3, e.z, 10, 0x2a2622, 1.4, 1.2, 0.3, 0.6); if (e.id === this.myId) this.shake = 0.8; break;
        case 'pulse': if (e.moon) { if (me && me.role === 'survivor' && me.st === 'ok') { this.feed('The Blood Moon shows you to the killer!', 'big'); this.flash = 0.2; } else if (me && me.role === 'killer') this.feed('The Blood Moon reveals every survivor.', 'big'); break; }
          if (me && me.role === 'survivor' && me.st === 'ok') { this.feed('The infected can sense you…', 'big'); this.flash = 0.2; } else if (me && me.role === 'killer') this.feed('You sense the living.'); break;
        case 'exposed': if (me && me.role === 'survivor') this.feed(`${name(e.by)}'s Exposure: the killer is revealed!`, e.by === this.myId ? 'big' : ''); if (e.id === this.myId) this.feed('Exposed! The survivors can see you.', 'big'); break;
        case 'overclock': this.sparks.spawn(e.x, 1.5, e.z, 30, 0x8affff, 2, 0.8, -6); if (me && me.role === 'survivor') this.feed('Overclock: another generator jumped ahead.'); break;
        case 'laststand': if (e.id === this.myId) { this.feed('You are the last survivor! Survive 45 seconds.', 'big'); this.flash = 0.4; } sound.play('powered'); break;
        case 'drop': { const b = this.M.bars[e.id]; sound.play('drop', b.x, b.z); this.smoke.spawn(b.x, 0.3, b.z, 6, 0x5a5048, 1.2, 1.5, 0.3, 1.2); break; }
        case 'break': { const b = this.M.bars[e.id]; sound.play('break', b.x, b.z); this.blood.spawn(b.x, 0.6, b.z, 40, 0x6a4a30, 4, 1.2, -9, 1.5); break; }
        case 'stun': { this.petReact(e.id, 'jump', 1); const p = S && playerById(S, e.id); if (p) { sound.play('stun', p.x, p.z); this.sparks.spawn(p.x, 2.2, p.z, 12, 0xffffff, 1.5, 0.6, 0); } if (e.id === this.myId) this.shake = 0.8; this.feed(name(e.id) + ' was stunned!'); break; }
        case 'kick': { const g = this.M.gens[e.id]; sound.play('kick', g.x, g.z); this.sparks.spawn(g.x, 1.0, g.z, 25, 0xffd080, 3, 0.6, -9); break; }
        case 'vault': if (e.id !== this.myId) sound.play('vault', e.x, e.z, { fast: e.fast }); break;
        case 'dropped': if (e.id === this.myId) this.feed('Dropped! You are back on your feet: run.', 'big'); break;
        case 'struggle': {
          const c = this.M.cages[e.cage]; if (c) { sound.play('fade', c.x, c.z, { on: true }); this.sparks.spawn(c.x, 0.4, c.z, 40, 0xff3010, 2, 1.6, 1.2); }
          if (e.id === this.myId) { this.feed('The Entity has come for you! Hit the skill checks to hold it off.', 'big'); this.flash = 0.4; }
          break;
        }
        case 'caged': { const c = this.M.cages[e.cage]; sound.play('caged', c.x, c.z); this.sparks.spawn(c.x, 0.3, c.z, 50, 0xff5020, 3, 1.5, 1); break; }
        case 'died': {
          if (e.how === 'executed' || e.how === 'bled out') this.decals.add(e.x, e.z, 2.2, 1);
          if (e.how === 'sacrificed' && e.cage >= 0) { const c = this.M.cages[e.cage]; this.decals.add(c.x, c.z, 1.9, 1); this.decals.add(c.x + 0.6, c.z - 0.4, 1.0, 0); this.smoke.spawn(c.x, 0.5, c.z, 40, 0x0a0a0a, 1.5, 3.5, 1.2, 0.6); this.sparks.spawn(c.x, 1.2, c.z, 80, 0xff3010, 3, 2, 2); }
          sound.play('sacrifice');
          if (e.id === this.myId) this.feed('You did not survive the night.', 'big');
          break;
        }
        case 'rescued': if (e.by !== -1) this.feed(name(e.id) + ' was freed by ' + name(e.by) + '.'); break;
        case 'wiggle-free': this.feed(name(e.id) + ' struggled free!'); sound.play('stun', e.x, e.z); break;
        case 'pickup': { this.petReact(e.id, 'panic', 4); this.petReact(e.by, 'cheer', 1.5); const p = S && playerById(S, e.id); if (p) sound.play('pickup', p.x, p.z, { pitch: pitchOf(e.id) }); break; }
        case 'healed': this.petReact(e.id, 'cheer', 1.5); if (e.id === this.myId || e.by === this.myId) sound.play('heal'); break;
        case 'throw': sound.play('throw', e.x, e.z); break;
        case 'spearend': sound.play('thunk', e.x, e.z); this.blood.spawn(e.x, e.y, e.z, 10, 0x8a7a60, 2, 0.6); break;
        case 'fade': { const p = S && playerById(S, e.id); if (p) sound.play('fade', p.x, p.z, { on: e.on }); break; }
        case 'rampage': { const p = S && playerById(S, e.id); if (p) sound.play('roar', p.x, p.z); break; }
        case 'exec': { const p = S && playerById(S, e.id); if (p) sound.play('caged', p.x, p.z); if (e.id === this.myId) this.feed('You are being executed…', 'big'); if ((e.id === this.myId || e.by === this.myId) && MORI[e.char]) try { dispatchEvent(new CustomEvent('gdbd-mori', { detail: { k: e.char, role: e.by === this.myId ? 'given' : 'faced', victim: p && p.char } })); } catch {} break; } // (1.7.0: the Executions collection)
        case 'escfail': if (e.id === this.myId) this.feed(`You failed to unhook yourself (${e.left} attempts left) and lost some time.`); break;
        case 'whiff': this.petSay(e.id, 'cock', 25); break;
        case 'sc': if (e.r === 'miss') this.petSay(e.id, Math.random() < 0.6 ? 'shit' : 'cock', 15); if (e.r === 'miss' && e.id !== this.myId) { const p = S && playerById(S, e.id); if (p) sound.play('genfail', p.x, p.z); } break;
      }
    }
  }
  // dynamic resolution + FPS counter
  perf(dt) {
    const real = this.lastNow ? (performance.now() - this.lastNow) / 1000 : 1 / 60;
    this.lastNow = performance.now();
    this.ftAvg += (Math.min(0.2, real) - this.ftAvg) * 0.05;
    this.fpsN++; this.fpsT += real;
    if (this.fpsT > 0.5) { if (this.settings.showFps) { if (this.gpuShort == null) { try { const gl = this.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); this.gpuShort = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '').replace(/^ANGLE \(|\)$/g, '').split(',').slice(-2, -1).join('').replace(/Direct3D.*|\(0x[0-9A-F]+\)/gi, '').trim().slice(0, 40); } catch { this.gpuShort = ''; } } $('fps').textContent = Math.round(this.fpsN / this.fpsT) + ' FPS · ' + (this.pr * 100).toFixed(0) + '% res' + (this.gpuShort ? ' · ' + this.gpuShort : ''); } this.fpsN = 0; this.fpsT = 0; } // (1.6.0: the FPS counter also names the GPU that draws the game)
    if (this.settings.dynres === false) return;
    // 1.7.0: every change resizes every post-processing buffer (a hitch of its own), and with the old 1.2 s / 0.05 steps a frame
    // rate near 40 went down, up, down... a hitch every second or two all match. Now: at most every 4 s, bigger steps, and it
    // only goes back up after a long stretch well above 60 fps.
    this.drT += real;
    if (this.drT < 4) return;
    this.drT = 0;
    const fps = 1 / this.ftAvg;
    let pr = this.pr;
    this.drHigh = fps > 66 ? (this.drHigh || 0) + 1 : 0;
    if (fps < 38 && pr > this.q.minPixel) { pr = Math.max(this.q.minPixel, pr - 0.15); this.drHigh = -4; }
    else if (this.drHigh >= 4 && pr < this.q.pixel) { pr = Math.min(this.q.pixel, pr + 0.1); this.drHigh = 0; }
    if (pr !== this.pr) { this.pr = pr; this.renderer.setPixelRatio(pr); this.renderer.setSize(innerWidth, innerHeight); if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(innerWidth, innerHeight); } }
  }

  // 1.6.0: Performance test (pause menu / F9): ~20 s in the match, one effect off at a time, the fps of each, the GPU and the settings.
  // Its table tells which effect costs the frame rate on the player's own machine.
  async runBench() {
    if (this.benching || this.disposed) return;
    this.benching = true;
    const R = this.renderer, sc = this.scene, W = this.W, wait = ms => new Promise(r => setTimeout(r, ms));
    const box = document.createElement('div'); box.id = 'bench'; box.innerHTML = '<b>Performance test</b><span>Keep still for about 20 seconds…</span>'; document.body.appendChild(box);
    const measure = async (warm = 700) => { await wait(warm); this.benchFrames = 0; const t0 = performance.now(); await wait(1600); return this.benchFrames / ((performance.now() - t0) / 1000); };
    const res = [], step = async (name, on, off, warm) => { if (this.disposed) return; box.querySelector('span').textContent = name + '…'; try { on && on(); res.push([name, await measure(warm)]); } finally { off && off(); } };
    const hide = pred => { const L = []; sc.traverse(o => { if (o.visible && pred(o)) { o.visible = false; L.push(o); } }); return () => L.forEach(o => { o.visible = true; }); };
    let un = null;
    await step('As it is', null, null, 400);
    if (this.composer) { const c = this.composer; await step('No post-processing (glow, rays, colour, AA)', () => { this.composer = null; }, () => { this.composer = c; }); }
    if (this.bloom) await step('No glow (bloom)', () => { this.bloom.enabled = false; }, () => { this.bloom.enabled = true; });
    if (this.rays) await step('No moon rays', () => { this.rays.enabled = false; }, () => { this.rays.enabled = true; });
    if (W.moon && W.moon.castShadow) await step('No shadows', () => { W.moon.castShadow = false; }, () => { W.moon.castShadow = true; }, 3500);
    if (W.pool && W.pool.length) await step('No lamp lights', () => { W.benchOff = true; }, () => { W.benchOff = false; });
    if (sc.environment) { const e = sc.environment; await step('No reflections', () => { sc.environment = null; }, () => { sc.environment = e; }, 3500); }
    await step('No grass', () => { un = hide(o => o.name === 'grass'); }, () => un && un());
    await step('No lamp beams / fog / glows', () => { un = hide(o => (o.material && (o.material.blending === THREE.AdditiveBlending || (o.material.transparent && o.renderOrder === 2))) || o.isSprite); }, () => un && un());
    { const pr = R.getPixelRatio(), set = p => { R.setPixelRatio(p); R.setSize(innerWidth, innerHeight); if (this.composer) { this.composer.setPixelRatio(p); this.composer.setSize(innerWidth, innerHeight); } };
      await step('Half resolution', () => set(pr * 0.5), () => set(pr)); }
    await step('Nothing drawn (the ceiling)', () => { this.benchNoDraw = true; }, () => { this.benchNoDraw = false; });
    this.benching = false;
    if (this.disposed) { box.remove(); return; }
    let gpu = ''; try { const gl = R.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch {}
    const base = res[0] ? res[0][1] : 1, g = this.settings.gfx || {};
    const lines = [`Granny x DBD performance test`, `GPU: ${gpu}`, `Quality: ${this.settings.quality} · screen ${innerWidth}x${innerHeight} @${devicePixelRatio} · drawn at ${Math.round(R.getPixelRatio() * 100)}% · overrides ${JSON.stringify(g)}`]
      .concat(res.map(([n, f]) => `${n}: ${f.toFixed(0)} fps${n === 'As it is' ? '' : ` (${f >= base ? '+' : ''}${(f - base).toFixed(0)})`}`));
    box.innerHTML = `<b>Performance test</b><pre>${lines.map(l => l.replace(/[<&]/g, c => c === '<' ? '&lt;' : '&amp;')).join('\n')}</pre><div><button class="btn small primary" data-c>Copy</button> <button class="btn small" data-x>Close</button></div>`;
    box.querySelector('[data-c]').onclick = () => { try { navigator.clipboard.writeText(lines.join('\n')); box.querySelector('[data-c]').textContent = 'Copied'; } catch {} };
    box.querySelector('[data-x]').onclick = () => box.remove();
  }

  splat(op = 1, fine = false) {
    const el = $('splat'); if (!el) return;
    el.style.setProperty('--sp', op);
    el.style.setProperty('--sx', Math.random() < 0.5 ? -1 : 1); el.classList.toggle('b', Math.random() < 0.5); el.classList.toggle('k', !!fine);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  feed(text, cls = '') {
    const el = document.createElement('div');
    if (MOBILE) { const me = this.mine && this.mine(); text = mobileText(text, me && me.char); }
    el.className = 'feed-item ' + cls; el.textContent = text;
    $('feed').prepend(el);
    setTimeout(() => el.classList.add('out'), 4500);
    setTimeout(() => el.remove(), 5200);
    while ($('feed').children.length > 5) $('feed').lastChild.remove();
  }
  marker(x, y, z, kind) {
    const el = document.createElement('div');
    el.className = 'marker ' + kind;
    $('markers').appendChild(el);
    this.markers.push({ el, x, y, z, t: 0 });
  }

  // ---------------- HUD ----------------
  buildStaticHUD(S) {
    const me = playerById(S, this.myId);
    if (MOBILE) setTouchCtx(me.role, me.char);
    const perkDefs = me.role === 'killer' ? KILLER_PERKS : SURV_PERKS;
    $('perks').innerHTML = me.perks.map(k => perkDefs[k] ? `<div class="diamond ${me.role === 'killer' ? 'k' : ''}" title="${esc(perkDefs[k].name)}: ${esc(perkDefs[k].desc)}">${icon(k)}</div>` : '').join('');
    $('power').classList.toggle('hidden', me.role !== 'killer');
    $('crosshair').classList.toggle('hidden', me.role !== 'killer');
    $('item').classList.toggle('hidden', me.role !== 'survivor' || me.st === 'ghost');
    this.renderItemHUD(me);
    const teamOf = p => (p.role === 'survivor' && (p.st !== 'ghost' || p.id === this.myId)) || p.disguise || p.outcome === 'infected';
    $('team').classList.toggle('compact', S.players.filter(teamOf).length > 5);
    $('team').innerHTML = S.players.filter(teamOf).map(p =>
      `<div class="tm ${p.id === this.myId ? 'me' : ''}" id="tm-${esc(p.id)}"><div class="tm-por">${icon('healthy')}</div><div class="tm-body"><div class="tm-name">${esc(p.name)}${p.bot ? '<small>BOT</small>' : ''}${p.id === this.myId ? '<small>YOU</small>' : ''}</div><div class="tm-stage"><i></i><i></i></div><div class="tm-bar"><div></div></div>${this.grandpaOn(S) ? '<div class="tm-shp" title="Shotgun health: three long-range shots put you down"><div></div></div>' : ''}</div></div>`).join('');
    this.hudCache = {};
    const k = (x) => `<kbd>${x}</kbd>`;
    $('controls-hint').innerHTML = me.disguise
      ? `${k(moveLabel(this.settings))} move · ${k('LMB')} strike · ${k(KL(this.settings, 'interact'))} pick up / hook · ${k(KL(this.settings, 'space'))} vault · ${k(KL(this.settings, 'item'))} let go (after a down and a hook) · ${k(KL(this.settings, 'status'))} status`
      : me.st === 'ghost'
      ? 'You are a frozen ghost · Chucky has your body (1:06 at most) · nobody can see you'
      : me.role === 'killer'
      ? `${k(moveLabel(this.settings))} move · ${k('LMB')} strike · ${k('RMB')} ${esc(KILLERS[me.char].ability.name)}${me.char === 'lamplighter' ? ` · ${k(KL(this.settings, 'ability2'))} Shadow Step` : KILLERS[me.char].ability2 ? ` · ${k(KL(this.settings, 'ability2'))} ${esc(KILLERS[me.char].ability2.name)}` : ''} · ${k(KL(this.settings, 'interact'))} interact · ${k(KL(this.settings, 'execute'))} execute · ${k(KL(this.settings, 'space'))} ${me.char === 'chucky' ? 'jump' : 'vault'}${me.char === 'chucky' ? ` · ${k(KL(this.settings, 'item'))} possess · ${k(KL(this.settings, 'split'))} soul split` : ''} · ${k(KL(this.settings, 'drop'))} drop · ${k(KL(this.settings, 'status'))} status`
      : `${k(moveLabel(this.settings))} move · ${k(KL(this.settings, 'run'))} run · ${k(KL(this.settings, 'crouch'))} crouch · ${k(KL(this.settings, 'interact'))} interact · ${k('RMB')} flashlight · ${k(KL(this.settings, 'space'))} vault / barricade / skill check · ${k(KL(this.settings, 'emotes'))} emotes · ${k(KL(this.settings, 'status'))} status`;
    if (MOBILE) $('controls-hint').innerHTML = '';
    $('controls-hint').classList.remove('fade');
    clearTimeout(this.hintT); this.hintT = setTimeout(() => $('controls-hint').classList.add('fade'), 14000);
    $('fps').classList.toggle('hidden', !this.settings.showFps);
  }
  setText(id, v) { if (this.hudCache[id] !== v) { this.hudCache[id] = v; $(id).innerHTML = v; } }

  powerHTML(me) {
    if (me.disguise) {
      const done = me.pdowns >= 1 && me.pcages >= 1;
      return { ready: done, active: true, pct: 0, html: `<div class="pwt"><div class="pwn">Possession</div><div class="pws">${Math.floor((me.possT || 0) / 60)}:${String(Math.ceil(me.possT || 0) % 60).padStart(2, '0')} left · Down ${Math.min(1, me.pdowns)}/1 · Hook ${Math.min(1, me.pcages)}/1</div><div class="keyl">${done ? '' + kbd('item') + ' let go of the body' : 'Nobody knows it\'s you'}</div></div><div class="pwi">${icon('knife')}<div class="cd"></div></div>` };
    }
    const K = KILLERS[me.char]; let def = K.ability;
    let ready = false, pct = 0, sub = '', pips = '', extra = '';
    if (me.char === 'butcher') {
      ready = me.charges > 0 && !me.ab;
      pct = me.charges >= def.charges ? 0 : 1 - me.chargeT / def.cooldown;
      sub = me.ab ? 'Charging!' : me.charges ? 'Ready' : 'Recovering';
      pips = Array.from({ length: def.charges }, (_, i) => `<i class="${i < me.charges ? 'on' : ''}"></i>`).join('');
      extra = 'Gore Trail · injured survivors bleed for you';
    } else if (me.char === 'wisp') {
      ready = !me.ab && me.abCd <= 0;
      pct = me.ab ? 0 : me.abCd / def.cooldown;
      sub = me.ab === 1 ? 'Faded' : me.ab === 2 ? 'Fading…' : me.ab === 3 ? 'Reappearing…' : me.ambush > 0 ? `Ambush! ${me.ambush.toFixed(1)}s` : me.abCd > 0 ? Math.ceil(me.abCd) + 's' : 'Ready';
      extra = 'Ambush lunge after reappearing';
    } else if (me.char === 'harrower') {
      ready = me.ammo > 0 && me.abCd <= 0;
      pct = me.ammo >= def.ammo ? 0 : 1 - me.ammoT / def.reload;
      sub = me.aim ? 'Aiming…' : `${me.ammo} spear${me.ammo === 1 ? '' : 's'}`;
      pips = Array.from({ length: def.ammo }, (_, i) => `<i class="${i < me.ammo ? 'on' : ''}"></i>`).join('');
      extra = 'Trophy Mark · speared prey is revealed';
    } else if (me.char === 'foreman') {
      const d2 = K.ability2;
      ready = me.abCd <= 0 && !me.pull;
      pct = me.abCd / def.cooldown;
      sub = me.pull ? 'Reeling…' : me.aim ? 'Aiming…' : me.abCd > 0 ? Math.ceil(me.abCd) + 's' : 'Ready';
      extra = me.ab ? `Lights Out · ${Math.ceil(me.abT)}s · one hit downs` : me.ab2Cd > 0 ? `${kbd('ability2')} Lights Out ${Math.ceil(me.ab2Cd)}s` : '' + kbd('ability2') + ' Lights Out ready';
    } else if (me.char === 'father') {
      const D2 = K.ability2, wound = me.aim ? Math.min(1, (me.abT || 0) / def.wind) : 0;
      ready = me.abCd <= 0; pct = me.aim ? 1 - wound : me.abCd / def.cooldown;
      sub = me.aim ? (wound < 1 ? 'Growing…' : 'Release to lash!') : me.abCd > 0 ? Math.ceil(me.abCd) + 's' : 'Ready · hold ' + B('RMB');
      const seen = this.S.players.filter(o => o.role === 'survivor' && o.st === 'ok' && o.sta > 0.3).length;
      extra = (me.tele ? '<b>Stepping…</b>' : me.ab2Cd > 0 ? `${kbd('ability2')} Faceless Step ${Math.ceil(me.ab2Cd)}s` : `${kbd('ability2')} Faceless Step ready (look at a survivor)`) + (seen ? ` · ${seen} staring at you` : '');
    } else if (me.char === 'nosferatu') {
      const coil = me.aim ? Math.min(1, Math.max(0, (me.abT || 0) - 0.1) / def.coil) : 0, D2 = K.ability2, bleeding = this.S.players.filter(o => o.role === 'survivor' && o.st === 'ok' && o.hp === 1).length;
      ready = me.abCd <= 0 && !me.leap; pct = me.aim ? 1 - coil : me.abCd / def.cooldown;
      sub = me.leap ? 'Leaping!' : me.aim ? `Crouching… ${Math.round(def.min + (def.max - def.min) * coil)}m` : me.abCd > 0 ? Math.ceil(me.abCd) + 's' : 'Ready · hold ' + B('RMB');
      extra = (me.ab === 1 ? `<b>Nightfall · ${Math.ceil(me.abT)}s · silent</b>` : me.ab2Cd > 0 ? `${kbd('ability2')} Nightfall ${Math.ceil(me.ab2Cd)}s` : `${kbd('ability2')} Nightfall ready`) + (me.haste > 0 ? ' · Fed: +12% speed' : bleeding ? ` · ${bleeding} bleeding` : '');
    } else if (me.char === 'chucky') {
      const coil = me.aim ? Math.min(1, Math.max(0, (me.abT || 0) - 0.1) / def.coil) : 0;
      ready = me.abCd <= 0 && !me.leap; pct = me.aim ? 1 - coil : me.abCd / def.cooldown;
      sub = me.leap ? 'Pouncing!' : me.aim ? `Coiling… ${Math.round(def.min + ((me.reach || def.max) - def.min) * coil)}m` : me.abCd > 0 ? Math.ceil(me.abCd) + 's' : 'Ready';
      const mm = t => Math.floor(t / 60) + ':' + String(Math.ceil(t % 60)).padStart(2, '0');
      extra = (me.ab2Cd > 0 ? `${kbd('ability2')} Laugh ${Math.ceil(me.ab2Cd)}s` : "" + kbd('ability2') + " Laugh ready") + ' · ' + (me.harmless ? 'Possessing…' : me.possCd > 0 ? `${kbd('item')} Possess ${mm(me.possCd)}` : '' + kbd('item') + ' Possess ready');
      const S = this.S, oneLeft = S && !S.gatesPowered && S.gensNeeded - S.gensDone === 1 && (S.dolls || []).length;
      if (!me.split) extra += oneLeft ? ' · ' + kbd('split') + ' <b>Soul Split ready</b>' : ' · Soul Split: last generator';
    } else if (me.char === 'bateman') {
      const d2 = K.ability2, held = me.ammo > 0;
      ready = held && me.abCd <= 0; pct = held ? me.abCd / def.cooldown : 1;
      sub = !held ? 'Go get your chainsaw' : me.aim ? (me.abT >= def.aim ? 'Release to throw!' : 'Revving…') : me.abCd > 0 ? Math.ceil(me.abCd) + 's' : 'Ready';
      extra = me.haste > 0 ? `Morning Routine · +12% speed` : me.ab2Cd > 0 ? `${kbd('ability2')} Business Card ${Math.ceil(me.ab2Cd)}s` : '' + kbd('ability2') + ' Business Card ready';
    } else if (me.char === 'grandpa') {
      const G = K.shotgun, T = K.ability2, n = (this.S.bears || []).filter(b => b.by === me.id).length;
      ready = me.abCd <= 0; pct = me.aim ? Math.max(0, 1 - me.abT / G.raise) : me.abCd / G.cooldown;
      sub = me.aim ? (me.abT < G.raise ? 'Raising…' : 'Release to fire!') : me.abCd > 0 ? 'Pumping… ' + me.abCd.toFixed(1) + 's' : 'Ready · hold ' + B('RMB');
      pips = Array.from({ length: T.max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
      extra = 'Long shots hit hardest · ' + (me.ab2Cd > 0 ? `${kbd('ability2')} Bear Trap ${Math.ceil(me.ab2Cd)}s` : `${kbd('ability2')} Bear Trap ready`) + ` (${n}/${T.max} set)`;
    } else if (me.char === 'angeline') {
      const D2 = K.ability2, spotted = this.S.players.filter(o => o.role === 'survivor' && o.spotted > 0).length;
      ready = me.abCd <= 0; pct = me.aim ? Math.min(1, (me.abT || 0) / def.max) : me.abCd / def.cooldown;
      sub = me.aim ? `Watching… ${Math.max(0, def.max - (me.abT || 0)).toFixed(1)}s` : me.abCd > 0 ? Math.ceil(me.abCd) + 's' : 'Ready · hold ' + B('RMB');
      extra = (me.ab2Cd > 0 ? `${kbd('ability2')} Lullaby ${Math.ceil(me.ab2Cd)}s` : `${kbd('ability2')} Lullaby ready`) + (spotted ? ` · <b>${spotted} Spotted: one hit downs</b>` : '');
    } else if (me.char === 'slendrina') {
      const G = K.ability2, cursed = this.S.players.filter(o => o.role === 'survivor' && o.cursed > 0).length, doomed = this.S.players.filter(o => o.role === 'survivor' && o.doomed > 0).length;
      ready = me.abCd <= 0 && !me.tele; pct = me.abCd / def.cooldown;
      sub = me.tele ? 'Haunting…' : this.aimHeld ? 'Release to Haunt there' : me.abCd > 0 ? Math.ceil(me.abCd) + 's' : 'Ready · hold ' + B('RMB');
      extra = (me.gaze > 0 ? `<b>Cursed Gaze · ${me.gaze.toFixed(1)}s</b>` : me.ab2Cd > 0 ? `${kbd('ability2')} Cursed Gaze ${Math.ceil(me.ab2Cd)}s` : `${kbd('ability2')} Cursed Gaze ready`) + (cursed ? ` · ${cursed} Cursed` : '') + (doomed ? ` · <b>${doomed} one hit from down</b>` : '');
    } else if (me.char === 'granny') {
      const T = K.teleport;
      const charge = Math.max(0, Math.min(1, (me.abT - def.minCharge) / (def.maxCharge - def.minCharge)));
      ready = me.abCd <= 0 && !me.dash; pct = me.aim ? 1 - charge : me.abCd / def.cooldown;
      const heard = this.S ? this.S.players.filter(o => o.role === 'survivor' && o.heard > 0).length : 0;
      sub = me.dash ? 'Rushing!' : me.aim ? (me.abT < def.minCharge ? 'Winding up…' : `Release! ${Math.round(Math.min(me.perks.includes('extreme') && this.S && this.S.gatesPowered ? 999 : me.reach || 25, def.minDist + Math.max(0, (me.abT - def.minCharge) / (def.maxCharge - def.minCharge)) * (def.maxDist - def.minDist)))}m`) : me.abCd > 0 ? Math.ceil(me.abCd) + 's' : 'Ready · hold ' + B('RMB');
      if (heard) sub += ` · ${heard} Heard`;
      const SW = K.swap;
      const swapTxt = !this.S.spider ? '' : this.swapHeld ? ` · Spider Mom's eyes: release ${B('V')} to swap` : me.swapCd > 0 ? ` · <kbd>${B('V')}</kbd> ${SW.name} ${Math.ceil(me.swapCd)}s` : ` · <kbd>${B('V')}</kbd> ${SW.name} ready`;
      extra = (me.tele ? 'Creeping…' : me.teleCd > 0 ? `${kbd('item')} Creep ${Math.ceil(me.teleCd)}s` : `Hold ${kbd('item')} Creep (teleport) ready`) + ' · ' + (me.ab === 1 ? 'Listening…' : me.ab2Cd > 0 ? `${kbd('ability2')} I Hear You ${Math.ceil(me.ab2Cd)}s` : '' + kbd('ability2') + ' I Hear You ready') + swapTxt;
      void T;
    } else if (me.char === 'slimer') {
      const n = (this.S.slime || []).length;
      ready = me.abCd <= 0; pct = me.abCd / def.cooldown;
      sub = me.abCd > 0 ? Math.ceil(me.abCd) + 's' : `${n}/${def.max} puddles`;
      pips = Array.from({ length: def.max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
      extra = me.phase > 0 ? `Ghost Phase · ${me.phase.toFixed(1)}s` : me.ab2Cd > 0 ? `${kbd('ability2')} Ghost Phase ${Math.ceil(me.ab2Cd)}s` : '' + kbd('ability2') + ' Ghost Phase ready';
    } else {
      const n = (this.S.lanterns || []).length;
      ready = me.abCd <= 0;
      pct = me.abCd / def.cooldown;
      sub = `${n}/${def.max} lanterns lit`;
      pips = Array.from({ length: def.max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
      extra = me.tele ? 'Stepping through shadow…' : me.teleCd > 0 ? `Shadow Step ${Math.ceil(me.teleCd)}s` : '' + kbd('ability2') + ' Shadow Step ready';
    }
    return { ready, active: !!me.ab || !!me.tele || me.ambush > 0, pct: Math.max(0, Math.min(1, pct)),
      html: `<div class="pwt"><div class="pwn">${esc(def.name)}</div><div class="pws">${sub}</div>${pips ? `<div class="pips">${pips}</div>` : ''}<div class="keyl">${extra}</div></div><div class="pwi">${icon(POWER_ICON[me.char])}<div class="cd"></div></div>` };
  }

  // a brief streak of light along the shotgun's path
  // Grandpa's pellet trail. 1.7.0: a small pool of lines that live all match (each shot used to make and dispose its own
  // material, so three.js threw the shader away and compiled it again on the next shot: a freeze on every shot)
  tracer(x0, z0, x1, z1) {
    const pool = this.tracers ||= [];
    let T = pool.find(t => !t.on);
    if (!T) {
      if (pool.length >= 6) T = pool[0];
      else { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); l.frustumCulled = false; this.scene.add(l); T = { l }; pool.push(T); }
    }
    const P = T.l.geometry.attributes.position; P.setXYZ(0, x0, 1.45, z0); P.setXYZ(1, x1, 1.2, z1); P.needsUpdate = true;
    T.on = true; T.t0 = this.t; T.l.material.opacity = 0.85;
  }
  updateTracers() {
    for (const T of this.tracers || []) { if (!T.on) continue; const k = (this.t - T.t0) / 0.12; if (k >= 1) { T.on = false; T.l.material.opacity = 0; } else T.l.material.opacity = 0.85 * (1 - k); }
  }
  // Grandpa (god-tier outfit) is in the match: survivors carry a second, shotgun health bar
  grandpaOn(S) { return !!S && S.players.some(k => k.role === 'killer' && k.char === 'grandpa'); }

  // the survivor's item card (changes when you swap at a chest)
  renderItemHUD(me) {
    if (MOBILE) setTouchCtx(me.st === 'dead' || me.st === 'out' ? 'spectator' : me.role, me.char, me.item); // (1.6.0: the button name of THIS match's item, not the last one's)
    this.hudItem = me.item;
    $('item').innerHTML = this.itemHTML(me);
  }
  itemHTML(me) {
    const web = me.char === 'spiderman' ? `<div class="keyl web-l">${kbd('ability2')} Web Shooters <b id="webn">×${me.webs || 0}</b> · ${kbd('execute')} Web Swing</div>` : '';
    const cnt = (n, w) => `<span id="trapn">×${n || 0}</span>`;
    if (me.item === 'pepper') return `<div class="iti">${icon('pepper')}</div><div class="itt"><div class="itn">Pepper Spray ${cnt(me.pepper)}</div><div class="keyl"><kbd>${B('RMB')}</kbd> spray the killer's face (3.6m)</div>${web}</div>`;
    if (me.item === 'gtaps') return `<div class="iti"><span class="gtaps-art"></span></div><div class="itt"><div class="itn">GTA VI (PlayStation) ${cnt(me.gtaps)}</div><div class="keyl"><kbd>${B('RMB')}</kbd> throw it at the killer (5s)</div>${web}</div>`;
    if (me.item === 'teddy') return `<div class="iti"><span class="teddy-art"></span></div><div class="itt"><div class="itn">Teddy ${cnt(me.teddy)}</div><div class="keyl"><kbd>${B('RMB')}</kbd> hold it up to the killer</div>${web}</div>`;
    if (me.item === 'taser') {
      const batt = addonMods(me.addons, 'taser').batt; // (1.6.0: Battery Replacement: one cell per shot, [ | | ])
      return `<div class="iti">${icon('taser')}</div><div class="itt"><div class="itn">Taser ${batt ? '<span class="tcells" id="tcells"></span>' : '<span id="trapn"></span>'}</div><div class="keyl"><kbd>${B('RMB')}</kbd> fire at the killer (3s stun)${batt ? ` · ${kbd('ability2')} at a chest: a flashlight's batteries` : ''}</div>${web}</div>`;
    }
    return me.item === 'trap' ? `<div class="iti">${icon('gen')}</div><div class="itt"><div class="itn"><span id="trapn"></span></div><div class="keyl">${kbd('item')} set a trap in front of you</div>${web}</div>`
      : `<div class="iti">${icon('flashlight')}</div><div class="itt"><div class="itn">${SURVIVORS[me.char] && SURVIVORS[me.char].gb ? 'Proton Stream' : 'Flashlight'}</div><div class="itb"><div></div></div><div class="keyl"><kbd>${B('RMB')}</kbd> hold to blind the killer</div>${web}</div>`;
  }
  updateHUD(dt, S, me) {
    if (!me) return;
    if (MOBILE) setTouchCtx(me.st === 'dead' || me.st === 'out' ? 'spectator' : me.role, me.char, me.item);
    if (me.role === 'survivor' && me.item !== this.hudItem) this.renderItemHUD(me);
    // flashlight battery, and the killer's view whiting out when a torch is in his eyes
    if (me.role === 'survivor') {
      const bar = $('item').querySelector('.itb div');
      if (bar) bar.style.width = (Math.max(0, me.flash) / (me.flashMax || RULES.flashBattery) * 100).toFixed(1) + '%';
      $('item').classList.toggle('active', !!this.flashHeld && me.flash > 0);
      $('item').classList.toggle('empty', me.item === 'trap' ? !(me.traps > 0) : me.item === 'taser' ? !(me.tasers > 0) : me.item === 'pepper' ? !(me.pepper > 0) : me.item === 'gtaps' ? !(me.gtaps > 0) : me.item === 'teddy' ? !(me.teddy > 0) : me.flash <= 0);
      const wn = document.getElementById('webn'); if (wn) wn.textContent = '×' + (me.webs || 0);
      const tc = document.getElementById('tcells');
      if (tc) { const mx = Math.max(me.taserMax || 3, me.tasers || 0), k = mx + ':' + (me.tasers || 0); if (tc.dataset.k !== k) { tc.dataset.k = k; tc.innerHTML = '[' + Array.from({ length: mx }, (_, i) => `<i class="${i < (me.tasers || 0) ? 'on' : ''}"></i>`).join('') + ']'; } }
      const tn = document.getElementById('trapn'); if (tn) tn.textContent = '×' + ((me.item === 'taser' ? me.tasers : me.item === 'pepper' ? me.pepper : me.item === 'gtaps' ? me.gtaps : me.item === 'teddy' ? me.teddy : me.traps) || 0);
      $('crosshair').classList.toggle('hidden', !((this.flashHeld && me.flash > 0) || (me.item === 'taser' && me.tasers > 0 && me.st === 'ok') || (me.char === 'spiderman' && me.webs > 0 && me.st === 'ok')));
    }
    const glare = me.role === 'killer' ? Math.max((me.glare || 0) * 0.75, me.blind > 0 ? Math.min(1, me.blind / 1.2) : 0) : 0;
    if (Math.abs(glare - (this.glareShown || 0)) > 0.01) { this.glareShown = glare; $('glare').style.opacity = glare.toFixed(2); }
    // objective
    const left = Math.max(0, S.gensNeeded - S.gensDone);
    const obj = !S.gatesPowered
      ? `<div class="oi">${icon('gen')}</div><div><div class="on">${left}</div><div class="ol">${S.mode === 'pages' ? 'Page' : 'Generator'}${left === 1 ? '' : 's'} left</div></div>`
      : `<div class="oi">${icon('gate')}</div><div><div class="ol" style="color:var(--gold)">Exit gates powered</div><div class="ol">The night falls in ${Math.ceil(S.collapse)}s</div><div class="collapse"><div style="width:${(S.collapse / RULES.collapse * 100).toFixed(1)}%"></div></div></div>`;
    let clock = '';
    const mm = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
    if (S.mode === 'rush' && S.timer > 0) clock = `<div class="mode-clock${S.timer < 30 ? ' low' : ''}">Survivor Rush · ${mm(S.timer)}</div>`;
    else if (S.mode === 'infection' && S.lastStand && S.timer > 0) clock = `<div class="mode-clock low">Last stand · ${mm(S.timer)}</div>`;
    else if (S.mode && S.mode !== 'classic' && MODES[S.mode]) clock = `<div class="mode-clock">${MODES[S.mode].name}</div>`;
    this.setText('objective', obj.replace('class="collapse"><div style="width:', 'class="collapse"><div style="max-width:100%;width:') + clock);
    $('objective').classList.toggle('powered', !!S.gatesPowered);
    // 1.8.0: the match timer, top right (Settings > Show match timer, on by default). It reads the match's own clock (S.t:
    // it only runs while the match is being played), the same one the Tournament times: during the Tournament a bot match
    // played as the killer says so
    const tOn = this.settings.matchTimer !== false;
    if (tOn !== this.mtOn) { this.mtOn = tOn; $('mtimer').classList.toggle('hidden', !tOn); document.body.classList.toggle('mt-on', tOn); }
    if (tOn) {
      const t = Math.max(0, S.t || 0), cup = cupOpen() && this.session && this.session.kind === 'bots' && me.role === 'killer' && !(this.session.opts && (this.session.opts.sandbox || this.session.opts.mode === 'custom'));
      this.setText('mt-l', cup ? 'Tournament run' : 'Match time');
      this.setText('mt-v', `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}<small>.${Math.floor((t * 10) % 10)}</small>`);
      if (cup !== this.mtCup) { this.mtCup = cup; $('mtimer').classList.toggle('cup', cup); }
    }
    // team
    for (const p of S.players) {
      const el = $('tm-' + p.id);
      if (!el) continue;
      if (p.role !== 'survivor' && !p.disguise) { if (el.dataset.st !== 'infected') { el.dataset.st = 'infected'; el.className = 'tm dead infected' + (p.id === this.myId ? ' me' : ''); el.querySelector('.tm-por').innerHTML = icon(POWER_ICON[p.char] || 'warrant'); } continue; }
      const state = p.st === 'ok' ? (p.hp === 2 ? 'healthy' : 'injured') : p.st;
      if (el.dataset.st !== state) { el.dataset.st = state; el.className = 'tm ' + state + (p.id === this.myId ? ' me' : ''); el.querySelector('.tm-por').innerHTML = icon(STATE_ICON[state] || 'healthy'); }
      let f = 0;
      if (p.st === 'caged') f = p.cageT / p.cageMax; else if (p.st === 'down') f = p.bleed / RULES.bleedout; else if (p.st === 'carried') f = p.wig;
      el.querySelector('.tm-bar').style.visibility = f > 0 ? 'visible' : 'hidden';
      el.querySelector('.tm-bar div').style.width = (f * 100).toFixed(1) + '%';
      el.querySelectorAll('.tm-stage i').forEach((pp, i) => pp.classList.toggle('on', p.stage > i));
      const sb = el.querySelector('.tm-shp div'); if (sb) { const v = p.shp ?? 100; sb.style.width = v.toFixed(0) + '%'; sb.parentNode.classList.toggle('low', v <= 40); }
    }
    // killer power + attack recovery ring
    if (me.role === 'killer') {
      const pw = this.powerHTML(me);
      this.setText('power', pw.html);
      $('power').classList.toggle('ready', pw.ready && !pw.active);
      $('power').classList.toggle('active', pw.active);
      const cd = $('power').querySelector('.cd'); if (cd) cd.style.setProperty('--p', (pw.pct * 100).toFixed(1) + '%');
      const cs = (this.chars.get(me.id) || {}).st || {};
      let ring = 0;
      if (me.atk === 2) ring = 1 - (cs.recF || 0);
      else if (me.atk === 1) ring = 1;
      $('cr-fill').style.strokeDashoffset = (88 * (1 - ring)).toFixed(1);
      $('crosshair').classList.toggle('hitrec', me.atk === 2 && me.atkHit);
      $('crosshair').classList.toggle('ambush', me.ambush > 0);
    }
    // prompt / progress / status
    let prompt = [], prog = -1, label = '', status = '';
    const kp = (key, txt) => prompt.push(`<span class="pr"><kbd>${esc(key)}</kbd>${esc(txt)}</span>`);
    if (S.phase === 'play') {
      if (me.role === 'survivor') {
        if (me.st === 'ok') {
          if (me.act) {
            prog = me.prog;
            label = { repair: S.mode === 'pages' ? 'Taking the page' : 'Repairing', heal: 'Healing', self: 'Self-care', rescue: 'Unhooking', gate: 'Opening gate', snuff: 'Snuffing lantern' }[me.act.k] || '';
            if (me.act.k === 'rescue' || me.act.k === 'snuff') prog = (me.act.t || 0) / actionTime(me.act.k, me, S);
          } else {
            const it = findInteraction(this.M, S, me);
            const sp = findSpace(this.M, S, me);
            if (it) kp(KL(this.settings, 'interact'), it.label);
            if (sp) kp(KL(this.settings, 'space'), sp.k === 'drop' ? 'Drop barricade' : 'Vault');
          }
          if (me.healP > 0 && me.hp === 1 && !me.act) { label = 'Being healed'; prog = me.healP; }
          if (me.mark > 0) status = `Marked <small>The Harrower can see you · ${Math.ceil(me.mark)}s</small>`;
          if (me.card > 0) status = `Intimidated <small>Slowed and revealed · ${Math.ceil(me.card)}s</small>`;
        } else if (me.st === 'ghost') {
          const holder = S.players.find(o => o.disguise);
          status = `You are a ghost<small>Chucky took your body. You are frozen until he leaves it${holder && holder.possT > 0 ? ` · ${Math.ceil(holder.possT)}s at most` : ''}.</small>`;
        } else if (me.st === 'down') {
          status = me.healP > 0 ? 'Being helped up' : 'You are dying<small>Crawl to safety — a teammate can help you up</small>';
          if (me.healP > 0) { prog = me.healP; label = 'Recovering'; }
          if (me.turn > 0) { status = `Turning…<small>You rise as a killer in ${Math.ceil(me.turn)}s</small>`; prog = 1 - me.turn / 3; label = 'Infection'; }
        } else if (me.st === 'exec') {
          const K = playerById(S, me.execBy) || killerOf(S);
          status = (K ? esc(KILLERS[K.char].exec.name) : 'Execution');
        } else if (me.st === 'carried') {
          status = MOBILE ? 'Struggle!<small>Push the joystick left and right, again and again, to break free</small>' : `Struggle!<small>Alternate ${kbd('left')} ${kbd('right')} to break free</small>`; prog = me.wig; label = 'Wiggle';
        } else if (me.st === 'caged') {
          status = `Hooked<small>${Math.ceil(me.cageT)}s left${me.stage === 1 && me.esc < hookTries(me) ? ` · ${kbd('space')} try to unhook yourself (${hookTries(me) - me.esc} left)` : me.stage >= 2 ? ' · hit the skill checks to fight off the Entity' : ''}</small>`;
          prog = me.cageT / me.cageMax; label = me.stage >= 2 ? 'Struggle phase' : 'Hooked';
        } else if (me.st === 'dead' || me.st === 'out') {
          const tb = this.takeoverTarget();
          status = (me.st === 'out' ? 'You escaped' : 'You were ' + esc(me.outcome || 'sacrificed')) + (this.spectate ? `<small>Spectating ${esc(this.spectate.name)} · ${MOBILE ? 'tap NEXT' : 'click'} to switch</small>` : '')
            + (tb ? `<small class="takeover">${kbd('takeover')} Take over ${esc(tb.name.replace(/ \(bot\)$/, ''))} and keep playing</small>` : '');
        }
      } else {
        if (me.act) { prog = me.prog; label = { pickup: 'Picking up', cage: 'Hooking', kick: 'Damaging generator', break: 'Breaking barricade', execute: KILLERS[me.char] ? KILLERS[me.char].exec.name : 'Execution' }[me.act.k] || ''; }
        else if (me.sawT > 0 && !me.sawed) status = 'Sawing off the barrel…';
        else if (me.stun > 0) status = 'Stunned';
        else if (me.tele) { status = 'Shadow Step'; prog = me.tele.t / RULES.teleTime; label = 'Stepping'; }
        else {
          const it = findInteraction(this.M, S, me);
          const sp = findSpace(this.M, S, me);
          if (it) kp(KL(this.settings, 'interact'), it.label);
          const ex = findExecute(this.M, S, me);
          if (ex) kp(KL(this.settings, 'execute'), ex.label);
          if (sp) kp(KL(this.settings, 'space'), 'Vault');
          if (me.carry != null) { kp(KL(this.settings, 'drop'), 'Drop survivor'); const s2 = playerById(S, me.carry); if (s2) { status = `Carrying ${esc(s2.name)}<small>Find a hook before they struggle free</small>`; prog = s2.wig; label = 'Their struggle'; } }
          if (me.atk === 2 && me.atkHit) status = '<small>Wiping your weapon…</small>';
        }
      }
    }
    if (S.dark > 0 && me.role === 'survivor' && !status && me.st === 'ok') status = S.players.some(q => q.role === 'killer' && q.char === 'nosferatu' && q.ab === 1) ? 'Nightfall<small>He is silent in the dark. If you are bleeding, he can smell you.</small>' : 'Lights Out<small>Don\'t run. He hunts by sound.</small>';
    this.setText('prompt', prompt.join(''));
    this.setText('status', status);
    this.setText('progress-label', esc(label));
    $('progress').classList.toggle('hidden', prog < 0);
    if (prog >= 0) $('progress-fill').style.width = (Math.min(1, prog) * 100).toFixed(1) + '%';
    // screen fx
    const injured = me.role === 'survivor' && me.st === 'ok' && me.hp === 1;
    const down = me.role === 'survivor' && (me.st === 'down' || me.st === 'caged' || me.st === 'exec');
    this.flash = Math.max(0, this.flash - dt * 2);
    const redT = injured ? 0.35 + Math.sin(this.t * 3) * 0.1 : down ? 0.65 : 0;
    this.redV = (this.redV || 0) + (redT - (this.redV || 0)) * Math.min(1, dt * 3);
    const pulse = (this.terrorI || 0) * (0.5 + 0.5 * Math.sin(this.t * (4 + (this.terrorI || 0) * 6)));
    if (this.post) {
      const u = this.post.uniforms;
      u.red.value = this.redV; u.flash.value = this.flash; u.pulse.value = pulse;
      u.desat.value += ((down ? 0.6 : me.st === 'dead' ? 0.8 : me.role === 'killer' ? 0.12 : 0.08) - u.desat.value) * Math.min(1, dt * 2);
      $('fx-red').style.opacity = '0'; $('fx-vignette').style.opacity = '0';
    } else {
      $('fx-red').style.opacity = Math.min(1, this.redV + this.flash * 0.8 + pulse * 0.15).toFixed(2);
      $('fx-vignette').style.opacity = '1';
    }
    // Wisp frost: survivors near a faded Wisp
    const K = nearestKiller(S, me);
    let frost = 0;
    if (K && K.char === 'wisp' && me.role === 'survivor' && ['ok', 'down', 'caged'].includes(me.st) && K.ab !== 0) {
      const d = dist(K, me); frost = Math.max(0, 1 - d / 14);
      this.whisperT = (this.whisperT || 0) - dt;
      if (frost > 0.15 && this.whisperT <= 0) { this.whisperT = 2.5 + Math.random() * 2; sound.play('whisper', undefined, undefined, { vol: frost }); }
    }
    this.frostV = (this.frostV || 0) + (frost - (this.frostV || 0)) * Math.min(1, dt * 2);
    // Slendrina's curse: the edges go black, the picture smears
    const curseT = me.role === 'survivor' && me.st === 'ok' ? (me.cursed > 0 ? 0.55 + Math.min(1, (me.curse || 0) / KILLERS.slendrina.ability2.need) * 0.35 : 0) + (me.doomed > 0 ? 0.25 + Math.sin(this.t * 5) * 0.1 : 0) + (me.drowsy > 0 ? 0.45 + Math.sin(this.t * 2.2) * 0.12 : 0) + (me.spotted > 0 ? 0.12 : 0) : 0;
    this.curseV = (this.curseV || 0) + (curseT - (this.curseV || 0)) * Math.min(1, dt * 4);
    $('fx-curse').style.opacity = Math.min(1, this.curseV).toFixed(2);
    const blur = this.curseV > 0.05 ? `blur(${(this.curseV * 2.2).toFixed(1)}px) saturate(${(1 - this.curseV * 0.6).toFixed(2)})` : '';
    if (blur !== this.curseBlur) { this.curseBlur = blur; this.renderer.domElement.style.filter = blur; }
    $('fx-frost').style.opacity = (this.frostV * 0.9).toFixed(2);
    // Lamplighter's teleport fade
    const tele = me.role === 'killer' && me.tele ? Math.min(1, me.tele.t / RULES.teleTime) : 0;
    this.teleFx = Math.max(tele, (this.teleFx || 0) - dt * 2.5);
    $('fx-tele').style.opacity = this.teleFx.toFixed(2);
    // noise markers
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const m = this.markers[i];
      m.t += dt;
      if (m.t > 3.5) { m.el.remove(); this.markers.splice(i, 1); continue; }
      const v = new THREE.Vector3(m.x, m.y, m.z).project(this.camera);
      const behind = v.z > 1;
      let sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (-v.y * 0.5 + 0.5) * innerHeight;
      if (behind) { sx = innerWidth - sx; sy = innerHeight - 40; }
      sx = Math.max(30, Math.min(innerWidth - 30, sx)); sy = Math.max(30, Math.min(innerHeight - 30, sy));
      m.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%,-50%) scale(${1 + m.t * 0.15})`;
      m.el.style.opacity = String(Math.max(0, 1 - m.t / 3.5));
    }
    const cine = killersOf(S).some(k => k.act && k.act.k === 'execute' && (k.id === me.id || k.act.id === me.id));
    $('hud').classList.toggle('dead', me.st === 'dead' || !!cine);
    $('hud').classList.toggle('cine', !!cine);
  }

  renderScoreboard() {
    const S = this.S;
    if (!S) return;
    const rows = S.players.filter(p => p.st !== 'ghost' || p.id === this.myId).map(p => {
      if (p.disguise) p = { ...p, role: 'survivor' };
      const state = p.role === 'killer' ? null : p.st === 'ok' ? (p.hp === 2 ? 'healthy' : 'injured') : p.st;
      const st = p.role === 'killer' ? 'Killer' : { healthy: 'Healthy', injured: 'Injured', exec: 'Being executed', down: 'Dying', carried: 'Carried', caged: 'Hooked', dead: 'Dead', out: 'Escaped', ghost: 'Ghost' }[state];
      const sc = embersOf(p);
      const cname = p.role === 'killer' ? KILLERS[p.char].name : SURVIVORS[p.char].name;
      return `<tr class="${p.id === this.myId ? 'me' : ''}"><td>${icon(p.role === 'killer' ? POWER_ICON[p.char] : STATE_ICON[state])}</td><td>${esc(p.name)}${p.bot ? ' <small>BOT</small>' : ''}</td><td>${esc(cname)}</td><td>${st}</td><td>${sc}</td></tr>`;
    }).join('');
    $('scoreboard').innerHTML = `<table><tr><th></th><th>Player</th><th>Character</th><th>Status</th><th>Embers</th></tr>${rows}</table>`;
  }

  showResults(S) {
    this.endShown = true;
    if (document.pointerLockElement) { this.skipPause = true; document.exitPointerLock(); }
    $('pause').classList.add('hidden');
    const me = playerById(S, this.myId);
    const cats = { survivor: ['Objectives', 'Altruism', 'Survival', 'Boldness'], killer: ['Brutality', 'Deviousness', 'Hunter', 'Sacrifice'] };
    const rows = S.players.map(p => {
      const c = cats[p.role];
      const tot = embersOf(p);
      const out = p.role === 'killer' ? p.outcome : p.outcome === 'escaped' ? 'Escaped' : p.outcome === 'executed' ? 'Executed' : 'Sacrificed';
      const cls = p.role === 'killer' ? 'killer' : p.outcome === 'escaped' ? 'esc' : 'dead';
      const ic = p.role === 'killer' ? POWER_ICON[p.char] : p.outcome === 'escaped' ? 'out' : p.outcome === 'executed' ? 'exec' : 'dead';
      return `<div class="res ${cls} ${p.id === this.myId ? 'me' : ''}"><div class="rp">${icon(ic)}</div><div class="res-name">${esc(p.name)}<small>${esc(p.role === 'killer' ? KILLERS[p.char].name : SURVIVORS[p.char].name)}</small></div>
        <div class="res-out">${esc(out)}</div>
        <div class="res-cats">${['a', 'b', 'c', 'd'].map((k, i) => `<span>${c[i]}<b>${Math.round(p.score[k])}</b></span>`).join('')}</div>
        <div class="res-tot">${tot.toLocaleString()}<small>embers${tot >= 4000 ? ' (max)' : ''}</small></div></div>`;
    }).join('');
    let title = 'Match Over';
    if (me) title = me.role === 'killer' ? me.outcome : me.outcome === 'escaped' ? 'You Escaped' : me.outcome === 'executed' ? 'You Were Executed' : 'You Were Sacrificed';
    $('results-title').textContent = title;
    $('results-list').innerHTML = rows + this.killerReport(S);
    $('results').classList.remove('hidden');
    if (this.o.onEnd) this.o.onEnd(S, me);
  }

  // end screen: how much damage each killer did, and who did the most
  killerReport(S) {
    const Ks = S.players.filter(p => p.role === 'killer' || (p.score && (p.score.hits || p.score.hooks)));
    if (!Ks.length) return '';
    const st = p => { const c = p.score || {}; return { dmg: c.dmg || 0, hits: c.hits || 0, downs: c.downs || 0, hooks: c.hooks || 0, kills: c.kills || 0, execs: c.execs || 0 }; };
    // ranking: kills first, then damage dealt, then hooks
    const rank = Ks.map(p => ({ p, s: st(p) })).sort((a, b) => b.s.kills - a.s.kills || b.s.dmg - a.s.dmg || b.s.hooks - a.s.hooks);
    const best = rank[0], tie = rank.length > 1 && rank[1].s.kills === best.s.kills && rank[1].s.dmg === best.s.dmg && rank[1].s.hooks === best.s.hooks;
    const name = p => esc(p.name) + (p.role === 'killer' && KILLERS[p.char] && p.name !== KILLERS[p.char].name ? ` <small>${esc(KILLERS[p.char].name)}</small>` : '');
    const rowsK = rank.map(({ p, s }, i) => `<tr class="${i === 0 && !tie && (s.dmg || s.kills) ? 'top' : ''}${p.id === this.myId ? ' me' : ''}"><td>${i === 0 && !tie && (s.dmg || s.kills) ? '👑 ' : ''}${name(p)}</td><td>${s.dmg}</td><td>${s.hits}</td><td>${s.downs}</td><td>${s.hooks}</td><td>${s.kills}${s.execs ? ` <small>(${s.execs} exec)</small>` : ''}</td></tr>`).join('');
    const verdict = !best.s.dmg && !best.s.kills ? 'No killer drew blood this match.'
      : tie ? 'Dead even: no killer did more than the others.'
      : rank.length > 1 ? `${esc(best.p.name)} did the most damage${best.s.kills ? ` and took ${best.s.kills} ${best.s.kills === 1 ? 'life' : 'lives'}` : ''}.`
      : `${esc(best.p.name)} dealt ${best.s.dmg} damage${best.s.kills ? ` and took ${best.s.kills} ${best.s.kills === 1 ? 'life' : 'lives'}` : ''}.`;
    return `<div class="killer-report"><h3>Killer damage</h3><p>${verdict}</p><table><thead><tr><th>Killer</th><th title="Health states taken from survivors">Damage</th><th>Hits</th><th>Downs</th><th>Hooks</th><th>Kills</th></tr></thead><tbody>${rowsK}</tbody></table></div>`;
  }

  onResize() {
    if (!this.camera) return;
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    if (this.composer) this.composer.setSize(innerWidth, innerHeight);
    if (this.post) { const pr = this.renderer.getPixelRatio(); this.post.uniforms.px.value.set(1 / (innerWidth * pr), 1 / (innerHeight * pr)); }
  }

  // Runs while the loading screen is still up, before the first real frame. Without it the first frame of a
  // match had to create every character, upload ~120 textures and compile ~85 shaders at once, so the
  // loading screen froze for seconds right before the match appeared ("freezes before the match").
  // Where the graphics driver can compile shaders in the background (KHR_parallel_shader_compile: Chrome /
  // Electron on Windows, most Android WebViews) that happens while the loading screen keeps moving;
  // elsewhere the one heavy frame is drawn behind the loading screen instead of in the match.
  async warmUp(wait, say) {
    const r = this.renderer, sc = this.scene, cam = this.camera;
    if (!r || !sc || !cam || this.disposed) return;
    if (say) say('Lighting the house…');
    await wait();
    // (1.7.0) photo-scanned textures still loading: let them land now, behind the loading screen (10 s at most)
    try { await Promise.race([photosPending(), new Promise(res => setTimeout(res, 10000))]); await new Promise(res => setTimeout(res, 50)); } catch (e) {}
    // ...and the GTA VI case / collectable models when the match can have them (made mid-match otherwise: a compile then)
    try { const S0 = this.session.state && this.session.state(); if (S0 && ((S0.colls && S0.colls.length) || S0.players.some(q => q.item === 'gtaps'))) { this.viceLoad = true; await Promise.race([loadViceModels((S0.colls || []).map(o => o.c)), new Promise(res => setTimeout(res, 10000))]); } } catch (e) {}
    if (this.disposed) return;
    // 1) one frame with drawing switched off: characters, props and effects are created
    const comp = this.composer, render = r.render;
    this.composer = null; r.render = () => {};
    try { this.frame(1 / 60); } catch (e) { console.warn('warm-up frame', e); } finally { this.composer = comp; r.render = render; }
    await wait(); if (this.disposed) return;
    // 2) textures to the graphics card, a slice per frame
    const texs = new Set(), addT = v => { if (v && v.isTexture && !v.isRenderTargetTexture && v.image) texs.add(v); };
    sc.traverse(o => { for (const m of [].concat(o.material || [])) { for (const k in m) addT(m[k]); if (m.uniforms) for (const k in m.uniforms) addT(m.uniforms[k] && m.uniforms[k].value); } });
    let s = performance.now();
    for (const t of texs) {
      try { r.initTexture(t); } catch (e) { /* uploaded on first use as usual */ }
      if (performance.now() - s > 24) { await wait(); if (this.disposed) return; s = performance.now(); }
    }
    // 1.7.0: things that only show up mid-match (the shot tracer, blood on the weapon, effects hidden until used) are shown
    // for the compile and the warm-up frame below, so their shaders don't compile the first time they appear (a freeze)
    if (!this.tracers || !this.tracers.length) { this.tracer(0, 0, 0, 1); this.tracers[0].on = false; this.tracers[0].l.material.opacity = 0.001; }
    const unhid = [];
    // ...and one of each prop that is only made mid-match (bear traps, chest items), for their shaders too
    const props = new THREE.Group(); props.position.set(this.camera.position.x, -50, this.camera.position.z);
    const lash = () => new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.09, 1, 6), new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true }));
    for (const mk of [() => makeExecTrap(), () => makeBearTrap(), () => pepperModel(), ...['flashlight', 'taser', 'pepper', 'trap'].map(k => () => itemModel(k)), () => makeFlyingCase(), () => makeGameDesk(), () => makeTeddy(), lash]) { try { const o = mk(); if (o) props.add(o); } catch (e) {} }
    // characters fade (Slendrina's Haunt, Angeline when the camera is close, executions): their see-through materials too
    const faded = []; for (const c of this.chars.values()) if (c.rig && c.rig.setOpacity && c.rig.root.visible !== false) { try { c.rig.setOpacity(0.5); faded.push(c); } catch (e) {} }
    // Angeline's Yellow Eyes beam, made now for every Angeline in the match (it's hidden: shown for the warm-up below)
    try { const S0 = this.session.state && this.session.state(); for (const q of (S0 && S0.players) || []) { if (q.char !== 'angeline') continue; const c = this.chars.get(q.id); if (c && c.rig) this.updateBeam(c, { aim: false, id: q.id, yaw: 0 }, c.rig); } } catch (e) {}
    props.traverse(o => { o.frustumCulled = false; }); sc.add(props);
    const ready = () => { const gl = r.getContext(); if (gl.isContextLost()) return Promise.resolve(); const f = gl.fenceSync && gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (!f) return wait(); return new Promise(res => { const t0 = performance.now(), iv = () => { const s = gl.isContextLost() ? gl.TIMEOUT_EXPIRED : gl.clientWaitSync(f, 0, 0); if (s !== gl.TIMEOUT_EXPIRED || performance.now() - t0 > 8000 || gl.isContextLost()) { gl.deleteSync(f); res(); } else setTimeout(iv, 8); }; setTimeout(iv, 4); }); };
    // 2.0.1: grass is hundreds of thousands of blades in tiles that share two shaders: two tiles stand in for all of them here
    let gs = 0; const rest = new Set(); sc.traverse(o => { if (o.name === 'grass' && ++gs > 6) rest.add(o); });
    sc.traverse(o => { if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite) || !o.material || o.visible || rest.has(o)) return; for (let q = o; q && q !== sc; q = q.parent) if (!q.visible) { q.visible = true; unhid.push(q); } });
    // 3) shaders in the background, for the same target the match draws into (post-processing: a render target)
    if (r.extensions.has('KHR_parallel_shader_compile')) {
      const rt = this.composer ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }) : null;
      // 2.0.1: a few shaders at a time (all at once kept the graphics process busy for so long that Windows could reset the driver)
      const seen = new Set(), todo = []; sc.traverse(o => { if (!o.material || !(o.isMesh || o.isLine || o.isPoints || o.isSprite) || rest.has(o)) return; const k = [].concat(o.material).map(m => m.uuid).join() + (o.isSkinnedMesh ? 's' : '') + (o.isInstancedMesh ? 'i' : ''); if (!seen.has(k)) { seen.add(k); todo.push(o); } });
      for (let i = 0; i < todo.length; i += 6) {
        const ps = []; try { r.setRenderTarget(rt); for (const o of todo.slice(i, i + 6)) { const kids = o.children; o.children = []; try { ps.push(r.compileAsync(o, cam, sc)); } finally { o.children = kids; } } } catch (e) { console.warn('warm-up compile', e); } finally { r.setRenderTarget(null); }
        await Promise.race([Promise.all(ps.map(p => p.catch(() => {}))), new Promise(res => setTimeout(res, 20000))]); if (this.disposed) return;
      }
      if (rt) rt.dispose();
      if (this.disposed) return;
    }
    // 4) one real frame behind the loading screen: shadows, post-processing and anything left over
    // everything drawn once (frustum culling off), so every mesh's data is on the graphics card before the match starts, not
    // uploaded the first time it comes into view
    const culled = []; sc.traverse(o => { if (o.frustumCulled && !rest.has(o) && (o.isMesh || o.isPoints || o.isLine || o.isSprite)) { o.frustumCulled = false; culled.push(o); } });
    // 2.0.1: in handfuls, each finished before the next is sent: one frame with the whole map in it could hang a graphics card
    const all = []; sc.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible) all.push(o); }); const sh0 = r.shadowMap.autoUpdate, small = this.composer ? new THREE.WebGLRenderTarget(256, 144, { type: THREE.HalfFloatType }) : null, lay = all.map(o => o.layers.mask);
    try { for (const o of all) o.layers.mask = 0; const C0 = cam.layers.mask; cam.layers.mask = 1;
      for (let i = 0; i < all.length; i += 40) { for (let k = i; k < Math.min(all.length, i + 40); k++) all[k].layers.mask = rest.has(all[k]) ? 0 : 1; r.setRenderTarget(small); r.shadowMap.needsUpdate = true; r.render(sc, cam); r.setRenderTarget(null); for (let k = i; k < Math.min(all.length, i + 40); k++) all[k].layers.mask = 0; await ready(); if (this.disposed || r.getContext().isContextLost()) break; }
      cam.layers.mask = C0; } catch (e) { console.warn('warm-up draw', e); } finally { all.forEach((o, i) => { o.layers.mask = lay[i]; }); r.setRenderTarget(null); r.shadowMap.autoUpdate = sh0; small && small.dispose(); }
    for (const o of culled) o.frustumCulled = true;
    for (const o of unhid) o.visible = false;
    sc.remove(props);
    for (const c of faded) { try { c.rig.setOpacity(1); c.anOp = c.slOp = undefined; } catch (e) {} }
    try { this.frame(1 / 60); } catch (e) { console.warn('warm-up frame', e); }
    await wait();
    this.deferCompile();
  }
  // 1.7.0: anything added to the scene once the match runs (a GTA VI desk, a Teddy, a killer's power effect, a trap...) has its
  // shaders compiled in the background first and appears when they are ready (a frame or two later), instead of the frame
  // stopping while they compile: on Windows (ANGLE turns every shader into HLSL) that was a visible freeze each time.
  deferCompile() {
    const r = this.renderer, sc = this.scene, game = this;
    if (!r || !sc || sc.__deferred || !r.extensions.has('KHR_parallel_shader_compile')) return;
    sc.__deferred = true;
    const add0 = sc.add;
    sc.add = function (...objs) {
      const res = add0.apply(this, objs);
      if (!game.disposed) for (const o of objs) game.compileBefore(o);
      return res;
    };
  }
  compileBefore(o) {
    if (!o || !o.isObject3D || o.userData.noDefer) return;
    let mats = 0, fresh = false;
    o.traverse(c => { for (const m of [].concat(c.material || [])) { mats++; const pr = this.renderer.properties.get(m); if (!pr || !pr.currentProgram) fresh = true; } });
    if (!mats || !fresh) return; // nothing new to compile
    // hidden until compiled; what the game sets meanwhile is kept and applied when it's ready
    let want = o.visible, hold = true;
    Object.defineProperty(o, 'visible', { configurable: true, get: () => hold ? false : want, set: v => { want = v; } });
    const done = () => { if (!hold) return; hold = false; delete o.visible; o.visible = want; };
    // (compiled for the target the match draws into: with post-processing that's a half-float render target, not the screen)
    const r = this.renderer, prev = r.getRenderTarget();
    try { if (this.composer) r.setRenderTarget(this.compileRT ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })); r.compileAsync(o, this.camera, this.scene).then(done, done); } catch (e) { done(); } finally { r.setRenderTarget(prev); }
    setTimeout(done, 1500); // never kept hidden for long
  }

  dispose() {
    document.body.classList.remove('mori');
    { const ov = document.getElementById('hideov'); if (ov) ov.classList.remove('on'); const so = document.getElementById('staticov'); if (so) so.style.opacity = '0'; const pv = document.getElementById('pepperov'); if (pv) pv.style.opacity = '0'; }
    this.disposed = true;
    if (this.emoteBar && this.emoteBar.parentNode === document.body) this.emoteBar.remove();
    this.unbind();
    if (document.pointerLockElement) { this.skipPause = true; document.exitPointerLock(); }
    sound.stopAll();
    if (this.hud) this.hud.classList.add('hidden');
    $('pause').classList.add('hidden');
    $('scoreboard').classList.add('hidden');
    if (this.skillCanvas) this.skillCanvas.classList.add('hidden');
    $('markers').innerHTML = '';
    if (this.scene) this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    if (this.composer && this.composer.dispose) this.composer.dispose();
    for (const id of ['fx-red', 'fx-frost', 'fx-tele', 'fx-curse']) $(id).style.opacity = '0';
    this.renderer.domElement.style.filter = '';
  }
}


// the execution's bear trap: the Granny bear trap model (its clip snaps the jaws shut), or the
// procedural one while it loads. userData.close(k): 0 open .. 1 shut
export function makeExecTrap() {
  const m = cloneStatic('beartrap');
  const clip = m && m.userData.anims && m.userData.anims[0];
  if (!m || !clip) {
    const g = makeBearTrap();
    g.userData.close = k => { for (const j of g.userData.jaws) j.rotation.x = j.userData.sd * 1.25 * (1 - k); };
    return g;
  }
  const mixer = new THREE.AnimationMixer(m), a = mixer.clipAction(clip);
  a.play(); a.paused = true; a.clampWhenFinished = true;
  m.userData.close = k => { a.time = Math.max(0, Math.min(1, k)) * clip.duration * 0.999; mixer.update(0); };
  m.userData.close(0);
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return m;
}
// a bear trap: rusty base, pressure plate, two toothed jaws (g.userData.jaws, open at rotation.x = ±1.25, shut at 0)
function makeBearTrap() {
  const g = new THREE.Group(), jaws = [];
  const steel = new THREE.MeshStandardMaterial({ color: 0x4a4440, metalness: 0.75, roughness: 0.45 }), rust = new THREE.MeshStandardMaterial({ color: 0x5a3020, metalness: 0.4, roughness: 0.8 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 18), rust); base.position.y = 0.015; g.add(base);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12), steel); plate.position.y = 0.04; g.add(plate);
  for (const sd of [-1, 1]) {
    const jaw = new THREE.Group(); jaw.position.set(0, 0.03, 0); jaw.rotation.x = sd * 1.25; jaw.userData.sd = sd; g.add(jaw); jaws.push(jaw);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.012, 6, 16, Math.PI), steel); arc.rotation.y = sd > 0 ? 0 : Math.PI; jaw.add(arc);
    for (let i = 1; i < 8; i++) { const a = i / 8 * Math.PI, tooth = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 4), steel); tooth.position.set(Math.cos(a) * 0.21, 0.025, Math.sin(a) * 0.21 * (sd > 0 ? 1 : -1)); jaw.add(tooth); }
  }
  g.userData.jaws = jaws;
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// a survivor item as a small model (chests, hands): flashlight, ghost trap, taser
// 1.6.0: a pepper spray can (it used to show a flashlight): red can, black nozzle cap, white label band
function pepperModel() {
  const g = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: 0xb3201e, metalness: 0.5, roughness: 0.35 });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.15, 14), red); g.add(can);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0285, 0.0285, 0.05, 14), new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.6 })); label.position.y = -0.01; g.add(label);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.035, 12), new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5 })); cap.position.y = 0.092; g.add(cap);
  const noz = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.02), cap.material); noz.position.set(0, 0.1, 0.022); g.add(noz);
  return g;
}
function itemModel(k) {
  if (k === 'pepper') { const g = pepperModel(); g.scale.setScalar(1.6); return g; }
  if (k === 'taser') { const m = cloneStatic('taser'); if (m) { m.scale.setScalar(1.9); return m; } }
  if (k === 'trap') { const m = cloneStatic('ghosttrap'); if (m) { m.scale.setScalar(0.75); m.position.y = -0.12; return m; } }
  const g = new THREE.Group();
  if (k === 'taser') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.2), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 })); g.add(body);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), new THREE.MeshStandardMaterial({ color: 0xd8e020, emissive: 0x6a7000 })); tip.position.z = 0.11; g.add(tip);
    return g;
  }
  if (k === 'trap') { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.6 })); g.add(b); return g; }
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.6, roughness: 0.4 })); body.rotation.x = Math.PI / 2; g.add(body);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.05, 12), new THREE.MeshStandardMaterial({ color: 0xffffe0, emissive: 0xfff0a0, emissiveIntensity: 1.2 })); lens.rotation.x = Math.PI / 2; lens.position.z = 0.13; g.add(lens);
  return g;
}
