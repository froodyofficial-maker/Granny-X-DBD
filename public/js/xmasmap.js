// 1.8.0: "Mistletoe Lane" (map id 'xmas'): a little neighbourhood that was celebrating Christmas when she came. Same 5x5
// cell layout as the other outdoor maps (loops, generators, hooks and exits play the same), with houses you can walk into
// (two rooms, a front and a back door, windows to vault), yards, a garage, the town tree in the square, and what she left:
// families dead at the dinner table, a body under the tree among the presents, carolers in the snow, Santa dragged across a
// yard with his sack full of organs, guts hung on a fence like tinsel... Collision lives here; xmasworld.js draws it all.
// Set pieces are M.visual entries { type: 'xg', k, x, z, yaw, ... } (world position, facing); houses are M.xhouses.
import { makeCtx } from './mapctx.js';

const H = 3.0; // house wall height (the roofs sit on it: no random heights here)
const FIX = Object.assign(() => 0.5, { range: (a, b) => (a <= 1 && b >= 1 ? 1 : (a + b) / 2), int: a => a, pick: a => a[0], shuffle: a => a });

// a fixed-height context sharing the cell's frame (C.rp tells us the cell's centre and rotation)
function frame(M, C) {
  const [cx, cz] = C.rp(0, 0), [ax, az] = C.rp(1, 0);
  const rot = Math.round(ax - cx) === 1 ? 0 : Math.round(az - cz) === 1 ? 1 : Math.round(ax - cx) === -1 ? 2 : 3;
  const [fx, fz] = C.rp(0, 1), dyaw = Math.atan2(fx - cx, fz - cz); // local +z in the world
  const F = makeCtx(M, FIX, cx, cz, rot);
  F.rot = rot; F.dyaw = dyaw;
  F.put = (k, x, z, yaw = 0, extra = {}) => { const [wx, wz] = C.rp(x, z); const v = { type: 'xg', k, x: wx, z: wz, yaw: yaw + dyaw, ...extra }; M.visual.push(v); return v; };
  F.rect = (x0, z0, x1, z1) => { const [a, b] = C.rp(x0, z0), [c, d] = C.rp(x1, z1); return { x0: Math.min(a, c), z0: Math.min(b, d), x1: Math.max(a, c), z1: Math.max(b, d) }; };
  F.furn = (x, z, hx, hz, h, what) => { const b = F.box(x, z, hx, hz, h, 'furn', what); return b; };
  // a set piece you bump into (snowmen, the lawn reindeer...)
  F.prop = (k, x, z, yaw, r, h, extra) => { F.circle(x, z, r, h, 'xpost'); return F.put(k, x, z, yaw, extra); };
  // a straight wall with openings: [{ at (0..1 along), w, kind: 'door' | 'window' }]
  F.wall = (x1, z1, x2, z2, style, open = []) => {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    let t0 = 0;
    for (const o of open.slice().sort((a, b) => a.at - b.at)) {
      const a = o.at * len - o.w / 2, b = o.at * len + o.w / 2;
      F.seg(x1 + ux * t0, z1 + uz * t0, x1 + ux * a, z1 + uz * a, style, H);
      const mx = x1 + ux * o.at * len, mz = z1 + uz * o.at * len, [wx, wz] = C.rp(mx, mz);
      const alongX = Math.abs(C.rp(ux, uz)[0] - C.rp(0, 0)[0]) > 0.5; // the wall runs along world x
      const hx = alongX ? o.w / 2 : 0.18, hz = alongX ? 0.18 : o.w / 2;
      if (o.kind === 'window') {
        M.boxes.push({ x: wx, z: wz, hx: alongX ? o.w / 2 : 0.22, hz: alongX ? 0.22 : o.w / 2, h: 0.95, kind: 'sill', style });
        M.windows.push({ id: M.windows.length, x: wx, z: wz, axis: alongX ? 'z' : 'x', half: o.w / 2 });
      }
      M.visual.push({ type: 'lintel', x: wx, z: wz, hx, hz, y0: o.kind === 'window' ? 2.15 : 2.2, y1: H, style });
      (M.xopen ||= []).push({ x: wx, z: wz, alongX, w: o.w, kind: o.kind, style });
      t0 = b;
    }
    F.seg(x1 + ux * t0, z1 + uz * t0, x2, z2, style, H);
  };
  return F;
}

