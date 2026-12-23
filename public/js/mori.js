// Executions ("moris"), rechoreographed for 1.9.0 with real people: six short films. Everything is a function of f (0..1 through
// RULES.execTime) so every player sees the same film. A film = place(f): where the survivor is; victim(P, f, t): their body, from
// timed keys joined by smooth curves (no snapping, no shaking); ik(f): what their hands hold; killer(f): the killer's lean, clip
// and hands (exec.js bends the arms so they really touch); shots: the camera.
// Killer's frame [r, u, f]: r to the killer's right, u up, f toward the survivor. A survivor's root is under their hips.
const cl = x => Math.max(0, Math.min(1, x));
export const ramp = (f, a, b) => cl((f - a) / (b - a));
export const sm = (f, a, b) => { const x = ramp(f, a, b); return x * x * (3 - 2 * x); };
const io = (f, a, b, c, d) => sm(f, a, b) * (1 - sm(f, c, d)); // in, hold, out
const lerp = (a, b, k) => a + (b - a) * k;
// keys [[f, { channel: value }], ...] -> f => values: monotone cubic curves, a channel keeps its last value until it is keyed again
function track(keys) {
  const ch = {}; for (const [, o] of keys) for (const k in o) ch[k] ||= [];
  const cur = {}; for (const [f, o] of keys) for (const k in ch) { if (k in o) cur[k] = o[k]; if (k in o || !ch[k].length) ch[k].push([f, cur[k] ?? 0]); }
  for (const k in ch) { const K = ch[k], n = K.length, S = []; for (let i = 0; i < n - 1; i++) S.push((K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0])); for (let i = 0; i < n; i++) { const a = S[i - 1], b = S[i]; K[i][2] = a == null || b == null || a * b <= 0 ? 0 : 2 * a * b / (a + b); } }
  return f => { const o = {}; for (const k in ch) { const K = ch[k]; let i = 0; if (f >= K[K.length - 1][0]) { o[k] = K[K.length - 1][1]; continue; } if (f <= K[0][0]) { o[k] = K[0][1]; continue; } while (f >= K[i + 1][0]) i++; const [x0, y0, m0] = K[i], [x1, y1, m1] = K[i + 1], h = x1 - x0, s = (f - x0) / h, s2 = s * s, s3 = s2 * s; o[k] = (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * y1 + (s3 - s2) * h * m1; } return o; };
}
// a living body's unrest: slow, layered, never a buzz
const live = (t, s) => Math.sin(t * 3.1 + s) * 0.5 + Math.sin(t * 5.3 + s * 2.7) * 0.3 + Math.sin(t * 1.7 + s * 4.1) * 0.35;

// ---- bodies to start from (all channels)
const Z = { tiltX: 0, tiltZ: 0, roll: 0, hipsY: 0, spineX: 0, spineY: 0, headX: 0, headY: 0, headZ: 0, shL: 0.05, shR: 0.05, shLz: 0.08, shRz: -0.08, elL: -0.2, elR: -0.2, lgL: 0, lgR: 0, lgLz: 0, lgRz: 0, knL: 0.08, knR: 0.08 };
const PRONE = { ...Z, tiltX: 1.5, hipsY: -0.8, shL: -2.7, shR: -2.35, shLz: 0.25, shRz: -0.35, elL: -0.45, elR: -0.9, lgL: 0.05, lgR: -0.12, knL: 0.25, knR: 0.5, headX: -0.4 };
const ELBOWS = { ...PRONE, spineX: -0.38, headX: -0.55, shL: -1.75, shR: -1.65, elL: -1.35, elR: -1.4, knR: 0.2 };
const FOURS = { ...Z, hipsY: -0.45, spineX: 1.18, headX: -0.5, shL: -1.2, shR: -1.25, elL: -0.15, elR: -0.12, knL: 1.52, knR: 1.52 };
const KNEEL = { ...Z, hipsY: -0.45, spineX: 0.02, knL: 1.52, knR: 1.52 };
export const downPose = P => Object.assign(P, { tiltX: 1.45, hipsY: -0.75, shL: -2.5, shR: -2.4, elL: -0.3, elR: -0.3, lgL: 0.1, lgR: -0.1, knL: 0.3, knR: 0.3, headX: -0.5, spineX: 0 });

// a shot: from f0 to the next shot's f0; the camera moves from c0 to c1 looking from l0 to l1, lens fov
const shot = (f0, c0, c1, l0, l1, fov = 45, roll = 0) => ({ f0, c0, c1, l0, l1, fov, roll });
const P_ = f => ({ side: 0, y: 0, yaw: Math.PI, ...f });

