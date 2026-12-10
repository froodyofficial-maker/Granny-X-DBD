// 1.8.0 art: 3D props for the Christmas Cup pictures and the promo (served to the pages as __xmas3d.js):
// a gold trophy (lathe cup, handles, wooden plinth with a plate, a red bow), a Santa hat that sits on a rig's head bone,
// Granny holding the trophy up in her bat hand (the bat hidden), a decorated Christmas tree with lights, and a snow mound.
import * as THREE from 'three';

let ENV = null;
export function envMap(R) { // a studio reflection for the metal (only the trophy uses it)
  if (!ENV) {
    // a dark room with a few glowing panels: cold moonlight from above/behind, warm light (fire, windows) from the front, a red one low
    const s = new THREE.Scene(); s.background = new THREE.Color(0x0a0e1a);
    const room = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: 0x141a2c, side: THREE.BackSide })); s.add(room);
    const panel = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    panel(0xbfd4ff, 6, 8, 3, -3, 5.5, -6); panel(0xffc890, 8, 5, 4, 2, 2, 8); panel(0xffe2b0, 14, 1.5, 1.5, -5, 3, 5); panel(0xff3020, 3, 6, 1, 6, -2, 2); panel(0x8fb8ff, 5, 3, 6, 9, 2, -3);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: 0x6a7488 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -5.9; s.add(floor);
    const pm = new THREE.PMREMGenerator(R); ENV = pm.fromScene(s, 0.02).texture;
  }
  return ENV;
}

export function makeTrophy(R) {
  const g = new THREE.Group(), env = envMap(R);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.22, envMap: env, envMapIntensity: 1.6 });
  const gold2 = new THREE.MeshStandardMaterial({ color: 0xe8a62a, metalness: 1, roughness: 0.35, envMap: env, envMapIntensity: 1.2 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a1c0e, roughness: 0.45, metalness: 0.1, envMap: env, envMapIntensity: 0.5 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc8121c, roughness: 0.4, envMap: env, envMapIntensity: 0.5 });
  // the cup: one lathe from the foot to the rim (units: metres, the whole thing ~0.42 m tall)
  const P = [[0, 0.0], [0.07, 0.0], [0.075, 0.012], [0.06, 0.02], [0.03, 0.03], [0.018, 0.05], [0.016, 0.1], [0.022, 0.115], [0.016, 0.125],
    [0.02, 0.135], [0.05, 0.15], [0.085, 0.185], [0.105, 0.23], [0.112, 0.28], [0.112, 0.3], [0.118, 0.305], [0.106, 0.305], [0.1, 0.29], [0.09, 0.24], [0.02, 0.17], [0, 0.165]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const cup = new THREE.Mesh(new THREE.LatheGeometry(P, 64), gold); g.add(cup);
  // the handles: two S-curved tubes
  for (const s of [1, -1]) {
    const c = new THREE.CatmullRomCurve3([[0.1, 0.285], [0.16, 0.29], [0.18, 0.25], [0.15, 0.2], [0.09, 0.18]].map(([x, y]) => new THREE.Vector3(x * s, y, 0)));
    const h = new THREE.Mesh(new THREE.TubeGeometry(c, 32, 0.011, 10), gold2); g.add(h);
  }
  // a star on the front of the cup
  const st = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 - Math.PI / 2, r = k % 2 ? 0.018 : 0.042; st[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, -Math.sin(a) * r); }
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(st, { depth: 0.006, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.003, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ color: 0xfff2c0, metalness: 1, roughness: 0.15, envMap: env, envMapIntensity: 2 }));
  star.position.set(0, 0.245, 0.1); star.rotation.x = -0.12; g.add(star);
  // the plinth: dark wood, a gold plate on the front
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.2), wood); base.position.y = -0.035; g.add(base);
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.24), wood); base2.position.y = -0.0875; g.add(base2);
  const pc = document.createElement('canvas'); pc.width = 256; pc.height = 76; { const y = pc.getContext('2d'); const gg = y.createLinearGradient(0, 0, 256, 76); gg.addColorStop(0, '#b77f1c'); gg.addColorStop(0.5, '#ffe7a0'); gg.addColorStop(1, '#a06a12'); y.fillStyle = gg; y.fillRect(0, 0, 256, 76); y.fillStyle = '#4a2c06'; y.font = '52px "Bebas Neue", sans-serif'; y.textAlign = 'center'; y.textBaseline = 'middle'; y.letterSpacing = '6px'; y.fillText('WINNER', 128, 42); }
  const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 8;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.004), [gold2, gold2, gold2, gold2, new THREE.MeshStandardMaterial({ map: pt, metalness: 0.8, roughness: 0.3, envMap: env, envMapIntensity: 1 }), gold2]); plate.position.set(0, -0.035, 0.101); g.add(plate);
  // a red ribbon round the stem with a bow
  const rib = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.006, 8, 24), red); rib.rotation.x = Math.PI / 2; rib.position.y = 0.112; g.add(rib);
  for (const s of [1, -1]) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.006, 8, 18), red); l.position.set(0.022 * s, 0.112, 0.03); l.scale.set(1.2, 0.7, 0.4); l.rotation.z = 0.4 * s; g.add(l); }
  const tails = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.003), red); tails.position.set(0.008, 0.085, 0.033); tails.rotation.z = 0.25; g.add(tails);
  const tails2 = tails.clone(); tails2.position.x = -0.008; tails2.rotation.z = -0.25; g.add(tails2);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.stemY = 0.1; // where a hand grips it
  return g;
}

