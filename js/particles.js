// ─── VOID RUNNER — PARTICLES ────────────────────────────────────────────────

// Předkreslená záře. shadowBlur počítá rozmazání při každém tahu znovu a při
// stovkách částic sežral většinu snímku; drawImage hotové záře je skoro zdarma.
const Glow = (() => {
  const cache = new Map();
  const S = 64;
  function _sprite(color) {
    let c = cache.get(color);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = S;
    const g  = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    // Kvadratický útlum — měkčí okraj než lineární přechod
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'destination-in';
    const m = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.5, 'rgba(0,0,0,0.4)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(0, 0, S, S);
    cache.set(color, c);
    return c;
  }
  return {
    draw(ctx, x, y, r, color, alpha) {
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = prev * alpha;
      ctx.drawImage(_sprite(color), x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = prev;
    },
  };
})();

// Nepřátelská střela: vždy tmavý obrys, korálový prstenec a světlé jádro,
// ať se na první pohled pozná, co zraňuje. Obrázky jsou předkreslené.
const Shot = (() => {
  const FAT = 1.5;   // obraz je mohutnější než místo, které zraňuje
  const cache = {}, S = 128, U = 17;   // U = poloměr střely v obrázku
  const SHAPE = {
    orb:   (g, r) => { g.arc(0, 0, r, 0, Math.PI * 2); },
    bolt:  (g, r) => { g.ellipse(-r * 0.7, 0, r * 2.1, r * 0.85, 0, 0, Math.PI * 2); },
    shard: (g, r) => { g.moveTo(r * 2.1, 0); g.lineTo(0, r * 0.95); g.lineTo(-r * 1.5, 0); g.lineTo(0, -r * 0.95); g.closePath(); },
    fire:  (g, r) => { g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); g.quadraticCurveTo(-r * 1.2, r * 0.9, -r * 2.7, r * 0.15); g.quadraticCurveTo(-r * 1.6, -r * 0.1, -r * 1.9, -r * 0.6); g.quadraticCurveTo(-r, -r, 0, -r); g.closePath(); },
  };
  const COL = { orb: '#ff6a4a', bolt: '#ff7a4e', shard: '#ff8468', fire: '#ff6438' };
  function _sprite(style) {
    if (cache[style]) return cache[style];
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), col = COL[style];
    g.translate(S / 2, S / 2); g.lineJoin = 'round';
    const h = g.createRadialGradient(0, 0, U * 0.6, 0, 0, U * 2.9);
    h.addColorStop(0, col + '88'); h.addColorStop(0.5, col + '2c'); h.addColorStop(1, col + '00');
    g.fillStyle = h; g.fillRect(-S / 2, -S / 2, S, S);
    const path = r => { g.beginPath(); SHAPE[style](g, r); };
    path(U); g.lineWidth = U * 0.62; g.strokeStyle = '#120a0c'; g.stroke();   // obrys
    g.fillStyle = col; g.fill();
    path(U * 0.6); g.fillStyle = '#ffc49a'; g.fill();
    path(U * 0.42); g.fillStyle = '#fff4dc'; g.fill();
    return (cache[style] = c);
  }
  return {
    draw(ctx, x, y, r, angle, style) {
      const img = _sprite(SHAPE[style] ? style : 'orb'), d = S * r * FAT / U;
      if (!angle) { ctx.drawImage(img, x - d / 2, y - d / 2, d, d); return; }
      const c = Math.cos(angle), s = Math.sin(angle);
      ctx.save(); ctx.transform(c, s, -s, c, x, y);
      ctx.drawImage(img, -d / 2, -d / 2, d, d);
      ctx.restore();
    },
  };
})();