// ================================================================ Granny: Bedtime Trap
// she takes them by the hair, bends their head back to make them look at the trap, and puts their face in it
const gV = track([
  [0, PRONE], [0.07, { ...PRONE, shL: -2.2, elL: -1.2, shR: -2.85, elR: -0.3, knL: 0.7, headX: -0.55 }],
  [0.16, FOURS], [0.245, { ...KNEEL, spineX: -0.08, headX: -0.5, shL: -2.2, shR: -2.2, elL: -1.9, elR: -1.9, shLz: 0.35, shRz: -0.35 }],
  [0.4, { spineX: -0.14, headX: -0.58, headZ: 0.08 }], [0.49, { spineX: -0.3, headX: -0.62, headZ: -0.05 }],
  [0.55, { spineX: 1.95, headX: -0.1, headZ: 0, hipsY: -0.5, tiltX: 0.18, shL: -1.35, shR: -1.35, elL: -0.7, elR: -0.7, shLz: 0.35, shRz: -0.35 }], [0.575, { spineX: 1.84 }], [0.61, { spineX: 1.95, hipsY: -0.5 }],
  [0.74, { spineX: 1.95, headX: -0.08, shL: -1.35, shR: -1.35 }], [0.84, { spineX: 1.98, headX: 0.02, hipsY: -0.53, shL: -1.65, shR: -1.05, elL: -0.35, elR: -0.95, shLz: 0.5, shRz: -0.45, lgL: 0.05, lgR: 0.12 }], [1, { hipsY: -0.54 }],
]);
const GY = 1.2; // they end up side-on to her: her hand reaches their hair, and their legs aren't in her skirt
const gP = track([[0, { d: 1.45, yaw: 0 }], [0.1, { d: 1.25, yaw: 0.25 }], [0.24, { d: 0.66, yaw: GY }], [0.5, { d: 0.64 }], [0.56, { d: 0.68 }], [1, { d: 0.68, yaw: GY }]]);
export const TRAP = [-0.66 * Math.sin(GY), 0, 0.68 + 0.66 * Math.cos(GY)]; // where the trap lies [r, u, f]

// ================================================================ Grandpa: Last Round
// rolled over with his boot, they back away on their elbows with a hand up; two shells
const paV = track([
  [0, PRONE], [0.05, { ...PRONE, headY: 0.6, spineX: -0.15, knL: 0.9, shR: -1.7, elR: -1.4, shL: -1.6, elL: -1.3 }],
  [0.19, { ...PRONE, roll: Math.PI, spineX: 0.5, headX: 0.35, headY: 0, shL: 0.65, shR: 0.6, shLz: 0.35, shRz: -0.35, elL: -0.75, elR: -0.8, lgL: -1.0, knL: 1.55, lgR: -0.45, knR: 0.8 }],
  [0.25, { lgL: -0.5, knL: 0.85, lgR: -1.05, knR: 1.6 }], [0.33, { shR: -1.25, elR: -0.75, shRz: -0.1, lgL: -1.05, knL: 1.6, lgR: -0.55, knR: 0.95, headX: 0.4 }],
  [0.44, { shR: -1.45, elR: -0.85, shL: -1.15, elL: -1.15, shLz: 0.1, headY: 0.55, headX: 0.3, spineX: 0.36, lgR: -1.0, knR: 1.5 }], [0.479, {}],
  [0.496, { spineX: -0.1, headX: 0.5, headY: 0.2, shL: -0.85, shR: -0.75, shLz: 0.95, shRz: -1.05, elL: -0.35, elR: -0.3, lgL: -0.7, knL: 0.7, lgR: -0.6, knR: 0.6 }],
  [0.53, { spineX: 0.02, headX: -0.2, shL: -0.2, shR: -0.15, shLz: 1.15, shRz: -1.2, lgL: -0.75, knL: 1.3, lgR: -0.12, knR: 0.25 }],
  [0.62, { headX: 0.12, headY: 0.05, elR: -0.8 }], [0.69, { headX: 0.42, spineX: 0.1, shR: -0.95, shRz: -0.45, elR: -0.95 }], [0.739, { headX: 0.45 }],
  [0.752, { headX: -0.5, headZ: 0.25, spineX: -0.06 }], [0.79, { headX: -0.12, headZ: 0.45, headY: 0.5, shR: -0.15, shRz: -1.15, elR: -0.35, spineX: 0 }], [0.88, { lgL: -0.45, knL: 0.95, lgLz: 0.12 }], [1, { lgL: -0.38, knL: 0.8, lgLz: 0.22 }],
]);
const paP = track([[0, { d: 1.4 }], [0.17, { d: 1.45 }], [0.44, { d: 1.78 }], [0.48, { d: 1.78 }], [0.52, { d: 1.92 }], [0.74, { d: 1.92 }], [0.77, { d: 1.98 }], [1, { d: 1.98 }]]);

