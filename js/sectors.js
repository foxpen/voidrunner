// ─── VOID RUNNER — ZVLÁŠTNÍ SEKTORY ─────────────────────────────────────────
// Kola, která se hrají jinak než „přežij a střílej“: průlet (flight.js), beztíže (drift.js), konvoj,
// majáky a sluneční bouře. Za splnění je truhla s kartou, za průlet i život zpět.

const Sectors = (() => {
  const C = CFG.SECTORS;
  let kind = '', order = [], t = 0, won = false, over = false;
  let ships = [], dir = 0, shot = 0;                 // konvoj
  let beacon = null, lit = 0;                        // majáky
  let sun = 0, wave = '', wt = 0, waves = 0, front = null, rocks = [];   // bouře

  function reset() {
    kind = ''; over = won = false; ships = []; beacon = null; rocks = []; front = null; wave = '';
    const rest = ['convoy', 'beacon', 'storm'];
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    rest.splice(Math.random() < 0.5 ? 0 : 1, 0, 'drift');   // beztíže přijde v příběhu vždy, jednou dřív a jindy později
    order = ['flight', ...rest];
    Flight.reset(); Drift.reset();
  }

  const TRY = new URLSearchParams(location.search).get('try');   // ?try=drift: zkušební kolo hned na začátku
  function kindFor(r) {
    if (r === 1 && TRY && C.TEXT[TRY]) return TRY;
    if (Rounds.endless) { const m = r % 5; return m === 2 || m === 4 ? order[(Math.floor(r / 5) * 2 + (m === 4 ? 1 : 0)) % order.length] : ''; }
    const i = C.ROUNDS.indexOf(r); return i < 0 ? '' : order[i];
  }

  // Začátek odpočtu: připraví scénu. Vrací délku kola ve snímcích, 0 = obyčejné kolo
  function begin(r) {
    kind = kindFor(r); t = 0; won = over = false; ships = []; beacon = null; rocks = []; front = null; wave = '';
    Hazards.dropSafe();   // úkryty z minulé bouře pryč, ať se nepletou s kameny, které zraňují
    if (!kind) return 0;
    const m = Math.min(W, H);
    if (kind === 'flight') { Hazards.clear(); Flight.begin(); }
    if (kind === 'drift') { Hazards.clear(); Drift.begin(); }
    if (kind === 'convoy') { shot = 0; dir = Math.random() * Math.PI * 2; }
    if (kind === 'beacon') { lit = 0; _placeBeacon(m); }
    if (kind === 'storm') {
      Hazards.clear(); waves = 0; wave = 'calm'; wt = 200; const a0 = Math.random() * 6;
      for (let i = 0; i < C.SHELTERS; i++) { const a = a0 + i / C.SHELTERS * Math.PI * 2; rocks.push(Hazards.addRock(W / 2 + Math.cos(a) * W * 0.34, H / 2 + Math.sin(a) * H * 0.36, _shelterSize())); }
    }
    return C.TIME[kind] * 60;
  }
  const _shelterSize = () => (64 + Math.random() * 22) * (W < 560 ? 0.75 : 1);
  function _placeBeacon(m) {
    const a = Math.random() * Math.PI * 2, d = lit ? m * 0.75 : m * 0.3;
    beacon = { x: Player.x + Math.cos(a) * d, y: Player.y + Math.sin(a) * d, r: C.BEACON_R * (W < 560 ? 0.75 : 1), q: 0, in: false };
  }

  function shift(dx, dy) { Drift.shift(dx, dy); [beacon, front].forEach(o => { if (o) { o.x -= dx; o.y -= dy; } }); }

  function _win() {
    if (won) return; won = true;
    score += 800; pendingChests++;
    if (kind === 'flight' && Player.lives < Player.maxLives) Player.lives++;   // první zvláštní kolo přijde brzy, ať se z něj dá vzpamatovat
    UI.showNotify(kind === 'flight' ? 'SWARM CLEARED, YOU GOT A CHEST' : 'COMPLETE, YOU GOT A CHEST', '#7fcf9a'); Audio.sfx('legendary');
  }
  function _end() { over = true; Drift.end(); Rounds.finishRound(); }

  // Jeden snímek kola. Vrací true, když má běžný nepřítel počkat
  function update(W, H, slow) {
    t++; const k = slow ? 0.35 : 1;
    if (over) return true;
    if (kind === 'flight') { if (Flight.done) { _win(); _end(); } return true; }

    if (kind === 'drift') {
      if (t === 1) UI.showNotify('NO UP. NO DOWN. JUST DRIFT.', '#f2d488');
      if (Drift.through && Drift.next()) { UI.showNotify(`GATE ${Drift.passed} OF ${CFG.DRIFT.GATES}`, '#7fcf9a'); Audio.sfx('emp'); score += 200; return true; }
      if (Drift.through) { Particles.spawnExplosion(Player.x, Player.y, 150); shakeTime = 10; shakeIntensity = 4; Audio.sfx('emp'); Enemies.list.forEach(o => { o.hp = 0; }); _win(); _end(); return true; }
      return Enemies.list.length >= CFG.DRIFT.FOES;
    }

    if (kind === 'convoy') {
      if (t === 1) {   // vyjedou před čumákem a prchají pryč
        dir = Player.heading - Math.PI / 2; const hp = Math.round(C.CARGO_HP * (1 + (Rounds.current - 1) * CFG.BALANCE.ENEMY_HP + (Rounds.current - 1) ** 2 * CFG.BALANCE.ENEMY_HP_SQ));
        const c = Math.cos(dir), s = Math.sin(dir), far = Math.min(W, H) * 0.42;
        for (let i = 0; i < C.CARGO; i++) { const a = far + (i >> 1) * 105, b = (i % 2 ? 1 : -1) * 62 + (i >> 1) * 14; ships.push(Enemies.spawnFreighter(Player.x + c * a - s * b, Player.y + s * a + c * b, hp)); }
        UI.showNotify('⚠ THE CONVOY IS FLEEING', '#f0953c'); Audio.sfx('horde');
      }
      dir += Math.sin(t * 0.011) * 0.006;
      const left = ships.filter(o => o.hp > 0), n = ships.length - left.length;
      left.forEach((o, i) => {
        const d = Math.hypot(o.x - Player.x, o.y - Player.y), v = (d < 260 ? 5 : d < 520 ? 4 : 2.4) * (W < 560 ? 0.75 : 1), a = dir + Math.sin(t * 0.02 + i * 1.3) * 0.16;
        o.baseVx += (Math.cos(a) * v - o.baseVx) * 0.05; o.baseVy += (Math.sin(a) * v - o.baseVy) * 0.05;
      });
      if (n > shot) { shot = n; if (n < C.CARGO_NEED) UI.showNotify(`SHIP DESTROYED: ${n} OF ${C.CARGO_NEED}`, '#f2d488'); }
      if (shot >= C.CARGO_NEED) _win();
      if (!left.length) _end();
      return false;   // doprovod lítá v plné síle
    }

    if (kind === 'beacon') {
      const b = beacon; b.in = Math.hypot(b.x - Player.x, b.y - Player.y) < b.r;
      b.q = Utils.clamp(b.q + (b.in ? 1 / (C.BEACON_SEC * 60) : -0.25 / (C.BEACON_SEC * 60)), 0, 1);
      if (b.in && t % 40 === 0) Audio.sfx('gem');
      if (b.q >= 1) {   // nabitý maják odpálí vlnu
        lit++; Particles.spawnExplosion(b.x, b.y, 130); Audio.sfx('emp'); shakeTime = 12; shakeIntensity = 5; crystalsThisRun += 3;
        Enemies.list.forEach(o => { if (o.role !== 'elite' && Math.hypot(o.x - b.x, o.y - b.y) < 380) o.hp -= 8 + Rounds.current * 3; });
        if (lit >= C.BEACONS) { beacon = null; _win(); _end(); return true; }
        UI.showNotify(`BEACON LIT: ${lit} OF ${C.BEACONS}`, '#7fcf9a'); _placeBeacon(Math.min(W, H));
      }
      return false;
    }

    // ── Sluneční bouře ──
    rocks.forEach(h => {   // úkryty se drží v dosahu: kdo odletí, tomu se objeví další před lodí
      if (wave !== 'calm' || Math.abs(h.x - W / 2) < W * 0.72 && Math.abs(h.y - H / 2) < H * 0.85) return;
      const e = Enemies.edge(W, H, h.size + 30); h.x = e.x; h.y = e.y; h.vx = -Math.cos(e.a) * 0.5; h.vy = -Math.sin(e.a) * 0.5;
    });
    wt -= k;
    if (wave === 'calm' && wt <= 0) { wave = 'warn'; wt = C.WARN; sun = Math.random() * Math.PI * 2; UI.showNotify('⚠ HIDE BEHIND A ROCK', '#f0953c'); Audio.sfx('horde'); }
    else if (wave === 'warn' && wt <= 0) { wave = 'burn'; const R = Math.hypot(W, H) * 0.62; front = { x: W / 2 - Math.cos(sun) * R, y: H / 2 - Math.sin(sun) * R, go: 0, R: R * 2, hit: new Set() }; Audio.sfx('beam'); }
    else if (wave === 'burn') {
      const c = Math.cos(sun), s = Math.sin(sun), v = Math.max(C.WAVE * k, Math.hypot(Player.vx, Player.vy) + 7); front.x += c * v; front.y += s * v; front.go += v;
      const passed = o => (o.x - front.x) * c + (o.y - front.y) * s < 0;
      Enemies.list.forEach(o => { if (front.hit.has(o) || !passed(o)) return; front.hit.add(o); if (o.role !== 'elite' && !sheltered(o)) { o.hp = 0; Particles.spawnExplosion(o.x, o.y, o.size); } });
      if (!front.me && passed(Player)) { front.me = true; if (!sheltered(Player) && Player.invincible <= 0) takeDamage(); }
      if (front.go > front.R) { front = null; wave = 'calm'; wt = C.CALM; waves++; if (waves >= C.WAVES) { _win(); _end(); } }
    }
    return wave === 'burn' || wave === 'warn' && Math.random() < 0.5;
  }

  // Leží bod ve stínu některého velkého kamene?
  function sheltered(o) {
    const c = Math.cos(sun), s = Math.sin(sun);
    return rocks.some(h => { const x = o.x - h.x, y = o.y - h.y, a = x * c + y * s; return a > -h.size * 0.4 && a < C.SHADOW && Math.abs(x * s - y * c) < h.size * 0.95; });
  }

  // Do světa, pod HUD
  function draw(ctx) {
    if (!kind || over && kind !== 'storm') return;
    if (kind === 'drift' && Drift.gate) {   // brána: dva protiběžné kruhy, ať je vidět i bez 3D
      const g = Drift.gate; ctx.save(); ctx.translate(g.x, g.y); ctx.lineCap = 'round';
      [[g.size, 5, 0.012, 6], [g.size * 0.84, 3, -0.02, 10]].forEach(([r, w, v, n]) => { for (let i = 0; i < n; i++) { const a = frameCount * v + i / n * Math.PI * 2; [['rgba(6,16,20,0.75)', w + 5], ['#f2c75c', w]].forEach(([c, lw]) => { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(0, 0, r, a, a + Math.PI * 2 / n * 0.62); ctx.stroke(); }); } });
      ctx.restore(); Drift.draw(ctx);
    }
    if (kind === 'beacon' && beacon) {
      const b = beacon, p = 0.5 + 0.5 * Math.sin(frameCount * 0.08);
      ctx.save(); ctx.lineCap = 'butt';
      ctx.fillStyle = b.in ? 'rgba(127,207,154,0.13)' : 'rgba(240,194,74,0.07)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.setLineDash([14, 12]); ctx.lineDashOffset = -frameCount * 0.4;
      [['rgba(6,16,20,0.7)', 7], [b.in ? '#7fcf9a' : `rgba(240,194,74,${0.55 + 0.4 * p})`, 3]].forEach(([c, w]) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke(); });
      ctx.setLineDash([]);
      [['rgba(6,16,20,0.8)', 14, 1], ['rgba(239,230,214,0.2)', 8, 1], ['#7fcf9a', 8, b.q]].forEach(([c, w, q]) => { if (q <= 0) return; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(b.x, b.y, 42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * q); ctx.stroke(); });
      if (!GFX.on) { ctx.fillStyle = '#f2d488'; ctx.beginPath(); ctx.arc(b.x, b.y, 16, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    if (kind === 'storm' && wave !== 'calm') {
      const c = Math.cos(sun), s = Math.sin(sun), L = C.SHADOW, on = wave === 'burn' ? 1 : Math.min(1, (C.WARN - wt) / 30);
      const shade = () => rocks.forEach(h => { const r = h.size * 0.95, q = (a, b) => [h.x + c * a - s * b, h.y + s * a + c * b]; ctx.moveTo(...q(r * 0.55, -r)); ctx.lineTo(...q(L, -r)); ctx.lineTo(...q(L, r)); ctx.lineTo(...q(r * 0.55, r)); ctx.closePath(); });
      ctx.save();
      if (front) {   // žhavá stěna, ve stínech kamenů není
        ctx.save(); ctx.beginPath(); ctx.rect(-W, -H, W * 3, H * 3); shade(); ctx.clip('evenodd');
        ctx.translate(front.x, front.y); ctx.rotate(sun);
        const g = ctx.createLinearGradient(-620, 0, 40, 0); g.addColorStop(0, 'rgba(240,149,60,0)'); g.addColorStop(0.7, 'rgba(240,149,60,0.42)'); g.addColorStop(0.93, 'rgba(255,214,140,0.85)'); g.addColorStop(1, 'rgba(255,244,214,0)');
        ctx.fillStyle = g; ctx.fillRect(-620, -2600, 660, 5200); ctx.restore();
      }
      ctx.beginPath(); shade(); ctx.fillStyle = `rgba(46,150,170,${0.24 * on})`; ctx.fill();
      ctx.setLineDash([16, 10]); ctx.lineDashOffset = -frameCount * 0.8; ctx.strokeStyle = `rgba(6,16,20,${0.6 * on})`; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = `rgba(150,232,226,${0.9 * on})`; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
    }
  }

  // Přes obraz: odkud udeří bouře
  function drawHUD(ctx, W, H) {
    if (kind !== 'storm' || wave !== 'warn' || Upgrades.showing) return;
    const a = sun + Math.PI, x = W / 2 + Math.cos(a) * W * 0.62, y = H / 2 + Math.sin(a) * H * 0.62, q = 1 - wt / C.WARN, r = Math.max(W, H) * (0.35 + 0.3 * q);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,190,96,${0.35 + 0.45 * q})`); g.addColorStop(1, 'rgba(240,149,60,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // Šipky na okraji obrazu
  function marks() {
    if (Rounds.phase !== 'PLAYING' && Rounds.phase !== 'COUNTDOWN') return [];
    if (kind === 'convoy') return ships.filter(o => o.hp > 0).map(o => [o, '#a9d86a', 12]);
    if (kind === 'beacon' && beacon) return [[{ x: beacon.x, y: beacon.y, size: 60 }, '#f0c24a', 15]];
    return [];
  }

  // Kam má hráč zrovna letět (používá i zkušební hráč při měření)
  function goal() {
    if (kind === 'drift' && Drift.gate) return { x: Drift.gate.x, y: Drift.gate.y, r: 20 };
    if (kind === 'beacon' && beacon) return { x: beacon.x, y: beacon.y, r: beacon.r * 0.55 };
    if (kind === 'convoy') { let b = null, d = 1e9; ships.forEach(o => { const q = o.hp > 0 ? Math.hypot(o.x - Player.x, o.y - Player.y) : 1e9; if (q < d) { d = q; b = o; } }); return b && { x: b.x, y: b.y, r: 190 }; }
    if (kind === 'storm' && wave !== 'calm') { let b = null, d = 1e9; rocks.forEach(h => { const x = h.x + Math.cos(sun) * h.size * 1.5, y = h.y + Math.sin(sun) * h.size * 1.5, q = Math.hypot(x - Player.x, y - Player.y); if (q < d) { d = q; b = { x, y, r: h.size * 0.4 }; } }); return b; }
    return null;
  }

  function hud(sec) {
    if (kind === 'flight') return `${Math.round(Flight.progress * 100)} %`;
    if (kind === 'drift') return `${Math.min(Drift.passed + 1, CFG.DRIFT.GATES)}/${CFG.DRIFT.GATES}, ${sec}s`;
    if (kind === 'convoy') return `${Math.min(shot, C.CARGO_NEED)}/${C.CARGO_NEED}, ${sec}s`;
    if (kind === 'beacon') return `${lit}/${C.BEACONS}, ${sec}s`;
    return `wave ${Math.min(waves + 1, C.WAVES)}/${C.WAVES}`;
  }

  return {
    reset, begin, update, shift, draw, drawHUD, marks, goal, hud, kindFor, sheltered,
    get kind() { return kind; }, get won() { return won; }, get beacon() { return beacon; }, get wave() { return wave; },
    get info() { return Voyage.on ? Voyage.info : kind ? C.TEXT[kind] : null; },
    get quiet() { return kind === 'storm' || kind === 'flight' || kind === 'drift'; },
    get progress() { return kind === 'flight' ? Flight.progress : kind === 'drift' ? Drift.progress : kind === 'convoy' ? Math.min(1, shot / C.CARGO_NEED) : kind === 'beacon' ? (lit + (beacon ? beacon.q : 0)) / C.BEACONS : waves / C.WAVES; },
    set debugOrder(v) { order = v; },
  };
})();
