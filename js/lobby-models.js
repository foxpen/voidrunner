// ─── VOID RUNNER — MODELY HANGÁRU ───────────────────────────────────────────
// Místnost, vybavení a pilot, vše složené v kódu. Jednotka = metr, z míří nahoru.
// Vrchol: pozice(3) normála(3) barva(3) materiál(1)

const LM = { PAINT: 0, METAL: 1, FLOOR: 2, GLOW: 3, GLASS: 4, WINDOW: 5, SUIT: 6, FLICKER: 7, HULL: 8 };

const LobbyModels = (() => {
  const { cos, sin, PI, hypot, abs, sign, pow, max, min } = Math;

  // ── Stavebnice: hladké řezy + kvádry se zkosenou hranou ─────────────────────
  function mesh() {
    const v = [];
    let T = p => p, N = n => n;
    const push = (p, n, c, m) => { const a = T(p), b = N(n); v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], m); };
    function face(pts, c, m, out) {   // plochý mnohoúhelník, normála ven od `out`
      const [a, b, d] = pts, u = b.map((k, i) => k - a[i]), w = d.map((k, i) => k - a[i]);
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = hypot(...n) || 1; n = n.map(k => k / l);
      if (out && n[0] * (a[0] - out[0]) + n[1] * (a[1] - out[1]) + n[2] * (a[2] - out[2]) < 0) n = n.map(k => -k);
      for (let i = 1; i < pts.length - 1; i++) [a, pts[i], pts[i + 1]].forEach(p => push(p, n, c, m));
    }
    // Kvádr od rohu x,y,z s rozměry; bevel = zkosení svislých hran a horní hrany
    function box(x, y, z, w, d, h, c, m = LM.PAINT, bev = 0.04) {
      const b = Math.min(bev, w / 3, d / 3, h / 3), o = [x + w / 2, y + d / 2, z + h / 2];
      const ring = (i, zz) => [[x + i, y + b + i], [x + b + i, y + i], [x + w - b - i, y + i], [x + w - i, y + b + i], [x + w - i, y + d - b - i], [x + w - b - i, y + d - i], [x + b + i, y + d - i], [x + i, y + d - b - i]].map(p => [p[0], p[1], zz]);
      const A = ring(0, z), B = ring(0, z + h - b), C = ring(b, z + h);
      for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; face([A[i], A[j], B[j], B[i]], c, m, o); face([B[i], B[j], C[j], C[i]], c, m, o); }
      face(C, c, m, o); face(A, c, m, o);
    }
    // Hladké těleso z řezů kolem osy z: { z, x: poloměr, y: poloměr, ox, oy, q: hranatost }
    function lathe(rings, c, m = LM.PAINT, n = 16, col) {
      const P = rings.map(r => Array.from({ length: n }, (_, i) => {
        const a = i / n * PI * 2, q = r.q || 1, ca = cos(a), sa = sin(a);
        return [(r.ox || 0) + sign(ca) * pow(abs(ca), q) * r.x, (r.oy || 0) + sign(sa) * pow(abs(sa), q) * (r.y === undefined ? r.x : r.y), r.z];
      }));
      const R = P.length, nr = P.map((ring, k) => ring.map((p, i) => {
        const e = ring[(i + 1) % n], w = ring[(i + n - 1) % n], u = P[Math.min(R - 1, k + 1)][i], d = P[Math.max(0, k - 1)][i];
        let a = e.map((q, j) => q - w[j]), b = u.map((q, j) => q - d[j]);
        if (hypot(...a) < 1e-4) return [0, 0, k ? 1 : -1];
        const t = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = hypot(...t);
        return l < 1e-6 ? [0, 0, k ? 1 : -1] : t.map(q => q / l);
      }));
      for (let k = 0; k < R - 1; k++) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, cc = col ? col(rings[k], (i + 0.5) / n * PI * 2, k) || c : c, mm = cc[3] === undefined ? m : cc[3];
        [[k, i], [k, j], [k + 1, i], [k, j], [k + 1, j], [k + 1, i]].forEach(([r, s]) => push(P[r][s], nr[r][s], cc, mm));
      }
      [[0, -1], [R - 1, 1]].forEach(([k, s]) => { for (let i = 1; i < n - 1; i++) [P[k][0], P[k][i], P[k][i + 1]].forEach(p => push(p, [0, 0, s], c, m)); });
    }
    const ball = (x, y, z, rx, ry, rz, c, m, n = 14) => lathe(Array.from({ length: 9 }, (_, i) => { const a = -PI / 2 + PI * i / 8; return { z: z + sin(a) * rz, x: Math.max(1e-5, cos(a) * rx), y: Math.max(1e-5, cos(a) * ry), ox: x, oy: y }; }), c, m, n);
    // Trubka podél bodů
    function pipe(pts, r, c, m = LM.PAINT, n = 8) {
      const rings = pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = b.map((k, j) => k - a[j]), l = hypot(...d), t = d.map(k => k / l);
        const up = abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
        let s = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]]; const sl = hypot(...s); s = s.map(k => k / sl);
        const u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
        return Array.from({ length: n }, (_, k) => { const g = k / n * PI * 2, no = s.map((q, j) => q * cos(g) + u[j] * sin(g)); return { p: p.map((q, j) => q + no[j] * r), n: no }; });
      });
      for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n; [rings[k][i], rings[k][j], rings[k + 1][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]].forEach(q => push(q.p, q.n, c, m));
      }
      [rings[0], rings[rings.length - 1]].forEach((R, k) => face(R.map(q => q.p), c, m, pts[k ? pts.length - 2 : 1]));
    }
    // Hadice po zemi: plynulá křivka zadanými body
    function hose(pts, r, c, m, n) {
      const o = [], g = i => pts[max(0, min(pts.length - 1, i))];
      for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 7; k++) { const t = k / 7, [a, b, d, e] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; o.push([0, 1, 2].map(j => 0.5 * (2 * b[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * t * t * t))); }
      o.push(pts[pts.length - 1]); pipe(o, r, c, m, n);
    }
    // Prověšený kabel
    const cable = (a, b, sag, r, c) => pipe(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t)]; }), r, c, LM.PAINT, 6);
    function at(x, y, z, rz, fn) {   // skupina posunutá a otočená kolem z
      const T0 = T, N0 = N, c = cos(rz), s = sin(rz);
      T = p => T0([x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c, z + p[2]]); N = n => N0([n[0] * c - n[1] * s, n[0] * s + n[1] * c, n[2]]);
      fn(); T = T0; N = N0;
    }
    return { v, face, box, lathe, ball, pipe, hose, cable, at, done: () => new Float32Array(v) };
  }

  // ── Barvy (lineární) ────────────────────────────────────────────────────────
  const C = {
    steel: [0.06, 0.07, 0.08], dark: [0.035, 0.042, 0.05], wall: [0.05, 0.068, 0.08], petrol: [0.012, 0.062, 0.082], petrolHi: [0.02, 0.1, 0.13],
    amber: [0.6, 0.2, 0.025], coral: [0.45, 0.075, 0.035], cream: [0.55, 0.47, 0.35], rubber: [0.02, 0.022, 0.025], brass: [0.42, 0.27, 0.1],
    lamp: [5.5, 2.6, 0.85], cyan: [0.14, 0.8, 1.0], red: [3, 0.35, 0.15], screen: [0.15, 1.0, 1.1], white: [0.8, 0.8, 0.78],
  };

  const TROPHY = [[-10.9, 0.12], [-10.9, 1.65], [-10.9, 3.18], [-10.9, 4.71]];   // nemesis, medúza, leviathan, loděnka
  const ROOM = { x0: -12, x1: 12, y0: -9, y1: 9, h: 7.4 };
  // Svítidla: poloha, barva, dosah. První dvě patří jeřábu nad lodí.
  const LIGHTS = [
    { p: [-7.6, 8.2, 5.7], c: [9, 4.1, 1.3], r: 9 }, { p: [4.4, 8.2, 5.7], c: [9, 4.1, 1.3], r: 9 },
    { p: [11.2, 3.6, 5.6], c: [9, 4.1, 1.3], r: 9 }, { p: [11.2, -5.4, 5.6], c: [9, 4.1, 1.3], r: 9 },
    { p: [-1.7, 7.7, 3.4], c: [0.8, 2.6, 3.2], r: 9 }, { p: [9.0, 6.7, 1.9], c: [3.4, 6.2, 9.5], r: 6, weld: true },
    { p: [-3.2, 2.9, 2.1], c: [7, 3.6, 1.4], r: 7 }, { p: [-10.6, -2.6, 1.8], c: [0.7, 3.4, 3.8], r: 6 }, { p: [-8.7, 1.0, 3.4], c: [15, 10, 6], r: 7.5 },
  ];
  // Překážky pro chůzi: kruh [x, y, r] nebo obdélník [x0, y0, x1, y1]. Loď má vlastní otisk (footprint).
  const BLOCK = [[-12, -0.65, -9.95, 5.4], [9.75, 6.1, 0.3], [-9.35, -1.75, 0.3], [6.6, 6.2, 12, 9], [-12, 5.4, -8.4, 9], [9.9, -8.2, 12, -3.4], [-12, -4.4, -10.0, -0.9], [-7.6, 7.4, -5.9, 9], [5.0, 0.2, 6.6, 1.5], [-3.6, 3.3, 0.45], [10.8, 4.4, 12, 6.4], [-2.9, -0.2, 0.3], [-6.3, -6.9, -4.3, -5.3]];

  function room() {
    const b = mesh(), R = ROOM;
    // Podlaha
    b.face([[R.x0, R.y0, 0], [R.x1, R.y0, 0], [R.x1, R.y1, 0], [R.x0, R.y1, 0]], C.steel, LM.FLOOR, [0, 0, -1]);
    b.box(R.x0, R.y0 - 0.3, -1.2, 24, 0.3, 1.24, C.dark, LM.PAINT); b.box(R.x0 - 0.3, R.y0 - 0.3, -1.2, 0.3, 18.3, 1.24, C.dark, LM.PAINT);
    for (let i = 0; i < 24; i++) b.box(R.x0 + i + 0.1, R.y0 - 0.34, -0.2, 0.5, 0.06, 0.16, C.amber, LM.PAINT, 0.01);

    // ── Zadní stěna s oknem do vesmíru ──
    const wx0 = -8.2, wx1 = 4.8, wz0 = 1.5, wz1 = 5.3, yb = R.y1;
    b.box(R.x0, yb, 0, 24, 0.5, wz0, C.wall, LM.PAINT); b.box(R.x0, yb, wz1, 24, 0.5, R.h - wz1, C.wall, LM.PAINT);
    b.box(R.x0, yb, wz0, wx0 - R.x0, 0.5, wz1 - wz0, C.wall, LM.PAINT); b.box(wx1, yb, wz0, R.x1 - wx1, 0.5, wz1 - wz0, C.wall, LM.PAINT);
    b.box(wx0 - 0.3, yb - 0.22, wz0 - 0.3, wx1 - wx0 + 0.6, 0.4, 0.34, C.petrol, LM.METAL); b.box(wx0 - 0.3, yb - 0.22, wz1, wx1 - wx0 + 0.6, 0.4, 0.34, C.petrol, LM.METAL);
    for (let i = 0; i <= 4; i++) b.box(wx0 + (wx1 - wx0) * i / 4 - 0.13, yb - 0.2, wz0, 0.26, 0.42, wz1 - wz0, C.petrol, LM.METAL);
    b.box(wx0 - 0.1, yb - 0.27, wz0 - 0.12, wx1 - wx0 + 0.2, 0.06, 0.07, C.cyan, LM.GLOW, 0.01);
    // Sloupy, soklová deska, trubky
    [-11.6, -8.9, 5.4, 8.6, 11.0].forEach(x => { b.box(x, yb - 0.45, 0, 0.55, 0.5, R.h, C.steel, LM.METAL, 0.1); b.box(x - 0.1, yb - 0.55, 0, 0.75, 0.6, 0.5, C.dark, LM.METAL, 0.08); });
    b.box(R.x0, yb - 0.1, 0, 24, 0.12, 0.35, C.amber, LM.PAINT);
    [[6.35, 0.13, C.petrolHi], [6.75, 0.09, C.coral], [7.02, 0.07, C.brass]].forEach(([z, r, c]) => b.pipe([[R.x0, yb - 0.28, z], [R.x1 - 0.3, yb - 0.28, z], [R.x1 - 0.3, R.y0, z]], r, c, LM.METAL, 10));

    // ── Pravá stěna: vrata do vesmíru ──
    const xb = R.x1;
    b.box(xb, R.y0, 0, 0.5, 18.5, R.h, C.wall, LM.PAINT);
    b.box(xb - 0.16, -3.0, 0, 0.3, 6.2, 5.0, C.petrol, LM.METAL, 0.06);
    for (let i = 0; i < 6; i++) b.box(xb - 0.26, -2.9, 0.25 + i * 0.78, 0.14, 6.0, 0.6, i % 2 ? C.petrol : C.petrolHi, LM.METAL, 0.05);
    [-3.35, 3.15].forEach(y => { b.box(xb - 0.5, y, 0, 0.5, 0.45, 5.4, C.steel, LM.METAL, 0.08); for (let i = 0; i < 7; i++) b.box(xb - 0.54, y - 0.01, 0.2 + i * 0.7, 0.05, 0.47, 0.34, C.amber, LM.PAINT, 0.01); });
    b.box(xb - 0.6, -3.35, 5.1, 0.6, 6.95, 0.5, C.steel, LM.METAL, 0.08);
    [-2.2, 0.1, 2.4].forEach(y => b.box(xb - 0.66, y - 0.25, 5.24, 0.08, 0.5, 0.16, C.red, LM.GLOW, 0.02));
    [-8.7, -6.0, 6.0].forEach(y => { b.box(xb - 0.45, y, 0, 0.5, 0.55, R.h, C.steel, LM.METAL, 0.1); b.box(xb - 0.55, y - 0.1, 0, 0.6, 0.75, 0.5, C.dark, LM.METAL, 0.08); });

    // Nástěnné lampy: rameno, stínidlo, svítící vložka
    LIGHTS.slice(0, 4).forEach(L => {
      const [x, y, z] = L.p, wallY = y > 8;
      b.pipe(wallY ? [[x, 9, z + 0.5], [x, y, z + 0.5], [x, y, z + 0.25]] : [[12, y, z + 0.5], [x, y, z + 0.5], [x, y, z + 0.25]], 0.05, C.dark, LM.METAL);
      b.lathe([{ z: z - 0.05, x: 0.42, ox: x, oy: y }, { z: z + 0.2, x: 0.2, ox: x, oy: y }, { z: z + 0.32, x: 0.1, ox: x, oy: y }], C.amber, LM.METAL);
      b.lathe([{ z: z - 0.1, x: 0.24, ox: x, oy: y }, { z: z - 0.02, x: 0.3, ox: x, oy: y }], C.lamp, LM.GLOW);
    });

    // ── Dílna v rohu ──
    b.box(7.0, 7.3, 0.86, 4.4, 1.15, 0.12, C.brass, LM.METAL); b.box(7.1, 7.45, 0, 1.2, 0.95, 0.86, C.petrol, LM.PAINT); b.box(10.0, 7.45, 0, 1.3, 0.95, 0.86, C.petrol, LM.PAINT);
    for (let i = 0; i < 3; i++) { b.box(7.2, 7.41, 0.1 + i * 0.25, 1.0, 0.05, 0.2, C.petrolHi, LM.PAINT, 0.02); b.box(7.55, 7.37, 0.18 + i * 0.25, 0.3, 0.05, 0.03, C.cream, LM.METAL, 0.01); }
    b.box(7.0, 8.4, 1.3, 4.4, 0.1, 1.9, C.dark, LM.PAINT);
    [[7.3, 0.7], [7.65, 0.5], [7.95, 0.85], [8.3, 0.6], [10.6, 0.75], [10.95, 0.5]].forEach(([x, l], i) => { b.box(x, 8.32, 2.9 - l, 0.08, 0.05, l, i % 2 ? C.cream : C.brass, LM.METAL, 0.02); b.box(x - 0.05, 8.3, 2.8, 0.18, 0.08, 0.14, C.coral, LM.PAINT, 0.02); });
    b.box(8.75, 8.25, 1.55, 1.5, 0.12, 0.95, C.dark, LM.METAL); b.face([[8.83, 8.24, 1.62], [10.17, 8.24, 1.62], [10.17, 8.24, 2.42], [8.83, 8.24, 2.42]], C.screen, LM.FLICKER, [9, 9, 2]);
    b.box(8.7, 7.45, 0.98, 0.5, 0.4, 0.3, C.steel, LM.METAL); b.lathe([{ z: 1.0, x: 0.16, ox: 9.65, oy: 7.7 }, { z: 1.25, x: 0.12, ox: 9.65, oy: 7.7 }, { z: 1.32, x: 0.05, ox: 9.65, oy: 7.7 }], C.coral, LM.METAL);
    b.pipe([[7.5, 7.7, 0.98], [7.45, 7.75, 1.5], [7.8, 7.6, 1.85]], 0.035, C.dark, LM.METAL); b.lathe([{ z: 1.7, x: 0.16, ox: 7.86, oy: 7.58 }, { z: 1.88, x: 0.06, ox: 7.86, oy: 7.58 }], C.amber, LM.METAL);
    b.at(8.9, 6.6, 0, 0.3, () => { b.box(-0.42, -0.3, 0.42, 0.84, 0.6, 0.12, C.steel, LM.METAL); [[-0.36, -0.24], [0.28, -0.24], [-0.36, 0.16], [0.28, 0.16]].forEach(p => b.box(p[0], p[1], 0, 0.08, 0.08, 0.42, C.dark, LM.METAL, 0.01)); b.lathe([{ z: 0.54, x: 0.28 }, { z: 0.72, x: 0.3 }, { z: 1.0, x: 0.16 }, { z: 1.06, x: 0.12 }], C.brass, LM.METAL); });

    // ── Zásoby v levém rohu ──
    const crate = (x, y, z, w, h, c, r) => b.at(x, y, z, r, () => {
      b.box(-w / 2, -w / 2, 0, w, w, h, c, LM.PAINT, 0.06);
      [-1, 1].forEach(s => { b.box(s * w * 0.3 - 0.06, -w / 2 - 0.03, 0, 0.12, w + 0.06, h + 0.03, C.steel, LM.METAL, 0.02); });
      b.box(-w * 0.16, -w / 2 - 0.02, h * 0.35, w * 0.32, 0.03, h * 0.3, C.cream, LM.PAINT, 0.01);
    });
    crate(-10.6, 7.4, 0, 1.7, 1.3, C.petrol, 0.05); crate(-10.4, 7.5, 1.33, 1.3, 1.0, C.coral, -0.2); crate(-9.1, 6.4, 0, 1.15, 0.95, C.amber, 0.25); crate(-11.1, 6.0, 0, 1.0, 0.85, C.steel, -0.12);
    const barrel = (x, y, c) => { b.lathe([{ z: 0, x: 0.36 }, { z: 0.05, x: 0.4 }, { z: 0.38, x: 0.4 }, { z: 0.42, x: 0.43 }, { z: 0.46, x: 0.4 }, { z: 0.8, x: 0.4 }, { z: 0.84, x: 0.43 }, { z: 0.88, x: 0.4 }, { z: 1.15, x: 0.4 }, { z: 1.19, x: 0.34 }].map(r => ({ ...r, ox: x, oy: y })), c, LM.METAL, 18, r => r.z > 0.44 && r.z < 0.8 ? C.cream : null); };
    barrel(-6.4, 8.1, C.coral); barrel(-7.2, 8.2, C.petrolHi);
    // Nádrž s hadicí k lodi
    b.at(11, -5.8, 0, 0, () => { b.lathe([{ z: 0.15, x: 0.7 }, { z: 0.35, x: 0.85 }, { z: 2.6, x: 0.85 }, { z: 2.95, x: 0.6 }, { z: 3.05, x: 0.2 }], C.cream, LM.METAL, 22, r => r.z > 0.3 && r.z < 0.5 ? C.amber : null); [0.9, 2.1].forEach(z => b.lathe([{ z, x: 0.9 }, { z: z + 0.12, x: 0.9 }], C.dark, LM.METAL, 22)); });
    barrel(10.8, -7.5, C.petrolHi); barrel(11.4, -4.2, C.coral);
    b.hose([[10.2, -5.4, 0.5], [9.6, -5.2, 0.1], [8.6, -4.5, 0.06], [7.4, -4.4, 0.06], [6.2, -3.2, 0.06], [5.0, -1.0, 0.06], [3.8, 0.4, 0.06], [2.8, 1.6, 0.1], [2.3, 2.0, 0.55], [1.9, 1.9, 1.0]], 0.075, C.rubber, LM.PAINT, 10);
    // Holografický stůl s mapou
    b.at(-11, -2.6, 0, 0, () => { b.lathe([{ z: 0, x: 0.75, y: 1.5, q: 0.6 }, { z: 0.15, x: 0.7, y: 1.45, q: 0.6 }, { z: 0.8, x: 0.55, y: 1.25, q: 0.6 }, { z: 0.92, x: 0.8, y: 1.6, q: 0.6 }, { z: 1.0, x: 0.8, y: 1.6, q: 0.6 }], C.petrol, LM.METAL, 24); b.lathe([{ z: 1.0, x: 0.62, y: 1.35, q: 0.6 }, { z: 1.02, x: 0.6, y: 1.32, q: 0.6 }], C.cyan.map(k => k * 0.35), LM.FLICKER, 24); });
    // Podstavce na trofeje
    TROPHY.forEach(([x, y]) => {
      b.lathe([{ z: 0, x: 0.78 }, { z: 0.1, x: 0.78 }, { z: 0.16, x: 0.62 }, { z: 0.62, x: 0.52 }, { z: 0.7, x: 0.62 }, { z: 0.78, x: 0.62 }].map(r => ({ ...r, ox: x, oy: y })), C.steel, LM.METAL, 8, r => r.z > 0.05 && r.z < 0.12 ? C.amber : null);
      b.box(x - 0.24, y - 0.62, 0.3, 0.48, 0.08, 0.2, C.brass, LM.METAL, 0.02);
    });
    // Vozík s nářadím u lodi a bedna v popředí
    b.at(5.8, 0.85, 0, 0.35, () => { b.box(-0.5, -0.32, 0.18, 1.0, 0.64, 0.75, C.coral, LM.PAINT); for (let i = 0; i < 3; i++) b.box(-0.44, -0.36, 0.25 + i * 0.22, 0.88, 0.05, 0.17, C.dark, LM.METAL, 0.02); b.box(-0.5, -0.32, 0.93, 1.0, 0.64, 0.05, C.steel, LM.METAL, 0.02); [[-0.4, -0.25], [0.4, -0.25], [-0.4, 0.25], [0.4, 0.25]].forEach(p => b.ball(p[0], p[1], 0.09, 0.09, 0.09, 0.09, C.rubber, LM.PAINT, 8)); b.box(-0.3, -0.1, 0.98, 0.5, 0.12, 0.07, C.cream, LM.METAL, 0.02); b.lathe([{ z: 0.98, x: 0.09, ox: 0.32 }, { z: 1.16, x: 0.09, ox: 0.32 }], C.amber, LM.METAL, 10); });
    crate(-5.3, -6.1, 0, 1.3, 0.8, C.petrol, 0.4);

    // Pracovní světlo na stojanu, kabely po zemi, nářadí a hadry kolem lodi
    b.at(-3.6, 3.3, 0, -0.6, () => { [0, 2.1, 4.2].forEach(a => b.pipe([[0, 0, 0.5], [cos(a) * 0.5, sin(a) * 0.5, 0.02]], 0.03, C.dark, LM.METAL, 6)); b.pipe([[0, 0, 0.4], [0, 0, 1.9]], 0.035, C.dark, LM.METAL, 6); b.box(-0.35, -0.08, 1.85, 0.7, 0.16, 0.36, C.amber, LM.METAL, 0.04); b.box(-0.3, -0.11, 1.9, 0.27, 0.05, 0.26, C.lamp, LM.GLOW, 0.02); b.box(0.03, -0.11, 1.9, 0.27, 0.05, 0.26, C.lamp, LM.GLOW, 0.02); });
    b.hose([[-3.6, 3.4, 0.05], [-4.2, 4.6, 0.04], [-3.4, 5.6, 0.04], [-4.4, 6.8, 0.04], [-4.0, 8.5, 0.05], [-4.0, 8.8, 0.6]], 0.035, C.rubber, LM.PAINT, 6);
    b.hose([[5.4, 1.2, 0.05], [4.6, 2.6, 0.04], [5.6, 4.0, 0.04], [6.2, 5.6, 0.04], [6.4, 8.4, 0.04]], 0.03, C.coral, LM.PAINT, 6);
    b.at(-2.9, -0.2, 0, 0.5, () => { b.box(-0.3, -0.16, 0, 0.6, 0.32, 0.24, C.coral, LM.PAINT); b.pipe([[-0.2, 0, 0.24], [-0.2, 0, 0.34], [0.2, 0, 0.34], [0.2, 0, 0.24]], 0.018, C.steel, LM.METAL, 6); });
    [[-2.2, 0.5, 0.4], [-3.4, -0.9, 1.4], [3.2, -0.5, 2.2]].forEach(([x, y, r]) => b.at(x, y, 0, r, () => { b.box(-0.2, -0.025, 0, 0.4, 0.05, 0.03, C.cream, LM.METAL, 0.01); b.box(0.16, -0.06, 0, 0.1, 0.12, 0.035, C.cream, LM.METAL, 0.01); }));
    // Police na pravé stěně
    b.at(11.3, 5.4, 0, 0, () => { [0.1, 0.9, 1.7, 2.5].forEach(z => b.box(-0.5, -0.9, z, 1.0, 1.8, 0.07, C.steel, LM.METAL, 0.02)); [-0.88, 0.82].forEach(y => b.box(-0.48, y, 0, 0.07, 0.07, 2.9, C.amber, LM.METAL, 0.01)); [[-0.5, 0.17, C.petrolHi], [0.2, 0.17, C.coral], [-0.7, 0.97, C.cream], [0.05, 0.97, C.petrol], [-0.45, 1.77, C.amber], [0.3, 1.77, C.petrolHi]].forEach(([y, z, c]) => b.box(-0.35, y, z, 0.6, 0.5, 0.42, c, LM.PAINT)); });
    b.box(R.x1 - 0.12, -8.2, 2.2, 0.14, 1.7, 1.5, C.dark, LM.METAL); b.face([[11.87, -8.1, 2.3], [11.87, -6.6, 2.3], [11.87, -6.6, 3.6], [11.87, -8.1, 3.6]], C.screen, LM.FLICKER, [20, -7, 3]);

    // Jeřáb podél zadní stěny a kabely
    b.box(-9, 7.5, 6.2, 15.5, 0.35, 0.4, C.amber, LM.METAL, 0.05); b.box(-3.6, 7.2, 5.7, 1.0, 0.95, 0.55, C.dark, LM.METAL, 0.08); b.pipe([[-3.1, 7.6, 5.7], [-3.1, 7.6, 4.6]], 0.03, C.steel, LM.METAL, 6);
    b.pipe([[-3.1, 7.6, 4.62], [-3.1, 7.6, 4.45], [-2.95, 7.6, 4.3], [-3.1, 7.6, 4.15], [-3.27, 7.6, 4.27]], 0.055, C.amber, LM.METAL, 8);
    b.cable([-8.6, 8.6, 5.9], [-0.8, 8.5, 6.1], 0.7, 0.04, C.rubber); b.cable([-0.8, 8.5, 6.1], [5.7, 8.5, 5.8], 0.9, 0.05, C.rubber); b.cable([8.9, 8.4, 6.1], [11.5, 6.3, 6.2], 0.8, 0.045, C.rubber); b.cable([11.6, 6.0, 5.8], [11.6, 3.4, 5.9], 0.6, 0.04, C.coral); b.cable([11.6, -3.4, 5.8], [11.6, -8.4, 6.0], 1.0, 0.05, C.rubber);
    return b.done();
  }

  // Venek za oknem: opravdový prostor, ne obrázek. Vidět je jen skrz sklo (ořez dělá shader).
  function outside() {
    const b = mesh(), y0 = 9.55;
    b.face([[-90, 70, -110], [90, 70, -110], [90, 70, 40], [-90, 70, 40]], C.white, LM.WINDOW, [0, 90, 0]);
    // Přistávací lávka podél okna se zábradlím a světly
    b.box(-14, y0, -0.35, 24, 3.4, 0.3, C.steel, LM.METAL, 0.08); for (let i = 0; i < 12; i++) b.box(-13.9 + i * 2, y0 + 3.0, -0.05, 1.0, 0.3, 0.04, C.amber, LM.PAINT, 0.01);
    for (let i = 0; i < 13; i++) b.pipe([[-14 + i * 2, y0 + 3.3, -0.1], [-14 + i * 2, y0 + 3.3, 1.0]], 0.045, C.amber, LM.METAL, 6);
    [0.5, 1.0].forEach(z => b.pipe([[-14, y0 + 3.3, z], [10, y0 + 3.3, z]], 0.035, C.amber, LM.METAL, 6)); for (let i = 0; i < 7; i++) b.box(-12.6 + i * 4, y0 + 3.2, 1.0, 0.2, 0.2, 0.16, i % 2 ? C.red : C.cyan, LM.GLOW, 0.03);
    // Bližší hvězdy v různých hloubkách: při pohybu kamery ujíždějí před vzdálenou mlhovinou
    for (let i = 0; i < 420; i++) { const h = k => { const q = sin(i * 12.9898 + k * 78.233) * 43758.5453; return q - Math.floor(q); }, y = 28 + h(1) * 34, r = 0.035 + 0.09 * pow(h(2), 5), x = (h(3) - 0.5) * y * 2.6 - 4, z = 10 - h(4) * y * 1.5, w = 0.5 + h(5) * 1.2, t = h(6); b.box(x - r / 2, y, z, r, r, r, [w * (1.1 + t * 0.5), w * 1.15, w * (1.5 - t * 0.6)], LM.GLOW, 0.001); }
    return b.done();
  }
  // Asteroid: hrubý tvar, hrany a krátery s vyvýšeným okrajem
  function rock(seed) {
    const b = mesh(), h = k => { const q = sin(seed * 91.7 + k * 47.31) * 43758.5453; return q - Math.floor(q); }, unit = d => { const l = hypot(...d) || 1; return d.map(k => k / l); };
    const pits = Array.from({ length: 11 }, (_, i) => ({ d: unit([h(i) - 0.5, h(i + 20) - 0.5, h(i + 40) - 0.5]), r: 0.16 + 0.34 * h(i + 60) })), cut = Array.from({ length: 7 }, (_, i) => unit([h(i + 80) - 0.5, h(i + 90) - 0.5, h(i + 100) - 0.5])), sx = 0.75 + h(3) * 0.35, sz = 0.6 + h(4) * 0.25;
    const at = (u, w) => {
      const d = [cos(u) * cos(w), sin(u) * cos(w), sin(w)]; let r = 1; cut.forEach((c, i) => { const k = d[0] * c[0] + d[1] * c[1] + d[2] * c[2]; if (k > 0.55) r = min(r, (0.72 + 0.03 * i) / max(k, 0.55)); });
      r += 0.05 * sin(d[0] * 9 + seed) * cos(d[1] * 8) + 0.03 * sin(d[2] * 17 + d[0] * 13 + seed) + 0.018 * sin(d[1] * 31 + d[2] * 27);
      pits.forEach(p => { const a = Math.acos(max(-1, min(1, d[0] * p.d[0] + d[1] * p.d[1] + d[2] * p.d[2]))) / p.r; if (a < 1.35) r += p.r * (a < 1 ? -0.26 * (1 - a * a) + 0.07 * a * a : 0.07 * (1.35 - a) / 0.35); }); return [d[0] * r * sx, d[1] * r, d[2] * r * sz];
    };
    const n = 40, m = 24, c = [0.12, 0.085, 0.065], V = (i, j) => { const u = i / n * PI * 2, w = -PI / 2 + 0.001 + (PI - 0.002) * j / m, p = at(u, w), a = at(u + 0.03, w), e = at(u, min(w + 0.03, PI / 2 - 0.0005)), f = at(u, max(w - 0.03, -PI / 2 + 0.0005)), x = a.map((k, q) => k - p[q]), y = e.map((k, q) => k - f[q]); let o = unit([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]); if (o[0] * p[0] + o[1] * p[1] + o[2] * p[2] < 0) o = o.map(k => -k); return { p, o, k: 0.65 + 0.5 * hypot(p[0] / sx, p[1], p[2] / sz) }; };
    const grid = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => V(i, j)));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(([q, w]) => { const g = grid[q][w]; b.v.push(...g.p, ...g.o, c[0] * g.k, c[1] * g.k, c[2] * g.k, LM.PAINT); });
    return b.done();
  }
  // Meteor: tenká zářivá čára, vzadu mizí do špičky
  function meteor() { const b = mesh(); b.at(0, 0, 0, 0, () => { b.pipe([[0, 0, 0], [-0.8, 0, 0]], 0.05, [4, 3, 2.2], LM.GLOW, 6); b.pipe([[-0.8, 0, 0], [-5, 0, 0]], 0.022, [1.2, 0.75, 0.45], LM.GLOW, 5); }); return b.done(); }

  // Detaily jen pro hangár: za letu je loď malá a nebyly by vidět. Souřadnice v jednotkách herního modelu,
  // výška se odečte z trupu, takže díly sedí na povrchu.
  const DETAIL = {
    fighter: { eng: [[0.42, 0.62, 0.02, 0.1], [-0.42, 0.62, 0.02, 0.1], [0, 0.68, 0.02, 0.12]], frame: [-0.5, -0.34, -0.16], glass: [-0.6, -0.04], cw: 0.085, nose: [-1.12, 0],
      vents: [[0.35, 0.34, 0.06], [0.495, 0.34, 0.05], [0.16, 0.36, 0.07]], hatch: [[0.62, 0.42, 0.13, 0.08], [0.3, 0.1, 0.08, 0.1], [0.0, -0.8, 0.07, 0.1]], tips: [1.0, 0.47], guns: [[0.98, -0.12, 0.03, 0.022]], cable: [[0.14, -0.1, 0.5], [0.3, 0.02, 0.42]], strap: [[0.13, 0.31, 0.53]], ant: [0.12, 0.42] },
    scout: { eng: [[0.17, 0.66, 0.02, 0.1], [-0.17, 0.66, 0.02, 0.1]], frame: [-0.58, -0.4, -0.2], glass: [-0.7, -0.1], cw: 0.07, nose: [-1.25, 0],
      vents: [[0.1, 0.36, 0.06], [0.3, 0.34, 0.09]], hatch: [[0.42, 0.44, 0.09, 0.07], [0.0, 0.08, 0.1, 0.08], [0.0, -0.9, 0.05, 0.1]], tips: [0.88, 0.66], guns: [], cable: [[0.07, 0.0, 0.5], [0.22, 0.16, 0.42]], strap: [[0.24, 0.0, 0.17]], ant: [0.05, 0.3] },
    tank: { eng: [[0.6, 0.76, 0, 0.14], [-0.6, 0.76, 0, 0.14], [0, 0.78, 0.02, 0.15]], frame: [-0.4, -0.26, -0.1], glass: [-0.48, -0.02], cw: 0.12, nose: [-0.8, 0],
      vents: [[0.62, 0.34, 0.2], [0.18, 0.4, 0.13]], hatch: [[0.78, 0.22, 0.1, 0.12], [0.46, 0.2, 0.1, 0.12], [0.0, -0.66, 0.16, 0.08], [0.0, 0.16, 0.16, 0.12]], tips: [0.92, 0.38], guns: [[0.62, -0.86, 0.04, 0.055]], cable: [[0.3, -0.3, 0.52], [0.4, 0.0, 0.5]], strap: [[0.28, 0.06, 0.4], [-0.06, 0.5, 0.86]], ant: [0.26, 0.5] },
  };
  function shipDetail(id, b, src, s, z, hull, trim) {
    const D = DETAIL[id], dark = [0.02, 0.026, 0.03], bare = [0.3, 0.29, 0.26];
    const top = (x, y) => {   // výška povrchu v bodě
      let best = null;
      for (let i = 0; i < src.length; i += 21) {
        const ax = src[i], ay = src[i + 1], bx = src[i + 7], by = src[i + 8], cx = src[i + 14], cy = src[i + 15], d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (abs(d) < 1e-9) continue;
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, w = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
        if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue;
        const h = u * src[i + 2] + w * src[i + 9] + (1 - u - w) * src[i + 16]; if (best === null || h > best) best = h;
      }
      return best;
    };
    const at = (x, y, up = 0) => { const h = top(x, y); return h === null ? null : [x * s, y * s, h * s + z + up]; };
    const hug = (pts, r, c, m = LM.METAL, up = r * 0.5) => { const q = pts.map(p => at(p[0], p[1], up)).filter(Boolean); if (q.length > 1) b.pipe(q, r, c, m, 6); };
    const line = (x0, y0, x1, y1, n = 9) => Array.from({ length: n }, (_, i) => [x0 + (x1 - x0) * i / (n - 1), y0 + (y1 - y0) * i / (n - 1)]);
    // Rám kabiny: oblouky přes sklo a podélná žebra
    D.frame.forEach(y => { let w = D.cw; hug(line(-w, y, w, y, 11), 0.017, trim, LM.PAINT); });
    hug(line(0, D.glass[0], 0, D.glass[1], 10), 0.013, trim, LM.PAINT);
    // Trysky: vějíř lamel, dva límce a potrubí dovnitř
    D.eng.forEach(([x, y, ez, r]) => {
      const n = 18; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, p = (rr, yy) => [x * s + cos(a) * rr * s, yy * s, ez * s + z + sin(a) * rr * s]; b.pipe([p(r * 0.99, y - r * 0.75), p(r * 1.09, y - r * 0.2), p(r * 0.93, y + r * 0.42)], r * s * 0.115, i % 2 ? C.steel : bare, LM.METAL, 6); }
      [[r * 1.12, -0.85, 0.022], [r * 1.05, -1.35, 0.016]].forEach(([rr, k, t]) => b.pipe(Array.from({ length: 25 }, (_, i) => [x * s + cos(i / 12 * PI) * rr * s, (y + r * k) * s, ez * s + z + sin(i / 12 * PI) * rr * s]), t, C.steel, LM.METAL, 6));
    });
    [-1, 1].forEach(q => {
      // Větrací mřížky: tmavá vana a lamely
      D.vents.forEach(([x, y, w]) => { for (let i = 0; i < 6; i++) { const yy = y + (i - 2.5) * 0.028; hug(line(q * x - w / 2, yy, q * x + w / 2, yy, 6), 0.016, i % 2 ? dark : bare); } });
      // Kabely po trupu se sponami
      D.cable.forEach(([x, y0, y1], k) => { hug(line(q * x, y0, q * (x + 0.02), y1, 12), 0.014, k ? C.coral : dark, LM.PAINT); for (let i = 1; i < 5; i++) { const y = y0 + (y1 - y0) * i / 5; hug([[q * x - 0.018, y], [q * x, y], [q * x + 0.018, y]], 0.013, bare, LM.METAL, 0.02); } });
      // Poziční světla na koncích křídel
      const t = at(q * D.tips[0] * 0.97, D.tips[1], 0.02); if (t) { b.box(t[0] - 0.05, t[1] - 0.07, t[2] - 0.03, 0.1, 0.14, 0.04, dark, LM.METAL, 0.015); b.ball(t[0], t[1], t[2] + 0.02, 0.028, 0.045, 0.026, q < 0 ? [2.4, 0.5, 0.25] : [0.4, 2, 1.7], LM.GLOW, 10); }
      // Hlavně: límce, chladicí kroužky a ústí
      D.guns.forEach(([x, y, gz, r]) => { for (let i = 0; i < 6; i++) { const yy = (y + (i ? 0.05 + i * 0.035 : 0)) * s, rr = r * s * (i ? 1.18 : 1.35); b.pipe(Array.from({ length: 13 }, (_, k) => [q * x * s + cos(k / 6 * PI) * rr, yy, gz * s + z + sin(k / 6 * PI) * rr]), i ? 0.012 : 0.02, i ? bare : C.brass, LM.METAL, 6); } });
      D.strap.forEach(([y, x0, x1]) => hug(line(q * x0, y, q * x1, y, 14), 0.016, bare));
    });
    // Servisní poklopy: obruba, madlo a rohové šrouby
    D.hatch.forEach(([x, y, w, h]) => (x ? [-1, 1] : [1]).forEach(q => {
      const X = q * x, a = w / 2, e = h / 2; hug([...line(X - a, y - e, X + a, y - e, 5), ...line(X + a, y - e, X + a, y + e, 5), ...line(X + a, y + e, X - a, y + e, 5), ...line(X - a, y + e, X - a, y - e, 5)], 0.01, dark);
      hug(line(X - a * 0.4, y, X + a * 0.4, y, 4), 0.012, C.amber, LM.PAINT, 0.03);
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => { const p = at(X + i * a * 0.8, y + j * e * 0.78, 0.004); if (p) b.ball(p[0], p[1], p[2], 0.016, 0.016, 0.01, bare, LM.METAL, 7); });
    }));
    // Sonda na nose a antény na hřbetě
    const n = D.nose, ny = n[0] * s; b.pipe([[0, ny + 0.12, z], [0, ny - 0.1, z], [0, ny - 0.34, z]], 0.018, bare, LM.METAL, 8); b.ball(0, ny - 0.34, z, 0.026, 0.04, 0.026, C.brass, LM.METAL, 8);
    const an = at(D.ant[0], D.ant[1]); if (an) { b.pipe([an, [an[0], an[1] + 0.1, an[2] + 0.34]], 0.01, dark, LM.METAL, 6); b.pipe([[an[0] - 0.07, an[1], an[2] + 0.004], [an[0] - 0.07, an[1] + 0.05, an[2] + 0.2]], 0.008, dark, LM.METAL, 6); b.ball(an[0], an[1] + 0.1, an[2] + 0.35, 0.018, 0.018, 0.018, [2.4, 1.1, 0.25], LM.GLOW, 8); }
    // Podvozek: leštěný píst, hadice a výstražný pruh
    [[0, -1.75], [0.85, 0.95], [-0.85, 0.95]].forEach(([x, y]) => {
      b.pipe([[x, y + 0.03, z * 0.52], [x, y, 0.2]], 0.045, [0.6, 0.6, 0.58], LM.METAL, 10); [0.3, 0.52].forEach(k => b.pipe(Array.from({ length: 13 }, (_, i) => [x + cos(i / 6 * PI) * 0.09, y + 0.03 + sin(i / 6 * PI) * 0.09, z * k]), 0.016, C.amber, LM.PAINT, 6));
      b.pipe([[x + 0.08, y + 0.1, z - 0.12], [x + 0.17, y + 0.06, z * 0.55], [x + 0.08, y + 0.04, 0.2]], 0.014, dark, LM.PAINT, 6);
      [[-0.19, -0.24], [0.19, -0.24], [-0.19, 0.24], [0.19, 0.24]].forEach(([i, j]) => b.ball(x + i, y + j, 0.13, 0.025, 0.025, 0.016, bare, LM.METAL, 7));
    });
  }

  // Loď na podvozku. Herní model má čumák v −y a vršek v +z, jen se převede formát a barvy.
  function ship(id, hull, trim, s, z) {
    const src = Models.build[id](), b = mesh(), out = [];
    const col = { [MAT.HULL]: [hull, LM.HULL], [MAT.DARK]: [C.steel, LM.METAL], [MAT.ACCENT]: [trim, LM.HULL], [MAT.GLASS]: [[0.03, 0.07, 0.09], LM.GLASS], [MAT.GLOW]: [C.cyan, LM.GLOW], [MAT.HOT]: [[0.05, 0.35, 0.5], LM.GLOW] };
    for (let i = 0; i < src.length; i += 7) { const [c, m] = col[src[i + 6]] || col[0]; out.push(src[i] * s, src[i + 1] * s, src[i + 2] * s + z, src[i + 3], src[i + 4], src[i + 5], c[0], c[1], c[2], m); }
    [[0, -1.75], [0.85, 0.95], [-0.85, 0.95]].forEach(([x, y]) => {
      b.pipe([[x, y, z - 0.1], [x, y + 0.08, z * 0.5], [x, y, 0.16]], 0.075, C.cream, LM.METAL); b.pipe([[x, y + 0.45, z - 0.15], [x, y + 0.04, z * 0.45]], 0.045, C.dark, LM.METAL);
      b.box(x - 0.24, y - 0.3, 0, 0.48, 0.6, 0.13, C.dark, LM.METAL, 0.05);
    });
    shipDetail(id, b, src, s, z, hull, trim);
    // Schůdky ke kokpitu
    [-0.24, 0.24].forEach(q => b.pipe([[-1.5, -1.05 + q, 0], [-0.4, -0.8 + q, z + 0.3]], 0.035, C.amber, LM.METAL)); for (let i = 1; i < 6; i++) { const t = i / 6; b.pipe([[-1.5 + 1.1 * t, -1.29 + 0.25 * t, t * (z + 0.3)], [-1.5 + 1.1 * t, -0.81 + 0.25 * t, t * (z + 0.3)]], 0.028, C.cream, LM.METAL, 6); }
    const extra = b.done(), all = new Float32Array(out.length + extra.length); all.set(out); all.set(extra, out.length); return all;
  }

  // Utržené křídlo: loď se rozřízne šikmou rovinou, díl za řezem se kreslí zvlášť
  const CUT = { scout: 1.12, fighter: 1.42, tank: 1.62 };
  function split(id, m) {
    const c = CUT[id], side = p => p[0] + 0.2 * (p[1] - 0.8) + 0.12 * (p[2] - 1.4) - c, A = [], B = [];
    for (let i = 0; i < m.length; i += 30) {
      const t = [0, 10, 20].map(k => Array.from(m.subarray(i + k, i + k + 10))), d = t.map(side);
      if (d.every(k => k <= 0)) { A.push(...t.flat()); continue; } if (d.every(k => k > 0)) { B.push(...t.flat()); continue; }
      [[A, -1], [B, 1]].forEach(([o, q]) => {
        const v = []; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], x = d[k] * q, y = d[(k + 1) % 3] * q; if (x > 0) v.push(a); if ((x > 0) !== (y > 0)) { const f = x / (x - y); v.push(a.map((e, j) => j === 9 ? e : e + (b[j] - e) * f)); } }
        for (let k = 1; k + 1 < v.length; k++) o.push(...v[0], ...v[k], ...v[k + 1]);
      });
    }
    const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < B.length; i += 10) for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], B[i + k]); hi[k] = max(hi[k], B[i + k]); }
    return { body: new Float32Array(A), wing: new Float32Array(B), mid: lo.map((k, i) => (k + hi[i]) / 2), low: (hi[2] - lo[2]) / 2, half: [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2], cut: c, joint: [c - 0.2 * (lo[1] - 0.8), lo[1], 1.42], end: hi[1] };
  }
  // Co kouká z trupu, když křídlo chybí: ohnuté výztuhy a přetržené kabely
  function stump() {
    const b = mesh(); for (let i = 0; i < 5; i++) { const y = -0.42 + i * 0.2, l = 0.2 + 0.16 * ((i * 37) % 5) / 4; b.pipe([[-0.12, y, 0], [l * 0.6, y + 0.02, 0.01], [l, y + 0.07 * (i % 2 ? 1 : -1), -0.09 - 0.05 * (i % 3)]], 0.026, C.steel, LM.METAL, 6); }
    [[-0.3, C.coral], [0.02, C.amber], [0.24, C.dark]].forEach(([y, c], i) => b.hose([[-0.1, y, 0], [0.18, y + 0.03, -0.02], [0.3, y + 0.05, -0.2], [0.24 + i * 0.05, y, -0.42 - i * 0.07]], 0.017, c, LM.PAINT, 6)); return b.done();
  }
  // Kusy pláště rozházené pod lodí
  function debris() {
    const b = mesh(), r = k => { const v = sin(k * 127.1) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < 26; i++) { const a = r(i) * 2.6 - 1.5, d = 1.3 + r(i + 40) * 2.2, x = 0.7 + cos(a) * d, y = sin(a) * d - 0.4, s = 0.05 + 0.15 * r(i + 80) ** 2, t = r(i + 9) * 6; b.face([[x + cos(t) * s * 2, y + sin(t) * s * 2, 0.02], [x + cos(t + 1.9) * s, y + sin(t + 1.9) * s, 0.03 + s * 0.8], [x + cos(t + 3.3) * s * 1.6, y + sin(t + 3.3) * s * 1.6, 0.02], [x + cos(t + 4.7) * s, y + sin(t + 4.7) * s, 0.015]], i % 3 ? C.steel : C.cream, LM.METAL, [x, y, -1]); }
    return b.done();
  }
  function hoist() { const b = mesh(); b.pipe([[0, 0, 0.42], [0, 0, 9]], 0.022, C.steel, LM.METAL, 6); [[-0.4, -0.35], [0.4, -0.35], [0, 0.5]].forEach(([x, y]) => b.pipe([[0, 0, 0.46], [x, y, 0.06]], 0.016, C.steel, LM.METAL, 6)); b.box(-0.09, -0.09, 0.4, 0.18, 0.18, 0.16, C.amber, LM.METAL, 0.03); return b.done(); }

  // Trofej: boss z herních dílů, postavený na výšku a zmenšený na metr a půl. Neporažený je jen černá silueta.
  function trophy(kind, won) {
    const v = [], skin = [0.05, 0.12, 0.14], pal = { cruiser: [0.95, 0.42, 0.08], crystal: [0.15, 0.75, 0.65], guardian: [1.1, 0.34, 0.08], nautilus: [1.0, 0.55, 0.16] }[kind];
    // Ulita loděnky: stejná spirála jako ve hře, v komorách světlo, mezi nimi rezavé plameny
    const shell = (x, y, up) => { const r = max(hypot(x, y), 0.012), a = Math.atan2(y, x) - 3.665, T = (Math.log(r) / 0.13933 - a) / 6.28318, j = Math.ceil(T - 0.012), f = j - T, q = a + 6.28318 * j, c = q * 2.07 + (f - 0.5) ** 2 * 1.5, id = Math.floor(c), cu = c - id - 0.5;
      if (up && q < -2.1 && abs(cu) < 0.27 && abs(f - 0.44) < 0.26) return [id % 3 ? [2.0, 1.15, 0.42] : [0.55, 1.1, 1.5], LM.GLOW]; return [sin(q * 9 + f * 2.4) > 0.25 && f < 0.7 ? [0.26, 0.085, 0.03] : [0.62, 0.5, 0.34], LM.PAINT]; };
    const col = !won ? {} : { [MAT.HULL]: [skin, LM.METAL], [MAT.DARK]: [C.cream, LM.PAINT], [MAT.ACCENT]: [pal.map(k => k * 0.5), LM.PAINT], [MAT.GLASS]: [[0.03, 0.07, 0.09], LM.GLASS], [MAT.GLOW]: [pal.map(k => k * 1.7), LM.GLOW], [MAT.HOT]: [[2.6, 0.9, 0.2], LM.GLOW] };
    const put = (name, x, y, z, az, ax, ay, sx, sy, sz) => {   // stejné otočení jako ve hře
      const src = Models.build[name](), ca = cos(az), sa = sin(az), cp = cos(ax), sp = sin(ax), cr = cos(ay), sr = sin(ay);
      const M = [[ca * cr - sa * sp * sr, sa * cr + ca * sp * sr, -cp * sr], [-sa * cp, ca * cp, sp], [ca * sr + sa * sp * cr, sa * sr - ca * sp * cr, cp * cr]], S = [sx, sy, sz];
      for (let i = 0; i < src.length; i += 7) {
        const p = [x, y, z], n = [0, 0, 0]; for (let a = 0; a < 3; a++) for (let k = 0; k < 3; k++) { p[k] += M[a][k] * src[i + a] * S[a]; n[k] += M[a][k] * src[i + 3 + a] / S[a]; }
        const l = hypot(...n) || 1, [c, m] = won && name === 'nautShell' ? shell(src[i], src[i + 1], src[i + 5] > 0.3) : col[src[i + 6]] || [[0.006, 0.009, 0.011], LM.PAINT]; v.push(p[0], -p[2], -p[1], n[0] / l, -n[2] / l, -n[1] / l, c[0], c[1], c[2], m);
      }
    };
    const eye = (x, y, z, s) => put('bossEye', x, y, z, 0, 0, 0, s, s, s);
    if (kind === 'cruiser') { put('bossManta', 0, 0, 0, 0, 0, 0, 1, 1, 1); [[0.2, -0.56, 0.1], [0.3, -0.4, 0.07], [0.15, -0.4, 0.055]].forEach(e => [-1, 1].forEach(q => eye(q * e[0], e[1], 0.42, e[2]))); }
    else if (kind === 'crystal') {
      for (let i = 0; i < 9; i++) { const e = i / 8 * 2 - 1; put('tentacle', e * 0.85, 0.08, -0.35 * cos(i * 2.1), -e * 0.22, 0, i, 0.75, 1.35 + 0.4 * sin(i * 2.4), 0.75); }
      for (let i = 0; i < 4; i++) { const e = i / 3 * 2 - 1; put('frill', e * 0.3, 0.05, 0.1 * i, -e * 0.16, 0, i * 0.7, 1.1, 1.1 + 0.2 * (i % 2), 1); }
      put('bossBell', 0, 0, 0, 0, 0.32, 0, 1, 1, 1); [[0, -0.36, 0.2], [-0.42, -0.3, 0.12], [0.42, -0.3, 0.12]].forEach(e => eye(e[0], e[1], 0.98 - abs(e[0]) * 0.55, e[2]));
    } else if (kind === 'nautilus') {
      if (won) { col[MAT.HULL] = [[0.34, 0.2, 0.12], LM.PAINT]; col[MAT.ACCENT] = [[0.42, 0.24, 0.13], LM.PAINT]; col[MAT.DARK] = [[0.05, 0.05, 0.05], LM.METAL]; }
      const h = (px, py) => [0.546 - px * 0.868 + py * 0.497, 0.315 - px * 0.497 - py * 0.868];   // stojí hlavou dolů, chapadla visí
      for (let i = 0; i < 12; i++) { const e = (i % 6) / 5 * 2 - 1, p = h(e * 0.17, -0.4); put('tentacle', p[0], p[1], i > 5 ? 0.16 : -0.12, 0.52 + e * 0.6, 0, i, 0.62, 0.85 + 0.2 * sin(i * 2.3), 0.62); }
      put('nautHead', 0.546, 0.315, 0, 0.52 + PI, 0, 0, 1, 1, 1); put('nautShell', 0, 0, 0, PI, 0, 0, 1, 1, 1); { const p = h(-0.09, -0.1); eye(p[0], p[1], 0.42, 0.17); }
    } else {
      [1, 2].forEach(i => put('levSeg', 0, 0.75 + i * 0.62, -0.1 - i * 0.18, 0, 0, 0, 0.95 - i * 0.14, 0.95, 0.9 - i * 0.1)); [-1, 1].forEach(q => put('levJaw', q * 0.4, -0.62, 0.16, q * 0.45, 0, 0, q, 1, 1));
      put('levHead', 0, 0, 0, 0, -0.1, 0, 1, 1, 1); [[0.42, -0.3, 0.15], [0.6, 0.02, 0.1], [0.27, -0.44, 0.07]].forEach(e => [-1, 1].forEach(q => eye(q * e[0], e[1], 0.52, e[2])));
    }
    const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < v.length; i += 10) for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], v[i + k]); hi[k] = max(hi[k], v[i + k]); }
    const k = min(1.95 / (hi[0] - lo[0]), 1.8 / (hi[2] - lo[2])), mid = lo.map((q, i) => (q + hi[i]) / 2); for (let i = 0; i < v.length; i += 10) { v[i] = (v[i] - mid[0]) * k; v[i + 1] = (v[i + 1] - mid[1]) * k; v[i + 2] = (v[i + 2] - lo[2]) * k; }
    return new Float32Array(v);
  }
  // Prstenec na podstavci: svítí jen pod poraženým bossem
  function halo() { const b = mesh(); b.pipe(Array.from({ length: 33 }, (_, i) => [cos(i / 16 * PI) * 0.54, sin(i / 16 * PI) * 0.54, 0.02]), 0.022, [1.5, 0.7, 0.2], LM.GLOW, 6); return b.done(); }
  function torch() { const b = mesh(); b.pipe([[0, 0, -0.06], [0, 0.05, -0.17], [0, 0.17, -0.21]], 0.018, C.brass, LM.METAL, 8); b.pipe([[0, -0.04, -0.02], [0, -0.16, -0.12], [0, -0.2, -0.5]], 0.012, C.rubber, LM.PAINT, 6); return b.done(); }

  // Otisk lodi na zemi: kudy pilot neprojde, protože by hlavou nebo tělem prošel trupem. Mřížka 8×8 m po 10 cm.
  function footprint(m) {
    const N = 80, g = new Uint8Array(N * N), r = 3.4, mark = (x, y) => { for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (i * i + j * j <= r * r) { const a = Math.floor((x + 4) * 10) + i, b = Math.floor((y + 4) * 10) + j; if (a >= 0 && b >= 0 && a < N && b < N) g[b * N + a] = 1; } };
    for (let i = 0; i < m.length; i += 30) {
      const p = [0, 10, 20].map(k => [m[i + k], m[i + k + 1], m[i + k + 2]]), n = max(1, Math.ceil(max(hypot(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]), hypot(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2])) / 0.12));
      for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const q = [0, 1, 2].map(k => p[0][k] + (p[1][k] - p[0][k]) * a / n + (p[2][k] - p[0][k]) * b / n); if (q[2] < 1.95) mark(q[0], q[1]); }
    }
    return (x, y) => { const a = Math.floor((x + 4) * 10), b = Math.floor((y + 4) * 10); return a >= 0 && b >= 0 && a < N && b < N && g[b * N + a] === 1; };
  }

  // ── Pilot: každý díl v souřadnicích svého kloubu (končetiny visí do −z, dopředu je +y) ──
  const BODY = { hip: 0.93, hipW: 0.105, thigh: 0.45, shin: 0.43, ankle: 0.09, chest: 0.24, shoulder: 0.245, shoulderZ: 0.29, neck: 0.4, upper: 0.29, fore: 0.26 };
  function pilot(o = {}) {
    const S = o.suit || [0.62, 0.55, 0.43], D = [0.045, 0.06, 0.07], P = o.pads || C.petrolHi, A = o.stripe || C.amber, G = o.visor || [0.32, 0.15, 0.035], SC = o.scarf || C.coral, K = LM.SUIT, part = fn => { const b = mesh(); fn(b); return b.done(); };
    const limb = (len, r0, r1, r2, c, band) => part(b => {
      const g = [[0.055, 0.35], [0.03, 0.8], [0, 1]].map(([z, k]) => ({ z, x: r0 * k })), n = 7;
      for (let i = 1; i <= n; i++) { const t = i / n, r = t < 0.4 ? r0 + (r1 - r0) * t / 0.4 : r1 + (r2 - r1) * (t - 0.4) / 0.6; g.push({ z: -len * t, x: r * (i % 2 ? 1 : 0.96) }); }
      g.push({ z: -len - 0.03, x: r2 * 0.75 }, { z: -len - 0.045, x: r2 * 0.3 });
      b.lathe(g, c, K, 14, (r, a, k) => band && band(r, a, k));
    });
    return {
      pelvis: part(b => { b.lathe([{ z: -0.12, x: 0.07, y: 0.08 }, { z: -0.09, x: 0.15, y: 0.12 }, { z: 0, x: 0.175, y: 0.13 }, { z: 0.09, x: 0.16, y: 0.115 }, { z: 0.15, x: 0.14, y: 0.105 }], S, K, 18);
        b.lathe([{ z: 0.045, x: 0.183, y: 0.138 }, { z: 0.055, x: 0.192, y: 0.146 }, { z: 0.105, x: 0.186, y: 0.142 }, { z: 0.112, x: 0.17, y: 0.128 }], D, LM.PAINT, 18); b.box(-0.045, 0.13, 0.05, 0.09, 0.035, 0.06, C.brass, LM.METAL, 0.012);
        [-1, 1].forEach(s => b.box(s * 0.185 - 0.045, -0.06, -0.06, 0.09, 0.12, 0.13, D, LM.PAINT, 0.025)); }),
      torso: part(b => {
        b.lathe([{ z: -0.05, x: 0.13, y: 0.1 }, { z: 0.02, x: 0.15, y: 0.112 }, { z: 0.12, x: 0.185, y: 0.128 }, { z: 0.24, x: 0.212, y: 0.14 }, { z: 0.32, x: 0.2, y: 0.13 }, { z: 0.38, x: 0.13, y: 0.105 }, { z: 0.42, x: 0.09, y: 0.085 }], S, K, 22, (r, a, k) => (k >= 3 && sin(a) < 0.45) ? P : null);
        b.lathe([{ z: 0.36, x: 0.15, y: 0.14 }, { z: 0.38, x: 0.165, y: 0.155 }, { z: 0.42, x: 0.165, y: 0.155 }, { z: 0.44, x: 0.14, y: 0.13 }], D, LM.METAL, 20);
        b.box(-0.1, 0.105, 0.1, 0.2, 0.06, 0.13, D, LM.PAINT, 0.02); b.box(-0.075, 0.155, 0.17, 0.05, 0.02, 0.035, C.cyan, LM.GLOW, 0.005); b.box(-0.01, 0.155, 0.17, 0.03, 0.02, 0.035, C.red, LM.GLOW, 0.005); b.box(-0.075, 0.155, 0.12, 0.13, 0.015, 0.03, C.cream, LM.PAINT, 0.005);
        [-1, 1].forEach(s => { b.pipe([[s * 0.13, 0.13, 0.08], [s * 0.15, 0.142, 0.22], [s * 0.145, 0.09, 0.355], [s * 0.14, -0.05, 0.37]], 0.022, D, LM.PAINT, 8); });
        // batoh
        b.box(-0.165, -0.29, 0.02, 0.33, 0.17, 0.34, P, LM.PAINT, 0.05); b.box(-0.11, -0.315, 0.09, 0.22, 0.04, 0.16, D, LM.METAL, 0.02); b.box(-0.03, -0.325, 0.2, 0.06, 0.02, 0.03, C.lamp.map(k => k * 0.5), LM.GLOW, 0.005);
        [-1, 1].forEach(s => b.lathe([{ z: 0, x: 0.03 }, { z: 0.02, x: 0.052 }, { z: 0.3, x: 0.052 }, { z: 0.34, x: 0.03 }].map(r => ({ ...r, ox: s * 0.19, oy: -0.21 })), C.cream, LM.METAL, 12, r => r.z > 0.01 && r.z < 0.1 ? null : null));
        [-1, 1].forEach(s => b.pipe([[s * 0.19, -0.21, 0.34], [s * 0.2, -0.16, 0.41], [s * 0.13, -0.08, 0.42]], 0.018, D, LM.PAINT, 6)); }),
      // přilba: hledí je z téže koule, jen se liší barva; obroučka navrch
      head: part(b => {
        const r = 0.172, ring = Array.from({ length: 15 }, (_, i) => { const a = -1.15 + 2.7 * i / 14; return { z: 0.14 + sin(a) * r * 1.04, x: Math.max(0.001, cos(a) * r), y: Math.max(0.001, cos(a) * r * 1.1), oy: 0.012 }; });
        b.lathe(ring, S, LM.PAINT, 30, (q, a) => { const f = sin(a), z = q.z - 0.14; if (f > 0.42 && z > -0.1 && z < 0.085) return [...G, LM.GLASS]; if (abs(cos(a)) < 0.2 && f < 0.5 || (abs(cos(a)) < 0.2 && z > 0.1)) return A; return null; });
        const rim = Array.from({ length: 25 }, (_, i) => { const g = i / 24 * PI * 2, h = cos(g) * 1.16, z = sin(g) * 0.092 - 0.006, k = Math.sqrt(Math.max(0, 1 - pow(z / (r * 1.04), 2))) * r * 1.015; return [sin(h) * k, 0.012 + cos(h) * k * 1.1, 0.14 + z]; }); b.pipe(rim, 0.013, D, LM.METAL, 6);
        [-1, 1].forEach(s => { b.pipe([[s * 0.15, 0, 0.13], [s * 0.198, 0, 0.13]], 0.055, P, LM.METAL, 14); b.pipe([[s * 0.198, 0, 0.13], [s * 0.205, 0, 0.13]], 0.03, C.cream, LM.METAL, 10); });
        b.pipe([[0.19, -0.02, 0.16], [0.2, -0.05, 0.34]], 0.008, D, LM.METAL, 6); b.ball(0.2, -0.05, 0.345, 0.014, 0.014, 0.014, C.red, LM.GLOW, 8); }),
      upper: limb(BODY.upper, 0.075, 0.068, 0.055, S, (r, a, k) => k < 5 && k > 0 ? P : null), fore: limb(BODY.fore, 0.058, 0.06, 0.046, S, (r, a, k) => k > 7 ? D : null),
      hand: part(b => { b.lathe([{ z: 0.03, x: 0.04 }, { z: 0.01, x: 0.052, y: 0.05 }, { z: -0.03, x: 0.045, y: 0.05 }, { z: -0.09, x: 0.032, y: 0.055, oy: 0.012 }, { z: -0.125, x: 0.022, y: 0.04, oy: 0.025 }, { z: -0.135, x: 0.01, y: 0.02, oy: 0.03 }], D, K, 12); b.ball(0, 0.05, -0.04, 0.019, 0.022, 0.042, D, K, 8); }),
      thigh: limb(BODY.thigh, 0.098, 0.09, 0.068, S), shin: part(b => {
        b.lathe([{ z: 0.055, x: 0.03 }, { z: 0.03, x: 0.058 }, { z: 0, x: 0.07 }, { z: -0.1, x: 0.07 }, { z: -0.18, x: 0.076, oy: -0.008 }, { z: -0.26, x: 0.07 }, { z: -0.27, x: 0.082 }, { z: -0.31, x: 0.086 }, { z: -0.4, x: 0.075 }, { z: -0.45, x: 0.06 }], S, K, 14, (r, a, k) => k >= 5 ? D : null);
        b.lathe([{ z: -0.09, x: 0.02, y: 0.012 }, { z: -0.07, x: 0.05, y: 0.024 }, { z: 0.02, x: 0.055, y: 0.028 }, { z: 0.05, x: 0.03, y: 0.015 }].map(r => ({ ...r, oy: 0.062 })), P, LM.PAINT, 12); }),
      foot: part(b => { b.lathe([{ z: -0.09, x: 0.056, y: 0.135, oy: 0.055, q: 0.75 }, { z: -0.055, x: 0.06, y: 0.14, oy: 0.055, q: 0.75 }], C.rubber, LM.PAINT, 18); b.lathe([{ z: -0.056, x: 0.055, y: 0.132, oy: 0.055, q: 0.8 }, { z: -0.02, x: 0.056, y: 0.12, oy: 0.045 }, { z: 0.02, x: 0.055, y: 0.085, oy: 0.015 }, { z: 0.06, x: 0.055, y: 0.06 }], D, K, 18); b.box(-0.05, 0.12, -0.05, 0.1, 0.05, 0.035, C.steel, LM.METAL, 0.015); }),
      collar: part(b => b.lathe([{ z: -0.05, x: 0.13, y: 0.115 }, { z: -0.03, x: 0.175, y: 0.16 }, { z: 0.01, x: 0.18, y: 0.165 }, { z: 0.045, x: 0.15, y: 0.14 }, { z: 0.05, x: 0.12, y: 0.11 }], SC, K, 20)),
      cloth: part(b => b.lathe([{ z: 0.015, x: 0.075, y: 0.014 }, { z: -0.5, x: 0.08, y: 0.016 }, { z: -1.02, x: 0.075, y: 0.014 }], C.coral, K, 12)),
    };
  }

  return { split, stump, hoist, debris, room, outside, rock, meteor, ship, footprint, trophy, halo, torch, pilot, TROPHY, BODY, LIGHTS, BLOCK, ROOM, C };
})();
