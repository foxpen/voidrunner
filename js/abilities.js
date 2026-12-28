// ─── VOID RUNNER — AKTIVNÍ VĚCI ─────────────────────────────────────────────
// Hráč unese jednu. Padá z karet, spouští se klávesou E (gamepad X, na dotyku
// tlačítko) a pak se dobíjí. Stejná karta ji zlepší až na úroveň 3.

const Abilities = (() => {
  let id = null, lv = 0, cd = 0, cdMax = 1;
  let wave = null;   // tlaková vlna { x, y, r }
  const WAVE_R = 300;

  function reset() { id = null; lv = 0; cd = 0; wave = null; }

  function cards() {
    return Object.keys(CFG.ACTIVES).filter(k => id ? k === id && lv < 3 : true).map(k => {
      const a = CFG.ACTIVES[k];
      return { id: `act_${k}_${lv + 1}`, type: 'active', active: k, rarity: 'rare', category: 'synergy', weight: 4, tags: ['tech'],
        icon: a.icon, color: a.color, name: id ? `${a.name} ·\u00A0LVL\u00A0${lv + 1}` : a.name,
        desc: id ? `Recharges in ${a.cd[lv] / 60} s instead of ${a.cd[lv - 1] / 60} s` : a.desc };
    });
  }

  function apply(card) {
    if (id === card.active) lv = Math.min(3, lv + 1); else { id = card.active; lv = 1; }
    cd = 0;
    if (lv === 1) UI.showNotify(`${CFG.ACTIVES[id].name}: ${Input.touchSeen ? 'RIGHT BUTTON' : Input.gpConnected ? 'X BUTTON' : 'E KEY'}`, CFG.ACTIVES[id].color);
  }

  function use() {
    if (!id || cd > 0) return false;
    cd = cdMax = CFG.ACTIVES[id].cd[lv - 1];
    if (id === 'shield') { activePU.shield = Math.max(activePU.shield, 180); Audio.sfx('pickup'); }
    if (id === 'slow')   { activePU.slow = Math.max(activePU.slow, 180); Audio.sfx('charge'); }
    if (id === 'push')   { wave = { x: Player.x, y: Player.y, r: 20 }; if (Flight.on) Flight.push(); Audio.sfx('emp'); }
    return true;
  }

  function update() {
    if (cd > 0 && --cd === 0) Audio.sfx('gem');
    if (!wave) return;
    wave.r += 16;
    [Enemies.bullets, Boss.view ? Boss.view.bullets : []].forEach(l => {
      for (let i = l.length - 1; i >= 0; i--) if (Utils.dist(l[i].x, l[i].y, wave.x, wave.y) < wave.r) l.splice(i, 1);
    });
    Enemies.list.forEach(e => {
      if (e.role === 'elite') return;
      const dx = e.x - wave.x, dy = e.y - wave.y, d = Math.hypot(dx, dy) || 1;
      if (d < wave.r) { e.x = wave.x + dx / d * wave.r; e.y = wave.y + dy / d * wave.r; }
    });
    if (wave.r >= WAVE_R) wave = null;
  }

  function draw(ctx) {
    if (!wave) return;
    const k = 1 - wave.r / WAVE_R;
    ctx.save();
    [['rgba(6,16,20,', 14, 0.35], ['rgba(159,230,218,', 6, 0.9]].forEach(([c, w, a]) => {
      ctx.strokeStyle = c + a * (0.25 + k) + ')'; ctx.lineWidth = w;
      ctx.beginPath(); ctx.arc(wave.x, wave.y, wave.r, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.restore();
  }

  // Kolečko vedle ultimátky; na dotyku je místo něj tlačítko
  function drawHUD(ctx, W, H) {
    if (!id || Input.touchSeen) return;
    const x = 100, y = H - 100, r = 17, a = CFG.ACTIVES[id], p = 1 - cd / cdMax;
    ctx.save();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = a.color; ctx.globalAlpha = cd > 0 ? 0.6 : 1;
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
    Utils.icon(ctx, a.icon, x, y, 17, a.color);
    ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.font = `700 13px ${Utils.WORD}`; ctx.fillStyle = 'rgba(239,230,214,0.8)';
    ctx.fillText('E', x, y + r + 16);
    ctx.restore();
  }

  // Dotyková tlačítka
  const box = document.getElementById('touch-actions'), bDash = document.getElementById('btn-dash'), bAct = document.getElementById('btn-active');
  [[bDash, 'dash'], [bAct, 'active']].forEach(([b, k]) => b.addEventListener('pointerdown', e => { e.preventDefault(); Input.press(k); }));
  let last = '';
  function syncTouch(on) {
    const key = [on, Player.dashN, id, lv, Math.ceil(cd / 60)].join();
    if (key === last) return;
    last = key;
    box.classList.toggle('on', on);
    bDash.querySelector('b').textContent = Player.dashN; bDash.classList.toggle('off', Player.dashN < 1);
    bAct.hidden = !id; bAct.classList.toggle('off', cd > 0);
    bAct.textContent = cd > 0 ? Math.ceil(cd / 60) + ' s' : { shield: 'SHIELD', push: 'WAVE', slow: 'TIME' }[id] || '';
  }

  function shift(dx, dy) { if (wave) { wave.x -= dx; wave.y -= dy; } }

  return { reset, cards, apply, use, update, draw, drawHUD, syncTouch, shift, get id() { return id; }, get level() { return lv; }, get cd() { return cd; }, get wave() { return wave; } };
})();
