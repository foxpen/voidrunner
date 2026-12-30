// ─── VOID RUNNER — BOSS ─────────────────────────────────────────────────────

const Boss = (() => {
  let active   = false;
  let b        = {};
  let bullets  = [];
  let phase    = 1;
  let defeated = false;
  let entryDone = false;
  let dyingTimer = 0;

  // ── Attack state machine ──
  let attackTimer   = 0;   // frames until next attack
  let attackPattern = 0;   // pořadí útoků

  // Každý útok má nápřah: wind = { kind, name, t, max, …předem spočítaná data }.
  // Co nápřah ukáže, to se pak přesně vystřelí.
  let wind   = null;
  let recoil = 0;          // 1 v okamžiku výstřelu, pak doznívá (jen animace)
  let breath = null;       // leviathan chrlí oheň { t, max, a, half, dir }
  let echo   = null;       // druhý kruh řevu { t, off, n, spd }
  let dash   = null;       // leviathan letí po vyznačené dráze { t, vx, vy }

  // ── Movement state machine ──
  let moveState     = 'DRIFT';  // DRIFT | DODGE
  let moveTimer     = 0;
  let dodgeDir      = 1;

  const CFG_B = CFG.BOSS;

  // Čtyři vesmírné bytosti, každá se hraje jinak:
  //   cruiser  — živá loď (rejnok): drží se nahoře, zametá plochu paprsky a klade miny
  //   crystal  — medúza: mizí a objevuje se jinde, obkličuje hráče žahavými trny
  //   guardian — leviathan: nabíhá a střílí spirály
  //   nautilus — loděnka: přitahuje loď k sobě, vrhá kameny a kutálí se po vyznačené dráze (jen v letu bez konce)
  const KINDS = {
    cruiser:  { name: 'NEMESIS, THE LIVING SHIP',   size: 66, hp: 1.0,  cream: '#f0953c' },
    crystal:  { name: 'MEDUSA OF THE VOID',  size: 56, hp: 0.85, cream: '#6fdccb' },
    guardian: { name: 'LEVIATHAN OF THE HORIZON', size: CFG_B.SIZE, hp: 1.0, cream: '#ff9a3c' },
    nautilus: { name: 'NAUTILUS, THE STAR EATER', size: 106, hp: 1.0, cream: '#ffc873' },
  };
  let kind  = 'guardian';
  let beams = [];        // { x, w, warn, warnMax, live, vx } svislé paprsky křižníku přes celou výšku
  let blink = null;      // { t } medúza se po skoku zhmotňuje
  let roll  = null;      // loděnka se kutálí { pts, i, spd } po lomené dráze
  let rings = null;      // kruhy s mezerou { t, left, gap, turn, … }
  let stars = [];        // { x, y, t, max } padající hvězdy, dopad je vidět předem
  let clock = 0;
  let blasts = [];       // { x, y, r, t } tlaková vlna: zraní každého, kdo stojí ve vyznačeném kruhu
  let hitBy = '';        // čím boss naposled zasáhl (pro ladění obtížnosti)
  const BLAST_T = 16, mineR = () => b.size * 1.2;
  // Kam hráč poslední chvíli letí. Úkrok to skoro nezmění, dlouhý útěk ano: podle toho
  // boss předsazuje útoky, jinak by loď rychlejší než střely všemu prostě ulétla
  let run = { x: 0, y: 0 };

  // Zruší rozdělané útoky
  function _calm() { blasts = []; stars = []; wind = breath = echo = dash = blink = roll = rings = null; recoil = 0; }

  function spawn(W, H, k) {
    kind      = KINDS[k] ? k : 'guardian';
    beams     = []; clock = 0; run = { x: 0, y: 0 }; _calm();
    active    = true;
    defeated  = false;
    entryDone = false;
    phase     = 1;
    attackTimer   = 60;   // krátká pauza před prvním útokem
    attackPattern = 0;
    moveState     = 'DRIFT';
    moveTimer     = 120;
    dyingTimer    = 0;

    // HP škáluje s počtem sebraných upgrade karet — slabý build potká slabšího
    // bosse, nabušený build nedostane 15s pushover
    const pickedCards = (typeof Upgrades !== 'undefined') ? (Upgrades.pickedCount || 0) : 0;
    // Od kola 10 výš je boss násobně tužší
    // a bossové před kolem 10 slabší, build ještě není hotový
    const rnd  = (typeof Rounds !== 'undefined') ? Rounds.current : 10;
    const loop = rnd >= CFG.ROUNDS.TOTAL ? Math.pow(rnd / CFG.ROUNDS.TOTAL, 1.7) : rnd <= 5 ? 0.36 : 0.7;
    const scaledHp = Voyage.on ? Voyage.bossHp : Math.round((CFG_B.HP + pickedCards * 60) * loop * KINDS[kind].hp * CFG.BALANCE.BOSS_HP[kind]);

    delete _target._orbitHitFrame;
    b = {
      x: W / 2,
      y: (H || window.innerHeight) * 0.28,
      vx: 0, vy: 0,
      hp: scaledHp,
      maxHp: scaledHp,
      size: 0,
      targetSize: KINDS[kind].size * Utils.clamp((W || window.innerWidth) / 620, 0.72, 1),   // na mobilu menší
      fade: 1,
      entryFrame: 0,
      rot: 0,
      rotSpeed: 0.012,
      shakeX: 0,
      hitFlash: 0,
      orbitAngle: 0,
      face: Math.PI / 2,   // kam se dívá (úhel ve směru x→y)
      tuck: 0, spin: 0,    // loděnka: jak moc je zalezlá v ulitě a natočení při kutálení
    };
    bullets = [];
    if (typeof Audio !== 'undefined' && !GFX.on) Audio.sfx('bossIntro');   // ve 3D má příchod vlastní zvuky
  }

  // Příchod: boss stojí uprostřed scény a kouká dolů, kamera obíhá kolem něj
  function pose(size, x, y) { b.size = size; b.x = x; b.y = y; b.face = Math.PI / 2; b.vx = b.vy = 0; }
  // Konec příchodu: boss je na svém místě a boj začíná
  function arrive(W, H) { if (!active) return; b.size = b.targetSize; b.x = W / 2; b.y = H * 0.28; entryDone = true; attackTimer = 70; }

  function clear() {
    active   = false;
    beams    = []; _calm();
    bullets  = [];
    b        = {};
    defeated = false;
  }

  function update(W, H, slowActive) {
    if (!active) return;
    const slowMult = slowActive ? 0.35 : 1;

    // ── Dying animation ──
    if (b.dying) {
      dyingTimer--;
      b.shakeX = (Math.random() - 0.5) * 14;
      b.rot += b.rotSpeed * 4 * slowMult;
      if (dyingTimer % 12 === 0) {
        const ex = b.x + (Math.random() - 0.5) * b.size * 2;
        const ey = b.y + (Math.random() - 0.5) * b.size * 2;
        const col = ['#e2604c','#f0953c','#f0c24a'][ Math.floor(Math.random()*3) ];
        Particles.spawn(ex, ey, col, 20);
        Particles.spawnDebris(ex, ey, '#f0953c', 3);
      }
      if (dyingTimer <= 0) {
        defeated = true;
        active   = false;
        Particles.spawn(b.x, b.y, '#ffffff', 60);
        Particles.spawn(b.x, b.y, '#f0c24a', 40);
      }
      return;
    }

    // ── Entry: materializace ──
    if (!entryDone) {
      b.entryFrame++;
      b.size = b.targetSize * Math.min(1, b.entryFrame / 90);
      b.orbitAngle += 0.05 * slowMult;
      b.rot += b.rotSpeed * slowMult;
      if (b.entryFrame >= 90) { b.size = b.targetSize; entryDone = true; }
      return;
    }

    // ── Phase check ──
    if (b.hp <= b.maxHp / 2 && phase === 1) {
      phase = 2;
      b.rotSpeed = 0.028;
      Particles.spawn(b.x, b.y, '#f0953c', 60);
      Particles.spawnExplosion(b.x, b.y, 50);
      if (typeof Audio !== 'undefined') Audio.sfx('bossPhase');
    }

    const p2 = phase === 2;

    // ── Pohyb: při nápřahu a chrlení ohně téměř stojí, ať je útok čitelný ──
    clock += slowMult;
    _trackRun(slowMult);
    recoil *= Math.pow(0.9, slowMult);
    const mm = slowMult * (wind ? 0.22 : rings ? 0.08 : breath ? 0.35 : 1);
    if (roll) _rollOn(slowMult);
    else if (dash) {
      b.x += dash.vx * slowMult; b.y += dash.vy * slowMult;
      b.vx = dash.vx; b.vy = dash.vy;
      if (Math.random() < 0.5) Particles.spawn(b.x, b.y, '#f0953c', 2);
      if ((dash.t -= slowMult) <= 0) { dash = null; b.vx *= 0.15; b.vy *= 0.15; }
    } else if (kind === 'cruiser') _moveCruiser(W, H, mm, p2);
    else if (kind === 'crystal')   _moveCrystal(W, H, mm, slowMult);
    else if (kind === 'nautilus')  _moveNautilus(W, H, mm, slowMult);
    else                           _updateMovement(W, H, mm, p2);

    // Pohled: za hráčem, při mířeném útoku drží vyznačený směr
    const look = dash ? Math.atan2(dash.vy, dash.vx) : breath ? _breathAngle() : wind && wind.a !== undefined ? wind.a : Utils.angleTo(b.x, b.y, Player.x, Player.y);
    const df = Math.atan2(Math.sin(look - b.face), Math.cos(look - b.face));
    b.face += df * Math.min(1, 0.1 * slowMult);

    beams.forEach(l => {
      if (l.warn > 0) { l.warn -= slowMult; if (l.warn <= 0 && typeof Audio !== 'undefined') Audio.sfx('beam'); }
      else { l.live -= slowMult; l.x += (l.vx || 0) * slowMult; }
    });
    beams = beams.filter(l => l.warn > 0 || l.live > 0);
    blasts.forEach(q => { q.t -= slowMult; }); blasts = blasts.filter(q => q.t > 0);

    b.rot        += b.rotSpeed * slowMult;
    b.orbitAngle += 0.028 * (p2 ? 1.8 : 1) * slowMult;

    // Měkce drží na obrazovce (svět pod ním ujíždí); při výpadu smí kamkoli
    if (!dash && !roll) {
      const hiY = H * 0.68, loY = Math.min(Math.max(H * 0.1, 130 + b.size * 1.1), hiY - 20), e = Math.min(1, 0.28 * slowMult);
      b.x += (Utils.clamp(b.x, b.size + 20, W - b.size - 20) - b.x) * e;
      b.y += (Utils.clamp(b.y, loY, hiY) - b.y) * e;
    }

    // ── Dech: proud ohně přejede vyznačený kužel z jedné strany na druhou ──
    if (breath) {
      const a = _breathAngle();
      breath.acc = (breath.acc || 0) + slowMult;
      while (breath.acc >= 1) {
        breath.acc--;
        _shot(b.x + Math.cos(b.face) * b.size, b.y + Math.sin(b.face) * b.size, a + (Math.random() - 0.5) * 0.08, (p2 ? 5.4 : 4.6) * (0.92 + Math.random() * 0.16), 6, 'fire');
      }
      recoil = Math.max(recoil, 0.45);
      if ((breath.t -= slowMult) <= 0) breath = null;
    }
    if (rings) _ringOn(slowMult, p2);
    if (stars.length) { stars.forEach(q => { if ((q.t -= slowMult) <= 0) { _blast(q.x, q.y, starR()); if (typeof Audio !== 'undefined') Audio.sfx('explode', { x: q.x, size: 20 }); } }); stars = stars.filter(q => q.t > 0); }
    if (echo && (echo.t -= slowMult) <= 0) { _ring(b.x, b.y, echo.n, echo.off, echo.spd); recoil = 0.7; echo = null; }

    // ── Útoky: pauza → nápřah → výstřel ──
    if (wind) {
      wind.t -= slowMult;
      _follow(slowMult);
      if (wind.kind === 'well') _pull(slowMult);
      // první půlku nápřahu ještě míří za hráčem, pak směr zamkne
      if (wind.track && wind.t > wind.max * 0.5) wind.a = wind.kind === 'dash' ? _aimDash() : Utils.angleTo(b.x, b.y, Player.x, Player.y);
      if (wind.kind === 'blink') b.fade = Utils.clamp(wind.t / 26, 0.02, 1);
      if (wind.t <= 0) {
        const w = wind; wind = null; recoil = 1;
        _fire(w, W, H, p2);
        attackTimer = kind === 'cruiser' ? (p2 ? 58 : 76) : (p2 ? 42 : 58);   // první boss dává víc času na nadechnutí
      }
    } else if (!breath && !dash && !blink && !roll && !rings && !stars.length && !bullets.some(q => q.orb)) {
      attackTimer -= slowMult;
      if (attackTimer <= 0) _attack(W, H, p2);
    }

    // ── Move bullets ──
    const born = [];
    bullets.forEach(bul => {
      if (bul.hold > 0) {            // střep visí na místě, pak vystřelí do středu kruhu
        bul.hold -= slowMult;
        if (bul.orb && bul.hold > LOCK) {   // kámen obíhá loděnku a míří, kam hráč doletí; pak se zastaví a zamkne směr
          const o = bul.orb, k = Utils.clamp((o.born += slowMult) / 26, 0, 1), d = Utils.dist(bul.x, bul.y, Player.x, Player.y) / bul.speed * 0.55;
          o.a += 0.034 * slowMult; bul.x = b.x + Math.cos(o.a) * o.r * k; bul.y = b.y + Math.sin(o.a) * o.r * k; bul.tx = Player.x + run.x * d; bul.ty = Player.y + run.y * d;
        }
        bul.spin = (bul.spin || 0) + 0.12 * slowMult;
        if (bul.follow && bul.hold > LOCK) { bul.x += Player.vx * slowMult; bul.y += Player.vy * slowMult; bul.tx += Player.vx * slowMult; bul.ty += Player.vy * slowMult; }
        if (bul.hold <= 0) {
          const a = Utils.angleTo(bul.x, bul.y, bul.tx, bul.ty);
          bul.vx = Math.cos(a) * bul.speed; bul.vy = Math.sin(a) * bul.speed; _boost(bul, a, bul.speed);
        }
        return;
      }
      if (bul.safe > 0) bul.safe -= slowMult;
      if (bul.gt > 0) { bul.gt -= slowMult; bul.vx += bul.gx * slowMult; bul.vy += bul.gy * slowMult; }
      if (bul.fuse > 0) {            // mina zpomalí, dozraje a rozstřelí se
        const fr = Math.pow(0.97, slowMult); bul.vx *= fr; bul.vy *= fr;
        bul.fuse -= slowMult;
        if (bul.fuse <= 0) {
          for (let i = 0; i < 6; i++) {
            const a = bul.seed + i / 6 * Math.PI * 2;
            born.push({ x: bul.x, y: bul.y, vx: Math.cos(a) * 3.4, vy: Math.sin(a) * 3.4, size: 5, halo: HALO, style: 'bolt', speed: 3.4 });
          }
          _blast(bul.x, bul.y, mineR());
          if (typeof Audio !== 'undefined') Audio.sfx('explode', { x: bul.x, size: 16 });
          bul.x = -999;
        }
      }
      bul.x += bul.vx * slowMult;
      bul.y += bul.vy * slowMult;
      if (bul.homing) {
        bul.homingDelay = (bul.homingDelay || 0) - 1;
        if (bul.homingDelay <= 0) {
          const angle = Utils.angleTo(bul.x, bul.y, Player.x, Player.y);
          bul.vx = Utils.moveToward(bul.vx, Math.cos(angle) * bul.speed, 0.14);
          bul.vy = Utils.moveToward(bul.vy, Math.sin(angle) * bul.speed, 0.14);
        }
        bul.life = (bul.life || 300) - 1;
        if (bul.life <= 0) { bul.x = -999; } // odstranit
      }
    });
    bullets = bullets.concat(born).filter(bul =>
      bul.x > -150 && bul.x < W + 150 && bul.y > -150 && bul.y < H + 150
    );
  }

  // ─── Pohyb ────────────────────────────────────────────────────────────────
  // Živá loď krouží v oblouku kolem hráče
  function _moveCruiser(W, H, m, p2) {
    const th = -Math.PI / 2 + Math.sin(clock * (p2 ? 0.013 : 0.009)) * 1.35;
    const tx = Player.x + Math.cos(th) * Math.min(W * 0.36, 460), ty = Player.y + Math.sin(th) * H * 0.33;
    const px = b.x;
    b.x += (tx - b.x) * 0.032 * m;
    b.y += (ty - b.y) * 0.032 * m;
    b.vx = b.x - px;
  }

  // Loděnka se zvolna vznáší kolem hráče po velkém oblouku a pohupuje se
  function _moveNautilus(W, H, m, slowMult) {
    b.tuck += ((wind && wind.kind === 'roll' ? 1 : 0) - b.tuck) * 0.09 * slowMult;
    if (!(wind && wind.kind === 'roll')) { const s = Math.atan2(Math.sin(b.spin), Math.cos(b.spin)); b.spin = s - s * Math.min(1, 0.07 * slowMult); }
    else b.spin += 0.10 * _charge() * wind.dir * slowMult;   // roztáčí se, než vyrazí
    const th = -Math.PI / 2 + Math.sin(clock * 0.0065) * 1.7, px = b.x;
    b.x += (Player.x + Math.cos(th) * Math.min(W * 0.36, 430) - b.x) * 0.02 * m;
    b.y += (Player.y + Math.sin(th) * H * 0.32 + Math.sin(clock * 0.03) * 16 - b.y) * 0.02 * m;
    b.vx = b.x - px;
  }
  // Kutálení: letí od bodu k bodu, v každém se odrazí
  function _rollOn(m) {
    const p = roll.pts[roll.i], dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1, v = roll.spd * m;
    b.tuck = 1; b.spin += 0.30 * roll.dir * m; b.vx = dx / d * roll.spd; b.vy = dy / d * roll.spd;
    if (Math.random() < 0.6) Particles.spawn(b.x - dx / d * b.size * 0.8, b.y - dy / d * b.size * 0.8, '#ffc873', 2);
    if (d > v) { b.x += dx / d * v; b.y += dy / d * v; return; }
    b.x = p.x; b.y = p.y; recoil = 0.8;
    if (++roll.i >= roll.pts.length) { roll = null; b.vx *= 0.1; b.vy *= 0.1; return; }
    roll.dir *= -1; Particles.spawn(b.x, b.y, '#ffd9a0', 16); Particles.spawnExplosion(b.x, b.y, 34);
    if (typeof Audio !== 'undefined') Audio.sfx('explode', { x: b.x, size: 22 });
  }
  // Tah do středu: pomalejší než loď, ale stát v něm nejde. Slábne až daleko za vyznačeným kruhem
  function _pull(m) {
    const dx = b.x - Player.x, dy = b.y - Player.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, (wind.max - wind.t) / 20) * Utils.clamp(2.2 - d / wellR(), 0, 1);
    const v = Player.topSpeed * (phase === 2 ? 0.5 : 0.42) * k * m; if (d > b.size) Player.push(dx / d * v, dy / d * v, true);
  }
  function _ringOn(m, p2) {
    if ((rings.t -= m) > 0) return;
    const n = rings.n, off = rings.gap + rings.half; recoil = 0.6;
    for (let i = 0; i <= n; i++) _shot(b.x, b.y, off + i / n * (TAU - rings.half * 2), rings.spd, 6, 'orb');
    if (typeof Audio !== 'undefined') Audio.sfx('explode', { x: b.x, size: 18 });
    if (--rings.left <= 0) rings = null; else { rings.t = rings.every; rings.gap += rings.turn; }
  }

  // Slabá pružina: bytost si drží odstup, nesedí na hráči ani neuteče
  function _keepDistance(want, k, m) {
    const dx = b.x - Player.x, dy = b.y - Player.y, d = Math.hypot(dx, dy) || 1, f = Utils.clamp((want - d) * k, -2, 2) * m;
    b.x += dx / d * f; b.y += dy / d * f;
  }

  function _moveCrystal(W, H, m, slowMult) {
    if (blink) {                     // po skoku se zhmotňuje
      blink.t -= slowMult;
      b.fade = Utils.clamp(1 - blink.t / 22, 0.02, 1);
      if (blink.t <= 0) blink = null;
      return;
    }
    if (!wind || wind.kind !== 'blink') b.fade = 1;
    b.x += Math.sin(clock * 0.021) * 0.9 * m;
    b.y += Math.cos(clock * 0.027) * 0.6 * m;
    _keepDistance(Math.min(300, H * 0.36), 0.012, m);
  }

  function _updateMovement(W, H, m, p2) {
    moveTimer -= m;
    if (moveState === 'DRIFT') {
      b.vx += (Math.random() - 0.5) * (p2 ? 0.7 : 0.4);
      b.vy += (Math.random() - 0.5) * (p2 ? 0.5 : 0.28);
      b.vx *= 0.93; b.vy *= 0.93;
      const maxSpd = p2 ? 2.5 : 1.6;
      b.vx = Utils.clamp(b.vx, -maxSpd, maxSpd);
      b.vy = Utils.clamp(b.vy, -maxSpd * 0.6, maxSpd * 0.6);
      if (moveTimer <= 0) _dodge(p2 ? 80 : 110);
    } else {                         // uhýbá kolmo od hráče
      const perp = Utils.angleTo(b.x, b.y, Player.x, Player.y) + Math.PI * 0.5 * dodgeDir, spd = p2 ? 3.5 : 2.2;
      b.vx = Utils.clamp((b.vx + Math.cos(perp) * 0.4) * 0.92, -spd, spd);
      b.vy = Utils.clamp((b.vy + Math.sin(perp) * 0.4) * 0.92, -spd, spd);
      if (moveTimer <= 0) { moveState = 'DRIFT'; moveTimer = p2 ? 90 : 120; }
    }
    b.x += b.vx * m;
    b.y += b.vy * m;
    _keepDistance(Math.min(290, H * 0.36), 0.01, m);
  }
  function _dodge(t) { moveState = 'DODGE'; moveTimer = t; dodgeDir = Math.random() < 0.5 ? 1 : -1; }

  // ─── Útoky ────────────────────────────────────────────────────────────────
  const HALO = '#ff9a4a';   // všechny střely bossů svítí stejně teple
  const TAU  = Math.PI * 2;

  const wellR = () => b.size * 2.35, starR = () => b.size * 0.78;
  const LOCK = 15;          // tolik snímků před výstřelem se obklíčení zastaví na místě
  const CARRY = 0.9;        // jakou část útěku střely převezmou

  function _shot(x, y, a, spd, size, style, extra) {
    const q = { x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, size, halo: HALO, style, speed: spd, ...extra };
    if (!q.homing) { q.vx += run.x * CARRY; q.vy += run.y * CARRY; _boost(q, a, spd); }
    bullets.push(q);
  }
  // Střela vyletí pomalu, ať je vidět, a za letu zrychlí
  function _boost(q, a, spd) { const g = spd * (phase === 2 ? 0.55 : 0.4) / 45; q.gx = Math.cos(a) * g; q.gy = Math.sin(a) * g; q.gt = 45; }
  function _trackRun(m) {
    const v = Math.hypot(Player.vx, Player.vy) || 1, k = Math.min(1, Player.topSpeed / v), e = 1 - Math.pow(0.95, m);   // dash se nepočítá
    run.x += (Player.vx * k - run.x) * e; run.y += (Player.vy * k - run.y) * e;
  }
  // Než se nápřah zamkne, jede vyznačené místo s hráčem
  function _follow(m) {
    const dx = Player.vx * m, dy = Player.vy * m;
    if (wind.kind === 'ring' && wind.t > LOCK) { wind.x += dx; wind.y += dy; }
    if (wind.t <= wind.max * 0.5) return;
    if (wind.spots) wind.spots.forEach(q => { q.x += dx + run.x * 0.9 * m; q.y += dy + run.y * 0.9 * m; });
    if (wind.lanes) { wind.lanes = wind.lanes.map(x => x + dx); wind.safe += dx; }
    if (wind.kind === 'dash') wind.len = _dashLen();
    if (wind.pts) wind.pts.forEach(q => { q.x += dx + run.x * 0.9 * m; q.y += dy + run.y * 0.9 * m; });
  }
  function _dashLen() { return Utils.clamp(Utils.dist(b.x, b.y, Player.x, Player.y) + 240 + Math.hypot(run.x, run.y) * 30, 380, 860); }
  function _ring(x, y, n, off, spd) { for (let i = 0; i < n; i++) _shot(x, y, off + i / n * TAU, spd, 6, 'orb'); }
  function _blast(x, y, r) { blasts.push({ x, y, r, t: BLAST_T }); Particles.spawnExplosion(x, y, r * 0.45); }
  const roarR = () => b.size * 2.7, blinkR = () => b.size * 2.4;
  // Výpad míří tam, kam hráč letí
  function _aimDash() { const t = Utils.dist(b.x, b.y, Player.x, Player.y) / 15 + wind.t * 0.6; return Utils.angleTo(b.x, b.y, Player.x + run.x * t, Player.y + run.y * t); }
  function _breathAngle() { return breath.a + breath.dir * breath.half * (1 - 2 * breath.t / breath.max); }
  // Ústí boční salvy: po stranách trupu, natočené s lodí
  function _muzzle(side, a) {
    return { x: b.x + Math.cos(a) * b.size * 0.3 - Math.sin(a) * side * b.size * 0.8, y: b.y + Math.sin(a) * b.size * 0.3 + Math.cos(a) * side * b.size * 0.8 };
  }

  function _windUp(kindName, name, frames, data) {
    wind = { kind: kindName, name, t: frames, max: frames, ...data };
    if (typeof Audio !== 'undefined') Audio.sfx(kindName === 'blink' ? 'blink' : 'charge');
  }

  // Vybere útok a připraví nápřah
  function _attack(W, H, p2) {
    const a = Utils.angleTo(b.x, b.y, Player.x, Player.y), T = p2 ? 36 : 48;

    if (kind === 'cruiser') {
      const pat = attackPattern++ % (p2 ? 4 : 3);
      if (pat === 0) {               // boční salva: vějíř s mezerami, kterými se dá proklouznout
        const n = p2 ? 7 : 5, shots = [];
        [-1, 1].forEach(side => { for (let i = 0; i < n; i++) if (i !== (n >> 1) - side) shots.push({ side, da: (i - (n - 1) / 2) * 0.24 }); });
        _windUp('salvo', 'SALVO', T, { a, track: true, shots, half: (n - 1) * 0.12 + 0.08 });
      } else if (pat === 1) {        // paprsky přes celou výšku
        const t = p2 ? 56 : 66, w = Math.min(46, W * 0.09), n = Math.max(2, Math.round(W / (p2 ? 300 : 420)));
        beams.push({ x: Player.x, w, warn: t, warnMax: t, live: 30 });
        // utíkáš do strany? jeden paprsek čeká tam, kam doletíš
        const to = Player.x + run.x * t; if (Math.abs(to - Player.x) > w * 2.2) beams.push({ x: to, w, warn: t, warnMax: t, live: 30 });
        for (let i = 0; i < n; i++) {
          const x = (i + 0.2 + Math.random() * 0.6) / n * W;
          if (beams.every(l => Math.abs(l.x - x) > w * 2.2)) beams.push({ x, w, warn: t + i * 6, warnMax: t + i * 6, live: 30 });
        }
        _windUp('beams', 'BEAMS', t);
      } else if (pat === 2) {        // miny: místa dopadu jsou vidět předem
        const spots = [], n = p2 ? 6 : 4, r0 = Math.random() * TAU;
        for (let i = 0; i < n; i++) {
          const q = r0 + i / n * TAU + (Math.random() - 0.5) * 0.5, d = Math.min(W, H) * (0.2 + Math.random() * 0.2);
          if (!i) spots.push({ x: Player.x, y: Player.y, fuse: 80, seed: r0 });   // jedna vždy tam, kde zrovna jsi
          spots.push({ x: Player.x + Math.cos(q) * d, y: Player.y + Math.sin(q) * d, fuse: 92 + i * 12, seed: Math.random() * TAU });
        }
        _windUp('mines', 'MINES', T, { spots });
      } else {                       // jeden paprsek pomalu přejede plochu
        const dir = Player.x < W / 2 ? 1 : -1, w = Math.min(54, W * 0.1), t = 60;
        beams.push({ x: Player.x - dir * W * 0.36, w, warn: t, warnMax: t, live: 120, vx: dir * W * 0.0045, sweep: 120 });
        _windUp('sweep', 'SWEEPING BEAM', t);
      }

    } else if (kind === 'crystal') {
      const pat = attackPattern++ % 3;
      if (pat === 0) {               // obklíčení: kruh střepů s jednou mezerou
        const n = 14, gap = Math.floor(Math.random() * n), rad = Math.min(240, Math.min(W, H) * 0.42), hold = p2 ? 50 : 58;
        for (let i = 0; i < n; i++) {
          if ((i - gap + n) % n < 3) continue;
          const q = i / n * TAU;
          bullets.push({ x: Player.x + Math.cos(q) * rad, y: Player.y + Math.sin(q) * rad, vx: 0, vy: 0,
            tx: Player.x, ty: Player.y, hold, follow: true, size: 7, halo: HALO, style: 'shard', speed: p2 ? 5.4 : 4.4, shard: true });
        }
        _windUp('ring', 'ENCIRCLEMENT', hold, { x: Player.x, y: Player.y, rad, gap: (gap + 1) / n * TAU, gapW: 1.5 / n * TAU });
      } else if (pat === 1) {
        _windUp('spiral', 'SPIRAL', T, { base: Math.random() * TAU, arms: p2 ? 5 : 3 });
      } else {                       // skok: cíl i směry výbuchu jsou vidět, nikdy ne na hráči
        let x, y, tries = 0;
        do {                         // vedle hráče: výbuch příchodu ho zastihne, když neuhne
          const q = Math.random() * TAU, d = b.size * (1.7 + Math.random() * 0.9);
          x = Utils.clamp(Player.x + run.x * 30 + Math.cos(q) * d, b.size + 30, W - b.size - 30); y = Utils.clamp(Player.y + run.y * 30 + Math.sin(q) * d, H * 0.22, H * 0.68);
        } while (Utils.dist(x, y, Player.x, Player.y) < b.size * 1.5 && ++tries < 20);
        const n = p2 ? 14 : 10;
        _windUp('blink', 'BLINK', 48, { x, y, n, off: Math.random() * TAU });
      }

    } else if (kind === 'nautilus') {
      const pat = attackPattern++ % (p2 ? 5 : 4);
      if (pat === 0) {               // kameny kolem těla, pak letí jeden po druhém
        const n = p2 ? 9 : 6, gap = p2 ? 13 : 17, a0 = Math.random() * TAU;
        for (let i = 0; i < n; i++) bullets.push({ x: b.x, y: b.y, vx: 0, vy: 0, tx: Player.x, ty: Player.y, hold: T + 18 + i * gap, size: 13, halo: HALO, style: 'orb', speed: p2 ? 8.2 : 6.8, stone: true, seed: Math.random(), orb: { a: a0 + i / n * TAU, r: b.size * 1.75, born: -i * 2 } });
        _windUp('stones', 'STONE THROW', T);
      } else if (pat === 1) _windUp('well', 'GRAVITY PULL', p2 ? 84 : 96, { n: p2 ? 16 : 12, off: Math.random() * TAU });
      else if (pat === 2) {          // dráha: skrz hráče, odraz, a zase skrz něj z jiné strany
        const pts = [], n = p2 ? 4 : 3, R = Math.min(W, H) * 0.34 + b.size * 0.6; let q = a;
        for (let i = 0; i < n; i++) { pts.push({ x: Player.x + Math.cos(q) * R, y: Player.y + Math.sin(q) * R }); q += Math.PI + (i % 2 ? -1 : 1) * (0.75 + Math.random() * 0.35); }
        _windUp('roll', 'SHELL ROLL', p2 ? 50 : 62, { pts, dir: Math.random() < 0.5 ? 1 : -1 });
      } else if (pat === 3) {        // kruhy: mezera se každým dalším posune stejným směrem
        const turn = (Math.random() < 0.5 ? -1 : 1) * (p2 ? 0.62 : 0.5), g = a + turn * 1.3;
        _windUp('orbits', 'BROKEN RINGS', T + 8, { gap: g, half: W < 560 ? 0.46 : 0.38, turn, left: p2 ? 5 : 4 });
      } else _windUp('stars', 'FALLING STARS', 34, {});

    } else {
      const pat = attackPattern++ % (p2 ? 5 : 4);
      if (pat === 0) _windUp('roar', 'ROAR', T, { n: p2 ? 14 : 10, off: Math.random() * TAU });
      else if (pat === 1) _windUp('breath', 'FIRE BREATH', p2 ? 40 : 52, { a, track: true, half: p2 ? 0.7 : 0.58, dir: Math.random() < 0.5 ? 1 : -1 });
      else if (pat === 2) _windUp('dash', 'LUNGE', p2 ? 40 : 52, { a, track: true, len: _dashLen() });
      else if (pat === 3) _windUp('swarm', 'SWARM', T, { a, track: true, n: p2 ? 6 : 4 });
      else {                         // clona: sloupce střel shora, jeden široký průlet
        const step = W < 560 ? 46 : 60, n = Math.ceil(W / step) + 5, x0 = Player.x - (n - 1) / 2 * step;
        const g = (n - 1) / 2 + (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * (W < 560 ? 0.8 : 2.5)), lanes = [];
        for (let i = 0; i < n; i++) if (Math.abs(i - g) > 1.5) lanes.push(x0 + i * step);
        _windUp('curtain', 'BARRAGE', 50, { lanes, step, safe: x0 + g * step, safeW: step * 2.4 });
      }
    }
  }

  // Provede přesně to, co nápřah ukázal
  function _fire(w, W, H, p2) {
    switch (w.kind) {
      case 'salvo':
        w.shots.forEach(q => { const m = _muzzle(q.side, w.a); _shot(m.x, m.y, w.a + q.da, p2 ? 5 : 4.2, 5, 'bolt'); });
        break;
      case 'mines':                  // tření 0.97 → mina dojede na vyznačené místo
        w.spots.forEach(q => bullets.push({ x: b.x, y: b.y, vx: (q.x - b.x) * 0.0325, vy: (q.y - b.y) * 0.0325, size: 9, halo: HALO, style: 'orb', speed: 3, fuse: q.fuse, seed: q.seed, mine: true, safe: 40 }));
        break;
      case 'spiral':
        for (let k = 0; k < 6; k++) for (let i = 0; i < w.arms; i++) _shot(b.x, b.y, w.base + i / w.arms * TAU + k * 0.17, 2.4 + k * 0.36, 5, 'shard');
        break;
      case 'blink':
        b.x = w.x; b.y = w.y; blink = { t: 22 };
        Particles.spawn(b.x, b.y, '#6fdccb', 24);
        _blast(b.x, b.y, blinkR()); _ring(b.x, b.y, w.n, w.off, p2 ? 3.8 : 3);
        break;
      case 'roar':
        _blast(b.x, b.y, roarR()); _ring(b.x, b.y, w.n, w.off, p2 ? 4.4 : 3.4);
        echo = { t: 24, off: w.off + Math.PI / w.n, n: w.n, spd: p2 ? 4.4 : 3.4 };
        break;
      case 'breath':
        breath = { t: p2 ? 44 : 38, max: p2 ? 44 : 38, a: w.a, half: w.half, dir: w.dir };
        break;
      case 'dash': {
        const spd = Math.max(p2 ? 15 : 12.5, Player.topSpeed * (p2 ? 2.1 : 1.8));
        dash = { t: w.len / spd, vx: Math.cos(w.a) * spd, vy: Math.sin(w.a) * spd };
        break;
      }
      case 'swarm':
        for (let i = 0; i < w.n; i++) { const q = _swarmSpot(w, i); _shot(q.x, q.y, q.a, Player.topSpeed * (0.85 + Math.random() * 0.2), 7, 'orb', { homing: true, homingDelay: 24, life: 240 }); }
        break;
      case 'stones': break;          // kameny už obíhají a odletí samy
      case 'well':
        _blast(b.x, b.y, wellR()); _ring(b.x, b.y, w.n, w.off, p2 ? 4.2 : 3.4);
        if (typeof Audio !== 'undefined') Audio.sfx('explode', { x: b.x, size: 40 });
        break;
      case 'roll':
        roll = { pts: w.pts, i: 0, dir: w.dir, spd: Math.max(p2 ? 15.5 : 13, Player.topSpeed * (p2 ? 2 : 1.75)) };
        if (typeof Audio !== 'undefined') Audio.sfx('dash');
        break;
      case 'orbits':
        rings = { t: 0, left: w.left, every: p2 ? 27 : 32, gap: w.gap, half: w.half, turn: w.turn, n: 30, spd: p2 ? 4.1 : 3.4 };
        break;
      case 'stars':                  // řada dopadů běží za hráčem: kdo letí a zatáčí, ten uteče
        for (let i = 0; i < 9; i++) { const q = i * 2.4 + Math.random() * 0.8, d = i ? b.size * (0.6 + Math.random() * 1.4) : 0, t = 50 + i * 10; stars.push({ x: Player.x + run.x * t * 0.75 + Math.cos(q) * d, y: Player.y + run.y * t * 0.75 + Math.sin(q) * d, t, max: t }); }
        break;
      case 'curtain':
        for (let row = 0; row < 5; row++) w.lanes.forEach(x => _shot(x, -16 - row * 32, Math.PI / 2, 3.6 * H / 800, 6, 'fire'));
        break;
    }
    if (kind === 'guardian' && w.kind !== 'dash' && w.kind !== 'breath' && moveState === 'DRIFT') _dodge(70);
  }
  function _swarmSpot(w, i) {
    const a = w.a + ((i + 0.5) / w.n - 0.5) * 1.8;
    return { a, x: b.x + Math.cos(a) * b.size * 1.15, y: b.y + Math.sin(a) * b.size * 1.15 };
  }

  // Svět se posunul pod lodí: všechno, co má polohu, jede s ním
  function shift(dx, dy) {
    if (!active) return;
    const mv = o => { o.x -= dx; o.y -= dy; };
    mv(b);
    bullets.forEach(q => { mv(q); if (q.tx !== undefined) { q.tx -= dx; q.ty -= dy; } });
    beams.forEach(l => { l.x -= dx; }); blasts.forEach(mv); stars.forEach(mv); if (roll) roll.pts.forEach(mv);
    if (wind) {
      if (wind.x !== undefined) mv(wind);
      if (wind.spots) wind.spots.forEach(mv);
      if (wind.pts) wind.pts.forEach(mv);
      if (wind.lanes) { wind.lanes = wind.lanes.map(x => x - dx); wind.safe -= dx; }
    }
  }

  // ─── Damage & hit ─────────────────────────────────────────────────────────
  function takeDamage(dmg) {
    if (!active) return;
    b.hp = Math.max(0, b.hp - dmg * Power.pace(b.hp / b.maxHp));
    b.shakeX   = 8;
    b.hitFlash = 8;
    if (typeof Audio !== 'undefined') Audio.sfx('bossHit');
    if (typeof Fx !== 'undefined') Fx.bossHitFlash = Math.max(Fx.bossHitFlash, 0.45);
    if (b.hp <= 0 && !defeated && !b.dying) {
      b.dying    = true;
      dyingTimer = 150;
      bullets    = []; beams = []; _calm(); b.fade = 1;
      if (typeof slowmo !== 'undefined') slowmo = 70;   // zpomalený záběr na konec bosse
      Particles.spawnWord(b.x, b.y - 110, 'BOOM!', '#ffc23d', 72);
      Particles.spawn(b.x, b.y, '#e2604c', 50);
      Particles.spawn(b.x, b.y, '#f0953c', 40);
      if (typeof Audio !== 'undefined') Audio.sfx('bossDeath');
      if (typeof Fx !== 'undefined') Fx.bossHitFlash = 1.0;
      if (typeof screenFlash !== 'undefined') {
        screenFlash.r = 255; screenFlash.g = 200; screenFlash.b = 0; screenFlash.a = 0.65;
      }
    }
  }

  // Tělo: tvar odpovídá tomu, co je vidět
  function _touchesBody(pad) {
    if (b.fade < 0.6) return false;
    const R = b.size * 1.15, a = kind === 'crystal' ? 0 : b.face + Math.PI / 2, dx = Player.x - b.x, dy = Player.y - b.y, p = pad / R;
    const px = Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) / R, py = (dy * Math.cos(a) - dx * Math.sin(a)) / R;
    if (kind === 'cruiser') return Math.hypot(px / (0.34 + p), py / (0.9 + p)) < 1 || (px < 1.2 && Math.abs(py) < 0.4 * (1 - px / 1.3) + p);   // trup, křídla
    if (kind === 'nautilus') return Math.hypot(px, py) < 0.88 + p;   // ulita
    if (kind === 'crystal') return Math.hypot(px, py + 0.3) < 0.8 + p || (px < 0.6 + p && py > 0 && py < 1.05 + p);   // zvon, žahavá chapadla
    return Math.hypot(px, py) < (dash ? 0.9 : 0.72) + p || (GFX.leviathan || []).some((q, i) => i && i < 7 && Utils.dist(Player.x, Player.y, q.x, q.y) < R * 0.5 + pad);
  }

  function checkPlayerBulletHit() {
    // Po zásahu střelou je loď chvíli chráněná. Těžké útoky tou ochranou projdou, jinak by je střely pořád kryly.
    if (!active || !entryDone || b.dying || Player.invincible > 0 && !Hurt.open) return false;
    const pad = Player.w * 0.35, hit = s => { hitBy = s; return true; };
    for (const l of beams) if (l.warn <= 0 && l.live > 2 && Math.abs(Player.x - l.x) < l.w * 0.68 + pad) return hit(l.sweep ? 'sweep' : 'beams');
    for (const q of blasts) if (q.t > BLAST_T - 9 && Utils.dist(Player.x, Player.y, q.x, q.y) < q.r + pad) return hit('blast');
    if ((dash || roll) && _touchesBody(pad)) return hit('dash');
    if (Player.invincible > 0) return false;
    if (_touchesBody(pad)) return hit('body');
    for (const bul of bullets) {
      if (bul.hold > 0 || bul.safe > 0) continue;   // visící střep a letící mina ještě nezraňují
      if (Utils.dist(Player.x, Player.y, bul.x, bul.y) < bul.size + Player.w * 0.5) return hit('bullet');
    }
    return false;
  }

  // Jeden stálý objekt — zbraně si na cíl značí zásahy (průraz, orbit cooldown),
  // s novým objektem každý frame by značky mizely a orbit by tikal 60×/s
  const _target = {
    isBoss: true,
    takeDmg: takeDamage,
    get x()    { return b.x; },
    get y()    { return b.y; },
    get size() { return b.size; },
    get hp()   { return b.hp || 0; },
  };

  function asBossTarget() {
    if (!active || !entryDone || b.dying || b.fade < 0.5) return null;
    return _target;
  }

  // 2D siluety bytostí pro zařízení, kde neběží 3D vrstva
  function _drawSimple(ctx, pulse, t) {
    const r = b.size * (b.fade || 1), c = KINDS[kind].cream, w = Math.sin(t * 0.05);
    ctx.globalAlpha = b.dying && dyingTimer % 8 < 4 ? 0.45 : 1;
    ctx.fillStyle = b.hitFlash > 0 ? '#efe6d6' : '#17323a'; ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.lineJoin = ctx.lineCap = 'round';
    if (b.hitFlash > 0) b.hitFlash--;
    const shape = pts => { ctx.beginPath(); pts.forEach(p => ctx.lineTo(p[0] * r, p[1] * r)); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    if (kind === 'cruiser') {
      ctx.beginPath(); ctx.moveTo(0, -r * 0.6); ctx.quadraticCurveTo(w * r * 0.4, -r * 1.3, w * r * 0.2, -r * 2); ctx.stroke();
      shape([[0, 1], [0.3, 1.15], [0.32, 0.65], [1.5, -0.25 + w * 0.15], [0.6, -0.4], [0.15, -0.8], [-0.15, -0.8], [-0.6, -0.4], [-1.5, -0.25 + w * 0.15], [-0.32, 0.65], [-0.3, 1.15]]);
    } else if (kind === 'crystal') {
      for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * r * 0.26, 0); ctx.quadraticCurveTo(i * r * 0.4 + Math.sin(t * 0.06 + i) * r * 0.4, r, i * r * 0.3 - w * r * 0.2, r * 1.8); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, r * (1 + w * 0.05), Math.PI, 0); ctx.quadraticCurveTo(0, r * 0.35, -r, 0); ctx.fill(); ctx.stroke();
    } else if (kind === 'nautilus') {
      ctx.rotate(b.spin); const k = 1 - b.tuck;
      for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.6); ctx.quadraticCurveTo((i * 0.2 - 0.2) * r, -r * (0.6 + 0.6 * k), (i * 0.34 + 0.1 * Math.sin(t * 0.06 + i)) * r * k - r * 0.2, -r * (0.6 + 1.1 * k)); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); for (let i = 0; i < 60; i++) { const q = i / 59 * Math.PI * 4.6; ctx.lineTo(Math.cos(3.665 - q) * r * Math.exp(-0.139 * q), Math.sin(3.665 - q) * r * Math.exp(-0.139 * q)); } ctx.stroke();
    } else {
      for (let i = 9; i > 0; i--) { ctx.beginPath(); ctx.arc(Math.sin(t * 0.04 - i * 0.6) * r * 0.16 * i, -i * r * 0.62, r * (0.85 - i * 0.07), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      shape([[-0.75, -0.5], [-1.1, -1], [-0.3, -0.75], [0.3, -0.75], [1.1, -1], [0.75, -0.5], [0.7, 0.4], [0.5, 1.15 + w * 0.1], [0.22, 0.75], [-0.22, 0.75], [-0.5, 1.15 + w * 0.1], [-0.7, 0.4]]);
    }
    ctx.fillStyle = c;
    [[-0.3, 0.1], [0.3, 0.1]].forEach(p => { ctx.beginPath(); ctx.arc(p[0] * r, p[1] * r - (kind === 'crystal' ? r * 0.5 : 0), r * 0.13 * pulse, 0, Math.PI * 2); ctx.fill(); });
    ctx.globalAlpha = 1;
  }

  // ─── Varování před útokem ─────────────────────────────────────────────────
  // Korálová = sem to přijde, petrolejová = tady je volno
  const WARN = a => `rgba(233,116,84,${a})`, EDGE = a => `rgba(255,214,178,${a})`, SAFE = a => `rgba(96,205,190,${a})`;
  function _charge() { return wind ? Utils.clamp(1 - wind.t / wind.max, 0, 1) : 0; }

  function _line(ctx, x, y, a, r0, r1) {
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ctx.stroke();
  }
  function _wedge(ctx, x, y, a, half, r) { ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, a - half, a + half); ctx.closePath(); }
  // Paprsky do stran + kruh, který se stahuje k tělu: až se zavře, vystřelí
  function _rays(ctx, x, y, n, off, k, r) {
    ctx.strokeStyle = WARN(0.25 + k * 0.5); ctx.lineWidth = 3;
    for (let i = 0; i < n; i++) _line(ctx, x, y, off + i / n * TAU, r * 1.15, r * (1.3 + k * 2.6));
    ctx.strokeStyle = EDGE(0.35 + k * 0.5); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, r * (1.15 + (1 - k) * 2), 0, TAU); ctx.stroke();
  }

  // Kruh, ve kterém výbuch zraní: vyplňuje se od středu, plný = teď
  function _zone(ctx, x, y, r, k, v = 1) {
    ctx.save(); ctx.setLineDash([]); ctx.fillStyle = WARN(0.10 * v); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = WARN((0.10 + k * 0.12) * v); ctx.beginPath(); ctx.arc(x, y, r * k, 0, TAU); ctx.fill();
    ctx.strokeStyle = EDGE(0.4 + k * 0.45); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.restore();
  }
  function _drawBlasts(ctx) {
    blasts.forEach(q => {
      const k = 1 - q.t / BLAST_T, a = 1 - k, r = q.r * Math.min(1, 0.45 + k * 1.4), g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
      g.addColorStop(0, `rgba(255,236,200,${0.55 * a})`); g.addColorStop(0.7, `rgba(233,116,84,${0.4 * a})`); g.addColorStop(1, `rgba(255,214,178,${0.75 * a})`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill();
    });
  }

  function _drawWind(ctx) {
    const w = wind, k = _charge(), r = b.size, lock = !w.track || w.t <= w.max * 0.5, reach = Math.max(window.innerWidth, window.innerHeight) * 0.75;
    ctx.save(); ctx.lineCap = 'round';
    switch (w.kind) {
      case 'salvo': {
        const g = ctx.createRadialGradient(b.x, b.y, r, b.x, b.y, 620);
        g.addColorStop(0, WARN(0.1 + k * 0.14)); g.addColorStop(1, WARN(0));
        ctx.fillStyle = g; _wedge(ctx, b.x, b.y, w.a, w.half, 620); ctx.fill();
        ctx.setLineDash([14, 12]); ctx.lineWidth = lock ? 2.5 : 1.5; ctx.strokeStyle = lock ? EDGE(0.7) : WARN(0.5);
        w.shots.forEach(q => { const m = _muzzle(q.side, w.a); _line(ctx, m.x, m.y, w.a + q.da, 8, 60 + 380 * k); });
        [-1, 1].forEach(q => { const m = _muzzle(q, w.a); Glow.draw(ctx, m.x, m.y, 14 + 26 * k, '#ff9a4a', 0.8); });
        break;
      }
      case 'mines':
        w.spots.forEach(q => {
          ctx.setLineDash([7, 8]); ctx.strokeStyle = WARN(0.25 + k * 0.35); ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + (q.x - b.x) * k, b.y + (q.y - b.y) * k); ctx.stroke();
          ctx.setLineDash([]); ctx.fillStyle = WARN(0.12 + k * 0.12); ctx.beginPath(); ctx.arc(q.x, q.y, mineR() * 0.4, 0, TAU); ctx.fill();
          ctx.strokeStyle = EDGE(0.4 + k * 0.4); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, mineR() * 0.4, 0, TAU); ctx.stroke();
        });
        break;
      case 'ring':                   // střepy už visí; vyznač volný průlet
        ctx.lineWidth = 7; ctx.strokeStyle = SAFE(0.55 + 0.25 * Math.sin(w.t * 0.3));
        ctx.beginPath(); ctx.arc(w.x, w.y, w.rad, w.gap - w.gapW, w.gap + w.gapW); ctx.stroke();
        ctx.lineWidth = 2; ctx.strokeStyle = WARN(0.25 + k * 0.35);
        ctx.beginPath(); ctx.arc(w.x, w.y, w.rad, w.gap + w.gapW, w.gap - w.gapW + TAU); ctx.stroke();
        break;
      case 'spiral':
        ctx.lineWidth = 4; ctx.strokeStyle = WARN(0.3 + k * 0.45);
        for (let i = 0; i < w.arms; i++) {
          ctx.beginPath();
          for (let j = 0; j <= 10; j++) { const q = j / 10, a = w.base + i / w.arms * TAU + q * 0.85, d = r * 1.1 + q * k * 230; ctx.lineTo(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d); }
          ctx.stroke();
        }
        break;
      case 'blink':
        _zone(ctx, w.x, w.y, blinkR(), k);
        _rays(ctx, w.x, w.y, w.n, w.off, k, r);
        ctx.setLineDash([3, 12]); ctx.lineWidth = 3; ctx.strokeStyle = EDGE(0.35 * (1 - k) + 0.1);
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(w.x, w.y); ctx.stroke();
        break;
      case 'roar':
        _zone(ctx, b.x, b.y, roarR(), k);
        _rays(ctx, b.x, b.y, w.n, w.off, k, r);
        ctx.setLineDash([5, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = WARN(0.15 + k * 0.3);   // druhý kruh jde mezerami prvního
        for (let i = 0; i < w.n; i++) _line(ctx, b.x, b.y, w.off + (i + 0.5) / w.n * TAU, r * 1.4, r * (1.4 + k * 2));
        break;
      case 'breath': {
        const g = ctx.createRadialGradient(b.x, b.y, r * 0.6, b.x, b.y, reach);
        g.addColorStop(0, WARN(0.16 + k * 0.24)); g.addColorStop(1, WARN(0));
        ctx.fillStyle = g; _wedge(ctx, b.x, b.y, w.a, w.half + 0.05, reach); ctx.fill();
        ctx.strokeStyle = lock ? EDGE(0.65) : WARN(0.45); ctx.lineWidth = 2;
        [-1, 1].forEach(q => _line(ctx, b.x, b.y, w.a + q * (w.half + 0.05), r, reach * 0.7));
        const s0 = w.a - w.dir * w.half; ctx.lineWidth = 4; ctx.strokeStyle = EDGE(0.4 + k * 0.4);   // odkud kam oheň přejede
        ctx.beginPath(); ctx.arc(b.x, b.y, r * 2.4, s0, s0 + w.dir * w.half * 2 * k, w.dir < 0); ctx.stroke();
        break;
      }
      case 'dash': {
        ctx.translate(b.x, b.y); ctx.rotate(w.a);
        const h = r * 0.9, g = ctx.createLinearGradient(0, 0, w.len, 0);
        g.addColorStop(0, WARN(0.12 + k * 0.22)); g.addColorStop(1, WARN(0.05 + k * 0.1));
        ctx.fillStyle = g; ctx.fillRect(0, -h, w.len, h * 2);
        ctx.strokeStyle = lock ? EDGE(0.7) : WARN(0.45); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(w.len, -h); ctx.moveTo(0, h); ctx.lineTo(w.len, h); ctx.stroke();
        ctx.lineWidth = 5; ctx.lineJoin = 'round';
        for (let d = r * 1.3; d < w.len - 10; d += 64) {   // šipky se rozsvěcují k cíli
          ctx.strokeStyle = EDGE(d / w.len < k ? 0.75 : 0.16);
          ctx.beginPath(); ctx.moveTo(d - 11, -h * 0.4); ctx.lineTo(d + 11, 0); ctx.lineTo(d - 11, h * 0.4); ctx.stroke();
        }
        break;
      }
      case 'swarm':
        for (let i = 0; i < w.n; i++) {
          const p = _swarmSpot(w, i), q = Utils.clamp(k * w.n - i, 0, 1);
          if (q <= 0) continue;
          ctx.globalAlpha = 0.4 + 0.5 * q; Shot.draw(ctx, p.x, p.y, 7 * q, p.a, 'orb'); ctx.globalAlpha = 1;
          ctx.strokeStyle = WARN(0.5 * q); ctx.lineWidth = 2; _line(ctx, p.x, p.y, p.a, 16, 16 + 44 * q);
        }
        break;
      case 'well': {                 // vír: čáry se stahují dovnitř, kruh ukazuje, odkud utéct
        _zone(ctx, b.x, b.y, wellR(), k, 0.4); ctx.strokeStyle = WARN(0.5); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, wellR() * k, 0, TAU); ctx.stroke();   // loď i boss musí být v kruhu vidět
        ctx.lineWidth = 3;
        for (let i = 0; i < 14; i++) {
          const q = (1 - (clock * 0.014 + i * 0.37) % 1), d0 = r * 0.9 + q * wellR() * 1.25, a0 = i / 14 * TAU + (1 - q) * 1.5; ctx.strokeStyle = EDGE(0.55 * Math.sin(q * Math.PI));
          ctx.beginPath(); for (let j = 0; j < 5; j++) { const d = d0 + j * 13, g = a0 - j * 0.07; ctx.lineTo(b.x + Math.cos(g) * d, b.y + Math.sin(g) * d); } ctx.stroke();
        }
        break;
      }
      case 'roll': _drawPath(ctx, [b, ...w.pts], k, lock || w.t <= w.max * 0.5); break;
      case 'orbits': {               // petrolejová výseč = tudy se proletí první kruh, šipky ukazují, kam se mezera posouvá
        _rays(ctx, b.x, b.y, 0, 0, k, r);
        const g = ctx.createRadialGradient(b.x, b.y, r, b.x, b.y, 560); g.addColorStop(0, SAFE(0.30 + k * 0.15)); g.addColorStop(1, SAFE(0));
        ctx.fillStyle = g; _wedge(ctx, b.x, b.y, w.gap, w.half, 560); ctx.fill();
        ctx.lineWidth = 6; for (let i = 0; i < w.left; i++) { const c = w.gap + w.turn * i, R = r * (1.45 + i * 0.36); ctx.strokeStyle = SAFE((i ? 0.5 : 0.95) - i * 0.06); ctx.beginPath(); ctx.arc(b.x, b.y, R, c - w.half, c + w.half); ctx.stroke(); }
        ctx.lineWidth = 2.5; ctx.strokeStyle = WARN(0.3 + k * 0.45); ctx.beginPath(); ctx.arc(b.x, b.y, r * 1.45, w.gap + w.half, w.gap - w.half + TAU); ctx.stroke();
        break;
      }
      case 'curtain': {
        const y0 = -200, h = window.innerHeight + 400;
        ctx.fillStyle = WARN(0.07 + k * 0.13);
        w.lanes.forEach(x => ctx.fillRect(x - w.step * 0.22, y0, w.step * 0.44, h));
        ctx.fillStyle = SAFE(0.14 + 0.05 * Math.sin(w.t * 0.3)); ctx.fillRect(w.safe - w.safeW / 2, y0, w.safeW, h);
        ctx.fillStyle = SAFE(0.8); ctx.fillRect(w.safe - w.safeW / 2, y0, 2.5, h); ctx.fillRect(w.safe + w.safeW / 2 - 2.5, y0, 2.5, h);
        ctx.strokeStyle = EDGE(0.3 + k * 0.4); ctx.lineWidth = 3;
        w.lanes.forEach(x => { const y = window.innerHeight * 0.12 + k * 60; ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x, y + 9); ctx.lineTo(x + 8, y); ctx.stroke(); });
        break;
      }
    }
    ctx.restore();
  }

  // Dráha kutálení: každý úsek je obrys široký jako ulita, šipky běží ve směru letu. Úsek, který přijde dřív, svítí víc
  function _drawPath(ctx, pts, k, lock) {
    const h = b.size * 0.98, len = pts.slice(1).map((p, i) => Utils.dist(p.x, p.y, pts[i].x, pts[i].y) || 1), tot = len.reduce((q, d) => q + d, 0); let from = 0;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    len.forEach((d, i) => {
      const q = pts[i], g = Math.atan2(pts[i + 1].y - q.y, pts[i + 1].x - q.x), v = 1 / (1 + i * 0.75);
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(g);
      ctx.beginPath(); ctx.arc(d, 0, h, -Math.PI / 2, Math.PI / 2); ctx.lineTo(0, h); ctx.arc(0, 0, h, Math.PI / 2, -Math.PI / 2); ctx.closePath();
      ctx.fillStyle = WARN((0.05 + k * 0.08) * v); ctx.fill(); ctx.strokeStyle = lock ? EDGE(0.7 * v) : WARN(0.6 * v); ctx.lineWidth = 2.5; ctx.stroke();
      ctx.lineWidth = 5; for (let e = 44; e < d - 16; e += 66) { ctx.strokeStyle = EDGE(((from + e) / tot < k ? 0.8 : 0.16) * v); ctx.beginPath(); ctx.moveTo(e - 11, -18); ctx.lineTo(e + 11, 0); ctx.lineTo(e - 11, 18); ctx.stroke(); }
      ctx.restore(); from += d;
    });
    ctx.restore();
  }
  // Padající hvězda: kruh dopadu se plní, hvězda se do něj snáší
  function _drawStars(ctx) {
    stars.forEach(q => {
      const k = 1 - q.t / q.max; _zone(ctx, q.x, q.y, starR(), k);
      const h = (1 - k) * (1 - k) * 420, x = q.x + h * 0.5, y = q.y - h; Glow.draw(ctx, x, y, 16 + 22 * k, '#ffd9a0', 0.9);
      ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = EDGE(0.5 * k); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 26, y - 52); ctx.stroke(); ctx.restore();
    });
  }
  // Zamířený kámen: čára ukazuje, kudy poletí
  function _drawAim(ctx, q) {
    if (q.hold > 46) return; const a = Utils.angleTo(q.x, q.y, q.tx, q.ty), k = 1 - q.hold / 46;
    ctx.save(); ctx.lineCap = 'round'; ctx.setLineDash(q.hold > LOCK ? [10, 12] : []); ctx.strokeStyle = q.hold > LOCK ? WARN(0.2 + k * 0.5) : EDGE(0.85); ctx.lineWidth = q.hold > LOCK ? 2.5 : 4; _line(ctx, q.x, q.y, a, 20, 60 + 420 * k); ctx.restore();
  }

  function _drawBeams(ctx) {
    const y0 = -200, h = window.innerHeight + 400;
    beams.forEach(l => {
      if (l.warn > 0) {
        const k = 1 - Math.min(1, l.warn / l.warnMax);
        if (l.sweep) {               // celá plocha, kterou paprsek přejede, a směr
          const len = l.vx * l.sweep, d = Math.sign(l.vx), g = ctx.createLinearGradient(l.x, 0, l.x + len, 0);
          g.addColorStop(0, WARN(0.16 + k * 0.1)); g.addColorStop(1, WARN(0.03));
          ctx.fillStyle = g; ctx.fillRect(Math.min(l.x, l.x + len), y0, Math.abs(len), h);
          ctx.lineWidth = 4; ctx.lineCap = 'round';
          for (let i = 0; i < 4; i++) for (let y = 0.2; y < 1; y += 0.3) {
            const x = l.x + len * (i + 0.6) / 4, yy = window.innerHeight * y;
            ctx.strokeStyle = EDGE((i + 1) / 4 <= k + 0.1 ? 0.6 : 0.14);
            ctx.beginPath(); ctx.moveTo(x - d * 9, yy - 14); ctx.lineTo(x + d * 9, yy); ctx.lineTo(x - d * 9, yy + 14); ctx.stroke();
          }
          ctx.lineCap = 'butt';
        }
        ctx.fillStyle = WARN(0.09 + k * 0.16);
        ctx.fillRect(l.x - l.w / 2, y0, l.w, h);
        ctx.fillStyle = EDGE(0.35 + k * 0.5);
        ctx.fillRect(l.x - l.w / 2, y0, 2, h); ctx.fillRect(l.x + l.w / 2 - 2, y0, 2, h);
        ctx.fillRect(l.x - 1 - k * 2, y0, 2 + k * 4, h);
      } else {
        const a = Math.min(1, l.live / 12), g = ctx.createLinearGradient(l.x - l.w, 0, l.x + l.w, 0);
        g.addColorStop(0, 'rgba(233,116,84,0)'); g.addColorStop(0.25, `rgba(233,116,84,${0.7 * a})`);
        g.addColorStop(0.42, `rgba(255,236,200,${a})`); g.addColorStop(0.58, `rgba(255,236,200,${a})`);
        g.addColorStop(0.75, `rgba(233,116,84,${0.7 * a})`); g.addColorStop(1, 'rgba(233,116,84,0)');
        ctx.fillStyle = g; ctx.fillRect(l.x - l.w, y0, l.w * 2, h);
      }
    });
  }

  // Zrání miny: kruh se stahuje, ke konci ukáže směry střepin
  function _drawFuse(ctx, m) {
    const k = 1 - Utils.clamp(m.fuse / 95, 0, 1);
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = EDGE(0.3 + k * 0.6); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(m.x, m.y, 15 + (1 - k) * 30, 0, TAU); ctx.stroke();
    if (!(m.safe > 0)) _zone(ctx, m.x, m.y, mineR(), k);
    if (k > 0.5) {
      ctx.strokeStyle = WARN((k - 0.5) * 1.6); ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) _line(ctx, m.x, m.y, m.seed + i / 6 * TAU, 18, 18 + (k - 0.5) * 110);
    }
    ctx.restore();
  }

  function _drawName(ctx) {
    if (!wind) return;
    const k = Math.min(1, (wind.max - wind.t) / 8), top = b.y - b.size * 1.75, y = top < 130 ? b.y + b.size * 1.9 : top;
    ctx.save(); ctx.globalAlpha = k; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = `800 17px ${Utils.WORD}`; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,16,20,0.85)';
    ctx.strokeText(wind.name, b.x, y); ctx.fillStyle = '#ffd6b2'; ctx.fillText(wind.name, b.x, y);
    ctx.restore();
  }

  // ─── Draw ─────────────────────────────────────────────────────────────────
  function draw(ctx, frameCount) {
    if (!active) return;

    _drawBeams(ctx); _drawBlasts(ctx); if (stars.length) _drawStars(ctx);
    if (roll) _drawPath(ctx, [b, ...roll.pts.slice(roll.i)], 1, true);
    if (wind) _drawWind(ctx);

    bullets.forEach(bul => {
      if (bul.mine) _drawFuse(ctx, bul);
      if (bul.orb && bul.hold > 0) _drawAim(ctx, bul);
      if (GFX.on && (bul.mine || bul.stone)) return;   // mina i kámen mají 3D model
      const a = bul.hold > 0 ? Utils.angleTo(bul.x, bul.y, bul.tx, bul.ty) : Math.atan2(bul.vy, bul.vx);
      ctx.globalAlpha = bul.hold > 0 ? 0.75 : 1;
      Shot.draw(ctx, bul.x, bul.y, bul.size, a, bul.style || 'orb');
    });
    ctx.globalAlpha = 1;
    _drawName(ctx);

    if (GFX.on) {   // tělo kreslí 3D vrstva, tady jen doznívá otřes a záblesk
      b.shakeX *= 0.7;
      if (b.hitFlash > 0) b.hitFlash--;
      return;
    }

    ctx.save();
    ctx.translate(b.x + b.shakeX, b.y);
    if (kind !== 'crystal') ctx.rotate(b.face - Math.PI / 2);
    const wk = _charge();
    ctx.scale(1 + wk * 0.12 - recoil * 0.1, 1 - wk * 0.14 + recoil * 0.18);
    b.shakeX *= 0.7;

    const pulse     = 0.65 + 0.35 * Math.sin(frameCount * (phase === 2 ? 0.14 : 0.06));
    _drawSimple(ctx, pulse, frameCount);
    ctx.restore();
  }

  return {
    spawn, pose, arrive, clear, update, draw, shift,
    checkPlayerBulletHit, asBossTarget, takeDamage,
    get active()   { return active; },
    get defeated() { return defeated; },
    get hp()       { return b.hp || 0; },
    get maxHp()    { return b.maxHp || CFG_B.HP; },
    get phase()    { return phase; },
    get view()     { return active ? { b, bullets, phase, kind, beams, color: KINDS[kind].cream, wind, charge: _charge(), recoil, face: b.face, breath, dash, roll, stars, blasts } : null; },
    get name()     { return KINDS[kind].name; },
    get hitBy()    { return hitBy; },
    get entering() { return active && !entryDone; },
  };
})();
