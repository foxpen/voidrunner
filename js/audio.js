// ─── VOID RUNNER — AUDIO ────────────────────────────────────────────────────
// Vše syntetizované přes WebAudio, žádné soubory.
//
// Zapojení:
//   hudba (session) → duck → danger lowpass ─┐
//                   └ reverb ┘               ├→ musicBus ┐
//   tlukot srdce ────────────────────────────┘           ├→ master → limiter → softclip → výstup
//   sfx hlasy → sfxBus (+ krátký dozvuk) ────────────────┘
//
// Hudba: několik soundtracků v TRACKS. Každý má svoje akordy, tempo, nástroje a vrstvy,
// které se přidávají podle intenzity (kolo → boss).

const Audio = (() => {
  let ctx = null;
  let master = null, musicBus = null, sfxBus = null, sfxVerb = null;
  let duck = null, musicIn = null, dangerLP = null;
  let noise = null;                 // sdílené šumové buffery { white, brown, crackle }
  let organWave = null, saxWave = null;

  let musicEnabled = true;
  let sfxEnabled   = true;
  let paused       = false;         // suspend() volaný hrou
  let intensity    = 0;             // cílová intenzita 0..1
  let danger       = false;

  const MASTER_VOL = 0.55;

  const _clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const _rnd   = (a, b) => a + Math.random() * (b - a);

  // ── INIT ──────────────────────────────────────────────────────────────────
  function init() {
    if (ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();

      master = _gain(MASTER_VOL);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 12;
      comp.attack.value = 0.002;  comp.release.value = 0.16;
      // Kompresor v prohlížeči sám přidává zesílení — tady ho vracíme zpět.
      // Zároveň ×0.5, protože softclip má křivku pro rozsah ±2.
      const trim = _gain(0.5 * 0.85);
      const clip = ctx.createWaveShaper();
      clip.curve = _softClip();
      master.connect(comp); comp.connect(trim); trim.connect(clip);
      clip.connect(ctx.destination);

      musicBus = _gain(0.55); musicBus.connect(master);
      sfxBus   = _gain(1);  sfxBus.connect(master);

      _makeNoise();
      const ir = _makeImpulse(1.8);

      // Hudební řetěz
      musicIn  = _gain(1);
      duck     = _gain(1);
      dangerLP = ctx.createBiquadFilter();
      dangerLP.type = 'lowpass'; dangerLP.Q.value = 0.5;
      dangerLP.frequency.value = danger ? 1500 : 18000;
      musicIn.connect(duck);
      const mv = ctx.createConvolver(); mv.buffer = ir;
      musicIn.connect(mv); mv.connect(duck);
      duck.connect(dangerLP); dangerLP.connect(musicBus);

      // Dozvuk efektů — posílají do něj jen velké zvuky
      sfxVerb = ctx.createConvolver(); sfxVerb.buffer = ir;
      sfxVerb.connect(sfxBus);

      // Varhanní rejstřík v jedné vlně: harmonické 1,2,3,4,6
      const re = new Float32Array(7);
      const im = new Float32Array([0, 1, 0.5, 0.25, 0.12, 0, 0.06]);
      organWave = ctx.createPeriodicWave(re, im, { disableNormalization: true });
      // Saxofon: silná druhá a třetí harmonická, dál nosový hřbet kolem páté a šesté
      const sx = [0, 0.62, 0.55, 0.42, 0.3, 0.3, 0.24, 0.13, 0.1, 0.08, 0.07, 0.04, 0.03];
      saxWave = ctx.createPeriodicWave(new Float32Array(sx.length), new Float32Array(sx), { disableNormalization: true });
    } catch (e) {
      console.warn('Audio init failed:', e);
      ctx = null;
    }
  }

  function _gain(v) { const g = ctx.createGain(); g.gain.value = v; return g; }

  // Lineární do 0.75, pak plynule k 0.97 — výstup nikdy nepřekročí 1.0
  function _softClip() {
    const n = 4097, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x);
      c[i] = Math.sign(x) * (a < 0.75 ? a : 0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22));
    }
    return c;
  }

  function _makeImpulse(dur) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = 1 - i / len;
        // konec dozvuku je tmavší než začátek
        lp += ((Math.random() * 2 - 1) - lp) * (0.15 + 0.75 * k);
        d[i] = lp * k * k * k;
      }
    }
    return buf;
  }

  // Šum se spočítá jednou, hlasy z něj jen čtou od náhodného místa
  function _makeNoise() {
    const sr = ctx.sampleRate, len = sr * 2 | 0;
    const mk = fill => {
      const b = ctx.createBuffer(1, len, sr);
      fill(b.getChannelData(0));
      return b;
    };
    noise = {
      white: mk(d => { for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }),
      brown: mk(d => {
        let v = 0;
        for (let i = 0; i < len; i++) {
          v = (v + 0.04 * (Math.random() * 2 - 1)) / 1.004;
          d[i] = _clamp(v * 3.2, -1, 1);
        }
      }),
      // řídké prasknutí — dohořívající trosky
      crackle: mk(d => {
        let e = 0;
        for (let i = 0; i < len; i++) {
          if (Math.random() < 70 / sr) e = _rnd(0.3, 1);
          d[i] = (Math.random() * 2 - 1) * e;
          e *= 0.994;
        }
      }),
    };
  }

  // Voláme vždy, bez ohledu na ctx.state: přechod stavu je asynchronní
  // a rychlé pauza → pokračovat by jinak nechalo zvuk vypnutý.
  function resume() {
    paused = false;
    try { if (ctx && ctx.state !== 'closed') ctx.resume()?.catch?.(() => {}); } catch (e) {}
  }

  function suspend() {
    paused = true; if ('speechSynthesis' in window) speechSynthesis.cancel();
    try { if (ctx && ctx.state !== 'closed') ctx.suspend()?.catch?.(() => {}); } catch (e) {}
  }

  function setMusic(enabled) {
    musicEnabled = !!enabled;
    if (!musicEnabled) {
      // přepínač hudby nesmí zapomenout, že zrovna běží boss
      const i = intensity, d = danger;
      stopMusic();
      intensity = i; setDanger(d);
    } else if (!session) startMusic();
  }

  // ── Výběr soundtracku ──
  let _preview = 0;
  function _switchTo(id) {
    if (warpBack !== null) { warpBack = id; return; }     // během skoku jen zapamatovat, co hrát potom
    if (id === track && session) return;
    const i = intensity, d = danger, was = !!session;
    if (was) stopMusic();
    track = id; intensity = i; setDanger(d);
    if (was) startMusic(true);
  }
  // Volba hráče. preview = zahrát hned i s bubny, ať je slyšet, jak zní uprostřed hry
  function setTrack(id, preview) {
    if (id !== 'mix' && !TRACKS[id]) return;
    choice = id;
    try { localStorage.setItem('vr_track', id); } catch (e) { /* soukromý režim */ }
    init();
    if (preview) {
      const back = _preview ? 0 : intensity;
      intensity = Math.max(intensity, 0.75);
      clearTimeout(_preview); _preview = setTimeout(() => { _preview = 0; if (intensity === 0.75) intensity = back; }, 14000);
    }
    _switchTo(id === 'mix' ? _other() : id);
    if (!session) startMusic(true);
    if (preview && ctx) try { ctx.resume()?.catch?.(() => {}); } catch (e) {}   // v pauze hraje jen hudba, efekty dál mlčí
  }
  // Nový let nebo poražený boss: při volbě STŘÍDAT nasadí jiná skladba
  function nextTrack() { if (choice === 'mix') _switchTo(_other()); }

  // Ztlumení hudby pod mluveným slovem
  function voiceDuck(on) {
    if (musicBus && ctx) musicBus.gain.setTargetAtTime(on ? (warpBack !== null ? 0.4 : 0.2) : 0.55, ctx.currentTime, on ? 0.15 : 0.5);
  }

  function setSfx(enabled) { sfxEnabled = !!enabled; }

  // ══ HUDBA ═════════════════════════════════════════════════════════════════
  // Chord progression — Am, F, C, G (Hans Zimmer vibes)
  const CHORDS = [
    [110, 130.81, 164.81, 220],      // Am — A2 C3 E3 A3
    [87.31, 130.81, 174.61, 261.63], // F  — F2 C3 F3 C4
    [65.41, 130.81, 164.81, 196],    // C  — C2 C3 E3 G3
    [98, 123.47, 146.83, 196],       // G  — G2 B2 D3 G3
  ];
  const BAR = 16;                               // takt = 16 šestnáctin
  const ARP = [0, 2, 3, 2, 1, 2, 3, 1];
  const _hz = m => 440 * Math.pow(2, (m - 69) / 12);          // MIDI nota → Hz
  const _ch = rows => rows.map(r => r.map(_hz));

  // ── SOUNDTRACKY ───────────────────────────────────────────────────────────
  // bpm: [klid, boss], bars: taktů na akord, gain: srovnání hlasitosti mezi skladbami
  // pad: držený akord { wave, vol, sub, att, lp }, layers: jméno → [od intenzity, hlasitost, filtr, Hz, Q]
  // play(c): co zahrát v jednom kroku (šestnáctině); c.n = tón, c.h = šum, c.d = buben
  const TRACKS = {
    organ: {
      name: 'ORGAN', desc: 'Slow, vast and cinematic', bpm: [80, 92], bars: 4, gain: 1, chords: CHORDS,
      drone: [[55, 'sine', 1], [82.41, 'triangle', 0.16], [110, 'triangle', 0.1]],
      pad: { wave: 'organ', vol: 1, sub: 0.12, att: 1.1 },
      layers: {
        bass: [0.20, 0.26, 'lowpass', 420, 1.5], arp: [0.45, 0.18, 'lowpass', 3800], tick: [0.45, 0.08, 'highpass', 5200],
        drums: [0.70, 0.75], brass: [0.94, 0.24, 'lowpass', 260, 1.2],
      },
      play: _playOrgan,
    },
    night: {
      name: 'NIGHT FLIGHT', desc: 'Upbeat synths with a melody', bpm: [104, 120], bars: 2, gain: 1.35,
      chords: _ch([[40, 59, 64, 67], [36, 60, 64, 67], [43, 59, 62, 67], [38, 57, 62, 66], [40, 59, 64, 67], [36, 60, 64, 67], [45, 57, 60, 64], [47, 59, 63, 66]]),
      drone: [[82.41, 'sine', 0.35]],
      pad: { wave: 'sawtooth', vol: 0.75, sub: 0, att: 0.25, lp: 1200 },
      layers: {
        bass: [-1, 0.42, 'lowpass', 620, 2], drums: [0.10, 0.62], arp: [0.20, 0.075, 'lowpass', 2600, 1.5], snare: [0.32, 0.30, 'bandpass', 1900, 0.6],
        tick: [0.32, 0.055, 'highpass', 7000], lead: [0.42, 0.15, 'lowpass', 2900, 1], high: [0.94, 0.08, 'lowpass', 4200],
      },
      play: _playNight,
    },
    hunt: {
      name: 'THE HUNT', desc: 'Strings, big drums and tension', bpm: [98, 128], bars: 2, gain: 1.1,
      chords: _ch([[38, 57, 62, 65], [38, 57, 62, 65], [34, 58, 62, 65], [34, 58, 62, 65], [43, 58, 62, 67], [43, 58, 62, 67], [45, 57, 61, 64], [45, 55, 61, 64]]),
      drone: [[73.42, 'sine', 0.6], [36.71, 'triangle', 0.5]],
      pad: { wave: 'sawtooth', vol: 0.45, sub: 0, att: 0.7, lp: 800 },
      layers: {
        str: [-1, 0.30, 'lowpass', 1700, 1], drums: [0.06, 0.85], bass: [0.24, 0.28, 'lowpass', 380, 1.2], brass: [0.40, 0.19, 'lowpass', 900, 1],
        tick: [0.55, 0.12, 'bandpass', 3400, 1.4], trem: [0.72, 0.07, 'lowpass', 3600],
      },
      play: _playHunt,
    },
    deep: {
      name: 'THE DEEP', desc: 'Calm and dreamy, no big drums', bpm: [66, 78], bars: 4, gain: 1,
      chords: _ch([[41, 60, 64, 69], [40, 59, 62, 67], [38, 60, 65, 69], [36, 59, 64, 67]]),
      drone: [[65.41, 'sine', 0.45], [130.81, 'sine', 0.12]],
      pad: { wave: 'triangle', vol: 1.25, sub: 0.1, att: 2.6, lp: 1500 },
      layers: {
        bell: [-1, 0.17], air: [-1, 0.05, 'bandpass', 900, 0.8], pluck: [0.22, 0.13, 'lowpass', 1800], bass: [0.45, 0.30, 'lowpass', 300],
        drums: [0.62, 0.5], glow: [0.90, 0.1, 'lowpass', 2400],
      },
      play: _playDeep,
    },
    forge: {
      name: 'ENGINE ROOM', desc: 'Hard, fast and mechanical', bpm: [132, 148], bars: 2, gain: 1.3,
      chords: _ch([[31, 55, 58, 62], [31, 55, 58, 62], [39, 55, 58, 63], [41, 57, 60, 65]]),
      drone: [[49, 'sine', 0.5]],
      pad: { wave: 'sawtooth', vol: 0.16, sub: 0, att: 0.4, lp: 520 },
      layers: {
        drums: [-1, 0.72], acid: [-1, 0.2, 'lowpass', 520, 7], tick: [0.12, 0.075, 'highpass', 6500], clang: [0.26, 0.09, 'bandpass', 2200, 2],
        snare: [0.38, 0.32, 'bandpass', 1700, 0.6], stab: [0.55, 0.13, 'lowpass', 2000, 2],
      },
      play: _playForge,
    },
    sax: {
      name: 'SAX PANIC', desc: 'A smooth saxophone slowly loses its mind', bpm: [116, 132], bars: 1, gain: 0.68,
      chords: _ch([
        ...[0, 1].flatMap(() => [[36, 58, 62, 63, 67], [44, 60, 63, 67, 70], [41, 56, 60, 63, 67], [43, 56, 59, 62, 65], [36, 58, 62, 63, 67], [39, 58, 62, 67, 70], [38, 56, 60, 65, 68], [43, 56, 59, 62, 65]]),
        [36, 60, 63, 67], [42, 58, 61, 66], [36, 60, 63, 67], [42, 58, 61, 66], [43, 55, 59, 62], [43, 55, 59, 62], [44, 56, 60, 63], [44, 57, 60, 66],
        [37, 59, 63, 64, 68], [45, 61, 64, 68, 71], [42, 57, 61, 64, 68], [44, 57, 60, 63, 66], [37, 59, 63, 64, 68], [40, 59, 63, 68, 71], [39, 57, 61, 66, 69], [43, 56, 59, 62, 65],
      ]),
      drone: [[65.41, 'sine', 0.2]],
      pad: { wave: 'triangle', vol: 0.8, sub: 0, att: 0.12, lp: 1500 },
      layers: {
        sax: [-1, 0.125, 'lowpass', 5200], bass: [-1, 0.36, 'lowpass', 700, 1.5], drums: [0.05, 0.72], snare: [0.10, 0.34, 'bandpass', 1500, 0.5],
        tick: [0.20, 0.06, 'highpass', 7000], keys: [0.30, 0.07, 'lowpass', 2600, 1], bell: [0.30, 0.12, 'bandpass', 850, 1.5], scream: [0.92, 0.05, 'lowpass', 4800],
      },
      play: _playSax,
    },
    polka: {
      name: 'DRUNK POLKA', desc: 'An accordion that keeps speeding up', bpm: [120, 128], bars: 1, gain: 1.05,
      chords: _ch([0, 0, 0, 0].flatMap((_, k) => [[38, 62, 66, 69], [38, 62, 66, 69], [43, 62, 67, 70], [38, 62, 66, 69], [43, 62, 67, 70], [38, 62, 66, 69], [36, 63, 67, 72], [38, 62, 66, 69]].map(x => x.map(m => m + (k === 3 ? 2 : 0))))),
      drone: [[73.42, 'sine', 0.12]],
      pad: { wave: 'triangle', vol: 0.12, sub: 0, att: 0.1, lp: 900 },
      layers: {
        acc: [-1, 0.24, 'lowpass', 4200, 0.8], tuba: [-1, 0.55, 'lowpass', 520, 1.5], pah: [-1, 0.085, 'lowpass', 2400], drums: [0.05, 0.7],
        snare: [0.10, 0.3, 'bandpass', 2100, 0.6], tick: [0.20, 0.05, 'highpass', 6500], voice: [0.30, 0.35], xylo: [0.45, 0.13, 'lowpass', 6000],
      },
      play: _playPolka,
    },
    yodel: {
      name: 'YODEL RAVE', desc: 'Mountains, big drums and one goat', bpm: [142, 154], bars: 1, gain: 0.55,
      chords: _ch([0, 0, 0, 0].flatMap((_, k) => [[36, 60, 64, 67], [36, 60, 64, 67], [41, 60, 65, 69], [36, 60, 64, 67], [43, 59, 62, 67], [43, 59, 65, 67], [36, 60, 64, 67], [43, 59, 62, 67]].map(x => x.map(m => m + (k === 3 ? 1 : 0))))),
      drone: [[65.41, 'sine', 0.15]],
      pad: { wave: 'sawtooth', vol: 0.18, sub: 0, att: 0.1, lp: 900 },
      layers: {
        voice: [-1, 0.6], bass: [-1, 0.32, 'lowpass', 900, 3], drums: [0.05, 0.8], snare: [0.10, 0.3, 'bandpass', 1700, 0.6],
        tick: [0.20, 0.055, 'highpass', 7000], stab: [0.30, 0.05, 'lowpass', 2600, 1.5], bell: [0.30, 0.09, 'bandpass', 1900, 1],
      },
      play: _playYodel,
    },
  };
  const TRACK_IDS = Object.keys(TRACKS);
  // Synthwave k hyperskoku. Ve výběru není: spustí se sám po bossovi a pak se vrátí hudba hráče.
  TRACKS.warp = {
    name: 'HYPERJUMP', bpm: [112, 112], bars: 1, gain: 1.5,
    chords: _ch([[45, 57, 60, 64, 67], [41, 57, 60, 65, 67], [48, 55, 60, 64, 71], [43, 55, 59, 62, 69]]),
    drone: [[55, 'sine', 0.55]],
    pad: { wave: 'sawtooth', vol: 0.95, sub: 0, att: 0.18, lp: 500 },
    layers: {
      bass: [-1, 0.4, 'lowpass', 260, 5], arp: [0.26, 0.085, 'lowpass', 1500, 2], drums: [0.44, 0.95], tick: [0.56, 0.07, 'highpass', 7500],
      snare: [0.62, 0.36, 'bandpass', 1500, 0.5], stab: [0.74, 0.085, 'lowpass', 3200, 1], lead: [0.86, 0.15, 'lowpass', 3800, 1], rise: [-1, 0.16, 'bandpass', 800, 1.6],
    },
    play: _playWarp,
  };
  let choice = 'organ';     // volba hráče: id skladby, nebo 'mix' = střídat
  let track  = 'organ';     // co hraje
  try { const c = localStorage.getItem('vr_track'); if (c === 'mix' || TRACKS[c]) choice = c; } catch (e) { /* soukromý režim */ }
  const _other = () => { const l = TRACK_IDS.filter(k => k !== track); return l[Math.random() * l.length | 0]; };
  track = choice === 'mix' ? TRACK_IDS[Math.random() * TRACK_IDS.length | 0] : choice;

  // Hudba skoku: level 0–1 určuje, kolik vrstev hraje; null = vrátit skladbu hráče; hit = refrén začne přesně teď
  let warpBack = null, warpLvl = 0;
  const _goal = () => warpBack !== null ? warpLvl : intensity;
  function jumpMusic(level, hit) {
    if (level === null) { if (warpBack === null) return; const b = warpBack; warpBack = null; _lowpass(); _switchTo(b); return; }
    warpLvl = level;
    if (warpBack === null) { const b = track; _switchTo('warp'); warpBack = b; _lowpass(); if (session) session.lvl = level; }
    if (hit && session && ctx) { const s = session; s.lvl = level; s.step = 0; s.bar = s.chordNo = -1; s.next = ctx.currentTime + 0.03; s.crash = true; }
  }

  let session = null;       // právě hrající hudba; každá má vlastní uzly
  let sessionsAlive = 0;    // včetně doznívajících

  // Zdroj patřící do session: po dohrání se sám odpojí a zapomene
  function _own(s, src, nodes) {
    s.live.add(src);
    src.onended = () => {
      s.live.delete(src);
      try { src.disconnect(); } catch (e) {}
      for (const n of nodes) { try { n.disconnect(); } catch (e) {} }
      if (s.stopped && !s.live.size) {
        for (const n of s.fixed) { try { n.disconnect(); } catch (e) {} }
        s.fixed.length = 0;
        sessionsAlive--;
      }
    };
  }

  function _layer(s, name, thr, vol, node) {
    const g = _gain(0);
    if (node) { g.connect(node); node.connect(s.out); } else g.connect(s.out);
    s.fixed.push(g); if (node) s.fixed.push(node);
    s.layers[name] = { g, thr, vol, node, on: false, until: 0 };
    return g;
  }

  function _filter(type, freq, q) {
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q ?? 0.7;
    return f;
  }

  function startMusic(quick) {
    if (!ctx || session || !musicEnabled) return;
    const now = ctx.currentTime, T = TRACKS[track];
    const s = session = {
      T, out: _gain(0), level: _gain(0.85 * T.gain), live: new Set(), fixed: [], layers: {},
      stopped: false, chord: null, chordNo: -1, bar: -1,
      step: 0, next: now + 0.1, dur: 60 / T.bpm[0] / 4, lvl: quick ? _goal() : 0, timer: 0,
      padOut: null,
    };
    sessionsAlive++;
    s.out.gain.setValueAtTime(0, now);
    s.out.gain.setTargetAtTime(1, now, quick === true ? 0.25 : 1.3);   // při přepnutí hned, jinak cca 4s náběh
    s.out.connect(s.level); s.level.connect(musicIn);
    s.fixed.push(s.out, s.level);

    for (const k in T.layers) { const [thr, vol, type, f, q] = T.layers[k]; _layer(s, k, thr, vol, type ? _filter(type, f, q) : null); }
    s.padOut = T.pad.lp ? _filter('lowpass', T.pad.lp, 0.6) : _gain(1);
    s.pump = _gain(1); s.padOut.connect(s.pump); s.pump.connect(s.out); s.fixed.push(s.padOut, s.pump);

    _startDrone(s);
    _tick();
    s.timer = setInterval(_tick, 50);
  }

  function stopMusic() {
    const s = session;
    if (!s) return;
    session = null;
    intensity = 0;
    clearInterval(s.timer);
    const now = ctx.currentTime;
    // Ztlumí se jen tahle session — efekty ani nově spuštěná hudba to neucítí
    s.out.gain.cancelScheduledValues(now + 0.001);
    s.out.gain.setTargetAtTime(0, now, 0.5);
    s.stopped = true;
    for (const src of s.live) { try { src.stop(now + 2.8); } catch (e) {} }
    setDanger(false);
  }

  function _startDrone(s) {
    const dg = _gain(0.108); dg.connect(s.out);
    const lfo = ctx.createOscillator(), lg = _gain(0.35);  // jemné rozladění
    lfo.frequency.value = 0.05;
    lfo.connect(lg); lfo.start();
    _own(s, lfo, [lg]);
    s.fixed.push(dg);
    s.T.drone.forEach(([f, type, v]) => {
      const o = ctx.createOscillator(), g = _gain(v);
      o.type = type; o.frequency.value = f;
      lg.connect(o.frequency);
      o.connect(g); g.connect(dg); o.start();
      _own(s, o, [g]);
    });
  }

  // Akord drží, dokud ho nevystřídá další — při zádrhelu tak nevznikne díra
  function _playChord(s, idx, t) {
    if (s.chord) {
      const old = s.chord;
      old.g.gain.setTargetAtTime(0, t, 0.55);
      old.src.forEach(o => { try { o.stop(t + 3.5); } catch (e) {} });
    }
    const P = s.T.pad, notes = s.T.chords[idx % s.T.chords.length];
    const g = _gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(P.vol, t + P.att);
    g.connect(s.padOut);
    const src = [];
    const add = (f, v, det) => {
      const o = ctx.createOscillator(), og = _gain(v);
      if (P.wave === 'organ') o.setPeriodicWave(organWave); else o.type = P.wave;
      o.frequency.value = f; o.detune.value = det;
      o.connect(og); og.connect(g); o.start(t);
      src.push(o);
      return [o, og];
    };
    const made = notes.map((f, i) => add(f, i === 0 ? 0.10 : 0.055 - i * 0.008, _rnd(-4, 4)));
    if (P.sub) made.push(add(notes[0] / 2, P.sub, 0));        // pedál o oktávu níž
    if (P.wave === 'sawtooth') notes.slice(1).forEach(f => made.push(add(f, 0.035, 9)));   // rozladěná dvojice = širší zvuk
    made.forEach(([o, og], i) => _own(s, o, i === 0 ? [og, g] : [og]));
    s.chord = { g, src };
  }

  // ── PLÁNOVAČ ──────────────────────────────────────────────────────────────
  // Noty se plánují kousek dopředu podle ctx.currentTime. Při pauze čas stojí,
  // takže se nic nehromadí; po zpoždění (skrytá záložka) se zmeškané kroky přeskočí.
  function _tick() {
    const s = session;
    if (!s || !ctx) return;
    const now   = ctx.currentTime;
    const ahead = document.hidden ? 1.4 : 0.22;
    if (s.next < now) {
      const n = Math.ceil((now + 0.02 - s.next) / s.dur);
      s.step += n; s.next += n * s.dur;
    }
    while (s.next < now + ahead) {
      _step(s, s.step, s.next);
      s.next += s.dur;
      s.step++;
    }
  }

  function _step(s, step, t) {
    // vyhlazení intenzity (~1.5 s)
    s.lvl += (_goal() - s.lvl) * (1 - Math.exp(-s.dur / 0.9));
    if (Math.abs(_goal() - s.lvl) < 0.004) s.lvl = _goal();

    const bar = Math.floor(step / BAR), pos = step % BAR;
    if (bar !== s.bar) {                       // tempo se mění jen na začátku taktu
      s.bar = bar;
      s.dur = 60 / s.T.bpm[s.lvl > 0.94 ? 1 : 0] / 4;
    }
    const chordNo = Math.floor(step / (s.T.bars * BAR));
    if (chordNo !== s.chordNo) { s.chordNo = chordNo; _playChord(s, chordNo, t); }

    if (pos % 4 === 0) {                       // vrstvy se přepínají na dobu
      s.level.gain.setTargetAtTime((0.85 + 0.4 * s.lvl) * s.T.gain, t, 0.8);
      for (const k in s.layers) {
        const L = s.layers[k];
        const want = s.lvl > (L.on ? L.thr - 0.04 : L.thr);
        if (want === L.on) continue;
        L.on = want;
        L.until = t + 2.4;
        L.g.gain.setTargetAtTime(want ? L.vol : 0, t, want ? 0.45 : 0.5);
      }
    }

    s.T.play({
      s, step, pos, t, bar, ch: s.T.chords[chordNo % s.T.chords.length], inChord: step % (s.T.bars * BAR), chordNo,
      act: k => s.layers[k].on || t < s.layers[k].until, boss: s.lvl > 0.92,
      n: (layer, type, f, dur, vel, att = 0.006, at = 0) => _note(s, layer, type, f, t + at, dur, vel, att),
      h: (layer, dur, vel, at = 0) => _hiss(s, layer, t + at, dur, vel),
      d: (f0, f1, dur, vel) => _drum(s, t, f0, f1, dur, vel),
    });

    if (danger && warpBack === null && pos % 8 === 0) {             // pomalý tlukot: buch-buch
      _heart(s, t, 1); _heart(s, t + 0.24, 0.65);
    }
  }

  // ── VARHANY ──
  function _playOrgan({ s, step, pos, t, ch, act }) {
    const boss = s.layers.brass.on;
    const root = ch[0];

    if (act('bass') && pos % 2 === 0) {
      _note(s, 'bass', 'sawtooth', root, t, s.dur * 1.8, pos % 8 === 0 ? 1 : pos % 4 === 0 ? 0.7 : 0.45, 0.012);
    }
    if (act('arp') && pos % 2 === 0) {
      const i = step / 2 % ARP.length;
      const f = ch[ARP[i]] * (ARP[i] === 0 ? 4 : 2);
      _note(s, 'arp', 'triangle', f, t, 0.55, i % 4 === 0 ? 1 : 0.7, 0.006);
      if (s.lvl > 0.6 && pos % 4 === 2) _note(s, 'arp', 'sine', f * 2, t + s.dur, 0.4, 0.4, 0.006);
    }
    if (act('tick')) _hiss(s, 'tick', t, 0.03, pos % 4 === 0 ? 1 : 0.4);
    if (act('drums')) {
      if (boss) {
        if (pos % 4 === 0)          _drum(s, t, 112, 38, 0.42, 1);
        if (pos === 4 || pos === 12) _hiss(s, 'drums', t, 0.16, 0.28);
        if (pos === 7 || pos === 10 || pos === 14 || pos === 15) _drum(s, t, 150, 72, 0.26, 0.6);
      } else {
        if (pos === 0 || pos === 6) _drum(s, t, 100, 42, 0.45, pos ? 0.6 : 0.9);
        if (pos === 10 || pos === 13) _drum(s, t, 135, 66, 0.3, 0.5);
      }
    }
    if (act('brass') && (pos === 0 || pos === 3 || pos === 6 || pos === 10)) {
      const acc = pos === 0 ? 1 : 0.7, len = s.dur * (pos === 10 ? 5 : 2.6);
      const r = root > 100 ? root / 2 : root;     // co nejníž, ale v tónině
      s.layers.brass.node.frequency.setTargetAtTime(500 + 550 * acc, t, 0.03);
      s.layers.brass.node.frequency.setTargetAtTime(220, t + 0.12, 0.16);
      _note(s, 'brass', 'sawtooth', r * 1.004, t, len, acc, 0.03);
      _note(s, 'brass', 'sawtooth', r * 1.994, t, len, acc * 0.7, 0.03);
      _note(s, 'brass', 'sawtooth', r * 3,     t, len, acc * 0.35, 0.03);
    }
  }

  // ── NOČNÍ LET: běžící bas, rovný kopák, dvoudílná melodie ──
  // Melodie: krok v osmitaktové frázi → [nota, délka v krocích]
  const NIGHT_LEAD = (() => {
    const m = {}, put = (bar, l) => l.forEach(([p, n, d]) => { m[bar * 16 + p] = [_hz(n), d]; });
    put(0, [[0, 71, 6], [6, 76, 6], [12, 74, 4]]);  put(1, [[0, 71, 10], [12, 67, 4]]);
    put(2, [[0, 72, 6], [6, 76, 6], [12, 79, 4]]);  put(3, [[0, 76, 12]]);
    put(4, [[0, 74, 6], [6, 71, 6], [12, 67, 4]]);  put(5, [[0, 71, 10], [12, 69, 4]]);
    put(6, [[0, 69, 6], [6, 74, 6], [12, 78, 4]]);  put(7, [[0, 74, 12]]);
    put(8, [[0, 79, 6], [6, 76, 6], [12, 71, 4]]);  put(9, [[0, 76, 12]]);
    put(10, [[0, 79, 6], [6, 81, 6], [12, 83, 4]]); put(11, [[0, 79, 12]]);
    put(12, [[0, 76, 6], [6, 72, 6], [12, 69, 4]]); put(13, [[0, 72, 8], [8, 76, 8]]);
    put(14, [[0, 75, 6], [6, 78, 6], [12, 83, 4]]); put(15, [[0, 78, 14]]);
    return m;
  })();
  function _playNight({ s, step, pos, bar, ch, act, boss, n, h, d }) {
    const D = s.dur, r = ch[0];
    if (pos % 2 === 0) n('bass', 'sawtooth', pos % 8 === 6 ? r * 2 : r, D * 1.7, pos % 4 === 0 ? 0.75 : 1, 0.008);
    if (act('drums') && (pos % 4 === 0 || (boss && pos === 14))) d(130, 44, 0.3, 0.9);
    if (act('snare') && (pos === 4 || pos === 12)) { h('snare', 0.19, 1); n('snare', 'triangle', 190, 0.12, 0.5, 0.002); }
    if (act('tick') && (boss || pos % 2 === 0)) h('tick', pos % 4 === 2 ? 0.09 : 0.03, pos % 4 === 2 ? 1 : 0.5);
    if (act('arp')) n('arp', 'square', ch[[1, 2, 3, 2][step % 4]] * (pos % 8 > 3 ? 2 : 1), D * 1.4, pos % 4 === 0 ? 1 : 0.65);
    const m = NIGHT_LEAD[step % 256];
    if (m && act('lead') && Math.floor(bar / 16) % 3 !== 2) {   // každé třetí opakování si melodie odpočine
      n('lead', 'sawtooth', m[0], D * m[1], 0.7, 0.02); n('lead', 'sawtooth', m[0] * 1.005, D * m[1], 0.5, 0.02);
      n('lead', 'sine', m[0], D * m[1], 0.35, 0.02, D * 3);     // ozvěna
      if (act('high')) n('high', 'square', m[0] * 2, D * m[1] * 0.8, 0.8, 0.01);
    }
  }

  // ── LOV: smyčce v rytmu 3+3+2, obří bubny ──
  function _playHunt({ s, step, pos, bar, ch, act, boss, n, h, d }) {
    const D = s.dur, acc = pos === 0 || pos === 3 || pos === 6 || pos === 8 || pos === 11 || pos === 14;
    if (pos % 2 === 0 || acc || boss) {
      const f = ch[acc ? 1 : 2 + (step >> 1) % 2];
      n('str', 'sawtooth', f, D * (acc ? 1.7 : 1.1), acc ? 1 : 0.5, 0.012); n('str', 'sawtooth', f * 1.006, D * (acc ? 1.7 : 1.1), acc ? 0.8 : 0.4, 0.012);
    }
    if (act('drums')) {
      if (pos === 0) d(92, 34, 0.7, 1);
      if (pos === 6 || pos === 11) d(110, 46, 0.45, 0.6);
      if (bar % 4 === 3 && pos >= 12) d(150 - (pos - 12) * 12, 62, 0.25, 0.4 + (pos - 12) * 0.12);   // přechod
      if (boss && (pos === 3 || pos === 8 || pos === 14)) d(140, 58, 0.3, 0.7);
      if (boss && pos % 2) d(210, 120, 0.1, 0.22);
    }
    if (act('bass') && acc) n('bass', 'sawtooth', ch[0] < 55 ? ch[0] * 2 : ch[0], D * 2.2, pos === 0 ? 1 : 0.7, 0.015);
    if (act('brass') && bar % 2 === 0 && (pos === 0 || pos === 6 || pos === 8)) {
      const L = D * (pos === 8 ? 9 : pos ? 1.6 : 4.5), up = pos === 8 ? 1.5 : 1;
      [1, 1.004, 2.003].forEach((k, i) => n('brass', 'sawtooth', ch[0] * 2 * k * up, L, [1, 0.8, 0.45][i], 0.04));
    }
    if (act('tick') && (pos === 4 || pos === 12 || (boss && pos === 15))) h('tick', 0.07, 1);
    if (act('trem')) n('trem', 'sawtooth', ch[3] * 2 * (bar % 4 === 3 ? 1.0595 : 1), D * 0.9, step % 2 ? 0.55 : 1, 0.01);
  }

  // ── HLUBINA: zvonky z pentatoniky, každý takt jinak, ale pořád v tónině ──
  const DEEP_BELL = [72, 74, 76, 79, 81, 84, 86, 88].map(_hz);
  const _pick = k => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5; return x - Math.floor(x); };
  function _playDeep({ s, step, pos, bar, ch, act, boss, n, h, d }) {
    const D = s.dur;
    if (pos % 2 === 0 && _pick(step % 1024) < (act('pluck') ? 0.34 : 0.24)) {
      const f = DEEP_BELL[_pick(step % 1024 + 9999) * DEEP_BELL.length | 0], v = 0.5 + _pick(step + 77) * 0.5;
      n('bell', 'sine', f, 2.8, v, 0.004); n('bell', 'sine', f * 2.76, 0.7, v * 0.16, 0.002); n('bell', 'sine', f, 2.2, v * 0.3, 0.01, D * 3);
    }
    if (pos === 0 && bar % 2 === 0) h('air', 4.5, 1);
    if (act('pluck') && pos % 4 === 2) n('pluck', 'triangle', ch[1 + (step >> 2) % 3] * 2, 0.8, pos === 2 ? 1 : 0.65);
    if (act('bass') && (pos === 0 || pos === 7 || pos === 10)) n('bass', 'triangle', ch[0], D * (pos ? 2.5 : 6), pos ? 0.6 : 1, 0.03);
    if (act('drums')) {
      if (pos === 0 || (boss && pos === 8)) d(80, 38, 0.55, 0.85);
      if (pos === 3 || (boss && pos === 11)) d(70, 40, 0.35, 0.45);
      if (boss && (pos === 6 || pos === 14)) d(120, 70, 0.22, 0.35);
    }
    if (act('glow') && pos % 2 === 0) n('glow', 'triangle', ch[1 + (step >> 1) % 3] * 4, 0.5, pos % 8 === 0 ? 1 : 0.6);
  }

  // ── STROJOVNA: kopák, kyselý bas s otevíracím se filtrem, údery do plechu ──
  const FORGE_RIFF = [0, -1, 0, 12, -1, 0, 3, -1, 0, -1, 10, 0, -1, 12, 7, -1];
  function _playForge({ s, step, pos, t, bar, ch, chordNo, act, boss, n, h, d }) {
    const D = s.dur, r = FORGE_RIFF[pos] + (FORGE_RIFF[pos] === 3 && chordNo % 4 > 1 ? 1 : 0);   // nad durovým akordem velká tercie
    if (r >= 0) {
      const open = 380 + 900 * (0.5 - 0.5 * Math.cos(step / 128 * Math.PI * 2)) * (0.35 + s.lvl * 0.65), F = s.layers.acid.node.frequency;
      F.setTargetAtTime(open * (pos % 4 === 0 ? 2 : 1.4), t, 0.008); F.setTargetAtTime(open * 0.6, t + 0.04, 0.06);
      n('acid', 'sawtooth', ch[0] * 2 * Math.pow(2, r / 12), D * 1.1, pos % 4 === 0 ? 1 : 0.75, 0.004);
    }
    if (boss ? pos === 0 || pos === 3 || pos === 8 || pos === 10 || pos === 14 : pos % 4 === 0) d(150, 42, 0.26, 1);
    if (act('tick')) h('tick', pos % 4 === 2 ? 0.08 : 0.025, pos % 4 === 2 ? 1 : 0.45);
    if (act('snare') && (pos === 4 || pos === 12 || (boss && (pos === 7 || pos === 15)))) h('snare', 0.16, pos % 4 ? 0.45 : 1);
    if (act('clang') && (pos === 6 || (bar % 2 && pos === 13))) [523, 791, 1187].forEach((f, i) => n('clang', 'square', f, 0.32, 0.8 - i * 0.2, 0.002));
    if (act('stab') && bar % 2 === 0 && (pos === 0 || pos === 3 || pos === 6)) ch.slice(1).forEach(f => n('stab', 'sawtooth', f, D * 1.3, 0.7, 0.005));
  }

  // ── SAXOFONOVÁ PANIKA: 32 taktů, ve kterých se svůdný saxofon postupně zblázní ──
  // 0–7 bar v půlce tempa, 8–15 disko, 16–19 cirkus po sedmi, 20–21 páska se zadrhne, 22–23 rozjezd, 24–31 návrat o půltón výš
  // [krok, nota, délka v krocích, styl]: f = spadne dolů, g = vrčí, w = velké vibrato
  const SAX_A = [
    [[2, 67, 2], [4, 72, 2], [6, 75, 6, 'w'], [12, 74, 2], [14, 70, 2]], [[0, 72, 10, 'w'], [12, 68, 2], [14, 70, 2]],
    [[0, 72, 3], [3, 77, 5, 'w'], [8, 80, 4], [12, 79, 2], [14, 77, 2]], [[0, 79, 6, 'w'], [6, 75, 3], [9, 74, 3], [12, 71, 4, 'g']],
    [[2, 67, 2], [4, 72, 2], [6, 79, 6, 'w'], [12, 77, 2], [14, 75, 2]], [[0, 74, 4], [4, 70, 4], [8, 75, 8, 'w']],
    [[0, 77, 3], [3, 74, 3], [6, 80, 6, 'g'], [12, 77, 4]], [[0, 79, 14, 'f']],
  ];
  const _saxRiff = (a, b, c, d, e) => [[0, a, 1], [1, b, 1], [3, c, 2, 'g'], [6, d, 1], [7, c, 1], [9, b, 2], [12, e, 3, 'g']];
  const SAX_B = [
    _saxRiff(72, 75, 79, 78, 70), _saxRiff(72, 75, 80, 79, 84), _saxRiff(72, 77, 80, 79, 74), _saxRiff(71, 74, 77, 76, 83),
    _saxRiff(72, 75, 79, 78, 87), _saxRiff(70, 75, 79, 82, 74), _saxRiff(74, 77, 80, 82, 72), Array.from({ length: 16 }, (_, i) => [i, 67 + i, 1, i > 11 ? 'g' : '']),
  ];
  const SAX_DIM = [0, 1, 3, 4, 6, 7, 9, 10];
  function _playSax({ s, step, pos, t, ch, act, boss, n, h, d }) {
    const D = s.dur, bar = Math.floor(step / BAR) % 32, r = ch[0], lounge = bar < 8, circus = bar >= 16 && bar < 20, stop = bar === 20 || bar === 21, rise = bar === 22 || bar === 23, up = bar >= 24;
    const sax = (m, len, st, vel = 1, at = 0) => _sax(s, 'sax', _hz(m), t + at, D * len, vel, st);
    const bell = (f, v) => { n('bell', 'square', f, 0.16, v, 0.001); n('bell', 'square', f * 1.48, 0.12, v * 0.7, 0.001); };
    if (pos === 0) s.pump.gain.setTargetAtTime(stop ? 0 : circus ? 0.35 : 1, t, stop ? 0.12 : 0.05);

    if (stop) {
      if (bar === 20 && pos === 0) { _sax(s, 'sax', _hz(84), t, D * 15, 1, 'w', _hz(43)); n('bass', 'sawtooth', r * 2, D * 8, 1, 0.01); }   // páska se zastaví
      if (bar === 21) { if (pos === 4) sax(41, 3, 'g', 1.3); if (pos === 9) sax(40, 4, 'g', 1.3); if (pos === 7 || pos === 14 || pos === 15) bell(540, 1); }
      return;
    }
    if (rise) {
      const i = (bar - 22) * 16 + pos;
      if (i === 0) _sax(s, 'sax', _hz(60), t, D * 31, 1, 'g', _hz(85));
      if (i % (i < 16 ? 4 : i < 24 ? 2 : 1) === 0) { h('snare', 0.1, 0.35 + i / 45); if (act('drums')) d(140 + i * 3, 60, 0.18, 0.4 + i / 64); }
      if (i % 2 === 0) n('bass', 'sawtooth', r, D * 1.5, 0.8, 0.008);
      return;
    }
    if (circus) {
      const i = step % 512 - 256, q = i % 7;     // sedmičky jedou přes takty, takže se doba pořád posouvá
      if (q === 0) { n('bass', 'sawtooth', r * (i % 14 ? 1.5 : 1), D * 1.6, 1, 0.006); if (act('drums')) d(140, 48, 0.24, 1); }
      if (q === 2 || q === 4) { if (act('keys')) ch.slice(1).forEach(f => n('keys', 'square', f * 2, D * 0.8, 1, 0.003)); if (act('snare')) h('snare', 0.07, 0.6); }
      if (q === 5 && act('bell')) bell(540, 0.9);
      if (q === 6 && act('bell')) bell(720, 0.7);
      const k = q + Math.floor(i / 7), m = 67 + SAX_DIM[k % 8] + 12 * Math.floor(k / 8);
      sax(m, 1.05, q === 0 ? 'g' : '', q === 0 ? 1 : 0.75);
      if (boss) _sax(s, 'scream', _hz(96 - k), t, D, 0.8, '');
      return;
    }

    // Bas: v baru klouže, v disku skáče po oktávách
    if (lounge) { if (pos === 0 || pos === 6 || pos === 11) n('bass', 'triangle', pos === 11 ? r * 1.5 : r, D * (pos ? 4 : 5.5), pos ? 1.1 : 1.5, 0.03); }
    else if (pos % 2 === 0) n('bass', 'sawtooth', pos % 4 === 2 ? r * 2 : r, D * 1.5, pos % 4 === 2 ? 1 : 0.8, 0.006);

    if (act('drums')) {
      if (lounge ? pos === 0 || pos === 7 || pos === 10 : pos % 4 === 0) d(140, 44, 0.32, pos && lounge ? 0.7 : 1);
      if (!lounge && bar % 4 === 3 && pos > 11) d([250, 210, 170, 130][pos - 12], 60, 0.24, 0.8);
    }
    if (act('snare') && (lounge ? pos === 8 : pos === 4 || pos === 12)) { h('snare', lounge ? 0.42 : 0.2, 1); n('snare', 'triangle', 195, 0.16, 0.8, 0.002); }
    if (act('tick') && (lounge ? pos % 2 === 0 : pos % 4 === 2 || boss)) h('tick', !lounge && pos % 4 === 2 ? 0.11 : 0.03, pos % 4 === 2 ? 1 : 0.5);
    if (act('keys') && (lounge ? pos === 3 || pos === 10 : pos === 2 || pos === 5 || pos === 10 || pos === 13)) ch.slice(1).forEach(f => n('keys', 'sawtooth', f * 2, D * (lounge ? 3 : 1.1), 0.8, 0.005));
    if (act('bell') && !lounge && (pos === 3 || pos === 6 || pos === 11)) bell(540, 0.45);

    const line = (lounge ? SAX_A[bar] : up ? SAX_A[bar - 24] : SAX_B[bar - 8]).find(x => x[0] === pos);
    if (line) {
      const m = line[1] + (up ? 1 : 0);
      sax(m, line[2], line[3]);
      if (up) {     // druhý hlas: nejbližší tón akordu aspoň o tercii níž
        let best = 0; ch.slice(1).forEach(f => { let x = 69 + 12 * Math.log2(f / 440); while (x + 12 <= m - 3) x += 12; if (x <= m - 3 && x > best) best = x; });
        if (best) sax(best, line[2], line[3], 0.6);
      }
      if (lounge && line[2] > 4) sax(m, line[2] * 0.6, '', 0.22, D * 3);     // ozvěna
    }
    // Barytonové troubení odpovídá melodii
    if (!lounge && (pos === 5 || pos === 11 || (bar % 2 && pos === 15))) _sax(s, 'sax', r * (pos === 11 ? 3 : 2), t, D * 1.3, 0.75, 'g');
    if (boss && act('scream') && bar % 2 && pos % 2 === 0) _sax(s, 'scream', ch[1 + (pos >> 1) % 3] * 4, t, D * 1.2, 1, 'g');
  }

  // ── OPILÁ POLKA: 32 taktů. Pořád zrychluje, v půlce zakopne, vzpamatuje se a uteče o tón výš ──
  const POLKA = [
    [[0, 74, 2], [2, 75, 2], [4, 78, 2], [6, 75, 1], [7, 74, 1], [8, 72, 2], [10, 74, 2], [12, 69, 4]],
    [[0, 74, 1], [1, 75, 1], [2, 78, 1], [3, 79, 1], [4, 81, 2], [6, 79, 2], [8, 78, 2], [10, 75, 2], [12, 74, 4]],
    [[0, 79, 3], [3, 78, 1], [4, 79, 2], [6, 82, 2], [8, 81, 2], [10, 79, 2], [12, 78, 2], [14, 75, 2]],
    [[0, 74, 2], [2, 78, 2], [4, 75, 1], [5, 78, 1], [6, 75, 1], [7, 74, 1], [8, 72, 2], [10, 70, 2], [12, 69, 4]],
    [[0, 70, 2], [2, 74, 2], [4, 79, 2], [6, 82, 2], [8, 86, 4], [12, 84, 2], [14, 82, 2]],
    [[0, 81, 1], [1, 82, 1], [2, 81, 1], [3, 79, 1], [4, 78, 2], [6, 81, 2], [8, 78, 1], [9, 79, 1], [10, 78, 1], [11, 75, 1], [12, 74, 4]],
    [[0, 75, 2], [2, 79, 2], [4, 84, 2], [6, 82, 2], [8, 79, 2], [10, 75, 2], [12, 72, 2], [14, 75, 2]],
    [[0, 74, 1], [1, 75, 1], [2, 74, 1], [3, 72, 1], [4, 74, 2], [6, 66, 2], [8, 74, 2], [12, 74, 2]],
  ];
  function _playPolka({ s, step, pos, t, ch, act, boss, n, h, d }) {
    const bar = Math.floor(step / BAR) % 32, drunk = bar >= 16 && bar < 20, up = bar >= 24;
    if (pos === 0) s.dur *= bar < 16 ? 1.05 - 0.024 * bar : drunk ? 1.7 : bar < 24 ? 1.3 - 0.16 * (bar - 20) : 0.68;
    const D = s.dur, r = ch[0], sway = drunk ? Math.pow(2, 0.5 * Math.sin(step * 0.9) / 12) : 1;
    // Um-pa um-pa, opilý hráč občas netrefí basový knoflík
    if (pos % 8 === 0) n('tuba', 'sawtooth', (pos ? r * 1.5 : r) * sway * (drunk && pos ? 1.06 : 1), D * 2.6, 1.2, 0.012);
    if (pos % 8 === 4 || (!drunk && pos % 4 === 2 && bar > 7)) ch.slice(1).forEach(f => { n('pah', 'sawtooth', f * 2 * sway, D * 1.2, 1, 0.004); n('pah', 'square', f * 2.01 * sway, D * 1.2, 0.5, 0.004); });
    if (act('drums') && pos % 8 === 0) d(135, 46, 0.24, drunk ? 0.6 : 1);
    if (act('snare')) { if (pos % 8 === 4) h('snare', 0.13, 1); if ((boss || up) && (pos === 7 || pos === 15)) h('snare', 0.07, 0.5); if (bar === 23) h('snare', 0.06, 0.3 + pos / 20); }
    if (act('tick') && !drunk && pos % 2 === 0) h('tick', 0.03, pos % 4 === 2 ? 1 : 0.5);
    if (act('voice')) {
      if (!drunk && bar % 4 === 3 && pos === 12) [98, 131, 165].forEach((f, i) => _sing(s, 'voice', f * 1.5, t, 0.2, 0.55 - i * 0.1, 'e', 'f'));     // HEJ!
      if (drunk && (pos === 6 || pos === 14)) _sing(s, 'voice', 190, t, 0.12, 0.8, 'i', 'h');           // škyt
    }
    const x = POLKA[bar % 8].find(q => q[0] === pos);
    if (!x) return;
    const f = _hz(x[1] + (up ? 2 : 0)) * sway, L = D * x[2] * (drunk ? 1.25 : 0.92);
    [1, 1.008, 0.993].forEach((k, i) => n('acc', i ? 'sawtooth' : 'square', f * k, L + 0.12, i ? 0.75 : 0.9, 0.014)); n('acc', 'sawtooth', f / 2, L + 0.1, 0.5, 0.014);
    if (bar > 7 && !drunk) { const g = ch.slice(1).map(q => { while (q * 2 < f * 0.9) q *= 2; return q; }).filter(q => q < f * 0.9).sort((a, b) => b - a)[0]; if (g) n('acc', 'sawtooth', g, L + 0.1, 0.8, 0.014); }
    if (act('xylo') && (up || bar % 16 > 7) && !drunk) { n('xylo', 'sine', f * 2, 0.16, 1, 0.001); n('xylo', 'sine', f * 5.9, 0.05, 0.4, 0.001); }
  }

  // ── JÓDLOVACÍ RAVE: 32 taktů. 0–7 louka, 8–15 rave, 16–19 ozvěny v horách, 20–23 koza, 24–31 rave o půltón výš ──
  const YODEL = [     // [krok, nota, délka, samohláska]: skoky mezi hrudním hlasem a fistulí
    [[0, 67, 2, 'o'], [2, 64, 2, 'o'], [4, 76, 3, 'i'], [7, 67, 1, 'a'], [8, 72, 2, 'o'], [10, 79, 4, 'i'], [14, 67, 2, 'o']],
    [[0, 76, 3, 'i'], [3, 67, 2, 'a'], [5, 74, 3, 'e'], [8, 64, 2, 'o'], [10, 72, 6, 'i']],
    [[0, 65, 2, 'o'], [2, 69, 2, 'a'], [4, 77, 3, 'i'], [7, 69, 1, 'a'], [8, 81, 4, 'i'], [12, 72, 2, 'o'], [14, 77, 2, 'e']],
    [[0, 79, 4, 'i'], [4, 67, 2, 'o'], [6, 76, 4, 'i'], [10, 64, 2, 'a'], [12, 72, 4, 'e']],
    [[0, 62, 2, 'o'], [2, 67, 2, 'a'], [4, 74, 2, 'i'], [6, 67, 2, 'a'], [8, 79, 3, 'i'], [11, 71, 1, 'o'], [12, 74, 4, 'i']],
    [[0, 77, 2, 'i'], [2, 65, 2, 'o'], [4, 74, 2, 'i'], [6, 62, 2, 'o'], [8, 71, 2, 'e'], [10, 79, 6, 'i']],
    [[0, 64, 1, 'o'], [1, 76, 1, 'i'], [2, 64, 1, 'o'], [3, 76, 1, 'i'], [4, 67, 1, 'o'], [5, 79, 1, 'i'], [6, 67, 1, 'o'], [7, 79, 1, 'i'], [8, 84, 6, 'i'], [14, 72, 2, 'o']],
    [[0, 83, 3, 'i'], [3, 71, 2, 'o'], [5, 79, 3, 'i'], [8, 67, 2, 'a'], [10, 74, 6, 'e']],
  ];
  function _playYodel({ s, step, pos, t, ch, act, boss, n, h, d }) {
    const D = s.dur, bar = Math.floor(step / BAR) % 32, r = ch[0], k = bar >> 3, calm = k === 0, echo = bar >= 16 && bar < 20, goat = bar >= 20 && bar < 24, rave = k === 1 || k === 3, tr = k === 3 ? 1 : 0;
    const sing = (m, len, v, vel = 1, at = 0) => _sing(s, 'voice', _hz(m), t + at, D * len, vel, v, m > 71 ? 'w' : '');
    const bell = v => { n('bell', 'square', 812, 0.3, v, 0.001); n('bell', 'square', 1190, 0.22, v * 0.7, 0.001); };
    if (pos === 0) s.pump.gain.setTargetAtTime(echo ? 0.4 : 1, t, 0.05);

    if (calm) {          // louka: um-pa a kravský zvonec
      if (pos % 8 === 0) n('bass', 'triangle', pos ? r * 1.5 : r, D * 3, 1.6, 0.01);
      if (act('stab') && pos % 8 === 4) ch.slice(1).forEach(f => n('stab', 'sawtooth', f * 2, D * 1.4, 0.9, 0.005));
      if (act('bell') && (pos === 6 || pos === 13)) bell(0.5);
      if (act('drums') && bar > 3 && pos % 8 === 0) d(120, 45, 0.25, 0.7);
    }
    if (rave) {          // poskakovací bas mimo dobu, kopák na každou
      if (pos % 4 === 2) { n('bass', 'square', r * 2, D * 1.6, 1.1, 0.003); n('bass', 'sine', r * 4, 0.07, 1.6, 0.001); }
      if (pos % 4 === 3 && bar % 2) n('bass', 'square', r * 3, D * 0.8, 0.7, 0.003);
      if (act('drums')) { if (pos % 4 === 0) d(170, 45, 0.27, 1); if (bar % 4 === 3 && pos === 14) d(170, 45, 0.2, 0.8); }
      if (act('snare') && (pos === 4 || pos === 12)) h('snare', 0.17, 1);
      if (act('stab') && (pos === 2 || pos === 5 || pos === 8 || pos === 10 || pos === 14)) ch.slice(1).forEach(f => { n('stab', 'sawtooth', f * 2, D * 1.1, 0.9, 0.004); n('stab', 'sawtooth', f * 2.015, D * 1.1, 0.7, 0.004); });
      if (act('bell') && pos === 6) bell(0.5);
    }
    if (act('tick') && !echo && (pos % 4 === 2 || (boss && rave))) h('tick', pos % 4 === 2 ? 0.09 : 0.03, calm ? 0.5 : 1);

    if (goat) {          // koza sólo, pod ní se to rozjíždí
      const i = (bar - 20) * 16 + pos;
      if (i === 4 || i === 20 || i === 32 || i === 40) _sing(s, 'voice', [0, 330, 370, 440, 494, 520][i / 8 + 1 | 0] || 350, t, i > 30 ? 0.42 : 0.8, 2, i > 30 ? 'e' : 'a', 'b');
      if (i >= 48) _sing(s, 'voice', 392 + (i - 48) * 16, t, D * 0.8, 1.7, i % 2 ? 'e' : 'a', 'b');
      if (i % (i < 32 ? 4 : i < 48 ? 2 : 1) === 0 && act('snare')) h('snare', 0.09, 0.3 + i / 80);
      if (i % 4 === 0 && act('drums')) d(120 + i * 2, 50, 0.22, 0.5 + i / 128);
      if (i % 2 === 0) n('bass', 'sawtooth', ch[0], D * 1.4, 0.7, 0.006);
      return;
    }
    const x = YODEL[bar % 8].find(q => q[0] === pos);
    if (echo) {          // jeden hlas a skály, které odpovídají čím dál falešněji
      if (pos === 0) n('bass', 'triangle', r, D * 14, 1, 0.1);
      if (x && bar % 2 === 0) { sing(x[1], x[2], x[3]); sing(x[1] - 0.25, x[2], x[3], 0.45, D * 16); sing(x[1] - 0.7, x[2], x[3], 0.25, D * 19); }
      return;
    }
    if (!x) return;
    sing(x[1] + tr, x[2], x[3]);
    if (rave && x[2] > 2) for (let i = 2; i < x[2]; i++) sing(x[1] + tr, 0.6, x[3], 0.6, D * i);     // rozsekané opakování
    if (k === 3) sing(x[1] + tr - (x[1] % 12 === 4 || x[1] % 12 === 9 || x[1] % 12 === 11 ? 4 : 5), x[2], x[3], 0.55);
  }

  // ── HYPERSKOK: synthwave. Válející se oktávový bas, kopák na každou dobu, velký virbl, melodie v tunelu ──
  const WARP_LEAD = (() => {
    const m = {}, put = (bar, l) => l.forEach(([p, n, d]) => { m[bar * 16 + p] = [_hz(n), d]; });
    put(0, [[0, 76, 6], [6, 72, 6], [12, 74, 4]]); put(1, [[0, 76, 6], [6, 77, 6], [12, 76, 4]]); put(2, [[0, 79, 6], [6, 76, 6], [12, 72, 4]]); put(3, [[0, 74, 10], [10, 71, 6]]);
    put(4, [[0, 76, 6], [6, 81, 6], [12, 79, 4]]); put(5, [[0, 77, 6], [6, 76, 6], [12, 72, 4]]); put(6, [[0, 79, 6], [6, 84, 6], [12, 83, 4]]); put(7, [[0, 83, 6], [6, 79, 10]]);
    return m;
  })();
  function _playWarp({ s, step, pos, t, bar, ch, act, n, h, d }) {
    const D = s.dur, r = ch[0], k = s.lvl, side = [0.45, 0.8, 1, 0.9][pos % 4], F = s.layers;
    // Filtry se s blížícím se skokem otevírají
    s.padOut.frequency.setTargetAtTime(420 + 2600 * k * k, t, 0.12); F.bass.node.frequency.setTargetAtTime(170 + 780 * k, t, 0.05); F.arp.node.frequency.setTargetAtTime(700 + 3300 * k, t, 0.1);
    if (act('drums') && pos % 4 === 0) s.pump.gain.setTargetAtTime(0.3, t, 0.01);   // akordy uhýbají kopáku
    if (pos % 4 === 1) s.pump.gain.setTargetAtTime(1, t, 0.09);
    if (s.crash) { s.crash = false; F.rise.node.frequency.setTargetAtTime(5200, t, 0.01); h('rise', 2.6, 1.6); F.rise.node.frequency.setTargetAtTime(900, t + 0.2, 0.7); d(150, 30, 1.1, 1); }
    else if (k > 0.4 && k < 0.9 && pos % 8 === 0) { F.rise.node.frequency.setTargetAtTime(500 + 4200 * (k - 0.4), t, 0.3); h('rise', D * 9, (k - 0.4) * 1.3); }
    if (k > 0.35 || pos % 2 === 0) { const f = pos % 4 === 2 || pos === 15 ? r * 2 : r; n('bass', 'sawtooth', f, D * 1.25, side, 0.004); n('bass', 'square', f * 1.005, D * 1.1, side * 0.45, 0.004); }
    if (act('arp')) { const f = ch[1 + [0, 1, 2, 3, 2, 1, 3, 2][step % 8]] * (pos > 7 ? 2 : 1); n('arp', 'square', f * 2, D * 1.5, pos % 4 === 0 ? 1 : 0.6, 0.004); n('arp', 'square', f * 2, D * 1.3, 0.28, 0.004, D * 3); }
    if (act('drums')) {
      if (pos % 4 === 0) d(165, 45, 0.3, 1);
      if (bar % 4 === 3 && pos >= 10 && act('snare')) d([230, 210, 185, 160, 135, 115][pos - 10], 62, 0.3, 0.75);   // přechod po tomech
    }
    if (act('snare') && (pos === 4 || pos === 12)) { h('snare', 0.34, 1); n('snare', 'triangle', 205, 0.18, 0.9, 0.002); }
    if (act('tick')) h('tick', pos % 4 === 2 ? 0.12 : 0.03, pos % 4 === 2 ? 1 : 0.45);
    if (act('stab') && (pos === 0 || pos === 3 || pos === 6)) ch.slice(1).forEach(f => { n('stab', 'sawtooth', f * 2, D * 2, 0.7, 0.006); n('stab', 'sawtooth', f * 2.012, D * 2, 0.6, 0.006); });
    const m = WARP_LEAD[step % 128];
    if (m && act('lead')) { [1, 1.006, 0.994].forEach((q, i) => n('lead', 'sawtooth', m[0] * q, D * m[1] * 1.15, i ? 0.5 : 0.75, 0.015)); n('lead', 'square', m[0] / 2, D * m[1], 0.3, 0.02); n('lead', 'sawtooth', m[0], D * m[1], 0.28, 0.02, D * 3); n('lead', 'sawtooth', m[0], D * m[1], 0.14, 0.02, D * 6); }
  }

  function _env(p, t, a, peak, dur) {
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(peak, t + a);
    p.exponentialRampToValueAtTime(Math.max(peak * 0.001, 1e-5), t + dur);
  }

  function _note(s, layer, type, f, t, dur, vel, att) {
    const o = ctx.createOscillator(), g = _gain(0);
    o.type = type; o.frequency.value = f;
    _env(g.gain, t, att, vel, dur);
    o.connect(g); g.connect(s.layers[layer].g);
    o.start(t); o.stop(t + dur + 0.01);
    _own(s, o, [g]);
  }

  // Saxofon: najede do tónu zespodu, po chvíli se rozvibruje. to = kam výška doklouže
  function _sax(s, layer, f, t, dur, vel, st, to) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = _gain(0), lp = _filter('lowpass', 900, 1.1), g = _gain(0), br = ctx.createBufferSource(), bg = _gain(0.05);
    const end = t + dur + 0.07, short = dur < 0.2, src = [o, o2, lfo, br];
    [o, o2].forEach((x, i) => {
      x.setPeriodicWave(saxWave); x.detune.value = i ? 7 : -4;
      const p = x.frequency;
      p.setValueAtTime(f * (short ? 0.97 : 0.89), t); p.exponentialRampToValueAtTime(f, t + (short ? 0.025 : 0.075));
      if (to) p.exponentialRampToValueAtTime(to, t + dur);
      else if (st === 'f') { p.setValueAtTime(f, t + dur * 0.55); p.exponentialRampToValueAtTime(f * 0.5, t + dur); }
      lg.connect(x.detune); x.connect(lp);
    });
    lfo.frequency.value = 5.4; lg.gain.setValueAtTime(0, t);
    if (!short) lg.gain.linearRampToValueAtTime(st === 'w' || st === 'f' ? 38 : 16, t + Math.min(dur, 0.45));
    br.buffer = noise.white; br.loop = true; br.connect(bg); bg.connect(lp);
    const top = _clamp(f * 5, 1500, 5000);
    lp.frequency.setValueAtTime(700, t); lp.frequency.linearRampToValueAtTime(top * 1.25, t + 0.04); lp.frequency.setTargetAtTime(top * 0.8, t + 0.05, 0.12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.018); g.gain.setTargetAtTime(vel * 0.78, t + 0.03, 0.08);
    g.gain.setValueAtTime(vel * 0.78, t + Math.max(0.05, dur * 0.92)); g.gain.linearRampToValueAtTime(0, end);
    const nodes = [o2, lfo, lg, br, bg, lp, g];
    if (st === 'g') {     // vrčení: rychlé chvění hlasitosti
      const gr = ctx.createOscillator(), gg = _gain(0.38), am = _gain(1);
      gr.type = 'sawtooth'; gr.frequency.value = 31; gr.connect(gg); gg.connect(am.gain);
      lp.connect(am); am.connect(g); src.push(gr); nodes.push(gr, gg, am);
    } else lp.connect(g);
    g.connect(s.layers[layer].g);
    src.forEach(x => { x.start(t); x.stop(end + 0.02); _own(s, x, x === o ? nodes : []); });
  }

  // Zpívaný hlas: pila přes dvě rezonance samohlásky. st: w = vibrato, f = zvolání dolů, h = škyt nahoru, b = mečení
  const VOWEL = { a: [780, 1250], e: [480, 1950], i: [330, 2350], o: [470, 850] };
  function _sing(s, layer, f, t, dur, vel, vowel, st) {
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = _gain(0), g = _gain(0), V = VOWEL[vowel], end = t + dur + 0.05, goat = st === 'b';
    const fs = V.map((x, i) => _filter('bandpass', Math.max(x, f * (i ? 2 : 1)), i ? 7 : 4)), fg = [_gain(1), _gain(0.8)], low = _filter('lowpass', 700, 0.5), wg = _gain(0.22);
    o.type = 'sawtooth'; const p = o.frequency;
    p.setValueAtTime(f * (st === 'f' ? 1.25 : 0.9), t); p.exponentialRampToValueAtTime(f, t + 0.035);
    if (st === 'f' || goat) p.exponentialRampToValueAtTime(f * 0.72, t + dur); else if (st === 'h') p.exponentialRampToValueAtTime(f * 2.4, t + dur);
    lfo.type = goat ? 'square' : 'sine'; lfo.frequency.value = goat ? 13 : 6; lg.gain.setValueAtTime(goat ? 110 : 0, t);
    if (st === 'w') lg.gain.linearRampToValueAtTime(34, t + Math.min(dur, 0.35));
    lfo.connect(lg); lg.connect(o.detune);
    fs.forEach((q, i) => { o.connect(q); q.connect(fg[i]); fg[i].connect(g); }); o.connect(low); low.connect(wg); wg.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.015); g.gain.setValueAtTime(vel, t + Math.max(0.02, dur * 0.8)); g.gain.linearRampToValueAtTime(0, end);
    g.connect(s.layers[layer].g);
    [o, lfo].forEach(x => { x.start(t); x.stop(end + 0.02); _own(s, x, x === o ? [lg, g, low, wg, ...fs, ...fg] : []); });
  }

  function _hiss(s, layer, t, dur, vel) {
    const n = ctx.createBufferSource(), g = _gain(0);
    n.buffer = noise.white; n.loop = true;
    _env(g.gain, t, 0.002, vel, dur);
    n.connect(g); g.connect(s.layers[layer].g);
    n.start(t, Math.random() * 1.9); n.stop(t + dur + 0.01);
    _own(s, n, [g]);
  }

  function _drum(s, t, f0, f1, dur, vel) {
    const o = ctx.createOscillator(), g = _gain(0);
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.5);
    _env(g.gain, t, 0.004, vel, dur);
    o.connect(g); g.connect(s.layers.drums.g);
    o.start(t); o.stop(t + dur + 0.01);
    _own(s, o, [g]);
    _hiss(s, 'drums', t, 0.03, vel * 0.12);       // úder paličky
  }

  // Srdce jde mimo lowpass i duck, ale umlčí se spolu s hudbou
  function _heart(s, t, vel) {
    const o = ctx.createOscillator(), g = _gain(0);
    o.type = 'triangle';
    o.frequency.setValueAtTime(78, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    _env(g.gain, t, 0.012, 0.8 * vel, 0.26);
    o.connect(g); g.connect(musicBus);
    o.start(t); o.stop(t + 0.3);
    _own(s, o, [g]);
  }

  function setIntensity(level) {
    // 0 = calm, 1 = boss; mění jen hudbu, hlasitost efektů zůstává
    level = +level;
    if (!ctx || !(level === level)) return;
    intensity = _clamp(level, 0, 1);
  }

  // Poslední život: hudba jako pod vodou + tlukot srdce
  function setDanger(on) {
    on = !!on;
    if (!ctx || on === danger) return;
    danger = on;
    _lowpass();
  }
  function _lowpass() {
    if (!ctx) return; const on = danger && warpBack === null;
    dangerLP.frequency.cancelScheduledValues(ctx.currentTime);
    dangerLP.frequency.setTargetAtTime(on ? 1500 : 18000, ctx.currentTime, on ? 0.35 : 0.6);
  }

  // Krátké ztlumení hudby pod velkou ránou
  function _duckMusic(depth, hold) {
    const t = ctx.currentTime, p = duck.gain;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(depth, t, 0.025);
    p.setTargetAtTime(1, t + hold, 0.4);
  }

  // ══ EFEKTY ════════════════════════════════════════════════════════════════
  // gap = nejmenší rozestup, max = kolik jich smí znít naráz, pri = důležitost
  const SFX = {
    shoot:      { fn: _sfxShoot,      gap: 0.025, max: 5, pri: 0 },
    hit:        { fn: _sfxHit,        gap: 0.045, max: 5, pri: 0 },
    crit:       { fn: _sfxCrit,       gap: 0.05,  max: 4, pri: 1 },
    gem:        { fn: _sfxGem,        gap: 0.045, max: 4, pri: 1 },
    explode:    { fn: _sfxExplode,    gap: 0.06,  max: 6, pri: 1 },
    explodeBig: { fn: _sfxExplode,    gap: 0.09,  max: 4, pri: 2 },
    bossHit:    { fn: _sfxBossHit,    gap: 0.05,  max: 4, pri: 1 },
    shieldHit:  { fn: _sfxShieldHit,  gap: 0.05,  max: 3, pri: 2 },
    shieldDown: { fn: _sfxShieldDown, gap: 0.05,  max: 2, pri: 2 },
    pickup:     { fn: _sfxPickup,     gap: 0.05,  max: 3, pri: 2 },
    emp:        { fn: _sfxEmp,        gap: 0.08,  max: 2, pri: 2 },
    round:      { fn: _sfxRound,      gap: 0.2,   max: 2, pri: 2 },
    upgrade:    { fn: _sfxUpgrade,    gap: 0.05,  max: 2, pri: 2 },
    rare:       { fn: _sfxRare,       gap: 0.05,  max: 2, pri: 2 },
    legendary:  { fn: _sfxLegendary,  gap: 0.05,  max: 2, pri: 2 },
    dash:       { fn: _sfxDash,       gap: 0.05,  max: 3, pri: 2 },
    blink:      { fn: _sfxBlink,      gap: 0.08,  max: 2, pri: 2 },
    jump:       { fn: _sfxJump,       gap: 0.5,   max: 1, pri: 3 },
    calm:       { fn: _sfxCalm,       gap: 0.5,   max: 1, pri: 3 },
    lock:       { fn: _sfxLock,       gap: 0.5,   max: 1, pri: 3 },
    count:      { fn: _sfxCount,      gap: 0.2,   max: 1, pri: 3 },
    spool:      { fn: _sfxSpool,      gap: 0.5,   max: 1, pri: 3 },
    horde:      { fn: _sfxHorde,      gap: 0.5,   max: 1, pri: 3 },
    charge:     { fn: _sfxCharge,     gap: 0.15,  max: 2, pri: 3 },
    beam:       { fn: _sfxBeam,       gap: 0.1,   max: 2, pri: 3 },
    bossIntro:  { fn: _sfxBossIntro,  gap: 0.5,   max: 1, pri: 3 },
    // Příchody bossů (jména na „in“ umlčí přeskočení)
    inRoar:     { fn: _sfxRoar,       gap: 0.5,   max: 1, pri: 3 },
    inBreath:   { fn: _sfxBreath,     gap: 0.5,   max: 1, pri: 3 },
    inRumble:   { fn: _sfxRumble,     gap: 0.5,   max: 1, pri: 3 },
    inCreak:    { fn: _sfxCreak,      gap: 0.5,   max: 1, pri: 3 },
    inInflate:  { fn: _sfxInflate,    gap: 0.5,   max: 1, pri: 3 },
    inPop:      { fn: _sfxPop,        gap: 0.5,   max: 1, pri: 3 },
    inSlash:    { fn: _sfxSlash,      gap: 0.5,   max: 1, pri: 3 },
    inTear:     { fn: _sfxTear,       gap: 0.5,   max: 1, pri: 3 },
    inSlam:     { fn: _sfxSlam,       gap: 0.5,   max: 1, pri: 3 },
    inSwallow:  { fn: _sfxSwallow,    gap: 0.5,   max: 1, pri: 3 },
    inChime:    { fn: _sfxChime,      gap: 0.5,   max: 1, pri: 3 },
    bossPhase:  { fn: _sfxBossPhase,  gap: 0.3,   max: 1, pri: 3 },
    bossDeath:  { fn: _sfxBossDeath,  gap: 0.5,   max: 1, pri: 3 },
    death:      { fn: _sfxDeath,      gap: 0.3,   max: 1, pri: 3 },
  };
  const MAX_VOICES = 24;
  const voices = [];                 // seřazené od nejstaršího
  const _lastPlay = {};

  function sfx(type, opts) {
    // Během pauzy se nic neřadí do fronty — po návratu by to bouchlo naráz
    if (!ctx || !sfxEnabled || paused) return;
    const size = _clamp(+opts?.size || 30, 8, 120);
    if (type === 'explode' && size >= 50) type = 'explodeBig';
    if (!Object.prototype.hasOwnProperty.call(SFX, type)) return;
    const def = SFX[type];
    const now = ctx.currentTime;
    if (_lastPlay[type] !== undefined && now - _lastPlay[type] < def.gap) return;

    // Limit hlasů: nejdřív podle druhu, pak celkově
    let same = 0, oldest = null;
    for (const v of voices) if (v.type === type) { same++; oldest = oldest || v; }
    if (same >= def.max) {
      if (def.pri === 0) return;
      _kill(oldest);
    } else if (voices.length >= MAX_VOICES) {
      let victim = null;
      for (const v of voices) if (v.pri <= def.pri && (!victim || v.pri < victim.pri)) victim = v;
      if (!victim || (def.pri === 0)) return;
      _kill(victim);
    }
    _lastPlay[type] = now;

    try {
      const v = _voice(type, def.pri, opts);
      def.fn(v, now, size);
    } catch (e) { console.warn('sfx', type, e); }
  }

  function _voice(type, pri, opts) {
    // čím hustší scéna, tím tišší drobné zvuky
    const dense = pri >= 3 ? 1 : 1 / (1 + voices.length * 0.035);
    const v = { type, pri, out: _gain(dense), nodes: [], src: new Set() };
    const x = +opts?.x;
    if (opts && opts.x != null && x === x && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = _clamp(x / (window.innerWidth || 1) * 2 - 1, -1, 1) * 0.6;
      v.out.gain.value = dense * 1.35;            // panner ubere ve středu 3 dB
      v.out.connect(p); p.connect(sfxBus);
      v.nodes.push(p); v.tail = p;
    } else { v.out.connect(sfxBus); v.tail = v.out; }
    v.nodes.push(v.out);
    voices.push(v);
    return v;
  }

  function _verb(v, amount) {
    const g = _gain(amount);
    v.tail.connect(g); g.connect(sfxVerb);
    v.nodes.push(g);
  }

  function _drop(v) {
    const i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
  }

  function _kill(v) {
    _drop(v);
    const t = ctx.currentTime;
    v.out.gain.setTargetAtTime(0, t, 0.008);
    for (const s of v.src) { try { s.stop(t + 0.06); } catch (e) {} }
  }

  function _track(v, src) {
    v.src.add(src);
    src.onended = () => {
      v.src.delete(src);
      if (v.src.size) return;
      _drop(v);
      for (const n of v.nodes) { try { n.disconnect(); } catch (e) {} }
      v.nodes.length = 0;
    };
    v.nodes.push(src);
  }

  // Volitelný filtr s přejezdem: { type, f0, f1, q, sweep }
  function _chain(v, src, g, t, dur, flt) {
    if (flt) {
      const f = _filter(flt.type || 'lowpass', flt.f0, flt.q);
      if (flt.f1) {
        f.frequency.setValueAtTime(flt.f0, t);
        f.frequency.exponentialRampToValueAtTime(flt.f1, t + (flt.sweep || dur));
      }
      src.connect(f); f.connect(g); v.nodes.push(f);
    } else src.connect(g);
    g.connect(v.out); v.nodes.push(g);
  }

  // Tón s přejezdem výšky f0 → f1
  function _tone(v, type, f0, f1, t, dur, peak, att, flt) {
    const o = ctx.createOscillator(), g = _gain(0);
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.85);
    _env(g.gain, t, att || 0.004, peak, dur);
    _chain(v, o, g, t, dur, flt);
    _track(v, o);
    o.start(t); o.stop(t + dur + 0.02);
    return o;
  }

  function _burst(v, kind, t, dur, peak, att, flt) {
    const n = ctx.createBufferSource(), g = _gain(0);
    n.buffer = noise[kind]; n.loop = true;
    n.playbackRate.value = _rnd(0.88, 1.12);
    _env(g.gain, t, att || 0.003, peak, dur);
    _chain(v, n, g, t, dur, flt);
    _track(v, n);
    n.start(t, Math.random() * 1.9); n.stop(t + dur + 0.02);
    return n;
  }

  // Obálka „narůstá a utne se“ pro nabíjení a nástupy
  function _swell(v, src, t, rise, dur, peak, flt) {
    const g = _gain(0);
    g.gain.setValueAtTime(0.0005, t);
    g.gain.exponentialRampToValueAtTime(peak, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    _chain(v, src, g, t, dur, flt);
    _track(v, src);
    if (src.buffer) { src.loop = true; src.start(t, Math.random()); } else src.start(t);
    src.stop(t + dur + 0.02);
    return g;
  }

  // ── STŘELBA A ZÁSAHY ──────────────────────────────────────────────────────
  // Hraje mnohokrát za sekundu: tiché, tmavé, pokaždé trochu jiné
  function _sfxShoot(v, t) {
    const k = _rnd(0.93, 1.07);
    _tone(v, 'triangle', 460 * k, 150 * k, t, 0.085, 0.085, 0.003);
    _burst(v, 'white', t, 0.03, 0.035, 0.002, { type: 'bandpass', f0: 1700 * k, q: 0.8 });
  }

  function _sfxHit(v, t) {
    const k = _rnd(0.92, 1.1);
    _tone(v, 'sine', 210 * k, 68, t, 0.17, 0.22);
    _burst(v, 'white', t, 0.06, 0.13, 0.002, { type: 'bandpass', f0: 950 * k, f1: 380, q: 0.9 });
  }

  // Kritický zásah — kov: neharmonické alikvoty + spodní rána
  function _sfxCrit(v, t) {
    const k = _rnd(0.96, 1.05);
    _tone(v, 'triangle', 1180 * k, 1120 * k, t, 0.20, 0.085, 0.002);
    _tone(v, 'sine',     1870 * k, 1790 * k, t, 0.13, 0.055, 0.002);
    _tone(v, 'sine', 150, 52, t, 0.16, 0.26);
    _burst(v, 'white', t, 0.04, 0.10, 0.001, { type: 'bandpass', f0: 2600, q: 0.8 });
  }

  function _sfxBossHit(v, t) {
    const k = _rnd(0.93, 1.07);
    _tone(v, 'triangle', 150 * k, 42, t, 0.24, 0.42, 0.003, { f0: 320 });
    _tone(v, 'square', 233 * k, 226 * k, t, 0.16, 0.10, 0.002, { type: 'bandpass', f0: 700, f1: 420, q: 5 });
    _burst(v, 'white', t, 0.08, 0.17, 0.002, { f0: 2400, f1: 500 });
  }

  // ── VÝBUCHY ───────────────────────────────────────────────────────────────
  // s = 0 (malý) … 1 (obří)
  function _boom(v, t, s, vol) {
    const k = _rnd(0.88, 1.14), dur = (0.30 + 1.0 * s) * _rnd(0.92, 1.1);
    _tone(v, 'sine', (135 - 45 * s) * k, (46 - 20 * s) * k, t, dur * 0.9, (0.30 + 0.38 * s) * vol, 0.004);
    _burst(v, 'white', t, dur * 0.75, (0.26 + 0.12 * s) * vol, 0.004,
      { f0: (1500 + 1100 * s) * k, f1: 110, sweep: dur * 0.65 });
    if (s > 0.12) {
      _burst(v, 'brown', t, dur * 1.1, (0.2 + 0.35 * s) * vol, 0.01, { f0: 700, f1: 90 });
      _burst(v, 'crackle', t + 0.05 + 0.08 * s, dur * 1.25, (0.10 + 0.16 * s) * vol, 0.03,
        { type: 'bandpass', f0: 2600 * k, f1: 900, q: 0.6 });
    }
  }

  function _sfxExplode(v, t, size) {
    const s = _clamp((size - 16) / 74, 0, 1);
    _boom(v, t, s, 1);
    if (s > 0.4) {
      _verb(v, 0.25 * s);
      _duckMusic(1 - 0.45 * s, 0.12 + 0.25 * s);
    }
  }

  // Smrt hráče: rána, propad do hloubky a rozpadlý akord
  function _sfxDeath(v, t) {
    _verb(v, 0.4);
    _duckMusic(0.35, 0.8);
    _tone(v, 'sine', 125, 27, t, 1.7, 0.7, 0.005);
    _burst(v, 'white', t, 0.9, 0.36, 0.004, { f0: 2600, f1: 90 });
    _burst(v, 'brown', t, 1.6, 0.5, 0.01, { f0: 600, f1: 70 });
    _burst(v, 'crackle', t + 0.15, 1.5, 0.2, 0.05, { type: 'bandpass', f0: 2400, f1: 700, q: 0.6 });
    [220, 261.63, 329.63].forEach((f, i) =>
      _tone(v, 'sawtooth', f * 1.003, f * 0.47, t + 0.04 * i, 1.5, 0.075, 0.03, { f0: 1500, f1: 160 }));
  }

  function _sfxEmp(v, t) {
    _verb(v, 0.25);
    _duckMusic(0.6, 0.25);
    _tone(v, 'sine', 95, 30, t, 0.7, 0.5, 0.005);
    _tone(v, 'sawtooth', 70, 1500, t, 0.42, 0.26, 0.01, { type: 'bandpass', f0: 260, f1: 2200, q: 1.4 });
    _burst(v, 'white', t + 0.03, 0.6, 0.24, 0.02, { type: 'bandpass', f0: 3400, f1: 260, q: 1.6 });
    _burst(v, 'crackle', t + 0.1, 0.6, 0.22, 0.02, { type: 'highpass', f0: 1800 });
  }

  // ── BOSS ──────────────────────────────────────────────────────────────────
  // Hluboký „braam“: žestě se otevírají, malá sekunda přidá hrozbu
  function _sfxBossIntro(v, t) {
    _verb(v, 0.45);
    _duckMusic(0.4, 1.2);
    [[55, 0.17], [55.5, 0.17], [82.41, 0.10], [110.4, 0.10], [58.27, 0.07]].forEach(([f, p]) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 0.94, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.7);
      o.frequency.exponentialRampToValueAtTime(f * 1.06, t + 1.6);
      const g = _gain(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(p * 0.7, t + 0.12);
      g.gain.linearRampToValueAtTime(p, t + 1.05);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.7);
      _chain(v, o, g, t, 1.7, { f0: 170, f1: 1500, sweep: 1.1, q: 1.4 });
      _track(v, o);
      o.start(t); o.stop(t + 1.72);
    });
    _tone(v, 'sine', 62, 41, t, 1.6, 0.42, 0.05);
    const n = ctx.createBufferSource(); n.buffer = noise.brown;
    _swell(v, n, t, 1.1, 1.65, 0.3, { f0: 200, f1: 900 });
  }

  // Prasknutí pancíře + řev (saw rozkmitaná nízkým oscilátorem)
  // ── PŘÍCHODY BOSSŮ ───────────────────────────────────────────────────
  // Řev: chraplavý hluboký hlas, který se zlomí dolů
  function _sfxRoar(v, t) {
    _verb(v, 0.5);
    const mod = ctx.createOscillator(), md = _gain(34);
    mod.type = 'sawtooth'; mod.frequency.setValueAtTime(41, t); mod.frequency.linearRampToValueAtTime(23, t + 1.5);
    mod.connect(md); _track(v, mod); v.nodes.push(md); mod.start(t); mod.stop(t + 1.75);
    [[1, 380, 210, 0.5], [1.49, 900, 380, 0.3], [2.02, 1700, 700, 0.12]].forEach(([m, f0, f1, p]) => {
      const o = _tone(v, 'sawtooth', 96 * m, 44 * m, t, 1.7, p, 0.16, { type: 'bandpass', f0, f1, q: 1.7 }); md.connect(o.frequency);
    });
    _tone(v, 'sine', 70, 33, t, 1.5, 0.5, 0.1);
    _burst(v, 'brown', t, 1.6, 0.55, 0.16, { f0: 1500, f1: 200 });
  }
  function _sfxBreath(v, t) {   // pilot v helmě se nadechne a vydechne
    _burst(v, 'white', t, 0.75, 0.085, 0.35, { type: 'bandpass', f0: 900, f1: 1700, q: 1.1 });
    _burst(v, 'white', t + 0.85, 0.7, 0.075, 0.12, { type: 'bandpass', f0: 1100, f1: 480, q: 1.1 });
    [0, 0.72].forEach(d => { _tone(v, 'sine', 62, 42, t + d, 0.16, 0.42, 0.008); _tone(v, 'sine', 54, 38, t + d + 0.2, 0.18, 0.3, 0.008); });
  }
  function _sfxRumble(v, t) {
    _verb(v, 0.4);
    [27.5, 41.2, 55.6].forEach((f, i) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.12, t + 2.6); _swell(v, o, t, 1.9, 3.3, [0.34, 0.2, 0.13][i], { f0: 120, f1: 420, sweep: 2, q: 1 }); });
    const n = ctx.createBufferSource(); n.buffer = noise.brown; _swell(v, n, t, 1.8, 3.3, 0.6, { f0: 140, f1: 380 });
  }
  function _sfxCreak(v, t) {   // napíná se kůže prostoru
    _verb(v, 0.5);
    [0, 0.42, 0.8, 1.12, 1.38].forEach((d, i) => _tone(v, 'sawtooth', 74 + i * 9, 118 + i * 17, t + d, 0.34, 0.16, 0.05, { type: 'bandpass', f0: 420 + i * 120, f1: 900 + i * 160, q: 7 }));
    const n = ctx.createBufferSource(); n.buffer = noise.brown; _swell(v, n, t, 1.6, 1.9, 0.5, { f0: 110, f1: 520 });
  }
  function _sfxInflate(v, t) {
    _verb(v, 0.35);
    const n = ctx.createBufferSource(); n.buffer = noise.white; _swell(v, n, t, 1.95, 2.1, 0.13, { type: 'bandpass', f0: 260, f1: 1500, q: 1.3 });
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(82, t); o.frequency.exponentialRampToValueAtTime(420, t + 2.05); _swell(v, o, t, 1.95, 2.1, 0.2, { f0: 300, f1: 1400 });
    [1.2, 1.5, 1.72, 1.9].forEach(d => _tone(v, 'sawtooth', 640, 980, t + d, 0.1, 0.06, 0.02, { type: 'bandpass', f0: 1500, q: 8 }));
  }
  function _sfxPop(v, t) {
    _verb(v, 0.6);
    _burst(v, 'white', t, 0.09, 0.8, 0.001, { type: 'highpass', f0: 700 });
    _boom(v, t, 0.9, 0.9);
    _burst(v, 'crackle', t + 0.05, 1.2, 0.16, 0.05, { type: 'bandpass', f0: 3200, f1: 900, q: 0.7 });
    [392, 587.3, 880].forEach((f, i) => _tone(v, 'sine', f, f * 0.98, t + 0.12 + i * 0.09, 1.5, 0.05, 0.2));
  }
  function _sfxSlash(v, t) {
    _verb(v, 0.55);
    _burst(v, 'white', t, 0.34, 0.5, 0.05, { type: 'bandpass', f0: 1400, f1: 7000, q: 1.6 });
    _tone(v, 'sawtooth', 2100, 5200, t, 0.3, 0.07, 0.03, { type: 'highpass', f0: 1800 });
    _tone(v, 'sine', 3300, 3180, t + 0.24, 1.1, 0.045, 0.01);
    _tone(v, 'sine', 95, 30, t + 0.3, 0.9, 0.55, 0.004);
  }
  function _sfxTear(v, t) {
    _verb(v, 0.4);
    _burst(v, 'crackle', t, 1.25, 0.5, 0.2, { type: 'bandpass', f0: 700, f1: 2600, q: 0.7 });
    _burst(v, 'brown', t, 1.4, 0.8, 0.3, { f0: 260, f1: 1100 });
    _tone(v, 'sawtooth', 46, 88, t, 1.2, 0.4, 0.3, { f0: 180, f1: 800 });
  }
  function _sfxSwallow(v, t) {   // vír vtahuje světlo: šum i tón padají dolů a sílí
    _verb(v, 0.45);
    const n = ctx.createBufferSource(); n.buffer = noise.white; _swell(v, n, t, 2.0, 2.25, 0.2, { type: 'bandpass', f0: 2600, f1: 190, q: 1.5 });
    [[640, 52, 0.12], [430, 38, 0.2]].forEach(([a, z, p]) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(z, t + 2.1); _swell(v, o, t, 1.95, 2.25, p, { f0: 1500, f1: 160 }); });
    _tone(v, 'sine', 90, 26, t + 1.6, 0.9, 0.6, 0.3);
  }
  function _sfxChime(v, t) {   // komory se rozsvěcují: skleněné tóny stoupají a zrychlují
    _verb(v, 0.7);
    [220, 261.6, 329.6, 392, 440, 523.3, 659.3, 784, 880, 1046.5].forEach((f, i) => { const d = 1.6 * Math.pow(i / 9, 0.75); _tone(v, 'sine', f, f * 0.997, t + d, 1.2, 0.075, 0.006); _tone(v, 'triangle', f * 2.01, f * 2, t + d, 0.5, 0.022, 0.004); });
    _tone(v, 'sine', 55, 62, t, 2, 0.35, 0.9);
  }
  function _sfxSlam(v, t) {   // úder při zastavení obrazu se jménem
    _verb(v, 0.55);
    _burst(v, 'white', t, 0.12, 0.55, 0.001, { type: 'highpass', f0: 1200 });
    _tone(v, 'sine', 120, 31, t, 0.9, 0.85, 0.003);
    [55, 82.4, 110.3, 164.8].forEach(f => _tone(v, 'sawtooth', f, f * 0.985, t, 1.3, 0.13, 0.006, { f0: 1900, f1: 260 }));
  }

  function _sfxBossPhase(v, t) {
    _verb(v, 0.35);
    _duckMusic(0.45, 0.6);
    _burst(v, 'white', t, 0.12, 0.5, 0.001, { type: 'highpass', f0: 900 });
    _tone(v, 'sine', 130, 34, t, 0.6, 0.5, 0.004);
    const mod = ctx.createOscillator(), md = _gain(26);
    mod.type = 'sawtooth';
    mod.frequency.setValueAtTime(34, t);
    mod.frequency.linearRampToValueAtTime(19, t + 1);
    mod.connect(md); _track(v, mod); v.nodes.push(md);
    mod.start(t); mod.stop(t + 1.05);
    [[1, 620, 300, 0.5], [1.51, 1250, 520, 0.3]].forEach(([m, f0, f1, p]) => {
      const o = _tone(v, 'sawtooth', 112 * m, 46 * m, t + 0.03, 1.0, p, 0.09, { type: 'bandpass', f0, f1, q: 2 });
      md.connect(o.frequency);
    });
    _burst(v, 'brown', t + 0.03, 0.95, 0.5, 0.08, { f0: 1100, f1: 220 });
  }

  // Řetěz výbuchů a závěrečná velká rána
  function _sfxBossDeath(v, t) {
    _verb(v, 0.4);
    _duckMusic(0.25, 1.9);
    [[0, 0.35, 0.8], [0.26, 0.2, 0.7], [0.47, 0.45, 0.8]].forEach(([d, s, vol]) => _boom(v, t + d, s, vol));
    const n = ctx.createBufferSource(); n.buffer = noise.white;      // nasátí před finálem
    _swell(v, n, t + 0.45, 0.42, 0.46, 0.22, { type: 'bandpass', f0: 400, f1: 3200, q: 1.2 });
    const T = t + 0.92;
    _boom(v, T, 1, 1.15);
    _tone(v, 'sine', 72, 22, T, 1.7, 0.6, 0.006);
    _burst(v, 'crackle', T + 0.2, 1.5, 0.22, 0.1, { type: 'bandpass', f0: 1900, f1: 600, q: 0.6 });
    [55, 82.41, 110].forEach(f =>
      _tone(v, 'sawtooth', f * 1.02, f * 0.6, T, 1.5, 0.12, 0.02, { f0: 1300, f1: 110 }));
  }

  // Varování před paprskem: stoupá, zrychleně tepe a utne se 1.0 s po zavolání
  function _sfxCharge(v, t) {
    const trem = _gain(0.7), lfo = ctx.createOscillator(), ld = _gain(0.3);
    lfo.frequency.setValueAtTime(6, t);
    lfo.frequency.exponentialRampToValueAtTime(26, t + 1);
    lfo.connect(ld); ld.connect(trem.gain);
    _track(v, lfo); v.nodes.push(ld, trem);
    lfo.start(t); lfo.stop(t + 1);
    trem.connect(v.out);
    const inner = { out: trem, nodes: v.nodes, src: v.src };   // vše přes tremolo
    const saw = (a, b, p) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(a, t);
      o.frequency.exponentialRampToValueAtTime(b, t + 0.97);
      const g = _gain(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(p * 0.35, t + 0.08);     // slyšet hned, je to varování
      g.gain.linearRampToValueAtTime(p, t + 0.94);
      g.gain.linearRampToValueAtTime(0, t + 1.0);
      _chain(inner, o, g, t, 1, { f0: 350, f1: 2400, q: 2 });
      _own2(v, o, t, 1.0);
    };
    saw(110, 440, 0.20);
    saw(165.6, 661, 0.12);
    const n = ctx.createBufferSource(); n.buffer = noise.white;
    _swell(v, n, t, 0.94, 0.99, 0.16, { type: 'bandpass', f0: 500, f1: 4200, q: 2 });
  }
  function _own2(v, o, t, dur) { _track(v, o); o.start(t); o.stop(t + dur); }

  function _sfxBeam(v, t) {
    _verb(v, 0.25);
    _duckMusic(0.55, 0.3);
    _tone(v, 'sine', 110, 34, t, 0.48, 0.6, 0.004);
    _tone(v, 'sawtooth', 196, 62, t, 0.42, 0.26, 0.004, { f0: 3600, f1: 260, q: 1.5 });
    _tone(v, 'sawtooth', 199.5, 60, t, 0.42, 0.26, 0.004, { f0: 3000, f1: 240, q: 1.5 });
    _burst(v, 'white', t, 0.36, 0.30, 0.003, { type: 'bandpass', f0: 2800, f1: 420, q: 0.8 });
  }

  // Dvojí zatroubení z dálky: horda je na cestě
  function _sfxHorde(v, t) {
    _verb(v, 0.5); _duckMusic(0.5, 1.2);
    [[0, 0.55], [0.7, 1.0]].forEach(([d, l]) => [98, 98.8, 147, 196].forEach((f, i) =>
      _tone(v, 'sawtooth', f * 0.97, f, t + d, l, [0.2, 0.2, 0.12, 0.07][i], 0.07, { f0: 420, f1: 1100, q: 1 })));
    _tone(v, 'sine', 60, 38, t, 1.4, 0.35, 0.03);
  }

  // Hyperskok: 1,3 s stoupá nabíjení, v bílém záblesku se utne a přijde rána
  function _sfxJump(v, t) {
    _verb(v, 0.5); _duckMusic(0.3, 4);
    const T = t + 1.35, n = ctx.createBufferSource(); n.buffer = noise.white; n.loop = true;
    _swell(v, n, t + 0.05, 1.22, 1.3, 0.3, { type: 'bandpass', f0: 260, f1: 4600, q: 1.1 });
    [55, 82.41, 110, 165].forEach((f, i) => _tone(v, 'sawtooth', f, f * 3, t, 1.32, [0.16, 0.12, 0.09, 0.05][i], 0.9, { f0: 240, f1: 3400, q: 1 }));
    _boom(v, T, 0.9, 1);
    _tone(v, 'sine', 120, 26, T, 1.6, 0.55, 0.006);
    _burst(v, 'white', T, 1.3, 0.2, 0.01, { type: 'bandpass', f0: 4200, f1: 300, q: 0.8 });
  }

  // Ticho po bossovi: hudba ustoupí a zůstane jen hluboký dech kabiny
  function _sfxCalm(v, t) {
    _verb(v, 0.6); _duckMusic(0.16, 13.5);
    [55, 82.41, 110.3].forEach((f, i) => _tone(v, 'sine', f, f, t, 7, [0.2, 0.1, 0.06][i], 2.2));
    _burst(v, 'white', t, 6, 0.035, 2.5, { type: 'lowpass', f0: 420, f1: 240 });
  }
  // Počítač zaměřil bod skoku: tři pípnutí a dosednutí
  function _sfxLock(v, t) {
    _verb(v, 0.35);
    [[0, 784], [0.16, 784], [0.32, 1174.7]].forEach(([d, f]) => { _tone(v, 'triangle', f, f, t + d, 0.22, 0.13, 0.004); _tone(v, 'sine', f * 2, f * 2, t + d, 0.12, 0.04, 0.004); });
    _tone(v, 'sine', 90, 60, t + 0.32, 0.7, 0.22, 0.01);
  }
  function _sfxCount(v, t) {
    _verb(v, 0.3);
    _tone(v, 'triangle', 587.3, 587.3, t, 0.3, 0.12, 0.004); _tone(v, 'sine', 73, 55, t, 0.5, 0.34, 0.006);
  }
  // Motor se roztáčí celý odpočet, 7 s
  function _sfxSpool(v, t) {
    _verb(v, 0.4);
    [41.2, 61.7, 82.4].forEach((f, i) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.6, t + 7); _swell(v, o, t, 6.9, 7.1, [0.16, 0.1, 0.07][i], { f0: 140, f1: 1500, q: 1 }); });
    const n = ctx.createBufferSource(); n.buffer = noise.white; _swell(v, n, t, 6.9, 7.1, 0.12, { type: 'bandpass', f0: 180, f1: 2200, q: 1.2 });
  }

  // Hlas palubního počítače: řeč prohlížeče, bez stahování. Když hlas není, zůstane text a pípání
  let _who = null; if ('speechSynthesis' in window) speechSynthesis.getVoices();   // seznam hlasů se načítá se zpožděním
  function _pickVoice() {
    const all = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang) && v.localService);   // jen hlas ze zařízení, nic se neposílá ven
    return all.find(v => /zira|samantha|hazel|female|aria|jenny/i.test(v.name)) || all[0] || null;
  }
  function say(text) {
    if (!ctx || !sfxEnabled || paused || !('speechSynthesis' in window)) return;
    try {
      _who = _who || _pickVoice(); if (!_who) return;
      const u = new SpeechSynthesisUtterance(text); u.voice = _who; u.lang = _who.lang; u.rate = 1.02; u.pitch = 0.75; u.volume = 0.9;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }
  // Konec odpočtu: umlčí hlas i rozběh motoru
  function hush() {
    try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) {}
    voices.filter(v => v.type === 'spool' || v.type === 'calm' || v.type.startsWith('in')).forEach(_kill);
  }

  function _sfxDash(v, t) {
    _burst(v, 'white', t, 0.24, 0.2, 0.01, { type: 'bandpass', f0: 2600, f1: 420, q: 1.4 });
    _tone(v, 'sine', 190, 55, t, 0.2, 0.26);
  }

  function _sfxBlink(v, t) {
    _verb(v, 0.35);
    [880, 1318.5, 1760, 2637].forEach((f, i) =>
      _tone(v, 'sine', f * 0.7, f, t + i * 0.035, 0.28, 0.085 - i * 0.012, 0.02));
    _burst(v, 'white', t, 0.36, 0.13, 0.12, { type: 'bandpass', f0: 700, f1: 5200, q: 2.5 });
    _tone(v, 'sine', 150, 60, t, 0.2, 0.2);
  }

  // ── ŠTÍT ──────────────────────────────────────────────────────────────────
  function _sfxShieldDown(v, t) {
    _verb(v, 0.2);
    _tone(v, 'sawtooth', 1200, 180, t, 0.55, 0.30, 0.004, { type: 'bandpass', f0: 700, q: 4 });
    _burst(v, 'crackle', t, 0.5, 0.25, 0.004, { type: 'highpass', f0: 2200 });
    _tone(v, 'sine', 120, 45, t, 0.3, 0.3);
  }

  function _sfxShieldHit(v, t) {
    _tone(v, 'sine', 420, 180, t, 0.22, 0.22);
    _tone(v, 'sine', 845, 370, t, 0.14, 0.06);
  }

  // ── ODMĚNY ────────────────────────────────────────────────────────────────
  // Krátké cinknutí; rychlý sběr po sobě stoupá po pentatonice
  let _gemStep = 0, _gemLast = 0;
  function _sfxGem(v, t) {
    _gemStep = t - _gemLast < 0.6 ? Math.min(_gemStep + 1, 9) : 0;
    _gemLast = t;
    const semis = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][_gemStep];
    _tone(v, 'triangle', 660 * Math.pow(2, semis / 12), 660 * Math.pow(2, semis / 12), t, 0.12, 0.09, 0.003);
  }

  function _arp(v, t, freqs, gap, dur, peak, att) {
    freqs.forEach((f, i) => _tone(v, 'sine', f, f, t + i * gap, dur, peak, att));
  }
  function _sfxPickup(v, t)  { _arp(v, t, [523, 659, 880], 0.07, 0.19, 0.12, 0.02); }
  function _sfxRound(v, t)   { _verb(v, 0.2); _arp(v, t, [330, 440, 550, 660, 880], 0.14, 0.5, 0.17, 0.05); }
  function _sfxUpgrade(v, t) { _arp(v, t, [330, 550, 880, 1320], 0.08, 0.29, 0.16, 0.02); }
  function _sfxRare(v, t)    { _verb(v, 0.15); _arp(v, t, [440, 660, 880, 1100, 1320], 0.07, 0.36, 0.17, 0.02); }
  // Epický chord burst — nízký + vysoký najednou
  function _sfxLegendary(v, t) {
    _verb(v, 0.3);
    _arp(v, t, [220, 440, 660, 880, 1320, 1760], 0.022, 0.75, 0.17, 0.03);
  }

  return {
    init, resume, suspend, startMusic, stopMusic, setIntensity, setDanger, sfx, say, hush, duck: voiceDuck,
    setMusic, setSfx, setTrack, nextTrack, jumpMusic,
    get tracks() { return [...TRACK_IDS.map(id => ({ id, name: TRACKS[id].name, desc: TRACKS[id].desc })), { id: 'mix', name: 'SHUFFLE', desc: 'New music after every boss' }]; },
    get choice() { return choice; }, get track() { return track; },
    get playing()       { return !!session; },
    get musicEnabled()  { return musicEnabled; },
    get sfxEnabled()    { return sfxEnabled; },
    // jen pro ladění: kolik toho právě žije
    get stats() {
      return {
        voices: voices.length,
        sfxSources: voices.reduce((n, v) => n + v.src.size, 0),
        sessions: sessionsAlive,
        musicSources: session ? session.live.size : 0,
      };
    },
  };
})();