// the house: 10 x 7 m, living room (left) and dining room (right), a door between them, front door into the living room,
// back door out of the dining room. scenes: which horror is in which room
function house(M, C, R, style, scene) {
  const F = frame(M, C);
  const x0 = -6, x1 = 4, z0 = -3.5, z1 = 3.5, px = -1;
  F.wall(x0, z1, x1, z1, style, [{ at: 0.15, w: 1.9, kind: 'door' }, { at: 0.75, w: 1.5, kind: 'window' }]); // front
  F.wall(x0, z0, x1, z0, style, [{ at: 0.25, w: 1.5, kind: 'window' }, { at: 0.85, w: 1.9, kind: 'door' }]); // back
  F.wall(x0, z0, x0, z1, style, [{ at: 0.72, w: 1.5, kind: 'window' }]); // left (the window by the front)
  F.wall(x1, z0, x1, z1, style); // right
  F.wall(px, z0, px, z1, 'paper', [{ at: 0.5, w: 1.9, kind: 'door' }]); // between the rooms
  M.xhouses ||= [];
  const hs = { ...F.rect(x0, z0, x1, z1), ridgeX: F.rot % 2 === 0, style, h: H, rooms: [F.rect(x0, z0, px, z1), F.rect(px, z0, x1, z1)], seed: R() * 1000 | 0,
    door: F.rp(x0 + 10 * 0.15, z1 + 0.25), yaw: F.dyaw, paper: R.int(0, 2) };
  M.xhouses.push(hs);
  // living room: fireplace on the left wall, the tree in the back corner, a sofa facing the fire
  F.furn(-5.62, -1.7, 0.38, 0.85, 1.25, 'fireplace'); F.put('fireplace', -5.62, -1.7, Math.PI / 2);
  F.circle(-2.0, -2.55, 0.6, 3, 'xtree'); F.put('itree', -2.0, -2.55, 0);
  F.furn(-3.4, 0.5, 0.95, 0.42, 0.85, 'sofa'); F.put('sofa', -3.4, 0.5, -Math.PI / 2 * 0 + Math.PI);
  // dining room: the table with the family round it, a sideboard
  F.furn(1.6, 0, 1.25, 0.95, 0.8, 'table'); F.put('dinner', 1.6, 0, 0, { scene: scene.dinner });
  F.furn(3.62, 1.6, 0.26, 0.9, 0.95, 'sideboard'); F.put('sideboard', 3.62, 1.6, -Math.PI / 2);
  // what's in the living room
  F.put(scene.living, -2.6, -1.6, R() * 0.6 - 0.3);
  F.put('wallmsg', -5.47, -1.7, Math.PI / 2, { msg: scene.msg, y: 2.2 }); // on the chimney breast above the fireplace (its front face is at -5.49)
  F.put('lamp', -3.4, -0.2, 0); F.put('lamp', 1.6, 0.2, 0, { candles: true });
  // outside: porch light + wreath by the front door, lights along the eaves (drawn from M.xhouses), a path to the street
  F.put('wreath', x0 + 10 * 0.15, z1 + 0.22, 0, { door: scene.wreath });
  F.put('porch', x0 + 10 * 0.15 + 1.2, z1 + 0.25, 0);
  // a pallet by the side fence, a hedge to loop round
  F.seg(6.0, -7.2, 6.0, -2.4, 'picket', 1.15); F.barricade(6.0, -1.5, 'x', 0.9);
  F.box(-7.4, 5.6, 0.45, 1.6, 1.3, 'wall', 'hedge');
  return F;
}

