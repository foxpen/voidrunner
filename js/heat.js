// ─── VOID RUNNER — ŽÁR ──────────────────────────────────────────────────────
// Čím rychleji hráč střílí nepřátele, tím výš žár leze: rychlejší palba, víc bodů a zkušeností,
// plnější hudba a za hranicí i víc nepřátel. Bez zabíjení chladne, zásah ho srazí na polovinu.
// Za hranicí k tomu každá série zabití přinese odměnu, pokaždé jinou.

const Heat = (() => {
  const C = CFG.HEAT, NAMES = ['', 'WARM', 'HOT', 'BLAZING', 'ON FIRE', 'UNSTOPPABLE'], COLORS = ['#8fb9c4', '#7fe6a0', '#f2e08c', '#f2c75c', '#f2a94c', '#fff0c4'];
  let p = 0, level = 0, best = 0, left = 0, won = 0, last = '', flash = 0;

  const step = i => C.STEPS[i] * (Voyage.on ? 1 + (Voyage.system - 1) * C.HARDER : 1);
  const size = () => Math.round(Utils.clamp(Power.kps * C.PRIZE_SEC, C.PRIZE_MIN, 1500));   // kdo střílí rychleji, má ji dřív, než se tempo přepočítá
  function reset() { p = level = best = won = flash = 0; last = ''; left = size(); }

  function kills(n) {
    p = Math.min(step(4) * 1.15, p + n * (Voyage.on ? C.BEYOND * (W < 560 ? 2 : 1) : C.STORY));
    if (!Voyage.on || Rounds.phase !== 'PLAYING') return;
    left -= n; if (left <= 0) _prize();
  }
  function hit() { p *= 0.5; }

  // Odměna podle toho, co se zrovna hodí; dvakrát po sobě stejná nepřijde
  function _prize() {
    won++; left = size();
    const list = [
      ['crystals', 2, 'CRYSTALS +10', () => { crystalsThisRun += 10; }],
      ['nova', Ultimate.isReady() ? 0 : 1, 'NOVA CHARGED', () => Ultimate.addCharge(Ultimate.max)],
      ['magnet', 2, 'EVERYTHING COMES TO YOU', () => { activePU.magnet = Math.max(activePU.magnet, 360); }],
      ['fuel', Voyage.wantsFuel ? 3 : 0, 'FUEL +2', () => Voyage.gift(2)],
      ['life', Player.lives >= Player.maxLives ? 0 : Player.lives < 3 ? 3 : 1, '+1 LIFE', () => { Player.lives++; }],
    ].filter(o => o[1] && o[0] !== last);
    let r = Math.random() * list.reduce((s, o) => s + o[1], 0); const o = list.find(q => (r -= q[1]) < 0) || list[0];
    last = o[0]; o[3](); flash = 60;
    UI.showNotify(`STREAK PRIZE: ${o[2]}`, '#f2c75c'); Audio.sfx('rare');
    Particles.spawn(Player.x, Player.y, '#f2c75c', 34);
  }

  function update() {
    p *= 1 - C.COOL; if (flash > 0) flash--;
    const was = level; let l = 0; while (l < 5 && p >= step(l) * (l < was ? 0.85 : 1)) l++;   // dolů až s rezervou, ať nebliká
    level = l;
    if (l > best) { best = l; if (l > 1) { UI.showNotify(NAMES[l], COLORS[l]); Audio.sfx('round'); } flash = 40; }
    if (l === 0) best = Math.min(best, 1);   // po vychladnutí se dá znovu vyšplhat i s fanfárou
  }

  // Ukazatel nad kombem: pět dílků, název a kolik zbývá do odměny
  function draw(ctx, x, y) {
    if (!level && !Voyage.on) return;
    const w = 26, g = 4, x0 = x - (w * 5 + g * 4) / 2, c = COLORS[level];
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const lo = i ? step(i - 1) : 0, k = Utils.clamp((p - lo) / (step(i) - lo), 0, 1), xi = x0 + i * (w + g);
      ctx.fillStyle = 'rgba(6,16,20,0.8)'; ctx.fillRect(xi - 2, y - 2, w + 4, 10);
      ctx.fillStyle = 'rgba(239,230,214,0.16)'; ctx.fillRect(xi, y, w, 6);
      ctx.fillStyle = c; ctx.fillRect(xi, y, w * k, 6);
    }
    ctx.font = `700 13px ${Utils.WORD}`; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,16,20,0.85)';
    const word = (s, a, xx, col) => { ctx.textAlign = a; ctx.strokeText(s, xx, y - 7); ctx.fillStyle = col; ctx.fillText(s, xx, y - 7); };
    if (Voyage.on) { word(NAMES[level], 'left', x0, c); word(`PRIZE ${Math.max(0, left)}`, 'right', x0 + w * 5 + g * 4, '#f2c75c'); }
    else word(NAMES[level], 'center', x, c);
    ctx.restore();
  }

  // Od třetího stupně se okraje obrazu teple rozsvítí, střed zůstává čistý
  function glow(ctx) {
    const a = Math.max(0, level - 2) * 0.05 + flash / 60 * 0.06; if (a <= 0) return;
    const r = Math.hypot(W, H) / 2, q = ctx.createRadialGradient(W / 2, H / 2, r * 0.62, W / 2, H / 2, r);
    q.addColorStop(0, 'rgba(242,180,92,0)'); q.addColorStop(1, `rgba(242,180,92,${a * 1.6})`);
    ctx.fillStyle = q; ctx.fillRect(0, 0, W, H);
  }

  return {
    reset, kills, hit, update, draw, glow,
    get level() { return level; }, get won() { return won; }, get left() { return left; },
    get rate() { return 1 - level * C.RATE; }, get gain() { return 1 + level * C.GAIN; },
    get crowd() { return 1 + level * C.CROWD; }, get music() { return level * 0.055; },
  };
})();
