// ─── VOID RUNNER — VRAKY V NORMÁLNÍCH KOLECH ────────────────────────────────
// Občas připluje vrak. Nezraní: loď se od něj odrazí, střela nebo dash ho odpálí
// a letící vrak drtí nepřátele, které trefí.

const Wrecks = (() => {
  const C = CFG.WRECKS;
  let wait = 0, told = false, crushed = 0;
  const all = () => Hazards.list.filter(h => h.loose);

  function reset() { wait = C.FIRST; told = false; crushed = 0; }

  function _spawn() {
    const k = W < 560 ? 0.75 : 1, size = (42 + Math.random() * 26) * k, e = Enemies.edge(W, H, size + 40), h = Hazards.addRock(e.x, e.y, size);
    const a = Math.atan2(Player.y - e.y, Player.x - e.x) + (Math.random() - 0.5) * 0.7;
    Object.assign(h, { loose: true, wreck: Math.random() < 0.5 ? 'cargo' : 'pillar', vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6, rotSpeed: (Math.random() - 0.5) * 0.014, depth: 1, hits: new Map() });
    if (!told) { told = true; UI.showNotify('SHOOT THE WRECK INTO THEM', '#f2c75c'); }
  }
  function _kick(h, x, y, v) {   // těžší vrak letí pomaleji
    v *= 58 / h.size; h.vx += x * v; h.vy += y * v; const s = Math.hypot(h.vx, h.vy); if (s > C.MAX) { h.vx *= C.MAX / s; h.vy *= C.MAX / s; }
    h.rotSpeed = Utils.clamp(h.rotSpeed + (Math.random() - 0.5) * 0.02 * v, -0.09, 0.09);
  }

  function step(spawn) {
    const list = all();
    if (spawn && --wait <= 0) { wait = C.EVERY * (0.7 + Math.random() * 0.6); if (list.length < (W < 560 ? 2 : C.COUNT)) _spawn(); }
    list.forEach(h => {
      let v = Math.hypot(h.vx, h.vy); if (v > 1.6) { h.vx *= C.DRAG; h.vy *= C.DRAG; }

      // Loď: dash ho odpálí, jinak se odrazí
      const dx = Player.x - h.x, dy = Player.y - h.y, d = Math.hypot(dx, dy) || 1, r = h.size * 0.78 + Player.w * 0.6;
      if (d < r) {
        const nx = dx / d, ny = dy / d;
        Player.push(nx * (r - d), ny * (r - d), true);
        if (Player.dashing && !(h.held > 0)) { const s = Math.hypot(Player.vx, Player.vy) || 1; _kick(h, Player.vx / s, Player.vy / s, C.DASH); Audio.sfx('explode', { x: h.x, size: 24 }); Particles.spawn(h.x + nx * h.size, h.y + ny * h.size, '#f2d488', 14); shakeTime = 6; shakeIntensity = 2; h.held = 14; }
        else if (!(h.held > 0)) { Player.push(nx * 7, ny * 7); _kick(h, -nx, -ny, 2.2); Audio.sfx('hit', { x: h.x }); h.held = 12; }
      }
      if (h.held > 0) h.held--;

      // Střely ho postrkují
      Weapons.projectiles.forEach(p => {
        if (p.ring || p.dead || p.hitSet && p.hitSet.has(h) || Math.hypot(p.x - h.x, p.y - h.y) > h.size * 0.82 + p.size) return;
        const s = Math.hypot(p.vx, p.vy) || 1; _kick(h, p.vx / s, p.vy / s, C.SHOT * Math.min(2, 0.8 + p.damage * 0.1));
        Particles.spawn(p.x, p.y, '#efe6d6', 4);
        if (p.pierceLeft > 0) { p.pierceLeft--; (p.hitSet = p.hitSet || new Set()).add(h); } else p.dead = true;
      });

      // Letící vrak drtí
      v = Math.hypot(h.vx, h.vy); if (v < C.CRUSH) return;
      if (frameCount % 2 === 0) Particles.spawn(h.x - h.vx / v * h.size * 0.8 + (Math.random() - 0.5) * h.size, h.y - h.vy / v * h.size * 0.8 + (Math.random() - 0.5) * h.size, Math.random() < 0.5 ? '#f0953c' : '#f2d488', 2);   // ohnivá stopa: teď je to zbraň
      Enemies.list.forEach(o => {
        if (o.hp <= 0 || Math.hypot(o.x - h.x, o.y - h.y) > h.size * 0.85 + o.size * 0.5 || frameCount - (h.hits.get(o) || -99) < 25) return;
        h.hits.set(o, frameCount); o.hx = h.vx; o.hy = h.vy; o.hp -= (C.HIT + Rounds.current * C.HIT_GROW) * v / 8; h.vx *= 0.93; h.vy *= 0.93; crushed++;
        Particles.spawn(o.x, o.y, '#f0953c', 8); Audio.sfx('hit', { x: o.x });
        if (o.hp <= 0) Particles.spawnExplosion(o.x, o.y, o.size); else if (o.role !== 'elite') { o.x += h.vx * 2; o.y += h.vy * 2; }
      });
    });
    Hazards.dropLost();
  }

  return { reset, step, get list() { return all(); }, get crushed() { return crushed; }, set wait(v) { wait = v; } };
})();
