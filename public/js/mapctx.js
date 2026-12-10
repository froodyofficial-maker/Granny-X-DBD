// The template context (walls, windows, pallets, props in a cell's rotated frame), shared by map.js and the themed
// maps' own files (kept apart from map.js so those files don't import map.js: no import cycle through themes.js).
export const T = 0.18; // wall half-thickness

// ---------- template context: place walls, windows, barricades, props in a rotated local frame ----------
export function makeCtx(M, R, cx, cz, rot) {
  const rp = (x, z) => {
    switch (rot) {
      case 1: return [cx - z, cz + x];
      case 2: return [cx - x, cz - z];
      case 3: return [cx + z, cz - x];
      default: return [cx + x, cz + z];
    }
  };
  const odd = rot % 2 === 1;
  const rax = a => (odd ? (a === 'x' ? 'z' : 'x') : a);
  const C = {
    rp,
    box(x, z, hx, hz, h, kind = 'crate', style = 'wood') {
      const [wx, wz] = rp(x, z);
      const b = { x: wx, z: wz, hx: odd ? hz : hx, hz: odd ? hx : hz, h, kind, style };
      M.boxes.push(b); return b;
    },
    circle(x, z, r, h, kind = 'rock') {
      const [wx, wz] = rp(x, z);
      const c = { x: wx, z: wz, r, h, kind, s: R.range(0.85, 1.2), rot: R.range(0, 6.28) };
      M.circles.push(c);
      if (kind === 'tree') M.trees.push(c); else if (kind === 'rock') M.rocks.push(c); else (M.props ||= []).push(c);
      return c;
    },
    seg(x1, z1, x2, z2, style, h = 3) {
      const [a1, b1] = rp(x1, z1), [a2, b2] = rp(x2, z2);
      const len = Math.hypot(a2 - a1, b2 - b1);
      if (len < 0.05) return;
      const vert = Math.abs(a1 - a2) < Math.abs(b1 - b2);
      M.boxes.push({
        x: (a1 + a2) / 2, z: (b1 + b2) / 2,
        hx: vert ? T : len / 2 + T, hz: vert ? len / 2 + T : T,
        h: h * R.range(0.82, 1.05), kind: 'wall', style,
      });
    },
    windowWall(x1, z1, x2, z2, style, f = 0.5, w = 1.5, h = 3) {
      const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
      const cxl = x1 + dx * f, czl = z1 + dz * f;
      C.seg(x1, z1, cxl - ux * w / 2, czl - uz * w / 2, style, h);
      C.seg(cxl + ux * w / 2, czl + uz * w / 2, x2, z2, style, h);
      const [wx, wz] = rp(cxl, czl);
      const along = Math.abs(ux) > Math.abs(uz) ? 'x' : 'z';
      const wAlongWorld = rax(along);
      const sill = { x: wx, z: wz, hx: wAlongWorld === 'x' ? w / 2 : 0.22, hz: wAlongWorld === 'z' ? w / 2 : 0.22, h: 0.95, kind: 'sill', style };
      M.boxes.push(sill);
      M.visual.push({ type: 'lintel', x: wx, z: wz, hx: sill.hx === 0.22 ? T : sill.hx, hz: sill.hz === 0.22 ? T : sill.hz, y0: 2.15, y1: h * 0.95, style });
      M.windows.push({ id: M.windows.length, x: wx, z: wz, axis: wAlongWorld === 'x' ? 'z' : 'x', half: w / 2 });
    },
    doorWall(x1, z1, x2, z2, style, f = 0.5, w = 1.9, barricade = false, h = 3) {
      const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
      const cxl = x1 + dx * f, czl = z1 + dz * f;
      C.seg(x1, z1, cxl - ux * w / 2, czl - uz * w / 2, style, h);
      C.seg(cxl + ux * w / 2, czl + uz * w / 2, x2, z2, style, h);
      if (barricade) {
        const along = Math.abs(ux) > Math.abs(uz) ? 'x' : 'z';
        C.barricade(cxl, czl, along === 'x' ? 'z' : 'x', w / 2 - T);
      }
    },
    barricade(x, z, crossAxisLocal, half = 0.9) {
      const [wx, wz] = rp(x, z);
      M.bars.push({ id: M.bars.length, x: wx, z: wz, axis: rax(crossAxisLocal), half, lean: R() < 0.5 ? 1 : -1 });
    },
  };
  return C;
}
