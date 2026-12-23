// the six killers side by side: FRAMES=2 PAGE=kview-page.js OUTDIR=.. node render-devlog.mjs
import * as THREE from 'three';
import { makeKiller, animate, setDetail } from './js/models.js';
import { loadGranny, loadGrandpa, loadSlendrina, loadNosferatu, loadAngeline, loadFather } from './js/grannyGlb.js';
let R, sc, cam, A = [];
window.setup = async () => {
  await Promise.all([loadGranny(), loadGrandpa(), loadSlendrina(), loadNosferatu(), loadAngeline(), loadFather()]); setDetail('high');
  sc = new THREE.Scene(); sc.background = new THREE.Color(0x20242c); sc.add(new THREE.HemisphereLight(0xaabbd8, 0x40382e, 1.2)); const d = new THREE.DirectionalLight(0xfff0dc, 2.4); d.position.set(3, 4, 6); sc.add(d); const r = new THREE.DirectionalLight(0x90a8ff, 2.5); r.position.set(-4, 4, -5); sc.add(r);
  ['granny', 'grandpa', 'slendrina', 'angeline', 'nosferatu', 'father'].forEach((k, i) => { const K = makeKiller(k, {}); K.root.position.x = -3.4 + i * 1.36; K.root.rotation.y = 0.25; sc.add(K.root); for (let q = 0; q < 40; q++) animate(K, { anim: 'idle', speed: 0 }, 1 / 30); A.push(K); });
  R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(1800, 620); R.toneMapping = THREE.ACESFilmicToneMapping; R.outputColorSpace = THREE.SRGBColorSpace; cam = new THREE.PerspectiveCamera(22, 1800 / 620, 0.1, 50); cam.position.set(0, 1.3, 7.2); cam.lookAt(0, 1.15, 0);
};
window.frame = () => { R.render(sc, cam); return R.domElement.toDataURL('image/png'); };
window.ready = true;
