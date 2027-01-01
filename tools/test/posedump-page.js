// posed characters out of the game for the film renders (tools/art/*.py): each frame is one pose as a file: [u32 header length][JSON][arrays]
//   FRAMES=n OUTDIR=dir PAGE=posedump-page.js node render-devlog.mjs     (POSES below; the .jpg names are only the script's habit)
import * as THREE from 'three';
import { makeKiller, makeSurvivor, animate } from './js/models.js';
import { loadGranny } from './js/grannyGlb.js';
import { loadProps } from './js/props.js';
await loadProps(false);
import { loadHuman } from './js/human.js';
import { SURVIVORS } from './js/config.js';
const clip = (c, f) => ({ who: 'granny', c, f }), surv = (who, st, n = 90) => ({ who, st, n });
const POSES = [clip('idle', .2), clip('Hit', .08), clip('Hit', .16), clip('Hit', .24), clip('Hit', .32), clip('Hit', .42), clip('Hit', .6), clip('Walk', .05), clip('Walk', .3), clip('Walk', .55), clip('Walk', .8), clip('Look', .2), clip('Look', .5), clip('idle_1', .4), clip('lookBed', .35), clip('pepperHit', .3),
  surv('mara', { anim: 'crouch', speed: 0, crouch: true }), surv('mara', { anim: 'run', speed: 5.2 }, 97), surv('mara', { anim: 'crouchwalk', speed: 1.2, crouch: true }, 80), surv('tomas', { anim: 'run', speed: 5.2, injured: true }, 101), surv('june', { anim: 'crouch', speed: 0, crouch: true }), surv('mara', { anim: 'idle', speed: 0 }), surv('tomas', { anim: 'crouch', speed: 0, crouch: true }), surv('eli', { anim: 'run', speed: 5.2 }, 92)];
window.setup = async () => { await Promise.all([loadGranny(), loadHuman('mara'), loadHuman('tomas'), loadHuman('june'), loadHuman('eli')]); };
window.frame = i => {
  const P = POSES[i], R = P.who === 'granny' ? makeKiller('granny', {}) : makeSurvivor(SURVIVORS[P.who], {}), sc = new THREE.Scene(); sc.add(R.root);
  if (P.c) { animate(R, { anim: 'idle', speed: 0 }, 1 / 30); for (const k in R.acts) { R.acts[k].setEffectiveWeight(k === P.c ? 1 : 0); R.acts[k].paused = false; } const a = R.acts[P.c]; a.time = a.getClip().duration * P.f; R.mixer.update(0); if (R.follow) R.follow(); }
  else for (let k = 0; k < P.n; k++) animate(R, { t: k / 30, ...P.st }, 1 / 30);
  R.root.updateMatrixWorld(true); const meshes = [], bufs = []; let off = 0; const put = a => { const o = [off, a.length]; bufs.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); off += a.byteLength; return o; }, pics = {}, v = new THREE.Vector3(), cv = document.createElement('canvas');
  const pic = t => { if (!t || !t.image || !t.image.width) return null; if (pics[t.uuid]) return t.uuid; cv.width = t.image.width; cv.height = t.image.height; const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(t.image, 0, 0); pics[t.uuid] = cv.toDataURL('image/png').split(',')[1]; return t.uuid; };
  R.root.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.position) return; for (let q = o; q; q = q.parent) if (!q.visible) return; const m = [].concat(o.material)[0]; if (!m || m.type === 'ShaderMaterial' || m.depthTest === false || (m.transparent && m.opacity < .05)) return; if (o.isSkinnedMesh) o.skeleton.update();
    const p = o.geometry.attributes.position, pos = new Float32Array(p.count * 3); for (let k = 0; k < p.count; k++) { if (o.getVertexPosition) o.getVertexPosition(k, v); else v.fromBufferAttribute(p, k); v.applyMatrix4(o.matrixWorld); pos.set([v.x, v.y, v.z], k * 3); }
    const u = o.geometry.attributes.uv, uv = new Float32Array(p.count * 2); if (u) for (let k = 0; k < p.count; k++) uv.set([u.getX(k), u.getY(k)], k * 2); const ix = o.geometry.index ? new Uint32Array(o.geometry.index.array) : Uint32Array.from({ length: p.count }, (_, k) => k);
    meshes.push({ n: o.name, mat: m.name, type: m.type, col: m.color ? m.color.toArray() : [1, 1, 1], em: m.emissive ? m.emissive.toArray().map(c => c * (m.emissiveIntensity ?? 1)) : [0, 0, 0], flip: m.map ? m.map.flipY : false, map: pic(m.map), nor: pic(m.normalMap), aT: m.alphaTest, tr: m.transparent, pos: put(pos), uv: put(uv), ix: put(ix) });
  });
  const h = new TextEncoder().encode(JSON.stringify({ pose: P, meshes, pics })), pad = (4 - (h.length % 4)) % 4, out = new Uint8Array(4 + h.length + pad + off); new DataView(out.buffer).setUint32(0, h.length + pad, true); out.set(h, 4); out.fill(32, 4 + h.length, 4 + h.length + pad); let o2 = 4 + h.length + pad; for (const b of bufs) { out.set(b, o2); o2 += b.length; }
  let s = ''; for (let k = 0; k < out.length; k += 32768) s += String.fromCharCode(...out.subarray(k, k + 32768)); return 'x,' + btoa(s);
};
window.ready = true;