const Particles = (() => {
  const MAX_PARTICLES = 450;
  const MAX_DEBRIS    = 90;
  let list     = [];
  let bgStars  = [];
  let nebulae  = [];
  let empWaves = [];
  let debrisList = [];
  let speedLines = [];
  let _W = 800, _H = 600;

  // Star colors — weighted toward white/blue
  const STAR_COLORS = ['#ffffff', '#ffffff', '#ccdeff', '#aabbff', '#ffeedd', '#ffcc99'];

  function initSpeedLines(W, H) {
    speedLines = [];
    for (let i = 0; i < 60; i++) {
      speedLines.push(_makeSpeedLine(W, H, true));
    }
  }

  function _makeSpeedLine(W, H, randomY) {
    const speed = 4 + Math.random() * 14;
    return {
      x:      Math.random() * W,
      y:      randomY ? Math.random() * H : -20,
      len:    speed * (2.5 + Math.random() * 3),   // proužek delší = rychlejší
      speed,
      alpha:  0.04 + Math.random() * 0.14,
      width:  0.4 + Math.random() * 0.8,
      hue:    Math.random() < 0.8 ? 0 : 190,       // mostly white, some cyan
    };
  }

  function initStars(W, H) {
    _W = W; _H = H;
    bgStars = [];
    nebulae = [];
    initSpeedLines(W, H);

    // 3 parallax layers: far / mid / near
    const layers = [
      { count: 110, sMin: 0.25, sMax: 0.7,  spMin: 0.12, spMax: 0.35 },
      { count: 70,  sMin: 0.7,  sMax: 1.5,  spMin: 0.38, spMax: 0.75 },
      { count: 35,  sMin: 1.4,  sMax: 2.8,  spMin: 0.8,  spMax: 1.6  },
    ];

    layers.forEach((cfg, layer) => {
      for (let i = 0; i < cfg.count; i++) {
        bgStars.push({
          x:     Math.random() * W,
          y:     Math.random() * H,
          size:  cfg.sMin + Math.random() * (cfg.sMax - cfg.sMin),
          speed: cfg.spMin + Math.random() * (cfg.spMax - cfg.spMin),
          brightness: 0.4 + Math.random() * 0.6,
          phase: Math.random() * Math.PI * 2,
          twinkleSpd: 0.012 + Math.random() * 0.035,
          color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
          layer,
        });
      }
    });

    // 4 nebula patches — soft colored gas clouds
    const nebulaHues = [210, 270, 300, 180];
    for (let i = 0; i < 4; i++) {
      nebulae.push({
        x:     Math.random() * W,
        y:     Math.random() * H,
        r:     120 + Math.random() * 180,
        hue:   nebulaHues[i] + Math.random() * 30,
        alpha: 0.028 + Math.random() * 0.032,
        speed: 0.08 + Math.random() * 0.12,
      });
    }
  }

  // Explosion fireball list
  let explosions = [];

  function spawn(x, y, color, count = 40) {
    if (GFX.on && color[0] === '#') { GFX.sparks(x, y, color, count, 330); return; }   // ve 3D je počítá grafická karta
    // Blízko stropu ubírej — v masakru jednotlivé jiskry stejně nejsou vidět
    const room = MAX_PARTICLES - list.length;
    if (count > room * 0.5) count = Math.ceil(room * 0.5);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * 6 + 1;
      list.push({
        x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 1,
        decay: 0.01 + Math.random() * 0.025,
        size: Math.random() * 4 + 1,
        color,
      });
    }
  }

  // Cinematic explosion — orange fireball + white flash + debris
  function spawnExplosion(x, y, radius) {
    const r = radius || 20;
    // Core flash
    explosions.push({ x, y, radius: r * 0.4, maxR: r * 2.8, life: 1, type: 'flash' });
    // Fireball expand
    explosions.push({ x, y, radius: r * 0.2, maxR: r * 2.4, life: 1, type: 'fire' });
    // Shockwave ring
    explosions.push({ x, y, radius: r * 0.1, maxR: r * 3.4, life: 1, type: 'ring' });

    if (GFX.on) { GFX.sparks(x, y, '#ff9933', 10 + r * 0.7, 200 + r * 7); GFX.sparks(x, y, '#ffe0a0', 5 + r * 0.25, 340 + r * 9); return; }
    // Ember particles
    const emberCount = Math.min(8 + Math.floor(r * 0.6), MAX_PARTICLES - list.length);
    for (let i = 0; i < emberCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (1 + Math.random() * 5) * (r / 20);
      const warm = Math.random() < 0.6;
      list.push({
        x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1,
        life: 1,
        decay: 0.008 + Math.random() * 0.018,
        size: 1.5 + Math.random() * 3.5,
        color: warm ? (Math.random() < 0.5 ? '#ff9933' : '#ffcc44') : '#ffffff',
      });
    }

    // Rock debris chunks
    spawnDebris(x, y, '#7a6040', 4 + Math.floor(r / 8));
  }

  function spawnEmpWave(x, y, W, H) {
    empWaves.push({ x, y, radius: 0, maxRadius: Math.max(W, H), life: 1 });
  }

  // Floating damage numbers — rise + fade; crit gets bigger/yellow
  let damageNumbers = [];
  function spawnDamageNumber(x, y, value, isCrit) {
    // Čísla jen u kritických zásahů, ostatní jen když je na obrazovce klid
    if (damageNumbers.length >= (isCrit ? 16 : 5)) return;
    damageNumbers.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y - 4,
      vx: (Math.random() - 0.5) * 1.0,
      vy: -1.4 - Math.random() * 0.6,
      life: 1,
      decay: isCrit ? 0.014 : 0.022,
      value: Math.max(1, Math.round(value)),
      isCrit: !!isCrit,
    });
  }

  function _wrap(p, m) {
    if (p.x < -m) p.x += _W + m * 2; else if (p.x > _W + m) p.x -= _W + m * 2;
    if (p.y < -m) p.y += _H + m * 2; else if (p.y > _H + m) p.y -= _H + m * 2;
  }

  // Loď odletěla o (dx, dy): celý svět se posune proti ní, vzdálené hvězdy méně
  function shift(dx, dy) {
    [list, debrisList, explosions, damageNumbers, words, empWaves].forEach(a => a.forEach(p => { p.x -= dx; p.y -= dy; }));
    bgStars.forEach(s => { const k = 0.08 + s.layer * 0.12; s.x -= dx * k; s.y -= dy * k; _wrap(s, 10); });
    nebulae.forEach(n => { n.x -= dx * 0.05; n.y -= dy * 0.05; _wrap(n, n.r); });
    speedLines.forEach(s => { s.x -= dx * 0.8; s.y -= dy * 0.8; _wrap(s, 40); });
  }

  // Jak silně smí efekt svítit: u lodi a v davu výbuchů ustoupí (0.25 až 1)
  function calm(x, y, r) {
    if (typeof STATE === 'undefined' || state !== STATE.PLAYING) return 1;
    const d = Math.hypot(x - Player.x, y - Player.y) - (r || 0) * 0.5;
    const near = 0.28 + 0.72 * Utils.clamp(d / 130, 0, 1);
    return Math.max(0.25, near / (1 + Math.max(0, explosions.length - 15) * 0.03));
  }

  function update(state, frameCount, W, H, difficulty, slowActive) {
    _W = W; _H = H;
    const slowMult = slowActive ? 0.3 : 1;
    const isPlaying = state === 'PLAYING';

    bgStars.forEach(s => {
      s.y += s.speed * (isPlaying ? 0.3 * slowMult : 0.4);
      _wrap(s, 10);
    });

    nebulae.forEach(n => {
      n.y += n.speed * 0.2;
      _wrap(n, n.r);
    });

    // Speed lines — pohybují se s obtížností
    if (isPlaying) {
      speedLines.forEach(s => {
        s.y += s.speed * 0.3 * slowMult;
        if (s.y - s.len > H) {
          const nl = _makeSpeedLine(W, H, false);
          s.x = nl.x; s.y = nl.y; s.len = nl.len;
          s.speed = nl.speed; s.alpha = nl.alpha; s.hue = nl.hue;
        }
      });
    }

    list.forEach(p => {
      p.x += p.vx; p.y += p.vy;
      p.vy += 0.03;
      p.life -= p.decay;
    });
    list = list.filter(p => p.life > 0);

    debrisList.forEach(d => { d.x += d.vx; d.y += d.vy; d.vy += 0.04; d.rot += d.rotSpeed; d.vx *= 0.97; d.life -= d.decay; });
    debrisList = debrisList.filter(d => d.life > 0);

    empWaves.forEach(w => { w.radius += 18; w.life -= 0.025; });
    empWaves = empWaves.filter(w => w.life > 0);

    explosions.forEach(e => {
      e.radius += (e.maxR - e.radius) * (e.type === 'flash' ? 0.22 : e.type === 'fire' ? 0.14 : 0.10);
      e.life   -= e.type === 'flash' ? 0.1 : e.type === 'fire' ? 0.052 : 0.065;
    });
    explosions = explosions.filter(e => e.life > 0);

    words.forEach(w => { w.age++; });
    words = words.filter(w => w.age < 50);

    // Floating damage numbers
    damageNumbers.forEach(d => {
      d.x += d.vx; d.y += d.vy;
      d.vy *= 0.94;
      d.life -= d.decay;
    });
    damageNumbers = damageNumbers.filter(d => d.life > 0);
  }

  function drawDamageNumbers(ctx) {
    damageNumbers.forEach(d => {
      const baseSize = d.isCrit ? 18 : 12;
      const pop      = d.isCrit ? 1 + (1 - d.life) * 0.3 : 1;
      const size     = baseSize * pop;
      ctx.save();
      ctx.globalAlpha = Math.min(1, d.life * 1.2);
      ctx.font        = `900 ${size.toFixed(0)}px Orbitron, monospace`;
      ctx.textAlign   = 'center';
      ctx.textBaseline= 'middle';
      ctx.shadowColor = d.isCrit ? '#f0a93c' : '#000000';
      ctx.shadowBlur  = d.isCrit ? 14 : 6;
      ctx.lineWidth   = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(d.value, d.x, d.y);
      ctx.fillStyle   = d.isCrit ? '#f2c75c' : '#ffffff';
      ctx.fillText(d.value, d.x, d.y);
      ctx.restore();
    });
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  function drawStars(ctx, frameCount) {
    const W = _W, H = _H;

    // ── Nebulae ──
    nebulae.forEach(n => {
      const grad = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      grad.addColorStop(0,   `hsla(${n.hue},65%,50%,${n.alpha * 2})`);
      grad.addColorStop(0.4, `hsla(${n.hue},60%,40%,${n.alpha})`);
      grad.addColorStop(1,   'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
    });

    // ── Stars with gravitational lensing ──
    const bhScale = (typeof BG !== 'undefined') ? BG.scale : 0;
    const bhCX = W * 0.5;
    const bhCY = H * 0.35;
    const lensRadius = bhScale * 220; // lensing influence radius

    bgStars.forEach(s => {
      const twinkle = 0.5 + 0.5 * Math.sin(frameCount * s.twinkleSpd + s.phase);
      const alpha   = Math.min(1, s.brightness * (0.35 + 0.65 * twinkle));

      // Gravitational lensing — pull star toward BH visually
      let sx = s.x, sy = s.y;
      if (bhScale > 0.08 && lensRadius > 5) {
        const dx   = bhCX - sx;
        const dy   = bhCY - sy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < lensRadius && dist > 5) {
          const pull = Math.pow(1 - dist / lensRadius, 2) * bhScale * 0.55;
          sx += dx * pull;
          sy += dy * pull;
        }
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle   = s.color;

      if (s.layer === 2 && s.size > 1.8) {
        // Near bright stars: diamond sparkle
        ctx.shadowColor = s.color;
        ctx.shadowBlur  = 5;
        const h = s.size * 0.5;
        ctx.beginPath();
        ctx.moveTo(sx,          sy - s.size * 1.4);
        ctx.lineTo(sx + h,      sy);
        ctx.lineTo(sx,          sy + s.size * 1.4);
        ctx.lineTo(sx - h,      sy);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    ctx.globalAlpha = 1;
  }

  function drawSpeedLines(ctx, difficulty) {
    const spd = Math.min(1, (difficulty || 1) / 3.5);
    if (spd < 0.05) return;
    speedLines.forEach(s => {
      const alpha = s.alpha * spd;
      if (alpha < 0.008) return;
      // Gradient line — bright tip, fades upward
      const grad = ctx.createLinearGradient(s.x, s.y - s.len, s.x, s.y);
      if (s.hue === 190) {
        // Cyan streak
        grad.addColorStop(0, 'rgba(0,200,255,0)');
        grad.addColorStop(1, `rgba(0,220,255,${alpha})`);
      } else {
        // White streak
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(1, `rgba(220,240,255,${alpha})`);
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth   = s.width;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - s.len);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    });
  }

  function drawEmpWaves(ctx) {
    empWaves.forEach(w => {
      ctx.strokeStyle = `rgba(232, 138, 106, ${w.life * 0.5})`;
      ctx.lineWidth   = 3;
      ctx.shadowColor = '#e88a6a';
      ctx.shadowBlur  = 20;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    });
  }

  // ── Komiksová zvolání — jen u velkých okamžiků (elita, boss, NOVA) ──
  // Drží se "na dvojky": tvar se mění každých 5 snímků, ne plynule.
  let words = [];
  function spawnWord(x, y, text, color, size) {
    words.push({ x: Utils.clamp(x, 90, _W - 90), y: Math.max(130, y), text, color, size: Math.min(size || 40, _W * 0.13), age: 0, tilt: (Math.random() - 0.5) * 0.3 });
  }
  function drawWords(ctx) {
    words.forEach(w => {
      const k = Math.floor(w.age / 5), pop = [0.55, 1.25, 1.05][k] || 1, out = Math.max(0, (w.age - 38) / 12);
      ctx.save();
      ctx.translate(w.x, w.y - k * 1.5);
      ctx.rotate(w.tilt + (k % 2 ? 0.025 : -0.025));
      ctx.scale(pop, pop); ctx.transform(1, 0, -0.18, 1, 0, 0);
      ctx.globalAlpha = 1 - out;
      ctx.font = `900 ${w.size}px Orbitron, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.fillStyle = 'rgba(47,208,180,0.85)'; ctx.fillText(w.text, -4, 3);   // posunutá tisková barva
      ctx.lineWidth = w.size * 0.2; ctx.strokeStyle = '#0a1014'; ctx.strokeText(w.text, 0, 0);
      ctx.fillStyle = w.color; ctx.fillText(w.text, 0, 0);
      ctx.restore();
    });
  }

  function drawParticles(ctx) {
    const crowd = 1 - Math.min(0.45, list.length / MAX_PARTICLES * 0.6);
    list.forEach(p => {
      ctx.globalAlpha = p.life * crowd * calm(p.x, p.y, 0);
      ctx.fillStyle   = p.color;
      const r = p.size * p.life;
      Glow.draw(ctx, p.x, p.y, r * 3.5, p.color, 0.6);
      ctx.fillRect(p.x - r * 0.8, p.y - r * 0.8, r * 1.6, r * 1.6);
    });
    ctx.globalAlpha = 1;
    ctx.shadowBlur  = 0;
  }

  function spawnDebris(x, y, color, count) {
    count = Math.min(count || 5, MAX_DEBRIS - debrisList.length);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 1.5 + Math.random() * 4;
      const sz = 4 + Math.random() * 9;
      const nv = 3 + Math.floor(Math.random() * 3);
      const verts = [];
      for (let j = 0; j < nv; j++) {
        const va = (j / nv) * Math.PI * 2 + Math.random() * 0.5;
        verts.push({ x: Math.cos(va) * sz * (0.45 + Math.random() * 0.55), y: Math.sin(va) * sz * (0.45 + Math.random() * 0.55) });
      }
      debrisList.push({
        x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.18,
        life: 1,
        decay: 0.012 + Math.random() * 0.018,
        verts, color,
      });
    }
  }

  function drawDebris(ctx) {
    debrisList.forEach(d => {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalAlpha = d.life * 0.9;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(d.verts[0].x, d.verts[0].y);
      for (let i = 1; i < d.verts.length; i++) ctx.lineTo(d.verts[i].x, d.verts[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  }

  function drawExplosions(ctx) {
    explosions.forEach(e => {
      ctx.globalAlpha = calm(e.x, e.y, e.radius);
      if (e.type === 'flash') {
        // White-hot core flash
        const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.radius);
        g.addColorStop(0,   `rgba(255,255,220,${e.life * 0.9})`);
        g.addColorStop(0.3, `rgba(255,200,80,${e.life * 0.5})`);
        g.addColorStop(1,   'rgba(255,100,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'fire') {
        // Orange fireball
        const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.radius);
        g.addColorStop(0,   `rgba(255,160,20,${e.life * 0.75})`);
        g.addColorStop(0.4, `rgba(220,60,0,${e.life * 0.45})`);
        g.addColorStop(0.75,`rgba(80,20,0,${e.life * 0.2})`);
        g.addColorStop(1,   'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill();
      } else {
        // Shockwave ring
        ctx.strokeStyle = `rgba(255,140,40,${e.life * 0.5})`;
        ctx.lineWidth   = 2;
        ctx.shadowColor = '#ff8820';
        ctx.shadowBlur  = 12;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;
      }
    });
    ctx.globalAlpha = 1;
  }

  function clear() { Burst.clear(); list = []; empWaves = []; debrisList = []; explosions = []; damageNumbers = []; words = []; }

  return { shift, calm, initStars, initSpeedLines, spawn, spawnEmpWave, spawnDebris, spawnExplosion, spawnDamageNumber, update, drawStars, drawSpeedLines, drawEmpWaves, drawParticles, drawDebris, drawExplosions, drawDamageNumbers, spawnWord, drawWords, clear,
    get lists() { return [list, debrisList, explosions, damageNumbers, words, empWaves]; }, get debris() { return debrisList; }, get explosions() { return explosions; } };
})();
