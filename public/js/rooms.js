// 2.0: the menu is the house. Two rooms (tools/rooms/*.py: scanned CC0 materials, path-traced) stand behind live characters: each room is one
// picture plus how far everything in it is, so the camera can really drift and push in; the characters use the same camera and the
// same light, the moon's beam is marched through the air, dust turns in it, and the candles flicker in the picture itself.
// Same interface as the campfire scene it replaces (menu.js).
import * as THREE from 'three';
import { HUMANS } from './human.js';
import { SURVIVORS, KILLERS, skinOf } from './config.js';
import { tex } from './textures.js';
import { makeSurvivor, makeKiller, animate } from './models.js';
import { makeSidekickModel, loadTed } from './sidekicks.js';
const V = (x, y, z) => new THREE.Vector3(x, z, -y); // the rooms are drawn in Blender's axes
const url = n => (window.__ROOMIMG && window.__ROOMIMG[n]) || (document.querySelector('script[type=importmap]') ? '' : 'public/') + 'img/rooms/' + n + '.webp';
const ASP = 2.34, MOON = 0xa9c4ff, FIRE = 0xffb884;
const ROOMS = {
  hall: { cam: V(-.62, -1.05, 1.42), look: V(-.02, 5, 1.28), fov: 37, moon: V(1, .16, .43), moonI: 3.2, fire: [V(-1.48, 4.55, 1.24), 4.2], back: [V(.4, 10.2, 2.1), 16], fill: 0.55,
    beam: { o: V(1.75, 4.35, .95), u: V(0, 1.5, 0), v: V(0, 0, 1.67), d: V(-1, -.16, -.43), len: 3.6, k: .36, bars: [3, 4] },
    flames: [], stand: [.20, 5.0], far: [.18, 9.25], side: [.02, 4.7], show: [.62, 2.35] },
  cellar: { cam: V(-.35, -1.35, 1.38), look: V(.22, 4, 1.22), fov: 38, moon: V(-.33, 1, .50), moonI: 3.6, fire: [V(-2.25, 1.95, 1.05), 9], back: [V(1.95, 6.6, 2.3), 20], fill: 0.7,
    beam: { o: V(-1.75, 6.2, 1.75), u: V(1, 0, 0), v: V(0, 0, .55), d: V(.33, -1, -.50), len: 4.4, k: .5, bars: [5, 1] },
    flames: [], stand: [.95, 3.0], far: [.95, 3.0], side: [-.62, 2.7], show: [1.02, 2.05] },
};
const FS = 'varying vec2 vN; void main(){ vN = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class RoomScene {
  constructor(quality = 'medium') {
    this.q = quality; const lite = this.lite = quality === 'low' || quality === 'potato'; this.t = 0; this.mode = 'survivor'; this.shiftT = this.shift = 0; this.push = 0; this.showYaw = 0; this.zoom = this.zoomT = 0; this.fl = 1; this.dark = 1;
    const sc = this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(37, 1, .05, 60); this.pos = new THREE.Vector3(); this.tx = {};
    const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const U = this.U = { map: { value: null }, dep: { value: null }, off: { value: new THREE.Vector3() }, scl: { value: new THREE.Vector2(1, 1) }, sh: { value: 0 }, tn: { value: new THREE.Vector2(1, 1) }, fire: { value: 1 }, dark: { value: 1 }, time: { value: 0 }, blur: { value: 0 } };
    // the picture, seen from where the camera is now: every point is moved by how near it is
    const LOOKUP = 'uniform sampler2D map; uniform sampler2D dep; uniform vec3 off; uniform vec2 scl; uniform float sh; uniform vec2 tn; varying vec2 vN; vec2 where(vec2 n, out float iz){ vec2 p = vec2(n.x - sh, n.y) * scl, q = p; for (int i = 0; i < 3; i++) { iz = texture2D(dep, q * 0.5 + 0.5).r; q = p * (1.0 - off.z * iz) + off.xy * iz / tn; } return q * 0.5 + 0.5; }';
    this.plate = new THREE.Mesh(quad, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: U, vertexShader: FS, fragmentShader: LOOKUP + `uniform float fire; uniform float dark; uniform float blur; uniform float time;
      void main(){ float iz; vec2 uv = where(vN, iz); vec3 c = texture2D(map, uv).rgb; if (blur > 0.01) { vec3 s = c; for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = sqrt(float(i) + 0.5) * 0.0042 * blur; s += texture2D(map, uv + vec2(cos(a), sin(a) * 2.34) * r).rgb; } c = s / 13.0; }
        float w = clamp((c.r - c.b) * 2.6, 0.0, 1.0); c *= mix(1.0, fire, w); c *= dark; float g = fract(sin(dot(gl_FragCoord.xy + fract(time) * 91.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; gl_FragColor = vec4(c + g * 0.018, 1.0); }` }));
    this.plate.frustumCulled = false; this.plate.renderOrder = -100; sc.add(this.plate);
    // the beam: marched in the room's own space, cut where the picture is solid, brighter where the air is dusty
    this.BU = { ...U, o: { value: new THREE.Vector3() }, bu: { value: new THREE.Vector3() }, bv: { value: new THREE.Vector3() }, bd: { value: new THREE.Vector3() }, len: { value: 3 }, k: { value: .5 }, bars: { value: new THREE.Vector2(3, 4) }, ip: { value: new THREE.Matrix4() }, cp: { value: new THREE.Vector3() }, body: { value: new THREE.Vector4(0, 0, 0, 0) } };
    this.beam = new THREE.Mesh(quad, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.BU, vertexShader: FS, fragmentShader: LOOKUP + `uniform vec3 o; uniform vec3 bu; uniform vec3 bv; uniform vec3 bd; uniform float len; uniform float k; uniform vec2 bars; uniform mat4 ip; uniform vec3 cp; uniform float time; uniform float dark; uniform vec4 body;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); } float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){ float iz; where(vN, iz); vec4 w = ip * vec4(vN, 0.5, 1.0); vec3 rd = normalize(w.xyz / w.w - cp); vec3 nn = normalize(cross(bu, bv)); float dn = dot(bd, nn); float far = min(9.0, 1.0 / max(iz, 0.1)), near = 1.2, a = 0.0, st = (far - near) / STEPS; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)) + fract(time * 7.3)));
        for (float i = 0.0; i < STEPS; i++) { vec3 p = cp + rd * (near + (i + j) * st); float s = dot(p - o, nn) / dn; if (s < 0.0 || s > len) continue; vec3 q = p - bd * s - o; float x = dot(q, bu) / dot(bu, bu), y = dot(q, bv) / dot(bv, bv); if (x < 0.0 || x > 1.0 || y < 0.0 || y > 1.0) continue;
          vec2 g = abs(fract(vec2(x, y) * bars) - 0.5) * 2.0; float soft = 0.06 + s * 0.09, b = smoothstep(1.0, 1.0 - soft * 1.6, g.x) * smoothstep(1.0, 1.0 - soft * 1.6, g.y); vec2 bp = p.xz - body.xz; if (body.w > 0.0 && dot(bp, vec2(-bd.x, -bd.z)) < 0.0) { float side = abs(bp.x * bd.z - bp.y * bd.x) / length(bd.xz); float hy = body.y - length(bp) * abs(bd.y) / length(bd.xz); if (side < body.w && p.y < hy) b *= 0.12; }
          float dust = 0.35 + 1.1 * n3(p * vec3(2.2, 2.6, 2.2) + vec3(time * 0.05, -time * 0.03, time * 0.04)) * n3(p * 6.0 - vec3(0.0, time * 0.06, 0.0)) * 2.0; a += b * dust * (1.0 - s / len) * st; }
        gl_FragColor = vec4(vec3(0.40, 0.53, 0.78) * a * k * dark, 1.0); }`.replace(/STEPS/g, lite ? '14.0' : '40.0') }));
    this.beam.frustumCulled = false; this.beam.renderOrder = 50; sc.add(this.beam); this.beam.visible = quality !== 'potato';
    const n = this.nd = lite ? 60 : 170, g = new THREE.BufferGeometry(); this.dp = new Float32Array(n * 3); this.dc = new Float32Array(n * 3); this.ds = Array.from({ length: n }, () => [Math.random(), Math.random(), Math.random(), Math.random() * 6.28, .3 + Math.random()]); g.setAttribute('position', new THREE.BufferAttribute(this.dp, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.dc, 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({ size: .014, map: tex('glow').map, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); this.dust.frustumCulled = false; this.dust.renderOrder = 51; sc.add(this.dust);
    this.hemi = new THREE.HemisphereLight(0x8fa8d8, 0x2a2420, .55); this.moon = new THREE.DirectionalLight(MOON, 3); this.fire = new THREE.PointLight(FIRE, 7, 9, 1.7); this.back = new THREE.PointLight(0x8fb0ff, 16, 9, 1.6); this.key = new THREE.PointLight(0xb8c8ec, 0, 6, 1.6); sc.add(this.hemi, this.moon, this.moon.target, this.fire, this.back, this.key);
    const sm = () => new THREE.MeshBasicMaterial({ color: 0x000000, map: null, alphaMap: null, transparent: true, depthWrite: false, opacity: .7 }), blob = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.45, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
    this.sh1 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sm()); this.sh1.material.map = blob; this.sh1.renderOrder = -50; this.sh2 = this.sh1.clone(); this.sh2.material = this.sh1.material.clone(); this.sh2.material.opacity = .55; sc.add(this.sh1, this.sh2);
    this.ptr = { x: 0, y: 0, sx: 0, sy: 0 }; this.onMove = e => { if (e.pointerType === 'mouse') { this.ptr.x = e.clientX / innerWidth - .5; this.ptr.y = e.clientY / innerHeight - .5; } }; addEventListener('pointermove', this.onMove);
    this.survChar = 'mara'; this.enter('cellar', true);
  }
  load(n) { const f = (k, s) => { const t = new THREE.Texture(), i = new Image(); i.onload = () => { t.image = i; t.needsUpdate = true; this[k + n] = true; }; i.src = url(n + s); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; }; return this.tx[n] ||= { map: f('m', ''), dep: f('d', '_d') }; }
  enter(n, quiet) {
    if (this.room === n) return; const first = !this.room; this.room = n; const R = this.R = ROOMS[n], T = this.load(n); this.U.map.value = T.map; this.U.dep.value = T.dep; this.push = .35; if (!first && !quiet && this.onCut) this.onCut();
    const B = R.beam, b = this.BU; b.o.value.copy(B.o); b.bu.value.copy(B.u); b.bv.value.copy(B.v); b.bd.value.copy(B.d).normalize(); b.len.value = B.len; b.k.value = B.k; b.bars.value.set(...B.bars);
    this.fire.position.copy(R.fire[0]); this.back.position.copy(R.back[0]); this.hemi.intensity = R.fill; const c = this.camera; c.position.copy(R.cam); c.up.set(0, 1, 0); c.lookAt(R.look); c.updateMatrixWorld(); this.right = new THREE.Vector3(1, 0, 0).applyQuaternion(c.quaternion); this.up = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion); this.fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion);
  }
  put(r, xy) { if (r) { r.root.position.copy(V(xy[0], xy[1], 0)); r.at = xy; } }
  hideAll() { for (const r of [this.survRig, this.killerRig, this.showRig]) if (r) r.root.visible = false; if (this.showPet) this.showPet.root.visible = false; }
  setSurvivor(char, skin = 'default') { this.survChar = char; this.survSkin = skin; if (this.survRig) this.scene.remove(this.survRig.root); const r = this.survRig = makeSurvivor(SURVIVORS[char] || SURVIVORS.mara, skinOf(char, skin)); r.pend = HUMANS[char] && !r.human; this.scene.add(r.root); }
  setKiller(char, skin = 'default') { this.killerChar = char; this.killerSkin = skin; if (this.killerRig) this.scene.remove(this.killerRig.root); const r = this.killerRig = makeKiller(char, skinOf(char, skin)); this.scene.add(r.root); }
  setShowcase(char, skin = 'default', place = .3, pet = '') {
    if (this.showRig) this.scene.remove(this.showRig.root); if (this.showPet) { this.scene.remove(this.showPet.root); this.showPet = null; } const k = this.showKiller = !!KILLERS[char];
    const r = this.showRig = k ? makeKiller(char, skinOf(char, skin)) : makeSurvivor(SURVIVORS[char] || SURVIVORS.mara, skinOf(char, skin)); r.pend = HUMANS[char] && !r.human; this.scene.add(r.root);
    if (pet) { const P = this.showPet = makeSidekickModel(pet); this.scene.add(P.root); if (pet === 'ted' && P.kind !== 'ted') loadTed().then(() => { if (this.showPet === P) this.setShowcase(char, skin, place, pet); }); }
  }
  setMode(m) { this.mode = m; } setShift(v) { this.shiftT = +v || 0; } spinShow(dx) { this.showYaw += dx; } zoomShow(k) { this.zoomT = Math.max(-.5, Math.min(1, this.zoomT + (k < 1 ? .16 : -.16))); }
  flick() { this.fz = 1; } // the candles go out for a moment
  update(dt, renderer) {
    const t = this.t += dt, U = this.U, m = this.mode, c = this.camera; const show = m === 'show' && this.showRig, killer = m === 'killer' || m === 'title' || (show && this.showKiller); this.enter(killer ? 'hall' : 'cellar'); const R = this.R;
    // who is standing there
    this.hideAll(); const rig = show ? this.showRig : killer ? this.killerRig : this.survRig; const side = this.shiftT > .25; if (side !== this.side) { if (this.side !== undefined && !show && this.room === 'cellar' && this.onCut) this.onCut(); this.side = side; } let xy = show ? R.show : m === 'title' ? R.far : side ? R.side : R.stand; const ready = this['m' + this.room] && this['d' + this.room];
    this.zoom += (this.zoomT - this.zoom) * Math.min(1, dt * 5); if (show) xy = [xy[0] - this.zoom * .1, xy[1] - this.zoom * .65];
    if (rig) { this.put(rig, xy); rig.root.visible = !!ready && !rig.pend; const face = Math.atan2(R.cam.x - rig.root.position.x, R.cam.z - rig.root.position.z); rig.root.rotation.y = face + (show ? .25 + this.showYaw : killer ? .06 : -.22); animate(rig, { anim: killer && !show ? 'menace' : 'idle', speed: 0, t, injured: false, calm: true }, dt); }
    if (show && this.showPet) { this.showPet.root.position.copy(V(xy[0] - .72, xy[1] + .15, 0)); this.showPet.root.rotation.y = .3; this.showPet.root.visible = !!ready; this.showPet.pose(t); }
    // light: the moon steady, the flame alive, now and then a gutter
    if (this.fz > 0) this.fz -= dt * 1.1; if (Math.random() < dt * .09) this.gut = .5; this.gut = Math.max(0, (this.gut || 0) - dt * 1.6); const fl = (.86 + .1 * Math.sin(t * 11.3) * Math.sin(t * 7.1) + .07 * Math.sin(t * 23.7)) * (1 - this.gut * .7); this.fl += (fl - this.fl) * Math.min(1, dt * 20); const out = this.fz > 0 ? (this.fz > .35 ? .02 : 1 - this.fz / .35) : 1; U.fire.value = this.fl * out + .1; this.dark += ((m === 'title' ? .74 : 1) - this.dark) * Math.min(1, dt * 1.6); U.dark.value = this.dark * (this.fz > .35 ? .3 : 1);
    const lit = m === 'title' ? .2 : this.fz > .35 ? .02 : 1; this.moon.intensity = R.moonI * lit; this.fire.intensity = R.fire[1] * this.fl * out * (m === 'title' ? .1 : 1); this.back.intensity = R.back[1] * (m === 'title' ? .5 : lit); this.hemi.intensity = R.fill * (m === 'title' ? .12 : lit);
    const f = rig ? rig.root.position : R.look; this.moon.position.copy(f).addScaledVector(R.moon, 6); this.moon.target.position.copy(f); this.key.position.set(R.cam.x + .5, 1.9, R.cam.z * .5 + f.z * .5); this.key.intensity = m === 'title' ? 0 : show ? 4.2 : 2.6;
    const seen = rig && rig.root.visible; this.sh1.visible = this.sh2.visible = !!seen; if (seen) { const w = killer ? 1.15 : .8; this.sh1.position.set(f.x, .012, f.z); this.sh1.scale.set(w, 1, w * .8); const L = 1.7, d = R.moon; this.sh2.position.set(f.x - d.x / Math.hypot(d.x, d.z) * L * .5, .013, f.z - d.z / Math.hypot(d.x, d.z) * L * .5); this.sh2.rotation.y = Math.atan2(d.x, d.z); this.sh2.scale.set(w * .75, 1, L * 1.5); this.sh2.visible = m !== 'title'; }
    this.BU.body.value.set(f.x, killer ? 1.8 : 1.68, f.z, seen && m !== 'title' ? .26 : 0);
    // the camera: a slow breath, the mouse, a push in as you arrive; the picture follows by its own depth
    const P = this.ptr; P.sx += (P.x - P.sx) * Math.min(1, dt * 2.2); P.sy += (P.y - P.sy) * Math.min(1, dt * 2.2); this.push += (0 - this.push) * Math.min(1, dt * 1.3); const ox = Math.sin(t * .23) * .035 + P.sx * .16, oy = Math.sin(t * .31) * .014 - P.sy * .07, oz = -this.push + (m === 'title' ? .12 * Math.sin(t * .08) : .1);
    U.off.value.set(ox, oy, oz); c.position.copy(R.cam).addScaledVector(this.right, ox).addScaledVector(this.up, oy).addScaledVector(this.fwd, oz); 
    const asp = innerWidth / innerHeight, t0 = Math.tan(R.fov * Math.PI / 360), over = 1.06, ty = Math.min(t0, t0 * ASP / asp) / over, half = ty * asp, room = Math.max(0, t0 * ASP / half - 1.03); this.shift += (Math.max(-room, Math.min(room, -this.shiftT)) - this.shift) * Math.min(1, dt * 3.2);
    U.tn.value.set(t0 * ASP, t0); U.scl.value.set(half / (t0 * ASP), ty / t0); U.sh.value = this.shift; const nz = .05; c.projectionMatrix.makePerspective((-1 - this.shift) * half * nz, (1 - this.shift) * half * nz, ty * nz, -ty * nz, nz, 60); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld();
    this.BU.ip.value.copy(c.matrixWorld).multiply(c.projectionMatrixInverse); this.BU.cp.value.copy(c.position); U.time.value = t; U.blur.value += ((this.soft || 0) - U.blur.value) * Math.min(1, dt * 4); this.beam.visible = this.q !== 'potato' && !!ready;
    const B = this.BU, p = new THREE.Vector3(); for (let i = 0; i < this.nd; i++) { const s = this.ds[i], a = (s[2] + t * .006 * s[4]) % 1; p.copy(B.o.value).addScaledVector(B.bu.value, (s[0] + Math.sin(t * .11 * s[4] + s[3]) * .06 + 1) % 1).addScaledVector(B.bv.value, (s[1] + Math.cos(t * .09 * s[4] + s[3]) * .05 + 1) % 1).addScaledVector(B.bd.value, a * B.len.value); p.toArray(this.dp, i * 3); const e = (.35 + .65 * Math.max(0, Math.sin(t * s[4] * 1.3 + s[3]))) * Math.sin(a * Math.PI) * .75 * U.dark.value; this.dc[i * 3] = .62 * e; this.dc[i * 3 + 1] = .76 * e; this.dc[i * 3 + 2] = e; }
    this.dust.geometry.attributes.position.needsUpdate = this.dust.geometry.attributes.color.needsUpdate = true; this.dust.visible = !!ready; renderer.render(this.scene, c);
  }
  dispose() { removeEventListener('pointermove', this.onMove); for (const k in this.tx) { this.tx[k].map.dispose(); this.tx[k].dep.dispose(); } this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
}
