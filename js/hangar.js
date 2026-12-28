// ─── VOID RUNNER — HANGÁR (meta shop) ───────────────────────────────────────

const Hangar = (() => {
  const LS_CRYSTALS = 'vr_crystals';
  const LS_HANGAR   = 'vr_hangar';

  let _crystals = 0;
  let _levels   = {};
  let _showing  = false;
  let _hoverIdx = 0;
  let _onClose  = null;
  let _buyFlash = {};   // { id: framesLeft }

  // ── Persistence ────────────────────────────────────────────────────────────
  function load() {
    _crystals = parseInt(localStorage.getItem(LS_CRYSTALS) || '0') || 0;
    const saved = JSON.parse(localStorage.getItem(LS_HANGAR) || '{}');
    _levels = {};
    CFG.HANGAR.forEach(item => { _levels[item.id] = saved[item.id] || 0; });
  }

  function save() {
    localStorage.setItem(LS_CRYSTALS, String(_crystals));
    localStorage.setItem(LS_HANGAR, JSON.stringify(_levels));
  }

  function addCrystals(n) {
    load();
    _crystals += Math.round(n);
    save();
  }

  // ── Apply bonuses at run start ──────────────────────────────────────────────
  function applyBonuses() {
    load();
    CFG.HANGAR.forEach(item => {
      const lv = _levels[item.id] || 0;
      if (lv === 0) return;
      switch (item.id) {
        case 'hull':
        case 'engine':
        case 'armor':
        case 'scavenger':
        case 'warhead':
          Player.applyHangarBonus(item.id, lv);
          break;
        case 'cannon':
          // Basic je equipnutý od startu vždy — tenhle slot teď dává dual fire
          Weapons.applyUpgrade({ stat: 'dualFire' });
          Player.applyUpgrade({ stat: 'dualFire' });
          break;
      }
    });
  }

  // ── Show / Hide ─────────────────────────────────────────────────────────────
  function show(onClose) {
    load();
    _showing  = true;
    _hoverIdx = 0;
    _buyFlash = {};
    _onClose  = onClose || null;
    if (typeof UI !== 'undefined') UI.setCovered('hangar', true);

    // Key listeners
    _keyHandler = (e) => {
      if (!_showing) return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        _hoverIdx = (_hoverIdx - 1 + CFG.HANGAR.length) % CFG.HANGAR.length;
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        _hoverIdx = (_hoverIdx + 1) % CFG.HANGAR.length;
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (!e.repeat) _tryBuy(_hoverIdx);   // držený Enter nesmí nakupovat
      } else if (e.key === 'Escape' || e.key === 'h' || e.key === 'H') {
        hide();
      }
    };
    document.addEventListener('keydown', _keyHandler);
    // Kliknutí, které hangár otevřelo, ho nesmí hned zavřít → až další tick
    _clickHandler = e => handleClick(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
    _moveHandler = e => _hoverAt(e.clientX, e.clientY);
    document.addEventListener('mousemove', _moveHandler);
    setTimeout(() => { if (_showing) document.addEventListener('click', _clickHandler); }, 0);
  }

  // Řádek pod myší se rozsvítí a kurzor se změní na ručičku
  function _hoverAt(mx, my) {
    const L = _layout(window.innerWidth, window.innerHeight), inside = r => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;
    const i = L.rows.findIndex(inside);
    if (i >= 0) _hoverIdx = i;
    document.body.classList.toggle('pointing', i >= 0 || inside(L.close));
  }

  // Ovládání gamepadem — volá herní smyčka
  function padInput(pad) {
    if (!_showing) return;
    const n = CFG.HANGAR.length;
    if (pad.up)    _hoverIdx = (_hoverIdx - 1 + n) % n;
    if (pad.down)  _hoverIdx = (_hoverIdx + 1) % n;
    if (pad.a)     _tryBuy(_hoverIdx);
    if (pad.start) hide();
  }

  let _keyHandler = null, _clickHandler = null, _moveHandler = null;

  function hide() {
    _showing = false;
    if (typeof UI !== 'undefined') UI.setCovered('hangar', false);
    if (_keyHandler) { document.removeEventListener('keydown', _keyHandler); _keyHandler = null; }
    if (_clickHandler) { document.removeEventListener('click', _clickHandler); _clickHandler = null; }
    if (_moveHandler) { document.removeEventListener('mousemove', _moveHandler); _moveHandler = null; }
    document.body.classList.remove('pointing');
    if (_onClose) { const cb = _onClose; _onClose = null; cb(); }
  }

  function _tryBuy(idx) {
    const item = CFG.HANGAR[idx];
    if (!item) return;
    const lv   = _levels[item.id] || 0;
    if (lv >= item.maxLevel) return;
    const cost = item.costs[lv];
    if (_crystals < cost) return;
    _crystals -= cost;
    _levels[item.id] = lv + 1;
    save();
    _buyFlash[item.id] = 40;
  }

  // ── Rozvržení ───────────────────────────────────────────────────────────────
  // Společné pro kreslení i kliknutí, aby se nerozešly
  function _layout(W, H) {
    const narrow = W < 620;                  // telefon na výšku
    const cols   = !narrow && H < 560 ? 2 : 1;   // telefon na šířku: dva sloupce
    const low    = H < 560;
    const panW = Math.round(cols === 2 ? Math.min(W - 32, 860) : Math.min(W - 24, 700));
    const panH = Math.round(Math.min(H - (low ? 20 : 40), narrow ? 720 : 640));
    const panX = Math.round(W / 2 - panW / 2), panY = Math.round(H / 2 - panH / 2);
    const pad  = narrow ? 14 : 24;
    const head = low ? 58 : 92, foot = low ? 28 : narrow ? 54 : 44;
    const n = CFG.HANGAR.length, rowsN = Math.ceil(n / cols), gap = low ? 7 : 10;
    const rowW = Math.floor((panW - pad * 2 - (cols - 1) * 12) / cols);
    const rowH = Math.floor((panH - head - foot - (rowsN - 1) * gap) / rowsN);
    const rows = CFG.HANGAR.map((_, i) => ({
      x: panX + pad + (i % cols) * (rowW + 12),
      y: panY + head + Math.floor(i / cols) * (rowH + gap),
      w: rowW, h: rowH,
    }));
    const close = { x: panX + panW - pad - 36, y: panY + (low ? 10 : 18), w: 40, h: 40 };
    return { narrow, low, cols, panX, panY, panW, panH, pad, rows, close };
  }

  // ── Draw ────────────────────────────────────────────────────────────────────
  function draw(ctx, W, H, frameCount) {
    if (!_showing) return;
    const L = _layout(W, H), I = Utils.INK;

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(16,19,22,0.78)';
    ctx.fillRect(0, 0, W, H);
    Utils.panel(ctx, L.panX, L.panY, L.panW, L.panH, { seed: 11, line: 5, off: 7, fill: '#262a2f', halftone: 0 });

    // Hlavička: název vlevo, krystaly hned pod ním (nebo vedle), křížek vpravo
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    const hx = L.panX + L.pad + 2;
    ctx.font = `700 ${L.low ? 26 : 36}px ${Utils.WORD}`;
    ctx.fillStyle = I.cream;
    ctx.fillText('HANGAR', hx, L.panY + (L.low ? 38 : 48));
    const cx = L.low ? hx + 120 : hx, cy = L.panY + (L.low ? 37 : 74);
    ctx.font = `700 17px ${Utils.WORD}`; ctx.fillStyle = '#ff8f7a';
    ctx.fillText(`◆ ${_crystals} crystals`, cx, cy);
    Utils.panel(ctx, L.close.x, L.close.y, L.close.w - 4, L.close.h - 4, { seed: 4, off: 0, flat: true, fill: I.bodyHi });
    ctx.strokeStyle = I.cream; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    const mx = L.close.x + 18, my = L.close.y + 18;
    ctx.beginPath(); ctx.moveTo(mx - 6, my - 6); ctx.lineTo(mx + 6, my + 6); ctx.moveTo(mx + 6, my - 6); ctx.lineTo(mx - 6, my + 6); ctx.stroke();

    CFG.HANGAR.forEach((item, i) => _drawRow(ctx, item, i, L.rows[i]));

    // Nápověda
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(239,230,214,0.66)';
    const hint = L.narrow || Input.touchSeen ? 'Tap a row to buy an upgrade' : 'Click, or pick with the arrow keys and confirm with Enter. Esc closes the hangar.';
    Utils.fitFont(ctx, hint, 500, 15, 12, Utils.WORD, L.panW - L.pad * 2);
    ctx.fillText(hint, W / 2, L.panY + L.panH - (L.low ? 11 : 18));
    ctx.restore();
  }

  function _drawRow(ctx, item, i, r) {
    const I = Utils.INK;
    const lv = _levels[item.id] || 0, maxed = lv >= item.maxLevel;
    const cost = maxed ? 0 : item.costs[lv], canAfford = !maxed && _crystals >= cost;
    const hover = i === _hoverIdx, flash = _buyFlash[item.id] > 0;
    if (flash) _buyFlash[item.id]--;

    Utils.panel(ctx, r.x, r.y, r.w, r.h, {
      seed: i + 2, line: 2.5, off: hover ? 4 : 0, accent: flash ? I.gold : I.amber,
      fill: flash ? '#4d5259' : hover ? I.bodyHi : I.body, halftone: Math.min(r.h * 0.7, 40),
    });

    const small = r.h < 74, midY = r.y + r.h / 2;
    const icon = Math.min(38, r.h * 0.52), nameX = r.x + 18 + icon + 12;
    const tagW = 72, tagH = 30, tagX = r.x + r.w - tagW - 12;
    const maxW = tagX - nameX - 8;
    Utils.icon(ctx, item.icon, r.x + 16 + icon / 2, midY, icon, maxed ? '#5d9fb0' : I.amber);

    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = `500 ${small ? 13 : 15}px ${Utils.WORD}`;
    const lines = Utils.wrap(ctx, item.desc, maxW).slice(0, 2), lh = small ? 14 : 16;
    // Blok textu (název + popis + tečky) vycentrovat v řádku
    const dots = small ? 0 : 14;
    let y = midY - (18 + lines.length * lh + dots) / 2 + 14;
    ctx.fillStyle = I.dim;
    lines.forEach((l, n) => ctx.fillText(l, nameX, y + lh + 2 + n * lh));
    Utils.fitFont(ctx, item.name, 700, small ? 17 : 20, 14, Utils.WORD, maxW);
    ctx.fillStyle = I.cream;
    ctx.fillText(item.name, nameX, y);

    // Úrovně: koupené = jantar, volné = prázdný inkoust
    const px = small ? tagX + tagW / 2 - item.maxLevel * 9 + 2 : nameX, py = small ? midY + 13 : y + 2 + lines.length * lh + 9;
    for (let d = 0; d < item.maxLevel; d++) {
      ctx.fillStyle = I.line; ctx.fillRect(px + d * 18 - 1, py - 1, 16, 7);
      ctx.fillStyle = d < lv ? I.amber : '#4a5057'; ctx.fillRect(px + d * 18, py, 14, 5);
    }

    // Cenovka
    const ty = small ? midY - 22 : midY - tagH / 2;
    Utils.panel(ctx, tagX, ty, tagW, tagH, {
      seed: 6, line: 2, off: 0, flat: true, fill: maxed ? I.petrol : canAfford ? I.amber : '#23272b',
    });
    ctx.textAlign = 'center'; ctx.font = `700 16px ${Utils.WORD}`;
    ctx.fillStyle = maxed ? I.cream : canAfford ? I.line : 'rgba(239,230,214,0.6)';
    ctx.fillText(maxed ? 'MAX' : `◆ ${cost}`, tagX + tagW / 2, ty + tagH / 2 + 5);
  }

  // Mouse click support
  function handleClick(mx, my, W, H) {
    if (!_showing) return;
    const L = _layout(W, H);
    const inside = r => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;
    if (inside(L.close)) { hide(); return; }
    const i = L.rows.findIndex(inside);
    if (i >= 0) { _hoverIdx = i; _tryBuy(i); return; }
    // Klik mimo panel zavírá
    if (!inside({ x: L.panX, y: L.panY, w: L.panW, h: L.panH })) hide();
  }

  return {
    get showing()  { return _showing; },
    get crystals() { return _crystals; },
    get affordable() { return CFG.HANGAR.some(i => { const lv = _levels[i.id] || 0; return lv < i.maxLevel && i.costs[lv] <= _crystals; }); },
    load, save, addCrystals, applyBonuses, show, hide, draw, handleClick, padInput,
  };
})();
