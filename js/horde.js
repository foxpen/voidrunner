// ─── VOID RUNNER — HORDY ────────────────────────────────────────────────────
// V lichých kolech od třetího: varování se šipkou, odkud přiletí, pak masa malých
// slabých nepřátel a po ní chvíle klidu. Obyčejných nepřátel mezitím chodí míň.

const Horde = (() => {
  const C = CFG.HORDE;
  let phase = '', t = 0, left = 0, total = 0, dirs = [], done = false;

  function reset() { phase = ''; t = 0; left = 0; done = false; }
  function newRound() { reset(); }

  function _begin(W, H, room) {
    const r = Rounds.current, a = Math.random() * Math.PI * 2;
    done = true; phase = 'warn'; t = C.WARN;
    dirs = r >= C.TWO_SIDES ? [a, a + Math.PI * (0.8 + Math.random() * 0.4)] : [a];
    total = left = Math.round(Math.min(C.MAX, C.COUNT + r * C.PER_ROUND) * room);
    UI.showNotify('⚠ BLÍŽÍ SE HORDA', '#f0953c');
    Audio.sfx('horde');
  }

  // Vrací true, když má běžný nepřítel tenhle snímek počkat
  function update(W, H, room, slow) {
    const r = Rounds.current;
    if (!done && r >= C.MIN_ROUND && r % 2 === 1 && Rounds.roundFrames >= C.AT) _begin(W, H, room);
    if (!phase) return false;
    t--;
    if (phase === 'warn') {
      if (t <= 0) { phase = 'rush'; t = C.RUSH; }
    } else if (phase === 'rush') {
      const want = Math.ceil(total * Math.max(0, t) / C.RUSH);
      while (left > want) {
        left--;
        if (Enemies.list.length < C.CAP) Enemies.spawnMinion(W, H, dirs[left % dirs.length], Rounds.getDifficulty(), slow);
      }
      if (t <= 0) { phase = 'calm'; t = C.CALM; }
    } else if (t <= 0) {
      phase = '';
      crystalsThisRun += C.CRYSTALS;
      UI.showNotify(`HORDA ODRAŽENA: +${C.CRYSTALS} KRYSTALŮ`, '#7fcf9a');
      Audio.sfx('round');
    }
    return phase === 'calm' || (!!phase && Math.random() < 0.4);   // za hordou se trousí i běžní nepřátelé, klid je až po ní
  }

  // Trojice šipek na okraji obrazu, odkud se horda valí
  function drawHUD(ctx, W, H) {
    if (phase !== 'warn' || Upgrades.showing) return;
    dirs.forEach(a => {
      const c = Math.cos(a), s = Math.sin(a), hw = W / 2 - 60, hh = H / 2 - 120, k = Math.min(hw / (Math.abs(c) || 1e-6), hh / (Math.abs(s) || 1e-6));
      ctx.save();
      ctx.translate(W / 2 + c * k, H / 2 + s * k); ctx.rotate(a + Math.PI);   // míří k lodi
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const on = 0.35 + 0.65 * Math.max(0, Math.sin((C.WARN - t) * 0.16 - i * 0.9)), x = i * 20 - 20;
        [['rgba(6,16,20,0.8)', 11], [`rgba(240,149,60,${on})`, 6]].forEach(([col, w]) => {
          ctx.strokeStyle = col; ctx.lineWidth = w;
          ctx.beginPath(); ctx.moveTo(x - 7, -17); ctx.lineTo(x + 7, 0); ctx.lineTo(x - 7, 17); ctx.stroke();
        });
      }
      ctx.restore();
    });
  }

  return { reset, newRound, update, drawHUD, get phase() { return phase; } };
})();
