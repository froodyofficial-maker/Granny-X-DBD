// 2.0.1: the scanned furniture of Granny's House (where each piece stands: furnituredata.js, made by tools/maps/furnish.py). One mesh per kind, and each
// piece carries the baked light of its spot, so a chair in a dark room is dark.
import * as THREE from 'three';
import { propGeo, propMat, propsReady } from './props.js';
import { FURNITURE } from './furnituredata.js';
export function furnish(scene, lite) {
  if (!propsReady()) return; const by = {}; for (const f of FURNITURE) (by[f[0]] ||= []).push(f);
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (const k in by) for (const part of ['body', 'glass']) {
    const g = propGeo(k, part), b = propMat(k); if (!g || !b) continue; const glass = part === 'glass', lamp = glass && k === 'oillamp', m = b.clone(); if (glass && !lamp) { m.transparent = true; m.opacity = .18; m.roughness = .1; m.depthWrite = false; m.normalMap = m.map = null; }
    if (lamp) { m.map = null; m.normalMap = null; m.emissive = new THREE.Color(0xffa040); m.emissiveIntensity = 1.1; m.color.setHex(0x2a1c10); } else if (!lite) { m.metalness = k === 'pot' || k === 'candle' ? .8 : .15; m.envMapIntensity = .35; }
    // the flat light of the sky has no business in here: the spot's own baked light instead, a little more from above
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'vec3 probe = vColor;').replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', 'vec3 irradiance = probe * (0.62 + 0.38 * inverseTransformDirection( normal, viewMatrix ).y);').replace(/#if \( NUM_HEMI_LIGHTS > 0 \)[\s\S]*?#endif/, '')); }; m.customProgramCacheKey = () => 'furn' + lite;
    const im = new THREE.InstancedMesh(g, m, by[k].length); by[k].forEach(([, x, y, z, yaw, s, r, gr, bl], i) => { o.position.set(x, y, z); o.rotation.set(0, yaw, 0); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); const l = (r * .3 + gr * .59 + bl * .11) * 1.15, d = Math.min(1.1, .16 + l * 3.4) * Math.PI * (lite ? 4.6 : 7.5); im.setColorAt(i, c.setRGB(r * d, gr * d, bl * d)); });
    im.castShadow = im.receiveShadow = !glass; im.name = 'furniture'; im.computeBoundingSphere(); im.frustumCulled = false; scene.add(im);
  }
}
