// ─── VOID RUNNER — MAIN GAME LOOP ───────────────────────────────────────────

const canvas = document.getElementById('game');
const ctx    = canvas.getContext('2d');
let W, H;

function resize() {
  // Hi-DPI: kreslit ve fyzických pixelech, logika zůstává v CSS pixelech (W×H).
  // Cap na 2 — vyšší dpr už není vidět a žere výkon na mobilu.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width  = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
window.addEventListener('resize', () => {
  resize();
  Particles.initStars(W, H);
  if (paused) { draw(); ctx.fillStyle = 'rgba(2, 4, 10, 0.55)'; ctx.fillRect(0, 0, W, H); }  // resize maže canvas — překresli zamrzlý frame
});

// ─── GAME STATE ────────────────────────────────────────────────────────────
const STATE = { MENU: 'MENU', PLAYING: 'PLAYING', DEAD: 'DEAD' };
let state = STATE.MENU;
let score = 0;
let highScore = parseInt(localStorage.getItem('vr_highscore') || '0');
let pickupsCollected = 0;
let crystalsThisRun = 0;
let killsThisRun = 0;

// ─── XP / LEVEL-UP (Vampire Survivors smyčka) ──────────────────────────────
// Z killů padají XP orby → sebrat → lišta → level-up → výběr 1 ze 3 karet přímo v akci.
let xp          = 0;
let xpLevel     = 1;
let xpToNext    = 0;
let pendingLevelUps = 0;
let pendingChests   = 0;
function _xpThreshold(level) {   // na telefonu je méně nepřátel, tedy i méně XP
  return Math.round((CFG.XP.BASE + level * CFG.XP.PER_LEVEL + level * level * CFG.XP.PER_SQ) * (W < 560 ? 0.5 : 1));
}

function gainXp(n) {
  xp += Voyage.xp(n * Heat.gain);
  while (xp >= xpToNext) { xp -= xpToNext; xpLevel++; Voyage.levelled(1); pendingLevelUps++; xpToNext = _xpThreshold(xpLevel); }
}

// Aplikace karty (Synergie řeší Upgrades._pickCard)
function applyUpgradeCard(card) {
  if (card.type === 'weapon' || card.type === 'evolution') {
    Weapons.applyUpgrade(card);
  } else if (card.type === 'active') {
    Abilities.apply(card);
  } else if (card.type === 'ultimate') {
    Ultimate.choose(card);
  } else {
    Player.applyUpgrade(card);
    Weapons.applyUpgrade(card);
  }
}
let shakeTime = 0;
let shakeIntensity = 0;
let slowmo = 0;
let frameCount = 0;

// Active power-up timers (frames)
let activePU = { shield: 0, slow: 0, speed: 0, magnet: 0, double: 0, emp: 0 };
let empFlash = 0;
let screenFlash = { a: 0, r: 226, g: 96, b: 76 };

// Combo system
let comboCount = 0;
let comboTimer = 0;   // frames before combo expires
function comboMult(c) { return c >= 20 ? 3 : c >= 10 ? 2 : c >= 5 ? 1.5 : 1; }

// Round target tracking
let roundKillStart = 0;
let roundTargetHit  = false;
let lastRoundsPhase = '';
let _bossDefeatedHandled = false;
let hitThisRound  = false;   // synergie REGENERACE
let eliteSpawned  = false;
let runFrames     = 0;       // jen skutečně hrané framy
let deadFrames    = 0;       // framy od konce runu — krátká pojistka proti restartu

// Warp transition
let warpFlash = 0;
// Credits system removed — upgrades are free (pick one per round)

// ─── SCREEN-SPACE FX MODULE ───────────────────────────────────────────────
// Decaying float values consumed by draw() each frame for visual juice.
// Other modules (weapons, boss) write to these directly via global `Fx`.
const Fx = {
  critFlash: 0,        // 0–1 — bright pulse on crit hit
  bossHitFlash: 0,     // 0–1 — red rim flash on boss damage
  damagePulse: 0,      // 0–1 — chromatic aberration when player loses HP
  shieldAura: 0,       // 0–1 — cyan aura while shield active (auto-tracked)
  slowmoTint: 0,       // 0–1 — desaturation overlay during slow-mo
  decay() {
    this.critFlash    *= 0.86;
    this.bossHitFlash *= 0.88;
    this.damagePulse  *= 0.90;
    if (this.critFlash    < 0.01) this.critFlash    = 0;
    if (this.bossHitFlash < 0.01) this.bossHitFlash = 0;
    if (this.damagePulse  < 0.01) this.damagePulse  = 0;
  },
};

Particles.initStars(W, H);

// ─── MENU MUSIC — spustí se při první interakci uživatele ──────────────────
let _audioReady = false;
function _initAudioOnGesture() {
  if (_audioReady) return;
  _audioReady = true;
  Audio.init();
  Audio.resume();
  Audio.startMusic();
}
document.addEventListener('keydown',     _initAudioOnGesture, { once: true });
document.addEventListener('pointerdown', _initAudioOnGesture, { once: true });

// ─── START GAME ────────────────────────────────────────────────────────────
// Po smrti je loď rozbitá, dokud ji pilot v hangáru zdarma neopraví. Pamatuje se i po zavření hry.
const Wreck = {
  on: !!Utils.loadJSON('vr_wreck', 0),
  set(v) { this.on = !!v; try { if (v) localStorage.setItem('vr_wreck', '1'); else localStorage.removeItem('vr_wreck'); } catch (e) { /* soukromý režim */ } },
};
// Hráč chce letět: s rozbitou lodí jde nejdřív do hangáru. Bez 3D hangáru se loď opraví sama.
function takeOff() {
  if (Wreck.on && !Lobby.works) Wreck.set(false);
  if (!Wreck.on) return startGame();
  const scr = state === STATE.DEAD ? document.getElementById('game-over-screen') : document.getElementById('start-screen'), over = state === STATE.DEAD;
  if (over) scr.classList.remove('visible'); else scr.classList.add('hidden');
  Lobby.show(() => { if (over) { UI.retryLabel(); scr.classList.add('visible'); } else scr.classList.remove('hidden'); });
}

function startGame() {
  state = STATE.PLAYING;
  Input.resetAim(); _look.x = _look.y = 0;
  score = 0; pickupsCollected = 0; frameCount = 0; crystalsThisRun = 0; killsThisRun = 0;
  xp = 0; xpLevel = 1; xpToNext = _xpThreshold(1); pendingLevelUps = 0;
  shakeTime = 0; slowmo = 0;
  activePU = { shield: 0, slow: 0, speed: 0, magnet: 0, double: 0, emp: 0 };
  empFlash = 0;
  screenFlash = { a: 0, r: 226, g: 96, b: 76 };
  comboCount = 0; comboTimer = 0; Power.reset(); Heat.reset();
  roundKillStart = 0; roundTargetHit = false; lastRoundsPhase = '';
  _bossDefeatedHandled = false; Hurt.at = Hurt.heavy = -999;
  pendingChests = 0; hitThisRound = false; eliteSpawned = false; runFrames = 0; deadFrames = 0;
  warpFlash = 0;
  // (no credits to reset)

  Player.resetStats();
  Player.reset(W, H); _follow.vx = _follow.vy = 0;
  Weapons.reset();
  if (typeof Ultimate !== 'undefined') Ultimate.reset();
  Abilities.reset(); Horde.reset(); _dashHits.clear();
  Hangar.applyBonuses();   // after resetStats + Weapons.reset — so bonuses stick
  if (typeof Synergies !== 'undefined') Synergies.reset();
  Enemies.clear();
  Particles.clear();
  Wrecks.reset(); Squad.reset(); Sectors.reset(); Rounds.reset();
  Upgrades.reset();
  if (Voyage.on && !Voyage.fresh) { Upgrades.kit(22, applyUpgradeCard); Player.lives = Player.maxLives; crystalsThisRun = 60; }
  Boss.clear();
  BG.clear(); Arrival.reset();
  BG.setRound(1);
  Hazards.clear();

  // Audio — pokud ještě nehraje (po game over), restartuj hudbu
  Audio.init();
  Audio.resume();
  if (!Audio.playing) {
    Audio.stopMusic();
    setTimeout(() => Audio.startMusic(), 400);
  }
  Audio.nextTrack();   // při volbě STŘÍDAT začne let jinou skladbou

  UI.showGame();
  UI.updateHighScore(highScore);
  UI.hideBossBar();
}

// ─── ŽIVOTY ────────────────────────────────────────────────────────────────
// Velká srdce v dolní liště: změna poskočí, poslední dva tepou a u posledního tepe i okraj obrazovky.
const Lives = {
  seen: -1, was: 0, t: 0,
  get last() { return Player.lives <= 1 && Player.maxLives > 1; },     // HARDCORE má jeden život pořád, tam nevarovat
  get low()  { return Player.lives <= 2 && Player.maxLives > 2; },
  // dva údery srdce a pauza, 0 až 1
  beat() { const p = (frameCount % 58) / 58, q = x => Math.exp(-Math.pow((p - x) / 0.055, 2)); return Math.min(1, q(0.12) + 0.75 * q(0.34)); },
  track() {
    if (this.seen !== Player.lives) { if (this.seen > 0) { this.was = this.seen; this.t = 150; } this.seen = Player.lives; }
    else if (this.t > 0 && !paused) this.t--;
  },
  heart(x, y, s, fill, line) {
    ctx.beginPath(); ctx.moveTo(x, y + s * 0.5);
    ctx.bezierCurveTo(x - s * 0.95, y - s * 0.12, x - s * 0.5, y - s * 0.72, x, y - s * 0.24);
    ctx.bezierCurveTo(x + s * 0.5, y - s * 0.72, x + s * 0.95, y - s * 0.12, x, y + s * 0.5); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(8,10,12,0.9)'; ctx.lineWidth = s * 0.24; ctx.stroke();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = Math.max(1, s * 0.07); ctx.stroke(); }
  },
  // Řada srdcí se středem v x, vejde se do šířky max
  row(x, y, s, max) {
    const n = Player.lives, full = Math.max(Player.maxLives, n), step = Math.min(s * 1.2, max / full), b = this.low ? this.beat() : 0;
    if (step < 17) {     // hodně životů na úzké obrazovce: jedno velké srdce a číslo
      const k = Math.max(0, (this.t - 90) / 60) * (this.was ? 1 : 0);
      this.heart(x - s * 0.75, y, s * (1 + 0.16 * b + 0.25 * k), '#e2694f', '#ffc7ae');
      ctx.font = `900 ${s * 0.8}px Orbitron, monospace`; ctx.textAlign = 'left'; ctx.fillStyle = this.low ? '#ff9a80' : '#efe6d6';
      ctx.fillText(n, x + s * 0.05, y + s * 0.3); return;
    }
    s = Math.min(s, step * 0.95);
    for (let i = 0; i < full; i++) {
      const hx = x + (i - (full - 1) / 2) * step, on = i < n;
      const lost = !on && i < this.was && this.t > 0, won = on && i >= this.was && this.was && this.t > 0;
      const k = lost || won ? Math.max(0, (this.t - 90) / 60) : 0;     // čerstvě ztracené nebo získané srdce poskočí
      if (on) this.heart(hx, y, s * (1 + 0.16 * b + 0.3 * k), '#e2694f', '#ffc7ae');
      else this.heart(hx, y, s * (1 + 0.3 * k), k ? `rgba(255,244,220,${k})` : 'rgba(46,50,56,0.85)', 'rgba(239,230,214,0.4)');
    }
  },
};

// ─── DIE ───────────────────────────────────────────────────────────────────
// Kdy a čím byla loď naposled zasažená. Střela kryje před další střelou, ale ne před paprskem nebo výbuchem bosse;
// po těžkém zásahu platí ochrana na všechno. Úskok a přemet chrání vždycky.
const HEAVY_HITS = new Set(['beams', 'sweep', 'blast', 'dash']);
const Hurt = {
  at: -999, heavy: -999,
  mark(by) { this.at = frameCount; if (HEAVY_HITS.has(by)) this.heavy = frameCount; },
  get open() { return frameCount - this.at > 24 && frameCount - this.at < 131 && frameCount - this.heavy > 130 && !Player.dashing && !Player.loop; },
};
function takeDamage(by) {
  Hurt.mark(by);
  const beam = by === 'beams' || by === 'sweep';
  if (activePU.shield > 0) {
    activePU.shield = 0;
    Player.invincible = 60;
    shakeTime = 10; shakeIntensity = 6;
    Particles.spawn(Player.x, Player.y, '#4aa6c9', 25);
    UI.showNotify('SHIELD ABSORBED THE HIT', '#4aa6c9');
    screenFlash = { a: 0.18, r: 0, g: 170, b: 255 };
    Audio.sfx('shieldDown');
    return;
  }

  const plate = Player.absorbHit();
  const cut = beam && !Player.single;   // v HARDCORE by říznutí znamenalo konec, tam pancíř drží všechno
  if (plate && cut) UI.showNotify('BEAM CUT THROUGH THE ARMOR', '#e2604c');   // paprsek desku rozřízne a vezme i život
  if (plate && !cut) {
    Player.invincible = 90;
    shakeTime = 10; shakeIntensity = 5;
    Particles.spawn(Player.x, Player.y, '#6db7d8', 22);
    UI.showNotify('ARMOR ABSORBED THE HIT', '#6db7d8');
    Audio.sfx('shieldDown'); Weapons.revenge();
    return;
  }

  Player.lives -= 1; Weapons.revenge();
  hitThisRound = true;
  comboCount = 0; comboTimer = 0; Heat.hit();
  Fx.damagePulse = 1;

  if (Player.lives <= 0) {
    die();
  } else {
    Player.invincible = 130;
    shakeTime = 15; shakeIntensity = 8;
    Particles.spawn(Player.x, Player.y, '#e2604c', 20);
    if (!(plate && cut) || Player.lives === 1) UI.showNotify(Player.lives === 1 ? 'LAST LIFE!' : `♥ LIVES: ${Player.lives}`, '#e2604c');
    screenFlash = { a: 0.22, r: 226, g: 96, b: 76 };
    Audio.sfx('hit');
  }
}

// Persist highscore + leaderboard + crystals; returns true when score is a new record
function saveRunResults() {
  score = Math.round(score);
  const isNew = score > highScore;
  if (isNew) { highScore = score; localStorage.setItem('vr_highscore', highScore); }

  const lb = Utils.loadJSON('vr_scores', []);
  lb.push({ score, round: Rounds.current, system: Voyage.on ? Voyage.system : 0, date: new Date().toLocaleDateString('en-GB') });
  lb.sort((a, b) => b.score - a.score);
  lb.splice(5);
  localStorage.setItem('vr_scores', JSON.stringify(lb));

  Hangar.addCrystals(crystalsThisRun);
  return isNew;
}

// Zpět do menu odkudkoli. Rozehraný let se započítá, aby nepropadly krystaly.
function goToMenu() {
  if (state === STATE.PLAYING) saveRunResults();
  state = STATE.MENU;
  paused = false;
  document.getElementById('pause-screen').classList.remove('visible');
  Player.reset(W, H);
  Weapons.reset(); Ultimate.reset(); Abilities.reset(); Horde.reset(); Sectors.reset(); Voyage.reset(); Upgrades.reset(); Synergies.reset();
  Enemies.clear(); Hazards.clear(); Boss.clear(); Particles.clear(); BG.clear(); Arrival.reset();
  activePU = { shield: 0, slow: 0, speed: 0, magnet: 0, double: 0, emp: 0 };
  shakeTime = 0; slowmo = 0; warpFlash = 0; empFlash = 0;
  Cam.k = 1; Cam.fx = W / 2; Cam.fy = H / 2;
  UI.hideBossBar();
  Audio.resume(); Audio.stopMusic();
  UI.showMenu();
  refreshMenu();
}

function die() {
  state = STATE.DEAD; Wreck.set(true);
  Audio.sfx('death');
  setTimeout(() => { if (state === STATE.DEAD) Audio.stopMusic(); }, 800);
  Particles.spawn(Player.x, Player.y, '#e2604c', 50);
  Particles.spawn(Player.x, Player.y, '#5cd6c0', 30);
  shakeTime = 30; shakeIntensity = 12; slowmo = 20;

  _finishRun(false);
}

function _finishRun(won) {
  const isNew = saveRunResults();
  UI.showGameOver({
    score, highScore, isNew, won, crystals: crystalsThisRun, kills: killsThisRun,
    level: xpLevel, round: Rounds.current, system: Voyage.on ? Voyage.system : 0, frames: runFrames, damage: Weapons.dmgDealt,
  });
}

function _fireNova() {
  if (!Ultimate.fire(Player.x, Player.y)) return;
  shakeTime = 18; shakeIntensity = 9;
  screenFlash = { a: 0.25, r: 92, g: 214, b: 192 };
}

// ─── UPDATE ────────────────────────────────────────────────────────────────
function update() {
  frameCount++;

  // If upgrade screen is showing — tick upgrades
  if (Upgrades.showing) {
    Upgrades.update();
    return;
  }

  if (state !== STATE.PLAYING) {
    if (state === STATE.DEAD) deadFrames++;
    Particles.update(state, frameCount, W, H, 1, false);
    return;
  }

  // Tick rounds state machine (only while playing)
  Rounds.tick(W, H);

  // Update background — BH proximity based on round
  BG.setRound(Voyage.on ? [3, 8, 1, 6, 10][(Voyage.system + 4) % 5] : Rounds.current);   // za hranicí je každý systém jinak daleko od díry
  BG.update(frameCount, W, H, activePU.slow > 0 ? 0.35 : 1);

  // ── Round phase transitions ──
  const _curPhase = Rounds.phase;
  if (_curPhase === 'PLAYING' && lastRoundsPhase !== 'PLAYING') {
    roundKillStart = killsThisRun;
    roundTargetHit  = false;
    hitThisRound    = false;
    eliteSpawned    = false;
    Horde.newRound(); Squad.newRound();
  }
  if (_curPhase === 'BOSS' && lastRoundsPhase !== 'BOSS') _bossDefeatedHandled = false;
  if (_curPhase === 'PLAYING' || _curPhase === 'BOSS') { runFrames++; if (Player.repairTick()) UI.showNotify('NANO REPAIR, +1 LIFE', '#7fcf9a'); }
  if (_curPhase === 'INTERMISSION' && lastRoundsPhase === 'PLAYING') {
    warpFlash = 50;
    // Regen synergy: restore 1 HP if survived round without taking damage
    if (typeof Synergies !== 'undefined' && Synergies.has('regen')) {
      if (Player.single) { if (Player.mendArmor()) UI.showNotify('REGENERATION, ARMOR RESTORED', '#6db7d8'); }
      else if (!hitThisRound && Player.lives < Math.max(5, Player.maxLives)) {
        Player.lives += 1;
        UI.showNotify('💙 REGENERATION +1 HP', '#6db7d8');
      }
    }
  }
  lastRoundsPhase = _curPhase;

  // ── Bonusový úkol kola: sestřely → krystaly (kolo běží dál) ──
  if (_curPhase === 'PLAYING' && !Sectors.kind && !Voyage.on && !roundTargetHit && killsThisRun - roundKillStart >= Rounds.getKillGoal()) {
    roundTargetHit = true;
    score += 500;
    crystalsThisRun += CFG.BALANCE.GOAL_CRYSTALS;
    UI.showNotify(`OBJECTIVE COMPLETE: +${CFG.BALANCE.GOAL_CRYSTALS} CRYSTALS`, '#7fcf9a');
    Audio.sfx('round');
  }

  // Music intensity — higher near boss
  // Od prvního kola hraje i rytmus a melodie, jinak by všechny soundtracky zněly jako jeden tón
  const intensity = Math.min(0.93, (Voyage.on ? Voyage.music : 0.52 + (Rounds.current - 1) * 0.036) + Heat.music)   /* 1 = jen boss */;
  if (frameCount % 30 === 0 && !Arrival.on) Audio.setIntensity(Rounds.isBossRound() ? 1 : intensity);

  // Power-up timers
  for (const key of Object.keys(activePU)) {
    if (activePU[key] > 0) activePU[key]--;
  }

  // FX decay + auto-tracked aura/tint values
  Fx.decay();
  if (frameCount % 30 === 0 && Audio.setDanger) Audio.setDanger(Lives.last);
  Fx.shieldAura  = activePU.shield > 0 ? Math.min(1, activePU.shield / 90) : 0;
  Fx.slowmoTint  = activePU.slow   > 0 ? Math.min(1, activePU.slow   / 90) : 0;

  // Průlet asteroidy má vlastní prostor i kameru; karty za něj počkají na konec
  if (Flight.on) {
    Flight.step(W, H);
    Abilities.update(); if (Input.take('active') && Flight.live && !Flight.jumping) Abilities.use();
    Input.takeNovaTap();   // ťuknutí za letu nesmí odpálit ultimátku po návratu
    if (Rounds.shouldSpawnEnemies() && state === STATE.PLAYING) Sectors.update(W, H, false);
    if (state === STATE.PLAYING && Rounds.phase === 'PLAYING') score += Player.scoreMult;
    score = Math.round(score);
    UI.updateScore(score); UI.updateRound(Rounds.current, CFG.ROUNDS.TOTAL, Rounds.timeLeft(), Rounds.phase); UI.updatePowerups(activePU);
    Particles.update(state, frameCount, W, H, Rounds.getDifficulty(), activePU.slow > 0);
    return;
  }

  // Příchod bosse: běží jen film, boj čeká
  if (Arrival.on) {
    Arrival.step(W, H); Input.takeNovaTap(); Input.take('dash'); Input.take('active');
    UI.updateRound(Rounds.current, CFG.ROUNDS.TOTAL, Rounds.timeLeft(), Rounds.phase);
    Particles.update(state, frameCount, W, H, Rounds.getDifficulty(), false);
    return;
  }

  // Input → player
  const move = Input.getMove();
  if (Drift.on) { if (Input.take('dash') && Drift.startFlip()) Audio.sfx('dash'); }
  else if (Player.canFlip && Input.take('dash')) {
    Player.flipDash(); _dashHits.clear(); Audio.sfx('dash'); Particles.spawn(Player.x, Player.y, '#f2d488', 16);
    Enemies.list.forEach(e => { const dx = e.x - Player.x, dy = e.y - Player.y, d = Math.hypot(dx, dy) || 1; if (e.role !== 'elite' && d < 130) { e.x += dx / d * (130 - d) * 0.6; e.y += dy / d * (130 - d) * 0.6; } });   // přemet odfoukne, co je nalepené
  }
  else if (Input.take('dash') && Player.startDash(move)) { _dashHits.clear(); Audio.sfx('dash'); Particles.spawn(Player.x, Player.y, '#9fe6da', 10); }
  const aim = _aimVector();
  if (Drift.on && Rounds.phase !== 'PLAYING' && Rounds.phase !== 'COUNTDOWN') { Drift.end(); }   // vypršel čas
  Player.update(W, H, Drift.on ? { x: 0, y: 0 } : move, activePU, Drift.on ? Drift.control(move, aim) : aim);
  Drift.step();
  if (Player.dashing) _dashTouch();
  _followShip();

  // Spawn enemies — stálé kapání + vlny nájezdů (s FPS stropem)
  if (Voyage.on) { if (Rounds.shouldSpawnEnemies()) Voyage.update(Utils.clamp(Math.sqrt(W * H / 1024000), 0.68, 1), activePU.slow > 0); else if (Rounds.phase === 'BOSS') Voyage.fight(); }
  else if (Rounds.shouldSpawnEnemies()) {
    const cap = CFG.MAX_ENEMIES || 70;
    // Menší plocha = řidší vlny, jinak by na telefonu nebylo kam uhnout
    const room = Utils.clamp(Math.sqrt(W * H / 1024000) * (W < 560 ? 0.85 : 1), 0.45, 1);
    const spawnRate = Rounds.getSpawnRate() / room;
    const horde = Sectors.kind ? Sectors.update(W, H, activePU.slow > 0) : Horde.update(W, H, room, activePU.slow > 0);
    if (!horde && frameCount % Math.floor(spawnRate) === 0 && Enemies.list.length < cap) {
      Enemies.spawnObstacle(W, H, Rounds.getDifficulty(), activePU.slow > 0);
    }
    // Vlna každých ~5s: obstacleCount nepřátel naráz — masakr ve špičkách
    if (!Horde.phase && !Sectors.quiet && frameCount > 0 && frameCount % 300 === 0) {
      const burst = Math.min(Math.round(Rounds.getObstacleCount() * room), cap - Enemies.list.length);
      for (let i = 0; i < burst; i++) {
        Enemies.spawnObstacle(W, H, Rounds.getDifficulty(), activePU.slow > 0);
      }
      if (burst >= 3) UI.showNotify('⚠ RAID', '#f0953c');
    }
    const scavMult = 1 - Player.scavengerLevel * 0.175;  // -17.5% per level (up to -35%)
    const puRate = CFG.BALANCE.PICKUP_FRAMES * scavMult;
    if (frameCount % Math.floor(puRate) === 0) {
      Enemies.spawnPickupItem(W, H);
    }

    // Elita s truhlou — v každém sudém kole
    if (!eliteSpawned && !Sectors.kind && Rounds.current >= CFG.ELITE.MIN_ROUND && Rounds.current % 2 === 0 && Rounds.roundFrames >= CFG.ELITE.SPAWN_AT) {
      eliteSpawned = true;
      Enemies.spawnElite(W, H, Rounds.current, Upgrades.pickedCount);
      UI.showNotify('★ ELITE CARRIES A CHEST', '#f2c75c');
      Audio.sfx('round');
    }

    // Loot objekty — neutrální cíle na rozstřílení (offsety mimo frame vln)
    if (frameCount % 540 === 270) Enemies.spawnCrystalRock(W, H);                            // ~9s
    if (Rounds.current >= 2 && frameCount % 900 === 600) Enemies.spawnCargoDrone(W, H);   // ~15s
    if (Rounds.current >= 3 && frameCount % 660 === 150) Enemies.spawnFuelTank(W, H);        // ~11s
  }

  // Spawn pickups during boss fight (slow rate — every ~5s)
  if (Rounds.isBossRound() && frameCount % 300 === 0) {
    Enemies.spawnPickupItem(W, H);
  }

  // Hazards (planets, pillars, clusters — can't be destroyed)
  if (Rounds.shouldSpawnEnemies() && !Rounds.isBossRound() && !Sectors.kind) Hazards.spawnForRound(Voyage.on ? Math.min(4, Rounds.current) : Rounds.current, W, H);
  Hazards.update(W, H, activePU.slow > 0);
  if (!Drift.on && !Rounds.isBossRound()) { const free = Rounds.shouldSpawnEnemies() && !Sectors.kind && !Horde.phase; Wrecks.step(free); Squad.step(free, activePU.slow > 0 ? 0.35 : 1); }
  if (Hazards.checkPlayerCollision(activePU)) takeDamage();

  // Enemy update
  Enemies.update(W, H, activePU);

  // ── Kill score + combo ──
  if (Enemies.recentKills > 0) {
    killsThisRun += Enemies.recentKills;
    comboCount += Enemies.recentKills;
    comboTimer  = 140; Heat.kills(Enemies.recentKills);
    const cMult = comboMult(comboCount);
    const kMult = (activePU.double > 0 ? 2 : 1) * Player.scoreMult * cMult * Heat.gain;
    score += Enemies.recentKillValue * kMult;
    // NOVA charge — comba nabíjejí 1.5×
    if (typeof Ultimate !== 'undefined') {
      Ultimate.addCharge(Enemies.recentKills * (comboCount >= 5 ? 1.5 : 1));
    }
  }

  // ── XP orby a truhly ──
  const gotXp = Enemies.collectGems();
  if (gotXp > 0) {
    Audio.sfx('gem');
    gainXp(gotXp);
  }
  const chests = Enemies.collectChests();
  pendingChests += chests;
  if (chests && Player.lives < Player.maxLives) {   // truhla od elity zároveň spraví trup — odměna za riziko
    Player.lives += 1;
    UI.showNotify('HULL REPAIRED, +1 LIFE', '#7fcf9a');
  }

  // Výběr karty přímo v akci. Ne přes shop/narrativ/boss intro.
  if ((pendingLevelUps > 0 || pendingChests > 0) && !Upgrades.showing && !Hangar.showing
      && (Rounds.phase === 'PLAYING' || Rounds.phase === 'INTERMISSION' || Rounds.isBossRound())) {
    const onCard = card => {
      applyUpgradeCard(card);
      Player.invincible = Math.max(Player.invincible, 45);   // čas znovu se zorientovat
    };
    if (pendingChests > 0) {
      pendingChests--;
      Audio.sfx('legendary');
      Upgrades.show(W, H, onCard, 'CHEST', { chest: true });
    } else {
      pendingLevelUps--;
      Audio.sfx('rare');
      Upgrades.show(W, H, onCard, `LEVEL ${xpLevel - pendingLevelUps}`);
    }
  }

  // NOVA — update vlny + odpal mezerníkem
  Abilities.update();
  if (Input.take('active')) Abilities.use();
  if (typeof Ultimate !== 'undefined') {
    Ultimate.update(W, H);
    const novaTap = Input.takeNovaTap();
    if (Input.isDown('Space') || Input.pad.a || novaTap) _fireNova();
  }
  Power.update(); Heat.update();
  if (comboTimer > 0) {
    comboTimer--;
    if (comboTimer <= 0) comboCount = 0;
  }

  // Weapons update — pass enemy list + boss target
  const allTargets = [...Enemies.list];
  const bossTarget = Boss.asBossTarget();
  if (bossTarget) allTargets.push(bossTarget);

  Weapons.update(Player.x, Player.y, allTargets, W, H, frameCount, activePU.slow > 0);

  // Boss update
  Boss.update(W, H, activePU.slow > 0);
  if (Boss.view) { _bossAt.x = Boss.view.b.x; _bossAt.y = Boss.view.b.y; _bossAt.kind = Boss.view.kind; }
  if (Rounds.isBossRound()) {
    UI.updateBossBar(Boss.hp, Boss.maxHp, Boss.phase);
    if (Boss.checkPlayerBulletHit()) takeDamage(Boss.hitBy);
    // Spawn boss crystal reward when defeated
    if (Boss.defeated && !_bossDefeatedHandled) {
      _bossDefeatedHandled = true;
      Audio.nextTrack();
      Enemies.spawnBossCrystals(_bossAt.x, _bossAt.y);
      const won = Utils.loadJSON('vr_bosses', {}); won[_bossAt.kind] = (won[_bossAt.kind] || 0) + 1;   // trofej do hangáru
      try { localStorage.setItem('vr_bosses', JSON.stringify(won)); } catch (e) { /* soukromý režim */ }
    }
  } else {
    UI.hideBossBar();
  }

  // Crystal collection
  const earnedCrystals = Enemies.checkCrystalCollision();
  if (earnedCrystals > 0) {
    crystalsThisRun += earnedCrystals;
    Audio.sfx('pickup');
    if (earnedCrystals >= 4) UI.showNotify(`◆ +${earnedCrystals} CRYSTALS`, '#f2d488');
  }

  // Pickup collection
  const collected = Enemies.checkPickupCollision();
  collected.forEach(item => {
    pickupsCollected++;
    const def = CFG.POWERUPS[item.type];
    if (item.type === 'emp') {
      score += Enemies.triggerEMP();
      empFlash = 30;
      shakeTime = 15; shakeIntensity = 8;
      UI.showNotify('⚡ EMP PULSE ⚡', '#e88a6a');
      Audio.sfx('emp');
    } else {
      activePU[item.type] = def.duration;
      UI.showNotify(`${def.icon} ${def.name}`, def.color);
      Audio.sfx('pickup');
    }
  });

  // Player collision with enemies
  if (Enemies.checkPlayerCollision(activePU)) takeDamage();
  // Enemy bullets (fired by shooter role)
  if (Enemies.checkEnemyBulletCollision()) takeDamage();
  // Bomber death explosions
  if (Enemies.checkBomberExplosion()) takeDamage();

  // Score — pasivní přírůstek jen během aktivní hry (kola + boss).
  // Bez gate tikalo skóre i přes narrative/intermission/countdown → AFK farma.
  if (Rounds.phase === 'PLAYING' || Rounds.isBossRound()) {
    const mult = (activePU.double > 0 ? 2 : 1) * Player.scoreMult;
    score += mult;
  }
  score = Math.round(score);

  UI.updateScore(score);
  UI.updateRound(Rounds.current, CFG.ROUNDS.TOTAL, Rounds.timeLeft(), Rounds.phase);
  UI.updatePowerups(activePU);

  // Particles
  Particles.update(state, frameCount, W, H, Rounds.getDifficulty(), activePU.slow > 0);

  // shakeTime is decremented in draw()

  // Game won?
  if (Rounds.isGameDone()) {
    state = STATE.DEAD;
    _finishRun(true);
    setTimeout(() => { if (state === STATE.DEAD) Audio.stopMusic(); }, 800);
    UI.updateHighScore(highScore);
  }
}

// Dash: s kartou zraní každého jednou, Pevnost navíc malé nepřátele odhodí
const _dashHits = new Set();
function _dashTouch() {
  const heavy = Player.ship === 'tank', dmg = Player.dashHit;
  if (!heavy && !dmg) return;
  Enemies.list.forEach(e => {
    const dx = e.x - Player.x, dy = e.y - Player.y, d = Math.hypot(dx, dy) || 1;
    if (dmg && !_dashHits.has(e) && d < e.size * 0.6 + Player.w * 2) { _dashHits.add(e); e.hp -= dmg; Particles.spawn(e.x, e.y, '#f0953c', 8); }
    if (heavy && e.role !== 'elite' && d < 110) { e.x += dx / d * 13; e.y += dy / d * 13; }
  });
}

// Mizející obrysy za lodí při dashi a kolik dashů zbývá
function _drawDash() {
  const s = Player.h, col = '159,230,218';
  ctx.save(); ctx.lineJoin = 'round';
  if (!Flight.on) Player.ghosts.forEach(g => {
    ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.h);
    ctx.beginPath(); [[0, -1], [0.3, -0.1], [0.95, 0.5], [0.4, 0.62], [0, 0.45], [-0.4, 0.62], [-0.95, 0.5], [-0.3, -0.1]].forEach(p => ctx.lineTo(p[0] * s, p[1] * s)); ctx.closePath();
    ctx.fillStyle = `rgba(${col},${g.life * 0.3})`; ctx.fill(); ctx.strokeStyle = `rgba(${col},${g.life * 0.85})`; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  });
  const n = Player.dashMax, r = Player.w * 2 + 9, span = 0.42, gap = 0.12, a0 = Math.PI / 2 + (n * span + (n - 1) * gap) / 2;
  ctx.lineCap = 'butt';
  for (let i = 0; i < n; i++) {   // obloučky pod lodí, plní se zleva
    const a = a0 - i * (span + gap), k = i < Player.dashN ? 1 : i === Player.dashN ? Player.dashPct : 0;
    const arc = (c, w, q) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(Player.x, Player.y, r, a, a - span * q, true); ctx.stroke(); };
    arc('rgba(6,16,20,0.75)', 7, 1); arc('rgba(239,230,214,0.25)', 3.5, 1);
    if (k > 0) arc(k === 1 ? '#f0c24a' : 'rgba(240,194,74,0.55)', 3.5, k);
  }
  ctx.restore();
}