// ================================================================ Slendrina: Look at Me
// they look up and she is there; something lifts them to her face and holds them there, choking; then the head turns, all the way
const slV = track([
  [0, PRONE], [0.08, ELBOWS], [0.15, { ...FOURS, spineX: 0.75, headX: -0.7 }], [0.23, { ...Z, spineX: -0.04, headX: -0.18, shL: -1.35, shR: -1.35, elL: -1.5, elR: -1.5, shLz: 0.2, shRz: -0.2, lgL: 0.1, lgR: 0.02, knL: 0.35, knR: 0.25 }],
  [0.5, { headX: -0.14, headZ: 0.05, knL: 0.5, lgL: 0.18 }], [0.7, { headX: -0.02, knL: 0.3, knR: 0.28, lgL: 0.08, elL: -1.2, elR: -1.2 }], [0.716, {}],
  [0.732, { headY: 1.35, headZ: 0.3, headX: 0.1 }], [0.77, { headY: 1.2, headZ: 0.5, headX: 0.42, shL: 0.05, shR: 0.02, elL: -0.15, elR: -0.12, lgL: 0, knL: 0.15, knR: 0.12, shLz: 0.1, shRz: -0.1 }],
  [0.805, { hipsY: -0.12, lgL: -0.35, lgR: -0.3, knL: 0.75, knR: 0.65, spineX: 0.2 }], [0.855, { hipsY: -0.52, lgL: -0.9, lgR: -0.75, knL: 1.85, knR: 1.7, spineX: 0.3, tiltX: -0.12, headX: 0.5 }],
  [0.905, { tiltX: -1.2, hipsY: -0.74, lgL: -0.85, lgR: -0.5, knL: 1.5, knR: 1.0, spineX: 0.12, shLz: 0.6, shRz: -0.7, shL: 0.1, shR: -0.3, headX: -0.1 }],
  [0.93, { tiltX: -1.52, hipsY: -0.8, spineX: 0, headX: -0.18, headZ: 0.2, headY: 1.15 }], [0.955, { knL: 1.15, lgL: -0.62, knR: 0.55, lgR: -0.22, shL: -0.1, shR: -0.25, shLz: 0.85, shRz: -0.95 }], [1, { knL: 1.0, lgL: -0.5, lgLz: 0.3 }],
]);
const slP = track([[0, { d: 1.75, y: 0 }], [0.09, { d: 1.6, y: 0 }], [0.17, { d: 1.15, y: 0 }], [0.24, { d: 0.92, y: 0.12 }], [0.32, { d: 0.82, y: 0.3 }], [0.55, { d: 0.78, y: 0.34 }], [0.755, { d: 0.78, y: 0.34 }], [0.8, { d: 0.82, y: 0 }], [0.86, { d: 0.95 }], [0.93, { d: 1.16 }], [1, { d: 1.16 }]]);

// ================================================================ Angeline: Hush Now
// gathered up on their knees and rocked against her, her hand going over their hair; then the other hand
const anV = track([
  [0, PRONE], [0.08, ELBOWS], [0.17, { ...FOURS, spineX: 0.7, headX: -0.6 }], [0.25, { ...KNEEL, spineX: 0.1, headX: 0.05, headZ: 0.12, headY: 0.35, shL: -1.05, shR: -1.05, elL: -0.9, elR: -0.9 }],
  [0.4, { spineX: 0.14, headX: 0.14, headZ: 0.22, headY: 0.6, shL: -0.35, shR: -0.3, elL: -0.4, elR: -0.4 }], [0.5, { shL: -0.02, shR: 0, elL: -0.2, elR: -0.18, spineX: 0.16 }], [0.54, {}],
  [0.558, { spineX: -0.3, headX: -0.62, headY: 0.15, headZ: 0, shL: -0.3, shR: -0.35, shLz: 0.6, shRz: -0.65, elL: -0.7, elR: -0.75 }], [0.62, { spineX: -0.2, headX: -0.5, shLz: 0.35, shRz: -0.35 }],
  [0.72, { spineX: 0.02, headX: -0.1, shL: -0.1, shR: -0.05, elL: -0.35, elR: -0.3, shLz: 0.15, shRz: -0.12 }], [0.8, { spineX: 0.2, headX: 0.4, headZ: -0.2, hipsY: -0.5, lgL: -0.1, lgR: -0.12, knL: 1.72, knR: 1.74 }],
  [0.86, { hipsY: -0.6, lgL: -0.42, lgR: -0.36, knL: 2.05, knR: 2.0, spineX: 0.42, headX: 0.55, tiltZ: 0.12 }], [0.915, { tiltZ: 1.12, spineX: 0.45, headZ: 0.25, shL: -0.5, shR: -0.6 }],
  [0.94, { tiltZ: 1.46, headZ: 0.42, headX: 0.35 }], [1, { spineX: 0.38, lgL: -0.6, lgR: -0.42, knL: 1.8, knR: 1.65, shL: -0.7, shR: -0.35, elR: -0.7 }],
]);
const anP = track([[0, { d: 1.95 }], [0.1, { d: 1.8 }], [0.25, { d: 0.9 }], [0.4, { d: 0.84 }], [0.54, { d: 0.84 }], [0.56, { d: 0.8 }], [0.62, { d: 0.84 }], [0.8, { d: 0.9 }], [0.94, { d: 1.02 }], [1, { d: 1.02 }]]);

