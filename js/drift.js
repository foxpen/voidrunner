// ─── VOID RUNNER — KOLO V BEZTÍŽI ───────────────────────────────────────────
// Motory jsou mrtvé, loď jen pluje setrvačností. Pohání ji odkop od vlastních střel,
// od vraků se odráží a celý vesmír se kolem ní pomalu přetáčí. Cíl je proletět bránou.

const Drift = (() => {
  const C = CFG.DRIFT;
  let on = false, t = 0, speed = 0, sign = 1, cool = 0, firing = false, bump = 0;
  let flip = 0, side = 1, passed = 0, flipped = false;
  let gate = null, wrecks = [], start = 1;
  let sph = 0, tilt = 0, view = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];   // obloha jako koule: prolnutí, náklon a natočení
  const flow = { x: 0, y: 0 };

  function reset() { on = firing = false; speed = sph = tilt = 0; gate = null; wrecks = []; }

  function begin() {
    on = true; t = 0; cool = 0; firing = false; speed = tilt = 0; view = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; sign = Math.random() < 0.5 ? -1 : 1; wrecks = []; flip = passed = 0; flipped = false; _gate(Math.random() * Math.PI * 2);
  }
  function _gate(a) {
    start = C.DIST; gate = { x: Player.x + Math.cos(a) * start, y: Player.y + Math.sin(a) * start, size: C.GATE };
  }
  // Průlet bránou: další stojí spíš za zády, ať má otočka smysl. Vrací false, když byla poslední
  function next() {
    if (++passed >= C.GATES) return false;
    Particles.spawnExplosion(gate.x, gate.y, 90); _gate(Math.atan2(Player.vy, Player.vx) + Math.PI + (Math.random() - 0.5) * 1.6); return true;
  }
  function startFlip() { if (flip > 0 || !Player.startFlip()) return false; flip = C.FLIP; flipped = true; side = -side; return true; }
  function _scatter() {   // až s prvním snímkem: start hry před tím scénu ještě čistí
    for (let i = 0; i < (W < 560 ? C.WRECKS - 4 : C.WRECKS); i++) {
      const b = i / C.WRECKS * Math.PI * 2, d = Math.min(W, H) * (0.34 + Math.random() * 0.5), h = Hazards.addRock(Player.x + Math.cos(b) * d * Math.max(1, W / H), Player.y + Math.sin(b) * d, (40 + Math.random() * 46) * (W < 560 ? 0.75 : 1));
      h.wreck = ['cargo', 'pillar'][i % 2]; h.rotSpeed = (Math.random() - 0.5) * 0.012; wrecks.push(h);
    }
  }
  function end() {
    if (!on) return; on = firing = false; gate = null;
    wrecks.forEach(h => { if (h.x > -60 && h.x < W + 60 && h.y > -60 && h.y < H + 60) Particles.spawnExplosion(h.x, h.y, h.size * 0.6); });
    Hazards.dropSafe(); wrecks = [];
  }

  // Kam míří zbraně a jestli se střílí: myš drží směr střely, klávesy a páčka směr letu
  function control(move, aim) {
    if (flip > 0) { firing = false; return null; }
    const m = Math.hypot(move.x, move.y), dir = m > 0.25 ? { x: -move.x * 300, y: -move.y * 300 } : aim;
    firing = m > 0.25 || !!dir && Input.firing;
    return dir;
  }

  // Jeden snímek: odkop, otáčení vesmíru, odrazy
  function step() {
    if (!on) { sph = Math.max(0, sph - 1 / 100); return; }   // po bráně se obloha plynule prolne zpátky
    sph = Math.min(1, sph + 1 / 100);
    if (!t) _scatter();
    t++; if (cool > 0) cool--; if (bump > 0) bump--;
    if (firing && cool <= 0) {
      cool = C.EVERY; const a = Player.heading - Math.PI / 2, x = Math.cos(a), y = Math.sin(a);
      Player.push(-x * C.KICK, -y * C.KICK);
      for (let i = 0; i < 5; i++) Particles.spawn(Player.x + x * 30, Player.y + y * 30, i % 2 ? '#f2d488' : '#efe6d6', 1);
    }
    let whip = 0, swing = 0;
    if (flip > 0) { const q = Math.PI * (1 - Math.cos((1 - (flip - 1) / C.FLIP) * Math.PI)) / 2 - Math.PI * (1 - Math.cos((1 - flip / C.FLIP) * Math.PI)) / 2; flip--; Player.steer(q * side); whip = q * 0.22; if (!(typeof _calmCamera !== 'undefined' && _calmCamera)) swing = -q * side; }   // kamera se točí s lodí: na obrazu letí dál stejně, převrátí se svět
    const soft = (typeof _calmCamera !== 'undefined' && _calmCamera ? 0.2 : 1) * Math.min(1, t / 240), goal = sign * C.SPIN * soft * (1 + 0.45 * Math.sin(t * 0.006));
    speed += (goal - speed) * 0.02; _turn(speed + swing); _tumble(C.PITCH * soft * (0.75 + 0.45 * Math.sin(t * 0.005)) + whip, C.PITCH * soft * 0.5 * Math.sin(t * 0.0034), speed + swing);

    wrecks.forEach(h => {
      const dx = Player.x - h.x, dy = Player.y - h.y, d = Math.hypot(dx, dy) || 1, r = h.size * 0.78 + Player.w * 0.6;
      if (d < r) {
        const nx = dx / d, ny = dy / d, v = (Player.vx - h.vx) * nx + (Player.vy - h.vy) * ny;
        Player.push(nx * (r - d), ny * (r - d), true);
        if (v < 0) {
          const j = -v * 1.85 + 0.6; Player.push(nx * j, ny * j); h.vx -= nx * j * 0.18; h.vy -= ny * j * 0.18; h.rotSpeed += (nx * Player.vy - ny * Player.vx) * 0.0008;
          if (bump <= 0) { bump = 12; Audio.sfx('hit', { x: h.x }); Particles.spawn(Player.x - nx * 18, Player.y - ny * 18, '#efe6d6', 10); }
        }
      }
      // Kdo odpluje daleko, vrátí se před lodí: pole vraků nemá konec
      if (Math.abs(h.x - W / 2) > W * 0.8 + 160 || Math.abs(h.y - H / 2) > H * 0.8 + 160) {
        const e = Enemies.edge(W, H, h.size + 60);
        if (Math.hypot(e.x - gate.x, e.y - gate.y) > C.GATE * 2.2 && !wrecks.some(o => o !== h && Math.hypot(o.x - e.x, o.y - e.y) < o.size + h.size + 90)) { h.x = e.x; h.y = e.y; h.vx = (Math.random() - 0.5) * 0.6; h.vy = (Math.random() - 0.5) * 0.6; }
      }
    });
  }

  // Vesmír se převrací přes hlavu (p), do stran (y) a kolem čumáku (r)
  function _tumble(p, y, r) {
    const mul = (A, B) => A.map(a => [0, 1, 2].map(j => a[0] * B[0][j] + a[1] * B[1][j] + a[2] * B[2][j])), c = Math.cos, s = Math.sin;
    view = mul(mul([[1, 0, 0], [0, c(p), -s(p)], [0, s(p), c(p)]], mul([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]], [[c(r), -s(r), 0], [s(r), c(r), 0], [0, 0, 1]])), view);
    const n = view.map(q => { const d = Math.hypot(...q); return q.map(v => v / d); }); view = n;   // drobné chyby součinu se nesmí nasčítat
    tilt -= p; const dx = -y * H * 0.9, dy = p * H * 0.9; flow.x += dx; flow.y += dy; BG.shift(dx, dy);   // vzdálené kameny plují s oblohou
  }

  // Přetočí celý svět kolem středu obrazu
  function _turn(a) {
    if (!a) return;
    const c = Math.cos(a), s = Math.sin(a), cx = W / 2, cy = H / 2, vec = (o, p, q) => { if (o[p] === undefined || o[q] === undefined) return; const x = o[p]; o[p] = x * c - o[q] * s; o[q] = x * s + o[q] * c; };
    const pos = (o, p, q) => { if (o[p] === undefined || o[q] === undefined) return; const x = o[p] - cx, y = o[q] - cy; o[p] = cx + x * c - y * s; o[q] = cy + x * s + y * c; };
    const all = l => l.forEach(o => { pos(o, 'x', 'y'); vec(o, 'vx', 'vy'); vec(o, 'baseVx', 'baseVy'); pos(o, 'aimX', 'aimY'); if (o.rot !== undefined) o.rot += a; });
    [Enemies.list, Enemies.pickups, Enemies.crystals, Enemies.gems, Enemies.chests, Enemies.bullets, Hazards.list, BG.swarm, BG.debris, Weapons.projectiles, ...Particles.lists].forEach(l => { if (l) all(l); });
    (Weapons.beams || []).forEach(b => { pos(b, 'x1', 'y1'); pos(b, 'x2', 'y2'); });
    all([gate]); Player.turn(a, pos, vec); vec(_follow, 'vx', 'vy');
  }

  function shift(dx, dy) { if (gate) { gate.x -= dx; gate.y -= dy; } }
  // Jediný ukazatel: velká zlatá šipka od lodi k bráně
  function draw(ctx) {
    if (!on || !gate) return;
    if (!flipped && t > 420) {   // nápověda svítí, dokud hráč otočku poprvé nezkusí
      ctx.save(); ctx.globalAlpha = Math.min(1, (t - 420) / 30); ctx.font = `700 ${W < 560 ? 17 : 21}px ${Utils.WORD}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(6,16,20,0.85)'; ctx.fillStyle = '#efe6d6';
      const s = Input.touchSeen ? 'DASH: turn around' : Input.gpConnected ? 'B: turn around' : 'SHIFT: turn around', y = Player.y + Player.w * 2 + 132; ctx.strokeText(s, Player.x, y); ctx.fillText(s, Player.x, y); ctx.restore();
    }
    if (dist() < 300) return;
    const a = Math.atan2(gate.y - Player.y, gate.x - Player.x), r = Player.w * 2 + 52 + 6 * Math.sin(frameCount * 0.09);
    ctx.save(); ctx.translate(Player.x + Math.cos(a) * r, Player.y + Math.sin(a) * r); ctx.rotate(a); ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(6, -25); ctx.lineTo(6, -10); ctx.lineTo(-22, -10); ctx.lineTo(-22, 10); ctx.lineTo(6, 10); ctx.lineTo(6, 25); ctx.closePath();
    ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(6,16,20,0.85)'; ctx.stroke(); ctx.fillStyle = '#f2c75c'; ctx.fill(); ctx.restore();
  }

  const dist = () => gate ? Math.hypot(gate.x - Player.x, gate.y - Player.y) : 0;

  return {
    reset, begin, end, next, startFlip, get passed() { return passed; },
    get loop() { return flip > 0 ? Math.PI * (1 - Math.cos((1 - flip / C.FLIP) * Math.PI)) : 0; },
    control, step, shift, draw, flow,
    get on() { return on; }, get sph() { return sph; }, get view() { return view; }, get tilt() { return tilt; }, get firing() { return firing; }, get gate() { return gate; }, get dist() { return dist(); },
    get through() { return on && dist() < C.GATE * 0.8; }, get progress() { return Utils.clamp((passed + 1 - dist() / start) / C.GATES, 0, 1); },
  };
})();