// ─── VOLNÝ VESMÍR ──────────────────────────────────────────────────────────
// Loď nemá žádné okraje. Kamera letí s ní: místo ní se posouvá celý svět, takže
// loď zůstává poblíž středu a před čumákem je vidět víc než za ním.
const _follow = { vx: 0, vy: 0 }, _bossAt = { x: 0, y: 0 };
// Myš je na obrazovce, loď ve světě pod kamerou: směr od lodi ke kurzoru
let _look = { x: 0, y: 0 };
function _aimVector() {
  const a = Input.getAim();
  if (!a) { _look.x *= 0.95; _look.y *= 0.95; return null; }
  let x = a.dx, y = a.dy;
  if (x === undefined) {
    x = (a.x - Cam.fx * (1 - Cam.k)) / Cam.k - Player.x;
    y = (a.y - Cam.fy * (1 - Cam.k)) / Cam.k - Player.y;
  } else { x *= 300; y *= 300; }
  // Pohled se zvolna předsune tam, kam se hráč dívá
  const m = Math.min(W, H), d = Math.hypot(x, y) || 1, p = Math.min(1, d / (m * 0.5)) * m * 0.13;
  _look.x += (x / d * p - _look.x) * 0.045; _look.y += (y / d * p - _look.y) * 0.045;
  return d > Player.w * 0.6 ? { x, y } : null;   // kurzor přímo na lodi: nech ji, jak je
}

