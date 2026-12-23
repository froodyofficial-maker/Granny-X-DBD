// the executions with all their blood, as the Profile replay plays them. FRAMES=6 (killer i) PAGE=morifx-page.js OUTDIR=.. node render-devlog.mjs
// left 3 columns: the film; right column: close on the wounds. window.T0 = moments
import * as THREE from 'three';
import { loadGranny, loadGrandpa, loadSlendrina, loadNosferatu, loadAngeline, loadFather } from './js/grannyGlb.js';
import { loadHuman } from './js/human.js';
import { setDetail } from './js/models.js';
import { openMoriView } from './js/moriview.js';
import { tex } from './js/textures.js';
const KS = ['granny', 'grandpa', 'slendrina', 'angeline', 'nosferatu', 'father'], VS = ['mara', 'eli', 'june', 'tomas', 'mara', 'eli'];
const TS = { granny: [0.47, 0.565, 0.6, 0.75, 0.97], grandpa: [0.4, 0.49, 0.6, 0.75, 0.97], slendrina: [0.4, 0.6, 0.73, 0.88, 0.98], angeline: [0.4, 0.56, 0.7, 0.86, 0.98], nosferatu: [0.3, 0.45, 0.81, 0.88, 0.98], father: [0.4, 0.625, 0.7, 0.9, 0.99] };
const CL = { granny: 'head', grandpa: 'spine', slendrina: 'head', angeline: 'back', nosferatu: 'neck', father: 'spine' };
let R;
window.setup = async () => { await Promise.all([loadGranny(), loadGrandpa(), loadSlendrina(), loadNosferatu(), loadAngeline(), loadFather(), ...['mara', 'eli', 'june', 'tomas'].map(loadHuman)]); setDetail('high'); tex('bloodatlas'); R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.toneMapping = THREE.ACESFilmicToneMapping; await new Promise(r => setTimeout(r, 600)); };
window.frame = async i => {
  const k = KS[i % 6], W = 760, H = 326, el = document.createElement('div'); el.style.cssText = `width:${W}px;height:${H}px;position:absolute;left:0;top:0`; document.body.appendChild(el); R.setSize(W, H);
  const M = openMoriView(el, k, VS[i % 6], {}, null, R), { V, K, fx, cam, sc } = M.dbg; const real = R.render.bind(R); let on = false; R.render = (a, b) => { if (on) real(a, b); };
  for (let q = 0; q < 200 && !M.ready; q++) await new Promise(r => setTimeout(r, 50));
  const T = TS[k], c = document.createElement('canvas'); c.width = W * 3; c.height = H * 3; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = '18px sans-serif'; let f = -0.6 / 6.2, mi = 0, g = 0; const dt = 1 / 30, w0 = console.warn; console.warn = (...a) => { console.error('WARN ' + a.map(q => q && q.stack ? q.stack.slice(0, 400) : q).join(' ')); };
  const put = n => { x.drawImage(R.domElement, (n % 3) * W, Math.floor(n / 3) * H); x.fillText(k + ' ' + f.toFixed(2), (n % 3) * W + 8, Math.floor(n / 3) * H + 22); };
  let guard = 0; while (mi < T.length && guard++ < 900) { const hs = fx.hitStop; if (hs > 0) fx.hitStop = 0; const nf = f + dt / 6.2; on = nf >= T[mi]; M.tick(dt); f = nf; if (on) { put(mi === 4 ? 6 : mi); mi++;
      if (mi === 3 || mi === 5) { // close on the wound, a work light
        const j = V.j[CL[k] === 'head' || CL[k] === 'neck' ? 'head' : 'spine'], p = j.localToWorld(new THREE.Vector3(...(CL[k] === 'head' ? [0, 0.08, 0.1] : CL[k] === 'neck' ? [-0.05, -0.03, 0.03] : CL[k] === 'back' ? [0, 0.3, -0.13] : [0, 0.25, 0.12]))), d = new THREE.Vector3(...(CL[k] === 'back' ? [0.25, 0.1, -1] : CL[k] === 'neck' ? [-0.8, 0.25, 0.8] : [0.35, 0.1, 1])).transformDirection(j.matrixWorld);
        const L = new THREE.PointLight(0xfff0e0, 1.6, 4, 1.8); L.position.copy(p).addScaledVector(d, 0.8).add(new THREE.Vector3(0.3, 0.6, 0)); sc.add(L); const c2 = new THREE.PerspectiveCamera(30, W / H, 0.03, 50); c2.position.copy(p).addScaledVector(d, CL[k] === 'back' || CL[k] === 'spine' ? 1.1 : 0.75); c2.position.y = Math.max(0.1, c2.position.y); c2.lookAt(p); on = true; R.setViewport(0, 0, W, H); R.render(sc, c2); put(mi === 3 ? 4 : 7); 
        if (mi === 5) { c2.position.set(1.6, 1.9, 2.6); c2.fov = 40; c2.updateProjectionMatrix(); c2.lookAt(0, 0.35, 0.9); R.render(sc, c2); put(8); } else { const p2 = p.clone(); c2.position.copy(p2).add(new THREE.Vector3(-1.6, 0.7, 1.4)); c2.fov = 40; c2.updateProjectionMatrix(); c2.lookAt(p2); R.render(sc, c2); put(5); }
        sc.remove(L); } } }
  R.render = real; console.warn = w0; M.close(); el.remove(); return c.toDataURL('image/jpeg', 0.92);
};
window.ready = true;
