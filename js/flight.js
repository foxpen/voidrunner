// ─── VOID RUNNER — PRŮLET ASTEROIDY ─────────────────────────────────────────
// Jediné kolo s kamerou za lodí. Má vlastní prostor: X doprava, Y dolů, Z do
// dálky, loď je v Z = 0. Kreslí se stejnými modely jako zbytek hry, jen se
// každý promítne podle vzdálenosti. HUD, životy, dash a karty zůstávají.

const Flight = (() => {
  const C = CFG.FLIGHT;
  let on = false, live = false, view = 0, t = 0, dist = 0, V = 0, next = 0, gateAt = 0, fire = 0, k0 = 1, W = 1, H = 1;
  let rocks = [], gates = [], bolts = [], dust = [], gate = { X: 0, Y: 0 }, passed = 0, seen = 0, done = false;
  let st = '', hyper = false, stab = 1, hold = 0, scrape = 0;
  let jt = -1, stars = [], stretch = 0, white = 0, swapped = false;   // hyperskok po bossovi: jt = snímek, -1 = neběží
  const ship = { side: false, Z: 0, X: 0, Y: 0, vx: 0, vy: 0, bank: 0 }, cam = { X: 0, Y: 0 }, aim = { X: 0, Y: 0, x: 0, y: 0 };

  function reset() { if (jt >= 0) { Audio.hush(); Audio.jumpMusic(null); } on = live = done = swapped = false; view = 0; jt = -1; st = ''; stretch = white = ship.Z = 0; ship.side = false; stars = []; rocks = []; gates = []; bolts = []; }

  function begin() {
    reset(); on = true; t = dist = passed = seen = 0; V = C.SPEED * 0.4; next = 500; gateAt = C.GATE * 0.8; fire = 0;
    ship.X = ship.Y = ship.vx = ship.vy = ship.bank = 0; cam.X = 0; cam.Y = -C.ABOVE; gate = { X: 0, Y: 0 };
    dust = Array.from({ length: 60 }, () => ({ X: (Math.random() - 0.5) * 2200, Y: (Math.random() - 0.5) * 1500, Z: Math.random() * C.FAR * 0.6 }));
    for (let i = 0; i < 26; i++) _rock((Math.random() - 0.5) * 3000, (Math.random() < 0.5 ? -1 : 1) * (470 + Math.random() * 700), 900 + Math.random() * (C.FAR - 900), 60 + Math.random() * 110);
  }

  // ── Hyperskok: loď v hlubokém vesmíru → počítač najde bod skoku → odpočet za lodí, hvězdy se natahují → helma → bílo → tunel → bílo → nové místo ──
  const J = C.JUMP, HY = C.HYPER;
  function jump(tunnel) {
    reset(); on = true; jt = 0; st = 'calm'; hyper = tunnel; dust = []; V = 0; view = 0; dist = 0; stab = 1; _center();
    stars = Array.from({ length: 300 }, () => ({ a: Math.random() * Math.PI * 2, r: 0.05 + Math.random() ** 0.7 * 1.1, v: 0.5 + Math.random(), x: Math.random(), y: Math.random(), w: 0.45 + Math.random() ** 4 * 3.4, c: Math.random() < 0.6 ? '#eef8ff' : Math.random() < 0.6 ? '#9fdcec' : '#ffe2ae' }));
    Audio.sfx('calm'); Audio.jumpMusic(0.15);
  }
  function _center() { ship.X = ship.Y = ship.Z = ship.vx = ship.vy = ship.bank = 0; ship.side = false; cam.X = 0; cam.Y = -C.ABOVE; aim.X = aim.Y = 0; }
  function _to(s) { st = s; jt = 0; }
  const SHIP_T = () => J.COUNT * J.TICK - (GFX.on ? J.HELM : 0);   // jak dlouhá část odpočtu je na lodi
  // V klidu po bossovi se přeskočit nedá: hráč ještě kliká z boje
  function skip() { if (st === 'lock' && jt > 20 || st === 'count' || st === 'helm' && jt > 12) _go(); }
  function _go() { _to('go'); view = 1; Audio.hush(); Audio.jumpMusic(0.84); Audio.sfx('jump'); }
  // Kolik zbývá na odpočtu, 0 = neběží
  function _left() { return Math.max(0, Math.ceil(_rest() / J.TICK)); }
  function _rest() { return st === 'count' ? J.COUNT * J.TICK - jt : st === 'helm' ? J.HELM - jt : 0; }
  let said = 0;
  function _tick() { const n = _left(); if (n && n !== said) { said = n; Audio.say(['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'][n]); Audio.sfx('count'); } }
  window.addEventListener('pointerdown', e => { if (!paused && !(e.target && e.target.closest && e.target.closest('button'))) skip(); });
  window.addEventListener('keydown', e => { if (!paused && !e.repeat && ['Space', 'Enter', 'ShiftLeft', 'ShiftRight'].includes(e.code)) skip(); });

  // Dráha tunelu: stejný vzorec má shader v gfx-hyper.js
  function path(s) { return [620 * Math.sin(s / 2500) + 260 * Math.sin(s / 1130 + 2), 330 * Math.sin(s / 1900 + 1) + 150 * Math.sin(s / 970)]; }
  function slope(s) { return [620 / 2500 * Math.cos(s / 2500) + 260 / 1130 * Math.cos(s / 1130 + 2), 330 / 1900 * Math.cos(s / 1900 + 1) + 150 / 970 * Math.cos(s / 970)]; }

  function _jumpStep() {
    const r = (a, b) => Utils.clamp((jt - a) / (b - a), 0, 1), calm = _calmCamera ? 0.2 : 1; jt++;
    let goal = 0;
    if ((st === 'count' || st === 'helm') && jt % 30 === 0) Audio.jumpMusic(0.48 + 0.34 * (1 - _rest() / (J.COUNT * J.TICK)));   // hudba houstne s odpočtem
    if (Input.pad && Input.pad.a) skip();
    if (st === 'calm') {   // střih přes černou na loď v dálce
      if (jt >= 18) { view = 1; _wide((jt - 18) / (J.CALM + J.LOCK)); }
      if (jt >= J.CALM) { _to('lock'); Audio.jumpMusic(0.32); Audio.sfx('lock'); Audio.say('Jump point located.'); }
    } else if (st === 'lock') {
      _wide((J.CALM - 18 + jt) / (J.CALM + J.LOCK));
      if (jt === Math.round(J.LOCK * 0.5)) Audio.say('Initiating jump sequence.');
      if (jt >= J.LOCK) { _to('count'); said = 0; Audio.sfx('spool'); }
    } else if (st === 'count') {
      _shot(r(0, SHIP_T() + 20)); stretch = 0.3 * r(20, SHIP_T()) ** 1.7 * calm; _tick();
      if (jt >= SHIP_T()) { if (GFX.on) _to('helm'); else _go(); }
    } else if (st === 'helm') {
      stretch = (0.16 + 0.6 * r(0, J.HELM) ** 1.7) * calm; _tick();
      if (jt >= J.HELM) _go();
    } else if (st === 'go') {
      view = 1; stretch = (0.55 + 0.45 * r(0, J.GO) ** 1.6) * calm; goal = jt > J.GO - 26 ? 1 : 0;
      _shot(1); ship.Z += r(J.GO - 34, J.GO) ** 2.4 * 2600 * calm;
      if (jt >= J.GO + 6) { if (hyper) _enter(); else _land(); }
    } else if (st === 'tunnel') {
      const end = stab <= 0 || dist >= HY.LENGTH; goal = end ? 1 : 0; live = !end && Rounds.phase === 'JUMP'; _tunnel();
      if (end && white >= 1 && ++hold > 5) _land();
    } else {
      stretch = (1 - r(0, 22)) ** 2 * calm; view = 1 - r(J.OUT * 0.45, J.OUT);
      ship.Z = -170 * (1 - r(0, J.OUT * 0.45)) ** 3 * calm;
      if (jt >= J.OUT) { reset(); return; }
    }
    white = Utils.clamp(white + (goal ? 1 / 24 : -1 / 44), 0, 1);
    if (stretch > 0) stars.forEach(s => { s.r *= 1 + (0.003 + stretch * 0.07) * s.v * (0.7 + Math.min(1, s.w / 2.4) * 0.6); if (s.r > 1.5) { s.r = 0.04 + Math.random() * 0.3; s.a = Math.random() * Math.PI * 2; } });
    if (st !== 'tunnel') Player.update(W, H, { x: 0, y: 0 }, activePU, null);
    _place();
  }
  // Loď v hlubokém vesmíru z boku: letí zleva doprava, hvězdy vepředu ubíhají proti ní
  function _wide(k) {
    const w = Math.min(1, W / H / 1.6); cam.X = 0; cam.Y = -C.ABOVE;
    ship.side = true; ship.Z = 50 - 50 * k; ship.X = (-430 + 410 * k) * w; ship.Y = 52 + Math.sin(t / 60) * 4; ship.bank = 0.05 * Math.sin(t / 70);
    stars.forEach(s => { s.x -= (0.0002 + Math.min(1, s.w / 2.4) ** 2 * 0.0042) * (_calmCamera ? 0.3 : 1); if (s.x < -0.03) { s.x = 1.03; s.y = Math.random(); } });
  }
  // Záběr na loď: kamera pomalu najíždí a klouže kolem ní, k = 0 až 1
  function _shot(k) {
    const e = k * k * (3 - 2 * k), m = _calmCamera ? 0.3 : 1;
    ship.side = false; ship.Z = (-40 - 110 * e) * m; ship.X = 0; cam.X = (-30 + 52 * e) * m; cam.Y = -C.ABOVE + 52 * e * m;
    ship.bank = (0.24 - 0.34 * e) * m; ship.Y = Math.sin(t / 46) * 3;
  }
  function _enter() {
    _to('tunnel'); _center(); stretch = 0; hold = 0; stab = 1; view = 1; white = 1; dist = 0; gateAt = 1900; V = HY.SPEED; passed = 0;
    if (!_calmCamera) { shakeTime = 14; shakeIntensity = 6; }
    Audio.jumpMusic(1, true);
    UI.showNotify('STAY IN THE MIDDLE OF THE TUNNEL', '#f2d488');
  }
  function _land() {
    if (hyper && stab > 0) { crystalsThisRun += HY.CRYSTALS; UI.showNotify(`NEW SYSTEM: +${HY.CRYSTALS} CRYSTALS`, '#7fcf9a'); }
    _to('out'); _center(); rocks = []; gates = []; live = false; swapped = true; white = 1; Audio.jumpMusic(0.3); Audio.sfx('blink');
    if (!_calmCamera) { shakeTime = 16; shakeIntensity = 7; }
  }

  // Let tunelem: zatáčky vynášejí loď ke stěně a stěna bere stabilitu. Na nule tě skok vyhodí
  function _tunnel() {
    const move = Input.getMove();
    if (live && Input.take('dash') && Player.startDash(move)) Audio.sfx('dash');
    Player.update(W, H, live ? move : { x: 0, y: 0 }, activePU, null);
    const s0 = slope(dist), s1 = slope(dist + V); dist += V; V += (HY.SPEED * (1 + Rounds.current * 0.02) - V) * 0.05;
    const px = -(s1[0] - s0[0]) * HY.DRIFT, py = -(s1[1] - s0[1]) * HY.DRIFT;
    ship.vx = Player.vx * C.STEER; ship.vy = Player.vy * C.STEER; ship.X += ship.vx + px; ship.Y += ship.vy + py;
    ship.bank += (Utils.clamp(ship.vx * 0.1 - px * 0.11, -1.2, 1.2) - ship.bank) * 0.1;   // naklání se do zatáčky i sama
    cam.X += (ship.X * 0.8 - cam.X) * 0.12; cam.Y += (ship.Y * 0.8 - C.ABOVE * 0.8 - cam.Y) * 0.12;
    const q = Math.hypot(ship.X, ship.Y), lim = HY.R * 0.8; scrape *= 0.85;
    if (q > lim) {
      ship.X *= lim / q; ship.Y *= lim / q; scrape = 1;
      if (live) { stab -= HY.WALL; shakeTime = Math.max(shakeTime, 6); shakeIntensity = 4; if (jt % 3 === 0) Particles.spawn(Player.x + ship.X / q * 30, Player.y + ship.Y / q * 30, '#ffd68c', 4); if (jt % 14 === 0) Audio.sfx('hit'); }
    } else if (live && q < lim * 0.7) stab = Math.min(1, stab + HY.HEAL);

    // V tunelu nic nepřekáží, jen kruhy z krystalů ukazují, kudy se dá zatáčka proletět
    while (dist + C.FAR > gateAt && gateAt < HY.LENGTH - 700) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * HY.R * 0.43;
      gates.push({ X: Math.cos(a) * d, Y: Math.sin(a) * d, Z: gateAt - dist, got: 0 }); gateAt += HY.GATE;
    }
    gates.forEach(_gate);
    gates = gates.filter(g => g.Z > -C.BACK * 0.7);
    if (live && stab <= 0) { stab = 0; live = false; UI.showNotify('JUMP COLLAPSED', '#e2604c'); if (Player.lives > 1) takeDamage(); }   // boss je poražený: poslední život tunel nevezme
  }

  // Přes obraz: stabilita a kolik zbývá do výstupu
  function drawHUD(ctx) {
    if (jt >= 0 && ['calm', 'lock', 'count', 'go'].includes(st)) {
      const bar = H * 0.1 * (st === 'calm' ? jt < 18 ? 0 : 1 : st === 'go' ? 1 - Utils.clamp((jt - 20) / 30, 0, 1) : 1);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
      const dark = st === 'calm' ? jt < 18 ? jt / 14 : 1 - (jt - 18) / 40 : st === 'count' ? 1 - jt / 9 : 0; if (dark > 0) { ctx.globalAlpha = Math.min(1, dark); ctx.fillRect(-20, -20, W + 40, H + 40); ctx.globalAlpha = 1; }
      if (st === 'lock' || st === 'count') { _drawLock(ctx); _drawCount(ctx); }
      if (st !== 'go') return;
    }
    if (st === 'helm' && jt >= 0) {
      const bar = H * 0.1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
      const k = Math.max(1 - jt / 12, 1 - (J.HELM - jt) / 5); if (k > 0) { ctx.globalAlpha = Math.min(1, k); ctx.fillRect(-20, -20, W + 40, H + 40); ctx.globalAlpha = 1; }
      ctx.save(); ctx.globalAlpha = 0.6 * Utils.clamp((jt - 20) / 20, 0, 1); ctx.font = `600 15px ${Utils.WORD}`; ctx.textAlign = 'right'; ctx.fillStyle = '#efe6d6'; ctx.fillText(Input.touchSeen ? 'tap to skip' : 'click to skip', W - 24, H - H * 0.05 + 5); ctx.restore(); _drawCount(ctx); return;
    }
    if (st !== 'tunnel' || jt < 0 || state !== STATE.PLAYING) return;
    const w = Math.min(320, W * 0.6), x = W / 2 - w / 2, y = H - (W < 560 ? 190 : 112), col = stab > 0.55 ? '#7fcf9a' : stab > 0.28 ? '#f0c24a' : '#e2604c';
    ctx.save(); ctx.lineCap = 'round';
    const line = (yy, k, c, lw) => { if (k <= 0) return; ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w * k, yy); ctx.stroke(); };
    line(y, 1, 'rgba(6,16,20,0.85)', 15); line(y, 1, 'rgba(239,230,214,0.16)', 8); line(y, stab, col, 8);
    line(y + 16, 1, 'rgba(6,16,20,0.7)', 6); line(y + 16, Math.min(1, dist / HY.LENGTH), '#8fdce0', 3);
    ctx.font = `700 15px ${Utils.WORD}`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,16,20,0.9)'; ctx.fillStyle = '#efe6d6'; ctx.lineJoin = 'round';
    ctx.strokeText('Jump stability', W / 2, y - 15); ctx.fillText('Jump stability', W / 2, y - 15); ctx.restore();
  }
  // Číslo odpočtu: na lodi i na helmě stojí na stejném místě
  function _drawCount(ctx) {
    const n = _left(); if (!n) return;
    const p = (J.TICK - (_rest() % J.TICK || J.TICK)) / J.TICK, y = H * 0.8, s = Math.min(W * 0.2, H * 0.13) * (1 + 0.22 * Math.max(0, 1 - p * 6));
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.globalAlpha = Utils.clamp((1 - p) * 5, 0, 1);
    ctx.font = `700 ${s}px ${Utils.WORD}`; ctx.lineWidth = s * 0.13; ctx.strokeStyle = 'rgba(6,16,20,0.92)'; ctx.fillStyle = n < 3 ? '#ffc46b' : '#efe6d6'; ctx.strokeText(n, W / 2, y); ctx.fillText(n, W / 2, y); ctx.restore();
  }
  // Zaměření bodu skoku: oblouky se sevřou kolem místa, kam loď letí, a dole mluví počítač
  function _drawLock(ctx) {
    const x = W / 2 - cam.X * 0.06, y = H * C.HORIZON, m = Math.min(W, H), q = st === 'count' ? 1 : Utils.clamp(jt / 70, 0, 1), e = 1 - (1 - q) ** 3, R = m * (0.42 - 0.27 * e), fade = st === 'count' ? 0 : 1;
    ctx.save(); ctx.lineCap = 'round'; ctx.globalAlpha = e * (0.35 + 0.65 * fade);
    [['rgba(6,16,20,0.75)', 7], [q >= 1 ? '#ffc46b' : '#8fdce0', 3]].forEach(([c, w]) => {
      ctx.strokeStyle = c; ctx.lineWidth = w;
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4 + (1 - e) * 2.4; ctx.beginPath(); ctx.arc(x, y, R, a - 0.42, a + 0.42); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * R * 1.08, y + Math.sin(a) * R * 1.08); ctx.lineTo(x + Math.cos(a) * R * 1.22, y + Math.sin(a) * R * 1.22); ctx.stroke(); }
    });
    if (st === 'lock') {
      const half = J.LOCK * 0.5, two = jt >= half, s = two ? 'Initiating jump sequence' : 'Jump point located', k = two ? jt - half : jt, fs = Math.min(34, W * 0.06);
      ctx.globalAlpha = Utils.clamp((jt - 6) / 12, 0, 1); ctx.font = `700 ${fs}px ${Utils.WORD}`; ctx.lineJoin = 'round'; ctx.textAlign = 'left'; ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(6,16,20,0.92)'; ctx.fillStyle = '#efe6d6';
      const show = s.slice(0, Math.ceil(k * 0.6)), x0 = W / 2 - ctx.measureText(s).width / 2; ctx.strokeText(show, x0, H * 0.81); ctx.fillText(show, x0, H * 0.81);
    }
    ctx.globalAlpha = 0.6; ctx.font = `600 15px ${Utils.WORD}`; ctx.textAlign = 'right'; ctx.fillStyle = '#efe6d6'; ctx.fillText(Input.touchSeen ? 'tap to skip' : 'click to skip', W - 24, H - H * 0.05 + 5);
    ctx.restore();
  }
  function _drawJump(ctx) {
    const cx = W / 2 - cam.X * 0.06, cy = H * C.HORIZON, R = Math.hypot(W, H) * 0.55, q = view * view * (3 - 2 * view);
    if (ship.side) {
      ctx.save(); ctx.lineCap = 'round'; const sz = 60 * project(0, 0, ship.Z).k; ctx.beginPath(); ctx.rect(-40, -40, W + 80, H + 80); ctx.ellipse(Player.x, Player.y, sz * 1.1, sz * 0.36, 0, 0, Math.PI * 2); ctx.clip('evenodd');
      stars.forEach(s => { const near = Math.min(1, s.w / 2.4), x = s.x * W, y = s.y * H; ctx.globalAlpha = 0.35 + 0.5 * near; ctx.strokeStyle = s.c; ctx.lineWidth = 0.7 + near * 1.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.5 + near * near * 26, y); ctx.stroke(); });
      ctx.restore(); return;
    }
    ctx.save(); ctx.lineCap = 'round';
    if (stretch > 0.01) {   // okolí potemní, kolem lodi měkce zůstane světlo
      const d = 0.6 * Math.min(1, stretch * 1.6), g = ctx.createRadialGradient(Player.x, Player.y, 60 * k0, Player.x, Player.y, 420 * k0); g.addColorStop(0, 'rgba(4,10,16,0)'); g.addColorStop(1, `rgba(4,10,16,${d})`);
      ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
    }
    // Hvězdy jsou za lodí: její obrys se z nich vystřihne
    const sz = 60 * project(0, 0, ship.Z).k; ctx.beginPath(); ctx.rect(-40, -40, W + 80, H + 80); ctx.ellipse(Player.x, Player.y + sz * 0.04, sz * 1.06, sz * 0.4, ship.bank * 0.6, 0, Math.PI * 2); ctx.clip('evenodd');
    // Čára se od středu rozšiřuje: vzdálený konec tenký, blízký silný. Velké w = blízká hvězda, je jasnější a rychlejší
    stars.forEach(s => {
      const a = Math.cos(s.a), b = Math.sin(s.a), near = Math.min(1, s.w / 2.4), r1 = s.r * R, r0 = r1 / (1 + stretch * (3 + near * 5) * s.v), al = q * Utils.clamp(s.r * 4 - 0.15, 0, 1) * (0.3 + 0.35 * near + 0.45 * Math.min(1, stretch * 2));
      if (al <= 0.02) return;
      const h = s.w * (0.8 + s.r * 1.5) * (1 + stretch) * 0.5 + 0.2, x1 = cx + a * r1, y1 = cy + b * r1;
      ctx.globalAlpha = Math.min(1, al); ctx.fillStyle = s.c; ctx.beginPath(); ctx.moveTo(cx + a * r0, cy + b * r0); ctx.lineTo(x1 - b * h, y1 + a * h); ctx.arc(x1, y1, h, s.a + Math.PI / 2, s.a - Math.PI / 2, true); ctx.closePath(); ctx.fill();
    });
    ctx.restore();
  }
  // Bílý záblesk přes celý obraz: roste ze středu, kam loď míří
  function drawFlash(ctx) {
    if (jt < 0 || white <= 0) return;
    const cy = H * C.HORIZON, g = ctx.createRadialGradient(W / 2, cy, 0, W / 2, cy, Math.hypot(W, H) * (0.12 + white * 1.1)), top = _calmCamera ? 0.75 : 1;
    g.addColorStop(0, `rgba(255,253,246,${top * Math.min(1, white * 1.7)})`); g.addColorStop(0.5, `rgba(236,248,252,${top * white})`); g.addColorStop(1, `rgba(190,228,240,${top * white * white})`);
    ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
  }

  // Bod v prostoru → obrazovka, k = měřítko
  function project(X, Y, Z) {
    const k = C.BACK / Math.max(24, Z + C.BACK) * k0;
    if (st === 'tunnel') { const a = path(dist + Z), b = path(dist), c = slope(dist); X += a[0] - b[0] - c[0] * Z * HY.LOOK; Y += a[1] - b[1] - c[1] * Z * HY.LOOK; }
    return { x: W / 2 + (X - cam.X) * k, y: H * C.HORIZON + (Y - cam.Y) * k, k };
  }

  function _rock(X, Y, Z, R, kind = 0) {   // kind 0 = pevný, 1 = jde rozbít, 2 = krystalový
    rocks.push({ X, Y, Z, R, kind, hp: kind === 2 ? 3 : 2, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 0.04, seed: Math.random(), hit: 0 });
  }

  function _spawn() {
    const r = Rounds.current, step = Math.max(150, C.GAP - r * 14);
    while (dist + C.FAR > next && next < C.LENGTH - 1800) {
      const Z = next - dist; next += step * (0.7 + Math.random() * 0.6);
      if (next > 1800 && next > gateAt) {   // kruh z krystalů, kolem něj věnec kamenů: díra, kterou se proletí
        gateAt = next + C.GATE;
        gate = { X: Utils.clamp(gate.X + (Math.random() - 0.5) * 620, -C.RX * 0.75, C.RX * 0.75), Y: Utils.clamp(gate.Y + (Math.random() - 0.5) * 330, -C.RY * 0.75, C.RY * 0.75) };
        gates.push({ X: gate.X, Y: gate.Y, Z, got: 0 }); seen++;
        const n = 8, a0 = Math.random() * 6;
        for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2, q = 330 + Math.random() * 60; _rock(gate.X + Math.cos(a) * q, gate.Y + Math.sin(a) * q, Z + (Math.random() - 0.5) * 220, 70 + Math.random() * 45); }
        next += 420; continue;
      }
      // Část kamenů míří přesně na loď, ať se nedá stát na místě
      const hot = Math.random() < 0.4, X = hot ? ship.X + (Math.random() - 0.5) * 200 : (Math.random() - 0.5) * C.RX * 3, Y = hot ? ship.Y + (Math.random() - 0.5) * 160 : (Math.random() - 0.5) * C.RY * 4;
      const p = Math.random(), kind = p < 0.16 ? 2 : p < 0.42 ? 1 : 0;
      _rock(X, Y, Z, kind ? 36 + Math.random() * 16 : 50 + Math.random() * (60 + r * 4), kind);
      for (let i = 0; i < 2; i++) {   // kulisa po stranách, nad a pod dráhou
        const side = Math.random() < 0.65, q = Math.random() < 0.5 ? -1 : 1;
        _rock(side ? q * (C.RX * 1.6 + Math.random() * 1100) : (Math.random() - 0.5) * 1800, side ? (Math.random() - 0.5) * 1500 : q * (C.RY * 2.4 + Math.random() * 500), Z + (i - 0.5) * 150, 80 + Math.random() * 130);
      }
    }
  }

  function _break(o) {
    o.dead = true;
    const p = project(o.X, o.Y, o.Z), big = Utils.clamp(o.R * p.k * 1.5, 14, 120);
    Particles.spawnExplosion(p.x, p.y, big); Audio.sfx('explode', { x: p.x, size: o.R });
    killsThisRun++; score += 40; Ultimate.addCharge(1); gainXp(o.kind === 2 ? 3 : 1);
    if (o.kind === 2) { crystalsThisRun += 1; Particles.spawn(p.x, p.y, '#f2d488', 14); Audio.sfx('gem'); }
  }

  // Aktivní věc Tlaková vlna: křehké kameny kolem rozbije, pevné odhodí z dráhy
  function push() {
    rocks.forEach(o => {
      const x = o.X - ship.X, y = o.Y - ship.Y, d = Math.hypot(x, y) || 1; if (o.Z > 2200 || o.Z < 0 || d > 520) return;
      if (o.kind) _break(o); else { o.X += x / d * 320; o.Y += y / d * 320; }
    });
  }

  function _shoot() {
    if (++fire % C.FIRE) return;
    bolts.push({ X: ship.X, Y: ship.Y - 4, Z: 40, dx: (aim.X - ship.X) / C.AIM_Z * C.BOLT, dy: (aim.Y - ship.Y) / C.AIM_Z * C.BOLT, dead: false });
    Audio.sfx('shoot');
  }

  function _gate(g) {
    const z0 = g.Z; g.Z -= V; if (g.got) g.got++;
    if (z0 > 0 && g.Z <= 0) {
      if (Math.hypot(g.X - ship.X, g.Y - ship.Y) < C.RING + 14) {
        g.got = 1; passed++; crystalsThisRun += C.RING_CRYSTALS; score += 150; gainXp(3 + Rounds.current); Audio.sfx('pickup');
        Particles.spawn(Player.x, Player.y, '#f2d488', 22); Particles.spawnWord(Player.x, Player.y - 60, `+${C.RING_CRYSTALS}`, '#f2d488', 30);
      }
    }
  }

  // Zaměřovač: myš nebo pravá páčka, jinak se přitáhne k nejbližšímu cíli
  function _aim() {
    const a = Input.getAim(); let X = ship.X, Y = ship.Y;
    if (a && a.x !== undefined) { const k = C.BACK / (C.AIM_Z + C.BACK) * k0; X = cam.X + (a.x - W / 2) / k; Y = cam.Y + (a.y - H * C.HORIZON) / k; }
    else if (a) { X += a.dx * 700; Y += a.dy * 450; }
    else {
      let best = 420;
      rocks.forEach(o => { if (!o.kind || o.Z < 250 || o.Z > 2600) return; const d = Math.hypot(o.X - ship.X, o.Y - ship.Y) + o.Z * 0.05; if (d < best) { best = d; X = ship.X + (o.X - ship.X) * C.AIM_Z / o.Z; Y = ship.Y + (o.Y - ship.Y) * C.AIM_Z / o.Z; } });
    }
    const s = a ? 0.5 : 0.18; aim.X += (X - aim.X) * s; aim.Y += (Y - aim.Y) * s;
  }

  function step(w, h) {
    W = w; H = h; k0 = Utils.clamp(Math.min(W * 1.5, H * 1.3) / 900, 0.4, 1.3); t++;
    if (jt >= 0) { _jumpStep(); return; }
    live = Rounds.phase === 'PLAYING' && !done;
    const leaving = Rounds.phase === 'INTERMISSION' || Rounds.phase === 'UPGRADE';
    view = Utils.clamp(view + (leaving ? -0.03 : 0.022), 0, 1);
    if (leaving && view <= 0) { reset(); return; }

    // Rychlost, setrvačnost a dash řeší Player; tady se jen přenesou do prostoru
    const move = Input.getMove();
    if (live && Input.take('dash') && Player.startDash(move)) { Audio.sfx('dash'); }
    Player.update(W, H, move, activePU, null);
    ship.vx = Player.vx * C.STEER; ship.vy = Player.vy * C.STEER;
    ship.X = Utils.clamp(ship.X + ship.vx, -C.RX, C.RX); ship.Y = Utils.clamp(ship.Y + ship.vy, -C.RY, C.RY);
    ship.bank += (Utils.clamp(ship.vx * 0.07, -1, 1) - ship.bank) * 0.14;
    cam.X += (ship.X * 0.8 - cam.X) * 0.12; cam.Y += (ship.Y * 0.72 - C.ABOVE - cam.Y) * 0.12;

    const want = C.SPEED * (1 + Rounds.current * 0.025) * (live ? 1 : leaving ? 1.6 : 0.5) * (activePU.slow > 0 ? 0.5 : 1) * (activePU.speed > 0 ? 1.25 : 1);
    V += (want - V) * 0.03;
    if (live) { dist += V; _spawn(); }
    _aim(); if (live) _shoot();

    const hitR = C.HIT;
    rocks.forEach(o => {
      const z0 = o.Z; o.Z -= V; o.rot += o.spin; o.hit *= 0.8;
      if (!live || Player.invincible > 0) return;
      const reach = o.R * 0.55;
      if (o.Z < reach && z0 > -reach && Math.hypot(o.X - ship.X, o.Y - ship.Y) < o.R * 0.8 + hitR) { takeDamage(); if (o.kind) _break(o); }
    });
    bolts.forEach(b => {
      const z0 = b.Z; b.Z += C.BOLT; b.X += b.dx; b.Y += b.dy;
      for (const o of rocks) {
        if (o.dead || o.Z < z0 - o.R - V || o.Z > b.Z + o.R) continue;
        if (Math.hypot(o.X - b.X, o.Y - b.Y) > o.R + (o.kind ? 26 : 0)) continue;
        b.dead = true; o.hit = 1;
        if (o.kind && --o.hp <= 0) _break(o); else { const p = project(b.X, b.Y, o.Z); if (p.k > 0.1) Particles.spawn(p.x, p.y, o.kind ? '#f2d488' : '#8fa3ad', 3); }
        break;
      }
    });
    gates.forEach(_gate);
    dust.forEach(d => { d.Z -= V * 1.1; if (d.Z < -C.BACK * 0.6) { d.Z += C.FAR * 0.6; d.X = cam.X + (Math.random() - 0.5) * 2200; d.Y = cam.Y + (Math.random() - 0.5) * 1500; } });
    rocks = rocks.filter(o => !o.dead && o.Z > -C.BACK * 0.72); gates = gates.filter(g => g.Z > -C.BACK * 0.7); bolts = bolts.filter(b => !b.dead && b.Z < 3200);

    _place();
    if (live && dist >= C.LENGTH) { done = true; live = false; }
  }

  // Player stojí na obrazovce tam, kde je loď vidět: zásahy a jiskry tak sedí
  function _place() {
    const p = project(ship.X, ship.Y, ship.Z), e = view * view * (3 - 2 * view);
    Player.shift(Player.x - (W / 2 + (p.x - W / 2) * e), Player.y - (H / 2 + (p.y - H / 2) * e));
  }

  // Bez 3D: kameny jako malované oblázky, odzadu dopředu
  function _draw2D(ctx) {
    const g = ctx.createRadialGradient(W / 2, H * C.HORIZON, 0, W / 2, H * C.HORIZON, W * 0.7);
    g.addColorStop(0, '#3a2a1c'); g.addColorStop(0.35, '#141a20'); g.addColorStop(1, '#07090c'); ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
    if (st === 'tunnel') for (let i = 22; i > 0; i--) { const Z = i * 240 - dist % 240, p = project(0, 0, Z); ctx.strokeStyle = `rgba(110,200,206,${0.6 - i * 0.022})`; ctx.lineWidth = Math.max(1, 12 * p.k); ctx.beginPath(); ctx.arc(p.x, p.y, HY.R * p.k, 0, Math.PI * 2); ctx.stroke(); }
    rocks.slice().sort((a, b) => b.Z - a.Z).forEach(o => {
      const p = project(o.X, o.Y, o.Z), r = o.R * p.k, f = Utils.clamp(1 - o.Z / C.FAR, 0.1, 1);
      ctx.save(); ctx.globalAlpha = f; ctx.translate(p.x, p.y); ctx.rotate(o.rot); ctx.beginPath();
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, q = r * (0.8 + 0.25 * Math.sin(i * 7.3 + o.seed * 40)); ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      ctx.closePath(); ctx.fillStyle = o.hit > 0.3 ? '#efe6d6' : o.kind === 2 ? '#b08a3c' : o.kind ? '#8a5a3c' : '#4b545c'; ctx.fill(); ctx.lineWidth = Math.max(1, r * 0.06); ctx.strokeStyle = '#0a0d10'; ctx.stroke(); ctx.restore();
    });
    gates.forEach(q => { const p = project(q.X, q.Y, q.Z); ctx.strokeStyle = '#f2c75c'; ctx.lineWidth = Math.max(1, 9 * p.k); ctx.beginPath(); ctx.arc(p.x, p.y, C.RING * p.k, 0, Math.PI * 2); ctx.stroke(); });
    if (state === STATE.PLAYING) {
      ctx.save(); ctx.translate(Player.x, Player.y); ctx.rotate(ship.bank * 0.5); const s = 60 * project(0, 0, ship.Z).k; ctx.fillStyle = '#4aaee6'; ctx.strokeStyle = '#0a0d10'; ctx.lineWidth = 3;
      ctx.beginPath(); [[0, -0.35], [0.3, 0], [1, 0.2], [0.3, 0.3], [-0.3, 0.3], [-1, 0.2], [-0.3, 0]].forEach(v => ctx.lineTo(v[0] * s, v[1] * s)); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
  }

  function draw(ctx) {
    if (!GFX.on) _draw2D(ctx);
    if (jt >= 0) { if (st !== 'tunnel' && st !== 'helm') _drawJump(ctx); return; }
    ctx.save(); ctx.lineCap = 'round';
    // Prach kolem lodi: čím blíž, tím delší čára. Dělá pocit rychlosti
    dust.forEach(d => {
      const a = project(d.X, d.Y, d.Z), b = project(d.X, d.Y, d.Z + V * 3.2); if (a.k > 2.4 * k0) return;
      ctx.strokeStyle = `rgba(206,226,226,${Utils.clamp(0.5 - d.Z / 6500, 0.05, 0.42) * view})`; ctx.lineWidth = Utils.clamp(a.k * 1.7, 0.5, 2.6);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });
    const col = CFG.WEAPONS.basic.color;
    bolts.forEach(b => [-1, 1].forEach(s => {
      const o = s * 24 * Math.max(0, 1 - b.Z / C.AIM_Z), p = project(b.X + o, b.Y, b.Z), q = project(b.X + o - b.dx, b.Y - b.dy, b.Z - C.BOLT);
      Glow.draw(ctx, p.x, p.y, Math.max(7, 30 * p.k), col, 0.7);
      [['rgba(6,16,20,0.75)', 17, 5], [col, 11, 3], ['#eafff9', 5, 1.3]].forEach(([c, w, min]) => { ctx.strokeStyle = c; ctx.lineWidth = Math.max(min, w * p.k); ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(p.x, p.y); ctx.stroke(); });
    }));
    // Zaměřovač v dálce, tenčí čtverec uprostřed dráhy ukazuje, kudy střela letí
    if (live && state === STATE.PLAYING) {
      const m = project(aim.X, aim.Y, C.AIM_Z), n = project((aim.X + ship.X) / 2, (aim.Y + ship.Y) / 2, C.AIM_Z / 2);
      [[m, 19], [n, 11]].forEach(([p, r], i) => [['rgba(6,16,20,0.7)', 5], [i ? 'rgba(239,230,214,0.6)' : '#efe6d6', 2]].forEach(([c, w]) => {
        ctx.strokeStyle = c; ctx.lineWidth = w; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => { ctx.beginPath(); ctx.moveTo(p.x + x * r, p.y + y * r * 0.45); ctx.lineTo(p.x + x * r, p.y + y * r); ctx.lineTo(p.x + x * r * 0.45, p.y + y * r); ctx.stroke(); });
      }));
    }
    ctx.restore();
  }

  return {
    begin, push, jump, drawFlash, drawHUD, path, get helm() { return st === 'helm'; }, get cine() { return st === 'calm' && jt > 14 || st === 'lock' || st === 'count' || st === 'helm' || st === 'go'; }, get scene() { return st === 'helm' ? 1 : st === 'tunnel' ? 2 : 0; }, get hyper() { return { j: Math.min(1, jt / J.HELM), stretch, dist, stab, scrape }; }, get jumping() { return jt >= 0; }, get swapped() { return swapped; }, get white() { return white; }, reset, step, draw, project,
    get on() { return on; }, get live() { return live; }, get view() { return view * view * (3 - 2 * view); }, get done() { return done; },
    get progress() { return Utils.clamp(dist / C.LENGTH, 0, 1); }, get passed() { return passed; }, get seen() { return seen; },
    get rocks() { return rocks; }, get gates() { return gates; }, ship, cam, get k0() { return k0; }, get V() { return V; },
  };
})();
