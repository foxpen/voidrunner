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
    FLIP: 18, LOOP: 32,      // druhý stisk do FLIP snímků od prvního = přemet do protisměru dlouhý LOOP
    FRAMES: 11, SAFE: 5,     // délka výpadu + kolik snímků ochrany navíc
    scout:   { n: 3, cd: 130, v: 23 },
    fighter: { n: 2, cd: 160, v: 21 },
    tank:    { n: 1, cd: 200, v: 17 },
  },

  // Aktivní věci: jedna na loď, spouští se sama jen na povel. cd podle úrovně 1–3
  ACTIVES: {
    shield: { name: 'EMERGENCY SHIELD',  icon: '🛡', color: '#4aa6c9', cd: [1500, 1200, 960], desc: 'A shield covers you for 3 s' },
    push:   { name: 'SHOCKWAVE',  icon: '🌊', color: '#5cd6c0', cd: [1080, 840, 660],  desc: 'Clears bullets and knocks enemies back' },
    slow:   { name: 'TIME WARP', icon: '⏳', color: '#f0c24a', cd: [1680, 1380, 1080], desc: 'Slows everything but you for 3 s' },
  },

  // Ultimátky: NOVA od startu, po bossovi si hráč vybere
  ULTIMATES: {
    nova: { name: 'NOVA',         short: 'NOVA',   icon: '💥', color: '#5cd6c0', desc: 'A blast across the whole screen' },
    beam: { name: 'STAR BEAM', short: 'BEAM', icon: '🔆', color: '#f0c24a', desc: 'A powerful beam wherever the ship is facing' },
    hole: { name: 'BLACK HOLE',   short: 'HOLE',   icon: '🌀', color: '#f0953c', desc: 'Pulls in enemies ahead of the ship and crushes them' },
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
    SPAWN: 1.0, SPAWN_GROW: 0.15,                          // násobek hustoty a jeho růst za kolo
    KILL_GOAL: 14, KILL_GOAL_GROW: 6, GOAL_CRYSTALS: 6,    // bonusový úkol kola
    PICKUP_FRAMES: 420,                                    // bonus zhruba každých 7 s
    BOSS_HP: { cruiser: 1.0, crystal: 1.8, guardian: 2.3, nautilus: 2 },
  },

  // Horda: časy ve snímcích, počet = COUNT + kolo × PER_ROUND, od kola TWO_SIDES ze dvou stran
  HORDE: { MIN_ROUND: 3, AT: 420, WARN: 120, RUSH: 260, CALM: 150, COUNT: 28, PER_ROUND: 6, MAX: 85, TWO_SIDES: 5, HP: 0.5, SPEED: 2.6, CAP: 95, CRYSTALS: 5 },

  // Letky: časy ve snímcích. LEAD = o kolik snímků dopředu stíhači odhadují, kam letíš. GAP = mezera v kruhu (rad), EACH = rozestup výpadů, FLY = rychlost obletu, SPEED = výpadu
  SQUAD: { LEAD: 26, MIN_ROUND: 3, FIRST: 200, EVERY: 420, COUNT: 3, MAX: 7, HP: 2, HP_GROW: 0.35, FASTER: 18, GAP: 1.7, GATHER: 240, WARN: 44, EACH: 13, DASH: 55, FLY: 7.5, SPEED: 9.5, SPEED_GROW: 0.35, BEND: 20 },

  // Zvláštní kola (sectors.js): v kterých kolech příběhu přijdou, časy v sekundách
  SECTORS: {
    ROUNDS: [2, 5, 8], TIME: { flight: 90, convoy: 30, beacon: 45, storm: 90, drift: 150 },
    CARGO: 6, CARGO_NEED: 4, CARGO_HP: 64, BEACONS: 3, BEACON_SEC: 5.5, BEACON_R: 150,
    SHELTERS: 5, SHADOW: 520, WAVES: 4, WARN: 170, CALM: 230, WAVE: 19,
    TEXT: {
      flight: ['ASTEROID SWARM', 'Weave between the rocks and fly through the rings'],
      convoy: ['RAID THE CONVOY', 'Chase the freighters and shoot down at least 4'],
      beacon: ['LIGHT THE BEACONS', 'Stay in the ring until the beacon is charged'],
      drift:  ['ZERO GRAVITY', 'Follow the arrow through 3 gates. Shots push you the other way'],
      storm:  ['SOLAR STORM', 'Hide behind a big rock before each wave'],
    },
  },
  // Let za hranicí (voyage.js), po konci příběhu a v režimu Endless. Časy ve snímcích, SEC v sekundách.
  // START nepřátel na scéně, PER_MIN a PER_SYSTEM kolik přibývá, SMALL podíl malých, SHIFT jak často se mění složení
  VOYAGE: {
    FUEL: 18, FUEL_MAX: 52, FUEL_GROW: 6, PARTS: 3, PARTS_MAX: 6, HULK_SEC: 5, GUARD: 14, GATE_SEC: 2.5, LOST: 3000,
    CRATE_FIRST: 600, CRATE_EVERY: 1500, CRATE_SEC: 1, PRICE: 15, PRICE_GROW: 8,
    START: 38, PER_MIN: 13, PER_SYSTEM: 11, PACE: 11, SURGE: 14, REFILL: 9, SMALL: 0.62, CAP: 95, SPEED: 1.7, HP: 0.8, HP_PHONE: 1.25, HP_SYSTEM: 1.3, CRYSTALS: 0.12, MAX_CRYSTALS: 24, SHIFT: 1800,
    EVENT_FIRST: 1500, EVENT: 2100, EVENT_MIN: 1080, RUSH: 26, TITAN_FIRST: 2400, TITAN: 2100, ELITE_FIRST: 2700, ELITE: 4200,
    // HP násobí výdrž odvozenou ze síly lodi (POWER), HP_PHONE o kolik víc na telefonu, kde jich je míň, HP_SYSTEM o kolik je tužší každý další systém, ELITE_HP elita proti běžnému nepříteli, BOSS_SEC jak dlouho má boss vydržet
    // LEVEL cena první karty v XP, LEVEL_GROW a LEVEL_SQ o kolik zdražuje, SKIP a AHEAD o kolik karet a systémů dál začíná loď po příběhu, WORTH kolik XP nese který nepřítel, LIVES strop životů, BOSS_CHESTS truhly za bosse
    LEVEL: 12, LEVEL_GROW: 17, LEVEL_SQ: 0.6, SKIP: 14, AHEAD: 1.5, LIVES: 8, BOSS_CHESTS: 2, ELITE_HP: 25, BOSS_SEC: 40, BOSS_GROW: 0.08,
    WORTH: { minion: 1, chaser: 2, shooter: 3, splitter: 3, bomber: 3, tank: 6, titan: 30, elite: 25 },
    // Maják: kdo ho zapálí, má do konce systému víc nepřátel (CROWD), rychlejších (RUN) a tužších (HP), a víc zkušeností (XP)
    RISK: { FIRST: 1200, EVERY: 2100, SEC: 1.6, MAX: 3, CROWD: 0.3, RUN: 0.06, HP: 0.15, XP: 0.25 },
    // Opravná sada pro toho, kdo přišel o život: EVERY po kolika snímcích, HURRY kolikrát dřív na posledním a předposledním životě, GROW kolikrát řidčeji v každém dalším systému
    REPAIR: { EVERY: 1700, HURRY: [1, 3, 2], GROW: 1.4 },
    // Každá další karta na totéž přidá méně: FREE kolik jich má plnou sílu, FADE jak rychle pak slábnou
    SOFT: { FREE: 2, FADE: 0.6 },
    // Endless: stejný let, ale od nuly se slabou lodí. RANK sílu nepřátel (jako číslo kola v příběhu) zvedá čas a systém,
    // LAG kolik systémů trvá, než se dorovná letu po příběhu, CROWD, RUSH a SLOW začátek davu, vln a rychlosti (1 = plná síla), BOSS výdrž prvního bosse
    FRESH: { RANK_MIN: 1.5, RANK_SYSTEM: 1, LAG: 0.4, CROWD: 0.45, RUSH: 0.45, SLOW: 0.6, BOSS: 0.65, FUEL: 12, FUEL_GROW: 4, PARTS: 2 },
  },
  // Síla lodi: AVG vteřin průměru, SPIKE strop jedné vteřiny proti průměru, FADE jak pomalu se zapomíná, EXP kolik ze síly lodi doženou nepřátelé (1 = všechno),
  // SHARE odhad pro prvního bosse, LEARN jak rychle se opravuje, TRY po kolika vteřinách se výdrž bosse srovná se skutečnou palbou a FIT jak moc, BOSS_MIN a BOSS_MAX vteřiny souboje, RESIST kolik pustí spěchajícímu, TIRED jak rychle slábne po limitu
  POWER: { START: 2.5, KILLS: 3, AVG: 12, SPIKE: 3, FADE: 0.996, EXP: 0.6, SHARE: 0.6, LEARN: 0.7, TRY: 4, FIT: 0.85, BOSS_MIN: 28, BOSS_MAX: 45, RESIST: 0.3, TIRED: 10 },
  // Žár: STEPS body pro stupně 1–5, STORY kolik bodů za zabití v příběhu, COOL chladnutí za snímek; HARDER o kolik je to v každém dalším systému těžší; za stupeň RATE rychlejší palba, GAIN víc bodů a XP, CROWD víc nepřátel; BEYOND kolik bodů za zabití v letu bez konce, PRIZE_SEC po kolika vteřinách má přijít odměna, PRIZE_MIN nejmíň zabití na ni
  HEAT: { STEPS: [18, 50, 110, 195, 300], HARDER: 0.2, STORY: 6, COOL: 0.0025, RATE: 0.04, GAIN: 0.08, CROWD: 0.06, BEYOND: 1.6, PRIZE_SEC: 15, PRIZE_MIN: 30 },
  // Vraky v normálních kolech: každých EVERY snímků, nejvýš COUNT; SHOT a DASH jak silně je odpálí střela a loď, od rychlosti CRUSH drtí
  WRECKS: { FIRST: 240, EVERY: 420, COUNT: 3, SHOT: 2.4, DASH: 15, MAX: 17, DRAG: 0.985, CRUSH: 3.2, HIT: 5, HIT_GROW: 2.2 },
  // Beztíže: GATES bran po DIST, FLIP délka otočky do protisměru ve snímcích, odkop KICK jednou za EVERY snímků, strop rychlosti MAX, SPIN a PITCH otočení vesmíru za snímek (doprava/doleva a přes hlavu)
  DRIFT: { KICK: 1.9, EVERY: 13, MAX: 9, DRAG: 0.998, SPIN: 0.0022, PITCH: 0.0042, GATES: 3, DIST: 6000, FLIP: 78, GATE: 105, WRECKS: 13, FOES: 6 },
  // Průlet s kamerou za lodí: rozměry v jednotkách prostoru, SPEED za snímek
  FLIGHT: { SPEED: 23, LENGTH: 30000, FAR: 5400, BACK: 300, ABOVE: 105, HORIZON: 0.4, RX: 430, RY: 200, STEER: 1.75, HIT: 22, GAP: 365, GATE: 2700, RING: 105, RING_CRYSTALS: 2, FIRE: 9, BOLT: 95, AIM_Z: 1700,
    // Snímky: loď v dálce po bossovi, počítač hledá bod skoku, odpočet od COUNT (posledních HELM z něj je na pilotovi, před tím za lodí), natažení hvězd, výstup
    JUMP: { CALM: 190, LOCK: 200, COUNT: 7, TICK: 60, HELM: 180, GO: 78, OUT: 90 },
    // Tunel mezi systémy: R poloměr, WALL/HEAL kolik ze stability (0–1) bere stěna za snímek a vrací střed
    HYPER: { SPEED: 31, LENGTH: 26000, R: 430, DRIFT: 430, WALL: 0.012, HEAL: 0.0012, GATE: 2600, CRYSTALS: 8, LOOK: 0.85 } },

  // Strop počtu nepřátel na mapě — chrání FPS (žádný object pooling)
  MAX_ENEMIES: 70,

  // Weapons
  WEAPONS: {
    basic: {
      id: 'basic',
      name: 'BASIC LASER',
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
      name: 'SHOTGUN',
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
      name: 'ORBIT ORBS',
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
      name: 'HOMING MISSILE',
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
      name: 'PLASMA RING',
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
      name: 'TESLA ARC',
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
      name: 'ROCKET SALVO',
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
    basic:   { name: 'HYPERLASER',      icon: '🔆', needs: 'fireRateMult', desc: 'Triple piercing laser beam',
               bolts: 3, pierce: 2, dmgMult: 1.3 },
    spread:  { name: 'DRAGON BREATH',      icon: '🐉', needs: 'burnProc',     desc: '9 burning pellets in a wide fan',
               pellets: 9, burn: true, dmgMult: 1.4 },
    orbit:   { name: 'RINGS OF SATURN', icon: '🪐', needs: 'shipSpeed',   desc: 'Two rings, twice the speed',
               dmgMult: 1.5 },
    missile: { name: 'STAR HUNTER',     icon: '☄️', needs: 'damage',       desc: '3 missiles at once, hits explode',
               missiles: 3, aoe: 60, dmgMult: 1.3 },
    ring:    { name: 'SUPERNOVA',       icon: '🌟', needs: 'lives',        desc: 'Double wave with double damage',
               waves: 2, dmgMult: 2 },
    tesla:   { name: 'TEMPEST',           icon: '🌩️', needs: 'chainProc',    desc: 'Arcs to 5 targets, longer range',
               targets: 5, range: 380, dmgMult: 1.4 },
    salvo:   { name: 'THE SWARM',             icon: '🐝', needs: 'pickupRange',  desc: 'A burst of 9 rockets instead of 4',
               count: 9, dmgMult: 1.3 },
    rail:    { name: 'DOOMSDAY BEAM',  icon: '⚔️', needs: 'critChance',   desc: 'Three beams across the whole map',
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
      name: 'BASIC LASER',    desc: 'Fires wherever the ship is facing',        icon: '🔫', color: '#3fe3c0', weaponId: 'basic',
      tags: ['kinetic'], category: 'safe' },
    { id: 'unlock_spread',  rarity: 'common',    type: 'weapon',  minRound: 2, weight: 6,  price: 200,
      name: 'SHOTGUN',        desc: '5 pellets in a fan, devastating up close', icon: '🌟', color: '#f4ec6a', weaponId: 'spread',
      tags: ['kinetic'], category: 'safe' },
    { id: 'unlock_orbit',   rarity: 'rare',      type: 'weapon',  minRound: 4, weight: 4,  price: 380,
      name: 'ORBIT ORBS',        desc: 'Orbs circle around your ship',          icon: '⚪', color: '#f3ead6', weaponId: 'orbit',
      tags: ['kinetic'], category: 'synergy' },
    { id: 'unlock_missile', rarity: 'rare',      type: 'weapon',  minRound: 5, weight: 3,  price: 380,
      name: 'HOMING MISSILE',   desc: 'Self-guided missile, 3× damage',      icon: '🚀', color: '#4d8dff', weaponId: 'missile',
      tags: ['explosive'], category: 'risk' },
    { id: 'unlock_ring',    rarity: 'legendary', type: 'weapon',  minRound: 5, weight: 2,  price: 900,
      name: 'PLASMA RING',   desc: 'Short charge, then an explosive wave',  icon: '💥', color: '#74e070', weaponId: 'ring',
      tags: ['explosive'], category: 'risk' },
    { id: 'unlock_tesla',   rarity: 'rare',      type: 'weapon',  minRound: 4, weight: 4,  price: 380,
      name: 'TESLA ARC',      desc: 'Auto-zaps the nearest enemy within 260 px', icon: '⚡', color: '#a6ecff', weaponId: 'tesla',
      tags: ['electric'], category: 'synergy' },
    { id: 'unlock_salvo',   rarity: 'rare',      type: 'weapon',  minRound: 5, weight: 3,  price: 380,
      name: 'ROCKET SALVO',    desc: 'A burst of 4 homing rockets every 6 s', icon: '🚀', color: '#c3a8f5', weaponId: 'salvo',
      tags: ['explosive'], category: 'risk' },
    { id: 'unlock_rail',    rarity: 'legendary', type: 'weapon',  minRound: 5, weight: 2,  price: 900,
      name: 'RAILGUN',           desc: 'Piercing beam across the whole screen', icon: '🎯', color: '#ffffff', weaponId: 'rail',
      tags: ['kinetic'], category: 'risk' },

    // ── Common stat upgrady (kola 1–10) ──
    { id: 'dmg_up',    rarity: 'common',    type: 'stat', minRound: 1, weight: 8, price: 150,
      name: 'SHARPER WEAPONS',    desc: '+2 damage to all weapons',          icon: '⬆️',  color: '#e2604c', stat: 'damage',    value: 2,
      tags: ['kinetic'], category: 'safe' },
    { id: 'fire_up',   rarity: 'common',    type: 'stat', minRound: 1, weight: 7, price: 150,
      name: 'QUICK TRIGGER',       desc: '−35% time between shots',             icon: '🔥',  color: '#f0853c', stat: 'fireRate',  value: -0.35,
      tags: ['tech'], category: 'safe' },
    { id: 'speed_up',  rarity: 'common',    type: 'stat', minRound: 1, weight: 7, price: 150,
      name: 'FASTER SHIP',      desc: '+20% movement speed',               icon: '💨',  color: '#7fcf9a', stat: 'shipSpeed', value: 0.20,
      tags: ['tech'], category: 'safe' },

    { id: 'rear_gun',  rarity: 'common',    type: 'stat', minRound: 1, weight: 8, price: 200,
      name: 'REAR GUN',         desc: 'The laser also fires backwards',       icon: '🔻',  color: '#62c4d8', stat: 'rearGun',   value: true,
      tags: ['kinetic'], category: 'synergy' },
    { id: 'side_guns', rarity: 'rare',      type: 'stat', minRound: 1, weight: 6, price: 300,
      name: 'SIDE GUNS',         desc: 'The laser also fires to both sides',       icon: '↔️',  color: '#62c4d8', stat: 'sideGuns',  value: true,
      tags: ['kinetic'], category: 'synergy' },

    { id: 'range_up',  rarity: 'common',    type: 'stat', minRound: 1, weight: 6, price: 150,
      name: 'PICKUP FIELD',        desc: '+80% pickup range for XP and crystals',     icon: '🧲',  color: '#7fcbe0', stat: 'pickupRange', value: 0.80,
      tags: ['tech'], category: 'safe' },

    // ── Rare stat upgrady (kola 4+) ──
    { id: 'hp_up',     rarity: 'rare',      type: 'stat', minRound: 2, weight: 6, price: 380,
      name: 'EXTRA LIVES',       desc: '+2 lives for the whole run',                     icon: '❤️',  color: '#e2604c', stat: 'lives',     value: 2,
      tags: ['armor'], category: 'safe' },
    { id: 'armor_up',  rarity: 'rare',      type: 'stat', minRound: 1, weight: 6, price: 300,
      name: 'ARMOR',             desc: 'Absorbs 1 hit, recovers after 20 s', icon: '🛡',  color: '#6db7d8', stat: 'armor',     value: 1,
      tags: ['armor'], category: 'safe' },
    { id: 'repair',    rarity: 'common',    type: 'stat', minRound: 1, weight: 9, price: 150,
      name: 'HULL REPAIR',       desc: 'Restores all lives',              icon: '🔧',  color: '#7fcf9a', stat: 'repair',    value: true,
      tags: ['tech'], category: 'safe' },
    { id: 'proj_up',   rarity: 'rare',      type: 'stat', minRound: 4, weight: 4, price: 380,
      name: 'DUAL FIRE',          desc: 'The laser fires from two barrels',        icon: '🔱',  color: '#4aa6c9', stat: 'dualFire',  value: true,
      tags: ['kinetic'], category: 'synergy' },
    { id: 'orbit_cnt', rarity: 'rare',      type: 'stat', minRound: 5, weight: 3, price: 380,
      name: 'MORE ORBS',         desc: '+3 orbiting orbs',                   icon: '🔵',  color: '#f0953c', stat: 'orbitCount',value: 3,
      tags: ['kinetic'], category: 'synergy' },
    { id: 'rapid_fire', rarity: 'rare',     type: 'stat', minRound: 2, weight: 5, price: 250,
      name: 'RAPID FIRE',        desc: '−32% time between all shots',      icon: '🔥',  color: '#8fd6ae', stat: 'fireRateMult', value: -0.32,
      tags: ['tech'], category: 'safe' },

    // ── Dash ──
    { id: 'dash_cd',   rarity: 'common',    type: 'stat', minRound: 1, weight: 6, price: 150,
      name: 'QUICK DASH',        desc: 'Dash recharges 25% faster',      icon: '💨',  color: '#5cd6c0', stat: 'dashCd',    value: 0.25,
      tags: ['tech'], category: 'safe' },
    { id: 'dash_max',  rarity: 'rare',      type: 'stat', minRound: 2, weight: 5, price: 300,
      name: 'EXTRA DASH',         desc: '+1 dash charge',                   icon: '💨',  color: '#f0953c', stat: 'dashMax',   value: 1,
      tags: ['tech'], category: 'safe' },
    { id: 'dash_hit',  rarity: 'rare',      type: 'stat', minRound: 2, weight: 5, price: 300,
      name: 'RAM DASH',       desc: 'Dashing damages enemies you fly through', icon: '☄️',  color: '#e8835c', stat: 'dashHit',   value: 6,
      tags: ['kinetic'], category: 'synergy' },

    // ── Střely: násobí se, odrážejí, štěpí ── (max = kolikrát jde kartu vzít)
    { id: 'multishot', rarity: 'legendary', type: 'stat', minRound: 3, weight: 4, price: 600, max: 5,
      name: 'MULTISHOT',         desc: '+1 projectile for every weapon',     icon: '🎆',  color: '#f2c75c', stat: 'multishot', value: 1,
      tags: ['kinetic'], category: 'synergy' },
    { id: 'ricochet',  rarity: 'rare',      type: 'stat', minRound: 2, weight: 5, price: 350, max: 5,
      name: 'RICOCHET',          desc: 'Shots bounce to 1 more enemy',       icon: '🎱',  color: '#8fd3ea', stat: 'ricochet',  value: 1,
      tags: ['kinetic'], category: 'synergy' },
    { id: 'split',     rarity: 'legendary', type: 'stat', minRound: 5, weight: 3, price: 600,
      name: 'SPLIT SHOTS',       desc: 'Every hit breaks the shot into 2 shards', icon: '🧨', color: '#e8835c', stat: 'split', value: true,
      tags: ['explosive'], category: 'risk' },
    { id: 'big_shot',  rarity: 'rare',      type: 'stat', minRound: 2, weight: 5, price: 300, max: 3,
      name: 'BIG ROUNDS',        desc: 'Shots are 40% bigger, +25% damage',  icon: '🌑',  color: '#74e070', stat: 'shotSize',  value: 0.4,
      tags: ['kinetic'], category: 'safe' },
    { id: 'seeker',    rarity: 'rare',      type: 'stat', minRound: 3, weight: 4, price: 350,
      name: 'SEEKER ROUNDS',     desc: 'Laser and shotgun shots curve to enemies', icon: '👁️', color: '#c3a8f5', stat: 'seeker', value: true,
      tags: ['tech'], category: 'synergy' },
    { id: 'retaliate', rarity: 'rare',      type: 'stat', minRound: 3, weight: 4, price: 300,
      name: 'RETALIATION',       desc: 'Getting hit fires a ring of 24 shots', icon: '🌀', color: '#f0953c', stat: 'retaliate', value: true,
      tags: ['armor'], category: 'risk' },
    { id: 'nano',      rarity: 'rare',      type: 'stat', minRound: 4, weight: 4, price: 380, max: 3,
      name: 'NANO REPAIR',       desc: 'Slowly restores lives, faster each time', icon: '🧬', color: '#7fcf9a', stat: 'nano', value: 1,
      tags: ['tech'], category: 'safe' },

    // ── Synergy karty — aktivují nebo zlepšují efekty ──
    { id: 'crit_module',  rarity: 'rare',      type: 'stat', minRound: 3, weight: 4, price: 300,
      name: 'CRIT MODULE',        desc: '+30% crit chance (×2 damage)',        icon: '💢',  color: '#e2604c', stat: 'critChance', value: 0.30,
      tags: ['crit'], category: 'synergy' },
    { id: 'incendiary',   rarity: 'rare',      type: 'stat', minRound: 3, weight: 4, price: 300,
      name: 'INCENDIARY ROUNDS',     desc: 'Hits set enemies on fire for 1.5 s',    icon: '🔥',  color: '#e8703c', stat: 'burnProc',   value: 1,
      tags: ['fire'], category: 'synergy' },
    { id: 'chain_module', rarity: 'rare',      type: 'stat', minRound: 4, weight: 3, price: 350,
      name: 'ARC MODULE',     desc: '60% chance to arc to another enemy', icon: '⚡', color: '#6db7d8', stat: 'chainProc',  value: 0.60,
      tags: ['electric'], category: 'synergy' },
    { id: 'piercer',      rarity: 'rare',      type: 'stat', minRound: 4, weight: 3, price: 350,
      name: 'PIERCING ROUNDS',    desc: 'Projectiles pierce 2 enemies',   icon: '→',   color: '#c4e2c4', stat: 'pierce',     value: 2,
      tags: ['kinetic'], category: 'synergy' },

    // ── Legendary (kola 7+) ──
    { id: 'magnet_p',  rarity: 'legendary', type: 'stat', minRound: 7, weight: 2, price: 900,
      name: 'PERMANENT MAGNET', desc: 'Pulls in pickups for good',      icon: '🧲',  color: '#f0953c', stat: 'permMagnet',value: true,
      tags: ['void'], category: 'risk' },
    { id: 'score_up',  rarity: 'legendary', type: 'stat', minRound: 7, weight: 2, price: 900,
      name: 'SCORE BOOSTER ×1.5', desc: '+50% score permanently',             icon: '⚡',  color: '#ea8f6c', stat: 'scoreMult', value: 0.5,
      tags: ['void'], category: 'risk' },
    { id: 'overdrive', rarity: 'legendary', type: 'stat', minRound: 8, weight: 1, price: 900,
      name: 'OVERDRIVE',          desc: '+50% damage and +20% speed', icon: '☄️',  color: '#f0a93c', stat: 'overdrive', value: true,
      tags: ['fire', 'kinetic'], category: 'risk' },
    { id: 'volatile',  rarity: 'legendary', type: 'stat', minRound: 6, weight: 2, price: 900,
      name: 'EXPLOSIVE CHARGE',      desc: 'Every hit explodes in a 55 px radius',icon: '💣',  color: '#f0953c', stat: 'explodeProc',value: 55,
      tags: ['explosive'], category: 'risk' },
  ],

  // Power-ups (pickups during game)
  POWERUPS: {
    shield:  { icon: '🛡', name: 'SHIELD',          color: '#4aa6c9', duration: 600 },
    emp:     { icon: '⚡', name: 'EMP PULSE',     color: '#e88a6a', duration: 0   },
    slow:    { icon: '⏳', name: 'SLOW-MO',        color: '#f0c24a', duration: 300 },
    speed:   { icon: '🚀', name: 'TURBO',          color: '#7fcf9a', duration: 360 },
    magnet:  { icon: '🧲', name: 'MAGNET',         color: '#f0953c', duration: 480 },
    double:  { icon: '×2', name: 'DOUBLE SCORE',  color: '#ea8f6c', duration: 420 },
  },

  // Void Crystals — meta currency dropped by enemies
  CRYSTALS: {
    DROP_CHANCE: [0.45, 0.80, 1.0],   // chance per tier
    DROP_COUNT:  [[0,1], [1,2], [2,4]], // [min,max] per tier
    BOSS_REWARD: 60,
  },

  // Hangár — persistent upgrades bought between runs
  HANGAR: [
    { id: 'hull',      name: 'BACKUP REACTOR', desc: 'Start with +1 life',        icon: '❤️',  costs: [30, 55],     maxLevel: 2, color: '#e2604c' },
    { id: 'cannon',    name: 'TWIN BARREL',  desc: 'The laser fires from two barrels from the start', icon: '🔱', costs: [50], maxLevel: 1, color: '#5cd6c0' },
    { id: 'engine',    name: 'SHIP ENGINE',     desc: '+9% starting speed / level',  icon: '💨',  costs: [25, 38, 55], maxLevel: 3, color: '#7fcf9a' },
    { id: 'armor',     name: 'ARMOR',          desc: '+1 plate: absorbs a hit, recovers after 20 s',       icon: '🛡',  costs: [40, 65],     maxLevel: 2, color: '#6db7d8' },
    { id: 'scavenger', name: 'COLLECTOR',          desc: '+17.5% power-up spawns / level',icon:'🧲', costs: [35, 58],     maxLevel: 2, color: '#f0953c' },
    { id: 'warhead',   name: 'WARHEAD',  desc: '+1 weapon damage / level',  icon: '💥',  costs: [45, 72],     maxLevel: 2, color: '#e88a6a' },
  ],

  // Boss — HP škáluje: HP + 30 za každou sebranou upgrade kartu (boss.js),
  // od kola 10 navíc ×(kolo / 10); fáze 2 začíná na 50 % maxHp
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
