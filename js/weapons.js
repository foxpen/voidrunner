// ─── VOID RUNNER — WEAPONS ──────────────────────────────────────────────────

const Weapons = (() => {
  let equipped = [];
  let weaponLevels = {};   // id → 1..3 (LVL 2: +2 dmg, LVL 3: rychlejší palba / orbit +2 kuličky)
  // Bonusy jsou globální a hodnoty zbraní se z nich vždy dopočítají (_getStat),
  // takže se karty sčítají a platí i pro zbraně odemčené později.
  let dmgBonus = 0;        // +N ke každému zásahu
  let dmgMult  = 1;        // overdrive
  let dualFire = false;
  let sideGuns = false, rearGun = false;   // laser do boků a dozadu, jen z karet
  let aimed = null;        // na koho teď míří čumák
  let dmgDealt = {};       // id → celkové poškození za run (statistika)
  let projectiles = [];
  const muzzle = { t: 0, a: 0, color: '#ffffff' };   // záblesk výstřelu
  let orbitBalls = [];
  let beams = [];          // krátkodobé paprsky (tesla / railgun), { x1,y1,x2,y2,ttl,maxTtl,color,rail }
  let fireCooldowns = {};
  let orbitCount = 2;

  // BULLET-HEAVEN: žádný zásobník, žádný reload. Zbraně řežou nonstop.
  // "Nabíjení" = vysoký fireRate cooldown těžkých zbraní (railgun/salva/prsten).
  let fireRateMult = 1;        // globální násobič rychlosti palby (1 = base, <1 = rychleji)

  // ── Projectile behavior state (set via applyUpgrade) ──
  let pierceCount     = 0;     // extra enemies each shot pierces through
  let burnProcEnabled = false; // incendiary card: shots apply burn DoT
  let chainProcChance = 0;     // chain_module card: 0–1 chance to chain on hit
  let explodeProcRadius = 0;   // volatile card: AoE radius on hit (0 = disabled)
  let multi = 0, bounces = 0, split = false, seeker = false, retaliate = false, sizeMult = 1, sizeDmg = 1;   // karty na střely

  function reset() {
    // Hráč začíná se základním laserem — shooter loop (miř→střílej→zabij→sbírej)
    // musí běžet od první sekundy, ne až od kola 2. Další zbraně jsou upgrade.
    equipped = ['basic'];
    weaponLevels = { basic: 1 };
    dmgBonus = 0;
    dmgMult = 1;
    dualFire = false; sideGuns = rearGun = false; aimed = null;
    dmgDealt = {};
    projectiles = [];
    orbitBalls = [];
    beams = [];
    fireCooldowns = {};
    orbitCount = 2;
    fireRateMult = 1;
    pierceCount = 0;
    burnProcEnabled = false;
    chainProcChance = 0;
    explodeProcRadius = 0;
    multi = bounces = 0; split = seeker = retaliate = false; sizeMult = sizeDmg = 1;
    _rebuildOrbits();
  }

  function unlockWeapon(id) {
    if (equipped.includes(id)) return;
    equipped.push(id);
    weaponLevels[id] = 1;
    if (id === 'orbit') _rebuildOrbits();
  }

  // LVL 2 = +2 dmg, LVL 3 = −35 % cooldown (orbit: +2 kuličky), LVL 4 = evoluce
  function levelUp(id) {
    const lv = (weaponLevels[id] || 1) + 1;
    if (lv > 3) return;
    weaponLevels[id] = lv;
    if (id === 'orbit') {
      if (lv === 3) orbitCount += 2;
      _rebuildOrbits();
    }
  }

  function evolve(id) {
    if (weaponLevels[id] !== 3 || !CFG.EVOLUTIONS[id]) return;
    weaponLevels[id] = 4;
    if (id === 'orbit') _rebuildOrbits();
  }

  // Definice evoluce, pokud je zbraň vyvinutá (jinak null)
  function _evo(id) { return weaponLevels[id] === 4 ? CFG.EVOLUTIONS[id] : null; }

  function applyUpgrade(card) {
    if (card.type === 'evolution') { evolve(card.weaponId); return; }
    if (card.type === 'weapon') {
      if (equipped.includes(card.weaponId)) levelUp(card.weaponId);
      else unlockWeapon(card.weaponId);
      return;
    }
    switch (card.stat) {
      case 'damage':
        dmgBonus += card.value;
        _rebuildOrbits();
        break;
      case 'fireRate':
      case 'fireRateMult':
        fireRateMult = Math.max(0.25, fireRateMult * (1 + card.value));
        break;
      case 'orbitCount':
        orbitCount += card.value;
        _rebuildOrbits();
        break;
      case 'dualFire':
        dualFire = true;
        break;
      case 'sideGuns': sideGuns = true; break;
      case 'rearGun':  rearGun = true; break;
      case 'pierce':
        pierceCount += card.value;
        break;
      case 'burnProc':
        burnProcEnabled = true;
        break;
      case 'chainProc':
        chainProcChance = Math.min(chainProcChance + card.value, 1.0);
        break;
      case 'explodeProc':
        explodeProcRadius = Math.max(explodeProcRadius, card.value);
        break;
      case 'multishot': multi += card.value; _rebuildOrbits(); break;
      case 'ricochet':  bounces += card.value; break;
      case 'split':     split = true; break;
      case 'seeker':    seeker = true; break;
      case 'retaliate': retaliate = true; break;
      case 'shotSize':  sizeMult += card.value; sizeDmg += 0.25 * (card.k || 1); _rebuildOrbits(); break;
      case 'overdrive':
        dmgMult *= 1.5;
        _rebuildOrbits();
        break;
    }
  }

  function _getStat(id, key) {
    const base = CFG.WEAPONS[id][key];
    const lv   = weaponLevels[id] || 1;
    if (key === 'damage') {
      const warhead = (typeof Player !== 'undefined') ? Player.warheadBonus : 0;
      const flat    = base + dmgBonus + warhead + (lv >= 2 ? 2 : 0);
      return Math.round(flat * dmgMult * sizeDmg * (_evo(id)?.dmgMult || 1) * 10) / 10;
    }
    if (key === 'fireRate') {
      return Math.max(3, Math.round(base * (lv >= 3 ? 0.65 : 1) * fireRateMult * Heat.rate));
    }
    if (key === 'size') return base * sizeMult;
    if (key === 'range') return _evo(id)?.range || base;
    return base;
  }

  function _rebuildOrbits() {
    orbitBalls = [];
    if (!equipped.includes('orbit')) return;
    const evo = _evo('orbit');
    const rings = evo ? [{ r: 52, dir: 1 }, { r: 98, dir: -1 }] : [{ r: 50, dir: 1 }];
    for (const ring of rings) {
      const N = orbitCount + multi;
      for (let i = 0; i < N; i++) {
        orbitBalls.push({
          angle: (i / N) * Math.PI * 2,
          radius: ring.r,
          speed: 0.04 * (evo ? 2 : 1) * ring.dir,
          size: _getStat('orbit', 'size'),
          color: CFG.WEAPONS.orbit.color,
          damage: _getStat('orbit', 'damage'),
        });
      }
    }
  }

  function update(px, py, enemies, W, H, frameCount, slowActive) {
    const slowMult = slowActive ? 0.5 : 1;

    aimed = _aim(px, py, Player.heading - Math.PI / 2, enemies, 0, 640).target;

    // Fire all equipped weapons — nonstop, žádný zásobník ani reload.
    // Každá zbraň má jen svůj fireRate cooldown (těžké zbraně = dlouhý = "nabíjení").
    for (const id of equipped) {
      const wCfg = CFG.WEAPONS[id];
      if (wCfg.pattern === 'orbit') continue;

      fireCooldowns[id] = (fireCooldowns[id] || 0);
      if (fireCooldowns[id] > 0) { fireCooldowns[id] -= slowMult; continue; }

      if (Drift.on && !Drift.firing) continue;   // v beztíži se střílí jen na povel, střela je zároveň motor
      fireCooldowns[id] = _getStat(id, 'fireRate');

      _fireWeapon(id, px, py, enemies, W, H);
    }

    // Orbit balls
    if (equipped.includes('orbit')) {
      orbitBalls.forEach(b => {
        b.angle += b.speed * slowMult;
        b.x = px + Math.cos(b.angle) * b.radius;
        b.y = py + Math.sin(b.angle) * b.radius;
      });

      // Orbit collision with enemies — per-enemy cooldown, jinak orbit tiká
      // pomalému tanku každý dotykový frame (60×dmg/s)
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (e.hp <= 0) continue;
        if (e._orbitHitFrame !== undefined && frameCount - e._orbitHitFrame < 12) continue;
        for (const b of orbitBalls) {
          if (Utils.dist(b.x, b.y, e.x, e.y) < b.size + e.size * 0.5) {
            e._orbitHitFrame = frameCount;
            _hurt(e, b.damage, 'orbit');
            Particles.spawn(e.x, e.y, CFG.WEAPONS.orbit.color, 6);
            Particles.spawnDebris(e.x, e.y, CFG.WEAPONS.orbit.color, 2);
            if (e.hp <= 0) {
              Particles.spawnExplosion(e.x, e.y, e.size || 20);
              if (typeof Audio !== 'undefined') Audio.sfx('explode', { x: e.x, size: e.size });
            } else if (typeof Audio !== 'undefined') {
              Audio.sfx('hit', { x: e.x });
            }
            break;
          }
        }
      }
    }

    if (muzzle.t > 0) muzzle.t--;
    // Move projectiles
    projectiles.forEach(proj => {
      if (proj.homing) {
        const target = _findNearest(proj.x, proj.y, enemies);
        if (target) {
          const angle = Utils.angleTo(proj.x, proj.y, target.x, target.y);
          proj.vx = Utils.moveToward(proj.vx, Math.cos(angle) * proj.speed, 0.4);
          proj.vy = Utils.moveToward(proj.vy, Math.sin(angle) * proj.speed, 0.4);
        }
      }
      if (proj.seek) {   // střela se stáčí k nejbližšímu před sebou, rychlost drží
        const v = Math.hypot(proj.vx, proj.vy), a = Math.atan2(proj.vy, proj.vx); let best = null, bd = 300;
        for (const e of enemies) { if (e.hp <= 0 || proj.hitSet?.has(e)) continue; const d = Math.hypot(e.x - proj.x, e.y - proj.y); if (d < bd && Math.abs(_turn(Math.atan2(e.y - proj.y, e.x - proj.x) - a)) < 0.9) { bd = d; best = e; } }
        if (best) { const q = a + Utils.clamp(_turn(Math.atan2(best.y - proj.y, best.x - proj.x) - a), -0.075, 0.075) * slowMult; proj.vx = Math.cos(q) * v; proj.vy = Math.sin(q) * v; }
      }
      if (proj.ttl !== undefined && (proj.ttl -= slowMult) <= 0) proj.dead = true;
      proj.x += proj.vx * slowMult;
      proj.y += proj.vy * slowMult;
    });

    // Ring expansion (with optional charge-up)
    projectiles.filter(p => p.ring).forEach(p => {
      if (p.followPlayer) { p.x = px; p.y = py; }
      if (p.chargeFrames > 0) {
        p.chargeFrames -= slowMult;
        // Pulse during charge — radius oscillates slightly
        p.chargePulse = (p.chargePulse || 0) + 0.25 * slowMult;
        if (p.chargeFrames <= 0) {
          p.followPlayer = false;
          p.expansionRate = 7.5;        // burst out fast
          if (typeof Audio !== 'undefined') Audio.sfx('emp');
        }
      } else {
        p.radius += (p.expansionRate || 5) * slowMult;
      }
    });

    // Projectile bounds
    projectiles = projectiles.filter(p =>
      p.x > -W * 0.1 - 40 && p.x < W * 1.1 + 40 && p.y > -H * 0.1 - 40 && p.y < H * 1.1 + 40 && !p.dead
    );

    // Projectile vs enemy collisions
    for (let pi = projectiles.length - 1; pi >= 0; pi--) {
      const proj = projectiles[pi];
      for (let ei = enemies.length - 1; ei >= 0; ei--) {
        const e = enemies[ei];
        // Mrtvé i už zasažené cíle přeskoč — jinak průraz spálí všechny průchody
        // na jednom nepříteli a mrtvoly pohlcují střely
        if (e.hp <= 0 || proj.hitSet?.has(e)) continue;
        if (proj.ring) {
          if (proj.chargeFrames > 0) continue; // no damage during charge-up
          // Ring: hit when projectile radius matches enemy distance (±8px)
          const d = Utils.dist(proj.x, proj.y, e.x, e.y);
          if (Math.abs(d - proj.radius) < 8) {
            proj.hitSet = proj.hitSet || new Set();
            proj.hitSet.add(e);
            _applyHit(proj, e, enemies);
          }
        } else {
          const hitDist = proj.size + e.size * 0.5;
          if (Utils.dist(proj.x, proj.y, e.x, e.y) < hitDist) {
            _applyHit(proj, e, enemies);
            // Pierce: projectile passes through if pierceLeft > 0
            if (proj.pierceLeft > 0) {
              proj.pierceLeft--;
              proj.hitSet = proj.hitSet || new Set();
              proj.hitSet.add(e);
            } else if (proj.bounces > 0 && _bounce(proj, e, enemies)) {
              break;
            } else {
              proj.dead = true;
              break;
            }
          }
        }
      }
    }

    // Remove dead ring projectiles when too large
    projectiles = projectiles.filter(p => !p.ring || p.radius < Math.max(W, H));

    // Beams (tesla/rail) — krátký fade-out
    beams.forEach(b => { b.ttl -= slowMult; });
    beams = beams.filter(b => b.ttl > 0);
  }

  const _turn = a => Math.atan2(Math.sin(a), Math.cos(a));
  // Odraz: střela změní směr k dalšímu nepříteli, kterého ještě netrefila
  function _bounce(proj, from, enemies) {
    proj.hitSet = proj.hitSet || new Set(); proj.hitSet.add(from);
    let best = null, bd = 380;
    for (const e of enemies) { if (e.hp <= 0 || proj.hitSet.has(e)) continue; const d = Math.hypot(e.x - proj.x, e.y - proj.y); if (d < bd) { bd = d; best = e; } }
    if (!best) return false;
    const v = Math.max(9, Math.hypot(proj.vx, proj.vy)), t = bd / v, a = Math.atan2(best.y + (best.vy || 0) * t - proj.y, best.x + (best.vx || 0) * t - proj.x);
    proj.vx = Math.cos(a) * v; proj.vy = Math.sin(a) * v; proj.homing = false; proj.bounces--; proj.damage = Math.max(1, proj.damage * 0.85);
    beams.push({ x1: from.x, y1: from.y, x2: proj.x + Math.cos(a) * 34, y2: proj.y + Math.sin(a) * 34, ttl: 6, maxTtl: 6, color: proj.color, rail: false });
    return true;
  }
  // Rozštěpení: dva střípky pokračují do vějíře, dál už se neštěpí
  function _split(proj, e) {
    if (projectiles.length > 240) return;
    const v = Math.max(8, Math.hypot(proj.vx, proj.vy) * 0.85), a = Math.atan2(proj.vy, proj.vx);
    [-0.55, 0.55].forEach(q => projectiles.push({ x: proj.x, y: proj.y, vx: Math.cos(a + q) * v, vy: Math.sin(a + q) * v, damage: Math.max(1, proj.damage * 0.45), size: Math.max(2, proj.size * 0.7), color: proj.color, weaponId: proj.weaponId, dead: false, shard: true, ttl: 34, hitSet: new Set([e]), pierceLeft: 0, burnProc: proj.burnProc, chainProc: 0, explodeProc: 0 }));
  }
  // Odveta: po zásahu vyletí z lodi kruh střel
  function revenge() {
    if (!retaliate) return;
    const dmg = _getStat('basic', 'damage') * 2, N = 24;
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, p = _addProj(Player.x + Math.cos(a) * 26, Player.y + Math.sin(a) * 26, Math.cos(a) * 11, Math.sin(a) * 11, dmg, 5 * sizeMult, '#f0953c', 'basic'); p.pierceLeft += 2; }
  }

  function _fireWeapon(id, px, py, enemies, W, H) {
    if (typeof Audio !== 'undefined') Audio.sfx('shoot');
    const wCfg = CFG.WEAPONS[id];
    const damage  = _getStat(id, 'damage');
    const speed   = _getStat(id, 'speed');
    const size    = _getStat(id, 'size');
    const isDual  = dualFire;
    const evo     = _evo(id);

    switch (wCfg.pattern) {
      case 'single': {
        // Laser jde tam, kam míří čumák. Do boků a dozadu až s kartou.
        const fwd = Player.heading - Math.PI / 2, n = (evo ? evo.bolts : 1) + (isDual ? 1 : 0) + multi;
        const volley = (dir, count, dmg) => {
          const { angle } = _aim(px, py, dir, enemies, speed);
          // Loď letí skoro jako střela, proto si střela bere její rychlost ve směru výstřelu
          const v = speed + Math.max(0, Player.vx * Math.cos(angle) + Player.vy * Math.sin(angle));
          const sx = -Math.sin(angle), sy = Math.cos(angle);
          for (let i = 0; i < count; i++) {
            const m = i - (count - 1) / 2, off = m * 11, fan = angle + (count > 2 ? m * 0.055 : 0);   // víc střel se lehce rozevře
            const proj = _addProj(px + sx * off + Math.cos(angle) * 24, py + sy * off + Math.sin(angle) * 24, Math.cos(fan) * v, Math.sin(fan) * v, dmg, size, wCfg.color, id);
            if (evo) proj.pierceLeft += evo.pierce;
          }
        };
        volley(fwd, n, damage);
        muzzle.t = 5; muzzle.a = fwd; muzzle.color = wCfg.color;
        if (sideGuns) { volley(fwd - Math.PI / 2, 1 + (multi >> 1), damage * 0.8); volley(fwd + Math.PI / 2, 1 + (multi >> 1), damage * 0.8); }
        if (rearGun) volley(fwd + Math.PI, 1 + (multi >> 1), damage);
        break;
      }
      case 'spread': {
        // SHOTGUN — 5 pellets in randomized cone, varied speed for stagger
        const base = _aim(px, py, Player.heading - Math.PI / 2, enemies, speed, 420).angle;
        const carry = Math.max(0, Player.vx * Math.cos(base) + Player.vy * Math.sin(base));
        const PELLETS    = (evo ? evo.pellets : 5) + multi * 2;
        const CONE_HALF  = evo ? 0.55 : 0.32;   // ~37° / ~63°
        for (let i = 0; i < PELLETS; i++) {
          // Spread pellets: 2 outer + 3 inner with jitter
          const t   = (i / (PELLETS - 1)) * 2 - 1; // -1 → +1
          const jitter = (Math.random() - 0.5) * 0.10;
          const a   = base + t * CONE_HALF + jitter;
          const sp  = speed * (0.85 + Math.random() * 0.30) + carry; // varied bullet speed
          const pellet = _addProj(px + Math.cos(a) * 24, py + Math.sin(a) * 24, Math.cos(a)*sp, Math.sin(a)*sp, damage, size, wCfg.color, id);
          if (evo) pellet.burnProc = true;
        }
        break;
      }
      case 'homing': {
        const target = _findNearest(px, py, enemies);
        if (!target) return;
        const n = (evo ? evo.missiles : 1) + multi;
        for (let i = 0; i < n; i++) {
          const angle = Utils.angleTo(px, py, target.x, target.y) + (i - (n - 1) / 2) * 0.6;
          const proj = _addProj(px, py, Math.cos(angle)*speed, Math.sin(angle)*speed, damage, size, wCfg.color, id);
          proj.homing = true;
          proj.speed  = speed;   // homing navigace čte proj.speed — bez něj NaN a raketa zmizí
          if (evo) proj.explodeProc = Math.max(proj.explodeProc, evo.aoe);
        }
        break;
      }
      case 'salvo': {
        // Dávka 4 mini-raket ve vějíři, všechny navádějí
        const N = (evo ? evo.count : 4) + multi;
        for (let i = 0; i < N; i++) {
          const a = Player.heading - Math.PI / 2 + (i - (N - 1) / 2) * (evo ? 0.30 : 0.38);
          const proj = _addProj(px, py, Math.cos(a) * speed, Math.sin(a) * speed, damage, size, wCfg.color, id);
          proj.homing = true;
          proj.speed  = speed;
        }
        break;
      }
      case 'tesla': {
        // Instantní výboj na nejbližšího v dosahu
        const range = _getStat(id, 'range');
        const hits  = enemies
          .filter(e => e.hp > 0 && Utils.dist(px, py, e.x, e.y) <= range)
          .sort((a, b) => Utils.dist(px, py, a.x, a.y) - Utils.dist(px, py, b.x, b.y))
          .slice(0, (evo ? evo.targets : 1) + multi);
        for (const target of hits) {
          _applyHit({ damage, color: wCfg.color, weaponId: id, dead: false, ..._procFields() }, target, enemies);
          beams.push({ x1: px, y1: py, x2: target.x, y2: target.y, ttl: 10, maxTtl: 10, color: wCfg.color, rail: false });
        }
        break;
      }
      case 'rail': {
        // Průrazný paprsek přes celou obrazovku — zasáhne vše na přímce
        const { angle } = _aim(px, py, Player.heading - Math.PI / 2, enemies, 0, 1400);
        const len = Math.max(W, H) * 1.5;
        const n   = (evo ? evo.beams : 1) + multi;
        for (let i = 0; i < n; i++) {
          const a   = angle + (i - (n - 1) / 2) * 0.35;
          const nx2 = Math.cos(a), ny2 = Math.sin(a);
          for (const e of enemies) {
            if (e.hp <= 0) continue;
            const dx = e.x - px, dy = e.y - py;
            const t = dx * nx2 + dy * ny2;
            if (t < 0) continue;                       // jen před hlavní
            const perp = Math.abs(dx * ny2 - dy * nx2);
            if (perp < e.size * 0.6 + 8) {
              _applyHit({ damage, color: wCfg.color, weaponId: id, dead: false, ..._procFields() }, e, enemies);
            }
          }
          beams.push({ x1: px, y1: py, x2: px + nx2 * len, y2: py + ny2 * len, ttl: 14, maxTtl: 14, color: wCfg.color, rail: true });
        }
        break;
      }
      case 'ring': {
        // Ring: short charge-up at player position, then explosive expand
        const n = (evo ? evo.waves : 1) + (multi + 1 >> 1);
        for (let i = 0; i < n; i++) {
          const proj = _addProj(px, py, 0, 0, damage, size, wCfg.color, id);
          proj.ring         = true;
          proj.radius       = 6;
          proj.chargeFrames = 22 + i * 16;  // ~0.37s wind-up, druhá vlna chvíli po první
          proj.followPlayer = true;         // sticks to player during charge
        }
        break;
      }
    }
  }

  // On-hit proc pole (pierce/burn/chain/aoe) — sdílí je projektily i instantní
  // zbraně (tesla, railgun), počítají se v okamžiku výstřelu
  function _procFields() {
    const synPierce = (typeof Synergies !== 'undefined' && Synergies.has('pierce')) ? 1 : 0;
    return {
      pierceLeft:   pierceCount + synPierce,
      burnProc:     burnProcEnabled || (typeof Synergies !== 'undefined' && Synergies.has('burn')),
      chainProc:    chainProcChance + ((typeof Synergies !== 'undefined' && Synergies.has('chain')) ? 1.0 : 0),
      explodeProc:  explodeProcRadius > 0 ? explodeProcRadius
                  : (typeof Synergies !== 'undefined' && Synergies.has('aoe')) ? 50 : 0,
    };
  }

  // Jediné místo, kde zbraně ubírají HP — sčítá statistiku poškození
  function _hurt(target, dmg, weaponId) {
    dmgDealt[weaponId] = (dmgDealt[weaponId] || 0) + Math.min(dmg, Math.max(0, target.hp));
    if (target.takeDmg) target.takeDmg(dmg); else target.hp -= dmg;
  }

  function _addProj(x, y, vx, vy, damage, size, color, weaponId) {
    const proj = {
      x, y, vx, vy, damage, size, color, weaponId, dead: false,
      ..._procFields(), bounces, seek: seeker && (weaponId === 'basic' || weaponId === 'spread'),
    };
    projectiles.push(proj);
    return proj;
  }

  // ── Hit application — crit + on-hit effects ───────────────────────────────
  // proj: projectile object, target: enemy hit, allEnemies: full enemy array
  function _applyHit(proj, target, allEnemies) {
    // ── Crit roll ──
    const critChance = (typeof Player !== 'undefined') ? Player.critChance : 0.05;
    const critMult   = (typeof Synergies !== 'undefined' && Synergies.has('supercrit')) ? 3 : 2;
    const isCrit     = Math.random() < critChance;
    const finalDmg   = isCrit ? Math.round(proj.damage * critMult) : proj.damage;

    if (proj.vx || proj.vy) { target.hx = proj.vx; target.hy = proj.vy; }   // odkud přišla rána, tam se rozletí
    _hurt(target, finalDmg, proj.weaponId);
    if (split && !proj.shard && !proj.ring && (proj.vx || proj.vy)) _split(proj, target);

    // ── Audio + FX feedback ──
    const isBoss = target.isBoss === true;
    if (isBoss) {
      // Boss hit handled in Boss.takeDamage — skip generic hit sfx
    } else if (isCrit) {
      if (typeof Audio !== 'undefined') Audio.sfx('crit', { x: target.x });
      if (typeof Fx !== 'undefined') Fx.critFlash = Math.max(Fx.critFlash, 0.55);
    } else {
      if (typeof Audio !== 'undefined') Audio.sfx('hit', { x: target.x });
    }

    // Crit visual — brighter burst
    if (isBoss) {   // na bossovi jen jiskra v místě zásahu, ať je vidět, co dělá
      Particles.spawn(proj.x || target.x, proj.y || target.y, proj.color, 3);
    } else if (isCrit) {
      Particles.spawn(target.x, target.y, '#f0c24a', 14);
      Particles.spawnDebris(target.x, target.y, '#f0c24a', 4);
    } else {
      Particles.spawn(target.x, target.y, proj.color, 8);
      Particles.spawnDebris(target.x, target.y, proj.color, 3);
    }
    if (!isBoss || isCrit) {
      Particles.spawnDamageNumber(target.x + (isBoss ? (Math.random() - 0.5) * target.size * 2 : 0), target.y - (isBoss ? target.size : 0), finalDmg, isCrit);
    }
    if (target.hp <= 0) {
      Particles.spawnExplosion(target.x, target.y, target.size || 20);
      if (!isBoss && typeof Audio !== 'undefined') Audio.sfx('explode', { x: target.x, size: target.size });
    }

    // ── Burn DoT — mark enemy for burn ──
    if (proj.burnProc && target.hp > 0) {
      target.burnTimer = Math.max(target.burnTimer || 0, 90); // 1.5s at 60fps
      target.burnDps   = 0.05;  // dmg za frame → ~4.5 dmg za 1.5s (0.3 zabíjelo vše)
    }

    // ── AoE explosion ──
    if (proj.explodeProc > 0) {
      const aoeR = proj.explodeProc;
      if (!isBoss) Particles.spawnExplosion(target.x, target.y, aoeR * 0.7);
      for (const other of allEnemies) {
        if (other === target || other.hp <= 0) continue;
        if (Utils.dist(target.x, target.y, other.x, other.y) < aoeR) {
          const aoeDmg = Math.max(1, Math.round(finalDmg * 0.5));
          _hurt(other, aoeDmg, proj.weaponId);
          Particles.spawn(other.x, other.y, '#f0953c', 6);
          if (other.hp <= 0) Particles.spawnExplosion(other.x, other.y, other.size || 20);
        }
      }
    }

    // ── Chain effect — bounce to 2 nearby enemies ──
    if (proj.chainProc > 0) {
      // thunderCrit: chain shots use 2× crit chance
      const effectiveChance = (typeof Synergies !== 'undefined' && Synergies.has('thunderCrit'))
        ? Math.min(proj.chainProc * 2, 1)
        : proj.chainProc;
      // Cap at 1.0 so synergy 'chain' (which sets chainProc=1) always fires
      if (Math.random() < Math.min(effectiveChance, 1.0)) {
        const nearby = allEnemies
          .filter(e => e !== target && e.hp > 0
                    && Utils.dist(target.x, target.y, e.x, e.y) < 200)
          .sort((a, b) => Utils.dist(target.x, target.y, a.x, a.y)
                        - Utils.dist(target.x, target.y, b.x, b.y))
          .slice(0, 2);
        nearby.forEach(chainTarget => {
          const chainDmg = Math.max(1, Math.round(finalDmg * 0.5));
          _hurt(chainTarget, chainDmg, proj.weaponId);
          Particles.spawn(chainTarget.x, chainTarget.y, '#6db7d8', 8);
          // Visual arc between hit point and chain target
          const mx = (target.x + chainTarget.x) / 2;
          const my = (target.y + chainTarget.y) / 2;
          Particles.spawn(mx, my, '#6db7d8', 4);
          if (chainTarget.hp <= 0) {
            Particles.spawnExplosion(chainTarget.x, chainTarget.y, chainTarget.size || 20);
          }
        });
      }
    }
  }

  // Míření čumákem s malou pomocí: cíl do ±17° od směru si střela dorovná
  // a počítá s jeho pohybem. Dál už musí loď natočit hráč.
  function _aim(px, py, dir, enemies, speed, range = 640) {
    let best = null, score = Infinity;
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      const dx = e.x - px, dy = e.y - py, d = Math.hypot(dx, dy);
      if (d > range + (e.size || 0)) continue;
      const lead = speed ? d / speed : 0, a = Math.atan2(dy + (e.vy || 0) * lead, dx + (e.vx || 0) * lead);
      const off = Math.abs(Math.atan2(Math.sin(a - dir), Math.cos(a - dir)));
      if (off > (Player.aiming ? 0.1 : 0.3) + Math.atan2((e.size || 0) * 0.7, d)) continue;
      const sc = off * 500 + d;
      if (sc < score) { score = sc; best = { target: e, angle: a }; }
    }
    return best || { target: null, angle: dir };
  }

  function shift(dx, dy) {
    projectiles.forEach(p => { p.x -= dx; p.y -= dy; });
    beams.forEach(b => { b.x1 -= dx; b.x2 -= dx; b.y1 -= dy; b.y2 -= dy; });
    orbitBalls.forEach(b => { if (b.x !== undefined) { b.x -= dx; b.y -= dy; } });
  }

  function _findNearest(x, y, enemies) {
    let best = null, bestDist = Infinity;
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      const d = Utils.dist(x, y, e.x, e.y);
      if (d < bestDist) { bestDist = d; best = e; }
    }
    return best;
  }

  function draw(ctx) {
    // Beams — tesla (klikatý blesk) / railgun (rovný paprsek)
    beams.forEach(b => {
      const a = b.ttl / b.maxTtl;
      ctx.save();
      if (b.rail) {
        // Railgun: tlustý glow + bílé jádro
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a * 0.55;
        ctx.lineWidth   = 9;
        ctx.shadowColor = b.color;
        ctx.shadowBlur  = 22;
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = a;
        ctx.lineWidth   = 2.5;
        ctx.shadowBlur  = 8;
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      } else {
        // Tesla: klikatá čára, každý frame jiný tvar (flicker)
        const segs = 5;
        const dx = b.x2 - b.x1, dy = b.y2 - b.y1;
        const px2 = -dy, py2 = dx;
        const plen = Math.hypot(px2, py2) || 1;
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a;
        ctx.lineWidth   = 2;
        ctx.shadowColor = b.color;
        ctx.shadowBlur  = 12;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        for (let i = 1; i < segs; i++) {
          const t = i / segs;
          const off = (Math.random() - 0.5) * 18;
          ctx.lineTo(b.x1 + dx * t + (px2 / plen) * off, b.y1 + dy * t + (py2 / plen) * off);
        }
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      }
      ctx.restore();
    });

    // Orbit balls
    orbitBalls.forEach(b => {
      if (b.x === undefined) return;
      ctx.globalAlpha = 0.6;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 6;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    });

    // Záblesk u hlavně
    if (muzzle.t > 0) {
      const k = muzzle.t / 5, mx = Player.x + Math.cos(muzzle.a) * 34, my = Player.y + Math.sin(muzzle.a) * 34;
      Glow.draw(ctx, mx, my, 30 * k + 8, muzzle.color, 0.7 * k);
      Glow.draw(ctx, mx, my, 13 * k + 3, '#f4fdff', 0.8 * k);
    }

    // Projectiles — při husté palbě tenčí a slabší, ať nezakryjí cizí střely
    const busy = Utils.clamp((projectiles.length - 14) / 50, 0, 1), thin = 1 - busy * 0.35, dim = 0.92 - busy * 0.34;
    projectiles.forEach(proj => {
      if (proj.ring) {
        if (proj.chargeFrames > 0) {
          // Nabíjení: tenký kruh se stahuje kolem lodi, přes ni se nic nekreslí
          const t = Utils.clamp(1 - proj.chargeFrames / 22, 0, 1);
          ctx.strokeStyle = proj.color + Math.floor(40 + t * 110).toString(16).padStart(2, '0');
          ctx.lineWidth   = 2;
          ctx.beginPath(); ctx.arc(proj.x, proj.y, 74 - t * 22, 0, Math.PI * 2); ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Vlna slábne, jak se rozbíhá, ať nezakryje celou obrazovku
          ctx.save(); ctx.globalAlpha = Utils.clamp(0.75 - proj.radius / 520, 0.1, 0.7);
          ctx.strokeStyle = proj.color + 'cc';
          ctx.lineWidth   = 3;
          ctx.shadowColor = proj.color;
          ctx.shadowBlur  = 16;
          ctx.beginPath(); ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2); ctx.stroke();
          // Inner trail ring
          ctx.strokeStyle = proj.color + '44';
          ctx.lineWidth   = 2;
          ctx.beginPath(); ctx.arc(proj.x, proj.y, Math.max(1, proj.radius - 6), 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
      } else {
        // Plný náboj: tmavý obrys, barevné tělo, světlé jádro a za ním krátká stopa.
        // Každá zbraň má kromě barvy i tvar: laser je dlouhý, brok kulatý, raketa šipka s ohonem
        const speed = Math.hypot(proj.vx, proj.vy) || 1;
        const nx    = proj.vx / speed, ny = proj.vy / speed;
        const pellet = proj.weaponId === 'spread', rocket = proj.homing;
        const w   = (rocket ? 7 : pellet ? 6.5 + proj.size : 6 + proj.size) * thin;   // tloušťka těla
        const len = rocket ? 6 : pellet ? 5 : 15 + proj.size * 2;        // délka těla
        const seg = (from, to, col, lw) => {
          ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
          ctx.moveTo(proj.x - nx * from, proj.y - ny * from); ctx.lineTo(proj.x - nx * to, proj.y - ny * to); ctx.stroke();
        };

        // Těsně u lodi jsou vlastní střely slabé, ať nezakryjí její tvar
        const near = Utils.clamp((Utils.dist(proj.x, proj.y, Player.x, Player.y) - 30) / 60, 0.25, 1);
        ctx.globalAlpha = dim * near;
        ctx.lineCap     = 'round';
        const tail = len + speed * (rocket ? 3.4 : 1.6);
        seg(tail, len * 0.5, proj.color + '2e', w * 1.1);
        seg(len + (tail - len) * 0.5, len * 0.5, proj.color + '5c', w * 0.8);
        Glow.draw(ctx, proj.x - nx * len * 0.4, proj.y - ny * len * 0.4, w * 3.4, proj.color, 0.75 * near);
        if (rocket) {
          const L = 15 * thin, B = 8 * thin;
          ctx.beginPath(); ctx.moveTo(proj.x + nx * L, proj.y + ny * L);
          ctx.lineTo(proj.x - nx * L * 0.8 - ny * B, proj.y - ny * L * 0.8 + nx * B);
          ctx.lineTo(proj.x - nx * L * 0.35, proj.y - ny * L * 0.35);
          ctx.lineTo(proj.x - nx * L * 0.8 + ny * B, proj.y - ny * L * 0.8 - nx * B); ctx.closePath();
          ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(5,12,16,0.85)'; ctx.lineWidth = 5; ctx.stroke();
          ctx.fillStyle = proj.color; ctx.fill();
          seg(L * 0.2, -L * 0.45, '#f4fdff', w * 0.4);
        } else {
          seg(len, 0, 'rgba(5,12,16,0.8)', w + 4.5);
          seg(len, 0, proj.color, w);
          seg(len * 0.55, 0, '#f4fdff', w * 0.5);
        }

        ctx.lineCap = 'butt';
        ctx.globalAlpha = 1;
      }
    });
  }

  // Cooldown lišty těžkých zbraní (railgun/salva/prsten) = jejich "nabíjení".
  // Základní zbraně střílejí nonstop, ty se tu nezobrazují.
  const HEAVY = Object.fromEntries(['rail', 'salvo', 'ring'].map(id => [id, CFG.WEAPONS[id].color]));

  function drawMagHUD(ctx, W, H, frameCount) {
    const heavies = equipped.filter(id => HEAVY[id]);
    if (heavies.length === 0) return;

    const barW = 86, barH = 5, gap = 10;
    const totalW = heavies.length * barW + (heavies.length - 1) * gap;
    let x = W / 2 - totalW / 2;
    const y = H - 104;   // pod lištou je ukazatel žáru

    heavies.forEach(id => {
      const baseRate = _getStat(id, 'fireRate');
      const cd  = fireCooldowns[id] || 0;
      const pct = baseRate > 0 ? 1 - cd / baseRate : 1;   // 1 = připraveno
      const col = HEAVY[id];
      const ready = cd <= 0;

      ctx.font      = `700 12px ${Utils.WORD}`;
      ctx.fillStyle = ready ? '#efe6d6' : 'rgba(239,230,214,0.5)';
      ctx.textAlign = 'center';
      ctx.fillText((CFG.WEAPONS[id]?.name || id).split(' ')[0], x + barW / 2, y - 5);

      ctx.fillStyle = '#2e3238';
      ctx.fillRect(x, y, barW, barH);
      ctx.fillStyle = col;
      if (ready) { ctx.shadowColor = col; ctx.shadowBlur = 8; }
      ctx.fillRect(x, y, barW * Math.min(1, pct), barH);
      ctx.shadowBlur = 0;

      x += barW + gap;
    });
  }

  function clearProjectiles() { projectiles = []; }

  return {
    reset, unlockWeapon, applyUpgrade, update, draw, drawMagHUD, clearProjectiles, revenge,
    shift, get aimed() { return aimed; },
    get equipped()   { return equipped; },
    get levels()     { return weaponLevels; },
    get dualFire()   { return dualFire; },
    get dmgDealt()   { return dmgDealt; },
    getStat: _getStat,
    isEvolved(id)    { return weaponLevels[id] === 4; },
    get orbitBalls() { return orbitBalls; },
    get projectiles() { return projectiles; }, get beams() { return beams; },
    get fireRateMult() { return fireRateMult; },
  };
})();
