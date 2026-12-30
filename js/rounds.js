// ─── VOID RUNNER — ROUNDS ───────────────────────────────────────────────────

const Rounds = (() => {
  let current = 1;
  let timer = 0;
  let intermissionTimer = 0;
  let countdownTimer = 0;
  let phase = 'PLAYING';   // PLAYING | INTERMISSION | UPGRADE | COUNTDOWN | BOSS | BOSS_DEAD | JUMP | DONE
  let jumped = false;
  let frameCount = 0;

  const TOTAL = CFG.ROUNDS.TOTAL;
  const INTER = CFG.ROUNDS.INTERMISSION;

  let roundFrames = 0;    // odehrané framy v tomto kole (endless nemá časovač)
  let gameMode = 'story'; // story | endless | hardcore

  // Délka kola ve snímcích, roste s kolem ve všech režimech
  function _roundFrames() {
    const B = CFG.BALANCE;
    return 60 * Math.min(B.ROUND_SEC_MAX, B.ROUND_SEC + (current - 1) * B.ROUND_SEC_GROW) * (gameMode === 'hardcore' ? 0.8 : 1);
  }

  function reset() {
    const vr = Utils.loadJSON('vr_player', {});
    gameMode = vr.mode || 'story';

    current = 1;
    timer   = _roundFrames();
    intermissionTimer = 0;
    phase   = 'PLAYING';
    frameCount = 0;
    roundFrames = 0;

    Voyage.reset();
    if (/[?&]try=voyage\b/.test(location.search)) { Voyage.start(); current = TOTAL + 1; }
    if (Voyage.on || Sectors.kindFor(1)) return _beginRound();
    countdownTimer = 120; phase = 'COUNTDOWN';   // rovnou do hry, jen chvíle na uchopení ovládání
  }

  function getDifficulty() {
    if (Voyage.on) return Voyage.speed;
    const idx = Math.min(current - 1, CFG.DIFFICULTY.length - 1);
    const d = CFG.DIFFICULTY[idx];
    const over = current > CFG.DIFFICULTY.length ? 1 + (current - CFG.DIFFICULTY.length) * 0.12 : 1;
    return d ? d.speed * over : 3.2;
  }

  function getSpawnRate() {
    const idx = Math.min(current - 1, CFG.DIFFICULTY.length - 1);
    const d = CFG.DIFFICULTY[idx];
    const over = current > CFG.DIFFICULTY.length ? 1 + (current - CFG.DIFFICULTY.length) * 0.15 : 1;
    return Math.max(3, Math.round(d.spawnRate / over / (CFG.BALANCE.SPAWN + (current - 1) * CFG.BALANCE.SPAWN_GROW)));
  }

  // Velikost vlny nájezdu (burst) pro aktuální kolo
  function getObstacleCount() {
    const idx = Math.min(current - 1, CFG.DIFFICULTY.length - 1);
    const d = CFG.DIFFICULTY[idx];
    return d ? (d.obstacleCount || 1) : 4;
  }

  // Který boss přijde po tomhle kole (null = žádný)
  function _bossAfter() {
    if (Voyage.on) return Voyage.boss;
    if (gameMode === 'endless') return current % 5 ? null : ['cruiser', 'guardian', 'crystal'][(current / 5 - 1) % 3];
    return { 4: 'cruiser', 7: 'crystal' }[current] || (current >= TOTAL ? 'guardian' : null);
  }

  // Nové kolo: krátký odpočet
  function _beginRound() {
    timer = Sectors.begin(current) || _roundFrames();
    if (Voyage.on) Voyage.begin();
    countdownTimer = Sectors.kind || Voyage.on ? 180 : 120; phase = 'COUNTDOWN';   // 2s odpočet — drž tempo; zvláštní kolo má navíc čas na přečtení úkolu
  }

  function _startBoss(W, H, kind) {
    if (Player.lives < Player.maxLives) Player.lives += 1;   // nádech před bossem
    phase = 'BOSS';
    Boss.spawn(W, H, kind);
    Enemies.clear();
    Hazards.clear();
    Arrival.start(kind);   // filmový příchod, boj začne až po něm
  }

  function tick(W, H) {
    frameCount++;

    if (phase === 'INTERMISSION') {
      intermissionTimer--;
      if (intermissionTimer <= 0) {
        const boss = _bossAfter(), next = () => {
          if (boss) {
            _startBoss(W, H, boss);
          } else {
            current++;
            _beginRound();
          }
        };
        // Karta po každém kole; před bossem ne, tu dostane hráč až za výhru.
        if (boss) next();
        else { phase = 'UPGRADE'; Upgrades.showShop(W, H, card => { _applyCard(card); }, next); }
      }
      return;
    }

    if (phase === 'UPGRADE') {
      // Upgrades.update() is handled in game.js when Upgrades.showing is true
      return;
    }

    if (phase === 'COUNTDOWN') {
      countdownTimer--;
      if (countdownTimer <= 0) {
        phase = 'PLAYING';
        roundFrames = 0;
        Audio.sfx('round');
      }
      return;
    }

    if (phase === 'BOSS') {
      // Boss fight — no timer, just survive until boss is dead
      if (Boss.defeated) {
        phase = 'BOSS_DEAD';
        intermissionTimer = INTER;
      }
      return;
    }

    if (phase === 'BOSS_DEAD') {
      intermissionTimer--;
      if (intermissionTimer === INTER - 40) Enemies.endRound();   // kořist doletí k lodi, za skokem už nebude
      const clip = gameMode !== 'endless' && !Voyage.on && { 4: 'po-nemesis', 7: 'po-meduze' }[current];   // kousek příběhu před skokem
      if (clip && intermissionTimer === INTER - 1) Cinema.preload(clip);
      if (intermissionTimer <= 0) {
        const go = () => { phase = 'JUMP'; jumped = false; Weapons.clearProjectiles(); Flight.jump(gameMode === 'endless' || Voyage.on || current < TOTAL); };
        if (clip) Cinema.play(clip, go); else go();
      }
      return;
    }

    // Hyperskok: v bílém záblesku se vymění místo i číslo kola, po něm přijde karta
    if (phase === 'JUMP') {
      const last = gameMode !== 'endless' && !Voyage.on && current >= TOTAL;
      if (!jumped && (Flight.swapped || !Flight.on)) { jumped = true; if (last) Cinema.preload('konec'); if (!last) current++; Boss.clear(); }
      if (jumped && !Flight.on) {
        const onward = () => {
          // Boss uprostřed cesty — odměna: karta a dva životy zpět, pak se letí dál
          if (Player.lives < Player.maxLives) Player.lives = Math.min(Player.maxLives, Player.lives + 2);
          phase = 'UPGRADE';
          const ult = Ultimate.cards().length > 0;   // za bosse si hráč vybere ultimátku
          Upgrades.showShop(W, H, card => { _applyCard(card); }, _beginRound, ult ? 'CHOOSE YOUR ULTIMATE' : null, { ultimate: ult });
        };
        // Konec příběhu: po závěrečném videu se letí dál, za hranici, už bez kol
        if (last) { phase = 'BEYOND'; Cinema.play('konec', () => { Voyage.start(); current++; onward(); }); } else onward();
      }
      return;
    }

    if (phase === 'PLAYING') {
      roundFrames++;
      if (Voyage.on) return;   // bez časovače, konec určí hráč branou
      timer--;
      if (timer <= 0) {
        phase = 'INTERMISSION';
        intermissionTimer = INTER;
        Enemies.endRound();
        Weapons.clearProjectiles();
      }
    }
  }

  function summon() { if (phase !== 'PLAYING') return; phase = 'INTERMISSION'; intermissionTimer = 75; Enemies.endRound(); Weapons.clearProjectiles(); }   // hráč vletěl do brány
  function finishRound() { if (phase === 'PLAYING') timer = Math.min(timer, 1); }   // zvláštní kolo splněno dřív
  function _applyCard(card) { applyUpgradeCard(card); }

  function shouldSpawnEnemies() {
    return phase === 'PLAYING';
  }

  function isBossRound() {
    return phase === 'BOSS';
  }

  function isUpgradeScreen() {
    return phase === 'UPGRADE';
  }

  function isGameDone() { return phase === 'DONE'; }

  function isIntermission() {
    return phase === 'INTERMISSION' || phase === 'BOSS_DEAD';
  }

  // Returns 0-1 progress of current round
  function progress() {
    if (phase !== 'PLAYING') return 1;
    return 1 - timer / DUR;
  }

  // Bonusový úkol: tolik sestřelů během kola
  function getKillGoal() { return CFG.BALANCE.KILL_GOAL + (current - 1) * CFG.BALANCE.KILL_GOAL_GROW; }
  function timeLeft() {
    return Math.max(0, Math.ceil(timer / 60));
  }

  function isCountdown() { return phase === 'COUNTDOWN'; }

  return {
    reset, tick, finishRound, summon, getDifficulty, getSpawnRate, getObstacleCount,
    shouldSpawnEnemies, isBossRound, isUpgradeScreen, isGameDone, isIntermission, isCountdown,
    progress, timeLeft, getKillGoal, get endless() { return gameMode === 'endless'; },
    get current()        { return current; },
    get phase()          { return phase; },
    get roundFrames()    { return roundFrames; },
    get frameCount()     { return frameCount; },
    get countdownValue() { return Math.max(1, Math.ceil(countdownTimer / 60)); },
  };
})();
