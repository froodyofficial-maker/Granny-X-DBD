// fitting the Santa hat on Granny's head: FRAMES=n OUTDIR=... PAGE=hatfit-page.js node render-devlog.mjs (front + side per frame)
import * as THREE from 'three';
import { makeKiller, animate } from './js/models.js';
import { loadGranny } from './js/grannyGlb.js';
import { makeSantaHat, hatOn } from './__xmas3d.js';
const P = [
  { up: 0.15, fwd: -0.01, tilt: 0.15, size: 0.85 }, { up: 0.17, fwd: -0.02, tilt: 0.2, size: 0.9 },
  { up: 0.19, fwd: -0.02, tilt: 0.2, size: 0.95 }, { up: 0.21, fwd: -0.03, tilt: 0.25, size: 1.0 },
];
let R, sc, cam, gr, hat;
window.setup = async () => {
  await loadGranny();
  R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(800, 400); R.setClearColor(0x30384a);
  sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x404040, 2)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(1, 2, 3); sc.add(d);
  gr = makeKiller('granny', {}); sc.add(gr.root); gr.root.rotation.y = 0.12;
  for (let k = 0; k < 18; k++) animate(gr, { anim: 'idle', speed: 0, aim: true }, 1 / 30);
  hat = makeSantaHat(1); cam = new THREE.PerspectiveCamera(30, 1, 0.05, 100); return true;
};
window.frame = (i) => {
  hatOn(gr, hat, P[i % P.length]);
  const hd = new THREE.Vector3(); gr.root.traverse(o => { if (/Head/.test(o.name) && !hd.y) o.getWorldPosition(hd); });
  R.setScissorTest(true);
  for (const [k, off] of [[0, [0.15, 0.1, 1.1]], [1, [1.1, 0.1, 0.1]]]) {
    R.setViewport(k * 400, 0, 400, 400); R.setScissor(k * 400, 0, 400, 400);
    cam.position.set(hd.x + off[0], hd.y + off[1], hd.z + off[2]); cam.lookAt(hd.x, hd.y + 0.12, hd.z); R.render(sc, cam);
  }
  return R.domElement.toDataURL('image/png');
};
window.ready = true;
