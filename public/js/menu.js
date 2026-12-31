// 3D main-menu scene: survivors around a campfire in Granny's yard, the killer waiting in red fog.
import { HUMANS } from './human.js';
import { loadScene, cloneScene } from './sceneGlb.js';
const HOUSE = { x: 8, z: -24 };
import * as THREE from 'three';
import { SURVIVORS, KILLERS, skinOf } from './config.js';
import { tex } from './textures.js';
import { mat, makeSurvivor, makeKiller, animate, treeGeos, pineGeo, rockGeo, makeCage } from './models.js';
import { makeSidekickModel, loadTed } from './sidekicks.js';
import { rng } from './map.js';
import { snowify } from './themeworld.js';

// the showroom: a lit clearing off to the side where the Store and Loadout show one character standing
const SHOW = new THREE.Vector3(14, 0, 9);
const VIEWS = {
  survivor: { pos: new THREE.Vector3(3.6, 1.45, 4.6), look: new THREE.Vector3(-1.1, 0.75, -0.2) },
  title: { pos: new THREE.Vector3(0.6, 2.5, 9.2), look: new THREE.Vector3(-0.4, 1.7, -1.5) }, // (1.9.1: the title screen: wide, slowly drifting)
  killer: { pos: new THREE.Vector3(-4.7, 1.5, -6.2), look: new THREE.Vector3(-7.5, 1.45, -9.9) },
};

export class MenuScene {
  constructor(quality = 'medium', opts = {}) {
    const hiQ = quality === 'high' || quality === 'medium';
    this.q = quality;
    const winter = this.winter = !!opts.winter; // 1.8.0: the Christmas theme: snow on the ground and trees, falling snow, a tree with lights
    const R = rng(1234);
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(winter ? 0x080b14 : 0x07080c);
    scene.fog = new THREE.FogExp2(winter ? 0x0e1420 : 0x0a0b10, winter ? 0.048 : 0.055);
    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200);
    this.mode = 'survivor'; this.t = 0;
    this.camPos = VIEWS.survivor.pos.clone(); this.camLook = VIEWS.survivor.look.clone();

    scene.add(new THREE.HemisphereLight(winter ? 0x6a7ca8 : 0x4a5a88, winter ? 0x283040 : 0x201410, 1.1));
    scene.add(new THREE.AmbientLight(0x30303a, 0.6));
    const moon = new THREE.DirectionalLight(0x8aa0d8, 0.55); moon.position.set(-10, 20, 6); scene.add(moon);