function _followShip() {
  const f = _follow;
  f.vx += (Player.vx - f.vx) * 0.12; f.vy += (Player.vy - f.vy) * 0.12;
  const ahead = Math.min(W, H) * 0.012;
  const dx = f.vx + (Player.x - (W * 0.5 - f.vx * ahead - _look.x)) * 0.06;
  const dy = f.vy + (Player.y - (H * 0.5 - f.vy * ahead - _look.y)) * 0.06;
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
  [Player, Enemies, Hazards, Sectors, Voyage, Realms, BG, Boss, Weapons, Particles, Ultimate, Abilities, GFX].forEach(m => { if (m.shift) m.shift(dx, dy); });
  _bossAt.x -= dx; _bossAt.y -= dy;
}

// Moje loď: tenký kroužek se šipkou ve směru čumáku, nakreslený až nad výbuchy
function _drawShipMark() {
  const r = Player.w * 2, h = Player.heading, a = Player.invincible > 0 ? 0.95 : 0.6;
  ctx.save();
  ctx.translate(Player.x, Player.y); ctx.rotate(h);
  ctx.lineCap = 'round';
  [['rgba(6,16,20,0.55)', 5], [`rgba(214,246,240,${a})`, 2]].forEach(([c, w]) => {
    ctx.strokeStyle = c; ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2 + 0.42, Math.PI * 1.5 - 0.42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-7, -r + 1); ctx.lineTo(0, -r - 9); ctx.lineTo(7, -r + 1); ctx.stroke();
  });
  ctx.restore();
}