const HOUSE_STYLES = ['siding', 'sidingb', 'sidingr', 'sidingg', 'brick'];
// a front-garden decoration you bump into
function yardProp(F, R, x, z) {
  const k = R.pick(['snowman', 'reindeer', 'inflatable']);
  if (k === 'snowman') F.prop(k, x, z, R() * 6.28, 0.6, 1.9, { head: R() < 0.5 });
  else if (k === 'reindeer') F.prop(k, x, z, R() * 6.28, 0.55, 1.6, { gore: R() < 0.5 });
  else F.prop(k, x, z, R() * 6.28, 0.8, 0.6, { burst: R() < 0.5 });
}

const SCENES = {
  // a house: who died where (rooms) and the writing on the wall
  pick(R) {
    return { dinner: R.pick(['family', 'family', 'santa']), living: R.pick(['treebody', 'presents', 'stockings']), msg: R.pick(['SHE HEARD YOU', 'MERRY CHRISTMAS', 'NAUGHTY', 'SILENT NIGHT', 'HO HO HO']), wreath: R() < 0.5 ? 'hand' : 'plain' };
  },
};

export const xmasTheme = {
  name: 'Mistletoe Lane', style: 'siding', boundary: 'boards', center: 'square',
  // a street grid: mostly houses, facing each other across the streets (orient), a few trees in the gardens
  names: ['home', 'home2', 'home', 'home2', 'garage', 'home', 'home2', 'yard', 'carolers', 'santa', 'home', 'garage'],
  scatter: { n: 12, tree: 1 },
  grid: true, gateXs: [-30, -10, 10, 30],
  orient(t, cx, cz, R) {
    if (!['home', 'home2', 'garage'].includes(t)) return null;
    // rows at z -40/-20 face the street at -30, rows at 20/40 the one at 30, the middle row either way (rot 0 = +z, 2 = -z)
    return cz < -30 ? 0 : cz < -10 ? 2 : cz < 10 ? R.pick([0, 2]) : cz < 30 ? 0 : 2;
  },
  templates(S, M, R) {
    return {
      home(C) {
        house(M, C, R, R.pick(HOUSE_STYLES), SCENES.pick(R));
        const F = frame(M, C);
        yardProp(F, R, -5.6, 6.8);
        F.put('canes', -4.5, 4.6, 0);
        return { G: [7.2, 1.6], C: [2.5, 6.8], trees: [[8, -7.8]] };
      },
      home2(C) {
        const F = house(M, C, R, R.pick(HOUSE_STYLES), SCENES.pick(R));
        F.put('car', 1.5, 7.0, Math.PI / 2, { body: R() < 0.7 }); F.box(1.5, 7.0, 2.25, 0.95, 1.5, 'furn', 'car');
        F.prop('snowman', -8.0, -2.4, R() * 6.28, 0.6, 1.9, { head: R() < 0.5 });
        return { G: [7.2, 1.6], C: [-3.5, 6.9], trees: [[8, -7.8]] };
      },
      // a front garden without a house: snowman built round someone, a deflated Santa, a pile under the hedge
      yard(C) {
        const F = frame(M, C);
        F.box(-1.8, 0, 1.6, 0.5, 1.3, 'wall', 'hedge'); F.box(2.4, 0, 1.1, 0.5, 1.3, 'wall', 'hedge'); F.barricade(0.25, 0, 'z', 0.9);
        F.prop('snowman', -4.5, 4.2, 0.4, 0.7, 1.9, { gore: true });
        F.prop('inflatable', 4.5, -4, R() * 6.28, 0.8, 0.6, { burst: true });
        F.put('pile', -5.5, -5.2, 0.3); F.circle(-5.5, -5.2, 0.9, 0.7, 'xpile');
        F.put('organs', 2.5, 4.5, 0); F.put('organs', -1.5, -4.0, 1.4);
        F.seg(-7, 7, -2, 7, 'picket', 1.15); F.put('garland', -4.5, 7.0, 0, { len: 5 });
        return { G: [4.5, 4.2], C: [-3.5, -3.8], trees: [[-7, -1.5]] };
      },
      // carolers round a street lamp, their song books in the snow
      carolers(C) {
        const F = frame(M, C);
        F.put('carolers', 0, 0, R() * 6.28); F.circle(0, 0, 0.25, 4, 'xpost');
        F.seg(-6.5, -3, -2, -3, 'picket', 1.15); F.seg(-6.5, -3, -6.5, 2, 'picket', 1.15); F.barricade(-1.1, -3, 'z', 0.85);
        F.put('garland', -4.25, -3, 0, { len: 4.5 });
        F.box(4.6, 2.5, 1.5, 0.5, 1.3, 'wall', 'hedge'); F.box(4.6, -2.2, 0.5, 1.4, 1.3, 'wall', 'hedge');
        F.put('organs', 3.0, -5.5, 0.6);
        return { G: [-4.5, 4.5], C: [5.5, -5.5], trees: [[7, 6]] };
      },
      // Santa dragged across a yard, his sack spilling organs; the sleigh he came in
      santa(C) {
        const F = frame(M, C);
        F.box(-1.5, 0.6, 1.4, 0.65, 1.2, 'furn', 'sleigh'); F.put('sleigh', -1.5, 0.6, 0);
        F.put('deadsanta', 2.8, -2.6, 0.8);
        F.box(3.6, 3.2, 1.6, 0.5, 1.3, 'wall', 'hedge'); F.barricade(1.15, 3.2, 'z', 0.85);
        F.seg(-6.5, -4.5, -6.5, 1.5, 'picket', 1.15); F.put('garland', -6.5, -1.5, Math.PI / 2, { len: 6 });
        F.prop('reindeer', -5, 5, 2.2, 0.55, 1.6, { gore: true });
        return { G: [-4.2, -3.6], C: [5.6, -5.8], trees: [[7, 6.5]] };
      },
      // a garage with its door up: the car, the pile in the corner, the writing on the door
      garage(C) {
        const F = frame(M, C);
        F.wall(-3.5, -3, 3.5, -3, 'brick', [{ at: 0.3, w: 1.4, kind: 'window' }]); F.wall(-3.5, -3, -3.5, 3, 'brick'); F.wall(3.5, -3, 3.5, 3, 'brick', [{ at: 0.5, w: 1.5, kind: 'door' }]);
        F.seg(-3.5, 3, -2.6, 3, 'brick', H); F.seg(2.6, 3, 3.5, 3, 'brick', H);
        M.visual.push({ type: 'lintel', ...(() => { const [x, z] = C.rp(0, 3); const odd = F.rot % 2 === 1; return { x, z, hx: odd ? 0.18 : 2.6, hz: odd ? 2.6 : 0.18 }; })(), y0: 2.4, y1: H, style: 'brick' });
        M.xhouses ||= []; M.xhouses.push({ ...F.rect(-3.5, -3, 3.5, 3), ridgeX: F.rot % 2 === 0, style: 'brick', h: H, rooms: [F.rect(-3.5, -3, 3.5, 3)], garage: true, seed: 7, yaw: F.dyaw });
        F.put('car', -0.6, -0.3, 0, { body: true, garage: true }); F.box(-0.6, -0.3, 0.95, 2.25, 1.5, 'furn', 'car');
        F.put('pile', 2.5, -2.2, 0); F.circle(2.6, -2.2, 0.7, 0.7, 'xpile');
        F.put('garagemsg', 0, -2.79, 0, { msg: R.pick(['SHE HEARD YOU', 'MERRY CHRISTMAS', 'NAUGHTY']), y: 1.9 });
        F.put('lamp', 0, 0, 0, { bare: true });
        F.seg(5.5, 6.5, 5.5, 2.5, 'picket', 1.15); F.barricade(5.5, 1.6, 'x', 0.85);
        return { G: [-5.6, 5.4], C: [6.4, -5.6], trees: [[-7, -6.5]] };
      },
      open(C) {
        const F = frame(M, C);
        yardProp(F, R, -2, 2);
        F.put('organs', 2.5, -2, R() * 6.28);
        return { G: [2.5, 2.5], C: [-3.5, -4.5], trees: [[5, -5]] };
      },
      // the square: the town Christmas tree, two market stalls, the bodies tangled in the lights at its foot
      square(C) {
        const F = frame(M, C);
        F.circle(0, 0, 1.5, 9, 'xtree'); F.put('towntree', 0, 0, 0);
        F.box(-5.5, -3.5, 1.5, 0.8, 2.3, 'furn', 'stall'); F.put('stall', -5.5, -3.5, 0);
        F.box(5.5, 3.5, 1.5, 0.8, 2.3, 'furn', 'stall'); F.put('stall', 5.5, 3.5, Math.PI);
        F.barricade(-3.1, -3.5, 'z', 0.9); F.barricade(3.1, 3.5, 'z', 0.9);
        F.put('treebodies', 0, 0, 0);
        F.put('organs', -4.5, 3.5, 0.3); F.put('pile', 5.8, -4.6, 2.2); F.circle(5.8, -4.6, 0.8, 0.7, 'xpile');
        return { G: [-4.5, 5.2], C: null, trees: [] };
      },
    };
  },
  // after the cells: the streets between them (just ground), lamp posts along them, blood in the snow here and there
  extra(M, R, cells, near) {
    M.xstreets = [-10, 10, -30, 30];
    const S = M.xstreets;
    // street lamps on the corners of every crossing, hung with a wreath and lights
    for (const x of S) for (const z of S) {
      const sx = R() < 0.5 ? 1 : -1, sz = R() < 0.5 ? 1 : -1;
      for (const [ox, oz] of [[sx, sz], [-sx, -sz]]) {
        const lx = x + ox * 2.6, lz = z + oz * 2.6;
        if (near(lx, lz, 0.5)) continue;
        M.circles.push({ x: lx, z: lz, r: 0.16, h: 4, kind: 'xpost', s: 1, rot: 0 }); M.visual.push({ type: 'xg', k: 'xlamp', x: lx, z: lz, yaw: Math.atan2(-ox, -oz) });
        break;
      }
    }
    // cars parked along the kerbs (some with someone still in them)
    const spots = [];
    for (const c of S) for (const a of [-45, -20, 0, 20, 45]) for (const side of [-1, 1]) spots.push([c, a, side]);
    let cars = 0;
    for (const [c, a, side] of R.shuffle(spots)) {
      if (cars >= 9) break;
      const alongX = R() < 0.5, x = alongX ? a : c + side * 1.15, z = alongX ? c + side * 1.15 : a, hx = alongX ? 2.25 : 0.95, hz = alongX ? 0.95 : 2.25;
      if (Math.abs(x) > M.half - 6 || Math.abs(z) > M.half - 6) continue;
      let bad = near(x, z, 1.2) || near(x + (alongX ? 2 : 0), z + (alongX ? 0 : 2), 1.0) || near(x - (alongX ? 2 : 0), z - (alongX ? 0 : 2), 1.0);
      if (bad) continue;
      M.boxes.push({ x, z, hx, hz, h: 1.5, kind: 'furn', style: 'car' });
      M.visual.push({ type: 'xg', k: 'car', x, z, yaw: (alongX ? Math.PI / 2 : 0) + (side > 0 ? 0 : Math.PI), body: R() < 0.35 });
      cars++;
    }
    // inside a house or the garage (no grass, bushes or lamp posts in there; the snow stops under the roofs)
    M.isIndoors = (x, z) => (M.xhouses || []).some(h => x > h.x0 - 0.25 && x < h.x1 + 0.25 && z > h.z0 - 0.25 && z < h.z1 + 0.25);
    for (let k = 0; k < 26; k++) {
      const x = R.range(-M.half + 3, M.half - 3), z = R.range(-M.half + 3, M.half - 3);
      M.visual.push({ type: 'xg', k: 'splat', x, z, yaw: R() * 6.28, s: R.range(0.8, 2.2), cell: R.int(0, 3) });
    }
  },
};