    // ground
    const gt = tex(winter ? 'snow' : 'ground');
    const gmat = winter ? mat(0xb8c2d2, { map: 'snow', rough: 0.85 }) : mat(0x6a6858, { map: 'ground', rough: 1 });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(70, 48), gmat);
    gt.map.repeat.set(30, 30); if (gt.normalMap) gt.normalMap.repeat.set(30, 30);
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

    // campfire: stones, logs, fire light
    const rockM = mat(0x6a6864, { map: 'rock' });
    const rg = rockGeo(3);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, s = 0.17 + R() * 0.07;
      const r = new THREE.Mesh(rg, rockM); r.position.set(Math.cos(a) * 0.62, s * 0.5, Math.sin(a) * 0.62); r.scale.set(s, s * 0.8, s); r.rotation.y = R() * 6; scene.add(r);
    }
    const logM = mat(0x4a3a2a, { map: 'bark' }), charM = mat(0x1a1210, { emissive: 0x4a1200, ei: 1 });
    for (let i = 0; i < 4; i++) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.9, 8), i % 2 ? logM : charM);
      l.position.set(0, 0.14, 0); l.rotation.set(Math.PI / 2 - 0.35, i * Math.PI / 2 + 0.3, 0); scene.add(l);
    }
    // sitting logs (1.9.0: knotted, not perfect tubes; pale sawn ends)
    const seatGeo = new THREE.CylinderGeometry(0.27, 0.3, 2.6, 28, 14), seatM = mat(0x9c8468, { map: 'bark', rough: 0.95 });
    { const P = seatGeo.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z); if (r < 0.05) continue; const k = 1 + Math.sin(a * 3 + y * 1.7) * 0.05 + Math.sin(a * 9 + y * 4) * 0.018 + Math.sin(y * 3.1 + a) * 0.03; P.setX(i, x * k); P.setZ(i, z * k); } seatGeo.computeVertexNormals(); }
    const seatLogs = [[-1.17, -1.5, 0.663], [2.7, -1.75, 2.0]]; // (1.9.0: on the far side of the fire: they face it, and you)
    for (const [x, z, ry] of seatLogs) {
      const l = new THREE.Mesh(seatGeo, seatM);
      l.position.set(x, 0.19, z); l.scale.setScalar(0.82); l.rotation.set(0, ry, Math.PI / 2); l.castShadow = true; l.receiveShadow = true; scene.add(l);
    }
    { const f = new THREE.DirectionalLight(0x8fa6d8, 0.9); f.position.set(-3, 4, 9); scene.add(f); } // (moonlight from behind the camera: nobody is a black cut-out)
    this.fireLight = new THREE.PointLight(0xff8a3a, 30, 22, 1.5);
    this.fireLight.position.set(0, 0.9, 0);
    if (quality === 'high') { this.fireLight.castShadow = true; this.fireLight.shadow.mapSize.set(512, 512); }
    scene.add(this.fireLight);

    // fire particles (sprites)
    const glow = tex('glow').map;
    this.flames = [];
    const nF = hiQ ? 26 : 14;
    for (let i = 0; i < nF; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      s.userData = { life: R(), speed: 0.7 + R() * 0.7, ox: (R() - 0.5) * 0.35, oz: (R() - 0.5) * 0.35, size: 0.45 + R() * 0.45 };
      scene.add(s); this.flames.push(s);
    }
    // embers
    const n = hiQ ? 80 : 30;
    const eg = new THREE.BufferGeometry(); this.emberPos = new Float32Array(n * 3); this.emberVel = [];
    for (let i = 0; i < n; i++) { this.emberPos.set([(R() - 0.5) * 0.3, R() * 3, (R() - 0.5) * 0.3], i * 3); this.emberVel.push([(R() - 0.5) * 0.25, 0.5 + R() * 0.9, (R() - 0.5) * 0.25]); }
    eg.setAttribute('position', new THREE.BufferAttribute(this.emberPos, 3));
    this.embers = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xff7a2a, size: 0.05, map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(this.embers);

    // forest ring
    const pine = pineGeo(4), dead = treeGeos('dead');
    const barkM = mat(0x4a3c30, { map: 'bark' });
    const needleM = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex('foliage').map });
    const trees = [];
    for (let i = 0; i < (hiQ ? 140 : 70); i++) {
      const a = R() * Math.PI * 2, r = 7.5 + Math.pow(R(), 0.6) * 38;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - 3.6, z - 4.6) < 4) continue;
      if (Math.hypot(x - SHOW.x, z - SHOW.z) < 6.5) continue; // keep the showroom clearing open
      if (z < HOUSE.z + 16 && Math.abs(x - HOUSE.x) < 19) continue; // Granny's house and yard stand here
      trees.push({ x, z, s: 0.7 + R() * 0.6, rot: R() * 6, dead: R() < 0.35 });
    }
    const inst = (geo, m, list, f) => {
      const im = new THREE.InstancedMesh(geo, m, list.length); const M4 = new THREE.Matrix4(), q = new THREE.Quaternion();
      list.forEach((t, i) => { q.setFromEuler(new THREE.Euler(0, t.rot, 0)); M4.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(t.s * f, t.s * f * 1.1, t.s * f)); im.setMatrixAt(i, M4); });
      scene.add(im);
    };
    const pines = trees.filter(t => !t.dead), deads = trees.filter(t => t.dead);
    inst(pine.trunk, barkM, pines, 1); inst(winter ? snowify(pine.leaves) : pine.leaves, needleM, pines, 1); inst(dead.trunk, barkM, deads, 1.2);
    if (winter) this.buildWinter(scene, R, hiQ);

    // Granny's House behind the campfire, its porch facing the fire (it streams in after the menu opens)
    loadScene('granny_map').then(() => { const h = cloneScene('granny_map', !hiQ); if (h) { h.position.set(HOUSE.x, 0.01, HOUSE.z); scene.add(h); } });

    // survivors around the fire
    this.seats = [
      { x: 1.35, z: -0.7, stand: true, yaw: 0.1 },   // the one you picked: right of the fire, turned to you
      { x: -0.72, z: -1.8, face: true },
      { x: -1.6, z: -1.14, face: true },
      { x: -2.05, z: 0.25, stand: true },
    ];
    this.survRigs = [];
    this.setSurvivor('mara');

    // killer zone
    this.killerPos = new THREE.Vector3(-6.4, 0, -10.2);
    this.redLight = new THREE.PointLight(0xff2010, 45, 16, 1.4);
    this.redLight.position.set(-7.4, 2.6, -12.5); scene.add(this.redLight);
    this.rimLight = new THREE.SpotLight(0xff4030, 90, 20, 0.5, 0.6, 1.2);
    this.rimLight.position.set(-5.2, 6, -13.5);
    this.faceLight = new THREE.PointLight(0xc8a8a0, 6, 6, 1.5); this.faceLight.position.set(-5.4, 2.2, -8.4); scene.add(this.faceLight); this.rimLight.target.position.copy(this.killerPos); scene.add(this.rimLight); scene.add(this.rimLight.target);
    const cage = makeCage(); cage.position.set(-9.3, 0, -12.4); cage.rotation.z = 0.06; scene.add(cage);
    cage.userData.ring.material.emissiveIntensity = 2.5;
    this.fogSprites = [];
    const fogMat = new THREE.SpriteMaterial({ map: tex('fog').map, color: 0x8a2a2a, transparent: true, opacity: 0.18, depthWrite: false });
    for (let i = 0; i < (hiQ ? 10 : 5); i++) { const s = new THREE.Sprite(fogMat); s.scale.set(8 + R() * 5, 2.5 + R() * 2, 1); s.position.set(-6.4 + (R() - 0.5) * 9, 0.8 + R(), -11 + (R() - 0.5) * 4); s.userData.v = 0.15 + R() * 0.25; scene.add(s); this.fogSprites.push(s); }
    this.setKiller('butcher');

    // showroom lights (only on while a character is being shown)
    this.showKey = new THREE.SpotLight(0xfff0e0, 0, 14, 0.55, 0.5, 1.2);
    this.showKey.position.set(SHOW.x + 1.6, 4.2, SHOW.z + 3.8); this.showKey.target.position.set(SHOW.x, 0.9, SHOW.z);
    this.showRim = new THREE.PointLight(0xff3020, 0, 9, 1.4); this.showRim.position.set(SHOW.x - 1.4, 2.4, SHOW.z - 1.8);
    this.showFill = new THREE.PointLight(0x8aa0d8, 0, 8, 1.6); this.showFill.position.set(SHOW.x - 2.2, 1.4, SHOW.z + 2.4);
    this.scene.add(this.showKey, this.showKey.target, this.showRim, this.showFill);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), new THREE.MeshBasicMaterial({ map: tex('glow').map, color: 0x6a4a3a, transparent: true, opacity: 0.55, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(SHOW.x, 0.02, SHOW.z); this.scene.add(disc);
  }

  // stand one character in the showroom, facing the camera
  setShowcase(char, skin = 'default', place = 0.3, pet = '') {
    if (this.showRig) this.scene.remove(this.showRig.root);
    if (this.showPet) { this.scene.remove(this.showPet.root); this.showPet = null; }
    if (pet) {
      const P = makeSidekickModel(pet); P.root.position.set(SHOW.x + 0.75, 0, SHOW.z + 0.35); P.root.rotation.y = -0.2; this.scene.add(P.root); this.showPet = P;
      if (pet === 'ted' && P.kind !== 'ted') loadTed().then(() => { if (this.showPet === P) this.setShowcase(char, skin, place, pet); });
    }
    const killer = !!KILLERS[char];
    const rig = killer ? makeKiller(char, skinOf(char, skin)) : makeSurvivor(SURVIVORS[char] || SURVIVORS.mara, skinOf(char, skin));
    rig.root.position.copy(SHOW); rig.root.rotation.y = 0.35; if (HUMANS[char] && !rig.human) rig.root.visible = false;
    rig.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(rig.root);
    this.showRig = rig; this.showKiller = killer;
    animate(rig, killer ? { anim: 'idle', speed: 0, t: 0 } : { anim: 'idle', speed: 0, t: 0, injured: false }, 0.016);
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.root);
    const h = Math.max(0.9, Math.min(2.8, box.max.y - Math.max(0, box.min.y)));
    // frame the whole body; the shift puts it between the store list (left) and the outfit card
    // (vertical fov 50deg: feet at ~62% of the screen height, the figure ~30% right of centre)
    const d = 2 + h * 1.3, ly = 0.112 * d + h * 0.08 - 0.18;
    this.showBase = { d, ly, place, h };
    this.applyShowView();
    this.showRim.color.setHex(killer ? (KILLERS[char].color ?? 0xff3020) : 0x5a8aff);
  }

  setSurvivor(char, skin = 'default') {
    this.survChar = char; this.survSkin = skin;
    for (const r of this.survRigs) this.scene.remove(r.root);
    this.survRigs = [];
    const order = [char, ...['mara', 'eli', 'june', 'tomas'].filter(c => c !== char)];
    order.forEach((c, i) => {
      const seat = this.seats[i]; if (!seat) return;
      const rig = makeSurvivor(SURVIVORS[c], i === 0 ? skinOf(c, skin) : {});
      rig.root.position.set(seat.x, 0, seat.z);
      rig.root.rotation.y = seat.yaw ?? Math.atan2(-seat.x, -seat.z) + (seat.stand ? 0.3 : 0);
      rig.stand = seat.stand; rig.featured = i === 0; if (HUMANS[c] && !rig.human) rig.root.visible = false; // (1.9.0: nobody is there until their real model has loaded)
      rig.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
      this.scene.add(rig.root);
      this.survRigs.push(rig);
    });
  }
  setKiller(char, skin = 'default') {
    this.killerChar = char; this.killerSkin = skin;
    if (this.killerRig) this.scene.remove(this.killerRig.root);
    if (this.lanternLight) { this.scene.remove(this.lanternLight); this.lanternLight = null; }
    const rig = makeKiller(char, skinOf(char, skin));
    rig.root.position.copy(this.killerPos);
    rig.root.rotation.y = Math.atan2(VIEWS.killer.pos.x - this.killerPos.x, VIEWS.killer.pos.z - this.killerPos.z) + 0.15;
    this.scene.add(rig.root);
    this.killerRig = rig;
    if (char === 'lamplighter') { this.lanternLight = new THREE.PointLight(skinOf(char, skin).lamp ?? 0x5aff7a, 8, 7, 1.5); this.scene.add(this.lanternLight); }
    this.redLight.color.setHex(char === 'wisp' ? 0x3a9aff : char === 'lamplighter' ? 0x3aff6a : 0xff2010);
    this.rimLight.color.copy(this.redLight.color);
    for (const s of this.fogSprites) s.material.color.setHex(char === 'wisp' ? 0x3a6a8a : char === 'lamplighter' ? 0x2a6a3a : 0x8a2a2a);
  }
  setMode(m) { this.mode = m; }
  // turntable: drag to spin the showcased character, scroll to zoom in on them
  spinShow(dx) { this.showYaw = (this.showYaw || 0) + dx; }
  zoomShow(dz) { this.showZoom = Math.max(0.68, Math.min(1.35, (this.showZoom || 1) * dz)); this.applyShowView(); }
  applyShowView() {
    const B = this.showBase; if (!B) return;
    const z = this.showZoom || 1, d = B.d * z;
    // zooming in drifts the aim up toward the chest/face
    const ly = B.ly + (1 - z) * B.h * 0.45;
    VIEWS.show = { pos: new THREE.Vector3(SHOW.x - B.place * d, ly + 0.35 * z, SHOW.z + d), look: new THREE.Vector3(SHOW.x - B.place * d, ly, SHOW.z) };
  }
  setShift(on) { this.shiftT = +on || 0; } // (1.9.1: how far: the match screen is wider)

  // 1.8.0: the Christmas look: falling snow round the camera, snow drifts, a decorated pine with blinking lights and a star
  // by the campfire, a few presents under it
  buildWinter(scene, R, hiQ) {
    const n = hiQ ? 1400 : 700, base = new Float32Array(n * 3), pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { base[i * 3] = R() * 30 - 15; base[i * 3 + 1] = R() * 12; base[i * 3 + 2] = R() * 30 - 15; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snow = { base, pos, n, pts: new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf2f6ff, size: 0.055, map: tex('glow').map, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })) };
    this.snow.pts.frustumCulled = false; scene.add(this.snow.pts);
    // drifts: low white mounds round the clearing
    const driftM = mat(0xc4cedc, { map: 'snow', rough: 0.8 });
    for (let i = 0; i < 26; i++) {
      const a = R() * Math.PI * 2, r = 5 + R() * 14, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - 3.6, z - 4.6) < 3 || Math.hypot(x - SHOW.x, z - SHOW.z) < 3) continue;
      const d = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), driftM);
      d.scale.set(1 + R() * 2.2, 0.18 + R() * 0.25, 0.8 + R() * 1.6); d.position.set(x, -0.02, z); d.rotation.y = R() * 6; d.receiveShadow = true; scene.add(d);
    }
    // the Christmas tree, behind the fire on the left, where both views see it
    const T = new THREE.Group(); T.position.set(-3.1, 0, -3.4);
    const needle = new THREE.MeshLambertMaterial({ color: 0x1d3a26, map: tex('foliage').map });
    const snowM = new THREE.MeshLambertMaterial({ color: 0xdfe6f2 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 8), mat(0x4a3424, { map: 'bark' })); trunk.position.y = 0.3; T.add(trunk);
    const tiers = [[1.15, 1.3, 0.55], [0.95, 1.1, 1.15], [0.74, 1.0, 1.7], [0.52, 0.85, 2.2], [0.3, 0.7, 2.62]];
    for (const [r, h, y] of tiers) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14, 1, true), needle); c.position.y = y + h / 2; c.castShadow = true; T.add(c);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.4, 14, 1, true), snowM); cap.position.y = y + h * 0.82; T.add(cap);
    }
    // bulbs on a spiral, three colours that blink in turn
    const cols = [0xff3a2a, 0xffc24a, 0x48e06a, 0x5aa8ff];
    this.bulbs = cols.map(c => {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2), toneMapped: false });
      return { m, base: new THREE.Color(c).multiplyScalar(2.2) };
    });
    const bg = new THREE.SphereGeometry(0.045, 8, 6), per = cols.map(() => []);
    for (let i = 0; i < 64; i++) {
      const f = i / 64, y = 0.65 + f * 2.45, r = 1.12 * (1 - f) * 0.98 + 0.05, a = f * Math.PI * 2 * 5.5;
      per[i % cols.length].push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    per.forEach((list, k) => { const im = new THREE.InstancedMesh(bg, this.bulbs[k].m, list.length); const M4 = new THREE.Matrix4(); list.forEach((p, i) => im.setMatrixAt(i, M4.makeTranslation(p.x, p.y, p.z))); T.add(im); });
    // the star
    const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.07 : 0.17; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd56a).multiplyScalar(2.4), toneMapped: false }));
    star.position.set(0, 3.42, 0); T.add(star); this.star = star;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('glow').map, color: 0xffcf70, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(1.1); halo.position.copy(star.position); T.add(halo);
    // presents
    const wrap = [[0xb3201e, 0xf0d070], [0x1e6a3a, 0xe8e0d0], [0x2a4a9a, 0xe8c050], [0x8a1a5a, 0xf0f0f0]];
    wrap.forEach(([c, rb], i) => {
      const a = i * 1.6 + 0.4, d = 0.7 + (i % 2) * 0.25, w = 0.28 + (i % 3) * 0.08, h = 0.2 + (i % 2) * 0.1;
      const b = new THREE.Group(); b.position.set(Math.cos(a) * d, h / 2, Math.sin(a) * d); b.rotation.y = a * 1.7;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 })); box.castShadow = true; b.add(box);
      const rm = new THREE.MeshStandardMaterial({ color: rb, roughness: 0.4, metalness: 0.3 });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, h + 0.01, 0.04), rm), r2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, h + 0.01, w + 0.01), rm); b.add(r1, r2);
      T.add(b);
    });
    this.treeLight = new THREE.PointLight(0xffb070, 5, 6, 1.6); this.treeLight.position.set(0, 1.6, 0.6); T.add(this.treeLight);
    scene.add(T);
  }
  updateWinter(t, cam) {
    if (!this.snow) return;
    const { base, pos, n } = this.snow, fx = cam.position.x - 15, fz = cam.position.z - 15;
    for (let i = 0; i < n; i++) {
      const x = base[i * 3] + Math.sin(t * 0.6 + i) * 0.5 + t * 0.35, z = base[i * 3 + 2] + Math.cos(t * 0.5 + i * 0.7) * 0.5;
      pos[i * 3] = fx + (((x - fx) % 30) + 30) % 30; pos[i * 3 + 1] = ((base[i * 3 + 1] - t * (0.7 + (i % 5) * 0.12)) % 12 + 12) % 12; pos[i * 3 + 2] = fz + (((z - fz) % 30) + 30) % 30;
    }
    this.snow.pts.geometry.attributes.position.needsUpdate = true;
    this.bulbs.forEach((b, i) => b.m.color.copy(b.base).multiplyScalar(Math.sin(t * 1.9 + i * 1.6) > -0.5 ? 1 : 0.25));
    this.star.rotation.y = Math.sin(t * 0.6) * 0.4;
    this.treeLight.intensity = 4.5 + Math.sin(t * 1.9) * 0.8;
  }

  update(dt, renderer) {
    this.t += dt;
    const t = this.t;
    // camera glide
    const v = VIEWS[this.mode] || VIEWS.survivor;
    // 1.9.1: a far view is a cut under a dip to black (it used to fly through the house's walls), ending in a short push-in
    if (this.camPos.distanceTo(v.pos) > 7.5) { const d = v.pos.clone().sub(v.look).setLength(0.9); this.camPos.copy(v.pos).add(d); this.camLook.copy(v.look); if (this.onCut && t > 1) this.onCut(); }
    if (!this.ptr) { this.ptr = { x: 0, y: 0, sx: 0, sy: 0 }; addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { this.ptr.x = e.clientX / innerWidth - 0.5; this.ptr.y = e.clientY / innerHeight - 0.5; } }); }
    this.ptr.sx += (this.ptr.x - this.ptr.sx) * Math.min(1, dt * 2.5); this.ptr.sy += (this.ptr.y - this.ptr.sy) * Math.min(1, dt * 2.5);
    const k = 1 - Math.exp(-dt * (this.mode === 'show' ? 4.5 : 2.2));
    // when a side panel is open, pan so the character sits between the menu and the panel
    this.shift = (this.shift || 0) + ((this.shiftT || 0) - (this.shift || 0)) * Math.min(1, dt * 3);
    const dx = v.look.x - v.pos.x, dz = v.look.z - v.pos.z, dl = Math.hypot(dx, dz) || 1;
    const look = v.look.clone(); look.x += (-dz / dl) * this.shift * 1.5; look.z += (dx / dl) * this.shift * 1.5;
    this.camPos.lerp(v.pos, k); this.camLook.lerp(look, k);
    const cam = this.camera;
    cam.position.set(this.camPos.x + Math.sin(t * 0.3) * 0.08, this.camPos.y + Math.sin(t * 0.45) * 0.04, this.camPos.z);
    if (this.mode !== 'show') { cam.position.addScaledVector(new THREE.Vector3(dz / dl, 0, -dx / dl), -this.ptr.sx * 0.35); cam.position.y -= this.ptr.sy * 0.18; if (this.mode === 'title') cam.position.x += Math.sin(t * 0.11) * 0.7; }
    cam.lookAt(this.camLook);
    cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    // fire
    this.fireLight.intensity = 28 + Math.sin(t * 13) * 3 + Math.sin(t * 7.3) * 2 + Math.random() * 3;
    this.fireLight.position.x = Math.sin(t * 5) * 0.05;
    for (const s of this.flames) {
      const u = s.userData;
      u.life += dt * u.speed * 1.1;
      if (u.life > 1) { u.life = 0; u.ox = (Math.random() - 0.5) * 0.35; u.oz = (Math.random() - 0.5) * 0.35; }
      const f = u.life;
      s.position.set(u.ox * (1 - f) + Math.sin(t * 4 + u.oz * 20) * 0.04, 0.15 + f * 1.15, u.oz * (1 - f));
      const sz = u.size * (1 - f * 0.7) * (0.5 + Math.min(1, f * 5) * 0.5);
      s.scale.set(sz, sz * 1.5, 1);
      s.material.color.setHSL(0.09 - f * 0.08, 1, 0.55 - f * 0.25);
      s.material.opacity = (1 - f) * 0.9;
    }
    const ep = this.emberPos;
    for (let i = 0; i < this.emberVel.length; i++) {
      const vv = this.emberVel[i];
      ep[i * 3] += (vv[0] + Math.sin(t * 2 + i) * 0.2) * dt; ep[i * 3 + 1] += vv[1] * dt; ep[i * 3 + 2] += vv[2] * dt;
      if (ep[i * 3 + 1] > 3.2) { ep[i * 3] = (Math.random() - 0.5) * 0.3; ep[i * 3 + 1] = 0.2; ep[i * 3 + 2] = (Math.random() - 0.5) * 0.3; }
    }
    this.embers.geometry.attributes.position.needsUpdate = true;
    // showroom
    const showing = this.mode === 'show' && this.showRig;
    const lk = 1 - Math.exp(-dt * 4);
    this.showKey.intensity += ((showing ? 70 : 0) - this.showKey.intensity) * lk;
    this.showRim.intensity += ((showing ? 26 : 0) - this.showRim.intensity) * lk;
    this.showFill.intensity += ((showing ? 7 : 0) - this.showFill.intensity) * lk;
    if (this.showRig) { animate(this.showRig, { anim: this.showKiller ? 'idle' : 'idle', speed: 0, t, injured: false, calm: true }, dt); this.showRig.root.rotation.y = 0.35 + (this.showYaw || 0); }
    if (this.showPet) this.showPet.pose(t);
    // characters
    for (const r of this.survRigs) animate(r, { anim: r.stand ? 'idle' : 'sit', speed: 0, t, injured: false, calm: true }, dt);
    animate(this.killerRig, { anim: 'menace', speed: 0, t }, dt);
    if (this.lanternLight) { const p = new THREE.Vector3(); this.killerRig.j.handL.getWorldPosition(p); this.lanternLight.position.copy(p); this.lanternLight.intensity = 7 + Math.sin(t * 9) * 1.2; }
    this.redLight.intensity = 42 + Math.sin(t * 2.1) * 8;
    for (const s of this.fogSprites) { s.position.x += s.userData.v * dt; if (s.position.x > -1) s.position.x = -12; }
    if (this.winter) this.updateWinter(t, cam);
    renderer.render(this.scene, cam);
  }
  dispose() { this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
}