// ================================================================ Nosferatu: The Last Feed
// hauled up against him from behind, the head drawn aside, and drunk; torn open and let go
const noV = track([
  [0, PRONE], [0.06, { ...PRONE, shR: -2.8, elR: -0.3, headX: -0.5, knL: 0.7 }], [0.14, FOURS], [0.22, { ...Z, spineX: -0.1, headX: -0.1, hipsY: -0.05, knL: 0.22, knR: 0.3, lgL: -0.08, lgR: -0.14, shL: -1.0, shR: -0.9, elL: -1.5, elR: -1.5 }],
  [0.3, { headZ: 0.42, headX: -0.12, headY: 0.18, spineX: -0.12 }], [0.322, {}], [0.345, { spineX: -0.24, headX: -0.3, headZ: 0.52, shLz: 0.3, shRz: -0.35 }], [0.42, { spineX: -0.14, headX: -0.18 }],
  [0.6, { hipsY: -0.1, knL: 0.42, knR: 0.5, lgL: -0.2, lgR: -0.24, shL: -0.35, shR: -0.2, elL: -0.7, elR: -0.6, headX: 0.02 }], [0.78, { hipsY: -0.15, knL: 0.55, knR: 0.6, lgL: -0.26, lgR: -0.3, shL: 0.02, shR: 0.05, elL: -0.15, elR: -0.12, headX: 0.12, shLz: 0.1, shRz: -0.1 }],
  [0.8, {}], [0.82, { headZ: 0.75, headX: -0.35, headY: 0.45, spineX: -0.2 }], [0.855, { hipsY: -0.42, knL: 1.45, knR: 1.3, lgL: -0.62, lgR: -0.55, spineX: 0.25, headX: 0.35, tiltX: 0.15 }],
  [0.905, { tiltX: 1.0, hipsY: -0.68, knL: 1.0, knR: 0.8, lgL: -0.25, lgR: -0.1, shL: -0.9, shR: -0.4, spineX: 0.12 }], [0.935, { tiltX: 1.5, hipsY: -0.8, knL: 0.4, knR: 0.22, lgL: -0.02, lgR: 0.02, spineX: 0, headX: -0.08, headY: 1.0, headZ: 0.1, shL: -2.0, shLz: 0.5, elL: -1.0, shR: -0.25, shRz: -0.45, elR: -0.3 }], [0.96, { spineX: -0.03 }], [1, { spineX: 0, knL: 0.5 }],
]);
const noP = track([[0, { d: 1.55 }], [0.12, { d: 1.35 }], [0.22, { d: 0.6 }], [0.3, { d: 0.57 }], [0.8, { d: 0.57 }], [0.86, { d: 0.72 }], [0.935, { d: 1.3 }], [1, { d: 1.32 }]]);

