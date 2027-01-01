// Builds the 3D scene for a generated map.
import * as THREE from 'three';
import { mergeStatic, collectRefs, trimShadows } from './merge.js';
import { HALF } from './config.js';
import { realistic } from './gfx.js';
import { cloneScene } from './sceneGlb.js';
import { buildForest } from './forestworld.js';
import { buildCity } from './cityworld.js';
import { rng, barBox } from './map.js';
import { tex } from './textures.js';
import { makeHouse } from './house.js';
import * as yard from './yard.js';
import { furnish } from './furniture.js';
import { bothLit, scan, scanGround, boards } from './scans.js';
import { prop, propGeo, propMat, propsReady } from './props.js';
import { woodWall, brickWall, stoneWall } from './walls.js';
import { photoGround } from './pbr.js';
import { buildMeatWorld, updateMeatLights } from './meatworld.js';
import { LOOK, cypressGeos, snowify, buildThemeExtras, updateThemeFx } from './themeworld.js';
import { XSTYLES } from './xmasworld.js';
import { setDetail, mat, boxGeo, mergeGeos, treeGeos, pineGeo, pineCards, bushGeo, rockGeo, snowTop, makeGenerator, makeCage, poseHookLegs, makeBarricade, makeGate, makeSwitch } from './models.js';

export const QUALITY = {
  // potato: for very weak laptops / integrated graphics. No shadows, no post-processing, cheap materials.
  potato: { shadow: 0, grass: 0, pixel: 0.6, bloom: false, post: false, outer: 50, fog: 0, density: 0.05, far: 80, minPixel: 0.45 },
  low: { shadow: 0, grass: 1200, pixel: 0.8, bloom: false, post: false, outer: 110, fog: 6, density: 0.04, far: 120, minPixel: 0.5 },
  // 1.6.0: no ambient-occlusion pass, no film grain, little sharpening (the grain players saw), resolution never drops below
  // 85-90% (it used to fall to 60-70% and look blurry), MSAA on both; pixel density capped at 1.5 on high
  medium: { shadow: 1024, grass: 4500, pixel: 1, bloom: true, post: true, outer: 260, fog: 22, density: 0.032, far: 300, minPixel: 0.85, msaa: 2, sharp: 0.08 },
  // (1.6.0, third pass: the owner found High busy and slow on an RTX 4070: pixel density capped at 1.25, moon rays off by default)
  high: { shadow: 2048, grass: 8000, pixel: Math.min(1.25, window.devicePixelRatio || 1), bloom: true, post: true, outer: 440, fog: 36, density: 0.03, far: 600, minPixel: 0.9, msaa: 4, sharp: 0.1, rays: false },
};
// 1.6.0: Settings > Advanced graphics: per-effect overrides on top of the preset (null / missing = the preset's own value).
//  res: pixel ratio 0.5..1.5, aa: MSAA 0/2/4, shadow: 0/1024/2048, lights: real lamp lights 0..6, reflect: 0..1 (night-sky
//  reflections), bloom: glow strength 0..0.8, rays: moon rays, beams: lamp beams, fog: ground-fog layers 0..2, grass: blade count
export const GFXO = {};
export function setGfxOverrides(o) { for (const k of Object.keys(GFXO)) delete GFXO[k]; for (const [k, v] of Object.entries(o || {})) if (v != null && v !== '') GFXO[k] = v; }
export function qualityOf(quality) {
  const q = { ...(QUALITY[quality] || QUALITY.medium) }, o = GFXO;
  if (o.shadow != null) { q.shadow = +o.shadow; q.shadowFixed = true; }
  if (o.grass != null) q.grass = +o.grass;
  if (o.res != null) { q.pixel = +o.res; q.minPixel = Math.min(q.minPixel, +o.res); q.fixedRes = true; }
  if (o.aa != null) { q.msaa = +o.aa; q.fixedAA = true; }
  if (o.rays != null) q.rays = !!o.rays;
  if (o.bloom != null) { q.bloomK = +o.bloom; if (+o.bloom <= 0) q.bloom = false; }
  return q;
}


