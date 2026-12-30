// ─── VOID RUNNER — 3D MODELY ────────────────────────────────────────────────
// Modely se skládají v kódu (žádné soubory ke stahování). Jednotka = "délka lodi":
// čumák míří na -y, vršek lodi na +z (ke kameře).
// Vrchol: pozice(3) normála(3) materiál(1)

const MAT = { HULL: 0, DARK: 1, ACCENT: 2, GLASS: 3, GLOW: 4, HOT: 5 };

const Models = (() => {
  function builder() {
    const v = [];
    function tri(a, b, c, m, o) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) return;
      nx /= l; ny /= l; nz /= l;
      // Normála vždy ven od středu dílu — nemusím hlídat pořadí vrcholů
      const cx = (a[0] + b[0] + c[0]) / 3 - o[0], cy = (a[1] + b[1] + c[1]) / 3 - o[1], cz = (a[2] + b[2] + c[2]) / 3 - o[2];
      if (nx * cx + ny * cy + nz * cz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      [a, b, c].forEach(p => v.push(p[0], p[1], p[2], nx, ny, nz, m));
    }
    function center(pts) {
      const o = [0, 0, 0];
      pts.forEach(p => { o[0] += p[0]; o[1] += p[1]; o[2] += p[2]; });
      return o.map(k => k / pts.length);
    }
    function skin(rings, m) {
      for (let i = 0; i < rings.length - 1; i++) {
        const A = rings[i], C = rings[i + 1], o = center([...A, ...C]), n = A.length;
        for (let k = 0; k < n; k++) {
          const j = (k + 1) % n;
          tri(A[k], A[j], C[k], m, o); tri(A[j], C[j], C[k], m, o);
        }
      }
      [[rings[0], rings[1]], [rings[rings.length - 1], rings[rings.length - 2]]].forEach(([R, S]) => {
        const c = center(R), o = center(S);
        R.forEach((p, k) => tri(p, R[(k + 1) % R.length], c, m, o));
      });
    }
    // Trup: řezy podél y — { y, w půlšířka, t nahoru, b dolů, x, z posun }
    function loft(secs, m) {
      skin(secs.map(s => {
        const x = s.x || 0, z = s.z || 0;
        return [[s.w, 0], [s.w * 0.55, s.t], [-s.w * 0.55, s.t], [-s.w, 0], [-s.w * 0.55, -s.b], [s.w * 0.55, -s.b]]
          .map(([px, pz]) => [x + px, s.y, z + pz]);
      }), m);
    }
    // Deska: konvexní obrys v rovině xy, zkosená horní hrana
    function plate(poly, z0, z1, m, inset = 0.82) {
      const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
      const mid = z0 + (z1 - z0) * 0.55;
      const at = (k, z) => poly.map(p => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k, z + (p[2] || 0)]);
      skin([at(inset, z0), at(1, mid), at(inset, z1)], m);
    }
    function tube(x, y0, y1, z, r0, r1, m, n = 10) {
      const ring = (y, r) => Array.from({ length: n }, (_, i) => {
        const a = i / n * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
      });
      skin([ring(y0, r0), ring(y1, r1)], m);
    }
    function disc(x, y, z, r, m, n = 14) {   // plochý kotouč ke kameře (svítící okna, oči)
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2;
        tri([x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z], [x, y, z + r * 0.35], m, [x, y, z - 1]);
      }
    }
    function spike(p, d, len, r, m, n = 5) {   // krystal / trn ve směru d
      const l = Math.hypot(...d); d = d.map(k => k / l);
      const up = Math.abs(d[2]) < 0.8 ? [0, 0, 1] : [1, 0, 0];
      let a = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
      const al = Math.hypot(...a); a = a.map(k => k / al);
      const b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
      const ring = (t, rr) => Array.from({ length: n }, (_, i) => {
        const g = i / n * Math.PI * 2, c = Math.cos(g) * rr, s = Math.sin(g) * rr;
        return [0, 1, 2].map(k => p[k] + d[k] * t + a[k] * c + b[k] * s);
      });
      skin([ring(0, r * 0.75), ring(len * 0.62, r), ring(len, r * 0.04)], m);
    }
    // ── Živé tvary: hladká plocha z funkce p(i, j); osa určuje, kam je "ven" ──
    function surf(p, nu, nv, mat, axis) {
      const P = [], N = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) P.push(p(i / nu, j / nv));
      const e = 0.004;
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const u = i / nu, w = j / nv, c = P[i * (nv + 1) + j];
        const A = p(Math.min(1, u + e), w), A0 = p(Math.max(0, u - e), w), C = p(u, w + e), C0 = p(u, w - e);
        const a = A.map((k, q) => k - A0[q]), b = C.map((k, q) => k - C0[q]);
        let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const l = Math.hypot(...n) || 1, o = axis ? axis(u) : [c[0], c[1], c[2] - 9];
        if (n[0] * (c[0] - o[0]) + n[1] * (c[1] - o[1]) + n[2] * (c[2] - o[2]) < 0) n = n.map(k => -k);
        N.push(n.map(k => k / l));
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = i * (nv + 1) + j, q = [a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1], m = typeof mat === 'function' ? mat((i + 0.5) / nu, (j + 0.5) / nv) : mat;
        q.forEach(k => v.push(...P[k], ...N[k], m));
      }
    }
    // Tělo: hladce propojené oválné řezy { y, w, t, b, x, z }; shape(u, úhel) = svaly, laloky
    function body(secs, mat, o = {}) {
      const S = secs.map(k => [k.y, k.w, k.t === undefined ? k.w : k.t, k.b === undefined ? k.w : k.b, k.x || 0, k.z || 0]), n = S.length - 1;
      const at = u => {
        const t = Math.min(u * n, n - 1e-6), i = Math.floor(t), f = t - i, g = k => S[Math.max(0, Math.min(n, k))], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
        return b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f * f * f));
      };
      surf((u, w) => {
        const k = at(u), a = w * Math.PI * 2, m = o.shape ? o.shape(u, a) : 1, sn = Math.sin(a);
        return [k[4] + Math.cos(a) * Math.max(0.004, k[1]) * m, k[0], k[5] + sn * Math.max(0.004, sn > 0 ? k[2] : k[3]) * m];
      }, (o.seg || 5) * n, o.n || 22, mat, u => { const k = at(u); return [k[4], k[0], k[5]]; });
    }
    const both = f => { f(1); f(-1); };
    return { v, surf, body, tri, loft, plate, tube, disc, spike, both, done: () => new Float32Array(v) };
  }

  // Koule z dvacetistěnu; radius(dir) tvaruje povrch, normály jsou hladké
  function blob(sub, radius, mat) {
    const t = (1 + Math.sqrt(5)) / 2;
    let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
      .map(p => { const l = Math.hypot(...p); return p.map(k => k / l); });
    let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let s = 0; s < sub; s++) {
      const mid = new Map(), out = [];
      const m = (a, b) => {
        const k = a < b ? a * 1e5 + b : b * 1e5 + a;
        if (!mid.has(k)) { const p = V[a].map((c, i) => c + V[b][i]), l = Math.hypot(...p); V.push(p.map(c => c / l)); mid.set(k, V.length - 1); }
        return mid.get(k);
      };
      F.forEach(([a, b, c]) => { const x = m(a, b), y = m(b, c), z = m(c, a); out.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); });
      F = out;
    }
    const P = V.map(d => { const r = radius(d); return d.map(k => k * r); });
    const N = V.map(() => [0, 0, 0]);
    F.forEach(([a, b, c]) => {
      const u = P[b].map((k, i) => k - P[a][i]), w = P[c].map((k, i) => k - P[a][i]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const s = n[0] * P[a][0] + n[1] * P[a][1] + n[2] * P[a][2] < 0 ? -1 : 1;
      [a, b, c].forEach(i => n.forEach((k, j) => { N[i][j] += k * s; }));
    });
    const v = [];
    F.forEach(f => f.forEach(i => { const l = Math.hypot(...N[i]) || 1; v.push(...P[i], N[i][0] / l, N[i][1] / l, N[i][2] / l, mat); }));
    return v;
  }

  // Hrbolatý kámen: pár směrových "sekyrou useknutých" ploch + vlny
  function rockRadius(seed, chop) {
    let s = seed * 9301 + 49297;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const cuts = Array.from({ length: chop }, () => {
      const z = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - z * z);
      return [Math.cos(a) * q, Math.sin(a) * q, z, 0.62 + rnd() * 0.24];
    });
    const w = Array.from({ length: 4 }, () => [rnd() * 5 + 1, rnd() * 5 + 1, rnd() * 5 + 1, rnd() * 6]);
    return d => {
      let r = 1;
      cuts.forEach(c => { const k = d[0] * c[0] + d[1] * c[1] + d[2] * c[2]; if (k > 0.05) r = Math.min(r, c[3] / k); });
      w.forEach((f, i) => { r += Math.sin(d[0] * f[0] + d[1] * f[1] + d[2] * f[2] + f[3]) * 0.035 / (1 + i * 0.4); });
      return r;
    };
  }

  const M = MAT;
  const make = f => { const b = builder(); f(b); return b.done(); };

  function engine(b, x, y, z, r) {
    b.tube(x, y - r * 1.8, y, z, r * 0.8, r, M.DARK);
    b.tube(x, y - r * 0.2, y + r * 0.12, z, r * 0.7, r * 0.55, M.HOT);
  }

  const build = {
    // ── Hráč ──
    fighter: () => make(b => {
      b.loft([{ y: -1.12, w: 0.03, t: 0.02, b: 0.02 }, { y: -0.7, w: 0.13, t: 0.09, b: 0.07 }, { y: -0.15, w: 0.24, t: 0.19, b: 0.12 }, { y: 0.35, w: 0.27, t: 0.18, b: 0.13 }, { y: 0.58, w: 0.18, t: 0.12, b: 0.1 }], M.HULL);
      b.loft([{ y: -0.62, w: 0.03, t: 0.03, b: 0.01, z: 0.09 }, { y: -0.36, w: 0.1, t: 0.1, b: 0.02, z: 0.13 }, { y: -0.02, w: 0.08, t: 0.07, b: 0.02, z: 0.18 }], M.GLASS);
      b.plate([[-0.05, 0.02], [0.05, 0.02], [0.07, 0.5], [-0.07, 0.5]], 0.15, 0.27, M.ACCENT);
      b.both(s => {
        b.plate([[s * 0.18, -0.12], [s * 0.6, 0.12], [s * 1.02, 0.36], [s * 0.98, 0.56], [s * 0.2, 0.46]], -0.05, 0.08, M.HULL);
        b.plate([[s * 0.62, 0.16], [s * 1.0, 0.38], [s * 0.97, 0.47], [s * 0.6, 0.3]], 0.05, 0.12, M.ACCENT);
        b.loft([{ y: -0.2, w: 0.05, t: 0.05, b: 0.05, x: s * 0.42, z: 0.02 }, { y: 0.1, w: 0.12, t: 0.12, b: 0.1, x: s * 0.42, z: 0.02 }, { y: 0.52, w: 0.11, t: 0.11, b: 0.09, x: s * 0.42, z: 0.02 }], M.HULL);
        engine(b, s * 0.42, 0.62, 0.02, 0.1);
        b.tube(s * 0.98, -0.12, 0.42, 0.03, 0.022, 0.035, M.DARK, 6);          // kanóny na křídlech
        b.plate([[s * 0.4, 0.18], [s * 0.44, 0.18], [s * 0.45, 0.62], [s * 0.41, 0.62]], 0.1, 0.36, M.ACCENT);
      });
      engine(b, 0, 0.68, 0.02, 0.12);
    }),
    scout: () => make(b => {
      b.loft([{ y: -1.25, w: 0.02, t: 0.02, b: 0.02 }, { y: -0.5, w: 0.12, t: 0.1, b: 0.07 }, { y: 0.2, w: 0.19, t: 0.16, b: 0.1 }, { y: 0.55, w: 0.12, t: 0.1, b: 0.08 }], M.HULL);
      b.loft([{ y: -0.72, w: 0.03, t: 0.03, b: 0.01, z: 0.07 }, { y: -0.42, w: 0.08, t: 0.09, b: 0.02, z: 0.1 }, { y: -0.08, w: 0.06, t: 0.06, b: 0.02, z: 0.14 }], M.GLASS);
      b.both(s => {
        b.plate([[s * 0.12, 0.0], [s * 0.86, 0.5], [s * 0.92, 0.72], [s * 0.7, 0.62], [s * 0.14, 0.38]], -0.03, 0.06, M.HULL);
        b.plate([[s * 0.5, 0.28], [s * 0.86, 0.52], [s * 0.9, 0.66], [s * 0.52, 0.42]], 0.04, 0.1, M.ACCENT);
        b.plate([[s * 0.1, -0.5], [s * 0.36, -0.34], [s * 0.34, -0.26], [s * 0.1, -0.32]], 0, 0.05, M.ACCENT);
        engine(b, s * 0.17, 0.66, 0.02, 0.1);
      });
    }),
    tank: () => make(b => {
      b.loft([{ y: -0.8, w: 0.2, t: 0.1, b: 0.08 }, { y: -0.45, w: 0.36, t: 0.22, b: 0.16 }, { y: 0.35, w: 0.42, t: 0.26, b: 0.18 }, { y: 0.62, w: 0.32, t: 0.18, b: 0.14 }], M.HULL);
      b.loft([{ y: -0.5, w: 0.06, t: 0.04, b: 0.01, z: 0.18 }, { y: -0.3, w: 0.14, t: 0.1, b: 0.02, z: 0.2 }, { y: 0, w: 0.12, t: 0.07, b: 0.02, z: 0.23 }], M.GLASS);
      b.both(s => {
        b.plate([[s * 0.34, -0.5], [s * 0.86, -0.28], [s * 0.94, 0.4], [s * 0.72, 0.62], [s * 0.36, 0.5]], -0.12, 0.17, M.HULL);
        b.plate([[s * 0.52, -0.36], [s * 0.82, -0.22], [s * 0.87, 0.1], [s * 0.54, 0.06]], 0.14, 0.23, M.ACCENT);
        b.tube(s * 0.62, -0.86, -0.2, 0.04, 0.055, 0.075, M.DARK, 8);
        engine(b, s * 0.6, 0.76, 0, 0.14);
      });
      engine(b, 0, 0.78, 0.02, 0.15);
    }),

    // ── Nepřátelé: každá role má jinou siluetu ──
    chaser: () => make(b => {   // dráp — křídla dopředu
      b.loft([{ y: -0.62, w: 0.05, t: 0.05, b: 0.04 }, { y: -0.2, w: 0.2, t: 0.2, b: 0.12 }, { y: 0.35, w: 0.22, t: 0.17, b: 0.12 }, { y: 0.6, w: 0.1, t: 0.08, b: 0.08 }], M.HULL);
      b.disc(0, -0.2, 0.2, 0.1, M.GLOW);
      b.both(s => {
        b.plate([[s * 0.15, 0.0], [s * 0.7, 0.12], [s * 0.86, -0.2], [s * 0.72, 0.42], [s * 0.18, 0.42]], -0.05, 0.1, M.HULL);
        b.plate([[s * 0.68, 0.1], [s * 0.86, -0.2], [s * 0.6, -0.98], [s * 0.62, -0.3]], -0.03, 0.1, M.ACCENT);
        engine(b, s * 0.3, 0.6, 0.02, 0.1);
      });
    }),
    shooter: () => make(b => {   // dlouhý kanón
      b.tube(0, -1.12, 0, 0.08, 0.055, 0.09, M.DARK, 8);
      b.tube(0, -1.16, -1.0, 0.08, 0.085, 0.085, M.ACCENT, 8);
      b.loft([{ y: -0.4, w: 0.16, t: 0.12, b: 0.1 }, { y: 0, w: 0.32, t: 0.24, b: 0.14 }, { y: 0.45, w: 0.26, t: 0.18, b: 0.12 }], M.HULL);
      b.disc(0, 0.08, 0.24, 0.13, M.GLOW);
      b.both(s => {
        b.plate([[s * 0.26, -0.1], [s * 0.92, 0.3], [s * 0.86, 0.62], [s * 0.24, 0.36]], -0.05, 0.08, M.HULL);
        b.plate([[s * 0.76, 0.2], [s * 0.96, 0.1], [s * 0.96, 0.72], [s * 0.78, 0.6]], -0.08, 0.17, M.ACCENT);
      });
      engine(b, 0, 0.62, 0.02, 0.15);
    }),
    heavy: () => make(b => {   // štíty kolem trupu
      b.loft([{ y: -0.6, w: 0.28, t: 0.16, b: 0.12 }, { y: -0.2, w: 0.44, t: 0.32, b: 0.2 }, { y: 0.4, w: 0.42, t: 0.3, b: 0.2 }, { y: 0.66, w: 0.26, t: 0.16, b: 0.14 }], M.HULL);
      b.plate([[-0.42, -0.94], [0.42, -0.94], [0.6, -0.62], [0, -0.52], [-0.6, -0.62]], -0.1, 0.26, M.ACCENT);
      b.disc(0, 0.02, 0.32, 0.12, M.GLOW);
      b.both(s => {
        b.plate([[s * 0.5, -0.62], [s * 0.84, -0.42], [s * 0.92, 0.36], [s * 0.6, 0.66], [s * 0.48, 0.3]], -0.14, 0.24, M.HULL);
        b.plate([[s * 0.68, -0.3], [s * 0.82, -0.24], [s * 0.86, 0.24], [s * 0.68, 0.3]], 0.2, 0.3, M.ACCENT);
        engine(b, s * 0.25, 0.78, 0, 0.13);
      });
    }),
    bomber: () => make(b => {   // kulatý, nálože venku
      b.v.push(...blob(2, d => 0.52 * (1 - 0.3 * Math.abs(d[2])), M.HULL));
      b.disc(0, -0.12, 0.36, 0.17, M.GLOW);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * 6.283 + 0.52, x = Math.cos(a), y = Math.sin(a);
        b.spike([x * 0.44, y * 0.44, 0], [x, y, 0.1], 0.44, 0.15, i % 2 ? M.ACCENT : M.DARK, 6);
      }
      engine(b, 0, 0.72, 0, 0.14);
    }),
    splitter: () => make(b => {   // dvě půlky spojené jádrem
      b.v.push(...blob(1, () => 0.2, M.GLOW));
      b.both(s => {
        b.loft([{ y: -0.85, w: 0.05, t: 0.05, b: 0.05, x: s * 0.24 }, { y: -0.2, w: 0.2, t: 0.22, b: 0.14, x: s * 0.4 }, { y: 0.35, w: 0.2, t: 0.18, b: 0.14, x: s * 0.42 }, { y: 0.7, w: 0.05, t: 0.06, b: 0.05, x: s * 0.3 }], M.HULL);
        b.plate([[s * 0.52, -0.2], [s * 0.95, 0.02], [s * 0.8, 0.5], [s * 0.54, 0.34]], -0.04, 0.12, M.ACCENT);
      });
    }),
    elite: () => make(b => {   // velitelská loď
      b.loft([{ y: -0.95, w: 0.08, t: 0.06, b: 0.06 }, { y: -0.45, w: 0.24, t: 0.2, b: 0.14 }, { y: 0.1, w: 0.36, t: 0.34, b: 0.2 }, { y: 0.55, w: 0.3, t: 0.24, b: 0.18 }], M.HULL);
      b.loft([{ y: -0.1, w: 0.08, t: 0.08, b: 0, z: 0.28 }, { y: 0.12, w: 0.16, t: 0.18, b: 0, z: 0.3 }, { y: 0.4, w: 0.12, t: 0.12, b: 0, z: 0.26 }], M.ACCENT);
      b.disc(0, -0.38, 0.22, 0.12, M.GLOW);
      b.both(s => {
        b.plate([[s * 0.3, -0.2], [s * 0.85, -0.05], [s * 1.1, 0.4], [s * 0.7, 0.55], [s * 0.3, 0.45]], -0.08, 0.14, M.HULL);
        b.plate([[s * 0.82, -0.02], [s * 1.1, 0.38], [s * 1.04, -0.75], [s * 0.92, -0.6]], -0.04, 0.16, M.ACCENT);
        b.plate([[s * 0.36, 0.1], [s * 0.7, 0.18], [s * 0.6, 0.86], [s * 0.42, 0.7]], 0.1, 0.24, M.ACCENT);
        engine(b, s * 0.24, 0.7, 0, 0.14);
        b.tube(s * 0.55, -0.62, 0.1, 0.05, 0.05, 0.07, M.DARK, 8);
      });
    }),

    // ── Kameny, loot, překážky ──
    rock0: () => new Float32Array(blob(3, rockRadius(3, 9), M.HULL)),
    rock1: () => new Float32Array(blob(3, rockRadius(11, 12), M.HULL)),
    rock2: () => new Float32Array(blob(3, rockRadius(29, 7), M.HULL)),
    shard: () => new Float32Array(blob(0, rockRadius(5, 3), M.HULL)),
    sphere: () => new Float32Array(blob(4, () => 1, M.HULL)),
    crystalRock: () => make(b => {
      b.v.push(...blob(2, d => 0.72 * rockRadius(17, 9)(d), M.HULL));
      [[0.5, -0.6, 0.6], [-0.7, 0.1, 0.6], [0.2, 0.7, 0.5], [0.05, -0.05, 1], [0.9, 0.3, 0.2], [-0.4, -0.9, 0.2]].forEach((d, i) => {
        const l = Math.hypot(...d);
        b.spike(d.map(k => k / l * 0.45), d, 0.5 + (i % 3) * 0.13, 0.13, M.GLOW);
      });
    }),
    gem: () => make(b => { b.spike([0, 0.15, 0], [0, -1, 0], 1.15, 0.62, M.GLOW, 4); b.spike([0, -0.15, 0], [0, 1, 0], 1.15, 0.62, M.GLOW, 4); }),
    cargo: () => make(b => {
      b.plate([[-1, -0.5], [1, -0.5], [1, 0.5], [-1, 0.5]], -0.35, 0.4, M.HULL, 0.92);
      [-0.6, 0, 0.6].forEach(x => b.plate([[x - 0.1, -0.54], [x + 0.1, -0.54], [x + 0.1, 0.54], [x - 0.1, 0.54]], -0.38, 0.46, M.ACCENT, 0.95));
      b.disc(0.3, 0, 0.42, 0.13, M.GLOW);
      b.both(s => engine(b, s * 0.8, 0.74, 0, 0.14));
    }),
    fuel: () => make(b => {
      b.tube(0, -0.85, 0.85, 0, 0.62, 0.62, M.HULL, 16);
      [-0.6, 0.6].forEach(y => b.tube(0, y - 0.1, y + 0.1, 0, 0.69, 0.69, M.ACCENT, 16));
      b.tube(0, -0.14, 0.14, 0, 0.66, 0.66, M.HOT, 16);
      b.tube(0, -1.05, -0.8, 0, 0.18, 0.24, M.DARK, 10);
    }),
    chest: () => make(b => {
      b.plate([[-1, -0.25], [1, -0.25], [1, 0.75], [-1, 0.75]], -0.4, 0.45, M.HULL, 0.94);
      b.plate([[-1.06, -0.8], [1.06, -0.8], [1.06, -0.2], [-1.06, -0.2]], -0.4, 0.6, M.ACCENT, 0.86);
      [-0.72, 0.72].forEach(x => b.plate([[x - 0.09, -0.84], [x + 0.09, -0.84], [x + 0.09, 0.79], [x - 0.09, 0.79]], -0.4, 0.62, M.DARK, 0.95));
      b.disc(0, -0.2, 0.62, 0.2, M.GLOW);
    }),
    pickup: () => make(b => {
      const hex = r => Array.from({ length: 6 }, (_, i) => [Math.cos(i / 6 * 6.283 + 0.52) * r, Math.sin(i / 6 * 6.283 + 0.52) * r]);
      b.plate(hex(1), -0.3, 0.3, M.HULL, 0.8);
      b.plate(hex(0.74), 0.2, 0.42, M.ACCENT, 0.86);
      b.plate(hex(0.58), 0.3, 0.5, M.GLASS, 0.9);
    }),
    pillar: () => make(b => {   // y: 0 = horní konec, 1 = spodní (škáluje se nerovnoměrně)
      b.loft([{ y: 0, w: 0.42, t: 0.4, b: 0.4 }, { y: 0.86, w: 0.5, t: 0.45, b: 0.45 }, { y: 0.92, w: 0.72, t: 0.6, b: 0.6 }, { y: 0.97, w: 0.55, t: 0.5, b: 0.5 }, { y: 1.06, w: 0.03, t: 0.03, b: 0.03 }], M.HULL);
      [0.14, 0.36, 0.58, 0.8].forEach(y => b.loft([{ y: y - 0.012, w: 0.56, t: 0.5, b: 0.5 }, { y: y + 0.012, w: 0.56, t: 0.5, b: 0.5 }], M.GLOW));
    }),
    ring: () => make(b => {
      const n = 72;
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.2832, c = (i + 1) / n * 6.2832, p = (g, r) => [Math.cos(g) * r, Math.sin(g) * r, 0];
        b.tri(p(a, 1.3), p(c, 1.3), p(a, 2.1), M.HULL, [0, 0, -9]); b.tri(p(c, 1.3), p(c, 2.1), p(a, 2.1), M.HULL, [0, 0, -9]);
      }
    }),

    // ── Boss: popraskané jádro, okolo krouží pancíř ──
    // ── Bossové = vesmírné bytosti ──────────────────────────────────────────
    // Živá loď: rejnok s křídly, krunýřem a dlouhým ocasem; hlava na -y
    bossManta: () => make(b => {
      b.body([{ y: -0.86, w: 0.1, t: 0.06, b: 0.06 }, { y: -0.7, w: 0.3, t: 0.16, b: 0.14 }, { y: -0.3, w: 0.44, t: 0.32, b: 0.24 }, { y: 0.2, w: 0.42, t: 0.38, b: 0.26 }, { y: 0.6, w: 0.24, t: 0.24, b: 0.18 }, { y: 0.95, w: 0.09, t: 0.1, b: 0.09 }, { y: 1.5, w: 0.05 }, { y: 2.1, w: 0.03 }, { y: 2.5, w: 0.005 }], M.HULL,
        { seg: 6, shape: (u, a) => 1 + 0.05 * Math.sin(u * 60) * Math.max(0, Math.sin(a)) * (u < 0.6 ? 1 : 0) });
      b.both(s => {
        // Křídlo: náběžná hrana se prohýbá dopředu, odtoková je zubatá
        b.surf((u, w) => {
          const lead = -0.62 + 0.18 * u + 0.62 * Math.pow(u, 2.6), trail = 0.62 - 0.32 * u + 0.45 * Math.pow(u, 5) + 0.05 * Math.sin(u * 19) * w;
          const y = lead + (trail - lead) * w;
          return [s * (0.2 + u * 1.42), y, 0.2 * (1 - u) * Math.sin(Math.PI * Math.min(1, w * 0.9 + 0.12)) + 0.05 * u + 0.022 * Math.sin(w * 26) * (1 - u)];
        }, 22, 14, (u, w) => w > 0.55 || u > 0.72 ? M.ACCENT : M.HULL);
        // Hlavové laloky kolem tlamy
        // Hladké srpy kolem oka, stejný materiál jako tělo
        b.body([{ y: -0.42, w: 0.10, x: s * 0.27 }, { y: -0.7, w: 0.115, x: s * 0.40 }, { y: -0.98, w: 0.085, x: s * 0.43, z: 0.02 }, { y: -1.24, w: 0.05, x: s * 0.35, z: 0.03 }, { y: -1.46, w: 0.006, x: s * 0.2, z: 0.04 }], M.HULL, { seg: 6, n: 16 });
        b.body([{ y: -0.35, w: 0.07, x: s * 0.5 }, { y: -0.58, w: 0.07, x: s * 0.63 }, { y: -0.8, w: 0.045, x: s * 0.68, z: 0.02 }, { y: -1.0, w: 0.005, x: s * 0.62, z: 0.03 }], M.ACCENT, { seg: 6, n: 14 });
        for (let i = 0; i < 4; i++) b.disc(s * (0.55 + i * 0.22), -0.3 + i * 0.11, 0.2 - i * 0.03, 0.055 - i * 0.007, M.GLOW, 10);
        b.body([{ y: 0.36, w: 0.07, x: s * 0.26, z: 0.1 }, { y: 0.6, w: 0.065, x: s * 0.38, z: 0.16 }, { y: 0.82, w: 0.035, x: s * 0.46, z: 0.21 }, { y: 1.02, w: 0.004, x: s * 0.5, z: 0.25 }], M.ACCENT, { seg: 6, n: 14 });
      });
      // Hladký hřbet se světly
      b.body([{ y: -0.52, w: 0.02, z: 0.2 }, { y: -0.3, w: 0.13, t: 0.13, b: 0.1, z: 0.26 }, { y: 0.05, w: 0.17, t: 0.15, b: 0.1, z: 0.3 }, { y: 0.4, w: 0.1, t: 0.09, b: 0.08, z: 0.24 }, { y: 0.7, w: 0.01, z: 0.12 }], M.HULL, { seg: 6, n: 18 });
      for (let i = 0; i < 4; i++) b.disc(0, -0.26 + i * 0.2, 0.40 + 0.04 * Math.sin(i * 1.2), 0.035 - i * 0.004, M.GLOW, 12);
      b.disc(0, -0.76, 0.12, 0.13, M.HOT);
    }),
    // Vesmírná medúza: zvon nahoře (-y), okraj s laloky
    bossBell: () => make(b => {
      b.body([{ y: -1.02, w: 0.02 }, { y: -0.96, w: 0.36 }, { y: -0.74, w: 0.7 }, { y: -0.4, w: 0.92 }, { y: -0.05, w: 1.0 }, { y: 0.16, w: 1.06 }, { y: 0.2, w: 0.94 }, { y: 0.06, w: 0.62 }, { y: 0.02, w: 0.05 }],
        (u, w) => u > 0.62 ? M.ACCENT : (Math.floor(w * 16) % 2 && u > 0.16 && u < 0.56 ? M.ACCENT : M.HULL), { seg: 5, n: 64, shape: (u, a) => 1 + (0.02 + 0.055 * u) * Math.cos(a * 8) });
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; b.v.push(...blob(1, () => 0.05, M.GLOW).map((k, q) => q % 7 === 0 ? k + Math.cos(a) * 1.05 : q % 7 === 1 ? k + 0.18 : q % 7 === 2 ? k + Math.sin(a) * 1.05 : k)); }
    }),
    // Chapadlo: kořen v 0, špička v +y; vlní ho shader
    tentacle: () => make(b => {
      b.body([{ y: 0, w: 0.1 }, { y: 0.2, w: 0.085 }, { y: 0.45, w: 0.06 }, { y: 0.75, w: 0.036 }, { y: 1, w: 0.005 }], M.HULL, { seg: 7, n: 10 });
      for (let i = 0; i < 6; i++) b.disc(0, 0.12 + i * 0.13, 0.088 - i * 0.011, 0.03 - i * 0.003, M.GLOW, 8);
    }),
    // Krajkové rameno medúzy
    frill: () => make(b => b.surf((u, w) => [(w - 0.5) * (0.34 - 0.24 * u) + 0.05 * Math.sin(u * 22) * (w - 0.5) * 2, u, 0.07 * Math.sin(u * 17 + w * 5)], 30, 6, M.ACCENT)),
    // Leviathan: hlava s čelistmi, články těla a ocasní ploutev
    levHead: () => make(b => {
      b.body([{ y: -1.1, w: 0.015 }, { y: -1.07, w: 0.11, t: 0.07, b: 0.09 }, { y: -0.98, w: 0.2, t: 0.12, b: 0.16 }, { y: -0.8, w: 0.44, t: 0.3, b: 0.3 }, { y: -0.35, w: 0.66, t: 0.52, b: 0.42 }, { y: 0.15, w: 0.8, t: 0.62, b: 0.46 }, { y: 0.6, w: 0.68, t: 0.56, b: 0.42 }, { y: 0.95, w: 0.42, t: 0.4, b: 0.34 }], M.HULL,
        { seg: 6, n: 30, shape: (u, a) => 1 + 0.07 * Math.pow(Math.max(0, Math.cos((a - Math.PI / 2) * 3)), 3) });
      b.disc(0, -0.8, 0.33, 0.27, M.HOT, 18);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.spike([Math.cos(a) * 0.32, -0.8 + Math.sin(a) * 0.32, 0.3], [-Math.cos(a), -Math.sin(a), 0.9], 0.2, 0.045, M.DARK); }
      b.both(s => {
        b.spike([s * 0.5, 0.25, 0.4], [s * 0.6, 1, 0.35], 1.0, 0.13, M.DARK, 7);
        b.spike([s * 0.68, -0.05, 0.22], [s * 1, 0.75, 0.2], 0.72, 0.1, M.DARK, 7);
        b.spike([s * 0.22, 0.45, 0.55], [s * 0.2, 1, 0.5], 0.62, 0.09, M.DARK, 7);
        b.surf((u, w) => { const a = -0.2 + w * 1.35, r = 0.6 + u * (0.62 + 0.1 * Math.cos(w * 25)); return [s * Math.cos(a) * r, 0.3 + Math.sin(a) * r, 0.1 + 0.12 * u + 0.03 * Math.cos(w * 25)]; }, 8, 30, M.ACCENT);
        for (let i = 0; i < 3; i++) b.disc(s * (0.24 + i * 0.13), 0.02 + i * 0.2, 0.56 - i * 0.03, 0.05, M.GLOW, 10);
      });
    }),
    levJaw: () => make(b => {   // kusadlo: kloub v 0, zahnuté dovnitř (na -x)
      b.body([{ y: 0.12, w: 0.1 }, { y: -0.1, w: 0.14, x: 0.08 }, { y: -0.4, w: 0.12, x: 0.16 }, { y: -0.7, w: 0.075, x: 0.1 }, { y: -0.95, w: 0.006, x: -0.08 }], M.DARK, { seg: 5, n: 12 });
      for (let i = 0; i < 4; i++) b.spike([0.04 + Math.sin(i) * 0.03, -0.22 - i * 0.15, 0.03], [-1, -0.35, 0.1], 0.2 - i * 0.025, 0.04, M.DARK);
    }),
    levSeg: () => make(b => {
      b.body([{ y: -0.62, w: 0.6, t: 0.46, b: 0.4 }, { y: -0.3, w: 0.8, t: 0.62, b: 0.5 }, { y: 0.1, w: 0.76, t: 0.58, b: 0.48 }, { y: 0.62, w: 0.52, t: 0.4, b: 0.36 }], M.HULL, { seg: 5, n: 24 });
      b.plate([[-0.3, 0.05], [-0.2, -0.32], [0, -0.45], [0.2, -0.32], [0.3, 0.05], [0, 0.42]], 0.46, 0.7, M.DARK, 0.7);
      b.spike([0, 0.05, 0.62], [0, 1, 0.75], 0.5, 0.09, M.DARK, 6);
      b.both(s => {
        b.surf((u, w) => [s * (0.62 + u * 0.72), -0.32 + 0.55 * u * u + w * (0.62 - 0.5 * u) + 0.04 * Math.cos(w * 18) * u, 0.05 + 0.03 * Math.cos(w * 18)], 7, 12, M.ACCENT);
        b.disc(s * 0.46, -0.1, 0.52, 0.06, M.GLOW, 10); b.disc(s * 0.4, 0.2, 0.5, 0.04, M.GLOW, 10);
      });
    }),
    levTail: () => make(b => {
      b.body([{ y: -0.62, w: 0.5 }, { y: 0, w: 0.34 }, { y: 0.8, w: 0.12 }, { y: 1.3, w: 0.01 }], M.HULL, { n: 16 });
      b.both(s => b.surf((u, w) => [s * u * 1.15, 0.35 + u * u * 1.5 + w * (0.75 - 0.65 * u) + 0.04 * Math.cos(w * 20) * u, 0.02 * Math.cos(w * 20)], 9, 10, M.ACCENT));
    }),
    // Loděnka: ulita je trubka stočená do rostoucí spirály, ústí se dívá na -y a kousek doprava.
    // Stejná čísla (2.4× na závit, konec v úhlu 3.665) zná shader, který do ní kreslí komory.
    nautShell: () => make(b => {
      const B = Math.log(2.4) / (Math.PI * 2), at = u => { const q = (u - 1) * 2.75 * Math.PI * 2; return [3.665 + q, Math.exp(B * q), q]; };
      b.surf((u, w) => {
        const [th, ro, q] = at(u), a = w * Math.PI * 2, lip = Math.pow(Math.max(0, (u - 0.965) / 0.035), 2), rib = 1 + 0.028 * Math.sin(q * 15) * Math.max(0, Math.cos(a)), r = 0.37 * ro * (rib + lip * 0.16), R = 0.63 * ro + Math.cos(a) * r;
        return [Math.cos(th) * R, Math.sin(th) * R, Math.sin(a) * r * 1.12];
      }, 132, 20, M.HULL, u => { const [th, ro] = at(u); return [Math.cos(th) * 0.63 * ro, Math.sin(th) * 0.63 * ro, 0]; });
    }),
    // Hlava loděnky: počátek v ústí ulity, dopředu je -y; koženou kapucí ústí zavře
    nautHead: () => make(b => {
      b.body([{ y: 0.42, w: 0.14 }, { y: 0.22, w: 0.31, t: 0.33, b: 0.33 }, { y: 0, w: 0.34, t: 0.37, b: 0.36 }, { y: -0.2, w: 0.3, t: 0.33, b: 0.32 }, { y: -0.38, w: 0.2, t: 0.22, b: 0.22 }, { y: -0.47, w: 0.1 }], M.ACCENT,
        { seg: 5, n: 28, shape: (u, a) => 1 + 0.05 * Math.sin(u * 34) * Math.max(0, Math.sin(a)) });
      // Kapuce přes temeno a pancéřový lem kolem oka
      b.surf((u, w) => { const a = -0.25 + w * 1.75, r = 0.36 + 0.05 * Math.sin(u * Math.PI) + 0.02 * Math.cos(w * 40) * u; return [Math.cos(a) * r, 0.3 - u * 0.74 + 0.1 * Math.cos(w * 3.1) * u, Math.sin(a) * r * 1.04]; }, 12, 22, M.ACCENT);
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; b.spike([Math.cos(a) * 0.15 - 0.09, Math.sin(a) * 0.15 - 0.1, 0.33], [Math.cos(a), Math.sin(a), 0.5], 0.09, 0.036, M.DARK, 5); }
      b.spike([0, -0.42, 0.04], [0.05, -1, 0.1], 0.24, 0.1, M.DARK, 7);
    }),
    mine: () => make(b => {
      b.v.push(...blob(2, () => 0.62, M.HULL));
      [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0]].forEach(d => b.spike(d.map(k => k * 0.5), d, 0.55, 0.13, M.HOT, 4));
    }),
    bossEye: () => new Float32Array(blob(2, () => 1, M.GLOW)),
  };

  return { build };
})();
