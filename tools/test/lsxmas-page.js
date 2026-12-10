// 1.8.0: art for the Christmas loading screens (1920x1080), like the GTA ones (lsart-page.js): each character rendered sharp
// in-engine with a cold moon rim and warm window light, ink-outlined, over a painted snowy night (xmas-common.js), snow in front.
//   FRAMES=11 OUTDIR=/tmp/lsx PAGE=lsxmas-page.js node render-devlog.mjs     (then: python3 lsart.py /tmp/lsx public/img/lsx)
import * as THREE from 'three';
import { makeKiller, makeSurvivor, animate } from './js/models.js';
import { SURVIVORS } from './js/config.js';
import { loadGranny, loadGrandpa, loadSlendrina, loadNosferatu, loadAngeline, loadFather } from './js/grannyGlb.js';
import { backdrop, snowfall, loadImg, logoRow, trophy, candy } from './__xmas-common.js';

const W = 1920, H = 1080, SS = 1.5;
let R, sc, cam, ground, logo, dbd;
const A = {};
const SHOTS = [
  { id: 'granny', st: { anim: 'idle', speed: 0, aim: true }, frames: 18, yaw: 0.55, cam: [0.15, 0.6, 3.5], at: [-0.8, 1.2, 0], scene: 'house' },
  { id: 'grandpa', st: { anim: 'idle', speed: 0, aim: true }, frames: 40, yaw: -0.35, cam: [-0.2, 0.7, 3.0], at: [0.75, 1.15, 0], scene: 'tree' },
  { id: 'slendrina', st: { anim: 'idle', speed: 0, gaze: true }, frames: 40, yaw: 0.35, cam: [0.2, 0.7, 2.9], at: [-0.7, 1.15, 0], scene: 'graves' },
  { id: 'nosferatu', st: { anim: 'idle', speed: 0 }, frames: 40, yaw: -0.45, cam: [-0.3, 0.75, 3.9], at: [0.95, 1.15, 0], scene: 'woods' },
  // 4: the Game Jolt thumbnail (Christmas): Granny on the right, the logos on the left
  { id: 'granny', st: { anim: 'idle', speed: 0, aim: true }, frames: 18, yaw: -0.15, cam: [-0.35, 0.65, 3.3], at: [-1.15, 1.2, 0], scene: 'open', thumb: true },
  // 5-10 (1.6.0): every other character gets its own loading screen
  { id: 'angeline', st: { anim: 'idle', speed: 0, aim: true }, frames: 40, yaw: 0.3, cam: [0.1, 0.8, 3.6], at: [-0.85, 1.25, 0], scene: 'lake' },
  { id: 'father', st: { anim: 'idle', speed: 0, aim: true }, frames: 40, yaw: -0.4, cam: [-0.4, 0.9, 6.6], at: [1.3, 1.75, 0], scene: 'graves' },
  { surv: 'mara', st: { anim: 'run', speed: 5 }, frames: 9, yaw: 0.7, cam: [0.1, 0.6, 3.5], at: [-0.8, 0.95, 0], scene: 'house' },
  { surv: 'eli', st: { anim: 'run', speed: 5 }, frames: 15, yaw: -0.6, cam: [-0.1, 0.6, 3.5], at: [0.8, 0.95, 0], scene: 'woods' },
  { surv: 'june', st: { anim: 'run', speed: 5 }, frames: 14, yaw: -0.65, cam: [-0.1, 0.6, 3.5], at: [0.8, 0.95, 0], scene: 'lake' },
  { surv: 'tomas', st: { anim: 'crouchwalk', speed: 1.5 }, frames: 20, yaw: 0.55, cam: [0.1, 0.5, 3.2], at: [-0.8, 0.75, 0], scene: 'tree' },
];
window.setup = async () => {
  await Promise.all([loadGranny(), loadGrandpa(), loadSlendrina(), loadNosferatu(), loadAngeline(), loadFather()]);
  sc = new THREE.Scene();
  for (const s of SHOTS) { const key = s.id || s.surv; if (A[key]) continue; const r = s.surv ? makeSurvivor(SURVIVORS[s.surv]) : makeKiller(s.id, {}); r.root.visible = false; r.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } }); sc.add(r.root); A[key] = r; }
  ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.4, color: 0x0a1430 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
  // winter night: cold sky fill, a strong blue-white moon rim from behind, warm window/firelight key from the front
  sc.add(new THREE.HemisphereLight(0x9ab4ff, 0x2a3450, 1.35));
  const moonL = new THREE.DirectionalLight(0xbcd4ff, 4.0); moonL.position.set(-4, 3.4, -5); moonL.castShadow = true; moonL.shadow.mapSize.set(2048, 2048);
  Object.assign(moonL.shadow.camera, { left: -4, right: 4, top: 4, bottom: -2, near: 0.5, far: 20 }); sc.add(moonL);
  const rim = new THREE.DirectionalLight(0x8fb8ff, 3.0); rim.position.set(5, 2.5, -3); sc.add(rim);
  const key = new THREE.DirectionalLight(0xffc890, 1.9); key.position.set(1.5, 2.2, 4); sc.add(key);
  const red = new THREE.DirectionalLight(0xff5040, 0.5); red.position.set(-3, 0.5, 2); sc.add(red);
  [logo, dbd] = await Promise.all([loadImg('img/granny-logo.png'), loadImg('img/dbd-logo.png')]);
  await document.fonts.load('100px "Bebas Neue"'); await document.fonts.load('100px "IM Fell English SC"');
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(W * SS, H * SS); R.setClearColor(0x000000, 0);
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.3; R.outputColorSpace = THREE.SRGBColorSpace;
  cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 100);
  return true;
};
function inked(x, img) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const y = c.getContext('2d');
  y.drawImage(img, 0, 0, W, H);
  const ink = document.createElement('canvas'); ink.width = W; ink.height = H; const z = ink.getContext('2d');
  z.drawImage(c, 0, 0); z.globalCompositeOperation = 'source-in'; z.fillStyle = '#050a18'; z.fillRect(0, 0, W, H);
  for (let a = 0; a < 16; a++) { const r = 4.5; x.drawImage(ink, Math.cos(a / 16 * 6.283) * r, Math.sin(a / 16 * 6.283) * r); }
  x.save(); x.filter = 'saturate(1.15) contrast(1.1)'; x.drawImage(c, 0, 0); x.restore();
}
window.frame = (i) => {
  const s = SHOTS[i % SHOTS.length];
  for (const k in A) A[k].root.visible = false;
  const r = A[s.id || s.surv]; r.root.visible = true; r.root.position.set(0, 0, 0); r.root.rotation.y = s.yaw;
  for (let k = 0; k < s.frames; k++) animate(r, s.st, 1 / 30);
  cam.position.set(...s.cam); cam.lookAt(...s.at); cam.updateProjectionMatrix();
  R.render(sc, cam);
  const side = s.at[0] < 0 ? 'r' : 'l';
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  backdrop(x, W, H, s.scene, side);
  snowfall(x, W, H, 420, 100 + i, { min: 0.8, max: 2.2, alpha: 0.7 });
  inked(x, R.domElement);
  snowfall(x, W, H, 160, 200 + i, { min: 2.5, max: 5, alpha: 0.85 });
  snowfall(x, W, H, 26, 300 + i, { min: 8, max: 16, alpha: 0.5, blur: 4 });
  if (s.thumb) { // the Game Jolt thumbnail (Christmas): Granny on the right, logos + the Tournament on the left
    const g = x.createLinearGradient(0, 0, W * 0.62, 0); g.addColorStop(0, 'rgba(4,8,20,.85)'); g.addColorStop(0.75, 'rgba(4,8,20,.35)'); g.addColorStop(1, 'rgba(4,8,20,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    logoRow(x, logo, dbd, W * 0.27, 110, 150);
    trophy(x, W * 0.27, 520, 300);
    x.save(); x.textAlign = 'center'; x.font = '120px "Bebas Neue"'; x.fillStyle = '#fff'; x.shadowColor = 'rgba(120,170,255,.8)'; x.shadowBlur = 30; x.fillText("TOURNAMENT", W * 0.27, 820); x.restore();
    candy(x, W * 0.27 - 300, 850, 600, 14);
    x.save(); x.textAlign = 'center'; x.font = '54px "Bebas Neue"'; x.letterSpacing = '10px'; x.fillStyle = '#ffd56a'; x.fillText('FASTEST MATCH WINS', W * 0.27 + 5, 935); x.restore();
  }
  const v = x.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.72); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(2,6,20,.5)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
  return c.toDataURL('image/png');
};
window.ready = true;