// distance from point to segment
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 1.6.0: a soft cone of lamplight under each street lamp (additive; brightest at the lamp and along the axis, fading to the ground)
let _beamGeo = null, _beamMat = null;
const BEAM_GEO = () => _beamGeo || (_beamGeo = (() => { const g = new THREE.ConeGeometry(1.7, 3.05, 24, 1, true); g.translate(0, -1.525, 0); return g; })());
function lampBeamMat() {
  return _beamMat || (_beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { col: { value: new THREE.Color(0xffb866) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vH; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vH = -position.y / 3.05; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 col; varying vec3 vN; varying vec3 vV; varying float vH; void main(){ float edge = pow(abs(dot(vN, vV)), 1.8); float f = edge * (1.0 - smoothstep(0.05, 1.0, vH)) * smoothstep(0.0, 0.08, vH); gl_FragColor = vec4(col * f * 0.11, 1.0); }',
  }));
}
// 1.8.0: winter (the Christmas theme): every outdoor map under snow: snow ground (trodden grey along the paths), snow on
// the pines and wall tops, falling snow, colder fog. Only the look changes; the map plays the same. Set before a match is built.
let WINTER = false;
export const setWinter = on => { WINTER = !!on; };
export const winterOn = () => WINTER;
function winterize(L) {
  const S = LOOK.snow;
  return { ...L, fog: 0x1c2330, sky: [0x02040a, 0x0c1424], hemi: [0x8aa0c4, 0x2a3040, L.hemi[2] * 0.95], amb: 0x2a3244, moon: [0xc8d8f4, L.moon[1]],
    ground: [0xc4cedc, 0xd8e0ec, 0x8e9098, 0x6c6a6a, 0xaab2c0, 0xb6bfcc], groundTex: S.groundTex, snowcaps: true, trees: L.trees === 'pine' ? 'snowpine' : L.trees,
    bush: 0xaab6c4, grass: 0, grassTint: 0xa8b0a0, groundFog: 0xb8c8e0, groundFogK: Math.max(1.2, L.groundFogK * 0.9), particles: 'snow', winter: true };
}
let moonT = null; // the moon's face: dark seas, bright rims, a soft edge
function moonFace() { if (moonT) return moonT; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); let h = 77; const r = () => (h = (h * 16807) % 2147483647) / 2147483647; x.beginPath(); x.arc(128, 128, 122, 0, 7); x.clip(); x.fillStyle = '#d8d6d0'; x.fillRect(0, 0, 256, 256); const blob = (px, py, q, col) => { const g = x.createRadialGradient(px, py, 0, px, py, q); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - q, py - q, q * 2, q * 2); }; for (const [a, b, q] of [[92, 82, 46], [132, 76, 34], [160, 104, 40], [70, 128, 44], [108, 142, 36], [176, 140, 26], [84, 176, 24]]) for (let i = 0; i < 9; i++) blob(a + (r() - .5) * q, b + (r() - .5) * q, q * (.3 + r() * .55), 'rgba(70,74,84,.2)'); for (let i = 0; i < 130; i++) { const a = r() * 256, b = r() * 256, q = 1.5 + r() * r() * 9; blob(a + q * .3, b + q * .3, q * 1.3, 'rgba(60,62,70,.28)'); blob(a - q * .2, b - q * .2, q * .8, 'rgba(255,252,240,.3)'); } const g = x.createRadialGradient(128, 128, 84, 128, 128, 123); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(20,24,36,.55)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); moonT = new THREE.CanvasTexture(c); moonT.colorSpace = THREE.SRGBColorSpace; return moonT; }
export function buildWorld(M, quality = 'medium') {
  const HF = M.half || HALF;
  if (M.indoor) return buildMeatWorld(M, quality);
  const LK0 = LOOK[M.map] || LOOK.woods, LK = WINTER && M.map !== 'city' ? winterize(LK0) : LK0, FOG_COLOR = LK.fog;
  const q = qualityOf(quality);
  setDetail(quality);
  const lite = quality === 'potato' || quality === 'low';
  const R = rng(M.seed * 7 + 3);
  const YARD = M.map === 'granny' && !LK.winter; if (M.map === 'granny') yard.installMist();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(FOG_COLOR);
  scene.fog = new THREE.FogExp2(FOG_COLOR, q.density * LK.density);
  const W = { look: LK, scene, gens: [], cages: [], bars: [], gates: [], switches: [], genLights: [], gateLights: [], fogSprites: [], lamps: [], fogLayers: [] };

  // ---------- lights: cold moon, warm earth bounce ----------
  const hemi = new THREE.HemisphereLight(LK.hemi[0], LK.hemi[1], LK.hemi[2]);
  scene.add(hemi); W.hemi = hemi;
  W.amb = new THREE.AmbientLight(LK.amb, 0.9); scene.add(W.amb);
  const moon = new THREE.DirectionalLight(LK.moon[0], LK.moon[1]);
  const fill = new THREE.PointLight(0xa8b4d0, 1.8, 13, 1.2);
  scene.add(fill); W.fill = fill; fill.userData.keep = true; // (follows the player: always a real light)
  moon.position.set(MOON_OFF.x, MOON_OFF.y, MOON_OFF.z);
  if (q.shadow) {
    moon.castShadow = true;
    const sm = q.shadowFixed ? q.shadow : Math.min(2048, realistic() ? q.shadow * 2 : q.shadow); // crisper shadows in the realistic look (1.6.0: at most 2048: 4096 was a big cost)
    moon.shadow.mapSize.set(sm, sm);
    const s = moon.shadow.camera; s.left = -34; s.right = 34; s.top = 34; s.bottom = -34; s.near = 5; s.far = 170;
    moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.04;
  }
  scene.add(moon); scene.add(moon.target);
  W.moon = moon;
  if (lite) { hemi.intensity *= 1.25; W.amb.intensity *= 3; } // (1.9.0: flat-lit phones: dark wood and iron were plain black)
  if (!lite && realistic()) {
    // realistic: real night contrast. Less flat fill, a stronger moon key, so walls and trees
    // model in light and shadow instead of glowing evenly
    hemi.intensity *= 0.75; W.amb.intensity *= 0.55; moon.intensity *= 1.45; fill.intensity *= 1.5;
    // 1.6.0: a low moon (long shadows, lit edges on walls and trunks), cooler and brighter, and less flat fill
    hemi.intensity *= 0.8; W.amb.intensity *= 0.7; moon.intensity *= 1.3; moon.color.lerp(new THREE.Color(0x9fbaff), 0.35);
    if (M.map === 'granny' && !LK.winter) { hemi.intensity *= 2.5; W.amb.intensity *= 3.4; fill.intensity *= 1.5; fill.distance = 9; } // (2.0: shaded walls keep their detail; the house itself has its own baked light)
  }

  // ---------- sky: gradient, stars, moon with halo, drifting clouds ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(LK.sky[0]) }, mid: { value: new THREE.Color(LK.sky[1]) }, bot: { value: new THREE.Color(FOG_COLOR) }, mdir: { value: MOON_OFF.clone().normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 mdir; varying vec3 vP;
      void main(){ vec3 d = normalize(vP); float h = clamp(d.y, 0.0, 1.0);
        vec3 c = mix(bot, mid, smoothstep(0.0, 0.18, h)); c = mix(c, top, smoothstep(0.18, 0.75, h));
        float m = max(dot(d, mdir), 0.0); c += vec3(0.32, 0.38, 0.5) * pow(m, 18.0) * 0.6 + vec3(0.12, 0.15, 0.22) * pow(m, 4.0) * 0.4;
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.renderOrder = -10;
  // the dome (with its stars, moon and clouds) must sit inside the camera's far plane on every
  // quality, or the far plane cuts a hard arc out of the sky
  sky.scale.setScalar(Math.min(1, q.far * 0.9 / 480));
  scene.add(sky); W.sky = sky;
  const starsGeo = new THREE.BufferGeometry(), sp = [];
  const sb = []; for (let i = 0; i < 1600; i++) { const a = R() * 6.283, e = Math.asin(0.12 + R() * 0.87), r = 420; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); sb.push(Math.pow(R(), 5)); }
  starsGeo.setAttribute('b', new THREE.Float32BufferAttribute(sb, 1));
  starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  sky.add(new THREE.Points(starsGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, // (2.0: round, mostly faint, a few bright ones)
    vertexShader: 'attribute float b; varying float vB; void main(){ vB = b; gl_PointSize = 1.5 + 2.2 * b; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vB; void main(){ float d = length(gl_PointCoord - .5) * 2.0; gl_FragColor = vec4(vec3(.72, .8, 1.0) * (.07 + .75 * vB) * smoothstep(1.0, .2, d), 1.0); }' })));
  const moonDir = MOON_OFF.clone().normalize(); // (2.0: the moon you see is where the light comes from)
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(8, 32), new THREE.MeshBasicMaterial({ color: LK.moonDisc, map: moonFace(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  moonDisc.position.copy(moonDir).multiplyScalar(396); moonDisc.lookAt(0, 0, 0); sky.add(moonDisc);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('glow').map, color: LK.halo, fog: false, depthWrite: false, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(110); halo.position.copy(moonDir).multiplyScalar(395); sky.add(halo);
  if (quality !== 'potato') {
    const ct = tex('clouds').map; ct.repeat.set(2, 2);
    const cloudW = 900;
    // fade the cloud deck out toward its edges so its border never shows as a hard line in the sky
    const fc = document.createElement('canvas'); fc.width = fc.height = 128; const fx = fc.getContext('2d'), fg = fx.createRadialGradient(64, 64, 8, 64, 64, 64);
    fg.addColorStop(0, '#fff'); fg.addColorStop(0.55, '#ccc'); fg.addColorStop(1, '#000'); fx.fillStyle = fg; fx.fillRect(0, 0, 128, 128);
    const clouds = new THREE.Mesh(new THREE.PlaneGeometry(cloudW, cloudW), new THREE.MeshBasicMaterial({ map: ct, alphaMap: new THREE.CanvasTexture(fc), transparent: true, opacity: 0.55, depthWrite: false, fog: false, color: 0x6a7890 }));
    clouds.rotation.x = Math.PI / 2; clouds.position.y = 140; clouds.renderOrder = -9; sky.add(clouds); W.clouds = ct;
  }

  // ---------- ground: worn dirt paths, mud around structures, moss and needle litter ----------
  const paths = [];
  const nodes = [...M.gens.map(g => [g.x, g.z]), ...M.gates.map(g => [g.sx, g.sz]), [M.spawns.killer.x, M.spawns.killer.z], [M.spawns.survivors[0].x, M.spawns.survivors[0].z]];
  // connect nodes with a minimum spanning tree so the trails look like they were walked
  const inT = [0], left = nodes.map((_, i) => i).slice(1);
  while (left.length) {
    let best = null;
    for (const i of inT) for (const j of left) { const d = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]); if (!best || d < best.d) best = { i, j, d }; }
    // slightly wiggly trail
    const [ax, az] = nodes[best.i], [bx, bz] = nodes[best.j];
    const mx = (ax + bx) / 2 + (R() - 0.5) * best.d * 0.25, mz = (az + bz) / 2 + (R() - 0.5) * best.d * 0.25;
    paths.push([ax, az, mx, mz], [mx, mz, bx, bz]);
    inT.push(best.j); left.splice(left.indexOf(best.j), 1);
  }
  const seg = lite ? 110 : 170;
  const gGeo = new THREE.PlaneGeometry(300, 300, seg, seg); gGeo.rotateX(-Math.PI / 2);
  const gp = gGeo.attributes.position, gcol = new Float32Array(gp.count * 3), gpk = new Float32Array(gp.count);
  const [cGrass, cGrass2, cDirt, cMud, cLitter, cForest] = LK.ground.map(c => new THREE.Color(c)), tmp = new THREE.Color();
  const noise = (x, z) => Math.sin(x * 0.13 + Math.sin(z * 0.07) * 2) * 0.5 + Math.sin(z * 0.11 + x * 0.05) * 0.3 + Math.sin(x * 0.37 - z * 0.29) * 0.2;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i);
    const nz = noise(x, z);
    tmp.copy(cGrass).lerp(cGrass2, sstep(-0.4, 0.8, nz));
    let pd = 99; for (const [ax, az, bx, bz] of paths) pd = Math.min(pd, segDist(x, z, ax, az, bx, bz));
    const pathW = 1.1 + (Math.sin(x * 0.3 + z * 0.2) * 0.35);
    let pk = 1 - sstep(pathW * 0.6, pathW * 1.6, pd);
    tmp.lerp(cDirt, pk);
    for (const g of M.gens) { const d = Math.hypot(x - g.x, z - g.z); if (d < 4) { tmp.lerp(cMud, (1 - sstep(1.2, 4, d)) * 0.9); pk = Math.max(pk, 1 - sstep(1.4, 3.6, d)); } }
    gpk[i] = pk;
    for (const t of M.trees) { const d = Math.hypot(x - t.x, z - t.z); if (d < 3) tmp.lerp(cLitter, (1 - sstep(0.6, 3, d)) * 0.7); }
    if (Math.abs(x) > HF + 1 || Math.abs(z) > HF + 1) tmp.lerp(cForest, sstep(HF + 1, HF + 8, Math.max(Math.abs(x), Math.abs(z))) * 0.8);
    const v = 0.88 + (Math.sin(x * 1.7) * Math.cos(z * 1.3)) * 0.06;
    gcol[i * 3] = tmp.r * v; gcol[i * 3 + 1] = tmp.g * v; gcol[i * 3 + 2] = tmp.b * v;
  }
  gGeo.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
  gGeo.setAttribute('pathK', new THREE.BufferAttribute(gpk, 1));
  const gt = tex(LK.groundTex);
  const scanG = lite && !LK.winter && !LK.snowcaps && M.map !== 'city' ? scanGround() : null; if (scanG) for (let i = 0; i < gcol.length; i += 3) { const m = (gcol[i] + gcol[i + 1] + gcol[i + 2]) / 3, k = .35 + m * 3.2; for (let c = 0; c < 3; c++) gcol[i + c] = k * (.78 + .22 * gcol[i + c] / Math.max(.01, m)); } // (2.0: phones too stand on a scanned ground)
  const groundMat = scanG ? new THREE.MeshLambertMaterial({ map: scanG, vertexColors: true }) : lite ? new THREE.MeshLambertMaterial({ map: gt.map, vertexColors: true })
    : new THREE.MeshLambertMaterial({ map: gt.map, normalMap: gt.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true });
  const ground = new THREE.Mesh(gGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  // realistic look: real scanned forest floor / mud / snow with trails worn into it
  if (!lite && realistic() && !YARD) photoGround(ground, LK.winter ? 'snow' : LOOK[M.map] ? M.map : 'woods', LK.snowcaps ? 0.5 : 0.62, M.map === 'marsh' || (M.map === 'granny' && !LK.winter) ? 0.8 : 0.25);
  W.ground = ground;
  if (YARD) { scene.remove(ground); gGeo.dispose(); W.plan = yard.plan(M, paths, lite); scene.add(W.ground = yard.ground(W.plan, lite)); }
  W.paths = paths;

  // ---------- static boxes: merged per material, weathered with moss & grime at the base ----------
  const groups = {};
  const styleMat = {
    brick: () => mat(0xc0aca4, { map: 'brick', rough: 0.95, uvm: 1.6, tint: 0 }), wood: () => mat(0xb09a80, { map: 'wood', photo: !lite && M.map !== 'city' && M.map !== 'xmas' ? false : undefined, rough: 0.95, tint: 0 }),
    stone: () => mat(0xb4b0a6, { map: 'stone', rough: 0.95, uvm: 1.15, tint: 0 }), metal: () => mat(0x8a8a88, { map: 'metal', metal: 0.4, rough: 0.6, tint: 0 }),
    mound: () => lite ? new THREE.MeshLambertMaterial({ map: scan('y_mud'), color: 0xa89c8c }) : new THREE.MeshStandardMaterial({ map: scan('y_mud'), normalMap: scan('y_mud_n', 1, true), color: 0x9a8e80, roughness: 1 }),
    hay: () => mat(0xc0a060, { map: 'hay', rough: 1 }), dark: () => mat(0x7a6a5a, { map: 'wood', photo: 'dark', rough: 1, tint: 0.15 }),
    boards: () => mat(0xa8a898, { map: 'boards', photo: !lite && M.map !== 'city' && M.map !== 'xmas' ? false : undefined, rough: 0.95, tint: 0 }), rail: () => mat(0x6a5a48, { map: 'wood', rough: 0.95, tint: 0.3 }), hull: () => mat(0x6a5440, { map: 'boards', rough: 0.9, tint: 0.3 }),
    canvas: () => mat(0xffffff, { map: 'canvas', rough: 0.95 }), booth: () => mat(0x5a8a8a, { map: 'wood', rough: 0.85, tint: 0.65 }), fence: () => mat(0x8a8a88, { map: 'metal', photo: 'paint', metal: 0.5, rough: 0.5, tint: 0.15 }),
    trailer: () => mat(0xd8d0c0, { map: 'metal', photo: 'paint', metal: 0.3, rough: 0.6, tint: 0.3 }), truck: () => mat(0x7a1e14, { map: 'metal', metal: 0.4, rough: 0.55, tint: 0.75 }), logs: () => mat(0xc0a080, { map: 'logs', rough: 0.95, tint: 0 }),
    snowcap: () => mat(0xf0f4ff, { map: 'snow', rough: 0.8, tint: 0 }),
    // City Mode
    ...XSTYLES, // (Mistletoe Lane's houses)
    concrete: () => mat(0x9a968e, { map: 'stone', rough: 0.92, uvm: 1.4, tint: 0 }), shop: () => mat(0x8a7a68, { map: 'tiles', rough: 0.8, tint: 0.2 }), hedge: () => mat(0x2c4a24, { map: 'foliage', rough: 1, tint: 0.4 }),
  };
  const addBox = (key, b, y0, y1, hx = b.hx, hz = b.hz, tile = 2) => {
    const h = y1 - y0;
    if (h <= 0.01) return;
    (groups[key] ||= []).push({ geo: boxGeo(hx * 2, h, hz * 2, tile), matrix: new THREE.Matrix4().makeTranslation(b.x, y0 + h / 2, b.z) });
  };
  if (M.map === 'granny') { yard.outerWall(groups, M, R, lite); if (YARD) { yard.dressing(W, groups, M, R, lite); yard.trees(W, M, R, lite); } furnish(scene, lite); }
  const tileOf = st => st === 'stone' ? 1.15 : st === 'brick' ? 1.6 : 2;
  for (const b of M.boxes) {
    if (b.kind === 'gen' || b.kind === 'switch' || b.kind === 'logpile' || b.kind === 'mesh' || b.kind === 'bldg' || b.kind === 'hide' || b.kind === 'furn' || b.kind === 'grave' || b.style === 'picket') continue; // ('furn', 'picket': xmasworld.js) // (city buildings and hiding spots: cityworld.js) // ('mesh': drawn by the map's own model)
    if (b.kind === 'log') {
      const along = b.hx > b.hz;
      const geo = new THREE.CylinderGeometry(0.45, 0.5, (along ? b.hx : b.hz) * 2, 10);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(b.x, 0.45, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(along ? 0 : Math.PI / 2, 0, along ? Math.PI / 2 : 0)), new THREE.Vector3(1, 1, 1));
      (groups.bark ||= []).push({ geo, matrix: m });
      continue;
    }
    const key = b.kind === 'crate' ? 'wood' : b.kind === 'hay' ? 'hay' : b.kind === 'sill' ? b.style : b.style || 'stone';
    if (b.kind === 'sill') { const ms = key === 'wood' || key === 'boards' ? woodWall : key === 'brick' ? brickWall : key === 'stone' ? stoneWall : null; if (ms) (groups[key] ||= []).push(...ms(b, b.h, R, lite)); else addBox(key, b, 0, b.h, b.hx, b.hz, tileOf(key)); addBox('dark', { x: b.x, z: b.z }, b.h, b.h + 0.07, b.hx + 0.05, b.hz + 0.05); continue; }
    // (2.0: built walls instead of boxes, walls.js)
    const thin = Math.min(b.hx, b.hz) < .5 && b.h > .6, mk = b.kind === 'wall' && thin && (key === 'wood' || key === 'boards') ? woodWall : b.kind === 'wall' && thin && key === 'brick' ? brickWall : (b.kind === 'wall' || b.kind === 'stone') && key === 'stone' && b.h < 5 ? stoneWall : null;
    if (mk) { (groups[key] ||= []).push(...mk(b, b.h, R, lite)); if (LK.snowcaps) addBox('snowcap', { x: b.x, z: b.z }, b.h, b.h + 0.1, b.hx + 0.05, b.hz + 0.05, 2); continue; }
    addBox(key, b, 0, b.h, b.hx, b.hz, b.kind === 'boundary' ? 2.4 : tileOf(key));
    if (b.kind === 'boundary' && !LK.snowcaps && M.map === 'granny') { const ax = b.hx > b.hz, lg = Math.max(b.hx, b.hz), n = Math.round(lg * 2 / 6.5); for (let i = 0; i <= n; i++) { const o = -lg + .4 + (lg * 2 - .8) * i / n, P = { x: b.x + (ax ? o : 0), z: b.z + (ax ? 0 : o) }; addBox(key, P, 0, b.h + .3, ax ? .42 : b.hx + .14, ax ? b.hz + .14 : .42, 2.4); addBox('stone', P, b.h + .3, b.h + .46, ax ? .52 : b.hx + .24, ax ? b.hz + .24 : .52, 1.15); } } // (2.0: piers)
    if (b.kind === 'boundary') { addBox('stone', { x: b.x, z: b.z }, b.h, b.h + 0.25, b.hx + 0.12, b.hz + 0.12); continue; }
    if (LK.snowcaps && (b.kind === 'wall' || b.kind === 'sill' || b.kind === 'logpile' || b.kind === 'stone' || b.kind === 'truck' || b.kind === 'crate')) addBox('snowcap', { x: b.x, z: b.z }, b.h, b.h + 0.12, b.hx + 0.06, b.hz + 0.06, 2);
    if (b.kind === 'wall' && LK.ruins) {
      // ruined, uneven top edge
      const long = Math.max(b.hx, b.hz), ax = b.hx > b.hz;
      const n = Math.floor(long * 1.2);
      for (let i = 0; i < n; i++) {
        if (R() < 0.45) continue;
        const off = (R() - 0.5) * 2 * (long - 0.3), w = 0.25 + R() * 0.5, hh = 0.12 + R() * 0.45;
        addBox(key, { x: b.x + (ax ? off : 0), z: b.z + (ax ? 0 : off) }, b.h, b.h + hh, ax ? w / 2 : b.hx, ax ? b.hz : w / 2, tileOf(key));
      }
      // stone footing along the base
      addBox('stone', { x: b.x, z: b.z }, 0, 0.22, b.hx + 0.05, b.hz + 0.05, 1.15);
    }
  }
  for (const v of M.visual) if (v.type === 'lintel') addBox(v.style, { x: v.x, z: v.z }, v.y0, v.y1, v.hx, v.hz, tileOf(v.style));
  const moss = new THREE.Color(0x3e4a2a), grime = new THREE.Color(0x4a4034);
  for (const key in groups) {
    let material = key === 'bark' ? mat(0x6a5a4a, { map: 'bark', photo: 'deadbark', uvm: [1.6, 3], tint: 0 }) : (styleMat[key] || styleMat.stone)();
    if (!lite && (key === 'wood' || key === 'boards') && M.map !== 'city' && M.map !== 'xmas') material = boards(false).clone();
    if (lite) { const sn = { wood: 'w_wood', boards: 'w_wood', dark: 'w_wood', rail: 'w_wood', brick: 'w_brick', stone: 'w_stone', bark: null }[key]; if (sn) { material.map = scan(sn); material.color.setHex(0xffffff); material.needsUpdate = true; } }
    const geo = mergeGeos(groups[key]);
    if (geo.attributes.color) geo.userData.tone = geo.attributes.color.array.slice();
    if (key !== 'hay' && key !== 'bark') {
      // vertex colors: moss & grime creeping up from the ground, streaks of damp
      const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const streak = 0.5 + 0.5 * Math.sin(x * 2.3 + z * 1.7) * Math.sin(x * 0.7 - z * 1.1);
        c.setRGB(1, 1, 1).lerp(key === 'stone' || key === 'brick' ? moss : grime, (1 - sstep(0, 1.3 + streak * 0.8, y)) * (geo.userData.tone ? 0.5 : 0.75));
        const d = 0.85 + streak * 0.15;
        if (geo.userData.tone) { c.r *= geo.userData.tone[i * 3]; c.g *= geo.userData.tone[i * 3 + 1]; c.b *= geo.userData.tone[i * 3 + 2]; }
        col[i * 3] = c.r * d; col[i * 3 + 1] = c.g * d; col[i * 3 + 2] = c.b * d;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      material.vertexColors = true; material.needsUpdate = true;
    }
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // ---------- trees (instanced): natural pines + twisted dead trees ----------
  const barkM = mat(0x4e4034, { map: 'bark', rough: 1, uvm: [1.9, 9.5], tint: 0.1 });
  if (lite) { barkM.map = scan('w_bark'); barkM.color.setHex(0xb0aaa4); barkM.needsUpdate = true; }
  const ft = tex('foliage');
  const needleM = lite ? new THREE.MeshLambertMaterial({ vertexColors: true, map: ft.map }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: ft.map, normalMap: ft.normalMap });
  const trees = [...M.trees.map(t => ({ ...t, inner: true }))];
  for (let i = 0; i < (M.forest || M.city || YARD ? 0 : q.outer); i++) { // (the forest draws its own; the city has a skyline)
    if (M.map === 'xmas' && i > q.outer * 0.35) break; // (Mistletoe Lane: houses beyond the fence, a few pines far back)
    const side = R.int(0, 3), along = R.range(-HF - 30, HF + 30), out = M.map === 'xmas' ? HF + 24 + R() * 18 : HF + 2.5 + Math.pow(R(), 0.7) * 32;
    const x = side === 0 ? along : side === 1 ? along : side === 2 ? out : -out;
    const z = side === 0 ? out : side === 1 ? -out : along;
    if (M.gates.some(g => Math.abs(x - g.x) < 7 && Math.sign(z) === g.dir && Math.abs(z) < HF + 14)) continue;
    trees.push({ x, z, s: R.range(0.8, 1.4), h: R.range(8, 14), rot: R.range(0, 6.28), r: 0.4 });
  }
  const inst = (geo, material, list, scaleFn, shadow = true) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, material, list.length);
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach((t, i) => { const s = scaleFn(t); e.set((R() - 0.5) * 0.08, t.rot, (R() - 0.5) * 0.08); qq.setFromEuler(e); m.compose(new THREE.Vector3(t.x, t.y || 0, t.z), qq, s); im.setMatrixAt(i, m); });
    im.castShadow = shadow; im.receiveShadow = true;
    scene.add(im);
    return im;
  };
  const deadTree = treeGeos('dead');
  const pines = [[], [], []], deads = [];
  trees.forEach((t, i) => { const h = (((i * 7 + Math.floor(t.x * 13 + t.z * 7)) % 10) + 10) % 10; if (h < 7) pines[h % 3].push(t); else deads.push(t); });
  const pineScale = t => { const k = t.h / 10.5; const w = Math.max(k, t.r / 0.3) * (0.9 + (t.s - 1) * 0.3); return new THREE.Vector3(w, k * 1.05, w); };
  if (LK.trees === 'cypress') {
    const cg = cypressGeos(), all = [...pines.flat(), ...deads];
    const cyS = t => { const k = t.h / 11; const w = Math.max(k * 0.95, t.r / 0.5); return new THREE.Vector3(w, k, w); };
    inst(cg.trunk, mat(0x5a5246, { map: 'bark', rough: 1 }), all, cyS); inst(cg.leaves, needleM, all, cyS);
    inst(cg.moss, new THREE.MeshLambertMaterial({ color: 0x4a5640, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false }), all, cyS, false);
  } else if (LK.trees === 'dead') {
    inst(deadTree.trunk, barkM, [...pines.flat(), ...deads], t => { const k = t.h / 8; const w = Math.max(k * 0.9, t.r / 0.32); return new THREE.Vector3(w, k, w); });
  } else {
    if (!lite && realistic()) {
      // realistic: real-looking fir fronds instead of stacked cones
      const frondM = new THREE.MeshStandardMaterial({ map: tex('needles').map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, color: LK.trees === 'snowpine' ? 0xbcc4b8 : 0x9aa48a });
      frondM.envMapIntensity = 0.3;
      const pScale = t => { const k = t.h / 10.8; const w = Math.max(k, t.r / 0.32) * (0.9 + (t.s - 1) * 0.3); return new THREE.Vector3(w, k * 1.05, w); };
      pines.forEach((list, v) => { const g = pineCards(v + 3, LK.trees === 'snowpine'); inst(g.trunk, barkM, list, pScale); inst(g.leaves, frondM, list, pScale); });
    } else { // 1.9.0: phones get the same trees with a tenth of the cards (they had paper cones, which also cost more)
      const frondM = new THREE.MeshLambertMaterial({ map: tex('needles').map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, color: new THREE.Color(1.9, 1.9, 1.9) });
      pines.forEach((list, v) => { const g = pineCards(v + 3, LK.trees === 'snowpine', true); const sc = t => { const k = t.h / 10.8, w = Math.max(k, t.r / 0.32) * (0.9 + (t.s - 1) * 0.3); return new THREE.Vector3(w, k * 1.05, w); }; inst(g.trunk, barkM, list, sc); inst(g.leaves, frondM, list, sc); });
    }
    inst(deadTree.trunk, barkM, deads, t => { const k = t.h / 8; const w = Math.max(k * 0.9, t.r / 0.32); return new THREE.Vector3(w, k, w); });
  }

  // ---------- rocks, pebbles, bushes, fallen logs ----------
  const rockM = mat(0xc4bdb2, { map: 'rock', rough: 0.95, photo: false }).clone(); if (lite) { rockM.map = null; rockM.color.setHex(0x5c5a58); } if (LK.winter || LK.snowcaps) snowTop(rockM); // (1.9.0: the mossy scan turned them turquoise at night)
  for (let v = 0; v < 3; v++) {
    const list = M.rocks.filter((_, i) => i % 3 === v);
    if (propsReady() && !LK.winter && !LK.snowcaps) { const bg = propGeo('boulder').clone(); bg.translate(-.08, 0, -.02); bg.scale(.84, 1.05, 1.25); bg.rotateY(v * 2.1); inst(bg, propMat('boulder'), list, t => new THREE.Vector3(t.r * 1.05, Math.max(.6, t.h * 1.05), t.r * 1.05)); continue; } // (2.0: scanned)
    inst(rockGeo(v + 1), rockM, list, t => new THREE.Vector3(t.r * 1.15, Math.max(0.5, t.h * 0.75), t.r * 1.15));
  }
  const blocked = (x, z, pad) => {
    for (const b of M.boxes) if (Math.abs(x - b.x) < b.hx + pad && Math.abs(z - b.z) < b.hz + pad) return true;
    for (const c of M.circles) if (c.kind !== 'tree' && Math.hypot(x - c.x, z - c.z) < c.r + pad) return true;
    return false;
  };
  const scatter = (n, pad, inside = true) => {
    const out = [];
    for (let i = 0; i < n * 4 && out.length < n; i++) {
      const x = inside ? R.range(-HF + 1, HF - 1) : R.range(-HF - 20, HF + 20), z = inside ? R.range(-HF + 1, HF - 1) : R.range(-HF - 20, HF + 20);
      if (inside && (blocked(x, z, pad) || (M.isIndoors && M.isIndoors(x, z)))) continue;
      if (!inside && Math.abs(x) < HF + 1 && Math.abs(z) < HF + 1) continue;
      let pd = 99; for (const [ax, az, bx, bz] of paths) pd = Math.min(pd, segDist(x, z, ax, az, bx, bz));
      if (pd < 1.6) continue;
      out.push({ x, z, rot: R() * 6.28, s: R.range(0.6, 1.4) });
    }
    return out;
  };
  const nBush = Math.round((quality === 'potato' ? 0 : quality === 'low' ? 60 : quality === 'medium' ? 160 : 260) * LK.bushes);
  if (nBush && !YARD) {
    const list = scatter(nBush, 0.9), outer = scatter(Math.floor(nBush * 0.6), 0, false);
    if (!LK.winter && LK.trees !== 'snowpine') { // (2.0: scanned shrubs, three crossed cards each)
      const pg = new THREE.PlaneGeometry(1.9, 1.9); pg.translate(0, .93, 0); const bg = mergeGeos([0, 1.05, 2.1].map(a => ({ geo: pg, matrix: new THREE.Matrix4().makeRotationY(a) }))), bn = bg.attributes.normal; for (let i = 0; i < bn.count; i++) bn.setXYZ(i, 0, .92, .38);
      const bm = lite ? new THREE.MeshLambertMaterial({ map: scan('g_bush'), alphaTest: .4, side: THREE.DoubleSide, color: 0xb4b2a4 }) : new THREE.MeshStandardMaterial({ map: scan('g_bush'), alphaTest: .34, side: THREE.DoubleSide, color: 0xa8a698, roughness: .95, envMapIntensity: .2 }); bothLit(bm);
      inst(bg, bm, list, t => new THREE.Vector3(t.s * .8, t.s * (.55 + (Math.abs(t.x * 7.3) % 1) * .35), t.s * .8), false); inst(bg, bm, outer, t => new THREE.Vector3(t.s * 1.3, t.s * 1.1, t.s * 1.3), false);
    } else {
    const nt = tex('needles').map, bw = !!LK.winter || LK.trees === 'snowpine', bushM = lite ? new THREE.MeshLambertMaterial({ map: nt, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, color: new THREE.Color(2.2, 2.2, 2.2) }) : new THREE.MeshStandardMaterial({ map: nt, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95 }); bushM.envMapIntensity = 0.3;
    const deadBushM = bushM;
    inst(bushGeo(1, bw), bushM, list.filter((_, i) => i % 3 !== 0), t => new THREE.Vector3(t.s, t.s * 0.8, t.s), false);
    inst(bushGeo(2, bw, true), deadBushM, list.filter((_, i) => i % 3 === 0), t => new THREE.Vector3(t.s * 0.8, t.s * 0.6, t.s * 0.8), false);
    inst(bushGeo(3, bw), bushM, outer, t => new THREE.Vector3(t.s * 1.4, t.s * 1.1, t.s * 1.4), false);
    }
    const pebbles = scatter(nBush * 2, 0.3).map(t => ({ ...t, s: R.range(0.08, 0.22) }));
    inst(rockGeo(5), rockM, pebbles, t => new THREE.Vector3(t.s, t.s * 0.7, t.s), false);
    const logs = scatter(Math.floor(nBush / 20), 2).map(t => ({ ...t, y: 0.18 }));
    const logGeo = new THREE.CylinderGeometry(0.2, 0.26, 3.2, 9); logGeo.rotateZ(Math.PI / 2);
    inst(logGeo, mat(0x4a3a2c, { map: 'bark' }), logs, t => new THREE.Vector3(t.s, 1, 1));
  }

  // ---------- grass ----------
  if (YARD) yard.grass(W, M, W.plan, R, q, quality);
  else if (q.grass && LK.grass > 0) {
    const gq = [];
    const real = !lite && realistic();
    // (2.0: dead grass from a scan, both on phones and computers)
    const plane = real ? new THREE.PlaneGeometry(0.72, 0.56, 1, 2) : new THREE.PlaneGeometry(0.72, 0.56); plane.translate(0, 0.27, 0);
    for (const ry of real ? [0, Math.PI / 3, Math.PI * 2 / 3] : [0, Math.PI / 2]) gq.push({ geo: plane, matrix: new THREE.Matrix4().makeRotationY(ry) });
    const ggeo = mergeGeos(gq);
    let gm;
    if (real) {
      // lit like the ground it grows from (normals up, so no black back faces), swaying in the wind
      const n = ggeo.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
      gm = new THREE.MeshStandardMaterial({ map: scan('g_grass'), alphaTest: 0.34, side: THREE.DoubleSide, color: 0xb8b4a4, roughness: 0.95 });
      gm.alphaToCoverage = !!q.msaa; // (soft blade edges with anti-aliasing)
      gm.envMapIntensity = 0.25;
      const T = W.grassT = { value: 0 };
      gm.onBeforeCompile = sh => {
        sh.uniforms.gT = T;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float gT;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            #ifdef USE_INSTANCING
            vec3 gw = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            #else
            vec3 gw = vec3(0.0);
            #endif
            float sway = sin(gT * 1.7 + gw.x * 0.35 + gw.z * 0.27) * 0.6 + sin(gT * 3.1 + gw.x * 1.3) * 0.25;
            transformed.x += sway * 0.09 * position.y * position.y * 3.0;
            transformed.z += sway * 0.05 * position.y * position.y * 3.0;`);
      };
    } else { const n = ggeo.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); gm = new THREE.MeshLambertMaterial({ map: scan('g_grass'), alphaTest: 0.4, side: THREE.DoubleSide, color: 0x9aa098 }); }
    bothLit(gm);
    const list = [];
    const nGrass = q.grass * LK.grass * (real ? 1.15 : 1);
    for (let i = 0; i < nGrass * 3 && list.length < nGrass; i++) {
      const x = R.range(-HF - 8, HF + 8), z = R.range(-HF - 8, HF + 8);
      let bad = false;
      for (const b of M.boxes) if (Math.abs(x - b.x) < b.hx + 0.2 && Math.abs(z - b.z) < b.hz + 0.2) { bad = true; break; }
      if (bad || (M.isIndoors && M.isIndoors(x, z))) continue;
      let pd = 99; for (const [ax, az, bx, bz] of paths) pd = Math.min(pd, segDist(x, z, ax, az, bx, bz));
      if (pd < 1.3 && R() < 0.85) continue;
      list.push({ x, z, rot: R() * 6.28, s: R.range(0.65, 1.25) });
    }
    // 1.6.0: a 4x4 grid of instanced meshes (each one is skipped when it's off screen) instead of one mesh for the whole map
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), CH = 4, span = (HF + 8) * 2 / CH;
    const cells = Array.from({ length: CH * CH }, () => []);
    for (const t of list) cells[Math.min(CH - 1, Math.max(0, Math.floor((t.x + HF + 8) / span))) * CH + Math.min(CH - 1, Math.max(0, Math.floor((t.z + HF + 8) / span)))].push(t);
    for (const cl of cells) {
      if (!cl.length) continue;
      const im = new THREE.InstancedMesh(ggeo, gm, cl.length);
      cl.forEach((t, i) => { e.set(0, t.rot, 0); qq.setFromEuler(e); m.compose(new THREE.Vector3(t.x, 0, t.z), qq, new THREE.Vector3(t.s, t.s * R.range(0.75, 1.25), t.s)); im.setMatrixAt(i, m); im.setColorAt(i, real ? new THREE.Color().setHSL(0.11 + R() * 0.07, 0.08 + R() * 0.12, 0.42 + R() * 0.26) : new THREE.Color().setHSL(0.11 + R() * 0.07, 0.08 + R() * 0.1, 0.36 + R() * 0.3)); });
      im.computeBoundingSphere(); im.receiveShadow = true; im.name = 'grass';
      scene.add(im);
    }
  }

  // ---------- lamp posts with pools of warm light ----------
  const lampSpots = [];
  for (const g of M.gens) for (let k = 0; k < 6 && lampSpots.length < M.gens.length * 2; k++) {
    const a = R() * 6.28, r = 3.2 + R() * 2;
    const x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r;
    if (!blocked(x, z, 0.6) && !(M.isIndoors && M.isIndoors(x, z)) && !M.circles.some(c => Math.hypot(x - c.x, z - c.z) < c.r + 0.6)) { lampSpots.push({ x, z }); break; }
  }
  for (const gt2 of M.gates) lampSpots.push({ x: gt2.sx - 2.2, z: gt2.sz - gt2.dir * 1.5 });
  const postM = mat(0x2a2622, { map: 'metal', metal: 0.5, rough: 0.6 });
  const poolTex = tex('glow').map;
  for (const L of lampSpots) {
    const g = new THREE.Group(); g.position.set(L.x, 0, L.z); g.rotation.y = R() * 6.28;
    const sl = propsReady() && prop('lamp'), LX = sl ? 0 : 0.66, LY = sl ? 3.27 : 3.16; if (sl) g.add(sl); // (2.0: a scanned iron street lamp)
    // 1.6.0: an old cast-iron street lamp: stepped base, tapered post with collars, a scrolled bracket and a glass lantern
    const pm = (geo, x, y, z, rx = 0, ry = 0, rz = 0, m = postM) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; g.add(o); return o; };
    if (!sl) {
    pm(new THREE.CylinderGeometry(0.2, 0.26, 0.22, 10), 0, 0.11, 0); pm(new THREE.CylinderGeometry(0.13, 0.18, 0.3, 10), 0, 0.37, 0);
    pm(new THREE.CylinderGeometry(0.055, 0.085, 2.9, 10), 0, 1.95, 0);
    for (const y of [0.55, 1.6, 3.35]) pm(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), 0, y, 0);
    pm(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6), 0.34, 3.32, 0, 0, 0, Math.PI / 2);
    pm(new THREE.TorusGeometry(0.16, 0.02, 6, 12, Math.PI), 0.2, 3.18, 0, 0, 0, Math.PI);
    // lantern: a cap, four glass panes round the bulb, a base plate
    pm(new THREE.ConeGeometry(0.2, 0.16, 4, 1), 0.66, 3.4, 0, 0, Math.PI / 4, 0); pm(new THREE.SphereGeometry(0.035, 8, 6), 0.66, 3.5, 0);
    pm(new THREE.BoxGeometry(0.26, 0.03, 0.26), 0.66, 3.03, 0); }
    const glassM = new THREE.MeshStandardMaterial({ color: 0xffe8b0, emissive: LK.lamp, emissiveIntensity: 0.6, transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false });
    if (sl) g.add(new THREE.Mesh(propGeo('lamp', 'glass'), glassM)); else for (let k = 0; k < 4; k++) { const a2 = k * Math.PI / 2; const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.28), glassM); pane.position.set(0.66 + Math.sin(a2) * 0.12, 3.18, Math.cos(a2) * 0.12); pane.rotation.y = a2; g.add(pane); }
    if (!sl) for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) pm(new THREE.BoxGeometry(0.018, 0.3, 0.018), 0.66 + dx * 0.12, 3.18, dz * 0.12);
    const bulbM = new THREE.MeshStandardMaterial({ color: 0x332a1a, emissive: LK.lamp, emissiveIntensity: 3 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), bulbM); bulb.position.set(LX, LY, 0); g.add(bulb);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.2, 24), new THREE.MeshBasicMaterial({ map: poolTex, color: LK.lamp, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(LX, 0.04, 0); g.add(pool);
    if (!lite && GFXO.beams !== false) { const beam = new THREE.Mesh(BEAM_GEO(), lampBeamMat()); beam.position.set(LX, LY - .11, 0); beam.renderOrder = 3; g.add(beam); } // (1.6.0: light falling through the mist)
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: poolTex, color: 0xffc070, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(1.1); glow.position.set(LX, LY, 0); g.add(glow);
    let light = null;
    if (W.lamps.length < 10) { light = new THREE.PointLight(LK.lamp, 7, 11, 1.6); light.position.set(LX + (sl ? .45 : 0), 3.0, 0); g.add(light); } // (1.6.0: every quality: the light pool decides which ones are real)
    scene.add(g);
    W.lamps.push({ bulbM, pool, glow, light, ph: R() * 10 });
  }

  buildThemeExtras(W, M, quality, R);
  // a map with its own scenery model (Granny's House)
  // (2.0: rebuilt with scanned surfaces and baked light, house.js; the old model only if that isn't there)
  if (M.glbScene) { const o = makeHouse(M.glbScene.replace('_map', '_house'), lite) || cloneScene(M.glbScene, lite); if (o) { scene.add(o); W.glb = o; } }
  if (M.forest) buildForest(W, M, lite);
  if (M.city) buildCity(W, M, quality);
  addInteractables(W, M);
  // ---------- rolling ground fog: layered planes with scrolling noise ----------
  const nf = GFXO.fog != null ? +GFXO.fog : quality === 'potato' ? 0 : quality === 'low' ? 1 : 2;
  for (let i = 0; i < nf; i++) {
    const t = tex('fogtile').map.clone(); t.needsUpdate = true; t.repeat.set(5 + i, 5 + i);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshBasicMaterial({ map: t, color: LK.groundFog, transparent: true, opacity: (0.05 - i * 0.015) * LK.groundFogK, depthWrite: false }));
    plane.rotation.x = -Math.PI / 2; plane.position.y = 0.3 + i * 0.5; plane.renderOrder = 2;
    scene.add(plane); W.fogLayers.push({ t, v: 0.004 + i * 0.002, d: i % 2 ? 1 : -1 });
  }
  // 1.6.0 (performance): fuse each prop's static parts into one mesh per material (generators, lamps, hooks, gates, pallets,
  // the house model...): ~1,400 draw calls a frame became a few hundred
  { const keep = collectRefs(W); keep.delete(scene); let n = 0;
    for (const o of [...scene.children]) if (o !== W.sky && !o.isLight && (o.isGroup || o.type === 'Object3D' || o.isScene)) { try { n += mergeStatic(o, keep); } catch (e) { console.warn('merge', e); } }
    W.merged = n; trimShadows(scene); }
  poolLights(W, quality);
  return W;
}

// generators, cages, barricades and exit gates (shared by every map)
export function addInteractables(W, M) {
  const scene = W.scene;
  // ---------- generators ----------
  for (const g of M.gens) {
    const o = makeGenerator();
    o.position.set(g.x, 0, g.z); o.rotation.y = g.rot;
    scene.add(o);
    const light = new THREE.PointLight(0xffb060, 0, 16, 1.6);
    light.position.set(g.x, 2.1, g.z);
    scene.add(light);
    W.gens.push(o); W.genLights.push(light);
  }
  // ---------- cages ----------
  for (const c of M.cages) { const o = makeCage(); o.position.set(c.x, 0, c.z); scene.add(o); W.cages.push(o); }
  // ---------- barricades ----------
  for (const b of M.bars) {
    const o = makeBarricade(b.half);
    const lat = b.lean;
    if (b.axis === 'z') { o.position.set(b.x - lat * (b.half + 0.05), 0, b.z); o.rotation.y = lat > 0 ? 0 : Math.PI; }
    else { o.position.set(b.x, 0, b.z - lat * (b.half + 0.05)); o.rotation.y = lat > 0 ? -Math.PI / 2 : Math.PI / 2; }
    o.userData.state = 0; o.userData.f = 1;
    scene.add(o); W.bars.push(o);
  }
  // ---------- gates ----------
  for (const g of M.gates) {
    const o = makeGate(); o.position.set(g.x, 0, g.z); scene.add(o); W.gates.push(o);
    const s = makeSwitch(); s.position.set(g.sx, 0, g.sz); s.rotation.y = g.dir > 0 ? Math.PI : 0; scene.add(s); W.switches.push(s);
    const l = new THREE.PointLight(0xff3020, 0, 22, 1.4); l.position.set(g.x, 4.5, g.z - g.dir * 1.5); scene.add(l); W.gateLights.push(l);
    // exit corridor glow
    const exitL = new THREE.PointLight(0xdfe8ff, 0, 18, 1.2); exitL.position.set(g.x, 3, g.z + g.dir * 7); scene.add(exitL); W.gateLights.push(exitL);
  }
}

// per-frame updates for props, driven by state
// 1.6.0: the moon sits low (~28 degrees) instead of nearly overhead: long shadows and modelled light instead of a flat wash
const MOON_OFF = new THREE.Vector3(56, 32, 24);
export function updateWorld(W, M, S, t, dt, follow) {
  if (W.grassT) W.grassT.value = t;
  if (follow) updateLightPool(W, _v.set(follow.x, 2, follow.z), dt);
  if (follow) {
    W.fill.position.set(follow.x, 3.2, follow.z);
    W.moon.target.position.set(follow.x, 0, follow.z);
    W.moon.position.set(follow.x + MOON_OFF.x, MOON_OFF.y, follow.z + MOON_OFF.z);
    W.sky.position.set(follow.x, 0, follow.z);
  }
  if (W.indoor) updateMeatLights(W, follow, t);
  for (const f of W.fogLayers) { f.t.offset.x += f.v * dt * f.d; f.t.offset.y += f.v * 0.6 * dt; }
  if (W.clouds) W.clouds.offset.x += dt * 0.0015;
  updateThemeFx(W, t, dt, follow);
  const dk = W.darkK || 0;
  if (!W.indoor) for (const L of W.lamps) {
    const fl = (Math.sin(t * 13 + L.ph) > 0.97 ? 0.3 : 1) * (1 - dk);
    L.bulbM.emissiveIntensity = 3 * fl; L.pool.material.opacity = (L.op || 0.13) * fl; L.glow.material.opacity = 0.55 * fl;
    if (L.light) L.light.intensity = 7 * fl;
  }
  if (!S) return;
  for (let i = 0; i < M.gens.length; i++) {
    const o = W.gens[i].userData, gs = S.gens[i];
    // 1.5.1 (WolfSpider): the pistons keep pumping once a generator has any progress, faster the further along it is,
    // so the killer can read it at a glance (each piston keeps its own phase so the speed can change smoothly)
    const running = gs.p > 0.005 || gs.done;
    const ud = W.gens[i].userData; ud.ph = (ud.ph || 0) + dt * (gs.done ? 18 : running ? 3 + gs.p * 15 : 0);
    o.pistons.forEach((p, k) => { p.position.y = 1.02 + (running ? Math.sin(ud.ph + k * 1.6) * 0.05 * (gs.n > 0 || gs.done ? 1 : 0.7) : 0); });
    const lit = gs.done ? 3 : Math.floor(gs.p * 3 + 0.0001);
    o.bulbs.forEach((b, k) => { b.material.emissiveIntensity = (k < lit ? (gs.done ? 3.5 : 1.6 + Math.sin(t * 30 + k) * 0.6) : 0) * (1 - (W.darkK || 0) * 0.95); });
    const L = W.genLights[i];
    const dk = W.darkK || 0;
    const target = (gs.done ? 9 : gs.n > 0 ? 2.2 + Math.random() * 0.9 * gs.p : 0.5 + gs.p) * (1 - dk * 0.95);
    L.intensity += (target - L.intensity) * Math.min(1, dt * 6);
    W.gens[i].position.x = M.gens[i].x + (gs.n > 0 ? (Math.random() - 0.5) * 0.008 : 0);
  }
  for (let i = 0; i < M.cages.length; i++) {
    const u = W.cages[i].userData, who = S.cages[i];
    u.ring.material.emissiveIntensity = who != null ? 0.5 + Math.sin(t * 4) * 0.25 : 0;
    // the Entity's legs rise in the struggle phase and plunge when it claims someone
    const hp = who != null ? S.players.find(p => p.id === who) : null;
    const want = hp && hp.stage >= 2 ? 1 : 0;
    if (u.claimT != null) { u.claimT += dt; if (u.claimT > 2.2) u.claimT = null; }
    const target = u.claimT != null ? 1 : want;
    u.legF += (target - u.legF) * Math.min(1, dt * (target ? 1.5 : 3));
    if (u.legF > 0.005 || u.legs[0].base.visible) poseHookLegs(W.cages[i], u.legF, t, u.claimT != null ? Math.min(1, u.claimT * 3) : 0);
    if (S.cageBroken[i] && !u.broken) { u.broken = true; u.claimT = 0; } // the Entity takes them, and the hook with them
    if (u.broken && u.claimT == null && !u.bent) { u.bent = true; W.cages[i].rotation.z = 0.12; W.cages[i].rotation.x = -0.08; W.cages[i].position.y = -0.25; }
  }
  for (let i = 0; i < M.bars.length; i++) {
    const o = W.bars[i], st = S.bars[i];
    if (st === 2) { o.visible = false; continue; }
    o.visible = true;
    const target = st === 1 ? 0 : 1;
    o.userData.f += (target - o.userData.f) * Math.min(1, dt * (st === 1 ? 14 : 4));
    const f = o.userData.f;
    o.rotation.z = f * (Math.PI / 2 - 0.12);
    o.userData.lean.rotation.x = st === 1 ? 0.32 * (1 - f) : 0.1;
  }
  for (let i = 0; i < M.gates.length; i++) {
    const gs = S.gates[i], u = W.gates[i].userData, su = W.switches[i].userData;
    const openF = gs.open ? 1 : 0;
    u.doors[0].position.x += (-openF * 2.2 - u.doors[0].position.x) * Math.min(1, dt * 1.2);
    u.doors[1].position.x += (openF * 2.2 - u.doors[1].position.x) * Math.min(1, dt * 1.2);
    const lit = gs.open ? 3 : Math.floor(gs.p * 3);
    u.lights.forEach((l, k) => { l.material.emissive.setHex(gs.open ? 0x30ff60 : 0xff2020); l.material.emissiveIntensity = S.gatesPowered ? (k < lit || gs.open ? 4 : 0.6) : 0; });
    su.lights.forEach((l, k) => { l.material.emissiveIntensity = S.gatesPowered && (k < lit) ? 4 : S.gatesPowered ? 0.4 : 0; });
    su.lever.rotation.z = -gs.p * 1.2;
    W.gateLights[i * 2].intensity = S.gatesPowered ? (gs.open ? 3 : 5) : 0;
    W.gateLights[i * 2].color.setHex(gs.open ? 0x50ff80 : 0xff3020);
    W.gateLights[i * 2 + 1].intensity = gs.open ? 14 : 0;
  }
}

export function pointBlocked(M, x, y, z) {
  if (y < 0.05) return true;
  if (M.ceiling && y > M.ceiling - 0.3) return true;
  const bucket = M.hash.get(Math.floor((x + (M.half || HALF) + 12) / 8) * 1000 + Math.floor((z + (M.half || HALF) + 12) / 8));
  if (!bucket) return false;
  for (const o of bucket) {
    if (o.r !== undefined) { if (o.kind !== 'cage' && y < o.h && Math.hypot(x - o.x, z - o.z) < o.r + 0.15) return true; }
    else if (y < o.h + 0.1 && Math.abs(x - o.x) < o.hx + 0.15 && Math.abs(z - o.z) < o.hz + 0.15) return true;
  }
  return false;
}
export { barBox };

// 1.6.0: a small pool of real point lights shared by every lamp, generator and gate light. Each of those used to be a real
// light, so every lit pixel looped over ~20 lights (most of them switched off, which costs just as much): the main reason
// the game ran slowly even on fast graphics cards. The sources stay as plain objects that the code updates as before; the
// pool (a fixed number, so shaders never recompile) is handed to the strongest ones near the camera, fading in and out.
const POOL_N = { potato: 1, low: 2, medium: 4, high: 6 };
export function poolLights(W, quality) {
  const N = GFXO.lights != null ? +GFXO.lights : POOL_N[quality] ?? 4, scene = W.scene, virt = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => { if (o.isPointLight && !o.userData.keep) virt.push(o); });
  for (const L of virt) { const wp = L.getWorldPosition(new THREE.Vector3()); L.parent.remove(L); L.position.copy(wp); L.userData.virtual = true; }
  W.vLights = virt; W.pool = []; W.poolT = 0;
  for (let i = 0; i < N; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 1.5); l.userData.keep = true; scene.add(l); W.pool.push({ l, src: null, k: 0 }); }
}
const _v = new THREE.Vector3();
export function updateLightPool(W, cam, dt) {
  if (!W.pool || !W.vLights) return;
  W.poolT -= dt;
  if (W.poolT <= 0) {
    W.poolT = 0.2;
    // the sources worth lighting: lit, and their light reaches toward the camera
    const live = [];
    for (const L of W.vLights) {
      if (!(L.intensity > 0.02)) continue;
      const d = L.position.distanceTo(cam), reach = (L.distance || 15) + 12;
      if (d > reach * 2.2) continue;
      live.push([L.intensity * Math.max(1, L.distance || 10) / (1 + d * d * 0.02), L]);
    }
    live.sort((a, b) => b[0] - a[0]);
    const want = new Set(live.slice(0, W.pool.length).map(x => x[1]));
    for (const P of W.pool) if (P.src && !want.has(P.src)) P.src = null, P.out = true;
    for (const L of want) if (!W.pool.some(P => P.src === L)) { const P = W.pool.find(P => !P.src && !(P.k > 0.02)) || W.pool.find(P => !P.src); if (P) { P.src = L; P.out = false; } }
  }
  for (const P of W.pool) {
    const L = P.src;
    P.k = Math.max(0, Math.min(1, P.k + (L ? dt * 4 : -dt * 4)));
    if (L) { P.l.position.copy(L.position); P.l.color.copy(L.color); P.l.distance = L.distance; P.l.decay = L.decay; P.l.intensity = W.benchOff ? 0 : L.intensity * P.k; }
    else P.l.intensity *= P.k > 0 ? 0.8 : 0;
  }
}
