// ─── VOID RUNNER — NARRATIVE SYSTEM ─────────────────────────────────────────
// Cinematic story panels shown at key moments. Each panel is pure canvas.
// Trigger: Narrative.show('sceneId', callback)

const Narrative = (() => {

  // ── SCENE DATA ────────────────────────────────────────────────────────────
  // Texty česky — celá hra (intro, menu, HUD) mluví česky, příběh nesmí být výjimka.
  // Pokud upravíš text, zkontroluj že sedí s namluvenou stopou audio/narration/<num>.mp3.
  const SCENES = {
    signal: {
      num: '01', title: 'SIGNÁL',
      sub: null,
      body: 'Jestli tohle slyšíš...\ndostal ses blíž než kdokoliv před tebou.',
      style: 'terminal',
    },
    void: {
      num: '02', title: 'PRÁZDNOTA SE ODHALUJE',
      sub: null,
      body: 'Tohle není jen černá díra.\nOna reaguje.',
      style: 'space',
    },
    mission: {
      num: '03', title: 'MISE',
      sub: null,
      body: 'Všichni, kdo se přiblížili... zmizeli.\nMáš jedinou šanci.',
      style: 'space',
    },
    approach: {
      num: '04', title: 'PŘIBLÍŽENÍ',
      sub: 'KOLA  1 – 3',
      body: 'Gravitační pole stabilní... prozatím.\nDrž kurz.',
      style: 'space',
    },
    shift: {
      num: '05', title: 'POSUN REALITY',
      sub: 'KOLA  4 – 6',
      body: 'Nic nedává smysl...\nObjekty se pohybují proti své trajektorii.',
      style: 'distort',
    },
    unstable: {
      num: '06', title: 'NESTABILNÍ',
      sub: 'KOLA  7 – 9',
      body: 'Realita se rozpadá.\nCesta zpátky neexistuje.',
      style: 'distort',
    },
    guardian: {
      num: '07', title: 'STRÁŽCE',
      sub: 'BOSS',
      body: 'Tohle není objekt.\nJe to reakce.',
      style: 'boss',
    },
    passage: {
      num: '08', title: 'POSLEDNÍ PRŮLET',
      sub: null,
      body: 'Tady to je... průchod.\nTeď. Nezastavuj.',
      style: 'white',
    },
    beyond: {
      num: '09', title: 'ZA HRANICÍ',
      sub: null,
      body: '...Tohle není náš vesmír.\nTen signál... je jiný.',
      style: 'beyond',
    },
  };

  // ── STAV ──────────────────────────────────────────────────────────────────
  // Scény jdoucí za sebou tvoří jeden film: obraz běží dál a mění se jen text.
  // Černá je jen na začátku (hra → film) a na konci (film → hra).
  const DIP = 350, OPEN = 800, TEXT_OUT = 380, REVEAL = 700, GUARD = 500;
  const _shownScenes = new Set();   // scény přehrané v tomhle letu
  let _active = false, _scene = null, _onComplete = null, _more = false;
  let _t0 = 0;          // kdy scéna začala (první scéna až po setmění)
  let _open = 0;        // kdy začal film
  let _leave = 0;       // kdy scéna začala mizet, 0 = ještě ne
  let _reveal = -1e9;   // kdy film skončil a hra se vynořuje z černé
  let _linked = false, _skipAll = false;
  let _frame = 0, _stars = [], _particles = [];
  let _voice = null, _voiceOn = false, _voiceEnd = 0;

  const _now = () => performance.now();
  const _ramp = (a, b, t) => Math.max(0, Math.min(1, (t - a) / (b - a)));

  // ── HLAS: audio/narration/<číslo scény>.mp3 ───────────────────────────────
  function _loadVoice(scene) {
    _stopVoice(); _voiceOn = false; _voiceEnd = 0;
    if (Audio.sfxEnabled === false) return;
    const el = new window.Audio(`audio/narration/${parseInt(scene.num)}.mp3`);   // nativní přehrávač
    el.preload = 'auto'; el.volume = 0.9;
    el.addEventListener('ended', () => { if (_voice === el) { _voiceEnd = _now(); Audio.duck(false); } });
    el.addEventListener('error', () => { if (_voice === el) _voice = null; });
    _voice = el;
  }
  function _startVoice() {
    _voiceOn = true;
    if (!_voice) return;
    const el = _voice;
    Audio.duck(true);
    el.play().catch(() => { if (_voice === el) { _voice = null; Audio.duck(false); } });
  }
  function _stopVoice() {
    if (_voice) { _voice.pause(); _voice = null; }
    Audio.duck(false);
  }

  // ── STARS ─────────────────────────────────────────────────────────────────
  function _genStars(W, H) {
    _stars = [];
    for (let i = 0; i < 220; i++) {
      _stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() < 0.12 ? 1.4 : 0.6,
        a: 0.3 + Math.random() * 0.7,
        t: Math.random() * Math.PI * 2,
        ts: 0.008 + Math.random() * 0.02,
      });
    }
  }

  function _genParticles(W, H, style) {
    _particles = [];
    const count = style === 'boss' ? 60 : style === 'distort' ? 45 : 30;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd   = 0.2 + Math.random() * (style === 'boss' ? 1.2 : 0.5);
      _particles.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        r: 0.5 + Math.random() * 2,
        a: Math.random(),
        color: style === 'boss'    ? `hsl(${10+Math.random()*20},72%,58%)` :
               style === 'distort' ? `hsl(${185+Math.random()*20},35%,65%)` :
               style === 'beyond'  ? `hsl(${30+Math.random()*40},90%,70%)` :
               '#cfdcdc',
      });
    }
  }

  // ── SPUŠTĚNÍ ──────────────────────────────────────────────────────────────
  // opt.more = hned naváže další scéna, opt.cut = začít rovnou z černé
  function show(sceneId, onComplete, opt = {}) {
    const scene = SCENES[sceneId];
    if (!scene || _skipAll || _shownScenes.has(sceneId)) { if (onComplete) onComplete(); return; }
    _shownScenes.add(sceneId);
    const n = _now();
    if (!_linked) { _open = n - (opt.cut ? DIP : 0); _t0 = _open + DIP; }
    else _t0 = n;
    _scene = { ...scene, id: sceneId };
    _active = true; _leave = 0; _frame = 0; _more = !!opt.more; _onComplete = onComplete || null;
    _setHudVisible(false);
    _genStars(window.innerWidth, window.innerHeight);
    _genParticles(window.innerWidth, window.innerHeight, scene.style);
    _loadVoice(scene);
  }

  function _setHudVisible(visible) {
    const ui = document.getElementById('ui-overlay');
    if (!ui) return;
    ui.style.transition = visible ? 'opacity 0.5s ease' : 'none';
    ui.style.opacity    = visible ? '1' : '0';
    ui.style.pointerEvents = visible ? '' : 'none';
  }

  function _finish() {
    const cb = _onComplete;
    _stopVoice();
    _active = false; _onComplete = null;
    _linked = true;
    if (cb) cb();             // tady se případně spustí navazující scéna
    _linked = _active;
    if (!_active) { _skipAll = false; _scene = null; _reveal = _now(); _setHudVisible(true); }
  }

  // ── KROK ──────────────────────────────────────────────────────────────────
  function tick() {
    if (!_active || !_scene) return;
    const n = _now(), t = n - _t0;
    _frame = Math.max(0, Math.round(t / (1000 / 60)));

    _stars.forEach(s => { s.t += s.ts; });
    _particles.forEach(p => {
      p.x += p.vx; p.y += p.vy;
      p.a = Math.max(0, p.a - 0.003);
      if (p.a <= 0) { p.x = Math.random() * window.innerWidth; p.y = Math.random() * window.innerHeight; p.a = 0.6 + Math.random() * 0.4; }
    });

    if (_leave) { if (n - _leave > TEXT_OUT) _finish(); return; }
    if (!_voiceOn && t > 900) _startVoice();
    // Další scéna přijde sama: chvíli po dořečení, bez hlasu po době na přečtení
    const read = 2600 + _scene.body.length * 55;
    if (_voiceOn && (_voice ? _voiceEnd && n - _voiceEnd > 900 && t > 3600 : t > read) || t > 16000) _leave = n;
  }

  // ── KRESLENÍ ──────────────────────────────────────────────────────────────
  // Film zakrývá celou hru (hra pod ním stojí a nekreslí se)
  function _opaque() { return _active && _now() - _open >= DIP; }

  function draw(ctx, W, H) {
    const n = _now();
    const black = a => { if (a <= 0) return; ctx.globalAlpha = Math.min(1, a); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; };
    if (!_active) { black(1 - _ramp(0, REVEAL, n - _reveal)); return; }
    if (!_opaque()) { black(_ramp(0, DIP - 40, n - _open)); return; }

    const s = _scene, t = Math.max(0, n - _t0), out = _leave ? _ramp(0, TEXT_OUT, n - _leave) : 0;
    const gfx = typeof GFX !== 'undefined' && GFX.on;
    ctx.save();
    if (!gfx) {   // bez 3D: malované pozadí, scény se střídají přes tmu
      black(1);
      const a = _ramp(0, 500, t) * (1 - out);
      ctx.globalAlpha = a; _drawBackground(ctx, W, H, s.style, _frame);
      _stars.forEach(st => { ctx.globalAlpha = a * st.a * (0.5 + 0.5 * Math.sin(st.t)); ctx.fillStyle = '#efe6d6'; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill(); });
      _particles.forEach(p => { ctx.globalAlpha = a * p.a * 0.7; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalAlpha = a; _drawStyleVisual(ctx, W, H, s.style, _frame, 0, a);
      ctx.shadowBlur = 0;
    }

    // Filmové pruhy a ztmavení pod textem
    const bar = Math.round(H * 0.09), pad = W < 560 ? 24 : Math.max(44, W * 0.06);
    ctx.globalAlpha = 1;
    const g = ctx.createLinearGradient(0, H * 0.5, 0, H - bar);
    g.addColorStop(0, 'rgba(6,10,14,0)'); g.addColorStop(1, 'rgba(6,10,14,0.88)');
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.5, W, H * 0.5);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);

    // Text: nadpis hned, řádky spolu s hlasem
    const titleSz = Utils.clamp(W * 0.05, 32, 60), bodySz = Utils.clamp(W * 0.02, 19, 27), lh = bodySz * 1.4;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = `500 ${bodySz}px ${Utils.WORD}`;
    const lines = [];
    s.body.split('\n').forEach((par, pi) => {
      let line = '';
      par.split(' ').forEach(w => {
        const nx = line ? line + ' ' + w : w;
        if (line && ctx.measureText(nx).width > W - pad * 2) { lines.push([line, pi]); line = w; } else line = nx;
      });
      lines.push([line, pi]);
    });
    const y0 = H - bar - 26 - (lines.length - 1) * lh;
    lines.forEach(([line, pi], i) => {
      ctx.globalAlpha = _ramp(800 + pi * 900, 1400 + pi * 900, t) * (1 - out);
      ctx.fillStyle = '#efe6d6'; ctx.fillText(line, pad, y0 + i * lh);
    });
    ctx.globalAlpha = _ramp(250, 900, t) * (1 - out);
    ctx.font = `700 ${titleSz}px ${Utils.WORD}`; ctx.fillStyle = '#efe6d6';
    const ty = y0 - lh - 8;
    let fit = titleSz; while (fit > 24 && ctx.measureText(s.title).width > W - pad * 2) { fit -= 2; ctx.font = `700 ${fit}px ${Utils.WORD}`; }
    ctx.fillText(s.title, pad, ty);
    if (s.sub) {
      ctx.font = `600 ${Math.max(15, bodySz * 0.8)}px ${Utils.WORD}`; ctx.fillStyle = s.style === 'boss' ? '#d9644a' : '#f0953c';
      ctx.fillText(s.sub, pad, ty - fit * 0.95);
    }

    // Ovládání
    if (t > GUARD) {
      ctx.globalAlpha = 0.75 * _ramp(GUARD, GUARD + 400, t);
      ctx.font = `600 16px ${Utils.WORD}`; ctx.fillStyle = '#efe6d6';
      ctx.textAlign = 'right';
      ctx.fillText('Přeskočit příběh ×', W - pad, bar / 2 + 6);
      ctx.fillText('Další ›', W - pad, H - bar / 2 + 6);
    }
    ctx.restore();

    // Rozednění na začátku a setmění na konci celého filmu
    black(Math.max(1 - _ramp(DIP, DIP + OPEN, n - _open), !_more || _skipAll ? out : 0));
  }

  function _accentColor(style) {
    return style === 'boss'    ? '#e2604c' :
           style === 'distort' ? '#d9b08a' :
           style === 'terminal'? '#5cd6c0' :
           style === 'beyond'  ? '#f2c75c' :
           style === 'white'   ? '#cfdcdc' :
           '#5f9fc0';
  }

  function _drawBackground(ctx, W, H, style, f) {
    let g;
    if (style === 'terminal') {
      // Dark green-tinted terminal
      g = ctx.createRadialGradient(W*0.3, H*0.4, 0, W*0.5, H*0.5, W*0.85);
      g.addColorStop(0, '#0d1719');
      g.addColorStop(1, '#060a0c');
    } else if (style === 'boss') {
      // Red-dark
      g = ctx.createRadialGradient(W*0.5, H*0.5, 0, W*0.5, H*0.5, W*0.8);
      g.addColorStop(0, '#1c0f0a');
      g.addColorStop(0.6, '#0d0706');
      g.addColorStop(1, '#040303');
    } else if (style === 'distort') {
      g = ctx.createRadialGradient(W*0.5, H*0.4, 0, W*0.5, H*0.5, W*0.8);
      g.addColorStop(0, '#0e1a20');
      g.addColorStop(0.7, '#070b0d');
      g.addColorStop(1, '#020204');
    } else if (style === 'beyond') {
      g = ctx.createRadialGradient(W*0.6, H*0.4, 0, W*0.5, H*0.5, W*0.9);
      g.addColorStop(0, '#18100a');
      g.addColorStop(0.5, '#0a0806');
      g.addColorStop(1, '#020202');
    } else if (style === 'white') {
      g = ctx.createRadialGradient(W*0.5, H*0.45, 0, W*0.5, H*0.5, W*0.9);
      g.addColorStop(0, '#101a20');
      g.addColorStop(1, '#020408');
    } else {
      // Default space
      g = ctx.createRadialGradient(W*0.5, H*0.38, 0, W*0.5, H*0.5, W*0.85);
      g.addColorStop(0, '#101a20');
      g.addColorStop(0.6, '#040608');
      g.addColorStop(1, '#010205');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Style-specific BG overlays
    if (style === 'terminal') {
      // Scanline overlay
      for (let y = 0; y < H; y += 4) {
        ctx.globalAlpha = 0.04;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, y, W, 2);
      }
      ctx.globalAlpha = 1;
      // CRT glow
      const crt = ctx.createRadialGradient(W*0.5, H*0.5, 0, W*0.5, H*0.5, W*0.6);
      crt.addColorStop(0, 'rgba(92,214,192,0.04)');
      crt.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = crt;
      ctx.fillRect(0, 0, W, H);
    }

    if (style === 'boss') {
      // Red vein cracks from edges
      const cr = ctx.createRadialGradient(W*0.5, H*0.5, H*0.15, W*0.5, H*0.5, H*0.8);
      cr.addColorStop(0, 'rgba(0,0,0,0)');
      cr.addColorStop(0.7, 'rgba(160,60,36,0.12)');
      cr.addColorStop(1, 'rgba(217,100,74,0.22)');
      ctx.fillStyle = cr; ctx.fillRect(0, 0, W, H);
    }

    if (style === 'beyond') {
      // Warm glow — new universe
      const bey = ctx.createRadialGradient(W*0.65, H*0.35, 0, W*0.65, H*0.35, W*0.5);
      bey.addColorStop(0, 'rgba(255,200,80,0.12)');
      bey.addColorStop(0.4, 'rgba(255,120,20,0.06)');
      bey.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bey; ctx.fillRect(0, 0, W, H);
    }

    if (style === 'distort') {
      // Purple anomaly glow
      const dist = ctx.createRadialGradient(W*0.5, H*0.45, 0, W*0.5, H*0.45, W*0.5);
      dist.addColorStop(0, 'rgba(33,104,123,0.16)');
      dist.addColorStop(0.5, 'rgba(24,90,110,0.08)');
      dist.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = dist; ctx.fillRect(0, 0, W, H);
    }
  }

  function _drawStyleVisual(ctx, W, H, style, f, barH, alpha) {
    const cx = W * 0.5, cy = H * 0.42;

    if (style === 'terminal') {
      // Signal waveform in center
      const waveAlpha = Math.min(1, Math.max(0, (f - 40) / 50)) * alpha;
      ctx.globalAlpha = waveAlpha;
      ctx.strokeStyle = '#5cd6c0';
      ctx.lineWidth   = 1.5;
      ctx.shadowColor = '#5cd6c0';
      ctx.shadowBlur  = 8;

      // Panel frame
      const pw = Math.min(500, W * 0.5), ph = Math.min(180, H * 0.28);
      const px = cx - pw/2, py = cy - ph/2;
      ctx.strokeStyle = '#5cd6c044';
      ctx.lineWidth   = 1;
      ctx.strokeRect(px, py, pw, ph);
      // Corner accents
      const ca = 16;
      ctx.strokeStyle = '#5cd6c0';
      ctx.lineWidth = 2;
      [[px,py],[px+pw,py],[px,py+ph],[px+pw,py+ph]].forEach(([x,y], i) => {
        const sx = i % 2 === 0 ? 1 : -1, sy = i < 2 ? 1 : -1;
        ctx.beginPath(); ctx.moveTo(x, y + sy*ca); ctx.lineTo(x, y); ctx.lineTo(x + sx*ca, y); ctx.stroke();
      });

      // Signal text
      ctx.fillStyle = '#5cd6c0cc';
      ctx.font = `700 ${Math.round(W * 0.016)}px Orbitron, monospace`;
      ctx.textAlign = 'center';
      ctx.shadowBlur = 12;
      ctx.fillText('PŘÍCHOZÍ SIGNÁL', cx, py + ph * 0.3);
      // Waveform
      ctx.strokeStyle = '#5cd6c0';
      ctx.lineWidth = 1.5;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      for (let i = 0; i < pw - 20; i++) {
        const wx = px + 10 + i;
        const amp = 20 + 8 * Math.sin(i * 0.08 + f * 0.1);
        const wy  = py + ph * 0.55 + Math.sin(i * 0.18 + f * 0.04) * amp * Math.sin(i * 0.04);
        i === 0 ? ctx.moveTo(wx, wy) : ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      // "UNKNOWN ORIGIN"
      ctx.fillStyle = '#5cd6c055';
      ctx.font = `400 ${Math.round(W * 0.012)}px Orbitron, monospace`;
      ctx.fillText('NEZNÁMÝ PŮVOD', cx, py + ph * 0.8);
      ctx.shadowBlur = 0;
    }

    if (style === 'space' || style === 'distort' || style === 'white') {
      // Black hole silhouette in background
      const bhAlpha = (style === 'white' ? 0.65 : 0.45) * alpha * Math.min(1, (f - 30) / 60);
      ctx.globalAlpha = bhAlpha;
      const bhR = Math.min(W, H) * 0.22;

      // Accretion disk glow
      const diskG = ctx.createRadialGradient(cx, cy, bhR * 0.5, cx, cy, bhR * 2.2);
      diskG.addColorStop(0,   style === 'white' ? 'rgba(200,220,255,0.18)' : 'rgba(255,140,30,0.22)');
      diskG.addColorStop(0.5, style === 'white' ? 'rgba(98,150,166,0.08)' : 'rgba(180,60,0,0.10)');
      diskG.addColorStop(1,   'rgba(0,0,0,0)');
      ctx.fillStyle = diskG;
      ctx.fillRect(0, 0, W, H);

      // BH circle
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#000000';
      ctx.shadowColor = style === 'white' ? '#5f9fc0' : '#f0953c';
      ctx.shadowBlur  = 40;
      ctx.beginPath(); ctx.arc(cx, cy, bhR, 0, Math.PI * 2); ctx.fill();

      // Event horizon ring
      ctx.strokeStyle = style === 'white' ? 'rgba(127,180,196,0.5)' : 'rgba(255,160,40,0.55)';
      ctx.lineWidth   = 3;
      ctx.shadowBlur  = 24;
      ctx.beginPath(); ctx.arc(cx, cy, bhR * 1.06, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur  = 0;
    }

    if (style === 'boss') {
      // Red eye / core
      const eyeAlpha = alpha * Math.min(1, (f - 20) / 50);
      const pulse    = 0.75 + 0.25 * Math.sin(f * 0.07);
      ctx.globalAlpha = eyeAlpha;

      // Outer tentacle glow blobs
      for (let i = 0; i < 8; i++) {
        const a   = (i / 8) * Math.PI * 2 + f * 0.006;
        const r   = W * 0.18 + Math.sin(f * 0.05 + i) * W * 0.04;
        const ex  = cx + Math.cos(a) * r;
        const ey  = cy + Math.sin(a) * r * 0.6;
        const bg2 = ctx.createRadialGradient(ex, ey, 0, ex, ey, W * 0.10);
        bg2.addColorStop(0, `rgba(180,70,40,${0.18 * pulse})`);
        bg2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bg2; ctx.fillRect(0, 0, W, H);
      }

      // Core red eye
      const eyeR = Math.min(W, H) * 0.08 * pulse;
      const eyeG = ctx.createRadialGradient(cx, cy, 0, cx, cy, eyeR * 2.5);
      eyeG.addColorStop(0,   'rgba(255,255,200,0.95)');
      eyeG.addColorStop(0.2, 'rgba(255,80,0,0.85)');
      eyeG.addColorStop(0.6, 'rgba(190,70,40,0.5)');
      eyeG.addColorStop(1,   'rgba(0,0,0,0)');
      ctx.fillStyle   = eyeG;
      ctx.shadowColor = '#d9644a';
      ctx.shadowBlur  = 60 * pulse;
      ctx.beginPath(); ctx.arc(cx, cy, eyeR * 2.5, 0, Math.PI * 2); ctx.fill();

      // Pupil
      ctx.fillStyle = '#000';
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(cx, cy, eyeR * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }

    if (style === 'beyond') {
      // Bright star/light — new universe
      const bAlpha = alpha * Math.min(1, (f - 30) / 70);
      const pulse  = 0.7 + 0.3 * Math.sin(f * 0.04);
      ctx.globalAlpha = bAlpha;
      const sx = W * 0.65, sy = H * 0.35;

      // Star rays
      ctx.strokeStyle = 'rgba(255,220,100,0.15)';
      ctx.lineWidth   = 1;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + f * 0.002;
        const r1 = W * 0.04, r2 = W * 0.35;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a) * r1, sy + Math.sin(a) * r1);
        ctx.lineTo(sx + Math.cos(a) * r2, sy + Math.sin(a) * r2);
        ctx.stroke();
      }

      // Star glow
      const stG = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.40);
      stG.addColorStop(0,   `rgba(255,240,180,${0.95 * pulse})`);
      stG.addColorStop(0.1, `rgba(255,200,80,${0.6 * pulse})`);
      stG.addColorStop(0.35,`rgba(200,120,20,${0.2 * pulse})`);
      stG.addColorStop(1,   'rgba(0,0,0,0)');
      ctx.fillStyle   = stG;
      ctx.shadowColor = '#f2c75c';
      ctx.shadowBlur  = 50;
      ctx.beginPath(); ctx.arc(sx, sy, W * 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur  = 0;
    }
  }

  // ── OVLÁDÁNÍ: klik / Enter / mezerník = další scéna, Esc nebo pravý horní roh = celý příběh ──
  function _next(all) {
    if (!_active || _leave || _now() - _t0 < GUARD || Upgrades.showing) return;
    if (all) _skipAll = true;
    _leave = _now();
  }
  document.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.key === 'Escape') _next(true);
    else if (e.key === 'Enter' || e.key === ' ') _next(false);
  });
  document.addEventListener('pointerdown', e => _next(e.clientY < window.innerHeight * 0.12 && e.clientX > window.innerWidth - 230));

  function resetSeen() { _shownScenes.clear(); }

  return {
    show, tick, draw, resetSeen, skip: () => _next(false),
    get active() { return _active; },
    get opaque() { return _opaque(); },
    get sceneId() { return _scene && _scene.id; },
  };

})();
