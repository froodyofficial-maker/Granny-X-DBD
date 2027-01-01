// 2.0: single scanned pictures (Poly Haven, CC0) used all over the maps
import * as THREE from 'three';
// plants are cards seen from both sides: three.js turns the normal round on the far side, which made half of them black
export const bothLit = m => { const old = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { old && old.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); }; m.customProgramCacheKey = () => 'both' + (old ? old.toString().length : 0); return m; };
const scans = {};
export const scanGround = () => scan('ground', 92);
// (2.0: phones get the scanned surfaces too, one picture each with the relief painted in; computers have the full scans, pbr.js)
export function scan(n, rep = 1, flat = false) { if (scans[n]) return scans[n]; const i = new Image(), t = scans[n] = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); if (!flat) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; i.onload = () => { t.image = i; t.needsUpdate = true; }; i.src = (window.__ROOMIMG && window.__ROOMIMG[n]) || (document.querySelector('script[type=importmap]') ? '' : 'public/') + 'img/rooms/' + n + '.webp'; return t; }
// old weathered boards; planks standing up need their picture turned (walls.js does that itself)
const BM = {};
export function boards(lite, turn = false, tone = 0xe6e2da) {
  const k = lite + '|' + turn + '|' + tone; if (BM[k]) return BM[k]; const t = (n, flat) => { const a = scan(n, 1, flat); if (!turn) return a; const c = new THREE.Texture(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.rotation = Math.PI / 2; if (!flat) c.colorSpace = THREE.SRGBColorSpace; c.anisotropy = 8; const go = () => { c.image = a.image; c.needsUpdate = true; }; a.image && a.image.complete ? go() : a.source && wait(a, go); return c; };
  return BM[k] = lite ? new THREE.MeshLambertMaterial({ map: t('w_wood'), color: tone }) : new THREE.MeshStandardMaterial({ map: t('w_wood'), normalMap: t('w_wood_n', true), normalScale: new THREE.Vector2(1.3, 1.3), roughness: .92, color: tone, envMapIntensity: .5 });
}
const wait = (a, go) => { const f = () => a.image && a.image.complete ? go() : setTimeout(f, 60); f(); };