// Šipky na okraji obrazu: kde je boss, elita, truhla a bonus, když nejsou vidět
function _drawEdgeArrows(cam) {
  const list = [], add = (o, c, s) => list.push([o, c, s]);
  if (Boss.view) add(Boss.view.b, '#ff8a5c', 15);
  Enemies.list.forEach(o => { if (o.role === 'elite') add(o, '#f2c75c', 13); });
  Enemies.chests.forEach(o => add(o, '#f2c75c', 11));
  Enemies.pickups.forEach(o => add(o, '#7fe6a0', 9));
  Sectors.marks().forEach(m => list.push(m)); Voyage.marks().forEach(m => list.push(m));
  const top = 96, bot = H - 140, side = 26;
  list.forEach(([o, c, s]) => {
    const x = o.x * cam.k + cam.x, y = o.y * cam.k + cam.y, m = (o.size || 0) * 0.5;
    if (x > -m && x < W + m && y > -m && y < H + m) return;
    const px = Utils.clamp(x, side, W - side), py = Utils.clamp(y, top, bot);
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(y - py, x - px));
    ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.7, -s * 0.8); ctx.lineTo(-s * 0.3, 0); ctx.lineTo(-s * 0.7, s * 0.8); ctx.closePath();
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(6,16,20,0.8)'; ctx.stroke(); ctx.fillStyle = c; ctx.fill();
    ctx.restore();
    if (o.life) { const g = Math.atan2(y - py, x - px); Lives.heart(px - Math.cos(g) * (s + 15), py - Math.sin(g) * (s + 15), 20 + 3 * Math.sin(frameCount * 0.12), '#e2694f', '#ffc7ae'); }   // opravná sada: srdce za šipkou
  });
}

