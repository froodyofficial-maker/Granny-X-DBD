// 1.8.0 app icon (1024x1024; Windows .ico / Android mipmaps / web icons are cut down from it): Granny's face close up in a
// Santa hat, the gold trophy held up beside it, a snowy night with lights behind. Big simple shapes so it reads at 48 px.
//   PAGE=appicon-page.js OUT=art/s/appicon.png node render-devlog.mjs
import * as THREE from 'three';
import { makeKiller, animate } from './js/models.js';
import { loadGranny } from './js/grannyGlb.js';
import { sky, stars, hills, forest, snowfall } from './__xmas-common.js';
import { makeTrophy, makeSantaHat, hatOn, holdTrophy, envMap } from './__xmas3d.js';

const S = 1024;
let R, sc, cam, gr, tro, bg;
window.setup = async () => {
  await loadGranny();
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(S, S); R.setClearColor(0, 0);
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.3; R.outputColorSpace = THREE.SRGBColorSpace;
  envMap(R);
  sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0x9ab4ff, 0x2a3450, 1.2));
  const rim = new THREE.DirectionalLight(0x9cc0ff, 4.2); rim.position.set(-4, 3, -4); sc.add(rim);
  const rim2 = new THREE.DirectionalLight(0x8fb8ff, 3.0); rim2.position.set(5, 2.5, -3); sc.add(rim2);
  const key = new THREE.DirectionalLight(0xffc890, 3.2); key.position.set(0.8, 1.6, 4); sc.add(key);
  const red = new THREE.PointLight(0xff4030, 3, 3, 1.5); red.position.set(0.6, 1.3, 0.8); sc.add(red);
  gr = makeKiller('granny', {}); sc.add(gr.root); gr.root.rotation.y = 0.12;
  for (let k = 0; k < 18; k++) animate(gr, { anim: 'idle', speed: 0, aim: true }, 1 / 30);
  hatOn(gr, makeSantaHat(1), { up: 0.175, fwd: -0.02, tilt: 0.2, size: 0.9 });
  tro = makeTrophy(R); holdTrophy(gr, tro, { size: 1.2, off: [-0.02, 0.06, 0.12] });
  cam = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  bg = document.createElement('canvas'); bg.width = bg.height = S; const x = bg.getContext('2d');
  sky(x, S, S * 0.78, true); stars(x, S, S * 0.75, 120, 8);
  hills(x, S, S * 0.8, '#22355a', 70, 11, 'rgba(200,220,255,.35)'); forest(x, S, S * 0.86, 26, 70, 160, '#101a30', '#9fb4d4', 23, 0.8);
  const gg = x.createLinearGradient(0, S * 0.86, 0, S); gg.addColorStop(0, '#b8c8e4'); gg.addColorStop(1, '#5a6c90'); x.fillStyle = gg; x.fillRect(0, S * 0.88, S, S * 0.12);
  return true;
};
function inked(x, img) {
  const c = document.createElement('canvas'); c.width = S; c.height = S; const y = c.getContext('2d'); y.drawImage(img, 0, 0);
  const ink = document.createElement('canvas'); ink.width = S; ink.height = S; const z = ink.getContext('2d');
  z.drawImage(c, 0, 0); z.globalCompositeOperation = 'source-in'; z.fillStyle = '#050a18'; z.fillRect(0, 0, S, S);
  for (let a = 0; a < 16; a++) x.drawImage(ink, Math.cos(a / 16 * 6.283) * 7, Math.sin(a / 16 * 6.283) * 7);
  x.save(); x.filter = 'saturate(1.15) contrast(1.1)'; x.drawImage(c, 0, 0); x.restore();
}
window.frame = () => {
  const C = window.CAM || { p: [-0.335, 1.64, 1.9], at: [-0.345, 1.64, 0] };
  cam.position.set(...C.p); cam.lookAt(...C.at); cam.updateProjectionMatrix();
  R.render(sc, cam);
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.drawImage(bg, 0, 0);
  const wg = x.createRadialGradient(S * 0.6, S * 0.55, 40, S * 0.6, S * 0.55, S * 0.55); wg.addColorStop(0, 'rgba(255,170,90,.25)'); wg.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = wg; x.fillRect(0, 0, S, S);
  snowfall(x, S, S, 120, 5, { min: 1.5, max: 3.5, alpha: 0.7 });
  inked(x, R.domElement);
  snowfall(x, S, S, 30, 6, { min: 5, max: 9, alpha: 0.8 });
  const v = x.createRadialGradient(S / 2, S / 2, S * 0.38, S / 2, S / 2, S * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(2,6,20,.6)'); x.fillStyle = v; x.fillRect(0, 0, S, S);
  return c.toDataURL('image/png');
};
window.ready = true;
