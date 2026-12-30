// ─── VOID RUNNER — LET ZA HRANICÍ ───────────────────────────────────────────
// Navazuje na konec příběhu, v režimu Endless začíná rovnou. Žádná kola: nepřátel pořád přibývá a mění se jejich složení,
// hráč mezitím sílí a hledá palivo a díly. S plným nákladem se otevře brána. Kdy do ní
// vletí a přivolá bosse, je na něm. Za bossem je skok do dalšího, těžšího systému.

const Voyage = (() => {
  const C = CFG.VOYAGE, GOOD = '#7fe6a0', PART = '#8fd3ea', GOLD = '#f2c75c', FIRE = '#f0953c', LIFE = '#fff0dc', INK = 'rgba(6,16,20,0.8)';
  let on = false, n = 0, t = 0, late = 0, fuel = 0, parts = 0, levels = 0, bought = 0, things = [], gate = null, called = false;
  let elite = 0, event = 0, titan = 0, crate = 0, rush = null, hinted = {}, fresh = false, total = 0, risk = 0, flare = 0, kit = 0;

  function reset() { on = fresh = false; n = total = 0; levels = bought = 0; hinted = {}; Realms.reset(); _clear(); }
  function _clear() { t = late = fuel = parts = risk = 0; flare = C.RISK.FIRST; things = []; gate = null; rush = null; called = false; elite = C.ELITE_FIRST; event = C.EVENT_FIRST; titan = C.TITAN_FIRST; crate = C.CRATE_FIRST; kit = _kitGap() * 0.6; }
  function _kitGap() { return C.REPAIR.EVERY * Math.pow(C.REPAIR.GROW, Math.max(0, n - 1) + (fresh ? 0 : C.AHEAD)); }   // za kolik snímků přijde další opravná sada
  function start(zero) { on = true; fresh = !!zero; }
  // Nový systém. Za poraženého bosse čekají truhly.
  function begin() { n++; _clear(); Realms.enter(n, fresh); if (n > 1) { pendingChests += C.BOSS_CHESTS; UI.showNotify(`BOSS REWARD: ${C.BOSS_CHESTS} CHESTS`, GOLD); } }

  const min = () => t / 3600;
  // Endless: ramp 0–1 jak daleko je let od slabého začátku k plné síle, sys systém bez náskoku, který hráči po příběhu chybí
  const F = C.FRESH, rank = () => Math.min(10 + n, 1 + total / 3600 * F.RANK_MIN + Math.max(0, n - 1) * F.RANK_SYSTEM), ramp = () => fresh ? Math.min(1, (rank() - 1) / 9) : 1, from = a => a + (1 - a) * ramp(), sys = () => fresh ? Math.max(0, n - 1 - F.LAG) : n - 1;
  const need = { get fuel() { return Math.min(C.FUEL_MAX, (fresh ? F.FUEL : C.FUEL) + (n - 1) * (fresh ? F.FUEL_GROW : C.FUEL_GROW)); }, get parts() { return Math.min(C.PARTS_MAX, (fresh ? F.PARTS : C.PARTS) + (n >> 1)); } };
  const small = () => W < 560 ? 0.8 : 1;

  // Místo pro věc: mimo obraz, ale v doletu, a ne na sobě
  function _spot(near, far) {
    let best = null, bd = -1;
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2, d = near + Math.random() * (far - near), p = { x: Player.x + Math.cos(a) * d, y: Player.y + Math.sin(a) * d };
      const q = Math.min(9999, ...things.map(o => Math.hypot(o.x - p.x, o.y - p.y))); if (q > bd) { bd = q; best = p; }
    }
    return best;
  }
  function _add(kind, near, far, more) { const p = _spot(near * small(), far * small()); things.push({ kind, x: p.x, y: p.y, q: 0, age: 0, seed: Math.random(), ...more }); }
  const _count = k => things.filter(o => o.kind === k).length;
  function _hint(k, s, c) { if (hinted[k]) return; hinted[k] = 1; UI.showNotify(s, c); }

  function _stock() {
    if (fuel + _count('cell') < need.fuel + 1 && _count('cell') < 2) _add('cell', 1200, 2000);
    if (parts < need.parts && _count('hulk') < 1) _add('hulk', 900, 1500, { r: 135 * small(), sec: C.HULK_SEC });
    if (--crate <= 0 && !_count('crate')) { crate = C.CRATE_EVERY; _add('crate', 700, 1300, { r: 85 * small(), sec: C.CRATE_SEC }); }
    if (risk < C.RISK.MAX && !gate && --flare <= 0 && !_count('flare')) { flare = C.RISK.EVERY; _add('flare', 600, 1100, { r: 95 * small(), sec: C.RISK.SEC }); _hint('flare', 'OPTIONAL: TOUGHER SWARM, MORE XP', FIRE); }
    // Kdo přišel o život, tomu se kousek od obrazu objeví opravná sada. Čím je na tom hůř, tím dřív
    if (Player.lives < Player.maxLives && !_count('kit') && (kit -= C.REPAIR.HURRY[Player.lives] || 1) <= 0) { kit = _kitGap(); _add('kit', 650, 950); _hint('kit', 'REPAIR KIT NEARBY. FOLLOW THE HEART', LIFE); }
    things.forEach(o => {   // co zůstalo daleko vzadu, objeví se zase v doletu
      const k = o.kind === 'kit';   // sada nesmí zůstat daleko za zády, dokud leží, další nepřijde
      if (Math.hypot(o.x - Player.x, o.y - Player.y) > (k ? 1700 : C.LOST)) { const p = _spot((k ? 650 : 800) * small(), (k ? 950 : 1300) * small()); o.x = p.x; o.y = p.y; o.q = 0; }
    });
  }
  const price = () => C.PRICE + bought * C.PRICE_GROW;
  // Kolik XP stojí další karta. Každá o něco víc než ta předchozí.
  function cost() { const k = levels + (fresh ? 0 : C.SKIP); return (C.LEVEL + k * C.LEVEL_GROW + k * k * C.LEVEL_SQ) * (W < 560 ? 0.75 : 1); }

  function _got(what) {
    if (what === 'fuel') { fuel = Math.min(need.fuel, fuel + 1); score += 40; Audio.sfx('pickup'); }
    else { parts = Math.min(need.parts, parts + 1); score += 300; Audio.sfx('emp'); UI.showNotify(`SHIP PART ${parts} OF ${need.parts}`, PART); }
    if (!gate && fuel >= need.fuel && parts >= need.parts) {
      const p = _spot(700 * small(), 900 * small()); gate = { kind: 'gate', x: p.x, y: p.y, q: 0, r: 130 * small(), sec: C.GATE_SEC, seed: 0.5 };
      things = things.filter(o => o.kind === 'crate' || o.kind === 'kit');
      UI.showNotify('GATE OPEN. STAY FOR DOUBLE XP, OR LEAVE', GOLD); Audio.sfx('legendary');
    }
  }

  function _loot(k) {
    things = things.filter(o => {
      o.age++;
      const dx = Player.x - o.x, dy = Player.y - o.y, d = Math.hypot(dx, dy) || 1;
      if (o.kind === 'cell' || o.kind === 'kit') {
        if (o.kind === 'kit' && Player.lives >= Player.maxLives) { o.pull = 0; return true; }   // počká, až bude co opravit
        if (o.pull || d < Player.pickupRange * 1.3) { o.pull = Math.min(22, (o.pull || 3) + 0.5); const s = Math.min(d, o.pull); o.x += dx / d * s; o.y += dy / d * s; }
        if (d > Player.w + 14) return true;
        if (o.kind === 'kit') { Player.lives++; Particles.spawn(o.x, o.y, LIFE, 28); Audio.sfx('rare'); UI.showNotify('HULL REPAIRED, +1 LIFE', LIFE); return false; }
        Particles.spawn(o.x, o.y, GOOD, 12); _got('fuel'); return false;
      }
      const poor = o.kind === 'crate' && crystalsThisRun < price();
      o.in = d < o.r; o.q = Utils.clamp(o.q + (o.in && !poor ? 1 : -0.4) * k / (o.sec * 60), 0, 1);
      if (o.in && poor && o.age % 100 === 0) UI.showNotify(`YOU NEED ${price()} CRYSTALS`, GOLD);
      if (o.kind === 'hulk' && o.in && !o.guard) { o.guard = true; _ring(Math.round((C.GUARD + n * 2) * from(F.RUSH))); _hint('hulk', 'HOLD THE RING TO SALVAGE PARTS', PART); }
      if (o.q < 1) return true;
      if (o.kind === 'hulk') { Particles.spawnExplosion(o.x, o.y, 110); _got('part'); }
      else if (o.kind === 'flare') { risk++; flare = C.RISK.EVERY; Particles.spawnExplosion(o.x, o.y, 90); Audio.sfx('horde'); _ring(Math.round(C.GUARD * from(F.RUSH))); UI.showNotify(`RISK ${risk}: A TOUGHER SWARM, +${Math.round(risk * C.RISK.XP * 100)}% XP`, FIRE); }
      else { crystalsThisRun -= price(); bought++; pendingChests++; Particles.spawn(o.x, o.y, GOLD, 30); }
      return false;
    });
    if (!gate || called) return;
    if (Math.hypot(gate.x - Player.x, gate.y - Player.y) > C.LOST) { const p = _spot(800, 1100); gate.x = p.x; gate.y = p.y; }
    gate.in = Math.hypot(gate.x - Player.x, gate.y - Player.y) < gate.r;
    gate.q = Utils.clamp(gate.q + (gate.in ? 1 : -0.5) / (gate.sec * 60), 0, 1);
    if (gate.q >= 1 && !called) { called = true; Audio.sfx('horde'); shakeTime = 14; shakeIntensity = 5; things = []; Rounds.summon(); }
  }

  // ── Nepřátelé ──
  const LINEUP = [['chaser', 'chaser', 'shooter'], ['bomber', 'chaser', 'bomber'], ['tank', 'shooter', 'chaser'], ['splitter', 'chaser', 'splitter'], ['tank', 'bomber', 'splitter', 'shooter']];
  function role() { return Utils.randFrom(LINEUP[(Math.floor(t / C.SHIFT) + n - 1) % LINEUP.length]); }
  function _minion(dir, slow) { if (Enemies.list.length < C.CAP) Enemies.spawnMinion(W, H, dir, Rounds.getDifficulty(), slow); }
  function _ring(count) { const gap = Math.random() * Math.PI * 2; for (let i = 0; i < count; i++) _minion(gap + 0.7 + i / count * (Math.PI * 2 - 1.4), false); }

  function _event(room) {
    const a = Math.random() * Math.PI * 2, size = Math.round(Math.min(60, C.RUSH + min() * 6 + n * 3) * room * from(F.RUSH)), r = Math.random();
    if (r < 0.34) { _ring(Math.round(size * 0.7)); UI.showNotify('⚠ THEY ARE CLOSING IN', '#f0953c'); }
    else { rush = { left: size, dirs: r < 0.7 ? [a] : [a, a + Math.PI] }; UI.showNotify(r < 0.7 ? '⚠ SWARM INCOMING' : '⚠ SWARM FROM BOTH SIDES', '#f0953c'); }
    Audio.sfx('horde');
  }

  function update(room, slow) {
    const k = slow ? 0.35 : 1, m = min(); t++; total++;
    _stock(); _loot(1); Realms.step(k);
    if (called) return;
    if (t === 60) _hint('fuel', 'FOLLOW THE GREEN ARROWS TO FUEL', GOOD);

    if (gate) late++;   // po otevření brány vlna sílí každou vteřinou: zůstat se vyplatí, ale čím dál hůř
    // Počet na scéně roste s časem; co padne, to se doplní
    const want = Math.min(C.CAP - 12, ((C.START + m * C.PER_MIN + (n - 1) * C.PER_SYSTEM) * from(F.CROWD) + late / 3600 * C.SURGE * 2) * room * Heat.crowd * (1 + risk * C.RISK.CROWD)), gapT = Math.max(3, Math.round((C.PACE / from(0.7) - m * 1.3 - n - Heat.level * 0.6 - late / 1200) / room / k));
    if (t % gapT === 0 && Enemies.list.length < want) {
      // Čím víc jich hráč postřílí, tím rychleji přiletí další: klid si nevystřílí
      for (let i = Math.ceil((want - Enemies.list.length) / C.REFILL * (1 + sys() * 0.25)); i > 0; i--) if (Math.random() < C.SMALL) _minion(Math.random() * Math.PI * 2, slow); else Enemies.spawnObstacle(W, H, Rounds.getDifficulty(), slow);
    }
    if (rush && t % 5 === 0) { _minion(rush.dirs[rush.left % rush.dirs.length], slow); if (--rush.left <= 0) rush = null; }
    if (--event <= 0) { event = Math.max(C.EVENT_MIN, C.EVENT - m * 90 - n * 60); _event(room); }
    if (--titan <= 0) {
      titan = Math.max(900, C.TITAN - m * 100); Enemies.spawnObstacle(W, H, Rounds.getDifficulty(), slow, 'tank');
      const o = Enemies.list[Enemies.list.length - 1]; if (o) { o.titan = true; o.size *= 1.7; o.hp = o.maxHp = o._lastHp = Math.round(o.hp * 4); }
    }
    if (--elite <= 0) { elite = C.ELITE; Enemies.spawnElite(W, H, Rounds.current, Upgrades.pickedCount); UI.showNotify('★ ELITE CARRIES A CHEST AND A PART', GOLD); Audio.sfx('round'); }

    if (t % Math.floor(CFG.BALANCE.PICKUP_FRAMES * (1 - Player.scavengerLevel * 0.175)) === 0) Enemies.spawnPickupItem(W, H);
    if (t % 540 === 270) Enemies.spawnCrystalRock(W, H);
    if (t % 1200 === 600) Enemies.spawnCargoDrone(W, H);
    if (t % 780 === 150) Enemies.spawnFuelTank(W, H);
  }

  // Kořist padlého: cisterna a obr palivo, elita díl
  function killed(o) {
    if (!on || gate || called || Rounds.phase !== 'PLAYING') return;
    const drop = c => { for (let i = 0; i < c; i++) things.push({ kind: 'cell', x: o.x + (Math.random() - 0.5) * 50, y: o.y + (Math.random() - 0.5) * 50, q: 0, age: 0, seed: Math.random() }); };
    if (o.role === 'fuel') drop(1); else if (o.titan) drop(2); else if (o.role === 'elite' && parts < need.parts) _got('part');
  }

  function shift(dx, dy) { things.forEach(o => { o.x -= dx; o.y -= dy; }); if (gate) { gate.x -= dx; gate.y -= dy; } }
  // Boss v půlce souboje ztratí opravnou sadu, je jen na hráči, jestli se pro ni odváží
  function fight() {
    const V = Boss.view; if (!V || V.b.dying) return;
    if (V.phase === 2 && !V.b.kit) { V.b.kit = true; if (Player.lives < Player.maxLives) {   // odletí stranou, ať se pro ni nemusí skrz něj
        const g = Math.atan2(Player.y - V.b.y, Player.x - V.b.x) + (Math.random() < 0.5 ? 1.2 : -1.2), d = V.b.size + 190; things.push({ kind: 'kit', x: V.b.x + Math.cos(g) * d, y: V.b.y + Math.sin(g) * d, q: 0, age: 0, seed: Math.random() });
      } }
    _loot(1);
  }

  const open = () => on && (Rounds.phase === 'PLAYING' || Rounds.phase === 'INTERMISSION'), live = () => open() || on && Rounds.phase === 'BOSS';

  // Do světa: kruhy, ve kterých se čeká, a cedulky
  function draw(ctx) {
    if (!live()) return;
    ctx.save(); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    (gate && open() ? [...things, gate] : things).forEach(o => {
      const c = o.kind === 'cell' ? GOOD : o.kind === 'hulk' ? PART : o.kind === 'flare' ? FIRE : GOLD, p = 0.5 + 0.5 * Math.sin(frameCount * 0.08 + o.seed * 6);
      if (o.kind === 'cell') {
        [[INK, 6], [c, 2.5]].forEach(([s, w]) => { ctx.strokeStyle = s; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(o.x, o.y, 21 + p * 3, 0, Math.PI * 2); ctx.stroke(); });
        if (!GFX.on) { ctx.fillStyle = c; ctx.fillRect(o.x - 6, o.y - 10, 12, 20); }
        return;
      }
      if (o.kind === 'kit') {   // srdce jako dole v řadě životů, ať je hned jasné, co dává
        [[INK, 8], [LIFE, 3]].forEach(([s, w]) => { ctx.strokeStyle = s; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(o.x, o.y, 27 + p * 4, 0, Math.PI * 2); ctx.stroke(); });
        Lives.heart(o.x, o.y, 27 + p * 4, '#e2694f', '#ffc7ae'); return;
      }
      ctx.globalAlpha = o.in ? 0.14 : 0.07; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = o.in ? 1 : 0.55 + 0.35 * p; ctx.setLineDash([14, 12]); ctx.lineDashOffset = -frameCount * 0.4;
      [[INK, 7], [c, 3]].forEach(([s, w]) => { ctx.strokeStyle = s; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.stroke(); });
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      if (o.q > 0) [[INK, 13, 1], [c, 7, o.q]].forEach(([s, w, q]) => { ctx.strokeStyle = s; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(o.x, o.y, o.r - 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * q); ctx.stroke(); });
      const s = o.kind === 'hulk' ? 'SHIP PART' : o.kind === 'gate' ? 'JUMP GATE' : o.kind === 'flare' ? 'RISK BEACON' : `CHEST: ${price()} CRYSTALS`;
      ctx.font = `700 17px ${Utils.WORD}`; ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeText(s, o.x, o.y - o.r - 12); ctx.fillStyle = o.kind === 'crate' && crystalsThisRun < price() ? '#b9ab8c' : c; ctx.fillText(s, o.x, o.y - o.r - 12);
    });
    ctx.restore();
  }

  // Šipky na okraji obrazu
  function marks() {
    if (!live()) return [];
    const list = things.map(o => [{ x: o.x, y: o.y, size: (o.r || 16) * 1.4, life: o.kind === 'kit' }, o.kind === 'cell' ? GOOD : o.kind === 'hulk' ? PART : o.kind === 'flare' ? FIRE : o.kind === 'kit' ? LIFE : '#c9a65a', o.kind === 'hulk' ? 14 : o.kind === 'kit' ? (Player.lives <= 2 ? 20 : 15) : 11]);
    if (gate && open()) list.push([{ x: gate.x, y: gate.y, size: gate.r }, GOLD, 19]);
    return list;
  }

  return {
    reset, start, begin, update, fight, killed, shift, draw, marks, role,
    get on() { return on; }, get system() { return n; }, get things() { return live() ? things : []; }, get gate() { return open() ? gate : null; },
    get fuel() { return fuel; }, get parts() { return parts; }, get need() { return need; }, get minutes() { return min(); },
    // Výdrž se odvíjí od toho, kolik poškození loď opravdu dává; základ typu nepřítele se jí násobí
    get hp() { return C.HP * (W < 560 ? C.HP_PHONE : 1) * Power.grow * Math.pow(C.HP_SYSTEM, n - 1 + (fresh ? 0 : C.AHEAD)) * (1 + risk * C.RISK.HP); }, get eliteHp() { return Math.round(this.hp * C.ELITE_HP); }, get bossHp() { return Math.round(Math.max(60, Power.single * C.BOSS_SEC * this.ease * (1 + (n - 1) * C.BOSS_GROW))); },
    get speed() { return Math.min(3, C.SPEED + n * 0.12 + min() * 0.04) * from(F.SLOW) * (1 + risk * C.RISK.RUN); }, get risk() { return risk; }, get ease() { return fresh && n === 1 ? F.BOSS : 1; },   // první boss v Endless je kratší
    get fresh() { return fresh; }, get rank() { return Math.floor(rank()); },
    // Ten čtvrtý v příběhu není: po něm přijde hned jako první, v letu od nuly až po třech známých
    get boss() { return ['crystal', 'cruiser', 'guardian', 'nautilus'][(n + (fresh ? 3 : 2)) % 4]; },
    // Zkušenosti: v dlouhém letu přichází karta zhruba po stejném počtu sestřelů, jen zvolna řidčeji
    xp(v) { return on ? v * (gate ? 2 : 1) * (1 + risk * C.RISK.XP) * xpToNext / cost() : v; }, worth(o) { return C.WORTH[o.titan ? 'titan' : o.minion ? 'minion' : o.role] || 1; }, levelled(k) { if (on) levels += k; },
    gift(k) { for (let i = 0; i < k; i++) if (!gate) _got('fuel'); }, get wantsFuel() { return on && !gate && fuel < need.fuel; },
    get music() { return 0.5 + Math.min(0.16, min() * 0.05) + Math.min(0.06, (n - 1) * 0.02) + (gate ? 0.06 : 0); },
    get progress() { return (Math.min(1, fuel / need.fuel) + Math.min(1, parts / need.parts)) / 2; },
    get info() { return [Realms.name || (n === 1 && !fresh ? 'BEYOND THE EDGE' : `SYSTEM ${n}`), n === 1 ? 'Find fuel and ship parts to open the jump gate' : 'Refuel, grow stronger, open the next gate']; },
    get clock() { const s = Math.floor(t / 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; },
  };
})();