// ─── KAMERA ────────────────────────────────────────────────────────────────
// Pomalá, bez škubání: předsune se ve směru letu, při nástupu a pádu bosse
// na něj najede. Obrazovka = svět * k + (x, y). HUD kamera nehýbe.
const Cam = { k: 1, fx: 0, fy: 0, lx: 0, ly: 0,
  get mx() { return Math.max(0, (1 / this.k - 1) * W / 2); }, get my() { return Math.max(0, (1 / this.k - 1) * H / 2); } };   // o kolik je vidět za okraj
const _calmCamera = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function _updateCamera() {
  const v = Boss.view, live = state === STATE.PLAYING && !_calmCamera;
  const dying = live && v && v.b.dying, focus = live && v && (dying || Boss.entering);
  // V davu a proti bossovi se pomalu oddálí, ať je kam uhýbat (2D záloha nemá co ukázat za okrajem)
  const crowd = Utils.clamp((Enemies.list.length - 9) / 22, 0, 1);
  const base  = W < 560 ? 0.85 : 1;   // telefon: úzká plocha, kamera drží odstup pořád
  const wide  = !live || !GFX.on ? 1 : v ? Math.min(base, 0.9) : base - (W < 560 ? 0.08 : 0.13) * crowd;
  const goal  = dying ? 1.22 : focus ? 1.12 : wide;
  const e = focus ? 0.035 : Cam.k > 1.01 ? 0.05 : 0.014;
  Cam.k += (goal - Cam.k) * e;
  if (focus) { Cam.fx += (v.b.x - Cam.fx) * 0.12; Cam.fy += (v.b.y - Cam.fy) * 0.12; }
  else if (Cam.k < 1.004) { Cam.fx = W / 2; Cam.fy = H / 2; }
}

