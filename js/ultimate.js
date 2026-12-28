// ─── VOID RUNNER — ULTIMATE „NOVA" ──────────────────────────────────────────
// Nabíjí se killy (comba nabíjejí rychleji). Plná → MEZERNÍK / tap odpálí
// expandující vlnu přes celou obrazovku: 8 dmg všemu, boss max 10 % HP.
// Na rozdíl od EMP pickupu nechává krystaly (killy jdou normální dying cestou).

const Ultimate = (() => {
  const CHARGE_MAX = 25;     // kill-bodů do plného nabití
  const WAVE_DMG   = 8;
  const WAVE_SPEED = 22;     // px / frame expanze

  let charge = 0;
  let wave   = null;         // { x, y, r, hitSet, bossHit }
  let flashT = 0;            // záblesk HUD při naplnění

  let kind = 'nova', lv = 1; // vybraná ultimátka a její úroveň
  let beam = null;           // { t, a, hits } paprsek po směru čumáku
  let hole = null;           // { x, y, t } vtahující díra
  const BEAM_T = 132, HOLE_T = 180, HOLE_R = 340;
  const need  = () => CHARGE_MAX - (lv - 1) * 4;        // vyšší úroveň se nabíjí rychleji
  const power = () => 1 + (lv - 1) * 0.4;
  const busy  = () => !!(wave || beam || hole);

  function reset() { charge = 0; wave = beam = hole = null; flashT = 0; kind = 'nova'; lv = 1; }

  // Nabídka po bossovi: jiná ultimátka, nebo vylepšení té, kterou hráč má
  function cards() {
    if (lv >= 3) return [];
    return Object.keys(CFG.ULTIMATES).map(k => {
      const u = CFG.ULTIMATES[k], own = k === kind;
      return { id: 'ult_' + k, type: 'ultimate', ult: k, rarity: 'legendary', category: 'safe', tags: [], icon: u.icon, color: u.color,
        name: own ? `${u.name} ·\u00A0LVL\u00A0${lv + 1}` : u.name, desc: own ? 'Silnější a rychleji se nabíjí' : u.desc };
    });
  }
  function choose(card) {
    if (card.ult === kind) lv = Math.min(3, lv + 1); else kind = card.ult;   // úroveň při výměně zůstává
    charge = need();
  }

  function addCharge(n) {
    if (busy()) return;
    const before = charge;
    charge = Math.min(need(), charge + n);
    if (before < need() && charge >= need()) {
      const nm = CFG.ULTIMATES[kind].name, ic = CFG.ULTIMATES[kind].icon;
      flashT = 45;
      if (typeof Audio !== 'undefined') Audio.sfx('rare');
      if (typeof UI !== 'undefined') UI.showNotify(`${ic} ${nm}: ${Input.touchSeen ? 'ŤUKNI' : Input.gpConnected ? 'TLAČÍTKO A' : 'MEZERNÍK'}`, '#5cd6c0');
    }
  }

  function isReady() { return charge >= need() && !busy(); }

  function fire(px, py) {
    if (!isReady()) return false;
    charge = 0;
    if (kind === 'beam') beam = { t: BEAM_T };
    else if (kind === 'hole') hole = { x: px + Math.sin(Player.heading) * 230, y: py - Math.cos(Player.heading) * 230, t: HOLE_T };
    else wave = { x: px, y: py, r: 12, hitSet: new Set(), bossHit: false };
    Particles.spawnWord(px, py - 90, CFG.ULTIMATES[kind].short + '!', '#efe6d6', 46);
    if (typeof Audio !== 'undefined') Audio.sfx('emp');
    return true;
  }

  // Boss dostane za celou ultimátku nejvýš zhruba desetinu života, stejně jako od NOVY
  function _hitBoss(share, test) {
    const bt = Boss.active && Boss.asBossTarget();
    if (bt && test(bt)) bt.takeDmg(Math.max(1, Math.ceil(Boss.maxHp * share)));
  }

  function _updateBeam(W, H) {
    if (--beam.t <= 0) { beam = null; return; }
    const hx = Math.sin(Player.heading), hy = -Math.cos(Player.heading), len = Math.hypot(W, H) * 1.2;
    Object.assign(beam, { x1: Player.x + hx * 26, y1: Player.y + hy * 26, x2: Player.x + hx * len, y2: Player.y + hy * len });
    if (beam.t % 6) return;
    const hit = o => { const rx = o.x - Player.x, ry = o.y - Player.y, d = rx * hx + ry * hy; return d > 0 && Math.abs(rx * hy - ry * hx) < 46 + (o.size || 0) * 0.6; };
    Enemies.list.forEach(e => { if (hit(e)) { e.hp -= 2.6 * power(); Particles.spawn(e.x, e.y, '#f0c24a', 3); } });
    _hitBoss(0.0045 * power(), hit);
  }

  function _updateHole() {
    if (--hole.t <= 0) { Particles.spawn(hole.x, hole.y, '#f0953c', 40); hole = null; return; }
    const near = o => Utils.dist(o.x, o.y, hole.x, hole.y) < HOLE_R + (o.size || 0) * 0.5, tick = hole.t % 10 === 0;
    Enemies.list.forEach(e => {
      if (!near(e)) return;
      if (e.role !== 'elite') { e.x += (hole.x - e.x) * 0.075; e.y += (hole.y - e.y) * 0.075; }
      if (tick) e.hp -= 1.4 * power();
    });
    [Enemies.bullets, Boss.view ? Boss.view.bullets : []].forEach(l => { for (let i = l.length - 1; i >= 0; i--) if (Utils.dist(l[i].x, l[i].y, hole.x, hole.y) < 150) l.splice(i, 1); });
    if (tick) _hitBoss(0.005 * power(), near);
  }

  function update(W, H) {
    if (flashT > 0) flashT--;
    if (beam) _updateBeam(W, H);
    if (hole) _updateHole();
    if (!wave) return;
    wave.r += WAVE_SPEED;

    // Damage sweep — každý nepřítel dostane zásah, když ho vlna mine
    const list = Enemies.list;
    for (const e of list) {
      if (wave.hitSet.has(e)) continue;
      if (Utils.dist(wave.x, wave.y, e.x, e.y) <= wave.r) {
        wave.hitSet.add(e);
        e.hp -= WAVE_DMG * power();
        Particles.spawn(e.x, e.y, '#5cd6c0', 10);
      }
    }

    // Boss — jednorázově 10 % max HP (cap, ať NOVA není I-win button)
    if (!wave.bossHit && typeof Boss !== 'undefined' && Boss.active) {
      const bt = Boss.asBossTarget();
      if (bt && Utils.dist(wave.x, wave.y, bt.x, bt.y) <= wave.r) {
        wave.bossHit = true;
        bt.takeDmg(Math.ceil(Boss.maxHp * 0.10));
      }
    }

    if (wave.r > Math.max(W, H) * 1.25) wave = null;
  }

  // Expandující vlna — kreslí se mezi nepřáteli a hráčem
  function draw(ctx) {
    if (beam && beam.x1 !== undefined) {
      const k = Math.min(1, beam.t / 14, (BEAM_T - beam.t) / 8), w = 1 + Math.sin(beam.t * 0.9) * 0.08;
      ctx.save(); ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter';
      [['rgba(190,95,25,0.07)', 104], ['rgba(200,105,30,0.09)', 84], ['rgba(210,115,35,0.12)', 66], ['rgba(225,135,45,0.16)', 50], ['rgba(240,165,70,0.24)', 36], ['rgba(250,200,120,0.4)', 24], ['rgba(255,240,208,0.95)', 12]].forEach(([c, r]) => {
        ctx.strokeStyle = c; ctx.lineWidth = r * k * w;
        ctx.beginPath(); ctx.moveTo(beam.x1, beam.y1); ctx.lineTo(beam.x2, beam.y2); ctx.stroke();
      });
      ctx.restore();
    }
    if (hole) {
      const k = Math.min(1, hole.t / 18, (HOLE_T - hole.t) / 16), a = hole.t * 0.09;
      ctx.save(); ctx.translate(hole.x, hole.y);
      const g = ctx.createRadialGradient(0, 0, 30 * k, 0, 0, 130 * k + 1);
      g.addColorStop(0, 'rgba(240,149,60,0.6)'); g.addColorStop(0.35, 'rgba(200,96,40,0.22)'); g.addColorStop(1, 'rgba(200,96,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 130 * k + 1, 0, Math.PI * 2); ctx.fill();
      ctx.lineCap = 'round';
      for (let i = 0; i < 9; i++) {   // proužky stékající dovnitř
        const p = (i / 9 + hole.t * -0.012 % 1 + 2) % 1, r = (46 + (1 - p) * 285) * k, q = i * 2.4 + a * (0.5 + p);
        ctx.strokeStyle = `rgba(255,214,150,${0.5 * p})`; ctx.lineWidth = 1.5 + p * 2.5;
        ctx.beginPath(); ctx.arc(0, 0, r, q, q + 0.7); ctx.stroke();
      }
      ctx.fillStyle = '#07090b'; ctx.beginPath(); ctx.arc(0, 0, 38 * k, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.restore();
    }
    if (!wave || GFX.on) return;   // ve 3D vlnu kreslí GFX
    ctx.save();
    ctx.strokeStyle = 'rgba(92,214,192,0.85)';
    ctx.lineWidth   = 5;
    ctx.shadowColor = '#5cd6c0';
    ctx.shadowBlur  = 24;
    ctx.beginPath(); ctx.arc(wave.x, wave.y, wave.r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,255,230,0.35)';
    ctx.lineWidth   = 14;
    ctx.shadowBlur  = 0;
    ctx.beginPath(); ctx.arc(wave.x, wave.y, Math.max(1, wave.r - 12), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // Kruhový meter vlevo dole nad spodním HUD barem
  function drawHUD(ctx, W, H, frameCount) {
    const x = 48, y = H - 100, r = 17;
    const pct   = Math.min(1, charge / need());
    const ready = isReady();
    const pulse = ready ? 0.7 + 0.3 * Math.sin(frameCount * 0.18) : 1;

    ctx.save();
    ctx.lineCap = 'round';

    // Podklad
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth   = 4;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();

    // Progress oblouk
    if (pct > 0) {
      ctx.strokeStyle = ready ? `rgba(92,214,192,${pulse})` : 'rgba(98,196,216,0.7)';
      ctx.shadowColor = '#5cd6c0';
      ctx.shadowBlur  = ready ? 16 * pulse : 6;
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Flash při naplnění
    if (flashT > 0) {
      ctx.globalAlpha = flashT / 45;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth   = 2;
      ctx.beginPath(); ctx.arc(x, y, r + 6 + (45 - flashT) * 0.6, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Střed
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    if (ready) {
      ctx.font        = `700 ${kind === 'beam' ? 10 : 13}px ${Utils.WORD}`;
      ctx.fillStyle   = `rgba(92,214,192,${pulse})`;
      ctx.shadowColor = '#5cd6c0';
      ctx.shadowBlur  = 10;
      ctx.fillText(CFG.ULTIMATES[kind].short, x, y);
      ctx.shadowBlur  = 0;
    } else {
      ctx.font      = '700 9px Orbitron, monospace';
      ctx.fillStyle = 'rgba(180,220,230,0.55)';
      ctx.fillText(`${Math.round(pct * 100)}%`, x, y);
    }
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }

  function shift(dx, dy) { [wave, hole].forEach(o => { if (o) { o.x -= dx; o.y -= dy; } }); }

  return {
    shift,
    reset, addCharge, isReady, fire, update, draw, drawHUD,
    cards, choose, get kind() { return kind; }, get level() { return lv; }, get beam() { return beam; }, get hole() { return hole; },
    get charge()     { return charge; },
    get max()        { return need(); },
    get waveActive() { return !!wave; },
    get wave()       { return wave; },
  };
})();
