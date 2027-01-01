// 2.0: scanned props (tools/maps/props.py), one file, shared materials. prop('chest') gives a group; until the file is in, the old built ones are used.
import * as THREE from 'three';
import { heavy, b64buf } from './heavy.js';
let X = null, P = null, LITE = false; const mats = {};
async function bytes() { const el = document.getElementById('nb-props-bin'); if (el && el.textContent.trim()) return b64buf(el.textContent.trim()); let e; for (const u of document.querySelector('script[type=importmap]') ? ['models/props.bin', 'public/models/props.bin'] : ['public/models/props.bin', 'models/props.bin']) try { const r = await fetch(u); if (r.ok) return await r.arrayBuffer(); e = r.status; } catch (x) { e = x; } throw new Error('props.bin ' + e); }
export const propsReady = () => !!X;
export function loadProps(lite) {
  LITE = lite; return P ||= bytes().then(ab => heavy(async () => {
    const hl = new DataView(ab).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, hl))), b0 = 4 + hl, img = {}, geo = {};
    await Promise.all(Object.entries(h.img).filter(([k]) => !lite || !/_[na]$/.test(k)).map(async ([k, [o, l]]) => { const bm = await createImageBitmap(new Blob([new Uint8Array(ab, b0 + o, l)], { type: 'image/webp' }), lite ? { resizeWidth: 256, resizeHeight: 256 } : {}); const t = img[k] = new THREE.Texture(bm); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = lite ? 1 : 8; if (!/_[na]$/.test(k)) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }));
    for (const p of h.parts) { const f = new THREE.InterleavedBuffer(new Float32Array(ab.slice(b0 + p.v[0], b0 + p.v[0] + p.v[1])), 8), g = new THREE.BufferGeometry(), un = (o, n) => { const a = new Float32Array(p.c * n); for (let i = 0; i < p.c; i++) for (let k = 0; k < n; k++) a[i * n + k] = f.array[i * 8 + o + k]; return new THREE.BufferAttribute(a, n); }; g.setAttribute('position', un(0, 3)); g.setAttribute('normal', un(3, 3)); g.setAttribute('uv', un(6, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ab.slice(b0 + p.i[0], b0 + p.i[0] + p.i[1])), 1)); g.computeBoundingSphere(); (geo[p.n] ||= {})[p.k] = g; }
    X = { img, geo }; return true;
  })).catch(e => { console.warn('props', e); return null; });
}
export const propGeo = (n, k = 'body') => X && X.geo[n] && X.geo[n][k];
export function propMat(n) {
  if (!X) return null; const key = n + LITE; if (mats[key]) return mats[key]; const I = X.img;
  return mats[key] = LITE ? new THREE.MeshLambertMaterial({ map: I[n], color: new THREE.Color(1.15, 1.1, 1.02) }) : new THREE.MeshStandardMaterial({ map: I[n], normalMap: I[n + '_n'], roughnessMap: I[n + '_a'], metalnessMap: I[n + '_a'], roughness: 1, metalness: n === 'statue' ? 0 : .55, envMapIntensity: .7 });
}
export function prop(n) { const g = new THREE.Group(), m = propMat(n); if (!m) return null; for (const k of ['body', 'lid']) if (X.geo[n][k]) { const o = new THREE.Mesh(X.geo[n][k], m); o.name = k; o.castShadow = o.receiveShadow = true; g.add(o); } return g; }