// Vlastní kurzor při letu: čtyři dílky a tečka, tmavý podklad, ať je vidět na všem
function _aiming() {
  const a = Input.getAim();
  return state === STATE.PLAYING && !!a && a.x !== undefined && !Upgrades.showing && !Hangar.showing && !Lobby.showing && !paused;
}
function _drawCrosshair() {
  const a = Input.getAim();
  if (!_aiming() || Flight.on) return;
  ctx.save(); ctx.translate(a.x, a.y); ctx.lineCap = 'round';
  [['rgba(6,16,20,0.75)', 5], ['#efe6d6', 2]].forEach(([c, w]) => {
    ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = w;
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(0, -14); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, w * 0.7, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}

// ─── DRAW ──────────────────────────────────────────────────────────────────
function draw() {
  document.body.classList.toggle('helm', state === STATE.PLAYING && (Flight.cine || Arrival.on));
  document.body.classList.toggle('aiming', _aiming() || (Flight.cine || Arrival.on) && state === STATE.PLAYING && !paused);   // mimo let se systémový kurzor musí vždycky vrátit
  Abilities.syncTouch(state === STATE.PLAYING && Input.touchSeen && !paused);
  ctx.clearRect(0, 0, W, H);
  if (Lobby.showing) {   // hangár má vlastní 3D plátno pod tímhle
    Lobby.frame();
    if (Hangar.showing) Hangar.draw(ctx, W, H, frameCount); else Input.drawStick(ctx);
    return;
  }

  let sx = 0, sy = 0;
  if (shakeTime > 0) {
    shakeTime--;
    const decay = shakeTime / 30;
    const t = frameCount;
    sx = (Math.sin(t * 0.9) * 0.6 + Math.sin(t * 2.1) * 0.4) * shakeIntensity * decay;
    sy = (Math.cos(t * 0.8) * 0.6 + Math.cos(t * 1.7) * 0.4) * shakeIntensity * decay;
  }

  _updateCamera();
  const flying = Flight.on;
  const fk = flying ? 1 - Flight.view : 1, ck = 1 + (Cam.k - 1) * fk;   // za lodí se přiblížení plynule vyrovná
  const film = Arrival.on && state === STATE.PLAYING;
  const camera = film ? Arrival.camera(sx, sy) : { k: ck, x: Cam.fx * (1 - ck) + Cam.lx * fk + sx, y: Cam.fy * (1 - ck) + Cam.ly * fk + sy };
  const camOn  = () => { ctx.save(); ctx.translate(camera.x, camera.y); ctx.scale(camera.k, camera.k); };
  const camOff = () => ctx.restore();
  camOn();

  if (GFX.on) GFX.render(W, H, sx, sy, camera);   // 3D vrstva leží pod tímto plátnem
  if (state === STATE.PLAYING && Flight.helm) { camOff(); Flight.drawHUD(ctx); return; }   // detail pilota: jen obraz, žádné HUD
  if (film) { camOff(); Arrival.draw(ctx); return; }
  if (!GFX.on) {
  // Background — fialové pro boss arenu, jinak normální
  const isBoss = Rounds.isBossRound();
  const bg = ctx.createRadialGradient(W/2, H*0.4, 0, W/2, H*0.4, W*0.85);
  if (isBoss) {
    bg.addColorStop(0,   '#100015');
    bg.addColorStop(0.5, '#080008');
    bg.addColorStop(1,   '#030003');
  } else {
    const mid = activePU.slow > 0 ? '#181808' : '#0d1018';
    bg.addColorStop(0,   activePU.slow > 0 ? '#1a1a06' : '#0f1220');
    bg.addColorStop(0.5, mid);
    bg.addColorStop(1,   '#050508');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(-20, -20, W+40, H+40);

  // Dynamic background (BH approaching)
  BG.draw(ctx, W, H, frameCount, Rounds.isBossRound());

  // ── Large cinematic nebula cloud around BH ──
  {
    const bhX = W * 0.5, bhY = H * 0.35;
    const bhS = BG.scale;
    // Outer smoke cloud
    [[0, 0, 0.85, '#3d1a00', 0.08],
     [-W*0.18, H*0.06, 0.55, '#1a0d30', 0.06],
     [ W*0.20, -H*0.05, 0.60, '#0d1a30', 0.05],
     [-W*0.10, H*0.12, 0.45, '#2a1400', 0.07],
     [ W*0.12,  H*0.10, 0.50, '#1a0010', 0.05],
    ].forEach(([ox, oy, sc, col, al]) => {
      const r = Math.min(W, H) * (0.55 + bhS * 0.3) * sc;
      const g2 = ctx.createRadialGradient(bhX + ox, bhY + oy, 0, bhX + ox, bhY + oy, r);
      g2.addColorStop(0,   col + 'cc');
      g2.addColorStop(0.45, col + '66');
      g2.addColorStop(1,   'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.globalAlpha = al * (0.6 + bhS * 0.4);
      ctx.fillRect(0, 0, W, H);
    });
    ctx.globalAlpha = 1;
  }

  // Stars
  Particles.drawStars(ctx, frameCount);
  }

  // Speed lines — pruhy pohybu za letu
  if (state === STATE.PLAYING) {
    if (!GFX.on) Particles.drawSpeedLines(ctx, Rounds.getDifficulty());
  }


  // EMP waves
  Particles.drawEmpWaves(ctx);

  // Hazards (planets, pillars — behind enemies)
  if (flying) Flight.draw(ctx);
  Hazards.draw(ctx, frameCount);
  if (state === STATE.PLAYING) { Sectors.draw(ctx); if (!flying) Voyage.draw(ctx); }

  if (!flying) {
  // Enemies
  Enemies.draw(ctx); Squad.draw(ctx);

  // Boss
  Boss.draw(ctx, frameCount);

  // NOVA vlna
  Ultimate.draw(ctx); Abilities.draw(ctx);

  // Projectiles
  Weapons.draw(ctx);
  }

  // Player
  if (state === STATE.PLAYING) {
    Lives.track();
    if (!flying) Player.draw(ctx, frameCount, activePU);
    camOff(); if (flying && Flight.cine) { Flight.drawFlash(ctx); Flight.drawHUD(ctx); return; }   // filmový záběr: žádné ukazatele
    Sectors.drawHUD(ctx, W, H); if (flying) { Flight.drawFlash(ctx); Flight.drawHUD(ctx); }
    if (!flying) { Weapons.drawMagHUD(ctx, W, H, frameCount); Ultimate.drawHUD(ctx, W, H, frameCount); }
    Abilities.drawHUD(ctx, W, H); Horde.drawHUD(ctx, W, H);
    UI.drawSynergiesHUD(ctx, W, H, frameCount);
    UI.drawLoadoutHUD(ctx, W, H);
    Input.drawStick(ctx);

    // ── XP lišta — tenký pruh přes celý horní okraj + číslo úrovně ──
    {
      const bh  = 4;
      const pct = Math.min(1, xp / xpToNext);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, 0, W, bh);
      const xg = ctx.createLinearGradient(0, 0, W, 0);
      xg.addColorStop(0, '#21687b');
      xg.addColorStop(1, '#7fcbe0');
      ctx.fillStyle = xg;
      ctx.fillRect(0, 0, W * pct, bh);
      ctx.shadowBlur = 0;
      // Číslo úrovně vlevo nahoře
      ctx.font      = `700 15px ${Utils.WORD}`;
      ctx.fillStyle = 'rgba(239,230,214,0.85)';
      ctx.textAlign = 'left';
      ctx.fillText(`LEVEL ${xpLevel}`, 12, H - 62);
    }

    // ── Zaměřovač: na koho míří čumák ──
    camOn();
    const aim = Weapons.aimed;
    if (aim && aim.hp > 0 && !flying) {
      const rr = Math.max(aim.size + 12, 22);
      ctx.save(); ctx.translate(aim.x, aim.y); ctx.lineCap = 'round';
      [['rgba(6,16,20,0.6)', 5], ['#9fe8ff', 2]].forEach(([c, w]) => {
        ctx.strokeStyle = c; ctx.lineWidth = w;
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, rr, i * Math.PI / 2 + 0.55, i * Math.PI / 2 + 1.02); ctx.stroke(); }
      });
      ctx.restore();
    }
    camOff();

    // ── Warning overlay — close big asteroid ──
    const dangerEnemy = Enemies.nearest(Player.x, Player.y, 140);
    if (dangerEnemy && !GFX.on) {   // ve 3D blízkost čtou světla a kontury, celoplošná červená jen ruší
      const wa = 0.06 + 0.04 * Math.sin(frameCount * 0.25);
      ctx.fillStyle = `rgba(255,20,20,${wa})`;
      ctx.fillRect(0, 0, W, H);
      // Warning border
      ctx.strokeStyle = `rgba(255,60,60,${0.3 + 0.2*Math.sin(frameCount*0.3)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, W-8, H-8);
    }

    // ── Bottom HUD bar — AMMO / SPEED / SHIELDS ──
    const hudH  = 52;
    const hudY  = H - hudH;

    const hudBg = ctx.createLinearGradient(0, hudY - 14, 0, H);
    hudBg.addColorStop(0,    'rgba(0,2,8,0)');
    hudBg.addColorStop(0.40, 'rgba(0,2,8,0.75)');
    hudBg.addColorStop(1,    'rgba(0,1,5,0.92)');
    ctx.fillStyle = hudBg;
    ctx.fillRect(0, hudY - 14, W, hudH + 14);

    // Separator — barely visible
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth   = 1;
    ctx.beginPath(); ctx.moveTo(0, hudY); ctx.lineTo(W, hudY); ctx.stroke();

    const col     = W / 3;
    const labelY  = hudY + 14;
    const valueY  = hudY + 40;
    const labelSz = 13;
    const valueSz = Utils.clamp(W * 0.038, 13, 20);

    function _hudStat(label, value, cx2, warn) {
      ctx.textAlign  = 'center';
      ctx.shadowBlur = 0;
      // Label
      ctx.font      = `700 ${labelSz}px ${Utils.WORD}`;
      ctx.fillStyle = 'rgba(239,230,214,0.72)';
      ctx.fillText(label, cx2, labelY);
      // Value
      ctx.font      = `900 ${valueSz}px Orbitron, monospace`;
      ctx.fillStyle = warn
        ? 'rgba(226, 96, 76, 0.90)'
        : 'rgba(255, 255, 255, 0.84)';
      // Subtle drop shadow for depth
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillText(value, cx2 + 1, valueY + 1);
      ctx.fillStyle = warn ? 'rgba(226,96,76,0.90)' : 'rgba(255,255,255,0.84)';
      ctx.fillText(value, cx2, valueY);
    }

    _hudStat('KILLS',  killsThisRun,   col * 0.5, false);

    // COMBO místo dřívějšího fake SPEED (score*4+400 nic neměřilo)
    const comboVal = comboCount >= 3 ? `${comboCount} ×${comboMult(comboCount)}` : '—';
    _hudStat('COMBO',  comboVal,       col * 1.5, false);
    Heat.draw(ctx, col * 1.5, hudY - 14);

    // Životy
    const hx = col * 2.5;
    _hudStat('LIVES', '', hx);
    Lives.row(hx, hudY + 34, 25, col * 0.92);

    // Pancéřové desky nad životy; ta, co se obnovuje, se plní zleva
    for (let i = 0; i < Player.armorMax; i++) {
      const w = 20, h = 7, ax = hx + (i - Player.armorMax / 2) * (w + 4) + 2, ay = hudY - 12;
      ctx.fillStyle = 'rgba(6,16,20,0.8)'; ctx.fillRect(ax - 2, ay - 2, w + 4, h + 4);
      ctx.fillStyle = 'rgba(109,183,216,0.22)'; ctx.fillRect(ax, ay, w, h);
      const fill = i < Player.armor ? 1 : i === Player.armor ? Player.armorPct : 0;
      ctx.fillStyle = fill === 1 ? '#6db7d8' : '#4a7f96'; ctx.fillRect(ax, ay, w * fill, h);
    }

    // Progress bar
    if (Rounds.phase === 'PLAYING') {
      const target = Rounds.getKillGoal();
      {
        const pct    = Math.min(1, Voyage.on ? Voyage.progress : Sectors.kind ? Sectors.progress : (killsThisRun - roundKillStart) / target);
        const bw     = W * 0.5;
        const bx     = (W - bw) / 2;
        const by     = H - 5;
        const barCol = pct >= 1 ? '#7fcf9a' : pct > 0.6 ? '#f0c24a' : '#62c4d8';
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fillRect(bx, by, bw, 3);
        ctx.fillStyle = barCol; ctx.shadowColor = barCol; ctx.shadowBlur = 6;
        ctx.fillRect(bx, by, bw * pct, 3);
        ctx.shadowBlur = 0;
      }
    }

    // ── Tilt indicator (mobile) ──
    if (Input.tiltEnabled) {
      ctx.font      = '10px Orbitron, monospace';
      ctx.fillStyle = '#62c4d822';
      ctx.textAlign = 'center';
      ctx.fillText('↕↔ TILT', W / 2, hudY - 8);
    }
    camOn();
  }

  // Explosions (behind particles)
  if (!GFX.on) Particles.drawExplosions(ctx);

  // Particles
  Particles.drawParticles(ctx);
  if (!GFX.on) Particles.drawDebris(ctx);
  Particles.drawWords(ctx);
  if (Particles.drawDamageNumbers) Particles.drawDamageNumbers(ctx);
  if (state === STATE.PLAYING && !(Boss.view && Boss.view.b.dying)) { if (!flying || Flight.live) _drawDash(); if (!flying) _drawShipMark(); }

  camOff();
  if (state === STATE.PLAYING && !flying) _drawEdgeArrows(camera);

  // Slow-mo tint
  if (activePU.slow > 0) {
    ctx.fillStyle = `rgba(255, 204, 0, ${0.02 + 0.01 * Math.sin(frameCount * 0.05)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // ── Screen-space FX (post-process layer) ──────────────────────────────
  if (state === STATE.PLAYING) _drawScreenFX();

  // ── Warp flash (round transition) ──
  if (warpFlash > 0 && GFX.on) warpFlash--;   // ve 3D se místo mřížky protáhnou hvězdy
  else if (warpFlash > 0) {
    warpFlash--;
    const wf = warpFlash / 50;
    const wg = ctx.createRadialGradient(W/2, H/2, 0, W/2, H/2, Math.max(W,H) * 0.9);
    wg.addColorStop(0,   `rgba(92,214,192,${wf * 0.7})`);
    wg.addColorStop(0.4, `rgba(0,180,255,${wf * 0.3})`);
    wg.addColorStop(1,   `rgba(0,0,0,0)`);
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, W, H);
    const lineCount = 24;
    for (let i = 0; i < lineCount; i++) {
      const a   = (i / lineCount) * Math.PI * 2;
      const len = (1 - wf) * Math.max(W, H) * 0.85;
      const sr  = wf * 60;
      ctx.strokeStyle = `rgba(92,214,192,${wf * 0.5})`;
      ctx.lineWidth   = 1.2;
      ctx.beginPath();
      ctx.moveTo(W/2 + Math.cos(a)*sr,       H/2 + Math.sin(a)*sr);
      ctx.lineTo(W/2 + Math.cos(a)*(sr+len), H/2 + Math.sin(a)*(sr+len));
      ctx.stroke();
    }
  }

  // Screen flash — radial burst from player position
  if (screenFlash.a > 0) {
    const fr  = `${screenFlash.r},${screenFlash.g},${screenFlash.b}`;
    const flx = state === STATE.PLAYING ? Player.x : W / 2;
    const fly = state === STATE.PLAYING ? Player.y : H / 2;
    const fg  = ctx.createRadialGradient(flx, fly, 0, flx, fly, W * 0.7);
    fg.addColorStop(0,   `rgba(${fr},${screenFlash.a * 0.9})`);
    fg.addColorStop(0.25,`rgba(${fr},${screenFlash.a * 0.5})`);
    fg.addColorStop(1,   `rgba(${fr},0)`);
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, W, H);
    screenFlash.a = Math.max(0, screenFlash.a - 0.07);
  }

  // Overlay screens (drawn outside shake)
  if (Hangar.showing) {
    Hangar.draw(ctx, W, H, frameCount);
  } else if (Upgrades.showing) {
    Upgrades.draw(ctx, W, H, frameCount);
  } else if (Rounds.isCountdown() && state === STATE.PLAYING) {
    UI.drawCountdownOverlay(ctx, W, H, Rounds.countdownValue, frameCount, Sectors.info);
  } else if (Rounds.isIntermission() && state === STATE.PLAYING) {
    UI.drawIntermissionOverlay(ctx, W, H, Rounds.current, CFG.ROUNDS.TOTAL, frameCount);
  }
}

// ─── SCREEN-SPACE FX RENDERING ─────────────────────────────────────────────
// Cheap canvas-only post-processing. Reads from global Fx object.
function _drawScreenFX() {
  // 1. Crit flash — quick warm white pulse vignette
  if (Fx.critFlash > 0.02) {
    const a = Fx.critFlash;
    const cg = ctx.createRadialGradient(W/2, H/2, Math.min(W,H)*0.15, W/2, H/2, Math.max(W,H)*0.7);
    cg.addColorStop(0,   `rgba(255, 240, 180, ${a * 0.18})`);
    cg.addColorStop(0.5, `rgba(255, 200, 80,  ${a * 0.10})`);
    cg.addColorStop(1,   'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Boss-hit rim — red edges flash on damage
  if (Fx.bossHitFlash > 0.02) {
    const a = Fx.bossHitFlash;
    const bg = ctx.createRadialGradient(W/2, H/2, Math.min(W,H)*0.30, W/2, H/2, Math.max(W,H)*0.85);
    bg.addColorStop(0,   'rgba(0,0,0,0)');
    bg.addColorStop(0.55, `rgba(217, 100, 74, ${a * 0.10})`);
    bg.addColorStop(1,    `rgba(217, 100, 74, ${a * 0.45})`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  }

  // 3. Damage chromatic aberration — quick red/cyan ghost on screen edges
  Heat.glow(ctx);
  if (Fx.damagePulse > 0.04) {
    const a = Fx.damagePulse;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(217, 100, 74, ${a * 0.12})`;
    ctx.fillRect(-3 * a, 0, W, H);
    ctx.fillStyle = `rgba(40, 200, 255, ${a * 0.10})`;
    ctx.fillRect( 3 * a, 0, W, H);
    ctx.restore();
  }

  // 4. Shield aura — cyan vignette while shield active
  if (Fx.shieldAura > 0.05) {
    const a = Fx.shieldAura;
    const pulse = 0.85 + 0.15 * Math.sin(frameCount * 0.18);
    const sg = ctx.createRadialGradient(W/2, H/2, Math.min(W,H)*0.28, W/2, H/2, Math.max(W,H)*0.85);
    sg.addColorStop(0,   'rgba(0,0,0,0)');
    sg.addColorStop(0.55, `rgba(60, 200, 255, ${a * 0.04 * pulse})`);
    sg.addColorStop(1,    `rgba(0, 170, 255,  ${a * 0.22 * pulse})`);
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);
  }

  // 5. Slow-mo overlay — warm vignette darkens edges (existing tint stays for color)
  if (Fx.slowmoTint > 0.05) {
    const a = Fx.slowmoTint;
    const tg = ctx.createRadialGradient(W/2, H/2, Math.min(W,H)*0.30, W/2, H/2, Math.max(W,H)*0.85);
    tg.addColorStop(0, 'rgba(0,0,0,0)');
    tg.addColorStop(1, `rgba(60, 35, 0, ${a * 0.32})`);
    ctx.fillStyle = tg;
    ctx.fillRect(0, 0, W, H);
  }

  // 6. Poslední život: okraje tepou v rytmu srdce, střed zůstane čistý
  if (Lives.last && state === STATE.PLAYING) {
    const k = 0.42 + 0.58 * Lives.beat();
    const lg = ctx.createRadialGradient(W/2, H/2, Math.min(W,H)*0.40, W/2, H/2, Math.hypot(W,H)*0.52);
    lg.addColorStop(0,   'rgba(150, 50, 36, 0)');
    lg.addColorStop(0.5, `rgba(170, 60, 42, ${k * 0.16})`);
    lg.addColorStop(1,   `rgba(200, 78, 54, ${k * 0.46})`);
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, W, H);
  }
  _drawCrosshair();
}

// ─── PAUSE ─────────────────────────────────────────────────────────────────
let paused = false;

function _canPause() {
  return state === STATE.PLAYING && !Cinema.on && !Upgrades.showing && !Hangar.showing
    && !Rounds.isGameDone();
}

function setPaused(p) {
  if (paused === p) return;
  paused = p;
  document.getElementById('pause-screen').classList.toggle('visible', p);
  if (p) {
    Audio.suspend();
    draw();
    ctx.fillStyle = 'rgba(2, 4, 10, 0.55)'; ctx.fillRect(0, 0, W, H);
  } else {
    Audio.resume();
    _lastTime = performance.now();
    _acc = 0;
  }
}

document.addEventListener('keydown', e => {
  if ((e.code === 'Escape' || e.code === 'KeyP') && (paused || _canPause())) {
    setPaused(!paused);
  }
});

// Klik myší = NOVA. Dotyk řeší Input (ťuknutí / druhý prst), jinak by ji
// odpálilo každé položení prstu na joystick.
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button === 0 && !e.target.closest('button') && _canPause() && !paused && !Flight.on && !Arrival.on && !Drift.on) _fireNova();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && _canPause()) setPaused(true);
});

// ─── MAIN LOOP ─────────────────────────────────────────────────────────────
// Fixed timestep — logika běží vždy v 60Hz krocích nezávisle na refresh rate
// displeje (120Hz mobil, 144Hz monitor). Vykresluje se jednou za rAF.
const STEP_MS = 1000 / 60;
let _lastTime = performance.now();
let _acc = 0;

function _stepGame() {
  if (Hangar.showing) Hangar.padInput(Input.pad);
  else if (Lobby.showing) Lobby.padInput(Input.pad);

  // Enter / mezerník / gamepad: start z menu a restart po konci runu.
  // Z menu jen když je opravdu vidět (ne pod onboardingem).
  if (Input.isStartPressed() && !Hangar.showing && !Lobby.showing) {
    const menuVisible = !document.getElementById('start-screen').classList.contains('hidden');
    if ((state === STATE.MENU && menuVisible) || (state === STATE.DEAD && deadFrames > 45)) takeOff();
  }

  if (slowmo > 0) {
    slowmo--;
    if (slowmo % 2 === 0) update();
  } else {
    update();
  }
}

function loop(now) {
  if (now === undefined) now = performance.now();
  _acc += now - _lastTime;
  _lastTime = now;

  Input.poll();
  if (Input.pad.start && !Cinema.on && (paused || _canPause()) ) { setPaused(!paused); Input.clearPad(); }

  if (Cinema.on && (Input.pad.a || Input.pad.start)) Cinema.skip();
  if (paused || Cinema.on) {
    Input.clearPad();
    // Frame je zamrzlý (vykreslený v setPaused) — jen čekáme na odpauzování
    _acc = 0;
    requestAnimationFrame(loop);
    return;
  }

  // Po dlouhém zdržení (alt-tab, lag spike) nedohánět víc než 5 kroků
  if (_acc > STEP_MS * 5) _acc = STEP_MS * 5;

  while (_acc >= STEP_MS) {
    _acc -= STEP_MS;
    _stepGame();
    Input.clearPad();   // hrana platí jen pro první krok
  }

  // Chyba v jednom snímku nesmí hru zastavit: další snímek se plánuje vždy
  requestAnimationFrame(loop);
  draw();
}

// Auto-start if coming from onboarding
if (localStorage.getItem('vr_autostart')) {
  localStorage.removeItem('vr_autostart');
  startGame();
}
loop();
