// executions in a studio: rows = killers, columns = moments.  FRAMES=6 PAGE=mori-page.js OUTDIR=.. node render-devlog.mjs
import * as THREE from 'three';
import { makeKiller, makeSurvivor, animate, setDetail } from './js/models.js';
import { loadGranny, loadGrandpa, loadSlendrina, loadNosferatu, loadAngeline, loadFather } from './js/grannyGlb.js';
import { loadHuman } from './js/human.js';
import { SURVIVORS } from './js/config.js';
import { MORI } from './js/mori.js';
const KS = ['granny', 'grandpa', 'slendrina', 'angeline', 'nosferatu', 'father'], VS = ['mara', 'eli', 'june', 'tomas', 'mara', 'eli'], FS = [0.12, 0.35, 0.55, 0.75, 0.95]; let R;
window.setup = async () => { await Promise.all([loadGranny(), loadGrandpa(), loadSlendrina(), loadNosferatu(), loadAngeline(), loadFather(), ...['mara', 'eli', 'june', 'tomas'].map(loadHuman)]); setDetail('high'); R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(400, 300); R.toneMapping = THREE.ACESFilmicToneMapping; };
window.frame = i => {
  const k = KS[i % 6], M = MORI[k], c = document.createElement('canvas'); c.width = 2000; c.height = 300; const x = c.getContext('2d');
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x2a2e36); sc.add(new THREE.HemisphereLight(0xbcc8e0, 0x50483e, 2)); const d = new THREE.DirectionalLight(0xfff0dc, 2.4); d.position.set(3, 5, 4); sc.add(d); sc.add(new THREE.GridHelper(8, 16, 0x556, 0x445));
  const K = makeKiller(k, {}), V = makeSurvivor(SURVIVORS[VS[i % 6]], {}); sc.add(K.root, V.root); const cam = new THREE.PerspectiveCamera(38, 4 / 3, 0.05, 50); let f = 0;
  FS.forEach((F, n) => { for (; f < F; f += 0.01) { const pl = M.place(f); V.root.position.set(-(pl.side || 0), pl.y || 0, pl.d); V.root.rotation.y = pl.yaw; animate(K, { anim: 'idle', speed: 0, exec: { f, char: k, role: 'killer', ...(M.killer ? M.killer(f) : {}) } }, 1 / 16); animate(V, { anim: 'exec', exec: { f, char: k, role: 'victim' }, speed: 0 }, 1 / 16); }
    cam.position.set(3.2, 1.7, 1.6); cam.lookAt(0, 0.95, 0.6); R.render(sc, cam); x.drawImage(R.domElement, n * 400, 0); });
  return c.toDataURL('image/png');
};
window.ready = true;
