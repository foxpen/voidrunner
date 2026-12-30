// ─── VOID RUNNER — PROSTŘEDÍ ZA HRANICÍ ─────────────────────────────────────
// Každý systém letu bez konce se odehrává jinde: jiný obr na obloze, jiné světlo,
// jiné kameny a vraky. Příběh má pořád svou černou díru (0).
// Oblohu kreslí gfx-realms.js, tady je jen výběr, barvy a věci, které plují v dálce.

const Realms = (() => {
  // at = kde na obrazovce objekt leží, r = velikost proti kratší straně, pal = mlhovina tmavá/střední/světlá a mlha,
  // tone = nádech oblohy v boji a jak moc se do něj odbarví, key/shade/rim = světlo, stín a obrys modelů, rock = kameny, heat = žár v prasklinách,
  // mix = podíl planet a pilířů mezi překážkami (zbytek jsou shluky kamení); planet je všude stejně, ať není jedno místo těžší než druhé
  const LIST = [null,
    { id: 1, name: 'TWIN SUNS', at: [0.50, 0.33], r: 0.17, tone: [1.10, 0.92, 0.66, 0.50], dim: 0.52, key: [1.75, 1.12, 0.62], shade: [0.19, 0.15, 0.12], rim: [0.50, 0.42, 0.26],
      pal: [[0.022, 0.018, 0.015], [0.115, 0.078, 0.046], [0.52, 0.29, 0.11], [0.110, 0.078, 0.046]], rock: [[0.15, 0.11, 0.085], [0.19, 0.13, 0.09], [0.12, 0.095, 0.08]], heat: 0.55, mix: [0.35, 0.40] },
    { id: 2, name: 'THE RINGS', at: [0.62, 0.36], r: 0.36, tone: [0.92, 0.98, 0.96, 0.50], dim: 0.62, key: [1.45, 1.30, 1.05], shade: [0.10, 0.17, 0.20], rim: [0.34, 0.52, 0.56],
      pal: [[0.010, 0.019, 0.026], [0.048, 0.090, 0.105], [0.34, 0.33, 0.26], [0.050, 0.090, 0.105]], rock: [[0.27, 0.35, 0.38], [0.33, 0.38, 0.38], [0.23, 0.31, 0.35]], ice: true, mix: [0.35, 0.35] },
    { id: 3, name: 'SHIP GRAVEYARD', at: [0.50, 0.38], r: 0.34, tone: [1.02, 0.98, 0.68, 0.50], dim: 0.50, key: [1.60, 1.12, 0.60], shade: [0.12, 0.15, 0.11], rim: [0.36, 0.42, 0.24],
      pal: [[0.012, 0.016, 0.012], [0.058, 0.070, 0.044], [0.42, 0.30, 0.11], [0.066, 0.072, 0.044]], rock: [[0.15, 0.155, 0.13], [0.18, 0.15, 0.11], [0.12, 0.13, 0.11]], wrecks: true, mix: [0.35, 0.85] },
    { id: 4, name: 'THE PULSAR', at: [0.50, 0.36], r: 0.24, tone: [0.58, 0.96, 1.18, 0.55], dim: 0.62, key: [0.98, 1.30, 1.42], shade: [0.07, 0.13, 0.19], rim: [0.26, 0.60, 0.74],
      pal: [[0.006, 0.013, 0.022], [0.018, 0.070, 0.110], [0.20, 0.36, 0.42], [0.022, 0.078, 0.112]], rock: [[0.12, 0.155, 0.18], [0.16, 0.18, 0.19], [0.10, 0.13, 0.16]], shards: true, mix: [0.35, 0.75] },
    { id: 5, name: 'THE REEF', at: [0.55, 0.40], r: 0.30, tone: [0.50, 1.08, 0.94, 0.46], dim: 0.55, key: [1.50, 1.12, 0.56], shade: [0.07, 0.19, 0.16], rim: [0.18, 0.60, 0.46],
      pal: [[0.005, 0.021, 0.022], [0.012, 0.098, 0.092], [0.17, 0.29, 0.21], [0.014, 0.098, 0.088]], rock: [[0.09, 0.17, 0.145], [0.13, 0.17, 0.12], [0.08, 0.14, 0.13]], life: true, mix: [0.35, 0.65] },
  ];
  const BOX = 0.55, FAR = [0.30, 0.42, 0.55];   // o kolik je svět věcí v dálce větší než obraz a jak rychle ujíždějí
  const TRY = +new URLSearchParams(location.search).get('realm') || 0;   // ?realm=3: zkušební prostředí
  let order = [], id = 0, props = [];

  function reset() { order = LIST.slice(1).map(r => r.id); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } id = 0; props = []; }
  // Endless začíná u známé díry a mění se od 2. systému, po příběhu je jinde hned první. Pak se všechna místa střídají dokola.
  function enter(n, fresh) {
    const ring = [0, ...order]; id = TRY || ring[(n - (fresh ? 1 : 0)) % ring.length]; props = [];
    const R = LIST[id]; if (!R) return; const small = W < 560 ? 0.62 : 1;
    const add = (kind, layer, size, more) => props.push({ kind, layer, x: (Math.random() * (1 + BOX * 2) - BOX) * W, y: (Math.random() * (1 + BOX * 2) - BOX) * H, s: size * small, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.004, seed: Math.random(), vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3, ...more });
    if (R.wrecks) { ['heavy', 'elite', 'cargo', 'bomber', 'shooter', 'cargo'].forEach((m, i) => add('ship', i % 3, [150, 190, 90, 110, 120, 70][i], { mesh: m })); for (let i = 0; i < 6; i++) add('beam', i % 3, 40 + Math.random() * 50); }
    if (R.life) { for (let i = 0; i < 5; i++) add('jelly', i % 3, 26 + Math.random() * 30, { vx: 0, vy: -0.25 - Math.random() * 0.3, spin: 0 }); for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; add('ray', i % 3, 30 + Math.random() * 26, { rot: a, spin: 0.0012, vx: 0, vy: 0, swim: 0.7 }); } }
    if (R.ice) for (let i = 0; i < 26; i++) add('ice', i % 3, 8 + Math.random() ** 3 * 62, { vx: 0.35 + Math.random() * 0.25, vy: 0.10 + Math.random() * 0.1 });   // všechen led krouží stejným směrem
    if (R.shards) for (let i = 0; i < 16; i++) add('shard', i % 3, 10 + Math.random() ** 2 * 34);
    if (R.heat) for (let i = 0; i < 14; i++) add('coal', i % 3, 12 + Math.random() ** 2 * 44);
  }
  function _wrap(o) { const mx = W * BOX, my = H * BOX, sx = W + mx * 2, sy = H + my * 2; if (o.x < -mx) o.x += sx; else if (o.x > W + mx) o.x -= sx; if (o.y < -my) o.y += sy; else if (o.y > H + my) o.y -= sy; }
  function shift(dx, dy) { props.forEach(o => { const k = FAR[o.layer]; o.x -= dx * k; o.y -= dy * k; _wrap(o); }); }
  function step(k) { props.forEach(o => { o.rot += o.spin * k; if (o.swim) { o.x += Math.sin(o.rot) * o.swim * k; o.y -= Math.cos(o.rot) * o.swim * k; } o.x += o.vx * k; o.y += o.vy * k; _wrap(o); }); }

  return { reset, enter, shift, step, get now() { return Voyage.on ? LIST[id] : null; }, get props() { return Voyage.on ? props : []; }, get name() { const r = LIST[id]; return r ? r.name : ''; } };
})();
