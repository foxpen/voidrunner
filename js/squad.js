// ─── VOID RUNNER — LETKY ────────────────────────────────────────────────────
// Od třetího kola: skupina stíhačů obletí loď, rozestaví se kolem ní s jednou
// mezerou, blikne a vyráží jeden po druhém. Uteče se mezerou, dashem nebo otočkou.

const Squad = (() => {
  const C = CFG.SQUAD;
  let men = [], phase = '', t = 0, wait = 0, gap = 0, told = false;

  function reset() { men = []; phase = ''; wait = C.FIRST; told = false; }
  function newRound() { wait = Math.max(wait, C.FIRST); }

  const ring = () => Utils.clamp(Math.min(W, H) * 0.36, 150, 290);
  const slot = i => gap + C.GAP / 2 + (Math.PI * 2 - C.GAP) * (men.length > 1 ? i / (men.length - 1) : 0.5);
  const turn = a => Math.atan2(Math.sin(a), Math.cos(a));

  function _begin() {
    const r = Rounds.current, n = Math.min(W < 560 ? 4 : C.MAX, C.COUNT + Math.floor((r - 3) / 2)), a = Math.random() * Math.PI * 2;
    men = []; phase = 'gather'; t = 0; gap = a + Math.PI * (0.7 + Math.random() * 0.6);   // mezera je na opačné straně, než odkud přiletí
    for (let i = 0; i < n; i++) men.push(Object.assign(Enemies.spawnMinion(W, H, a, Rounds.getDifficulty(), false, C.HP + (r - 3) * C.HP_GROW), { minion: false, squad: true, tier: 2, go: 0 }));
    // Kdo letí z které strany, ten tam i zůstane, ať si nekříží cestu
    men.sort((p, q) => _side(p) - _side(q));
  }
  const _side = o => { let a = Math.atan2(o.y - Player.y, o.x - Player.x) - gap; while (a < 0) a += Math.PI * 2; return a % (Math.PI * 2); };

  function step(spawn, k) {
    if (phase) {
      const alive = Enemies.list; men = men.filter(o => o.hp > 0 && alive.includes(o));
      if (!men.length) { phase = ''; return; }
      t += k;
      if (phase === 'gather') {
        const near = men.filter((o, i) => Math.hypot(Player.x + Math.cos(slot(i)) * ring() - o.x, Player.y + Math.sin(slot(i)) * ring() - o.y) < 70).length;
        if (near >= men.length - 1 && t > 60 || t > C.GATHER) {
          phase = 'warn'; t = 0; Audio.sfx('hit', { x: Player.x });
          if (!told) { told = true; UI.showNotify('SURROUNDED! BREAK THROUGH THE GAP', '#f0953c'); }
        }
      } else if (phase === 'warn' && t > C.WARN) {
        phase = 'strike'; t = 0; men.forEach((o, i) => { o.go = 1 + i * C.EACH; });
      } else if (phase === 'strike' && men.every(o => o.go < -C.DASH)) {
        phase = 'gather'; t = 0; gap = Math.random() * Math.PI * 2; men.sort((p, q) => _side(p) - _side(q));
      }
    } else if (spawn && Rounds.current >= C.MIN_ROUND && --wait <= 0) { wait = Math.max(260, C.EVERY - (Rounds.current - 3) * C.FASTER); _begin(); }
  }

  // Volá se z Enemies.update místo obyčejného pronásledování
  function steer(o, k) {
    const i = men.indexOf(o), dx = Player.x - o.x, dy = Player.y - o.y, d = Math.hypot(dx, dy) || 1;
    if (i < 0) { o.squad = false; o.face = undefined; return; }
    if (phase === 'strike') {
      const was = o.go; o.go -= k;
      if (was > 0 && o.go <= 0) {   // výpad s malým předstihem, dál už rovně
        const v = C.SPEED + (Rounds.current - 3) * C.SPEED_GROW, f = Math.min(30, d / v) * (0.5 + Math.random() * 0.5), ax = dx + Player.vx * f, ay = dy + Player.vy * f, m = Math.hypot(ax, ay) || 1;
        o.baseVx = ax / m * v; o.baseVy = ay / m * v; o.face = undefined; return;
      }
      if (o.go <= 0) {
        // Prvních pár snímků se ještě stáčí za lodí, pak už letí rovně
        if (o.go > -C.BEND) { const s = Math.hypot(o.baseVx, o.baseVy), n = Math.atan2(o.baseVy, o.baseVx), q = n + Utils.clamp(turn(Math.atan2(dy, dx) - n), -0.03, 0.03) * k; o.baseVx = Math.cos(q) * s; o.baseVy = Math.sin(q) * s; }
        if (o.go < -C.DASH * 0.6) { o.baseVx *= 0.94; o.baseVy *= 0.94; }
        return;
      }
    }
    // Po kruhu ke svému místu, nikdy přes loď
    const now = Math.atan2(-dy, -dx), R = ring(), a = now + Utils.clamp(turn(slot(i) - now), -0.55, 0.55);
    const tx = Player.x + Math.cos(a) * R - o.x, ty = Player.y + Math.sin(a) * R - o.y, m = Math.hypot(tx, ty) || 1, v = Math.min(C.FLY, m * 0.12);
    o.baseVx += (tx / m * v - o.baseVx) * 0.16 * k; o.baseVy += (ty / m * v - o.baseVy) * 0.16 * k;
    o.face = Math.atan2(dy, dx) + Math.PI / 2;
  }

  // Varování: šipka před každým, kdo teprve vyrazí
  function draw(ctx) {
    if (phase !== 'warn' && phase !== 'strike') return;
    ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
    men.forEach((o, i) => {
      if (phase === 'strike' && o.go <= 0) return;
      const on = phase === 'strike' ? 1 : 0.45 + 0.55 * Math.sin(t * 0.35 - i * 0.6), a = Math.atan2(Player.y - o.y, Player.x - o.x), s = o.size;
      ctx.save(); ctx.translate(o.x + Math.cos(a) * s * 2.1, o.y + Math.sin(a) * s * 2.1); ctx.rotate(a);
      [['rgba(6,16,20,0.8)', 8], [`rgba(242,199,92,${Math.max(0.2, on)})`, 4]].forEach(([c, w]) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(-5, -10); ctx.lineTo(5, 0); ctx.lineTo(-5, 10); ctx.stroke(); });
      ctx.restore();
    });
    ctx.restore();
  }

  return { reset, newRound, step, steer, draw, get phase() { return phase; }, get men() { return men; }, set wait(v) { wait = v; } };
})();
