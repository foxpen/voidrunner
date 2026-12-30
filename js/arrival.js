// ─── VOID RUNNER — PŘÍCHODY BOSSŮ ───────────────────────────────────────────
// Filmový nástup před bojem: klid → předzvěst → pilotova helma, ve které se boss
// odráží → prolnutí do jeho oka → plynulý odjezd na celé tělo a jméno.
//   Nemesis přeletí nad lodí a zakryje hvězdy, Medusa se vyklube z nafouknutého
//   vesmíru, Leviathan ho rozřízne a roztáhne chapadly, loděnka vtáhne hvězdy do víru
//   a pak se jí ve tmě rozsvítí komory. Celý je boss vidět až na konci.
// Tady je jen scénář a kamera, obraz kreslí gfx.js (Arrival.view, sky, helm, mix).

const Arrival = (() => {
  // eye = oko na těle v délkách modelu [x, y, výška], R = délka modelu proti b.size
  const WHO = {
    cruiser:  { name: 'NEMESIS',   sub: 'The Living Ship', col: '#f0953c', R: 1.2,  eye: [0, -0.74, 0.17] },
    crystal:  { name: 'MEDUSA',    sub: 'Of the Void',     col: '#6fdccb', R: 1.15, eye: [0, -0.36, 1.0] },
    guardian: { name: 'LEVIATHAN', sub: 'Of the Horizon',  col: '#ff9a3c', R: 1.12, eye: [0, -0.7, 0.36] },
    nautilus: { name: 'NAUTILUS',  sub: 'The Star Eater',  col: '#ffc873', R: 1.15, eye: [-0.57, -0.445, 0.42] },
  };
  const { min, max, sin, cos, PI, exp, log } = Math, clamp = Utils.clamp;
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, out = k => 1 - (1 - clamp(k, 0, 1)) ** 3, ramp = (n, a, b) => clamp((n - a) / (b - a), 0, 1);
  const lerp = (a, b, k) => a + (b - a) * k;
  let on = false, kind = 'guardian', shots = [], si = 0, n = 0, W = 1, H = 1, S = 1, flash = 0, flashCol = '255,248,232', total = 0;

  // Kamera kolem bosse: q = velikost modelu proti obrazovce, ax/ay/az = natočení, l = kam se dívá (v délkách modelu), at = kde to místo leží na obrazovce
  const P = (q, ax, ay, az, l, at) => ({ q, ax, ay, az, l, at });
  const mixP = (a, b, k) => ({ q: exp(lerp(log(a.q), log(b.q), k)), ax: lerp(a.ax, b.ax, k), ay: lerp(a.ay, b.ay, k), az: lerp(a.az, b.az, k), l: a.l.map((v, i) => lerp(v, b.l[i], k)), at: a.at.map((v, i) => lerp(v, b.at[i], k)) });
  const shake = (t, a) => { if (_calmCamera) return; shakeTime = max(shakeTime, t); shakeIntensity = a; };
  const roar = () => { Audio.sfx('inRoar'); shake(34, 15); };
  const blink = (a, c) => { flash = _calmCamera ? a * 0.4 : a; flashCol = c || '255,248,232'; };

  function script(k) {
    const tall = W < H, w = WHO[k], C = [0.5, 0.5], hero = tall ? [0.5, 0.4] : [0.7, 0.44], big = (tall ? 0.36 : 0.4) * ({ crystal: 0.74, cruiser: 1, guardian: 1.2, nautilus: 0.86 }[k]);
    const front = k === 'crystal' ? { ax: 0.12, ay: 0.3 } : k === 'cruiser' ? { ax: 1.1, ay: 0.36 } : k === 'nautilus' ? { ax: 0.3, ay: 0.5 } : { ax: 0.98, ay: 0.42 };
    const calm = d => ({ d, ship: t => ({ k: 1.25 + 0.3 * ease(t), x: 0.5, y: 0.52 }), bh: [0.24, 0.26, 0.7], on: { 0: () => { Audio.duck(true); Audio.setIntensity(0); } } });
    const helm = { d: 100, helm: true, boss: true, from: P(big * 0.95, front.ax, front.ay * 0.4, 0, [0, 0, 0], C), to: P(big * 1.3, front.ax, -front.ay * 0.4, 0, [0, 0, 0], C), on: { 4: () => Audio.sfx('inBreath'), 58: () => shake(18, 5) } };
    // Oko → odjezd rovnou do představení, bez střihu; prvních 44 snímků se prolíná s helmou. Celý boss je vidět až tady
    const whole = P(big * (k === 'guardian' ? 0.92 : k === 'nautilus' ? 0.98 : 1.08), front.ax, front.ay, -0.06, k === 'nautilus' ? [-0.2, -0.3, 0] : [0, 0, 0], hero);
    const eye = { d: 128, boss: true, mix: 44, bh: [0.12, 0.2, 0.9], hold: 50, from: P(k === 'cruiser' ? 2.4 : 1.15, front.ax, 0.05, 0, w.eye, C), to: whole, on: { 84: roar } };
    const card = { d: 130, boss: true, card: true, bh: [0.12, 0.2, 0.9], from: whole, to: whole, freeze: 15,
      on: { 0: () => { Audio.duck(false); Audio.setIntensity(1); Audio.sfx('dash'); }, 14: () => { Audio.sfx('inSlam'); shake(18, 11); blink(0.5); } } };

    if (k === 'cruiser') return [calm(95),
      // Obří břicho se přesune přes kameru a zhasne hvězdy; loď dole ukáže, jak je velké
      { d: 210, boss: true, bh: [0.5, 0.2, 0.7], ship: () => ({ k: 0.5, x: 0.5, y: 0.78 }), line: true, from: P(0.95, 0.5, PI, 0.07, [0.15, -2.1, 0], [0.5, 0.5]), to: P(0.95, 0.25, PI, -0.05, [-0.1, 1.3, 0], [0.5, 0.5]),
        on: { 0: () => Audio.sfx('inRumble') }, each: () => { if (n % 8 === 0) shake(12, 2 + 6 * ease(n / 150)); } },
      helm, eye, card];

    if (k === 'nautilus') { const at = [0.5, 0.48], eat = t => [ease(t * 1.15), n * 0.045 * (0.35 + t), 0, 0]; return [calm(80),
      // Hvězdy se roztočí a mizí v temném středu…
      { d: 135, bh: [0.3, 0.34, 0.7], sky: t => ({ mode: 5, L: at, E: eat(t) }), on: { 0: () => { Audio.sfx('inSwallow'); Audio.sfx('inRumble'); } }, each: () => { if (n > 60 && n % 8 === 0) shake(9, 2 + 4 * n / 135); } },
      // …zhasne všechno a ve tmě se od středu ven rozsvěcuje jedna komora za druhou
      { d: 130, bh: [0.3, 0.34, 0.7], sky: t => ({ mode: 5, L: at, E: [1, 135 * 0.045 * 1.35 + n * 0.02, ease(ramp(n, 22, 118)) * 1.02, ease(ramp(n, 0, 20))] }), on: { 0: () => Audio.hush && Audio.hush(), 20: () => Audio.sfx('inChime'), 118: () => shake(12, 6) } },
      helm, eye, card]; }

    // Medusa: kamera je nejdřív těsně za lodí a couvá, až se vejde celá obryně a z lodi je jen tečka
    const giant = P(tall ? 0.42 : 0.272, -0.34, 0.02, -0.02, [0, 0.36, 0], [tall ? 0.5 : 0.64, tall ? 0.42 : 0.49]), sx = tall ? 0.5 : 0.64, sy = tall ? 0.8 : 0.86;
    const back = e => ({ k: exp(lerp(log(tall ? 2 : 3), log(0.3), e)), x: lerp(0.5, sx, e), y: lerp(0.68, sy, e) });
    if (k === 'crystal') return [calm(85),
      // Vesmír se stáhne jako zavázaný pytlík…
      { d: 115, bh: [0.2, 0.3, 0.7], sky: t => ({ mode: 2, L: [0.5, 0.46], E: [ease(t * 1.05) * (1 + 0.03 * sin(n * 0.9)), 0, 0, 0] }), on: { 0: () => Audio.sfx('inCreak') }, each: () => { if (n > 70 && n % 9 === 0) shake(8, 3); } },
      // …nafoukne se jako balonek…
      { d: 125, bh: [0.2, 0.3, 0.7], sky: t => { const p = ease(t) * 0.36 + 0.06 * t + 0.012 * sin(n * 0.35) * t; return { mode: 3, L: [0.5, 0.48], E: [0.05 + p, ramp(t, 0.55, 1), ease(t * 1.3), 0] }; }, on: { 0: () => Audio.sfx('inInflate') }, each: () => { if (n > 85 && n % 7 === 0) shake(8, 4); } },
      // …a praskne
      { d: 52, bh: [0.2, 0.3, 0.7], sky: () => ({ mode: 4, L: [0.5, 0.48], E: [out(n / 58), 0, 0, 0] }), pop: true,
        on: { 0: () => { Audio.sfx('inPop'); blink(0.9, '214,255,246'); shake(26, 13); } } },
      // Obří záběr zezadu za lodí; jméno naskočí rovnou do něj
      { d: 205, boss: true, bh: [0.12, 0.2, 0.9], ship: () => back(ease(ramp(n, 18, 190))), back: true, hold: 18, from: P(1.7, -0.2, 0.05, 0.04, [0.1, 0.5, 0], [0.5, 0.45]), to: giant, on: { 0: () => { Audio.sfx('inRumble'); shake(10, 6); }, 128: roar } },
      { ...card, ship: () => back(1), back: true, from: giant, to: giant }];

    const L = tall ? [0.86, 0.12, 0.16, 0.84] : [0.8, 0.02, 0.24, 0.98];   // řez nožem: odkud kam
    const rift = (cut, open, glow, tip) => ({ mode: 1, L, E: [cut, open, glow, tip] });
    return [calm(90),
      { d: 80, bh: [0.16, 0.7, 0.7], sky: () => { const c = ramp(n, 22, 40); return rift(c * 1.02, 0.02 * ease(ramp(n, 48, 80)), n < 22 ? 0 : 1 + 1.6 * exp(-max(0, n - 40) / 12), c > 0 && c < 1 ? 1 : 0); }, on: { 22: () => Audio.sfx('inSlash'), 40: () => { shake(14, 7); blink(0.35); } } },
      // Chapadla se prosmýknou škvírou, chytí okraje a zaberou
      { d: 95, bh: [0.16, 0.7, 0.7], arms: t => ({ grow: t * 1.15, open: 0.02 + 0.14 * ease(t) }), sky: t => rift(1.02, 0.02 + 0.14 * ease(t), 1, 0), on: { 0: () => Audio.sfx('inCreak') } },
      { d: 112, bh: [0.16, 0.7, 0.7], arms: () => ({ grow: 1.2, open: 0.16 + 0.84 * ease(n / 64) }), sky: () => rift(1.02, 0.16 + 0.84 * ease(n / 64) + 0.02 * sin(n * 0.5) * (1 - n / 112), 1.2, 0), on: { 6: () => Audio.sfx('inTear'), 66: () => Audio.sfx('inRumble') }, each: () => { if (n % 6 === 0) shake(10, n < 66 ? 7 : 3); } },
      helm, eye, card];
  }

  function start(k) {
    on = false; if (!GFX.on || !WHO[k]) return;
    kind = k; W = innerWidth; H = innerHeight; S = min(W, H); shots = script(k); si = n = 0; flash = 0; on = true; total = shots.reduce((a, s) => a + s.d, 0);
    Boss.pose(S * 0.16, W / 2, H / 2); _fire();
  }
  function reset() { if (on) { on = false; Audio.duck(false); } }
  function _fire() { const s = shots[si], f = s.on && s.on[n]; if (f) f(); if (s.each) s.each(); }
  function step(w, h) {
    if (!on) return; W = w; H = h; S = min(W, H); flash *= 0.88;
    if (Input.pad && Input.pad.a) { skip(); if (!on) return; }
    if (++n >= shots[si].d) { si++; n = 0; if (si >= shots.length) { _end(); return; } }
    _fire();
  }
  function _end() { on = false; Audio.duck(false); Audio.setIntensity(1); Boss.arrive(W, H); if (Player.invincible < 60) Player.invincible = 60; }
  function skip() { if (on && !paused && (si > 0 || n > 20)) { Audio.hush(); _end(); } }
  window.addEventListener('pointerdown', e => { if (!(e.target && e.target.closest && e.target.closest('button'))) skip(); });
  window.addEventListener('keydown', e => { if (!e.repeat && ['Space', 'Enter', 'ShiftLeft', 'ShiftRight'].includes(e.code)) skip(); });

  const T = () => n / shots[si].d;
  function pose() {
    const s = shots[si]; let t = T(); if (!s.from) return null;
    t = s.hold ? ease(ramp(n, s.hold, s.d - (s.back ? 15 : 0))) : s.line ? t : ease(t);
    return mixP(s.from, s.to, t);
  }
  // Pro gfx.js: matice pohledu na bosse a bod, kolem kterého se točí
  function view() {
    const p = pose(); if (!p) return null; const b = Boss.view.b, R = b.size * WHO[kind].R, g = kind === 'crystal' ? 1 : -1, z = p.q * S / R, a = cos(p.ax), A = sin(p.ax), c = cos(p.ay), C = sin(p.ay), e = cos(p.az), E = sin(p.az);
    const r = [[c, C * A, C * a], [0, a, -A], [-C, c * A, c * a]], m = [r[0].map((v, i) => e * v - E * r[1][i]), r[0].map((v, i) => E * v + e * r[1][i]), r[2]];
    return { m, z, x: b.x + g * p.l[0] * R, y: b.y + g * p.l[1] * R, h: p.l[2] * R, sx: p.at[0] * W, sy: p.at[1] * H, D: S * 2.6, range: S * max(4, p.q * 16) };
  }
  // Chapadla v trhlině: kořen je uvnitř, špička přes okraj
  function arms() {
    const s = shots[si]; if (!s.arms) return null; const g = s.arms(T()), L = s.sky(T()).L, x0 = L[0] * W, y0 = L[1] * H, dx = L[2] * W - x0, dy = L[3] * H - y0, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l, o = [];
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1, t = 0.2 + 0.066 * i + 0.02 * sin(i * 5), k = ease(clamp(g.grow * 1.7 - i * 0.075, 0, 1)); if (k < 0.02) continue;
      const wd = g.open * 0.36 * sin(t * PI) ** 0.7 * S, pull = 1 + 0.05 * sin(n * 0.4 + i), bx = x0 + dx * t - nx * side * S * 0.05, by = y0 + dy * t - ny * side * S * 0.05, lean = 0.35 * sin(i * 2.3);
      o.push({ x: bx, y: by, a: Math.atan2(-nx * side, ny * side) + lean + 0.1 * sin(n * 0.09 + i * 2), w: S * (0.13 + 0.035 * sin(i * 3)), L: (wd + S * (0.3 + 0.09 * sin(i * 1.7))) * k * pull, i });
    }
    return o;
  }
  function camera(sx, sy) { const s = shots[si], c = s.ship ? s.ship(T()) : { k: 1, x: 0.5, y: 0.5 }; return { k: c.k, x: c.x * W - Player.x * c.k + sx, y: c.y * H - Player.y * c.k + sy }; }

  // ── Kresba přes obraz: černé pruhy, záblesk a karta se jménem ──
  function draw(ctx) {
    const s = shots[si], bar = H * 0.1 * ease((si ? 99 : n) / 24) * (s.card ? 1 - ease(ramp(n, s.d - 12, s.d)) : 1);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
    if (s.card && n >= 12) _card(ctx, n - 12, s.d - n);
    if (flash > 0.02) { ctx.fillStyle = `rgba(${flashCol},${min(1, flash)})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
    const cut = s.helm || kind === 'cruiser' && si === 1 ? 1 - n / 9 : 0; if (cut > 0) { ctx.fillStyle = `rgba(0,0,0,${cut})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
    if (!s.card && (si || n > 40)) { ctx.save(); ctx.globalAlpha = 0.6; ctx.font = `600 15px ${Utils.WORD}`; ctx.textAlign = 'right'; ctx.fillStyle = '#efe6d6'; ctx.fillText(Input.touchSeen ? 'tap to skip' : 'click to skip', W - 24, H - H * 0.05 + 5); ctx.restore(); }
  }
  function _card(ctx, k, left) {
    const w = WHO[kind], tall = W < H, fs = tall ? W * 0.2 : min(W * 0.125, H * 0.25), e = out(k / 9), o = ease(ramp(left, 0, 9)), x = tall ? W * 0.5 : W * 0.055, y = tall ? H * 0.74 : H * 0.76, al = tall ? 'center' : 'left', drift = k * 0.12;
    ctx.save(); ctx.translate(x - (1 - e) * W * 0.5 - (1 - o) * W * 0.9 + drift, y); ctx.rotate(-0.075); ctx.textAlign = al; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    // Tah inkoustem pod jménem
    ctx.font = `700 ${fs}px ${Utils.WORD}`; const tw = ctx.measureText(w.name).width, x0 = tall ? -W * 0.8 : -W * 0.3, x1 = (tall ? tw / 2 : tw) + fs * 0.55;
    ctx.fillStyle = '#0d1318'; ctx.beginPath(); ctx.moveTo(x0, -fs * 0.86); ctx.lineTo(x1 + fs * 0.3, -fs * 0.98); ctx.lineTo(x1 + fs * 0.1, -fs * 0.6); ctx.lineTo(x1 + fs * 0.42, -fs * 0.5); ctx.lineTo(x1 - fs * 0.1, fs * 0.2); ctx.lineTo(x0, fs * 0.26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = w.col; ctx.beginPath(); ctx.moveTo(x0, fs * 0.2); ctx.lineTo(x1 - fs * 0.2, fs * 0.13); ctx.lineTo(x1 - fs * 0.32, fs * 0.6); ctx.lineTo(x0, fs * 0.66); ctx.closePath(); ctx.fill();
    ctx.lineWidth = fs * 0.12; ctx.strokeStyle = '#0d1318'; ctx.fillStyle = w.col; ctx.strokeText(w.name, fs * 0.045, fs * 0.045); ctx.fillText(w.name, fs * 0.045, fs * 0.045); ctx.fillStyle = '#f6ecd8'; ctx.fillText(w.name, 0, 0);
    ctx.font = `700 ${fs * 0.36}px ${Utils.WORD}`; ctx.fillStyle = '#0d1318'; ctx.fillText(w.sub, tall ? 0 : fs * 0.05, fs * 0.51);
    ctx.restore();
  }

  return {
    start, step, draw, skip, reset, camera, get on() { return on; }, get kind() { return kind; },
    get view() { return on ? view() : null; }, get arms() { return on ? arms() : null; },
    get helm() { return on && !!shots[si].helm; }, get helmJ() { return 0.3 + 0.7 * T(); }, get boss() { return on && !!shots[si].boss; }, get ship() { return on && !!shots[si].ship; }, get back() { return on && !!shots[si].back; },
    get sky() { const s = shots[si]; return on && s.sky ? s.sky(T()) : null; }, get bh() { return shots[si].bh || [0.2, 0.3, 0]; }, get freeze() { const s = shots[si]; return on && !!s.freeze && n >= s.freeze && s.d - n > 6; },
    get mix() { const s = shots[si]; return on && s.mix ? 1 - ease(n / s.mix) : 0; }, get lookY() { return kind === 'crystal' ? 0.33 : 0.52; },
    debug: { get si() { return si; }, get n() { return n; }, get total() { return total; }, go(i, f) { si = i; n = f || 0; } },
  };
})();
