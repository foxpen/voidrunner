// ─── VOID RUNNER — ENEMIES ──────────────────────────────────────────────────

const Enemies = (() => {
  let list = [];
  let pickups = [];
  let crystals = [];
  let gems = [];           // XP orby { x,y,vx,vy,value,pull,age }
  let chests = [];         // truhly z elit
  let enemyBullets = [];   // projectiles fired by 'shooter' role enemies
  let deathExplosions = []; // frame-1 bomber explosions checked for player collision
  let recentKills = 0;
  let recentKillValue = 0;   // score hodnota killů tohoto framu (podle tieru a role)
  let crystalsCollectedThisFrame = 0;

  // Score za kill podle tieru; tank/bomber jsou nebezpečnější → ×1.5
  const KILL_VALUE = [0, 25, 60, 120];
  // Loot objekty (neútočí, jen odměna za sestřelení)
  const LOOT_ROLES = { freighter: 200, crystalRock: 50, cargo: 40, fuel: 30 };
  function _isLoot(o) { return LOOT_ROLES[o.role] !== undefined; }
  function _killValue(o) {
    if (_isLoot(o)) return LOOT_ROLES[o.role];
    if (o.role === 'elite') return 600;
    const base = KILL_VALUE[o.tier] || 25;
    const roleMult = (o.role === 'tank' || o.role === 'bomber') ? 1.5 : 1;
    return Math.round(base * roleMult);
  }

  function clear() {
    list = []; pickups = []; crystals = []; gems = []; chests = [];
    enemyBullets = []; deathExplosions = [];
  }

  // Konec kola: hrozby zmizí, ale loot doletí k lodi — hráč o nic nepřijde
  function endRound() {
    list = []; enemyBullets = []; deathExplosions = []; pickups = [];
    [...gems, ...crystals, ...chests].forEach(g => { g.pull = Math.max(g.pull || 0, 9); });
  }

  // ── XP ORBY ───────────────────────────────────────────────────────────────
  function _dropGem(x, y, value) {
    if (gems.length >= CFG.XP.MAX_ORBS) {
      Utils.randFrom(gems).value += value;
      return;
    }
    const a = Math.random() * Math.PI * 2, s = 0.6 + Math.random() * 1.4;
    gems.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, value, pull: 0, age: Math.random() * 60 });
  }

  function _xpValue(o) {
    if (Voyage.on && !_isLoot(o)) return Voyage.worth(o);   // čím nebezpečnější, tím víc
    if (o.role === 'elite') return CFG.XP.ELITE;
    if (o.role === 'freighter') return 3 + Math.round(Rounds.current / 2);
    return CFG.XP.PER_TIER[o.tier - 1] || 1;
  }

  // Přitažení k lodi. Jakmile se orb chytí, letí za hráčem a zrychluje.
  function _pullToPlayer(g, range, slowMult) {
    const dx = Player.x - g.x, dy = Player.y - g.y;
    const d  = Math.hypot(dx, dy) || 1;
    if (!g.pull && d < range) g.pull = 3;
    if (!g.pull) return false;
    g.pull = Math.min(22, g.pull + 0.45);
    const step = Math.min(d, g.pull * slowMult);
    g.x += dx / d * step;
    g.y += dy / d * step;
    return true;
  }

  // Co zůstalo daleko za lodí, zmizí
  function _near(o, W, H, m) { return o.x > -m && o.x < W + m && o.y > -m && o.y < H + m; }

  function _updateLoot(W, H, hasMagnet, slowMult) {
    // Magnet vysaje orby z celé mapy, jinak rozhoduje dosah sběru
    const range = hasMagnet ? Infinity : Player.pickupRange;
    gems.forEach(g => {
      g.age += slowMult;
      if (_pullToPlayer(g, range, slowMult)) return;
      g.x += g.vx * slowMult; g.y += g.vy * slowMult;
      g.vx *= 0.94; g.vy *= 0.94;
    });
    chests.forEach(c => {
      c.age += slowMult;
      _pullToPlayer(c, Player.pickupRange, slowMult);
    });
    gems = gems.filter(g => _near(g, W, H, 900));
  }

  function collectGems() {
    let total = 0;
    gems = gems.filter(g => {
      if (Utils.dist(Player.x, Player.y, g.x, g.y) > Player.w + 6) return true;
      total += g.value;
      return false;
    });
    return total;
  }

  function collectChests() {
    const before = chests.length;
    chests = chests.filter(c => Utils.dist(Player.x, Player.y, c.x, c.y) > Player.w + 18);
    return before - chests.length;
  }

  // ── ELITA — jednou za kolo, zlatá, tuhá, nese truhlu ─────────────────────
  function spawnElite(W, H, round, cards) {
    const E  = CFG.ELITE;
    const hp = Voyage.on ? Voyage.eliteHp : Math.round(E.HP + round * E.HP_PER_ROUND + cards * E.HP_PER_CARD);
    const e = edge(W, H), v = _inward(e, E.SPEED, 0.3);
    list.push({
      ..._baseLootFields(),
      x: e.x, y: e.y, vx: v.vx, vy: v.vy, baseVx: v.vx, baseVy: v.vy, initSpd: E.SPEED,
      size: E.SIZE, vertices: [], tier: 3, hue: 45, role: 'elite',
      hp, maxHp: hp, _lastHp: hp,
    });
  }

  // ── Role picker: which combat role a tier-2/3 enemy gets ─────────────────
  function _pickRole(tier, round) {
    if (tier === 1) return 'asteroid';
    const r = Math.random();
    if (round <= 3) return 'chaser'; // kola 1–3: jen chasers
    if (round <= 6) {                // kola 4–6
      if (r < 0.42) return 'chaser';
      if (r < 0.65) return 'shooter';
      if (r < 0.80) return 'tank';
      return 'bomber';
    }
    if (round <= 7) {                // kolo 7
      if (r < 0.28) return 'chaser';
      if (r < 0.52) return 'shooter';
      if (r < 0.72) return 'tank';
      return 'bomber';
    }
    // Kola 8+: přibývá splitter
    if (r < 0.22) return 'chaser';
    if (r < 0.42) return 'shooter';
    if (r < 0.58) return 'tank';
    if (r < 0.78) return 'bomber';
    return 'splitter';
  }

  // Místo zrodu těsně za okrajem obrazu. Za letu častěji před lodí, v prvních
  // kolech skoro jen před čumákem, ať má začátečník všechno na mušce.
  function edge(W, H, pad = 60) {
    const moving = Math.hypot(Player.vx, Player.vy) > 2, round = typeof Rounds !== 'undefined' ? Rounds.current : 1;
    const front = moving ? Math.atan2(Player.vy, Player.vx) : Player.heading - Math.PI / 2;
    const ahead = Math.random() < (moving ? 0.6 : 0.45) + (round <= 3 ? 0.25 : 0);
    const a = ahead ? front + (Math.random() - 0.5) * 1.7 : Math.random() * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a), t = Math.min((W * 0.6 + pad) / (Math.abs(c) || 1e-6), (H * 0.6 + pad) / (Math.abs(s) || 1e-6));
    return { x: W / 2 + c * t, y: H / 2 + s * t, a };
  }
  // Směr od okraje k lodi s rozptylem
  function _inward(e, spd, spread) {
    const a = Math.atan2(Player.y - e.y, Player.x - e.x) + (Math.random() - 0.5) * spread;
    return { vx: Math.cos(a) * spd, vy: Math.sin(a) * spd };
  }

  // Svět se posouvá pod lodí
  function shift(dx, dy) {
    [list, pickups, crystals, gems, chests, enemyBullets, deathExplosions].forEach(l => l.forEach(o => { o.x -= dx; o.y -= dy; }));
    list.forEach(o => { if (o.aimX !== undefined) { o.aimX -= dx; o.aimY -= dy; } });
  }

  function spawnObstacle(W, H, difficulty, slowActive, want) {
    let x, y, vx, vy;
    const slowMult = slowActive ? 0.35 : 1;
    const round = (typeof Rounds !== 'undefined') ? Rounds.current : 1;

    // ── 3 typy: malý asteroid, střední, velký ──
    const roll = want ? 1 : Voyage.on ? 0.5 + Math.random() * 0.5 : Math.random();   // za hranicí kameny neletí, jen lodě
    let tier, size, hp, hue, spd;
    if (roll < 0.50) {
      tier = 1; size = 10 + Math.random() * 10; hp = 1;   hue = 195 + Math.random() * 30;
      spd = (2.0 + Math.random() * 2.5) * difficulty;
    } else if (roll < 0.82) {
      tier = 2; size = 20 + Math.random() * 12; hp = 2 + Math.floor(Math.random() * 2); hue = 0 + Math.random() * 20;
      spd = (1.4 + Math.random() * 1.8) * difficulty;
    } else {
      tier = 3; size = 32 + Math.random() * 14; hp = 4 + Math.floor(Math.random() * 2); hue = 340 + Math.random() * 15;
      spd = (0.9 + Math.random() * 1.2) * difficulty;
    }

    // ── Assign role for tier 2/3 ──
    const role = want || (Voyage.on ? Voyage.role() : _pickRole(tier, round));

    // Role stat modifiers
    if (role === 'tank') {
      hp   = Math.round(hp * 3);
      size = Math.round(size * 1.30);
      spd *= 0.55;
      hue  = 120 + Math.random() * 20; // zelená
    } else if (role === 'bomber') {
      hp  += 1;
      size = Math.round(size * 1.10);
      hue  = 25 + Math.random() * 15;  // oranžová
    } else if (role === 'splitter') {
      hp   = Math.round(hp * 1.5);
      size = Math.round(size * 1.15);
      spd *= 0.85;
      hue  = 280 + Math.random() * 20; // fialová
    }

    // Úzký displej: menší a pomalejší nepřátelé, ať zbude místo na manévr
    const nar = Utils.clamp(W / 800, 0.74, 1);
    size *= nar; spd *= nar;

    // Výdrž roste s kolem, aby vylepšená loď pořád měla s čím bojovat
    const BL = CFG.BALANCE;
    hp = Math.max(1, Math.round(hp * (nar < 0.8 && !Voyage.on ? 0.7 : 1) * (Voyage.on ? Voyage.hp : 1 + (round - 1) * BL.ENEMY_HP + (round - 1) * (round - 1) * BL.ENEMY_HP_SQ + Math.pow(Math.max(0, round - 10), 2) * BL.ENEMY_HP_LATE)));

    const e = edge(W, H), v = _inward(e, spd, 0.9);
    x = e.x; y = e.y; vx = v.vx; vy = v.vy;

    vx *= slowMult; vy *= slowMult;

    const nv = 5 + Math.floor(Math.random() * 4) + tier;
    const vertices = [];
    for (let i = 0; i < nv; i++) {
      const a = (i / nv) * Math.PI * 2;
      const r = size * (0.55 + Math.random() * 0.45);
      vertices.push({ x: Math.cos(a)*r, y: Math.sin(a)*r });
    }

    const baseVx0 = vx / slowMult;
    const baseVy0 = vy / slowMult;
    list.push({
      x, y, vx, vy,
      baseVx: baseVx0,
      baseVy: baseVy0,
      initSpd: Math.hypot(baseVx0, baseVy0) || spd,
      size, vertices, tier, hue, role,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.04,
      hp, maxHp: hp,
      burnTimer: 0, burnDps: 0,       // burn DoT (set by weapons on hit)
      shootCooldown: 40 + Math.floor(Math.random() * 40), // staggered initial fire
      aimingTimer: 0,                 // shooter telegraph window
      aimX: 0, aimY: 0,
      regenLockout: 0, regenAccum: 0, // tank: lockout after hit, then heal
      _lastHp: hp,                    // hit detection for tank regen
    });
  }

  // Člen hordy: malý, slabý, letí v proudu z jedné strany
  function spawnMinion(W, H, dir, difficulty, slow, hpBase) {
    const B = CFG.BALANCE, C = CFG.HORDE, r = Rounds.current, nar = Utils.clamp(W / 800, 0.74, 1);
    const size = (12 + Math.random() * 4) * nar, spd = C.SPEED * (0.85 + Math.random() * 0.35) * Math.sqrt(difficulty) * nar;
    const hp = Math.max(1, Math.round((hpBase || C.HP) * (Voyage.on ? Voyage.hp : 1 + (r - 1) * B.ENEMY_HP + (r - 1) * (r - 1) * B.ENEMY_HP_SQ)));
    const a = dir + (Math.random() - 0.5) * 0.75, c = Math.cos(a), s = Math.sin(a), pad = 50 + Math.random() * 120;
    const t = Math.min((W * 0.55 + pad) / (Math.abs(c) || 1e-6), (H * 0.55 + pad) / (Math.abs(s) || 1e-6));
    const e = { x: W / 2 + c * t, y: H / 2 + s * t }, v = _inward(e, spd, 0.5), k = slow ? 0.35 : 1;
    const vertices = []; for (let i = 0; i < 6; i++) { const q = i / 6 * Math.PI * 2, l = size * (0.6 + Math.random() * 0.4); vertices.push({ x: Math.cos(q) * l, y: Math.sin(q) * l }); }
    list.push({ ..._baseLootFields(), x: e.x, y: e.y, vx: v.vx * k, vy: v.vy * k, baseVx: v.vx, baseVy: v.vy, initSpd: spd,
      size, vertices, tier: 1, hue: 12, role: 'chaser', hp, maxHp: hp, _lastHp: hp, minion: true });
    return list[list.length - 1];
  }

  // Spawn a small fragment (used by bomber/splitter death)
  function _spawnFragment(x, y, ang, sizeOverride, hueOverride) {
    const sz  = sizeOverride || (8 + Math.random() * 6);
    const spd = 1.6 + Math.random() * 1.4;
    const nv  = 5 + Math.floor(Math.random() * 3);
    const verts = [];
    for (let i = 0; i < nv; i++) {
      const a = (i / nv) * Math.PI * 2;
      const r = sz * (0.55 + Math.random() * 0.45);
      verts.push({ x: Math.cos(a)*r, y: Math.sin(a)*r });
    }
    const vx = Math.cos(ang) * spd;
    const vy = Math.sin(ang) * spd;
    list.push({
      x, y, vx, vy,
      baseVx: vx, baseVy: vy,
      initSpd: spd,
      size: sz, vertices: verts,
      tier: 1, hue: hueOverride ?? (210 + Math.random() * 40),
      role: 'asteroid',
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.08,
      hp: 1, maxHp: 1,
      burnTimer: 0, burnDps: 0,
      shootCooldown: 0, aimingTimer: 0,
      regenLockout: 0, regenAccum: 0, _lastHp: 1,
      _isFragment: true,
    });
  }

  function spawnPickupItem(W, H, atX, atY) {
    const typeKeys = Object.keys(CFG.POWERUPS);
    const type = Utils.randFrom(typeKeys);
    const def  = CFG.POWERUPS[type];
    const here = atX !== undefined, e = here ? { x: atX, y: atY } : edge(W, H, 20);
    const v = here ? { vx: 0, vy: 0 } : _inward(e, 1.4 + Math.random() * 0.8, 0.6);
    pickups.push({
      type, x: e.x, y: e.y, vx: v.vx, vy: v.vy,
      size: 16, bobPhase: Math.random() * Math.PI * 2,
      color: def.color, icon: def.icon,
    });
  }

  // ── LOOT OBJEKTY — neutrální cíle: neubližují, vyplatí se sestřelit ───────
  function _baseLootFields() {
    return {
      rot: Math.random() * Math.PI * 2, rotSpeed: (Math.random() - 0.5) * 0.02,
      burnTimer: 0, burnDps: 0, shootCooldown: 0, aimingTimer: 0,
      regenLockout: 0, regenAccum: 0,
    };
  }

  function spawnCrystalRock(W, H) {
    const size = 22 + Math.random() * 8;
    const nv = 7, vertices = [];
    for (let i = 0; i < nv; i++) {
      const a = (i / nv) * Math.PI * 2;
      const r = size * (0.6 + Math.random() * 0.4);
      vertices.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    const e = edge(W, H), { vx, vy } = _inward(e, 0.9 + Math.random() * 0.4, 0.7);
    list.push({
      x: e.x, y: e.y,
      vx, vy, baseVx: vx, baseVy: vy, initSpd: 1,
      size, vertices, tier: 1, hue: 275, role: 'crystalRock',
      hp: 4, maxHp: 4, _lastHp: 4,
      ..._baseLootFields(),
    });
  }

  function spawnCargoDrone(W, H) {
    const e = edge(W, H), { vx, vy } = _inward(e, 3.8, 0.9);
    list.push({
      x: e.x, y: e.y, vx, vy, baseVx: vx, baseVy: vy, initSpd: 3.8,
      size: 16, vertices: [], tier: 1, hue: 180, role: 'cargo',
      hp: 2, maxHp: 2, _lastHp: 2,
      ..._baseLootFields(),
    });
  }

  // Loď konvoje: neútočí, prchá a po zničení se z ní vysype náklad (řídí ji sectors.js)
  function spawnFreighter(x, y, hp) {
    const o = { ..._baseLootFields(), x, y, vx: 0, vy: 0, baseVx: 0, baseVy: 0, initSpd: 3, size: 34 * Utils.clamp(W / 800, 0.74, 1), vertices: [], tier: 1, hue: 90, role: 'freighter', hp, maxHp: hp, _lastHp: hp };
    list.push(o); return o;
  }

  function spawnFuelTank(W, H) {
    const e = edge(W, H), { vx, vy } = _inward(e, 0.7, 0.8);
    list.push({
      x: e.x, y: e.y,
      vx, vy, baseVx: vx, baseVy: vy, initSpd: 0.7,
      size: 15, vertices: [], tier: 1, hue: 30, role: 'fuel',
      hp: 1, maxHp: 1, _lastHp: 1,
      ..._baseLootFields(),
    });
  }

  function triggerEMP() {
    let bonus = 0; const tough = o => o.role === 'elite' || o.role === 'freighter';
    list.forEach(o => {
      Particles.spawn(o.x, o.y, '#e88a6a', 8);
      bonus += [0, 12, 30, 60][o.tier] || 12;
      // EMP kill nesmí hráče připravit o měnu — 50% šance na normální drop
      if (Math.random() < 0.5) _spawnCrystals(o);
      if (!tough(o)) _dropGem(o.x, o.y, _xpValue(o));
    });
    // Elitu a lodě konvoje EMP jen poškodí, jinak by zmizely i s odměnou
    list = list.filter(tough);
    list.forEach(o => { o.hp -= Math.ceil(o.maxHp * 0.4); });
    Particles.spawnEmpWave(Player.x, Player.y, window.innerWidth, window.innerHeight);
    return bonus;
  }

  function _spawnCrystals(o) {
    const c = CFG.CRYSTALS;
    const chance = c.DROP_CHANCE[o.tier - 1] || 0;
    if (Math.random() > chance * (Voyage.on ? CFG.VOYAGE.CRYSTALS : 1)) return;   // v nekonečném davu by jinak zaplavily hangár
    const [mn, mx] = c.DROP_COUNT[o.tier - 1] || [0, 1];
    const count = mn + Math.floor(Math.random() * (mx - mn + 1));
    if (count <= 0) return;
    if (Voyage.on && crystals.length >= CFG.VOYAGE.MAX_CRYSTALS) { Utils.randFrom(crystals).value += count; return; }
    crystals.push({
      x: o.x + (Math.random() - 0.5) * 20,
      y: o.y + (Math.random() - 0.5) * 20,
      vy: 0.8 + Math.random() * 0.6,
      vx: (Math.random() - 0.5) * 1.2,
      bobPhase: Math.random() * Math.PI * 2,
      value: count,
      size: 9 + count * 1.5,
    });
  }

  function update(W, H, activePU) {
    recentKills = 0;
    recentKillValue = 0;
    crystalsCollectedThisFrame = 0;
    deathExplosions = [];
    const slowMult = activePU.slow > 0 ? 0.35 : 1;

    list.forEach(o => {
      // ── Burn DoT ──
      if (o.burnTimer > 0) {
        o.burnTimer -= slowMult;
        o.hp -= o.burnDps * slowMult;
        // Orange flicker particle occasionally
        if (Math.random() < 0.15) Particles.spawn(o.x, o.y, '#ff6600', 2);
      }

      // ── Enemy AI per role/tier — scaled by slowMult ──
      if (o.squad) Squad.steer(o, slowMult);
      else if (o.minion) {
        // Horda: valí se za lodí v houfu, zatáčí pomalu, takže se dá obletět
        const dx = Player.x - o.x, dy = Player.y - o.y, d = Math.hypot(dx, dy) || 1, k = o.initSpd;
        o.sway = (o.sway || Math.random() * 6) + 0.05 * slowMult;
        const w = Math.sin(o.sway) * 0.35, turn = 0.03 * slowMult;
        o.baseVx += ((dx / d - dy / d * w) * k - o.baseVx) * turn; o.baseVy += ((dy / d + dx / d * w) * k - o.baseVy) * turn;
      } else if (o.tier === 1 || o.role === 'asteroid') {
        // Tier 1 asteroids: straight flight, no steering
      } else if (o.role === 'tank') {
        // Tank: slow hunt — steers toward player lazily
        const dx = Player.x - o.x, dy = Player.y - o.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 30) {
          const spd = Math.hypot(o.baseVx, o.baseVy) || 0.8;
          o.baseVx += ((dx/dist)*spd - o.baseVx) * 0.015 * slowMult;
          o.baseVy += ((dy/dist)*spd - o.baseVy) * 0.015 * slowMult;
        }
        // ── Self-repair: regen 1 HP every 2s when not recently hit ──
        if (o.hp < (o._lastHp ?? o.hp)) o.regenLockout = 120; // hit → block regen
        o._lastHp = o.hp;
        if (o.regenLockout > 0) {
          o.regenLockout -= slowMult;
        } else if (o.hp < o.maxHp && o.hp > 0) {
          o.regenAccum = (o.regenAccum || 0) + slowMult;
          if (o.regenAccum >= 120) {
            o.hp = Math.min(o.hp + 1, o.maxHp);
            o._lastHp = o.hp;
            o.regenAccum = 0;
            // visible repair pulse
            Particles.spawn(o.x, o.y, '#44ff88', 10);
          }
        }
      } else if (o.role === 'shooter') {
        // Shooter: strafe like chaser
        const dx = Player.x - o.x, dy = Player.y - o.y, dist = Math.hypot(dx, dy) || 1;
        // Drží odstup a krouží: blízko couvá, daleko se přibližuje
        const k = dist > 330 ? 1 : dist < 220 ? -0.8 : 0, side = o.rotSpeed > 0 ? 0.8 : -0.8;
        o.baseVx += ((dx * k - dy * side) / dist * o.initSpd - o.baseVx) * 0.02 * slowMult;
        o.baseVy += ((dy * k + dx * side) / dist * o.initSpd - o.baseVy) * 0.02 * slowMult;

        // ── Aim → Telegraph → Fire cycle ──
        // Cooldown counts down → spawns telegraph (30f aim) → fires.
        o.shootCooldown = (o.shootCooldown || 0);
        if (o.aimingTimer > 0) {
          // Mid-aim — track player so telegraph + bullet match
          o.aimX = Player.x; o.aimY = Player.y;
          o.aimingTimer -= slowMult;
          if (o.aimingTimer <= 0) {
            const bDx = o.aimX - o.x, bDy = o.aimY - o.y;
            const bDist = Math.hypot(bDx, bDy);
            if (bDist > 0) {
              // Střely zrychlují s kolem — shooter v kole 9 nesmí být stejný jako v kole 4
              const bRound = (typeof Rounds !== 'undefined') ? Rounds.current : 1;
              const bSpd = 3.4 + (bRound - 1) * 0.15;
              enemyBullets.push({
                x: o.x, y: o.y,
                vx: (bDx / bDist) * bSpd,
                vy: (bDy / bDist) * bSpd,
                size: 5, damage: 1, life: 200,
              });
            }
            o.shootCooldown = 90 + Math.random() * 30;
          }
        } else if (o.shootCooldown > 0) {
          o.shootCooldown -= slowMult;
        } else {
          // Begin aim
          o.aimingTimer = 30;
          o.aimX = Player.x; o.aimY = Player.y;
        }
      } else if (o.role === 'splitter') {
        // Splitter: aggressive hunt like tier 3
        const dx = Player.x - o.x, dy = Player.y - o.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 20) {
          const spd = Math.hypot(o.baseVx, o.baseVy) || 1.2;
          o.baseVx += ((dx/dist)*spd - o.baseVx) * 0.022 * slowMult;
          o.baseVy += ((dy/dist)*spd - o.baseVy) * 0.022 * slowMult;
        }
      } else if (o.role === 'bomber') {
        // Bomber: aggressive hunt — steers fast, explodes on death
        const dx = Player.x - o.x, dy = Player.y - o.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 20) {
          const spd = Math.hypot(o.baseVx, o.baseVy) || 1.2;
          o.baseVx += ((dx/dist)*spd - o.baseVx) * 0.030 * slowMult;
          o.baseVy += ((dy/dist)*spd - o.baseVy) * 0.030 * slowMult;
        }
      } else if (o.tier === 2) {
        // Default chaser (tier 2)
        // Od třetího kola míří tam, kam loď teprve doletí
        const f = Rounds.current < 3 ? 0 : Math.min(CFG.SQUAD.LEAD, Math.hypot(Player.x - o.x, Player.y - o.y) / 12);
        const dx = Player.x + Player.vx * f - o.x, dy = Player.y + Player.vy * f - o.y, dist = Math.hypot(dx, dy) || 1;
        o.baseVx += (dx / dist * o.initSpd - o.baseVx) * 0.012 * slowMult;
        o.baseVy += (dy / dist * o.initSpd - o.baseVy) * 0.012 * slowMult;
      } else if (o.tier === 3) {
        // Default hunter (tier 3)
        const dx = Player.x - o.x, dy = Player.y - o.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 20) {
          const spd = Math.hypot(o.baseVx, o.baseVy) || 1.2;
          o.baseVx += ((dx/dist)*spd - o.baseVx) * 0.025 * slowMult;
          o.baseVy += ((dy/dist)*spd - o.baseVy) * 0.025 * slowMult;
        }
      }

      o.vx = o.baseVx * slowMult;
      o.vy = o.baseVy * slowMult;
      o.x += o.vx;
      o.y += o.vy;
      o.rot += o.rotSpeed * slowMult;
    });
    // Zůstávají i kus za obrazem, ať se k nim dá vrátit. Elita s truhlou neuteče nikdy.
    list = list.filter(o => o.role === 'elite' || o.role === 'freighter' || _near(o, W, H, 200 + W * 0.1));

    // ── Enemy bullet movement ──
    enemyBullets.forEach(b => {
      b.x += b.vx * slowMult;
      b.y += b.vy * slowMult;
      b.life -= slowMult;
    });
    enemyBullets = enemyBullets.filter(b =>
      b.life > 0 && b.x > -60 && b.x < W+60 && b.y > -60 && b.y < H+60
    );

    // Pickups
    const hasMagnet = activePU.magnet > 0 || Player.permMagnet;
    const magnetRange = 300;
    pickups.forEach(p => {
      p.x += p.vx * slowMult; p.y += p.vy * slowMult;
      p.bobPhase += 0.05;
      if (hasMagnet) {
        const dx = Player.x - p.x;
        const dy = Player.y - p.y;
        const dist = Utils.dist(Player.x, Player.y, p.x, p.y);
        if (dist < magnetRange) {
          const force = 4 * (1 - dist / magnetRange);
          p.x += (dx / dist) * force;
          p.y += (dy / dist) * force;
        }
      }
    });
    pickups = pickups.filter(p => _near(p, W, H, 700));

    // Crystals movement + magnet pull
    crystals.forEach(c => {
      c.x += c.vx * slowMult; c.y += c.vy * slowMult;
      c.vx *= 0.97; c.vy *= 0.97;
      c.bobPhase += 0.06;
      _pullToPlayer(c, hasMagnet ? Math.max(magnetRange, Player.pickupRange) : Player.pickupRange, slowMult);
    });
    crystals = crystals.filter(c => _near(c, W, H, 700));

    _updateLoot(W, H, hasMagnet, slowMult);

    // Remove dead enemies — spawn crystals, handle special death effects
    const dying = list.filter(o => o.hp <= 0);
    dying.forEach(o => {
      recentKillValue += _killValue(o); GFX.shatter(o); Voyage.killed(o);
      if (o.role === 'elite') slowmo = Math.max(slowmo, 10);   // krátké zaseknutí, ať má rána váhu
      _spawnCrystals(o);
      _dropGem(o.x, o.y, _xpValue(o));
      if (o.role === 'elite') {
        chests.push({ x: o.x, y: o.y, pull: 0, age: 0 });
        Particles.spawnWord(o.x, o.y - 50, 'CRASH!', '#ffc23d', 44);
        Particles.spawnExplosion(o.x, o.y, 60);
        Particles.spawn(o.x, o.y, '#f2c75c', 40);
      }
      Particles.spawn(o.x, o.y, o.tier === 3 ? '#f0953c' : '#e2604c', 8 + o.tier * 4);

      // ── Loot objekty — odměny ──
      if (o.role === 'crystalRock') {
        // 3–6 krystalů ve dvou shlucích
        const total = 3 + Math.floor(Math.random() * 4);
        for (let k = 0; k < 2; k++) {
          crystals.push({
            x: o.x + (Math.random() - 0.5) * 24, y: o.y + (Math.random() - 0.5) * 24,
            vy: 0.8 + Math.random() * 0.6, vx: (Math.random() - 0.5) * 1.4,
            bobPhase: Math.random() * Math.PI * 2,
            value: k === 0 ? Math.ceil(total / 2) : Math.floor(total / 2),
            size: 10,
          });
        }
        Particles.spawn(o.x, o.y, '#d9b08a', 18);
      }
      if (o.role === 'freighter') {
        for (let k = 0; k < 3; k++) crystals.push({ x: o.x + (Math.random() - 0.5) * 50, y: o.y + (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 3, vx: (Math.random() - 0.5) * 3, bobPhase: Math.random() * 6, value: 1, size: 10 });
        if (Math.random() < 0.34) spawnPickupItem(0, 0, o.x, o.y);
        Particles.spawnExplosion(o.x, o.y, 80);
      }
      if (o.role === 'cargo') {
        // Garantovaný power-up na místě sestřelu
        spawnPickupItem(0, 0, o.x, o.y);
        Particles.spawn(o.x, o.y, '#5cd6c0', 14);
      }
      if (o.role === 'fuel') {
        // Exploze — AoE 4 dmg všemu okolo (taktika: nalákat vlnu k nádrži)
        Particles.spawnExplosion(o.x, o.y, 90);
        list.forEach(other => {
          if (other !== o && other.hp > 0 && Utils.dist(o.x, o.y, other.x, other.y) < 90) {
            other.hp -= 4;
          }
        });
        if (typeof Audio !== 'undefined') Audio.sfx('explode', { x: o.x, size: 90 });
      }

      // Bomber: death explosion — registers for player collision check
      if (o.role === 'bomber') {
        deathExplosions.push({ x: o.x, y: o.y, radius: 85 * Utils.clamp(window.innerWidth / 800, 0.7, 1) });
        Particles.spawnExplosion(o.x, o.y, 85 * Utils.clamp(window.innerWidth / 800, 0.7, 1));
        // Spawn 2 burning fragments on random arcs
        for (let k = 0; k < 2; k++) {
          const ang = Math.random() * Math.PI * 2;
          _spawnFragment(o.x, o.y, ang, 10 + Math.random() * 6, 25 + Math.random() * 15);
        }
      }

      // Splitter: fragment into 2 mini splitters when killed (not on fragments themselves)
      if (o.role === 'splitter' && !o._isFragment) {
        for (let k = 0; k < 2; k++) {
          const ang = Math.atan2(o.vy, o.vx) + (k ? 1 : -1) * (0.9 + Math.random() * 0.5);
          _spawnFragment(o.x, o.y, ang, 14 + Math.random() * 4, 280 + Math.random() * 20);
        }
        Particles.spawn(o.x, o.y, '#cc66ff', 14);
      }

      // burnExplode synergy: burning enemies explode on death
      if (o.burnTimer > 0 && typeof Synergies !== 'undefined' && Synergies.has('burnExplode')) {
        Particles.spawnExplosion(o.x, o.y, 60);
        // AoE damage to nearby surviving enemies (processed after list is filtered)
        list.forEach(other => {
          if (other !== o && other.hp > 0 && Utils.dist(o.x, o.y, other.x, other.y) < 60) {
            other.hp -= 2;
          }
        });
      }

      // Tank: drops more crystals (double value)
      if (o.role === 'tank') {
        _spawnCrystals({ ...o, tier: Math.min(o.tier + 1, 3) }); // bonus drop as if 1 tier higher
      }
    });
    const beforeKill = list.length;
    list = list.filter(o => o.hp > 0);
    recentKills = beforeKill - list.length;
  }

  function checkPlayerCollision(activePU) {
    if (Player.invincible > 0) return false;
    for (const o of list) {
      if (_isLoot(o)) continue;   // loot objekty hráči neubližují
      const hitRadius = activePU.shield > 0
        ? o.size * 0.4 + Player.w * 0.3
        : o.size * 0.6 + Player.w * 0.5;
      if (Utils.dist(Player.x, Player.y, o.x, o.y) < hitRadius) return true;
    }
    return false;
  }

  function checkPickupCollision() {
    const collected = [];
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      if (Utils.dist(Player.x, Player.y, p.x, p.y) < p.size + Player.w) {
        collected.push(p);
        Particles.spawn(p.x, p.y, p.color, 15);
        pickups.splice(i, 1);
      }
    }
    return collected;
  }

  function checkEnemyBulletCollision() {
    if (Player.invincible > 0) return false;
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      if (Utils.dist(Player.x, Player.y, b.x, b.y) < b.size + Player.w * 0.5) {
        Particles.spawn(b.x, b.y, '#f0953c', 8);
        enemyBullets.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  function checkBomberExplosion() {
    if (Player.invincible > 0 || deathExplosions.length === 0) return false;
    for (const ex of deathExplosions) {
      if (Utils.dist(Player.x, Player.y, ex.x, ex.y) < ex.radius + Player.w * 0.5) {
        return true;
      }
    }
    return false;
  }

  function checkCrystalCollision() {
    let total = 0;
    for (let i = crystals.length - 1; i >= 0; i--) {
      const c = crystals[i];
      if (Utils.dist(Player.x, Player.y, c.x, c.y) < c.size + Player.w) {
        total += c.value;
        Particles.spawn(c.x, c.y, '#ff8f7a', 10);
        crystals.splice(i, 1);
      }
    }
    return total;
  }

  function spawnBossCrystals(x, y) {
    // Scatter a cluster of crystals when boss dies
    const count = CFG.CRYSTALS.BOSS_REWARD;
    const clumps = 8;
    for (let i = 0; i < clumps; i++) {
      const angle = (i / clumps) * Math.PI * 2;
      crystals.push({
        x: x + Math.cos(angle) * 40,
        y: y + Math.sin(angle) * 40,
        vx: Math.cos(angle) * 1.5,
        vy: Math.sin(angle) * 1.5 + 1,
        bobPhase: Math.random() * Math.PI * 2,
        value: Math.round(count / clumps),
        size: 14,
      });
    }
  }

  // ── Draw enemy ship (tier 2 = fighter, tier 3 = heavy) ──────────────────────
  function _drawEnemyShip(ctx, o, frame) {
    ctx.save();
    ctx.translate(o.x, o.y);
    // Ships always point downward (toward player)
    const angle = Math.atan2(o.vy, o.vx) + Math.PI / 2;
    ctx.rotate(angle);

    // Barva trupu podle role — okamžitá čitelnost bojiště
    // (všechno nebezpečné je teplé: korálová, jantarová, hnědá; studené barvy patří hráči)
    const ROLE_COLORS = {
      tank:     '#c2784a',
      bomber:   '#ff8a2a',
      splitter: '#ffab82',
      shooter:  '#ffb23d',
      elite:    '#f2c75c',
    };
    const sc  = ROLE_COLORS[o.role] || '#e8694a';
    const s   = o.role === 'elite' ? 2.3 : o.tier === 3 ? 1.35 : 1.0;
    const pw  = 14 * s, ph = 18 * s;

    // Engine glow
    const fl = (6 + Math.random() * 10) * s;
    const eg = ctx.createLinearGradient(0, ph * 0.55, 0, ph * 0.55 + fl);
    eg.addColorStop(0, 'rgba(255,40,0,0.9)');
    eg.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = eg;
    ctx.shadowColor = '#ff2200'; _sb(ctx, 14);
    ctx.beginPath();
    ctx.moveTo(-5 * s, ph * 0.55); ctx.lineTo(0, ph * 0.55 + fl); ctx.lineTo(5 * s, ph * 0.55);
    ctx.closePath(); ctx.fill();
    // Side engines
    [-pw * 0.5, pw * 0.5].forEach(ex => {
      const fl2 = (3 + Math.random() * 6) * s;
      const eg2 = ctx.createLinearGradient(ex, ph * 0.4, ex, ph * 0.4 + fl2);
      eg2.addColorStop(0, 'rgba(255,60,0,0.7)'); eg2.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = eg2;
      ctx.beginPath();
      ctx.moveTo(ex - 3 * s, ph * 0.4); ctx.lineTo(ex, ph * 0.4 + fl2); ctx.lineTo(ex + 3 * s, ph * 0.4);
      ctx.closePath(); ctx.fill();
    });

    ctx.shadowBlur = 0;

    // Outer wing panels
    ctx.fillStyle = '#1a0808';
    ctx.strokeStyle = sc + '66';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-pw * 0.55,  ph * 0.08);
    ctx.lineTo(-pw * 1.3,   ph * 0.40);
    ctx.lineTo(-pw * 1.05,  ph * 0.58);
    ctx.lineTo(-pw * 0.52,  ph * 0.48);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo( pw * 0.55,  ph * 0.08);
    ctx.lineTo( pw * 1.3,   ph * 0.40);
    ctx.lineTo( pw * 1.05,  ph * 0.58);
    ctx.lineTo( pw * 0.52,  ph * 0.48);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Main hull
    ctx.fillStyle = '#200808';
    ctx.strokeStyle = sc;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = sc; _sb(ctx, o.tier === 3 ? 20 : 14);
    ctx.beginPath();
    ctx.moveTo(0,           -ph);
    ctx.lineTo(-pw * 0.28, -ph * 0.38);
    ctx.lineTo(-pw * 0.55,  ph * 0.08);
    ctx.lineTo(-pw * 0.68,  ph * 0.46);
    ctx.lineTo(-pw * 0.38,  ph * 0.56);
    ctx.lineTo(-pw * 0.15,  ph * 0.46);
    ctx.lineTo(0,            ph * 0.56);
    ctx.lineTo( pw * 0.15,  ph * 0.46);
    ctx.lineTo( pw * 0.38,  ph * 0.56);
    ctx.lineTo( pw * 0.68,  ph * 0.46);
    ctx.lineTo( pw * 0.55,  ph * 0.08);
    ctx.lineTo( pw * 0.28, -ph * 0.38);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Red fuselage stripe
    ctx.fillStyle = sc + '44'; ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(0,           -ph * 0.72);
    ctx.lineTo(-pw * 0.18,  ph * 0.05);
    ctx.lineTo(0,            ph * 0.42);
    ctx.lineTo( pw * 0.18,  ph * 0.05);
    ctx.closePath(); ctx.fill();

    // Cockpit — dark with red glow
    ctx.fillStyle = '#100004';
    ctx.strokeStyle = sc + 'bb'; ctx.lineWidth = 1;
    ctx.shadowColor = sc; _sb(ctx, 8);
    ctx.beginPath();
    ctx.moveTo(0,           -ph * 0.70);
    ctx.lineTo(-pw * 0.18, -ph * 0.15);
    ctx.lineTo(0,            ph * 0.05);
    ctx.lineTo( pw * 0.18, -ph * 0.15);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Red cockpit dot
    ctx.fillStyle = sc; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(0, -ph * 0.28, 2.5 * s, 0, Math.PI * 2); ctx.fill();

    // Damage cracks
    if (o.hp < o.maxHp) {
      const dmg = 1 - o.hp / o.maxHp;
      ctx.strokeStyle = `rgba(255,100,0,${dmg * 0.7})`;
      ctx.lineWidth = 1; ctx.shadowBlur = 6 * dmg;
      ctx.beginPath();
      ctx.moveTo(-pw * 0.2, -ph * 0.1); ctx.lineTo(pw * 0.1, ph * 0.2); ctx.stroke();
    }

    ctx.shadowBlur = 0;

    // ── Role visuals ──
    if (o.role === 'tank' || o.role === 'elite') {
      // HP bar above ship
      const barW = pw * 2.5, barH = 4;
      const pct  = Math.max(0, o.hp / o.maxHp);
      ctx.fillStyle = '#111';
      ctx.fillRect(-barW/2, -ph * 1.25, barW, barH);
      ctx.fillStyle = pct > 0.5 ? '#efe6d6' : pct > 0.25 ? '#ffb23d' : '#e8694a';
      ctx.fillRect(-barW/2, -ph * 1.25, barW * pct, barH);
    } else if (o.role === 'bomber') {
      // Pulsing orange warning ring
      const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.008);
      ctx.strokeStyle = `rgba(255,120,0,${0.4 * pulse})`;
      ctx.lineWidth = 2; ctx.shadowColor = '#f0953c'; ctx.shadowBlur = 8 * pulse;
      ctx.beginPath(); ctx.arc(0, 0, o.size * 1.5, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (o.role === 'shooter') {
      // Turret barrel indicator
      ctx.fillStyle = '#ff8866';
      ctx.fillRect(-1.5 * s, -ph * 1.05, 3 * s, ph * 0.20);
    } else if (o.role === 'splitter') {
      // Pulsing peach aura — visual cue this one will split
      const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.012);
      ctx.strokeStyle = `rgba(255,171,130,${0.45 * pulse})`;
      ctx.lineWidth = 1.5; ctx.shadowColor = '#ffab82'; ctx.shadowBlur = 10 * pulse;
      ctx.beginPath(); ctx.arc(0, 0, o.size * 1.25, 0, Math.PI * 2); ctx.stroke();
      // Inner divide line — hints at fracture
      ctx.strokeStyle = `rgba(255,200,160,${0.5 * pulse})`;
      ctx.lineWidth = 1; ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.moveTo(-pw * 0.45, 0); ctx.lineTo(pw * 0.45, 0); ctx.stroke();
    }

    // Burn glow overlay
    if (o.burnTimer > 0) {
      const ba = Math.min(1, o.burnTimer / 30) * 0.5;
      ctx.fillStyle = `rgba(255,80,0,${ba})`;
      ctx.beginPath(); ctx.arc(0, 0, o.size * 1.1, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();
  }

  // ── Draw a filled asteroid with depth shading ──────────────────────────────
  function _drawAsteroid(ctx, o) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot);

    // Filled body — dark grey base
    ctx.beginPath();
    ctx.moveTo(o.vertices[0].x, o.vertices[0].y);
    for (let i = 1; i < o.vertices.length; i++) ctx.lineTo(o.vertices[i].x, o.vertices[i].y);
    ctx.closePath();

    // Radial gradient — lit from top-left (matches BH light source)
    const grd = ctx.createRadialGradient(-o.size * 0.3, -o.size * 0.3, o.size * 0.05, 0, 0, o.size * 1.1);
    if (o.role === 'crystalRock') {
      // Krystalový asteroid — zlatavý, svítí (loot piñata)
      grd.addColorStop(0,   '#d8b868');
      grd.addColorStop(0.5, '#7a6232');
      grd.addColorStop(1,   '#2c2412');
    } else if (o.tier === 1) {
      // Small — cool blue-grey
      grd.addColorStop(0,   '#6a7a8a');
      grd.addColorStop(0.5, '#3a4550');
      grd.addColorStop(1,   '#1a2028');
    } else if (o.tier === 2) {
      // Mid — warm grey with slight red tint
      grd.addColorStop(0,   '#7a6060');
      grd.addColorStop(0.5, '#3d2e2e');
      grd.addColorStop(1,   '#1a1010');
    } else {
      // Large — dark with orange warmth from BH
      grd.addColorStop(0,   '#6a5040');
      grd.addColorStop(0.5, '#2e1e14');
      grd.addColorStop(1,   '#0e0808');
    }
    ctx.fillStyle = grd;
    ctx.fill();

    // Krystalový asteroid — pulzující jiskry + glow okraj
    if (o.role === 'crystalRock') {
      const sparkle = 0.5 + 0.5 * Math.sin(Date.now() * 0.005 + o.x);
      ctx.strokeStyle = `rgba(242,212,136,${0.5 + 0.3 * sparkle})`;
      ctx.lineWidth   = 1.5;
      ctx.shadowColor = '#f2d488';
      ctx.shadowBlur  = 14 * sparkle;
      ctx.stroke();
      // Vystupující krystalky
      ctx.fillStyle = `rgba(255,236,180,${0.6 + 0.4 * sparkle})`;
      [[0.3, -0.2], [-0.25, 0.3], [0.05, 0.05]].forEach(([fx, fy]) => {
        ctx.save();
        ctx.translate(o.size * fx, o.size * fy);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-2.5, -2.5, 5, 5);
        ctx.restore();
      });
      ctx.shadowBlur = 0;
      ctx.restore();
      return;
    }

    // Edge rim — thin highlight
    const rimAlpha = o.tier === 1 ? 0.55 : o.tier === 2 ? 0.45 : 0.35;
    ctx.strokeStyle = o.tier === 1 ? `rgba(120,150,180,${rimAlpha})`
                    : o.tier === 2 ? `rgba(160,100,80,${rimAlpha})`
                    :                `rgba(180,110,60,${rimAlpha})`;
    ctx.lineWidth = o.tier === 3 ? 1.5 : 1;
    ctx.stroke();

    // Subtle surface crack lines for large asteroids
    if (o.tier === 3 && o.vertices.length > 6) {
      ctx.strokeStyle = 'rgba(255,180,80,0.08)';
      ctx.lineWidth = 0.8;
      for (let i = 0; i < 3; i++) {
        const v1 = o.vertices[i * 2 % o.vertices.length];
        const v2 = o.vertices[(i * 2 + 3) % o.vertices.length];
        ctx.beginPath();
        ctx.moveTo(v1.x * 0.5, v1.y * 0.5);
        ctx.lineTo(v2.x * 0.5, v2.y * 0.5);
        ctx.stroke();
      }
    }

    // BH orange ambient glow on large asteroids
    if (o.tier >= 2) {
      const glowAlpha = o.tier === 3 ? 0.22 : 0.12;
      ctx.shadowColor = o.tier === 3 ? '#ff8820' : '#ff4422';
      _sb(ctx, o.tier === 3 ? 18 : 10);
      ctx.strokeStyle = 'transparent';
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // HP damage cracks — red when low HP
    if (o.hp < o.maxHp) {
      const dmgFrac = 1 - o.hp / o.maxHp;
      ctx.strokeStyle = `rgba(255,60,20,${dmgFrac * 0.6})`;
      ctx.lineWidth = 1;
      ctx.shadowColor = '#ff3300';
      ctx.shadowBlur  = 8 * dmgFrac;
      ctx.beginPath();
      ctx.moveTo(o.vertices[0].x * 0.6, o.vertices[0].y * 0.6);
      ctx.lineTo(o.vertices[2 % o.vertices.length].x * 0.6, o.vertices[2 % o.vertices.length].y * 0.6);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  // Při husté mapě vypni drahý shadowBlur u nepřátel (chrání FPS v masakru)
  let _dense = false;
  function _sb(ctx, v) { ctx.shadowBlur = _dense ? 0 : v; }

  function draw(ctx) {
    _dense = list.length > 22;
    // Enemy bullets
    enemyBullets.forEach(b => Shot.draw(ctx, b.x, b.y, b.size * 1.25, 0, 'orb'));

    if (GFX.on) { _drawOverlays(ctx); return; }

    list.forEach(o => {
      if (o.role === 'cargo' || o.role === 'freighter') _drawCargo(ctx, o);
      else if (o.role === 'fuel') _drawFuel(ctx, o);
      else if (o.tier === 1 && !o.minion) _drawAsteroid(ctx, o);
      else                        _drawEnemyShip(ctx, o);
    });
    crystals.forEach(c => _drawCrystal(ctx, c));
    _drawGems(ctx);
    chests.forEach(c => _drawChest(ctx, c));

    // Pickups — teal diamond/hexagon gem
    pickups.forEach(p => {
      const bob   = Math.sin(p.bobPhase) * 5;
      const pulse = 0.6 + 0.4 * Math.sin(p.bobPhase * 2);
      ctx.save();
      ctx.translate(p.x, p.y + bob);

      // Outer aura
      const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size * 2.8);
      aura.addColorStop(0,   p.color + '44');
      aura.addColorStop(0.5, p.color + '18');
      aura.addColorStop(1,   'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(0, 0, p.size * 2.8, 0, Math.PI * 2); ctx.fill();

      // Hexagon body
      ctx.shadowColor = p.color;
      ctx.shadowBlur  = 18 * pulse;
      ctx.strokeStyle = p.color;
      ctx.lineWidth   = 1.5;
      ctx.fillStyle   = p.color + '30';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
        i === 0 ? ctx.moveTo(Math.cos(a) * p.size, Math.sin(a) * p.size)
                : ctx.lineTo(Math.cos(a) * p.size, Math.sin(a) * p.size);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // Inner bright diamond
      ctx.shadowBlur = 10;
      ctx.fillStyle  = p.color + 'cc';
      ctx.beginPath();
      ctx.moveTo(0,           -p.size * 0.55);
      ctx.lineTo( p.size * 0.4, 0);
      ctx.lineTo(0,            p.size * 0.55);
      ctx.lineTo(-p.size * 0.4, 0);
      ctx.closePath(); ctx.fill();

      // Icon
      ctx.shadowBlur = 0;
      ctx.font = `${p.size * 0.95}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.9;
      ctx.fillText(p.icon, 0, 1);
      ctx.globalAlpha = 1;
      ctx.restore();
    });
  }

  // Nad 3D modely zůstávají ve 2D jen údaje: životy, hodnoty a ikony
  function _drawOverlays(ctx) {
    list.forEach(o => {
      if ((o.role !== 'tank' && o.role !== 'elite') || o.hp >= o.maxHp) return;
      const w = o.size * 1.5, y = o.y - o.size * 1.25, pct = Math.max(0, o.hp / o.maxHp);
      ctx.fillStyle = 'rgba(8,14,18,0.8)'; ctx.fillRect(o.x - w / 2 - 1, y - 1, w + 2, 5);
      ctx.fillStyle = pct > 0.5 ? '#efe6d6' : pct > 0.25 ? '#ffb23d' : '#e8694a'; ctx.fillRect(o.x - w / 2, y, w * pct, 3);
    });
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    crystals.forEach(c => {
      if (c.value <= 1) return;
      ctx.font = `bold ${Math.max(9, c.size * 0.65)}px Orbitron, monospace`; ctx.fillStyle = '#efe6d6';
      ctx.fillText(c.value, c.x, c.y + Math.sin(c.bobPhase) * 4 + c.size * 1.6);
    });
    pickups.forEach(p => { ctx.font = `${p.size * 0.95}px sans-serif`; ctx.fillStyle = '#efe6d6'; ctx.fillText(p.icon, p.x, p.y + Math.sin(p.bobPhase) * 5 + 1); });
    ctx.restore();
  }

  // Barva i velikost podle hodnoty; kosočtverec, ať se neplete s kulatými střelami
  function _drawGems(ctx) {
    gems.forEach(g => {
      const col = g.value >= 10 ? '#f2c75c' : g.value >= 3 ? '#d3e06a' : g.value === 2 ? '#a9e07a' : '#7fd98c';
      const r   = (g.value >= 10 ? 8 : g.value >= 3 ? 6 : 4.5) + Math.sin(g.age * 0.12) * 0.7;
      Glow.draw(ctx, g.x, g.y, r * 3, col, 0.55);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(g.x, g.y - r * 1.3); ctx.lineTo(g.x + r * 0.85, g.y);
      ctx.lineTo(g.x, g.y + r * 1.3); ctx.lineTo(g.x - r * 0.85, g.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(g.x - 1, g.y - r * 0.6, 2, r * 0.7);
    });
  }

  function _drawChest(ctx, c) {
    const bob = Math.sin(c.age * 0.07) * 4;
    ctx.save();
    ctx.translate(c.x, c.y + bob);
    Glow.draw(ctx, 0, 0, 62 + Math.sin(c.age * 0.1) * 6, '#f2c75c', 0.7);
    // Paprsky — truhla musí být vidět i v chaosu
    ctx.strokeStyle = 'rgba(255,216,74,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = c.age * 0.015 + i / 8 * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
      ctx.lineTo(Math.cos(a) * 40, Math.sin(a) * 40);
      ctx.stroke();
    }
    ctx.fillStyle = '#4a2f0a'; ctx.strokeStyle = '#f2c75c'; ctx.lineWidth = 2;
    ctx.fillRect(-17, -4, 34, 16); ctx.strokeRect(-17, -4, 34, 16);
    ctx.fillStyle = '#6b4510';
    ctx.beginPath();
    ctx.moveTo(-17, -4); ctx.lineTo(-13, -14); ctx.lineTo(13, -14); ctx.lineTo(17, -4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff2b0'; ctx.fillRect(-3, -7, 6, 8);
    ctx.restore();
  }

  function _drawCrystal(ctx, c) {
    const bob = Math.sin(c.bobPhase) * 4;
    const pulse = 0.6 + 0.4 * Math.sin(c.bobPhase * 1.5);
    ctx.save();
    ctx.translate(c.x, c.y + bob);

    // Outer aura
    ctx.fillStyle = `rgba(242,212,136,${0.12 * pulse})`;
    ctx.beginPath(); ctx.arc(0, 0, c.size * 2.2, 0, Math.PI * 2); ctx.fill();

    // Crystal body — rotated square (diamond)
    ctx.shadowColor = '#f2d488';
    ctx.shadowBlur  = 14 * pulse;
    ctx.strokeStyle = '#d9b08a';
    ctx.lineWidth   = 1.5;
    ctx.fillStyle   = 'rgba(242,212,136,0.3)';
    ctx.save();
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.rect(-c.size * 0.6, -c.size * 0.6, c.size * 1.2, c.size * 1.2);
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // Inner bright core
    ctx.shadowBlur  = 8;
    ctx.fillStyle   = `rgba(255,240,196,${0.80 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, 0, c.size * 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Value label if > 1
    if (c.value > 1) {
      ctx.shadowBlur  = 0;
      ctx.font        = `bold ${Math.max(8, c.size * 0.65)}px Orbitron, monospace`;
      ctx.fillStyle   = 'rgba(255,255,255,0.90)';
      ctx.textAlign   = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.value, 0, 0);
    }

    ctx.restore();
  }

  // ── Cargo dron — teal kontejner s blikajícím světlem ──────────────────────
  function _drawCargo(ctx, o) {
    const blink = Math.floor(Date.now() / 250) % 2;
    ctx.save();
    ctx.translate(o.x, o.y);
    // Tělo
    ctx.fillStyle   = '#1e2a12';
    ctx.strokeStyle = '#a9d86a';
    ctx.lineWidth   = 1.5;
    ctx.shadowColor = '#a9d86a';
    ctx.shadowBlur  = 12;
    ctx.beginPath();
    ctx.rect(-o.size, -o.size * 0.55, o.size * 2, o.size * 1.1);
    ctx.fill(); ctx.stroke();
    // Pruhy kontejneru
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(169,216,106,0.35)';
    ctx.lineWidth = 1;
    [-0.4, 0, 0.4].forEach(fx => {
      ctx.beginPath();
      ctx.moveTo(o.size * fx, -o.size * 0.55);
      ctx.lineTo(o.size * fx,  o.size * 0.55);
      ctx.stroke();
    });
    // Ikona nákladu
    ctx.font = `${o.size * 0.8}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.9;
    ctx.fillText('📦', 0, 1);
    ctx.globalAlpha = 1;
    // Blikající maják
    ctx.fillStyle = blink ? '#5cd6c0' : '#5cd6c033';
    ctx.shadowColor = '#5cd6c0'; ctx.shadowBlur = blink ? 10 : 0;
    ctx.beginPath(); ctx.arc(0, -o.size * 0.85, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }

  // ── Palivová nádrž — oranžový barel s výstražným pruhem ───────────────────
  function _drawFuel(ctx, o) {
    const pulse = 0.6 + 0.4 * Math.sin(Date.now() * 0.006 + o.x);
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot);
    // Barel
    ctx.fillStyle   = '#3a1c08';
    ctx.strokeStyle = '#ff8822';
    ctx.lineWidth   = 1.5;
    ctx.shadowColor = '#ff8822';
    ctx.shadowBlur  = 10 * pulse;
    ctx.beginPath(); ctx.arc(0, 0, o.size, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Výstražný pruh
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255,180,40,${0.5 + 0.3 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, o.size * 0.55, 0, Math.PI * 2); ctx.stroke();
    // Symbol
    ctx.fillStyle = `rgba(255,200,60,${0.7 + 0.3 * pulse})`;
    ctx.font = `bold ${o.size * 0.9}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }

  // Jen hrozby — používá zaměřovací reticle a danger overlay (loot není nebezpečí)
  function nearest(px, py, maxDist) {
    let best = null, bestD = maxDist || Infinity;
    list.forEach(o => {
      if (_isLoot(o)) return;
      const d = Math.hypot(o.x - px, o.y - py);
      if (d < bestD) { bestD = d; best = o; }
    });
    return best;
  }

  return {
    get list()            { return list; },
    get recentKills()     { return recentKills; },
    get recentKillValue() { return recentKillValue; },
    get gems()    { return gems; },
    get chests()  { return chests; },
    get crystals() { return crystals; },
    get pickups()  { return pickups; },
    get bullets() { return enemyBullets; },
    shift, edge, endRound, collectGems, collectChests, spawnElite,
    clear, spawnObstacle, spawnMinion, spawnPickupItem, triggerEMP,
    spawnCrystalRock, spawnCargoDrone, spawnFuelTank, spawnFreighter,
    update, checkPlayerCollision, checkPickupCollision, checkCrystalCollision,
    checkEnemyBulletCollision, checkBomberExplosion,
    spawnBossCrystals, draw, nearest,
  };
})();
