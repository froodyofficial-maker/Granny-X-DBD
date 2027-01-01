// 2.0: houses with their light baked in (tools/maps/*.py). One file holds the surfaces (scanned), the shape and two light pictures: 'lm' = everything but
// the moon itself (computers: the moon is a real light with real shadows), 'lm2' = with the moon (phones: no lights to compute at all).
import * as THREE from 'three';
import { heavy, b64buf } from './heavy.js';
import { GFX } from './gfx.js';
const H = {}, P = {};
async function bytes(n) { const el = document.getElementById('nb-' + n + '-bin'); if (el && el.textContent.trim()) return b64buf(el.textContent.trim()); let e; for (const u of document.querySelector('script[type=importmap]') ? [`models/${n}.bin`, `public/models/${n}.bin`] : [`public/models/${n}.bin`, `models/${n}.bin`]) { try { const r = await fetch(u); if (r.ok) return await r.arrayBuffer(); } catch (x) { e = x; } } throw e || new Error(n); }
export function loadHouse(n, lite) {
  return P[n] ||= bytes(n).then(ab => heavy(async () => {
    const hl = new DataView(ab).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, hl))), b0 = 4 + hl, img = {};
    const want = k => lite ? !k.endsWith('_n') && k !== 'lm' : k !== 'lm2';
    await Promise.all(Object.entries(h.img).filter(([k]) => want(k)).map(async ([k, [o, l]]) => { const b = new Blob([new Uint8Array(ab, b0 + o, l)], { type: 'image/webp' }); const small = lite && !k.startsWith('lm'); let bm; try { bm = await createImageBitmap(b, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(small ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'medium' } : {}) }); } catch { bm = await createImageBitmap(b); } const t = new THREE.Texture(bm); t.flipY = false; t.wrapS = t.wrapT = k.startsWith('lm') ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; if (!k.endsWith('_n')) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = k.startsWith('lm') ? 2 : GFX.aniso || 4; if (k.startsWith('lm')) { t.channel = 1; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; img[k] = t; }));
    const lo = new THREE.Vector3(...h.lo), sz = new THREE.Vector3(...h.hi).sub(lo), geo = h.parts.map(p => { const dv = new DataView(ab, b0 + p.v[0], p.v[1]), c = p.c, pos = new Float32Array(c * 3), nor = new Int8Array(c * 4), uv = new Float32Array(c * 2), u1 = new Uint16Array(c * 2); 
      for (let i = 0, o = 0; i < c; i++, o += 20) { pos[i * 3] = lo.x + dv.getUint16(o, true) / 65535 * sz.x; pos[i * 3 + 1] = lo.y + dv.getUint16(o + 2, true) / 65535 * sz.y; pos[i * 3 + 2] = lo.z + dv.getUint16(o + 4, true) / 65535 * sz.z; nor[i * 4] = dv.getInt8(o + 8); nor[i * 4 + 1] = dv.getInt8(o + 9); nor[i * 4 + 2] = dv.getInt8(o + 10); uv[i * 2] = dv.getInt16(o + 12, true) / 32767 * p.us; uv[i * 2 + 1] = dv.getInt16(o + 14, true) / 32767 * p.us; u1[i * 2] = dv.getUint16(o + 16, true); u1[i * 2 + 1] = 65535 - dv.getUint16(o + 18, true); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('uv1', new THREE.BufferAttribute(u1, 2, true)); g.setIndex(new THREE.BufferAttribute(c < 65536 ? new Uint16Array(new Uint32Array(ab, b0 + p.i[0], p.i[1] / 4)) : new Uint32Array(ab.slice(b0 + p.i[0], b0 + p.i[0] + p.i[1])), 1)); g.computeBoundingSphere(); return g; });
    return H[n] = { h, img, geo, lite };
  })).catch(e => { console.warn('house', n, e); return null; });
}
export const houseReady = n => !!H[n];
// the surfaces already hold the sky's light: the scene's flat fill would only wash them out
// 2.0.1: light falls off into real darkness: the baked picture's dim parts go down, where a lamp stands stays as it was
const DARK = s => { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvec3 dkLM(vec3 c){ float l = dot(c, vec3(.3, .59, .11)); return c * clamp(.10 + l * 3.4, 0., 1.15); }'); for (const k of ['lights_fragment_maps']) s.fragmentShader = s.fragmentShader.replace('#include <' + k + '>', THREE.ShaderChunk[k].replace('lightMapTexel.rgb', 'dkLM(lightMapTexel.rgb)')); s.fragmentShader = s.fragmentShader.replace('lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI', 'dkLM(lightMapTexel.rgb) * lightMapIntensity * RECIPROCAL_PI'); };
const own = m => { m.onBeforeCompile = s => { DARK(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', 'vec3 irradiance = vec3( 0.0 );').replace(/#if \( NUM_HEMI_LIGHTS > 0 \)[\s\S]*?#endif/, '')); }; m.customProgramCacheKey = () => 'house'; return m; };
// phones: the house has no real lights on it, so the torch is worked out in its own shader (a cone, no shadow: a few lines per pixel)
export const TORCH = { tP: { value: new THREE.Vector3() }, tD: { value: new THREE.Vector3(0, 0, 1) }, tI: { value: 0 } };
const liteLit = s => { DARK(s); Object.assign(s.uniforms, TORCH); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW;').replace('#include <project_vertex>', '#include <project_vertex>\nvTW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; uniform vec3 tP; uniform vec3 tD; uniform float tI;').replace('#include <opaque_fragment>', 'if (tI > 0.0) { vec3 tl = vTW - tP; float td = length(tl); tl /= td; float tc = smoothstep(0.875, 0.93, dot(tl, tD)) * (0.45 + 0.75 * smoothstep(0.95, 0.995, dot(tl, tD))); vec3 tn = normalize(cross(dFdx(vTW), dFdy(vTW))); outgoingLight += diffuseColor.rgb * vec3(1.0, 0.88, 0.72) * (tI * tc * (0.35 + 0.65 * abs(dot(tn, tl))) * min(1.0, 0.25 + td * 0.2) / (1.0 + td * td * 0.035)); }\n#include <opaque_fragment>'); };
export function makeHouse(n, lite, k = lite ? 2.6 : 7) {
  const X = H[n]; if (!X) return null; const G = new THREE.Group(), I = X.img, lm = I.lm || I.lm2, LI = Math.PI / X.h.lm * k;
  X.h.parts.forEach((p, i) => {
    const map = I[p.im || p.n], glow = p.n === 'glass' ? 0x6f8fd0 : p.n === 'glassW' ? 0xffa04a : 0; let m;
    if (p.n === 'Trees') m = new THREE.MeshBasicMaterial({ color: 0x0b0e14, alphaMap: null, map, transparent: false, alphaTest: p.a ? .4 : 0, side: THREE.DoubleSide });
    else if (lite) m = new THREE.MeshBasicMaterial({ map, lightMap: glow ? null : lm, lightMapIntensity: LI, side: THREE.DoubleSide, alphaTest: p.a ? .4 : 0, color: glow ? new THREE.Color(glow).multiplyScalar(p.n === 'glassW' ? 1.5 : .35) : 0xffffff }), m.onBeforeCompile = liteLit;
    else m = own(new THREE.MeshStandardMaterial({ map, normalMap: I[p.n + '_n'] || null, normalScale: new THREE.Vector2(.9, -.9), roughness: p.r ?? .8, metalness: 0, lightMap: lm, lightMapIntensity: LI, envMapIntensity: .25, side: THREE.DoubleSide, alphaTest: p.a ? .4 : 0, ...(glow ? { emissive: glow, emissiveMap: map, emissiveIntensity: p.n === 'glassW' ? 2.2 : .5, roughness: .25 } : {}) }));
    const o = new THREE.Mesh(X.geo[i], m); o.name = p.n; o.castShadow = p.n !== 'Trees' && !glow; o.receiveShadow = true; o.matrixAutoUpdate = false; G.add(o);
  });
  return G;
}