// ================================================================ Slendrina's Father: Into the Trees
// tendrils take a wrist, a wrist, an ankle, an ankle, and lift them up to a face with nothing on it
const faV = track([
  [0, PRONE], [0.09, ELBOWS], [0.17, { ...FOURS, spineX: 0.5, headX: -0.75, shL: -1.6, shR: -1.6 }], [0.27, { ...Z, spineX: -0.1, headX: -0.35, shL: -0.5, shR: -0.5, shLz: 1.25, shRz: -1.25, elL: -0.35, elR: -0.35, lgL: 0.1, lgR: 0.1, lgLz: 0.16, lgRz: -0.16, knL: 0.35, knR: 0.3 }],
  [0.42, { headX: -0.42, shLz: 1.4, shRz: -1.4, lgLz: 0.26, lgRz: -0.26, shL: -0.35, shR: -0.35 }], [0.58, { headX: -0.3, spineX: -0.06 }], [0.615, {}],
  [0.635, { spineX: -0.42, headX: -0.7, shL: 0.1, shR: 0.1, lgL: -0.35, lgR: -0.3, knL: 0.7, knR: 0.6 }], [0.68, { spineX: -0.24, headX: -0.4 }], [0.78, { spineX: 0.24, headX: 0.5, headZ: 0.2, lgL: 0.02, lgR: 0.05, knL: 0.15, knR: 0.15, shL: -0.2, shR: -0.2 }], [0.85, { shLz: 1.3, shRz: -1.3 }],
  [0.885, { shLz: 0.7, shRz: -0.75, lgLz: 0.08, lgRz: -0.08, tiltX: -0.05 }], [0.912, { hipsY: -0.1, lgL: -0.3, lgR: -0.25, knL: 0.6, knR: 0.55, headX: 0.6 }], [0.94, { hipsY: -0.58, lgL: -0.95, lgR: -0.8, knL: 1.8, knR: 1.65, tiltX: -0.42, spineX: 0.35 }],
  [0.976, { tiltX: -1.36, hipsY: -0.78, spineX: 0.08, headX: -0.05, knL: 1.3, lgL: -0.7, knR: 0.8, lgR: -0.35, shL: -0.2, shR: -0.4, shLz: 1.0, shRz: -0.9 }], [0.99, { tiltX: -1.52, hipsY: -0.8, spineX: 0, headX: -0.15, headY: 0.7 }], [1, { knL: 1.05, lgL: -0.55, knR: 0.6 }],
]);
const faP = track([[0, { d: 1.95, y: 0 }], [0.12, { d: 1.8, y: 0 }], [0.22, { d: 1.15, y: 0.12 }], [0.4, { d: 0.98, y: 0.92 }], [0.6, { d: 0.96, y: 0.95 }], [0.86, { d: 0.98, y: 0.93 }], [0.885, { d: 1.0, y: 0.6 }], [0.912, { d: 1.02, y: 0 }], [1, { d: 1.15, y: 0 }]]);

const stir = (P, t, k, legs = 1) => { if (k <= 0) return; P.spineY += live(t, 1) * 0.07 * k; P.spineX += live(t, 5) * 0.04 * k; P.headY += live(t, 2) * 0.16 * k; P.headZ += live(t, 3) * 0.06 * k; P.lgL += live(t * 1.3, 6) * 0.2 * k * legs; P.lgR += live(t * 1.3, 9) * 0.2 * k * legs; P.knL += Math.abs(live(t * 1.3, 7)) * 0.25 * k * legs; P.knR += Math.abs(live(t * 1.3, 8)) * 0.25 * k * legs; P.shL += live(t, 11) * 0.08 * k; P.shR += live(t, 12) * 0.08 * k; };

