// ─── VOID RUNNER — PLAYER ───────────────────────────────────────────────────

const Player = (() => {
  const p = CFG.PLAYER;
  let x, y, vx, vy, invincible, trail;
  let aiming = false;   // míří hráč sám (myš, pravá páčka)?
  let dash = { t: 0, x: 0, y: 0, n: 0, cd: 0 }, ghosts = [];   // t = zbývající snímky výpadu, n = nabití
  let heading = 0;   // kam míří čumák: 0 = nahoru, po směru hodin

  // Persistent stats (carried between rounds via upgrades)
  let stats = {
    speed: p.SPEED,
    lives: 3,
    maxLives: 3,
    scoreMult: 1,
    permMagnet: false,
    dualFire: false,
    critChance: 0.05,   // 5% base crit chance, grows with crit_module cards
  };

  function reset(W, H) {
    x = W / 2;
    y = H * 0.5;
    vx = 0; vy = 0; heading = 0;
    invincible = p.INVINCIBLE_START;
    trail = []; ghosts = []; loopT = 0;
    dash = { t: 0, x: 0, y: 0, n: dashMax(), cd: 0 };
  }

  const dashCfg = () => CFG.DASH[stats.ship] || CFG.DASH.fighter;
  const dashMax = () => dashCfg().n + (stats.dashMax || 0);
  const dashCd  = () => dashCfg().cd * (stats.dashCd || 1);
  // Výpad po směru letu, vestoje po směru čumáku
  function startDash(move) {
    if (dash.t > 0 || dash.n < 1) return false;
    const m = Math.hypot(move.x, move.y);
    dash.x = m > 0.2 ? move.x / m : Math.sin(heading); dash.y = m > 0.2 ? move.y / m : -Math.cos(heading);
    dash.n--; dash.t = CFG.DASH.FRAMES; dash.ago = 0;
    invincible = Math.max(invincible, CFG.DASH.FRAMES + CFG.DASH.SAFE);
    return true;
  }

  // Druhý rychlý stisk: přemet a výpad do protisměru, nabití už nestojí
  let loopT = 0;
  function flipDash() {
    if (!(dash.ago < CFG.DASH.FLIP)) return false;
    dash.ago = 99; dash.x = -dash.x; dash.y = -dash.y; dash.t = CFG.DASH.FRAMES + 5; loopT = CFG.DASH.LOOP; invincible = Math.max(invincible, CFG.DASH.LOOP); return true;
  }

  // Ship visual config — matches onboarding definitions
  const SHIP_CFG = {
    scout:   { color: '#5cd6c0', sw: 1.0,  sh: 1.15, noseH: 1.15 },
    fighter: { color: '#4aaee6', sw: 1.0,  sh: 1.0,  noseH: 1.0  },
    tank:    { color: '#7fdcae', sw: 1.25, sh: 0.85, noseH: 0.75  },
  };

  function applyHangarBonus(id, level) {
    switch (id) {
      case 'hull':      if (!stats.single) { stats.lives  += level; stats.maxLives += level; } break;
      case 'engine':    stats.speed  *= Math.pow(1.09, level); break;
      case 'armor':     stats.armorMax = stats.armor = level; break;
      case 'scavenger': stats.scavengerLevel = level; break;
      case 'warhead':   stats.warheadBonus   = level; break;
    }
  }

  function resetStats() {
    // Base stats
    stats = { speed: p.SPEED, lives: 3, scoreMult: 1, permMagnet: false, dualFire: false, ship: 'fighter',
              scavengerLevel: 0, warheadBonus: 0, critChance: 0.05, pickupRange: CFG.XP.PICKUP_RANGE,
              armor: 0, armorMax: 0, armorT: 0, dashMax: 0, dashCd: 1, dashHit: 0, nano: 0, nanoT: 0 };

    // Apply ship selection from onboarding
    const vr = Utils.loadJSON('vr_player', {});
    stats.ship = vr.ship || 'fighter';
    if (vr.ship === 'scout')   { stats.speed *= 1.35; stats.lives = 4; }
    if (vr.ship === 'fighter') { stats.speed *= 1.0;  stats.lives = 4; }
    if (vr.ship === 'tank')    { stats.speed *= 0.75; stats.lives = 6; }

    // Telefon: úzká plocha odpouští míň, proto jeden život navíc
    if (window.innerWidth < 560) stats.lives += 1;

    // Apply mode
    stats.single = vr.mode === 'hardcore'; if (stats.single) stats.lives = 1;   // jeden život a nic ho nepřidá

    stats.maxLives = stats.lives;
  }

  function applyUpgrade(card) {
    switch (card.stat) {
      case 'pickupRange': stats.pickupRange *= (1 + card.value); break;
      case 'shipSpeed':  stats.speed    *= (1 + card.value); break;
      case 'lives': { const v = Voyage.on ? Utils.clamp(CFG.VOYAGE.LIVES - stats.maxLives, 0, card.value) : card.value; stats.lives += v; stats.maxLives += v; break; }   // v letu bez konce je strop
      case 'armor':      stats.armorMax += card.value; stats.armor += card.value; break;
      case 'dashCd':     stats.dashCd *= 1 - card.value; break;
      case 'dashMax':    stats.dashMax += card.value; dash.n += card.value; break;
      case 'nano':       stats.nano += card.value; break;
      case 'dashHit':    stats.dashHit = card.value; break;
      case 'repair':     stats.lives = Math.max(stats.lives, stats.maxLives); break;
      case 'scoreMult':  stats.scoreMult += card.value; break;
      case 'permMagnet': stats.permMagnet = true; break;
      case 'dualFire':   stats.dualFire  = true; break;
      case 'overdrive':  stats.speed *= 1.2; break;
      case 'critChance': stats.critChance = Math.min((stats.critChance || 0.05) + card.value, 0.80); break;
    }
  }

  // Pancéřová deska zachytí zásah místo života; desky se obnovují po jedné
  // Nanoopravy: jednou za čas život zpět. Vrací true, když právě opravily
  function repairTick() {
    if (!stats.nano || stats.lives >= stats.maxLives) return false;
    if (++stats.nanoT < [0, 75, 55, 40][stats.nano] * 60) return false;
    stats.nanoT = 0; stats.lives++; return true;
  }

  function mendArmor() { if (stats.armor >= stats.armorMax) return false; stats.armor = stats.armorMax; return true; }

  function absorbHit() {
    if (stats.armor < 1) return false;
    stats.armor -= 1;
    return true;
  }

  function update(W, H, moveVec, activePU, aim) {
    const speedMult = activePU.speed > 0 ? 1.5 : 1;
    // Target-velocity model: cílová rychlost = vstup × max, k ní se velocity
    // plynule blíží podle RESPONSE. Svižný rozjezd i dojezd, žádné klouzání.
    const maxV = stats.speed * speedMult;
    const desiredVx = moveVec.x * maxV;
    const desiredVy = moveVec.y * maxV;
    if (Drift.on) {   // bez motorů: jen setrvačnost, rychlost nad strop (úskok) se zklidní
      const D = CFG.DRIFT, v = Math.hypot(vx, vy), k = v > D.MAX ? (D.MAX + (v - D.MAX) * 0.9) / v : D.DRAG; vx *= k; vy *= k;
    } else {
    vx += (desiredVx - vx) * p.RESPONSE;
    vy += (desiredVy - vy) * p.RESPONSE;
    // Dorovnání drobných zbytků, ať loď úplně zastaví (ne mikro-drift)
    if (moveVec.x === 0 && Math.abs(vx) < 0.05) vx = 0;
    if (moveVec.y === 0 && Math.abs(vy) < 0.05) vy = 0;
    }

    dash.ago = (dash.ago ?? 99) + 1; if (loopT > 0) loopT--;
    if (dash.t > 0) {
      dash.t--;
      const v = dashCfg().v; vx = dash.x * v; vy = dash.y * v;
      if (dash.t % 2 === 0) ghosts.push({ x, y, h: heading, life: 1 });
    } else if (dash.n < dashMax()) { if (++dash.cd >= dashCd()) { dash.n++; dash.cd = 0; } } else dash.cd = 0;
    ghosts.forEach(g => g.life -= 0.055); ghosts = ghosts.filter(g => g.life > 0);

    x += vx;
    y += vy;

    // Vesmír nemá okraj: loď letí kam chce, svět se pod ní posouvá (viz _followShip v game.js)
    // Čumák: za myší nebo pravou páčkou, jinak po směru letu
    aiming = !!aim;
    const look = aim || (loopT > 0 && dash.t > 0 ? dash : null) || (Math.hypot(moveVec.x, moveVec.y) > 0.2 ? moveVec : null);
    if (look) {
      let d = Math.atan2(look.y, look.x) + Math.PI / 2 - heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      heading += aim ? Utils.clamp(d * 0.34, -0.3, 0.3) : Utils.clamp(d * 0.24, -0.2, 0.2);
    }

    if (invincible > 0) invincible--;
    if (stats.armor < stats.armorMax) {
      if (++stats.armorT >= p.ARMOR_REGEN) { stats.armor++; stats.armorT = 0; }
    } else stats.armorT = 0;

    // Trail
    const trailColor = activePU.speed > 0 ? '#7fcf9a'
                     : activePU.shield > 0 ? '#4aa6c9'
                     : '#5cd6c0';
    trail.push({ x, y, life: 1, color: trailColor });
    const maxLen = activePU.speed > 0 ? p.TRAIL_LEN_BOOST : p.TRAIL_LEN;
    if (trail.length > maxLen) trail.shift();
    trail.forEach(t => t.life -= 0.05);
  }

  function _drawEngines(ctx, px, py, shipColor, isBoosting, frameCount, pw, ph) {
    const ports = [
      { ox: 0,           oy: ph * 0.55, w: 9  },
      { ox: -pw * 0.42,  oy: ph * 0.42, w: 6  },
      { ox:  pw * 0.42,  oy: ph * 0.42, w: 6  },
      { ox: -pw * 0.78,  oy: ph * 0.35, w: 4  },
      { ox:  pw * 0.78,  oy: ph * 0.35, w: 4  },
    ];
    ports.forEach((port, i) => {
      const base    = isBoosting ? 20 + Math.random() * 28 : 10 + Math.random() * 14;
      const fl      = base * (i === 0 ? 1 : i <= 2 ? 0.7 : 0.45);
      const flicker = 0.5 + Math.random() * 0.5;
      const grad    = ctx.createLinearGradient(px+port.ox, py+port.oy, px+port.ox, py+port.oy+fl);
      if (isBoosting) {
        grad.addColorStop(0, `rgba(80,255,180,${0.95*flicker})`);
        grad.addColorStop(0.35, `rgba(0,200,255,${0.5*flicker})`);
        grad.addColorStop(1, 'rgba(0,60,200,0)');
      } else {
        grad.addColorStop(0, `rgba(0,240,200,${0.75*flicker})`);
        grad.addColorStop(0.5, `rgba(0,140,255,${0.3*flicker})`);
        grad.addColorStop(1, 'rgba(0,40,180,0)');
      }
      ctx.fillStyle   = grad;
      ctx.shadowColor = isBoosting ? '#7fcf9a' : '#5cd6c0';
      ctx.shadowBlur  = isBoosting ? 24 : 14;
      ctx.beginPath();
      ctx.moveTo(px+port.ox - port.w, py+port.oy);
      ctx.lineTo(px+port.ox,          py+port.oy + fl);
      ctx.lineTo(px+port.ox + port.w, py+port.oy);
      ctx.closePath();
      ctx.fill();
    });
    ctx.shadowBlur = 0;
  }

  function draw(ctx, frameCount, activePU) {
    if (GFX.on) return;   // loď, plameny i štít kreslí 3D vrstva
    const cfg       = SHIP_CFG[stats.ship] || SHIP_CFG.fighter;
    const baseColor = cfg.color;
    const shipColor = activePU.speed  > 0 ? '#7fcf9a'
                    : activePU.shield > 0 ? '#4aa6c9'
                    : baseColor;
    const pw = p.W * cfg.sw;
    const ph = p.H * cfg.sh;

    // ── Trail ──
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      if (t.life <= 0) continue;
      const frac = i / trail.length;
      ctx.globalAlpha = t.life * frac * 0.5;
      ctx.fillStyle   = t.color || shipColor;
      ctx.shadowColor = t.color || shipColor;
      ctx.shadowBlur  = 8;
      const s = (3 + frac * 4) * t.life;
      ctx.beginPath();
      ctx.arc(t.x, t.y, s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur  = 0;

    const blink = invincible > 0 && Math.floor(invincible / 4) % 2;
    if (blink) return;

    const isBoosting = activePU.speed > 0;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(heading); ctx.translate(-x, -y);

    _drawEngines(ctx, x, y, shipColor, isBoosting, frameCount, pw, ph);

    ctx.save();
    ctx.translate(x, y);

    // ── Outer glow halo ──
    const haloGrad = ctx.createRadialGradient(0, 0, pw * 0.3, 0, 0, pw * 2.2);
    haloGrad.addColorStop(0, shipColor + '22');
    haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath(); ctx.arc(0, 0, pw * 2.2, 0, Math.PI * 2); ctx.fill();

    ctx.shadowColor = shipColor;
    ctx.shadowBlur  = 22;

    // ── Outer wing panels ──
    ctx.fillStyle = '#b9b3a4';
    ctx.strokeStyle = shipColor + '88';
    ctx.lineWidth = 1;
    // Left outer wing
    ctx.beginPath();
    ctx.moveTo(-pw * 0.55,  ph * 0.08);
    ctx.lineTo(-pw * 1.35,  ph * 0.42);
    ctx.lineTo(-pw * 1.1,   ph * 0.62);
    ctx.lineTo(-pw * 0.55,  ph * 0.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Right outer wing
    ctx.beginPath();
    ctx.moveTo( pw * 0.55,  ph * 0.08);
    ctx.lineTo( pw * 1.35,  ph * 0.42);
    ctx.lineTo( pw * 1.1,   ph * 0.62);
    ctx.lineTo( pw * 0.55,  ph * 0.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // ── Main hull body ──
    ctx.fillStyle = '#d8d1c1';
    ctx.strokeStyle = shipColor;
    ctx.lineWidth = 1.5;
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.moveTo(0,             -ph * cfg.noseH); // nose
    ctx.lineTo(-pw * 0.28,   -ph * 0.4);
    ctx.lineTo(-pw * 0.55,    ph * 0.08);
    ctx.lineTo(-pw * 0.72,    ph * 0.48);
    ctx.lineTo(-pw * 0.42,    ph * 0.58);
    ctx.lineTo(-pw * 0.18,    ph * 0.48);
    ctx.lineTo(0,              ph * 0.58);
    ctx.lineTo( pw * 0.18,    ph * 0.48);
    ctx.lineTo( pw * 0.42,    ph * 0.58);
    ctx.lineTo( pw * 0.72,    ph * 0.48);
    ctx.lineTo( pw * 0.55,    ph * 0.08);
    ctx.lineTo( pw * 0.28,   -ph * 0.4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // ── Center fuselage stripe ──
    ctx.fillStyle = shipColor + '33';
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(0,            -ph * 0.75);
    ctx.lineTo(-pw * 0.22,   ph * 0.05);
    ctx.lineTo(-pw * 0.12,   ph * 0.35);
    ctx.lineTo(0,             ph * 0.45);
    ctx.lineTo( pw * 0.12,   ph * 0.35);
    ctx.lineTo( pw * 0.22,   ph * 0.05);
    ctx.closePath();
    ctx.fill();

    // ── Engine pods ──
    ctx.fillStyle = '#efe6d6';
    ctx.strokeStyle = shipColor + 'aa';
    ctx.lineWidth = 1;
    // Left pod
    ctx.beginPath();
    ctx.ellipse(-pw * 0.6, ph * 0.3, pw * 0.18, ph * 0.22, 0.2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Right pod
    ctx.beginPath();
    ctx.ellipse( pw * 0.6, ph * 0.3, pw * 0.18, ph * 0.22, -0.2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // ── Cockpit ──
    ctx.fillStyle = '#020810';
    ctx.strokeStyle = shipColor + 'cc';
    ctx.lineWidth = 1;
    ctx.shadowColor = shipColor;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0,            -ph * 0.72 * cfg.noseH);
    ctx.lineTo(-pw * 0.2,   -ph * 0.18);
    ctx.lineTo(0,             ph * 0.05);
    ctx.lineTo( pw * 0.2,   -ph * 0.18);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Cockpit glow
    ctx.shadowColor = shipColor;
    ctx.shadowBlur  = 16;
    ctx.fillStyle   = shipColor + 'cc';
    ctx.beginPath();
    ctx.arc(0, -ph * 0.3, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // ── Accent lines on wings ──
    ctx.shadowBlur  = 0;
    ctx.strokeStyle = shipColor + '55';
    ctx.lineWidth   = 1;
    [-1, 1].forEach(side => {
      ctx.beginPath();
      ctx.moveTo(side * pw * 0.3,  -ph * 0.15);
      ctx.lineTo(side * pw * 0.65,  ph * 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * pw * 0.42,  ph * 0.1);
      ctx.lineTo(side * pw * 0.95,  ph * 0.5);
      ctx.stroke();
    });

    // ── Wing-tip lights ──
    const blinkLight = Math.floor(frameCount / 18) % 2;
    ctx.shadowBlur = 12;
    ctx.fillStyle  = blinkLight ? '#e2604c' : '#e2604c55';
    ctx.beginPath(); ctx.arc(-pw * 1.3, ph * 0.44, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle  = blinkLight ? '#44ff88' : '#33ff5533';
    ctx.beginPath(); ctx.arc( pw * 1.3, ph * 0.44, 2.8, 0, Math.PI * 2); ctx.fill();

    ctx.shadowBlur = 0;
    ctx.restore();
    ctx.restore();

    // Shield bubble and magnet handled below
    // (engines already drawn before hull)
    if (activePU.shield > 0) {
      const shieldPulse = 0.6 + 0.4 * Math.sin(frameCount * 0.08);
      const shieldAlpha = activePU.shield < 120 ? (activePU.shield / 120) * 0.3 : 0.3;
      ctx.strokeStyle = `rgba(0, 170, 255, ${shieldAlpha * shieldPulse + 0.1})`;
      ctx.lineWidth = 2;
      ctx.shadowColor = '#4aa6c9';
      ctx.shadowBlur = 15;
      ctx.beginPath();
      ctx.arc(x, y, 32 + shieldPulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Magnet field indicator
    const showMagnet = activePU.magnet > 0 || stats.permMagnet;
    if (showMagnet) {
      const mPulse = 0.4 + 0.6 * Math.abs(Math.sin(frameCount * 0.04));
      ctx.strokeStyle = `rgba(255, 136, 0, ${0.08 * mPulse})`;
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(x, y, 300, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawLivesHUD(ctx, W) {
    const sz     = 24;           // heart font size
    const gap    = sz * 1.1;     // spacing between hearts
    const max    = Math.max(stats.maxLives || 3, stats.lives);
    const totalW = (max - 1) * gap;
    const startX = W / 2 - totalW / 2;
    const y      = 72;           // below compact top row
    for (let i = 0; i < max; i++) {
      const filled = i < stats.lives;
      const fading = filled && i === 0 && invincible > 0;
      ctx.globalAlpha = fading ? 0.25 : filled ? 1 : 0.30;
      ctx.fillStyle   = filled ? '#e2604c' : '#552233';
      ctx.shadowColor = '#ff2244';
      ctx.shadowBlur  = filled && !fading ? 14 : 0;
      ctx.font        = `${sz}px sans-serif`;
      ctx.textAlign   = 'center';
      ctx.fillText(filled ? '♥' : '♡', startX + i * gap, y);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur  = 0;
  }

  // Beztíže: strčení do lodi (place = jen posunout) a přetočení spolu se světem
  function push(dx, dy, place) { if (place) { x += dx; y += dy; } else { vx += dx; vy += dy; } }
  // Otočka v beztíži stojí jeden úskok; steer pak po snímcích ohýbá let i čumák
  function startFlip() {
    if (dash.n < 1) return false; dash.n--; invincible = Math.max(invincible, CFG.DRIFT.FLIP);
    if (Math.hypot(vx, vy) < 1) { vx = -Math.sin(heading); vy = Math.cos(heading); } return true;
  }
  function steer(a) { const c = Math.cos(a), s = Math.sin(a), v = Math.hypot(vx, vy) || 1, k = v < 6.5 ? Math.min(1.05, 6.5 / v) : 1, x0 = vx; vx = (x0 * c - vy * s) * k; vy = (x0 * s + vy * c) * k; heading += a; }
  function turn(a, pos, vec) {
    const o = { x, y, vx, vy }; pos(o, 'x', 'y'); vec(o, 'vx', 'vy'); x = o.x; y = o.y; vx = o.vx; vy = o.vy; heading += a;
    trail.forEach(q => pos(q, 'x', 'y')); ghosts.forEach(q => { pos(q, 'x', 'y'); q.h += a; }); vec(dash, 'x', 'y');
  }
  function shift(dx, dy) { x -= dx; y -= dy; trail.concat(ghosts).forEach(t => { t.x -= dx; t.y -= dy; }); }

  return {
    shift, push, turn, startFlip, steer, get heading() { return heading; }, get aiming() { return aiming; },
    startDash, flipDash, get canFlip() { return dash.ago < CFG.DASH.FLIP; }, get loop() { return loopT > 0 ? Math.PI * (1 - Math.cos((1 - loopT / CFG.DASH.LOOP) * Math.PI)) : 0; }, get dashing() { return dash.t > 0; }, get dashN() { return dash.n; }, get dashMax() { return dashMax(); },
    get dashPct() { return dash.cd / dashCd(); }, get dashCdMult() { return stats.dashCd || 1; }, get dashExtra() { return stats.dashMax || 0; },
    get dashHit() { return stats.dashHit || 0; }, get ghosts() { return ghosts; },
    get x() { return x; },
    get y() { return y; },
    get vx() { return vx; },
    get vy() { return vy; }, get topSpeed() { return stats.speed; },
    get ship() { return stats.ship; },
    get w() { return p.W; },
    get h() { return p.H; },
    get invincible() { return invincible; },
    get lives() { return stats.lives; }, get single() { return !!stats.single; },
    get maxLives() { return stats.maxLives || 3; },
    get armor() { return stats.armor; }, get armorMax() { return stats.armorMax; },
    get armorPct() { return stats.armorT / p.ARMOR_REGEN; },
    get scoreMult() { return stats.scoreMult; },
    get permMagnet() { return stats.permMagnet; },
    get dualFire() { return stats.dualFire; },
    get scavengerLevel() { return stats.scavengerLevel || 0; },
    get warheadBonus()   { return stats.warheadBonus || 0; },
    get pickupRange()    { return stats.pickupRange || CFG.XP.PICKUP_RANGE; },
    get critChance()     { return stats.critChance || 0.05; },

    set invincible(v) { invincible = v; },
    set lives(v) { stats.lives = v; },

    reset, resetStats, applyHangarBonus, applyUpgrade, absorbHit, repairTick, mendArmor, update, draw, drawLivesHUD,
  };
})();
