// ── ONBOARDING OVERLAY ──────────────────────────────────────────────────────
// Self-contained module. Call Onboarding.start(callback) to show the overlay,
// callback is fired after the player finishes and "LETĚT" is clicked.

const Onboarding = (() => {

  // ── DATA ──────────────────────────────────────────────────────────────────
  const SHIPS = [
    {
      id: 'scout',
      name: 'SCOUT',
      desc: 'Fast and nimble.\nGreat for dodging.',
      color: '#5cd6c0',
      stats: { speed: 0.9, armor: 0.3, firepower: 0.5 },
      shape: 'scout',
    },
    {
      id: 'fighter',
      name: 'FIGHTER',
      desc: 'A balanced ship.\nSuits every pilot.',
      color: '#4aaee6',
      stats: { speed: 0.6, armor: 0.6, firepower: 0.8 },
      shape: 'fighter',
    },
    {
      id: 'tank',
      name: 'FORTRESS',
      desc: 'Slow but tough.\nTakes more hits.',
      color: '#7fdcae',
      stats: { speed: 0.35, armor: 0.95, firepower: 0.6 },
      shape: 'tank',
    },
  ];

  const MODES = [
    {
      id: 'story',
      name: 'STORY',
      icon: '🌌',
      desc: '10 rounds of rising\ndifficulty.\nA final boss fight.',
      color: '#5cd6c0',
    },
    {
      id: 'endless',
      name: 'ENDLESS',
      icon: '♾️',
      desc: 'No rounds, no end.\nFuel, parts, boss, jump.\nThe swarm only grows.',
      color: '#f0953c',
    },
    {
      id: 'hardcore',
      name: 'HARDCORE',
      icon: '💀',
      desc: 'The story on one life.\nNothing adds another.\nOnly armor and shields.',
      color: '#e2604c',
    },
  ];

  // ── STATE ─────────────────────────────────────────────────────────────────
  let _onComplete   = null;
  let _currentScreen = null;
  let _selectedShip = null;
  let _selectedMode = null;
  let _playerName   = '';

  // ── SHIP CANVAS STATE ─────────────────────────────────────────────────────
  let _shipCanvas = null;
  let _shipCtx    = null;
  let _ssW = 0, _ssH = 0;
  let _ssShips   = [];
  let _ssActive  = false;
  let _ssChosen  = -1;
  let _ssHovered = -1;
  let _ssFrame   = 0;
  let _ssRafId   = null;

  // ── OVERLAY HELPERS ───────────────────────────────────────────────────────
  function _overlay()  { return document.getElementById('onboarding-overlay'); }
  function _el(id)     { return document.getElementById(id); }

  function _showScreen(id) {
    if (_currentScreen) {
      const prev = _el('ob-' + _currentScreen);
      if (prev) prev.classList.remove('ob-active');
    }
    _currentScreen = id;
    const next = _el('ob-' + id);
    if (next) next.classList.add('ob-active');
    // Back button visibility
    const back = _el('ob-btn-back');
    if (back) {
      back.classList.add('ob-back-visible');
      back.textContent = id === 'name' ? '← MENU' : '← BACK';
    }
  }

  function _fadeTo(fn) {
    const f = _el('ob-fade');
    if (!f) { fn(); return; }
    f.style.transition = 'opacity 0.5s ease';
    f.classList.add('ob-black');
    setTimeout(() => {
      fn();
      f.style.transition = 'opacity 0.7s ease';
      f.classList.remove('ob-black');
    }, 600);
  }

  // ── SHIP CANVAS FUNCTIONS ─────────────────────────────────────────────────
  function _ssResize() {
    if (!_shipCanvas) return;
    _ssW = _shipCanvas.width  = _shipCanvas.offsetWidth  || window.innerWidth;
    _ssH = _shipCanvas.height = _shipCanvas.offsetHeight || window.innerHeight;
  }

  // Telefon na výšku: jedna loď nahoře, dvě pod ní. Jinak tři vedle sebe.
  function _ssTargetPos(i) {
    if (_ssW < 600) {
      return [{ x: _ssW * 0.26, y: _ssH * 0.30 }, { x: _ssW * 0.50, y: _ssH * 0.52 }, { x: _ssW * 0.74, y: _ssH * 0.30 }][i];
    }
    return { x: _ssW * 0.5 + (i - 1) * Math.min(_ssW * 0.27, 340), y: _ssH * 0.4 };
  }
  function _ssSize() { return _ssW < 600 ? Math.min(_ssW * 0.17, _ssH * 0.09) : Math.min(_ssW * 0.085, _ssH * 0.15); }
  function _ssStartPos(i) { return { x: _ssTargetPos(i).x + (i - 1) * _ssW * 0.3, y: _ssH * 1.25 }; }
  function _ssAt(mx, my) {
    const r = _ssSize() * 1.45;
    return _ssShips.findIndex(s => Math.hypot(mx - s.x, my - s.y - r * 0.2) < r);
  }

  function _startShipSelect() {
    _ssActive  = true;
    _ssChosen  = -1;
    _ssHovered = -1;
    _ssFrame   = 0;
    if (typeof BG !== 'undefined') BG.showSwarm(false);
    // Explicitly show title/sub (may have been hidden from a previous call)
    const titleEl = _el('ob-ship-title');
    const subEl   = _el('ob-ship-sub');
    if (titleEl) titleEl.style.display = '';
    if (subEl)   subEl.style.display   = '';
    document.addEventListener('keydown', _ssOnKey);

    _ssShips = SHIPS.map((def, i) => { const p = _ssStartPos(i); return { x: p.x, y: p.y, y0: p.y, alpha: 0, hover: 0 }; });

    _shipCanvas.classList.add('ob-ss-active');
    _el('ob-ship-title').classList.add('ob-show');
    _el('ob-ship-sub').classList.add('ob-show');

    _shipCanvas.addEventListener('mousemove', _ssOnMove);
    _shipCanvas.addEventListener('click',     _ssOnClick);
    _shipCanvas.addEventListener('touchstart', _ssOnTouch, { passive: true });

    _ssLoop();
  }

  function _stopShipSelect() {
    _ssActive = false;
    if (typeof BG !== 'undefined') BG.showSwarm(true);
    if (typeof GFX !== 'undefined') GFX.showroom = null;
    document.removeEventListener('keydown', _ssOnKey);
    if (_ssRafId) { cancelAnimationFrame(_ssRafId); _ssRafId = null; }
    _shipCanvas.classList.remove('ob-ss-active');
    const titleEl = _el('ob-ship-title');
    const subEl   = _el('ob-ship-sub');
    if (titleEl) { titleEl.classList.remove('ob-show'); titleEl.style.display = 'none'; }
    if (subEl)   { subEl.classList.remove('ob-show');   subEl.style.display   = 'none'; }
    _shipCanvas.removeEventListener('mousemove', _ssOnMove);
    _shipCanvas.removeEventListener('click',     _ssOnClick);
    _shipCanvas.removeEventListener('touchstart', _ssOnTouch);
    if (_shipCtx) _shipCtx.clearRect(0, 0, _ssW, _ssH);
  }

  function _ssOnMove(e) { if (_ssActive) _ssHovered = _ssAt(e.clientX, e.clientY); }
  function _ssOnTouch(e) { const i = _ssAt(e.touches[0].clientX, e.touches[0].clientY); if (i >= 0) _ssPickShip(i); }
  function _ssOnClick(e) { const i = _ssAt(e.clientX, e.clientY); if (i >= 0) _ssPickShip(i); }
  function _ssOnKey(e) {
    if (!_ssActive) return;
    const d = e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : 0;
    if (d) _ssPickShip(((_ssChosen < 0 ? 1 - d : _ssChosen) + d + SHIPS.length) % SHIPS.length);
    else if (e.code === 'Enter' && _ssChosen >= 0) { e.preventDefault(); _el('ob-btn-fly').click(); }
  }

  // Volba se dá do startu libovolně měnit
  function _ssPickShip(i) {
    if (_ssChosen !== i && typeof Audio !== 'undefined' && Audio.sfx) Audio.sfx('pickup');
    _ssChosen = i; _selectedShip = SHIPS[i].id;
    const btn = _el('ob-btn-fly');
    if (btn) btn.classList.add('ob-ready');
  }

  function _tickShipSelect() {
    _ssFrame++;
    _ssShips.forEach((s, i) => {
      const t = _ssTargetPos(i), wait = _ssFrame > i * 9 ? 1 : 0;
      s.y0 += (t.y - s.y0) * 0.065 * wait; s.x += (t.x - s.x) * 0.065 * wait;
      s.y = s.y0 + Math.sin(_ssFrame * 0.025 + i * 2) * 5;
      s.alpha = Math.min(1, s.alpha + 0.03 * wait);
      const want = _ssChosen === i ? 1 : _ssHovered === i ? 0.6 : 0;
      s.hover += (want - s.hover) * 0.12;
    });
  }

  function _drawShipSelect() {
    const ctx = _shipCtx, I = Utils.INK, z = _ssSize(), show = _ssChosen >= 0 ? _ssChosen : _ssHovered;
    ctx.clearRect(0, 0, _ssW, _ssH);
    const three = typeof GFX !== 'undefined' && GFX.on;
    if (three) GFX.showroom = _ssShips.map((s, i) => ({ id: SHIPS[i].id, x: s.x, y: s.y, s: z, hover: s.hover }));
    _ssShips.forEach((s, i) => {
      const ship = SHIPS[i], ny = s.y0 + z * (_ssW < 600 ? 1.55 : 1.75);
      ctx.globalAlpha = s.alpha;
      if (!three) _ssDrawShip(ctx, ship, s.x, s.y, s.hover > 0.4, Math.random(), _ssFrame);
      ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      ctx.font = `700 ${_ssW < 600 ? 17 : 22}px ${Utils.WORD}`;
      ctx.strokeStyle = I.line; ctx.lineWidth = 5; ctx.strokeText(ship.name, s.x, ny);
      ctx.fillStyle = i === show ? I.amber : I.cream; ctx.fillText(ship.name, s.x, ny);
      if (_ssChosen === i) { const w = ctx.measureText(ship.name).width; ctx.fillRect(s.x - w / 2, ny + 8, w, 4); }
      ctx.globalAlpha = 1;
    });
    if (show >= 0) _ssDrawStats(ctx, SHIPS[show], _ssW, _ssH);
  }

  function _ssLoop() {
    if (!_ssActive) return;
    _tickShipSelect();
    _drawShipSelect();
    _ssRafId = requestAnimationFrame(_ssLoop);
  }

  // ── SHIP DRAWING ──────────────────────────────────────────────────────────
  function _shipCfg(shape) {
    return {
      scout:   { sw: 1.0,  sh: 1.15, noseH: 1.15 },
      fighter: { sw: 1.0,  sh: 1.0,  noseH: 1.0  },
      tank:    { sw: 1.25, sh: 0.85, noseH: 0.75  },
    }[shape] || { sw: 1.0, sh: 1.0, noseH: 1.0 };
  }

  function _ssDrawShip(ctx, ship, ox, oy, highlighted, exhaustFlicker, frame) {
    const cfg = _shipCfg(ship.shape);
    const sc  = ship.color;
    const pw  = 42 * cfg.sw;
    const ph  = 56 * cfg.sh;

    ctx.save();
    ctx.translate(ox, oy);

    // Outer halo
    const halo = ctx.createRadialGradient(0, 0, pw * 0.3, 0, 0, pw * (highlighted ? 3.0 : 2.0));
    halo.addColorStop(0, sc + (highlighted ? '44' : '22'));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, pw * 3.0, 0, Math.PI * 2); ctx.fill();

    ctx.shadowColor = sc;
    ctx.shadowBlur  = highlighted ? 28 : 18;

    // Outer wing panels
    ctx.fillStyle   = '#23343c';
    ctx.strokeStyle = sc + (highlighted ? 'cc' : '77');
    ctx.lineWidth   = highlighted ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(-pw*0.55, ph*0.08); ctx.lineTo(-pw*1.35, ph*0.42);
    ctx.lineTo(-pw*1.1,  ph*0.62); ctx.lineTo(-pw*0.55, ph*0.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo( pw*0.55, ph*0.08); ctx.lineTo( pw*1.35, ph*0.42);
    ctx.lineTo( pw*1.1,  ph*0.62); ctx.lineTo( pw*0.55, ph*0.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Main hull
    ctx.fillStyle   = '#2a4048';
    ctx.strokeStyle = sc;
    ctx.lineWidth   = highlighted ? 2 : 1.5;
    ctx.shadowBlur  = highlighted ? 28 : 18;
    ctx.beginPath();
    ctx.moveTo(0,           -ph*cfg.noseH);
    ctx.lineTo(-pw*0.28,   -ph*0.4);
    ctx.lineTo(-pw*0.55,    ph*0.08);
    ctx.lineTo(-pw*0.72,    ph*0.48);
    ctx.lineTo(-pw*0.42,    ph*0.58);
    ctx.lineTo(-pw*0.18,    ph*0.48);
    ctx.lineTo(0,            ph*0.58);
    ctx.lineTo( pw*0.18,    ph*0.48);
    ctx.lineTo( pw*0.42,    ph*0.58);
    ctx.lineTo( pw*0.72,    ph*0.48);
    ctx.lineTo( pw*0.55,    ph*0.08);
    ctx.lineTo( pw*0.28,   -ph*0.4);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Fuselage stripe
    ctx.fillStyle = sc + '33'; ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(0,          -ph*0.75); ctx.lineTo(-pw*0.22, ph*0.05);
    ctx.lineTo(-pw*0.12,   ph*0.35);  ctx.lineTo(0,        ph*0.45);
    ctx.lineTo( pw*0.12,   ph*0.35);  ctx.lineTo( pw*0.22, ph*0.05);
    ctx.closePath(); ctx.fill();

    // Engine pods
    ctx.fillStyle = '#1c2b32'; ctx.strokeStyle = sc + 'aa'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(-pw*0.6, ph*0.3, pw*0.18, ph*0.22,  0.2, 0, Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse( pw*0.6, ph*0.3, pw*0.18, ph*0.22, -0.2, 0, Math.PI*2); ctx.fill(); ctx.stroke();

    // Cockpit
    ctx.fillStyle = '#14191c'; ctx.strokeStyle = sc + 'cc'; ctx.lineWidth = 1;
    ctx.shadowColor = sc; ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0,          -ph*0.72*cfg.noseH);
    ctx.lineTo(-pw*0.2,   -ph*0.18);
    ctx.lineTo(0,           ph*0.05);
    ctx.lineTo( pw*0.2,   -ph*0.18);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = sc + 'cc'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(0, -ph*0.3, 3.5, 0, Math.PI*2); ctx.fill();

    // Accent lines
    ctx.shadowBlur = 0; ctx.strokeStyle = sc + '44'; ctx.lineWidth = 1;
    [-1, 1].forEach(side => {
      ctx.beginPath(); ctx.moveTo(side*pw*0.3, -ph*0.15); ctx.lineTo(side*pw*0.65, ph*0.35); ctx.stroke();
    });

    // Wing-tip lights
    const bl = Math.floor(frame / 18) % 2;
    ctx.shadowBlur = 12;
    ctx.fillStyle = bl ? '#e2604c' : '#e2604c22';
    ctx.beginPath(); ctx.arc(-pw*1.3, ph*0.44, 3, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = bl ? '#7fcf9a' : '#7fcf9a22';
    ctx.beginPath(); ctx.arc( pw*1.3, ph*0.44, 3, 0, Math.PI*2); ctx.fill();

    // Engine exhaust
    ctx.shadowBlur = 0;
    const fl  = (12 + exhaustFlicker * 20) * (highlighted ? 1.4 : 1);
    const flC = highlighted ? sc : sc + 'aa';
    const exGrad = ctx.createLinearGradient(0, ph*0.58, 0, ph*0.58 + fl);
    exGrad.addColorStop(0, flC);
    exGrad.addColorStop(1, 'rgba(24,90,110,0)');
    ctx.fillStyle = exGrad;
    ctx.beginPath(); ctx.moveTo(-6, ph*0.58); ctx.lineTo(0, ph*0.58+fl); ctx.lineTo(6, ph*0.58);
    ctx.closePath(); ctx.fill();
    // Side engine exhausts
    const fl2 = (6 + exhaustFlicker * 10) * (highlighted ? 1.3 : 1);
    [-pw*0.42, pw*0.42].forEach(ex => {
      const eg2 = ctx.createLinearGradient(ex, ph*0.58, ex, ph*0.58 + fl2);
      eg2.addColorStop(0, sc + '99'); eg2.addColorStop(1, 'rgba(24,90,110,0)');
      ctx.fillStyle = eg2;
      ctx.beginPath(); ctx.moveTo(ex-3.5, ph*0.58); ctx.lineTo(ex, ph*0.58+fl2); ctx.lineTo(ex+3.5, ph*0.58);
      ctx.closePath(); ctx.fill();
    });

    ctx.restore();
  }

  function _ssDrawStats(ctx, ship, W, H) {
    const I = Utils.INK, narrow = W < 600, pw = Math.min(560, W - 28), ph = 118, px = W / 2 - pw / 2;
    const py = _el('ob-btn-fly').offsetTop - ph - 16;   // vždy nad tlačítkem
    Utils.panel(ctx, px, py, pw, ph, { seed: 5, line: 3, off: 4 });
    ctx.textAlign = 'left';
    ctx.font = `700 21px ${Utils.WORD}`; ctx.fillStyle = I.amber; ctx.fillText(ship.name, px + 18, py + 34);
    ctx.font = `500 ${narrow ? 14 : 17}px ${Utils.WORD}`; ctx.fillStyle = I.cream;
    ship.desc.split('\n').forEach((l, i) => ctx.fillText(l, px + 18, py + 60 + i * 21));
    const bx = px + pw * (narrow ? 0.5 : 0.46), bw = pw - (bx - px) - 22, lab = narrow ? 66 : 84;
    [['Speed', 'speed'], ['Armor', 'armor'], ['Palba', 'firepower']].forEach(([name, key], i) => {
      const y = py + 34 + i * 28;
      ctx.font = `600 ${narrow ? 14 : 16}px ${Utils.WORD}`; ctx.fillStyle = I.cream; ctx.fillText(name, bx, y);
      for (let k = 0; k < 8; k++) {
        const w = (bw - lab) / 8;
        ctx.fillStyle = k < Math.round(ship.stats[key] * 8) ? I.amber : '#4a5057';
        ctx.fillRect(bx + lab + k * w, y - 11, w - 3, 11);
      }
    });
  }

  // ── MODE BUILDER ──────────────────────────────────────────────────────────
  function _buildModes() {
    const row = _el('ob-modes-row');
    if (!row) return;
    row.innerHTML = '';
    MODES.forEach(mode => {
      const card = document.createElement('div');
      card.className = 'ob-mode-card';
      card.style.setProperty('--ob-mode-color', mode.color);
      card.innerHTML = `
        <div class="ob-mode-icon">${mode.icon}</div>
        <div class="ob-mode-name">${mode.name}</div>
        <div class="ob-mode-desc">${mode.desc.replace(/\n/g, '<br>')}</div>
      `;
      card.addEventListener('click', () => {
        row.querySelectorAll('.ob-mode-card').forEach(c => c.classList.remove('ob-selected'));
        card.classList.add('ob-selected');
        _selectedMode = mode.id;
        const btn = _el('ob-btn-launch');
        if (btn) btn.classList.add('ob-ready');
      });
      row.appendChild(card);
    });
  }

  // ── EVENT WIRING ──────────────────────────────────────────────────────────
  function _wireEvents() {
    // NAME — confirm → goes to MODE
    const btnNameNext = _el('ob-btn-name-next');
    if (btnNameNext) {
      btnNameNext.addEventListener('click', _goToMode);
    }
    const nameInput = _el('ob-name-input');
    if (nameInput) {
      nameInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') _goToMode();
      });
    }

    // MODE — next → goes to SHIP selection
    const btnLaunch = _el('ob-btn-launch');
    if (btnLaunch) {
      btnLaunch.addEventListener('click', () => {
        if (!_selectedMode) return;
        _fadeTo(() => {
          _showScreen('ship');
          _ssResize();
          _startShipSelect();
        });
      });
    }

    // SHIP — LETĚT → save + start game directly (no page reload)
    const btnFly = _el('ob-btn-fly');
    if (btnFly) {
      btnFly.addEventListener('click', () => {
        if (!_selectedShip) return;
        btnFly.classList.remove('ob-ready');
        localStorage.setItem('vr_player', JSON.stringify({
          name: _playerName,
          ship: _selectedShip,
          mode: _selectedMode,
        }));
        // Fade out overlay then start game directly
        const fade = _el('ob-fade');
        if (fade) {
          fade.style.transition = 'opacity 0.4s ease';
          fade.classList.add('ob-black');
          setTimeout(() => {
            _stopShipSelect();
            _hide();
            if (_onComplete) _onComplete();
          }, 420);
        } else {
          _stopShipSelect();
          _hide();
          if (_onComplete) _onComplete();
        }
      });
    }

    // BACK button — prev map updated for new order
    const btnBack = _el('ob-btn-back');
    if (btnBack) {
      btnBack.addEventListener('click', () => {
        const prev = { 'mode': 'name', 'ship': 'mode' };
        const p = prev[_currentScreen];
        if (!p) { _hide(); goToMenu(); return; }   // z první obrazovky zpět do menu
        if (_currentScreen === 'ship') {
          _stopShipSelect();
          _el('ob-btn-fly').classList.remove('ob-ready');
          _selectedShip = null;
          _fadeTo(() => _showScreen(p));
        } else {
          _fadeTo(() => _showScreen(p));
        }
      });
    }

    // Resize
    window.addEventListener('resize', () => {
      if (_ssActive) _ssResize();
    });
  }

  function _goToMode() {
    const input = _el('ob-name-input');
    const val   = input ? input.value.trim().toUpperCase() : '';
    if (!val) { if (input) input.focus(); return; }
    _playerName = val;
    _fadeTo(() => {
      _buildModes();
      _showScreen('mode');
    });
  }

  // ── SHOW / HIDE ───────────────────────────────────────────────────────────
  function _show() {
    const ov = _overlay();
    if (!ov) return;
    ov.classList.add('ob-visible');
    // Reset state
    _currentScreen = null;
    _selectedShip  = null;
    _selectedMode  = null;
    _playerName    = '';
    const inp = _el('ob-name-input');
    if (inp) inp.value = Utils.loadJSON('vr_player', {}).name || '';
    const btnFly = _el('ob-btn-fly');
    if (btnFly) btnFly.classList.remove('ob-ready');
    const btnLaunch = _el('ob-btn-launch');
    if (btnLaunch) btnLaunch.classList.remove('ob-ready');
    // Grab canvas refs
    _shipCanvas = _el('ship-canvas-ob');
    if (_shipCanvas) _shipCtx = _shipCanvas.getContext('2d');
    _ssResize();
    // Show name screen first
    _fadeTo(() => _showScreen('name'));
  }

  function _hide() {
    const ov = _overlay();
    if (ov) ov.classList.remove('ob-visible');
    _stopShipSelect();
    // Reset back button
    const back = _el('ob-btn-back');
    if (back) back.classList.remove('ob-back-visible');
  }

  // ── PUBLIC API ────────────────────────────────────────────────────────────
  let _eventsWired = false;

  function start(onCompleteCallback) {
    _onComplete = onCompleteCallback || null;
    if (!_eventsWired) {
      _eventsWired = true;
      _wireEvents();
    }
    _show();
  }

  function stop() {
    _hide();
  }

  return { start, stop };

})();
