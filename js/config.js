// ─── VOID RUNNER — CONFIG ───────────────────────────────────────────────────

const CFG = {
  // Canvas / general
  BG_COLOR: '#0a0a0f',

  // Player
  PLAYER: {
    ARMOR_MAX: 4,          // nejvíc pancéřových desek z karet
    ARMOR_REGEN: 1200,     // snímků na obnovení jedné desky (20 s)
    W: 17, H: 23,            // menší loď — víc prostoru v poli, férovější hitbox
    SPEED: 7.2,              // max rychlost v px/frame (target-velocity model)
    RESPONSE: 0.32,          // jak rychle loď dosáhne cílové rychlosti (1 = okamžitě)
    TRAIL_LEN: 18,
    TRAIL_LEN_BOOST: 32,
    INVINCIBLE_START: 120,   // frames po spawnu
  },

  MAX_WEAPONS: 3,          // víc zbraní loď neunese, pak se jen vylepšují

  // Dash: malá loď ho má víckrát, velká míň. cd = snímků na jedno nabití
  DASH: {
    FRAMES: 11, SAFE: 5,     // délka výpadu + kolik snímků ochrany navíc
    scout:   { n: 3, cd: 130, v: 23 },
    fighter: { n: 2, cd: 160, v: 21 },
    tank:    { n: 1, cd: 200, v: 17 },
  },

  // Aktivní věci: jedna na loď, spouští se sama jen na povel. cd podle úrovně 1–3
  ACTIVES: {
    shield: { name: 'NOUZOVÝ ŠTÍT',  icon: '🛡', color: '#4aa6c9', cd: [1500, 1200, 960], desc: 'Na 3 s tě kryje štít' },
    push:   { name: 'TLAKOVÁ VLNA',  icon: '🌊', color: '#5cd6c0', cd: [1080, 840, 660],  desc: 'Smaže střely a odhodí nepřátele' },
    slow:   { name: 'ZPOMALENÍ ČASU', icon: '⏳', color: '#f0c24a', cd: [1680, 1380, 1080], desc: 'Na 3 s zpomalí všechno kromě tebe' },
  },

  // Ultimátky: NOVA od startu, po bossovi si hráč vybere
  ULTIMATES: {
    nova: { name: 'NOVA',         short: 'NOVA',   icon: '💥', color: '#5cd6c0', desc: 'Vlna přes celou obrazovku' },
    beam: { name: 'HVĚZDNÝ PAPRSEK', short: 'PAPRSEK', icon: '🔆', color: '#f0c24a', desc: 'Silný paprsek tam, kam se loď dívá' },
    hole: { name: 'ČERNÁ DÍRA',   short: 'DÍRA',   icon: '🌀', color: '#f0953c', desc: 'Vtáhne nepřátele před lodí a drtí je' },
  },

  // Rounds
  ROUNDS: {
    TOTAL: 10,
    ROUND_DURATION: 1080,    // frames (~18s při 60fps) — kratší kola = častější odměny
    BOSS_ROUND: 10,
    INTERMISSION: 120,       // frames mezi koly (2s) — čekání je nepřítel tempa
  },

  // Difficulty scaling per round
  DIFFICULTY: [
    { round: 1,  spawnRate: 26, speed: 1.1, obstacleCount: 4 },
    { round: 2,  spawnRate: 23, speed: 1.2, obstacleCount: 6 },
    { round: 3,  spawnRate: 21, speed: 1.3, obstacleCount: 8 },
    { round: 4,  spawnRate: 19, speed: 1.42, obstacleCount: 9 },
    { round: 5,  spawnRate: 17, speed: 1.54, obstacleCount: 11 },
    { round: 6,  spawnRate: 15, speed: 1.66, obstacleCount: 12 },
    { round: 7,  spawnRate: 13, speed: 1.78, obstacleCount: 14 },
    { round: 8,  spawnRate: 11, speed: 1.9, obstacleCount: 16 },
    { round: 9,  spawnRate: 10, speed: 2.02, obstacleCount: 18 },
    { round: 10, spawnRate: 9,  speed: 2.15, obstacleCount: 20 },
  ],

  // Tempo hry. Všechno roste s kolem, ne se skóre (to utíkalo rychleji než obtížnost)
  BALANCE: {
    ROUND_SEC: 18, ROUND_SEC_GROW: 1, ROUND_SEC_MAX: 30,   // délka kola
ENEMY_HP: 0.2, ENEMY_HP_SQ: 0.09, ENEMY_HP_LATE: 0.05,   // výdrž nepřátel: lineárně + kvadraticky, protože i síla lodi se násobí
    SPAWN: 1.0, SPAWN_GROW: 0.12,                          // násobek hustoty a jeho růst za kolo
    KILL_GOAL: 14, KILL_GOAL_GROW: 6, GOAL_CRYSTALS: 6,    // bonusový úkol kola
    PICKUP_FRAMES: 420,                                    // bonus zhruba každých 7 s
    BOSS_HP: { cruiser: 1.0, crystal: 1.8, guardian: 2.3 },
  },

  // Horda: časy ve snímcích, počet = COUNT + kolo × PER_ROUND, od kola TWO_SIDES ze dvou stran
  HORDE: { MIN_ROUND: 3, AT: 420, WARN: 120, RUSH: 260, CALM: 150, COUNT: 28, PER_ROUND: 6, MAX: 85, TWO_SIDES: 5, HP: 0.5, SPEED: 2.6, CAP: 95, CRYSTALS: 5 },

  // Strop počtu nepřátel na mapě — chrání FPS (žádný object pooling)
  MAX_ENEMIES: 70,

  // Weapons
  WEAPONS: {
    basic: {
      id: 'basic',
      name: 'ZÁKLADNÍ LASER',
      icon: '🔫',
      color: '#3fe3c0',
      damage: 1,
      fireRate: 12,       // frames mezi výstřely (5/s — tempo!)
      speed: 12,
      size: 4,
      pattern: 'single',  // single | spread | orbit | beam | ring
      unlocked: true,
    },
    spread: {
      id: 'spread',
      name: 'BROKOVNICE',
      icon: '🌟',
      color: '#f4ec6a',
      damage: 1,
      fireRate: 24,
      speed: 11,
      size: 3,
      pattern: 'spread',
      unlocked: false,
    },
    orbit: {
      id: 'orbit',
      name: 'ORBIT BOLA',
      icon: '⚪',
      color: '#f3ead6',
      damage: 2,
      fireRate: 0,        // continuous orbit
      speed: 0,
      size: 8,
      pattern: 'orbit',
      unlocked: false,
    },
    missile: {
      id: 'missile',
      name: 'NAVÁDĚCÍ STŘELA',
      icon: '🚀',
      color: '#4d8dff',
      damage: 3,
      fireRate: 50,
      speed: 6,
      size: 6,
      pattern: 'homing',
      unlocked: false,
    },
    ring: {
      id: 'ring',
      name: 'PLAZMOVÝ PRSTEN',
      icon: '💥',
      color: '#74e070',
      damage: 2,
      fireRate: 75,
      speed: 4,
      size: 5,
      pattern: 'ring',
      unlocked: false,
    },
    tesla: {
      id: 'tesla',
      name: 'TESLA OBLOUK',
      icon: '⚡',
      color: '#a6ecff',
      damage: 2,
      fireRate: 45,       // auto-výboj ~1.3/s
      speed: 0,
      size: 0,
      range: 260,         // dosah oblouku v px
      pattern: 'tesla',
      unlocked: false,
    },
    salvo: {
      id: 'salvo',
      name: 'RAKETOVÁ SALVA',
      icon: '🚀',
      color: '#c3a8f5',
      damage: 2,
      fireRate: 360,      // dávka každých 6s
      speed: 7,
      size: 4,
      pattern: 'salvo',
      unlocked: false,
    },
    rail: {
      id: 'rail',
      name: 'RAILGUN',
      icon: '🎯',
      color: '#ffffff',
      damage: 6,
      fireRate: 150,      // výstřel každé 2.5s
      speed: 0,
      size: 0,
      pattern: 'rail',
      unlocked: false,
    },
  },

  // Evoluce — zbraň na LVL 3 + vlastněný pasivní modul (needs = stat karty)
  // → v nabídce se objeví evoluční karta. Hodnoty přepisují základ zbraně.
  EVOLUTIONS: {
    basic:   { name: 'HYPERLASER',      icon: '🔆', needs: 'fireRateMult', desc: 'Trojitý průrazný paprsek laseru',
               bolts: 3, pierce: 2, dmgMult: 1.3 },
    spread:  { name: 'DRAČÍ DECH',      icon: '🐉', needs: 'burnProc',     desc: '9 hořících broků v širokém vějíři',
               pellets: 9, burn: true, dmgMult: 1.4 },
    orbit:   { name: 'PRSTENCE SATURNU', icon: '🪐', needs: 'shipSpeed',   desc: 'Dva prstence, dvojnásobná rychlost',
               dmgMult: 1.5 },
    missile: { name: 'LOVEC HVĚZD',     icon: '☄️', needs: 'damage',       desc: '3 střely najednou, zásah exploduje',
               missiles: 3, aoe: 60, dmgMult: 1.3 },
    ring:    { name: 'SUPERNOVA',       icon: '🌟', needs: 'lives',        desc: 'Dvojitá vlna s dvojnásobným poškozením',
               waves: 2, dmgMult: 2 },
    tesla:   { name: 'BOUŘE',           icon: '🌩️', needs: 'chainProc',    desc: 'Výboj do 5 cílů, větší dosah',
               targets: 5, range: 380, dmgMult: 1.4 },
    salvo:   { name: 'ROJ',             icon: '🐝', needs: 'pickupRange',  desc: 'Dávka 9 raket místo 4',
               count: 9, dmgMult: 1.3 },
    rail:    { name: 'SOUDNÝ PAPRSEK',  icon: '⚔️', needs: 'critChance',   desc: 'Tři paprsky napříč celou mapou',
               beams: 3, dmgMult: 1.4 },
  },

  // XP orby — padají z nepřátel, hráč je musí sebrat
  XP: {
    PER_TIER: [1, 2, 3],
    ELITE: 15,
    PICKUP_RANGE: 95,        // px, od kdy orb letí k lodi
    MAX_ORBS: 140,           // nad strop se XP přičte k existujícímu orbu
    BASE: 12, PER_LEVEL: 16, PER_SQ: 2.4,   // XP na další úroveň = BASE + level × PER_LEVEL + level² × PER_SQ
  },

  // Elita — jednou za kolo, z ní vypadne truhla s kartou zdarma
  ELITE: { MIN_ROUND: 2, SPAWN_AT: 300, HP: 14, HP_PER_ROUND: 9, HP_PER_CARD: 5, SIZE: 40, SPEED: 1.3 },

  // Upgrade cards — appear between rounds
  // rarity:   'common' | 'rare' | 'legendary'
  // category: 'safe' — always good, low risk
  //           'synergy' — stronger when combined with matching tags
  //           'risk' — high reward, conditional or costly
  // tags:     array of tag strings used by the Synergy system
  UPGRADE_CARDS: [
    // minRound = nejdřívější kolo kdy se karta může objevit
    // weight   = relativní pravděpodobnost výběru (vyšší = častější)

    // ── Zbraně — odemykají se postupně ──
    { id: 'unlock_basic',   rarity: 'common',    type: 'weapon',  minRound: 1, weight: 10, price: 200,
      name: 'ZÁKLADNÍ LASER',    desc: 'Střílí tam, kam se loď dívá',        icon: '🔫', color: '#3fe3c0', weaponId: 'basic',
      tags: ['kinetic'], category: 'safe' },
    { id: 'unlock_spread',  rarity: 'common',    type: 'weapon',  minRound: 2, weight: 6,  price: 200,
      name: 'BROKOVNICE',        desc: '5 broků ve vějíři — devastace zblízka', icon: '🌟', color: '#f4ec6a', weaponId: 'spread',
      tags: ['kinetic'], category: 'safe' },
    { id: 'unlock_orbit',   rarity: 'rare',      type: 'weapon',  minRound: 4, weight: 4,  price: 380,
      name: 'ORBIT BOLA',        desc: 'Kuličky obíhají kolem lodi',          icon: '⚪', color: '#f3ead6', weaponId: 'orbit',
      tags: ['kinetic'], category: 'synergy' },
    { id: 'unlock_missile', rarity: 'rare',      type: 'weapon',  minRound: 5, weight: 3,  price: 380,
      name: 'NAVÁDĚCÍ STŘELA',   desc: 'Samonaváděcí střela, 3× škoda',      icon: '🚀', color: '#4d8dff', weaponId: 'missile',
      tags: ['explosive'], category: 'risk' },
    { id: 'unlock_ring',    rarity: 'legendary', type: 'weapon',  minRound: 5, weight: 2,  price: 900,
      name: 'PLAZMOVÝ PRSTEN',   desc: 'Krátký nábojový pulz → výbušná vlna',  icon: '💥', color: '#74e070', weaponId: 'ring',
      tags: ['explosive'], category: 'risk' },
    { id: 'unlock_tesla',   rarity: 'rare',      type: 'weapon',  minRound: 4, weight: 4,  price: 380,
      name: 'TESLA OBLOUK',      desc: 'Auto-výboj na nejbližšího do 260 px', icon: '⚡', color: '#a6ecff', weaponId: 'tesla',
      tags: ['electric'], category: 'synergy' },
    { id: 'unlock_salvo',   rarity: 'rare',      type: 'weapon',  minRound: 5, weight: 3,  price: 380,
      name: 'RAKETOVÁ SALVA',    desc: 'Každých 6 s dávka 4 naváděcích raket', icon: '🚀', color: '#c3a8f5', weaponId: 'salvo',
      tags: ['explosive'], category: 'risk' },
    { id: 'unlock_rail',    rarity: 'legendary', type: 'weapon',  minRound: 5, weight: 2,  price: 900,
      name: 'RAILGUN',           desc: 'Průrazný paprsek přes celou obrazovku', icon: '🎯', color: '#ffffff', weaponId: 'rail',
      tags: ['kinetic'], category: 'risk' },

    // ── Common stat upgrady (kola 1–10) ──
    { id: 'dmg_up',    rarity: 'common',    type: 'stat', minRound: 1, weight: 8, price: 150,
      name: 'OSTŘEJŠÍ ZBRANĚ',    desc: '+2 poškození všem zbraním',          icon: '⬆️',  color: '#e2604c', stat: 'damage',    value: 2,
      tags: ['kinetic'], category: 'safe' },
    { id: 'fire_up',   rarity: 'common',    type: 'stat', minRound: 1, weight: 7, price: 150,
      name: 'RYCHLÁ PALBA',       desc: '−35 % čas mezi výstřely',             icon: '🔥',  color: '#f0853c', stat: 'fireRate',  value: -0.35,
      tags: ['tech'], category: 'safe' },
    { id: 'speed_up',  rarity: 'common',    type: 'stat', minRound: 1, weight: 7, price: 150,
      name: 'RYCHLEJŠÍ LOĎ',      desc: '+20 % rychlost pohybu',               icon: '💨',  color: '#7fcf9a', stat: 'shipSpeed', value: 0.20,
      tags: ['tech'], category: 'safe' },

    { id: 'rear_gun',  rarity: 'common',    type: 'stat', minRound: 1, weight: 8, price: 200,
      name: 'ZADNÍ DĚLO',         desc: 'Laser střílí i dozadu za loď',       icon: '🔻',  color: '#62c4d8', stat: 'rearGun',   value: true,
      tags: ['kinetic'], category: 'synergy' },
    { id: 'side_guns', rarity: 'rare',      type: 'stat', minRound: 1, weight: 6, price: 300,
      name: 'BOČNÍ DĚLA',         desc: 'Laser střílí i do obou stran',       icon: '↔️',  color: '#62c4d8', stat: 'sideGuns',  value: true,
      tags: ['kinetic'], category: 'synergy' },

    { id: 'range_up',  rarity: 'common',    type: 'stat', minRound: 1, weight: 6, price: 150,
      name: 'SBĚRNÉ POLE',        desc: '+80 % dosah sběru XP a krystalů',     icon: '🧲',  color: '#7fcbe0', stat: 'pickupRange', value: 0.80,
      tags: ['tech'], category: 'safe' },

    // ── Rare stat upgrady (kola 4+) ──
    { id: 'hp_up',     rarity: 'rare',      type: 'stat', minRound: 2, weight: 6, price: 380,
      name: 'ŽIVOTY NAVÍC',       desc: '+2 životy na celý let',                     icon: '❤️',  color: '#e2604c', stat: 'lives',     value: 2,
      tags: ['armor'], category: 'safe' },
    { id: 'armor_up',  rarity: 'rare',      type: 'stat', minRound: 1, weight: 6, price: 300,
      name: 'PANCÍŘ',             desc: 'Zachytí 1 zásah, za 20 s se obnoví', icon: '🛡',  color: '#6db7d8', stat: 'armor',     value: 1,
      tags: ['armor'], category: 'safe' },
    { id: 'repair',    rarity: 'common',    type: 'stat', minRound: 1, weight: 9, price: 150,
      name: 'OPRAVA TRUPU',       desc: 'Doplní všechny životy',              icon: '🔧',  color: '#7fcf9a', stat: 'repair',    value: true,
      tags: ['tech'], category: 'safe' },
    { id: 'proj_up',   rarity: 'rare',      type: 'stat', minRound: 4, weight: 4, price: 380,
      name: 'DUAL FIRE',          desc: 'Laser střílí ze dvou hlavní',        icon: '🔱',  color: '#4aa6c9', stat: 'dualFire',  value: true,
      tags: ['kinetic'], category: 'synergy' },
    { id: 'orbit_cnt', rarity: 'rare',      type: 'stat', minRound: 5, weight: 3, price: 380,
      name: 'VÍCE BOLAS',         desc: '+3 orbit kuličky',                   icon: '🔵',  color: '#f0953c', stat: 'orbitCount',value: 3,
      tags: ['kinetic'], category: 'synergy' },
    { id: 'rapid_fire', rarity: 'rare',     type: 'stat', minRound: 2, weight: 5, price: 250,
      name: 'RYCHLOPALBA',        desc: '−32 % čas mezi všemi výstřely',      icon: '🔥',  color: '#8fd6ae', stat: 'fireRateMult', value: -0.32,
      tags: ['tech'], category: 'safe' },

    // ── Dash ──
    { id: 'dash_cd',   rarity: 'common',    type: 'stat', minRound: 1, weight: 6, price: 150,
      name: 'RYCHLÝ DASH',        desc: 'Dash se nabíjí o 25 % rychleji',      icon: '💨',  color: '#5cd6c0', stat: 'dashCd',    value: 0.25,
      tags: ['tech'], category: 'safe' },
    { id: 'dash_max',  rarity: 'rare',      type: 'stat', minRound: 2, weight: 5, price: 300,
      name: 'DASH NAVÍC',         desc: '+1 dash do zásoby',                   icon: '💨',  color: '#f0953c', stat: 'dashMax',   value: 1,
      tags: ['tech'], category: 'safe' },
    { id: 'dash_hit',  rarity: 'rare',      type: 'stat', minRound: 2, weight: 5, price: 300,
      name: 'TARANNÝ DASH',       desc: 'Dash zraní nepřátele, kterými proletíš', icon: '☄️',  color: '#e8835c', stat: 'dashHit',   value: 6,
      tags: ['kinetic'], category: 'synergy' },

    // ── Synergy karty — aktivují nebo zlepšují efekty ──
    { id: 'crit_module',  rarity: 'rare',      type: 'stat', minRound: 3, weight: 4, price: 300,
      name: 'KRIT. MODUL',        desc: '+30 % šance na krit (×2 dmg)',        icon: '💢',  color: '#e2604c', stat: 'critChance', value: 0.30,
      tags: ['crit'], category: 'synergy' },
    { id: 'incendiary',   rarity: 'rare',      type: 'stat', minRound: 3, weight: 4, price: 300,
      name: 'ZÁPALNÉ STŘELY',     desc: 'Zásah způsobí hoření (1.5s DoT)',    icon: '🔥',  color: '#e8703c', stat: 'burnProc',   value: 1,
      tags: ['fire'], category: 'synergy' },
    { id: 'chain_module', rarity: 'rare',      type: 'stat', minRound: 4, weight: 3, price: 350,
      name: 'VÝBOJOVÝ MODUL',     desc: '60 % šance přenést výboj na dalšího', icon: '⚡', color: '#6db7d8', stat: 'chainProc',  value: 0.60,
      tags: ['electric'], category: 'synergy' },
    { id: 'piercer',      rarity: 'rare',      type: 'stat', minRound: 4, weight: 3, price: 350,
      name: 'PRŮRAZNÁ STŘELA',    desc: 'Projektily probíjejí 2 nepřátele',   icon: '→',   color: '#c4e2c4', stat: 'pierce',     value: 2,
      tags: ['kinetic'], category: 'synergy' },

    // ── Legendary (kola 7+) ──
    { id: 'magnet_p',  rarity: 'legendary', type: 'stat', minRound: 7, weight: 2, price: 900,
      name: 'PERMANENTNÍ MAGNET', desc: 'Stálý přitažlivý efekt navždy',      icon: '🧲',  color: '#f0953c', stat: 'permMagnet',value: true,
      tags: ['void'], category: 'risk' },
    { id: 'score_up',  rarity: 'legendary', type: 'stat', minRound: 7, weight: 2, price: 900,
      name: 'SCORE BOOSTER ×1.5', desc: '+50% skóre permanentně',             icon: '⚡',  color: '#ea8f6c', stat: 'scoreMult', value: 0.5,
      tags: ['void'], category: 'risk' },
    { id: 'overdrive', rarity: 'legendary', type: 'stat', minRound: 8, weight: 1, price: 900,
      name: 'OVERDRIVE',          desc: '+50 % poškození a +20 % rychlost', icon: '☄️',  color: '#f0a93c', stat: 'overdrive', value: true,
      tags: ['fire', 'kinetic'], category: 'risk' },
    { id: 'volatile',  rarity: 'legendary', type: 'stat', minRound: 6, weight: 2, price: 900,
      name: 'VÝBUŠNÁ NÁLOŽ',      desc: 'Každý zásah exploduje v okruhu 55px',icon: '💣',  color: '#f0953c', stat: 'explodeProc',value: 55,
      tags: ['explosive'], category: 'risk' },
  ],

  // Power-ups (pickups during game)
  POWERUPS: {
    shield:  { icon: '🛡', name: 'ŠTÍT',          color: '#4aa6c9', duration: 600 },
    emp:     { icon: '⚡', name: 'EMP IMPULS',     color: '#e88a6a', duration: 0   },
    slow:    { icon: '⏳', name: 'SLOW-MO',        color: '#f0c24a', duration: 300 },
    speed:   { icon: '🚀', name: 'TURBO',          color: '#7fcf9a', duration: 360 },
    magnet:  { icon: '🧲', name: 'MAGNET',         color: '#f0953c', duration: 480 },
    double:  { icon: '×2', name: 'DOUBLE SKÓRE',  color: '#ea8f6c', duration: 420 },
  },

  // Void Crystals — meta currency dropped by enemies
  CRYSTALS: {
    DROP_CHANCE: [0.45, 0.80, 1.0],   // chance per tier
    DROP_COUNT:  [[0,1], [1,2], [2,4]], // [min,max] per tier
    BOSS_REWARD: 60,
  },

  // Hangár — persistent upgrades bought between runs
  HANGAR: [
    { id: 'hull',      name: 'ZÁLOŽNÍ REAKTOR', desc: 'Začínáš s +1 životem',        icon: '❤️',  costs: [30, 55],     maxLevel: 2, color: '#e2604c' },
    { id: 'cannon',    name: 'DVOJITÁ HLAVEŇ',  desc: 'Laser střílí ze dvou hlavní od startu', icon: '🔱', costs: [50], maxLevel: 1, color: '#5cd6c0' },
    { id: 'engine',    name: 'LODNÍ MOTOR',     desc: '+9% rychlost startu / level',  icon: '💨',  costs: [25, 38, 55], maxLevel: 3, color: '#7fcf9a' },
    { id: 'armor',     name: 'PANCÍŘ',          desc: '+1 deska: zachytí zásah, za 20 s se obnoví',       icon: '🛡',  costs: [40, 65],     maxLevel: 2, color: '#6db7d8' },
    { id: 'scavenger', name: 'SBĚRAČ',          desc: '+17,5 % spawn power-upů / level',icon:'🧲', costs: [35, 58],     maxLevel: 2, color: '#f0953c' },
    { id: 'warhead',   name: 'BOJOVÁ HLAVICE',  desc: '+1 poškození zbraní / level',  icon: '💥',  costs: [45, 72],     maxLevel: 2, color: '#e88a6a' },
  ],

  // Boss — HP škáluje: HP + 30 za každou sebranou upgrade kartu (boss.js),
  // v endless módu navíc ×(kolo / 10); fáze 2 začíná na 50 % maxHp
  BOSS: {
    HP: 200,
    SPEED: 1.5,
    SIZE: 60,
    COLOR_P1: '#e2604c',
    COLOR_P2: '#f0953c',
    ATTACK_RATE: 80,
    REWARD_CARDS: 3,      // kolik karet po porážce bosse
  },
};