export const MORI = {
  granny: {
    title: 'Bedtime Trap',
    place: f => { const p = gP(f); return P_({ d: p.d, yaw: p.yaw }); },
    victim(P, f, t) { Object.assign(P, gV(f)); stir(P, t, io(f, 0.2, 0.26, 0.48, 0.52) * 0.8, 0); stir(P, t * 1.4, io(f, 0.56, 0.58, 0.66, 0.78) * 0.7, 0.2); },
    ik: f => ({ L: f < 0.53 ? { on: 'handL', off: [-0.02, -0.06, 0.03], w: io(f, 0.21, 0.27, 0.47, 0.52), pole: [-0.7, 0.4, 0.6] } : { at: [TRAP[0] + 0.12, 0.06, TRAP[2] + 0.34], w: sm(f, 0.53, 0.56) * 0.95, pole: [-0.2, 0.7, 0.8] },
      R: f < 0.53 ? { on: 'handL', off: [0.06, -0.08, 0.02], w: io(f, 0.22, 0.29, 0.46, 0.52), pole: [0.7, 0.4, 0.6] } : { at: [TRAP[0] + 0.06, 0.06, TRAP[2] - 0.34], w: sm(f, 0.53, 0.56) * 0.95, pole: [-0.2, 0.7, -0.8] } }),
    killer: f => ({ clip: f > 0.8 ? 'Look' : 'idle', step: 0.14 * io(f, 0.08, 0.2, 0.62, 0.78), lean: 0.24 * io(f, 0.1, 0.22, 0.6, 0.76), lean2: 0.42 * io(f, 0.1, 0.22, 0.6, 0.76) + 0.3 * io(f, 0.49, 0.545, 0.56, 0.66), nod: -0.2 * io(f, 0.1, 0.2, 0.6, 0.76), reach: { L: { on: 'head', off: [0, 0.19, -0.17], aim: [0, 0.1, 0.02], w: io(f, 0.12, 0.22, 0.545, 0.6), pole: [-0.9, 0.2, -0.3] } } }),
    shots: [
      shot(0, [-2.4, 0.4, 2.6], [-2.2, 0.46, 2.3], [0, 0.6, 1.1], [0, 0.85, 0.8], 46),
      shot(0.22, [-1.75, 0.5, 1.5], [-1.5, 0.55, 1.35], [0, 1.05, 0.55], [0, 1.08, 0.5], 42),
      shot(0.37, [-0.75, 1.25, 1.35], [-0.65, 1.22, 1.25], [0.02, 1.18, 0.55], [0.02, 1.2, 0.5], 38),
      shot(0.48, [-0.9, 0.55, 2.7], [-0.88, 0.45, 2.5], [-0.25, 0.75, 0.7], [-0.4, 0.45, 0.8], 42),
      shot(0.61, [-1.7, 0.26, 1.75], [-1.6, 0.24, 1.6], [-0.5, 0.26, 0.85], [-0.52, 0.25, 0.85], 38, 0.06),
      shot(0.77, [-1.9, 1.5, 2.4], [-2.2, 1.85, 2.7], [-0.2, 0.75, 0.6], [-0.15, 0.85, 0.5], 46),
    ],
  },
  grandpa: {
    title: 'Last Round',
    place: f => P_({ d: paP(f).d, yaw: 0 }),
    victim(P, f, t) { Object.assign(P, paV(f)); stir(P, t, io(f, 0.15, 0.2, 0.44, 0.475) * 0.6, 0.3); stir(P, t * 0.8, io(f, 0.55, 0.6, 0.7, 0.735) * 0.45, 0.2); },
    ik: f => ({}),
    killer(f) {
      const o = { aim: f > 0.12 && f < 0.88, bend: sm(f, 0.12, 0.26) * (1 - sm(f, 0.86, 0.96)) * 0.4 };
      if (f >= 0.3 && f < 0.42) o.pump = (f - 0.3) / 0.12;
      if (f >= 0.48 && f < 0.56) o.shot = (f - 0.48) / 0.08;
      if (f >= 0.6 && f < 0.7) o.pump = (f - 0.6) / 0.1;
      if (f >= 0.74 && f < 0.82) o.shot = (f - 0.74) / 0.08;
      return o;
    },
    shots: [
      shot(0, [1.0, 0.2, 3.2], [0.8, 0.26, 2.9], [0, 0.7, 0.5], [0, 0.9, 0.3], 46),
      shot(0.27, [0.62, 1.62, -0.55], [0.56, 1.58, -0.4], [0, 0.4, 1.9], [0, 0.35, 2.0], 44),
      shot(0.4, [0.5, 0.34, 3.25], [0.42, 0.36, 3.05], [0, 0.75, 0.9], [0, 0.8, 0.8], 40),
      shot(0.5, [-1.6, 0.5, 2.7], [-1.45, 0.42, 2.6], [0, 0.2, 2.1], [0, 0.18, 2.15], 40),
      shot(0.7, [1.9, 0.9, 1.6], [1.8, 0.85, 1.7], [0, 0.6, 1.3], [0, 0.55, 1.4], 48),
      shot(0.82, [1.5, 0.3, 3.3], [1.3, 0.36, 3.2], [0, 0.6, 1.2], [0, 0.75, 0.9], 44),
    ],
  },
  slendrina: {
    title: 'Look at Me',
    place: f => { const p = slP(f); return P_({ d: p.d, y: p.y }); },
    victim(P, f, t) { Object.assign(P, slV(f)); stir(P, t, io(f, 0.22, 0.28, 0.45, 0.7), 0.9); },
    ik: f => { const w = io(f, 0.21, 0.28, 0.62, 0.72); return { L: { self: 'head', off: [0.085, -0.07, 0.12], w, pole: [0.7, -1, -0.4] }, R: { self: 'head', off: [-0.085, -0.09, 0.12], w: w * (1 - sm(f, 0.52, 0.64) * 0.4), pole: [-0.7, -1, -0.4] } }; }, // (clawing at their own throat: nothing visible holds it)
    killer: f => ({ rise: 0.36 * io(f, 0.1, 0.27, 0.84, 0.97), nod: 0.05 + 0.12 * io(f, 0.3, 0.42, 0.7, 0.8) }),
    shots: [
      shot(0, [0.55, 0.3, 2.9], [0.4, 0.34, 2.7], [0, 0.9, 0.7], [0, 1.2, 0.4], 46),
      shot(0.2, [2.1, 1.25, 0.6], [1.85, 1.45, 0.55], [0, 1.45, 0.4], [0, 1.6, 0.36], 44),
      shot(0.38, [-0.34, 1.86, 1.12], [-0.28, 1.86, 1.02], [0, 1.78, 0.1], [0, 1.78, 0.1], 38),
      shot(0.54, [0.36, 1.88, -0.12], [0.31, 1.86, -0.04], [0, 1.72, 0.62], [0, 1.72, 0.62], 36),
      shot(0.695, [1.75, 1.7, 1.0], [1.7, 1.65, 1.05], [0, 1.62, 0.5], [0, 1.45, 0.6], 40),
      shot(0.82, [2.2, 0.55, 2.0], [2.35, 0.7, 2.2], [0, 0.6, 0.9], [0, 0.6, 1.0], 46),
    ],
  },
  angeline: {
    title: 'Hush Now',
    place: f => P_({ d: anP(f).d }),
    victim(P, f, t) { Object.assign(P, anV(f)); const r = io(f, 0.26, 0.32, 0.5, 0.54); P.spineY += Math.sin(t * 1.5) * 0.06 * r; P.headZ += Math.sin(t * 1.5 + 0.5) * 0.05 * r; stir(P, t, io(f, 0.2, 0.24, 0.27, 0.38) * 0.7, 0); stir(P, t * 1.2, io(f, 0.56, 0.58, 0.62, 0.72) * 0.5, 0); },
    ik: f => { const w = io(f, 0.2, 0.25, 0.29, 0.42); return { L: { at: [0.24, 0.98, 0.56], w, pole: [0.8, -0.6, 0] }, R: { at: [-0.24, 0.98, 0.56], w, pole: [-0.8, -0.6, 0] } }; },
    killer(f) {
      const back = lerp(0.0, -0.3, io(f, 0.46, 0.525, 0.535, 0.552)) + lerp(0, 0.05, sm(f, 0.535, 0.555));
      return { atk: -1, lean: 0.3 * io(f, 0.12, 0.24, 0.78, 0.88), nod: 0.3 * io(f, 0.2, 0.3, 0.8, 0.9), reach: {
        L: { on: 'head', off: [-0.17, 0.14 - 0.13 * (0.5 - 0.5 * Math.cos(sm(f, 0.28, 0.5) * 12.6)), -0.06], aim: [0.03, 0.06, -0.13], w: io(f, 0.16, 0.27, 0.77, 0.84), pole: [-1, -0.35, 0.2] },
        R: { on: 'spine', off: [0.13, 0.47 - back * 0.5, -0.15 + back * 0.55], aim: [0.0, 0.3, -0.17], w: io(f, 0.17, 0.27, 0.77, 0.83), pole: [1, 0.5, 0.1] } } }; // (over the shoulder: under the arm it went through them)
    },
    shots: [
      shot(0, [0.75, 0.32, 3.1], [0.6, 0.4, 2.8], [0, 0.95, 0.8], [0, 1.05, 0.5], 46),
      shot(0.24, [1.9, 1.1, 1.0], [1.6, 1.15, 1.05], [0, 1.1, 0.5], [0, 1.12, 0.55], 42),
      shot(0.4, [-1.05, 1.25, 1.5], [-0.85, 1.22, 1.45], [0, 1.15, 0.6], [0, 1.12, 0.65], 38),
      shot(0.535, [1.25, 1.0, 1.95], [1.1, 1.0, 1.85], [0, 1.0, 0.8], [0, 0.98, 0.8], 42),
      shot(0.68, [-1.7, 0.7, 1.7], [-1.9, 0.6, 1.9], [0, 0.95, 0.6], [0, 0.7, 0.7], 44),
      shot(0.87, [1.6, 1.7, 2.6], [1.7, 1.95, 2.8], [0, 0.55, 0.8], [0, 0.6, 0.7], 46),
    ],
  },
  nosferatu: {
    title: 'The Last Feed',
    place: f => P_({ d: noP(f).d, yaw: 0 }),
    victim(P, f, t) { Object.assign(P, noV(f)); stir(P, t, io(f, 0.2, 0.25, 0.4, 0.64), 0.25); },
    ik: f => { const w = io(f, 0.2, 0.26, 0.44, 0.62); return { L: { on: 'handL', off: [0.05, -0.05, 0.06], w, pole: [-0.7, -1, 0.4] }, R: { on: 'handR', off: [-0.02, -0.09, 0.05], w, pole: [0.8, -0.8, 0.5] } }; },
    killer: f => ({ scrub: 0.3, sink: 0.12 * io(f, 0.12, 0.26, 0.82, 0.92), lean0: 0.05, lean: 0.5 * io(f, 0.1, 0.24, 0.82, 0.92) + 0.16 * io(f, 0.29, 0.325, 0.78, 0.81), nod: 0.3 * io(f, 0.28, 0.325, 0.79, 0.82) - 0.3 * io(f, 0.8, 0.83, 0.9, 1), reach: {
      L: { on: 'spine', off: [0.12, 0.3, 0.19], aim: [-0.06, 0.33, 0.16], w: io(f, 0.12, 0.22, 0.81, 0.85), pole: [-1, -0.5, 0.1] },
      R: { on: 'head', off: [-0.15, 0.06, 0.05], aim: [-0.02, 0.17, 0.08], w: io(f, 0.15, 0.25, 0.81, 0.85), pole: [1, 0.1, 0.1] } } }),
    shots: [
      shot(0, [1.5, 0.45, 2.9], [1.3, 0.6, 2.6], [0, 0.9, 0.8], [0, 1.2, 0.5], 46),
      shot(0.23, [-0.75, 1.62, 1.55], [-0.6, 1.6, 1.35], [0, 1.45, 0.4], [0, 1.47, 0.4], 38),
      shot(0.36, [-0.95, 1.5, 0.75], [-0.8, 1.5, 0.75], [0, 1.45, 0.38], [0, 1.44, 0.38], 36),
      shot(0.55, [1.9, 1.1, 1.5], [1.7, 1.15, 1.4], [0, 1.2, 0.4], [0, 1.15, 0.4], 42),
      shot(0.77, [-1.7, 0.9, 2.0], [-1.8, 0.8, 2.1], [0, 1.1, 0.7], [0, 0.6, 1.0], 48),
      shot(0.91, [0.6, 0.2, 3.1], [0.5, 0.24, 2.9], [0, 0.95, 0.4], [0, 1.1, 0.2], 44),
    ],
  },
  father: {
    title: 'Into the Trees',
    place: f => { const p = faP(f); return P_({ d: p.d, y: p.y }); },
    victim(P, f, t) { Object.assign(P, faV(f)); stir(P, t, io(f, 0.26, 0.32, 0.6, 0.62) * 0.8 + io(f, 0.63, 0.65, 0.68, 0.76) * 0.5, 0.8); },
    ik: f => ({}),
    killer(f) {
      const w = io(f, 0.1, 0.2, 0.855, 0.885), p = sm(f, 0.6, 0.63) * (1 - sm(f, 0.84, 0.88));
      return { hold: 1, ropes: [
        { on: 'handL', from: [0.12, 1.75, -0.12], wrap: 2.2, r: 0.045, axis: [1, 0, 0], w }, { on: 'handR', from: [-0.12, 1.75, -0.12], wrap: 2.2, r: 0.045, axis: [1, 0, 0], w },
        { on: 'knL', off: [0, -0.36, 0], from: [0.1, 1.3, -0.12], wrap: 2.2, r: 0.06, w: io(f, 0.16, 0.27, 0.855, 0.885) }, { on: 'knR', off: [0, -0.36, 0], from: [-0.1, 1.3, -0.12], wrap: 2.2, r: 0.06, w: io(f, 0.18, 0.29, 0.855, 0.885) },
        { on: 'spine', off: [0.08, 0.3, -0.3], from: [0.16, 1.95, -0.1], pierce: 1, thick: 0.06, w: p }, { on: 'spine', off: [-0.07, 0.17, -0.34], from: [-0.16, 1.95, -0.1], pierce: 1, thick: 0.06, w: p }] };
    },
    shots: [
      shot(0, [0.8, 0.28, 3.3], [0.6, 0.34, 3.0], [0, 1.2, 0.6], [0, 1.5, 0.3], 50),
      shot(0.2, [2.7, 1.3, 1.3], [2.4, 1.7, 1.2], [0, 1.5, 0.6], [0, 1.95, 0.5], 46),
      shot(0.42, [0.5, 2.55, -0.55], [0.42, 2.5, -0.4], [0, 2.3, 1.0], [0, 2.3, 1.0], 40),
      shot(0.58, [-1.9, 2.2, 1.9], [-1.7, 2.2, 1.8], [0, 2.1, 0.9], [0, 2.1, 0.9], 42),
      shot(0.76, [1.7, 0.4, 2.9], [1.8, 0.45, 3.0], [0, 1.6, 0.8], [0, 1.1, 0.8], 50),
      shot(0.915, [-1.4, 0.35, 2.9], [-1.3, 0.4, 2.8], [0, 0.6, 1.0], [0, 0.7, 0.8], 46),
    ],
  },
};

// the shot at f: camera position, the point looked at, fov, roll, and the shot's index (a new index = a cut)
export function moriShot(ch, f) {
  const M = MORI[ch]; if (!M) return null;
  let i = 0; while (i + 1 < M.shots.length && f >= M.shots[i + 1].f0) i++;
  const S = M.shots[i], f1 = i + 1 < M.shots.length ? M.shots[i + 1].f0 : 1;
  const k = sm(f, S.f0, f1) * 0.85 + ramp(f, S.f0, f1) * 0.15; // eased push, never fully stopped
  const v = (a, b) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  return { i, cam: v(S.c0, S.c1), look: v(S.l0, S.l1), fov: S.fov, roll: S.roll };
}