export function makeSantaHat(scale = 1) {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xb30f18, roughness: 0.85 });
  const fur = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 1 });
  // a floppy cone: a lathe bent over to one side as it rises
  const P = []; for (let k = 0; k <= 16; k++) { const v = k / 16; P.push(new THREE.Vector2(0.125 * (1 - v) ** 1.1 + 0.004, v * 0.34)); }
  const geo = new THREE.LatheGeometry(P, 36), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), v = y / 0.34; pos.setX(i, pos.getX(i) + v * v * 0.17); pos.setY(i, y - v * v * v * 0.1); }
  geo.computeVertexNormals();
  const cone = new THREE.Mesh(geo, red); g.add(cone);
  // the fur brim: a lumpy torus
  const tg = new THREE.TorusGeometry(0.122, 0.03, 14, 48), tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i), n = 1 + 0.07 * Math.sin(x * 90) * Math.cos(y * 80 + z * 60); tp.setXYZ(i, x * (1 + (n - 1) * 0.3), y * n, z); }
  tg.computeVertexNormals();
  const brim = new THREE.Mesh(tg, fur); brim.rotation.x = Math.PI / 2; brim.scale.set(1, 1, 0.9); g.add(brim);
  const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 3), fur); pom.position.set(0.18, 0.21, 0); g.add(pom);
  g.scale.setScalar(scale);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

const bone = (root, re) => { let b = null; root.traverse(o => { if (!b && re.test(o.name)) b = o; }); return b; };
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S3 = new THREE.Vector3();

// a Santa hat on a rig's head, placed in world space from the head bone (call after every animate: it follows the head).
// The hat takes the head's own tilt: of the bone's axes, the one nearest world-up is the head's up, the one nearest the
// body's forward is its forward (works whatever axis convention the rig's bones use)
export function hatOn(rig, hat, { up = 0.17, fwd = -0.02, tilt = 0.18, side = 0.0, size = 0.9 } = {}) {
  const head = bone(rig.root, /Head/i); if (!head) return null;
  const scene = rig.root.parent; if (scene && hat.parent !== scene) scene.add(hat);
  rig.root.updateMatrixWorld(true);
  head.getWorldPosition(V); head.getWorldQuaternion(Q);
  const ry = rig.root.rotation.y, bodyF = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)), wUp = new THREE.Vector3(0, 1, 0);
  const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map(a => a.applyQuaternion(Q));
  const best = ref => { let m = null, d = -2; for (const a of axes) for (const s of [1, -1]) { const v = a.clone().multiplyScalar(s), k = v.dot(ref); if (k > d) { d = k; m = v; } } return m; };
  const u = best(wUp), f0 = best(bodyF), f = f0.clone().addScaledVector(u, -f0.dot(u)).normalize(), r = new THREE.Vector3().crossVectors(u, f);
  const basis = new THREE.Matrix4().makeBasis(r, u, f);
  const q = new THREE.Quaternion().setFromRotationMatrix(basis).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, 0, side)));
  hat.position.copy(V).addScaledVector(u, up).addScaledVector(f, fwd);
  hat.quaternion.copy(q); hat.scale.setScalar(size);
  return hat;
}

// the trophy in the right hand (the bat is hidden): kept upright in the world whatever the hand does (call every frame after animate)
export function holdTrophy(rig, trophy, { lift = 0.0, size = 1.15, tilt = 0.12, off = [0, 0, 0] } = {}) {
  const hand = bone(rig.root, /R_Hand|hand\.?R/i); if (!hand) return;
  rig.root.traverse(o => { if (/Bat/i.test(o.name) && o !== hand) o.visible = false; });
  if (trophy.parent !== rig.root.parent && rig.root.parent) rig.root.parent.add(trophy);
  rig.root.updateMatrixWorld(true);
  hand.getWorldPosition(V);
  trophy.position.copy(V).add(new THREE.Vector3(off[0], -trophy.userData.stemY * size + lift + off[1], off[2]));
  trophy.rotation.set(tilt, rig.root.rotation.y, 0, 'YXZ');
  trophy.scale.setScalar(size);
}

