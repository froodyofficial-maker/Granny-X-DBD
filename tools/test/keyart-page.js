// Key art (Dec 2026, after the "AI slop" comments: no Christmas, no slogans): the six killers in front of Granny's House at night,
// rendered in-engine with film lighting (moon backlight through fog, a red practical, a cold key on Granny) and nothing else.
// Each frame is a raw render at the target size; tools/test/gjpost.mjs grades it and adds the logos.
//   FRAMES=3 OUTDIR=art/key PAGE=keyart-page.js node render-devlog.mjs   (0 = thumb 1920x1080, 1 = header 2560x640, 2 = devlog 2560x1440)
import * as THREE from 'three';
import { makeKiller, animate } from './js/models.js';
import { loadScene, cloneScene } from './js/sceneGlb.js';
import { loadGranny, loadGrandpa, loadSlendrina, loadNosferatu, loadAngeline, loadFather } from './js/grannyGlb.js';

let R, sc, cam; const A = {};
const CAST = [ // id, x, z, yaw, pose
  ['granny', 0.4, 21.9, 0.0, { anim: 'idle', speed: 0, aim: true }],
  ['grandpa', -1.45, 20.4, 0.28, { anim: 'idle', speed: 0, aim: true }],
  ['slendrina', 2.1, 20.5, -0.28, { anim: 'idle', speed: 0, gaze: true }],
  ['nosferatu', -3.2, 19.3, 0.42, { anim: 'idle', speed: 0 }],
  ['angeline', 3.5, 18.4, -0.38, { anim: 'idle', speed: 0 }],
  ['father', 1.55, 17.0, -0.12, { anim: 'idle', speed: 0 }],
];
const VIEWS = [ // w, h, camera, look, fov
  [1920, 1080, [0.75, 0.55, 26.0], [0.4, 1.8, 18.5], 36],
  [2560, 640, [-2.5, 1.1, 30.0], [-2.95, 1.75, 18.5], 30],
  [2560, 1440, [-0.9, 0.62, 28.4], [-2.0, 1.75, 18.5], 40],
];
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
window.setup = async () => {
  await Promise.all([loadScene('granny_map'), loadGranny(), loadGrandpa(), loadSlendrina(), loadNosferatu(), loadAngeline(), loadFather()]);
  sc = new THREE.Scene(); sc.background = new THREE.Color(0x070a12); sc.fog = new THREE.FogExp2(0x0c111c, 0.045);
  sc.add(new THREE.HemisphereLight(0x2e3a58, 0x0a0606, 0.35));
  // the moon low behind the house: a cold rim on every silhouette
  const moon = new THREE.DirectionalLight(0xa8c0ff, 2.2); moon.position.set(-8, 14, -6); moon.target.position.set(0.4, 0, 20); moon.castShadow = true; moon.shadow.mapSize.set(4096, 4096);
  Object.assign(moon.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 }); moon.shadow.bias = -0.0004; sc.add(moon, moon.target);
  const rim = new THREE.SpotLight(0x8fa8ff, 40, 20, 0.6, 0.6, 1.4); rim.position.set(-6, 4.5, 16.5); rim.target.position.set(0.4, 1, 20.5); sc.add(rim, rim.target);
  const rimR = new THREE.SpotLight(0x8fa8ff, 30, 20, 0.6, 0.6, 1.4); rimR.position.set(7, 4.5, 16.5); rimR.target.position.set(1.5, 1, 20.5); sc.add(rimR, rimR.target);
  // the house light behind them: red, through the door
  const red = new THREE.PointLight(0xff2a18, 11, 10, 1.6); red.position.set(0.3, 2.0, 17.2); sc.add(red);
  // one bare bulb over Granny: warm top light + its cone in the mist
  const gt = glowTex();
  const bulbY = 4.3, spot = new THREE.SpotLight(0xffc888, 62, 14, 0.55, 0.55, 1.4); spot.position.set(0.4, bulbY, 21.7); spot.target.position.set(0.4, 0, 21.9); spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); sc.add(spot, spot.target);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe8b8 })); bulb.position.set(0.4, bulbY, 21.7); sc.add(bulb);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 3, 4), new THREE.MeshBasicMaterial({ color: 0x080808 })); cord.position.set(0.4, bulbY + 1.53, 21.7); sc.add(cord);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: 0xffb860, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(1.6); halo.position.copy(bulb.position); sc.add(halo);
  const rayGeo = new THREE.ConeGeometry(2.0, 4.2, 48, 1, true); rayGeo.translate(0, -2.1, 0);
  const rayMat = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(0xffb870) }, opacity: { value: 0.09 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = -position.y / 4.2; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float opacity; varying vec3 vN; varying vec3 vV; varying float vY;
      void main() { float face = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); float fall = (1.0 - smoothstep(0.1, 1.0, vY)) * smoothstep(0.0, 0.06, vY);
        gl_FragColor = vec4(color * face * fall * opacity, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const rays = new THREE.Mesh(rayGeo, rayMat); rays.position.set(0.4, bulbY - 0.05, 21.7); sc.add(rays);
  const fill = new THREE.SpotLight(0x9fb0d8, 22, 18, 0.5, 0.9, 1.4); fill.position.set(0.6, 2.2, 28); fill.target.position.set(0.4, 1.2, 20.5); sc.add(fill, fill.target);
  // ground: a darker, slightly wet look
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0x0f120c, roughness: 0.7, metalness: 0.05 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
  const house = cloneScene('granny_map', false); house.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); sc.add(house);
  // low mist: noise sheets at knee height
  const nc = document.createElement('canvas'); nc.width = nc.height = 512; const nx = nc.getContext('2d');
  for (let k = 0; k < 260; k++) { const x = Math.random() * 512, y = Math.random() * 512, r = 30 + Math.random() * 90, g = nx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(255,255,255,0)'); nx.fillStyle = g; nx.fillRect(0, 0, 512, 512); }
  const nt = new THREE.CanvasTexture(nc); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(3, 2);
  for (let k = 0; k < 2; k++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(50, 24), new THREE.MeshBasicMaterial({ map: nt, color: 0x8a98b8, transparent: true, opacity: 0.12, depthWrite: false })); f.rotation.x = -Math.PI / 2; f.rotation.z = k; f.position.set(0, 0.12 + k * 0.22, 20 + k * 0.6); sc.add(f); }
  for (const [id, x, z, yaw, st] of CAST) {
    const r = makeKiller(id, {}); r.root.position.set(x, 0, z); r.root.rotation.y = yaw; r.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    sc.add(r.root); for (let k = 0; k < 200; k++) animate(r, st, 1 / 30); A[id] = r;
  }
  R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.55; R.outputColorSpace = THREE.SRGBColorSpace;
  cam = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 300);
  return true;
};
window.frame = (i) => {
  const [w, h, c, l, fov] = VIEWS[i % VIEWS.length];
  R.setPixelRatio(1); R.setSize(w, h); cam.aspect = w / h; cam.fov = fov; cam.position.set(...c); cam.lookAt(...l); cam.updateProjectionMatrix();
  for (const [id, , , , st] of CAST) animate(A[id], st, 1 / 30);
  R.render(sc, cam); return R.domElement.toDataURL('image/png');
};
window.ready = true;