// a decorated tree: four snowy tiers, a gold star, lights (bulbs = emissive instanced spheres), baubles; returns { group, lights }
export function makeTree(h = 3.2, seed = 3) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const g = new THREE.Group();
  const leaf = new THREE.MeshStandardMaterial({ color: 0x14361f, roughness: 0.9, flatShading: true });
  const snow = new THREE.MeshStandardMaterial({ color: 0xeef3ff, roughness: 0.95, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 1 })); trunk.position.y = 0.25; g.add(trunk);
  const tiers = 5, pts = [];
  for (let k = 0; k < tiers; k++) {
    const y0 = 0.35 + k * h * 0.17, r = h * 0.36 * (1 - k / (tiers + 0.6)), th = h * 0.3;
    const cg = new THREE.ConeGeometry(r, th, 14, 2), cp = cg.attributes.position;
    for (let i = 0; i < cp.count; i++) { const y = cp.getY(i); if (y < -th / 2 + 0.01) { cp.setY(i, y + (rnd() - 0.5) * 0.12); cp.setX(i, cp.getX(i) * (0.92 + rnd() * 0.16)); cp.setZ(i, cp.getZ(i) * (0.92 + rnd() * 0.16)); } }
    cg.computeVertexNormals();
    const c = new THREE.Mesh(cg, leaf); c.position.y = y0 + th / 2; g.add(c);
    const sc = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, th * 0.42, 14, 1), snow); sc.position.y = y0 + th * 0.79; g.add(sc);
    for (let n = 0; n < 16 + (tiers - k) * 5; n++) { const a = rnd() * Math.PI * 2, v = 0.15 + rnd() * 0.75; const rr = r * (1 - v) * 1.02 + 0.03; pts.push([Math.cos(a) * rr, y0 + th * v, Math.sin(a) * rr, n % 5]); }
  }
  const top = 0.35 + (tiers - 1) * h * 0.17 + h * 0.3;
  const st = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.08 : 0.2; st[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(st, { depth: 0.04, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xffd56a, emissive: 0xffb428, emissiveIntensity: 2.5 }));
  star.position.set(0, top + 0.08, -0.02); g.add(star);
  const cols = [0xff3030, 0x30ff60, 0x3a8cff, 0xffc030, 0xff50d0];
  const lights = cols.map((c, ci) => {
    const list = pts.filter(p => p[3] === ci);
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.6), toneMapped: false });
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), m, list.length);
    list.forEach(([x, y, z], i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z))); g.add(im);
    return { m, base: new THREE.Color(c).multiplyScalar(2.6) };
  });
  // a few baubles
  const bm = [0xb3121c, 0xd8a53a, 0x1a4fb3].map(c => new THREE.MeshStandardMaterial({ color: c, metalness: 0.6, roughness: 0.25 }));
  for (let n = 0; n < 26; n++) { const p = pts[(n * 7) % pts.length]; const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), bm[n % 3]); b.position.set(p[0] * 1.04, p[1] - 0.05, p[2] * 1.04); g.add(b); }
  g.traverse(o => { if (o.isMesh && !o.isInstancedMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const glow = new THREE.PointLight(0xffb060, 6, 7, 1.6); glow.position.set(0, h * 0.45, 0.8); g.add(glow);
  return { group: g, lights, star, glow };
}
export function twinkle(T, t) { T.lights.forEach((L, i) => L.m.color.copy(L.base).multiplyScalar(0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.7)))); }

export function presents(seed = 9) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const g = new THREE.Group();
  const C = [[0xa8101a, 0xf2d06a], [0x1a5a2c, 0xe8e8e8], [0x1c3a8a, 0xd8a53a], [0x5a1a6a, 0xf2f2f2]];
  for (let k = 0; k < 5; k++) {
    const [c, r] = C[k % 4], w = 0.25 + rnd() * 0.25, h = 0.18 + rnd() * 0.2, d = 0.25 + rnd() * 0.2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })); b.position.set((k - 2) * 0.42 + rnd() * 0.1, h / 2, rnd() * 0.3); b.rotation.y = rnd() * 0.8;
    const rm = new THREE.MeshStandardMaterial({ color: r, roughness: 0.35, metalness: 0.3 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, h + 0.01, 0.04), rm), r2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, h + 0.01, d + 0.01), rm); b.add(r1, r2);
    g.add(b);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// soft snow ground with drifts (a displaced plane)
export function snowGround(size = 60, seed = 2) {
  const geo = new THREE.PlaneGeometry(size, size, 120, 120); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 0.06 * Math.sin(x * 0.9 + seed) * Math.cos(z * 0.7) + 0.03 * Math.sin(x * 3.1 + z * 2.3)); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xdfe8f8, roughness: 0.92 })); m.receiveShadow = true; return m;
}
