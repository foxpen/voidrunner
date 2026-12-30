// ─── VOID RUNNER — UPGRADES (Shop) ───────────────────────────────────────────
// Pick ONE upgrade per round, free of charge. No credits system.

const Upgrades = (() => {
  let showing = false;
  let cards   = [];
  let onPick  = null;
  let animIn  = 0;
  let hovered = -1;
  let title   = 'CHOOSE AN UPGRADE';
  let picked  = false;   // true after user picks a card (prevents double-click)

  const CARD_COUNT = 3;
  let pickedTotal = 0;           // všechny vybrané karty včetně opakovaných
  const ownedStats = new Set();  // stat klíče vlastněných modulů (podmínky evolucí)
  // Zapnuto/vypnuto efekty — podruhé by karta nic neudělala
  const ONE_TIME = new Set(['burnProc', 'explodeProc', 'permMagnet', 'dualFire', 'sideGuns', 'rearGun', 'dashHit', 'split', 'seeker', 'retaliate']);
  const LIFE = new Set(['lives', 'repair', 'nano']);   // v HARDCORE se nenabízejí
  const _needs = evo => Player.single && LIFE.has(evo.needs) ? 'armor' : evo.needs;   // evoluce na životy tam stojí na pancíři
  // V letu bez konce každá další karta na totéž přidá méně, ať se síla nenásobí donekonečna
  const SOFT = { damage: 'damage', fireRate: 'rate', fireRateMult: 'rate', critChance: 'crit', shotSize: 'size' }, stacks = {};
  function _soft(c) {
    const S = CFG.VOYAGE.SOFT, n = Voyage.on && SOFT[c.stat] ? (stacks[SOFT[c.stat]] || 0) : 0; if (n < S.FREE) return c;
    const k = 1 / (1 + (n - S.FREE + 1) * S.FADE);
    return { ...c, k, value: c.value * k, desc: c.desc.replace(/\d+(?=%)/g, v => Math.max(1, Math.round(v * k))).replace(/^\+(\d+) /, (m, v) => `+${(v * k).toFixed(1)} `) };
  }
  function _own(c) { pickedTotal++; taken[c.id] = (taken[c.id] || 0) + 1; if (c.stat) ownedStats.add(c.stat); if (SOFT[c.stat]) stacks[SOFT[c.stat]] = (stacks[SOFT[c.stat]] || 0) + 1; }
  const taken = {};              // id → kolikrát si hráč kartu vzal (karty s max)

  // ── Rozměry karet ───────────────────────────────────────────────────────────
  // Jediný zdroj geometrie: kreslení i zásah myší jdou přes _cardPos
  function _cardDims(W, H) {
    const vertical = W < 560 || (W < 760 && H > W);   // úzké displeje: karty pod sebou
    if (vertical) {
      const gap   = 14;
      const cardW = Math.round(Math.min(W - 32, 440));
      const cardH = Math.round(Utils.clamp((H - 150 - 2 * gap) / 3, 118, 158));
      return { cardW, cardH, gap, vertical };
    }
    const gap   = Math.round(Math.min(30, W * 0.024));
    const cardW = Math.round(Math.min(270, (W - 56 - 2 * gap) / 3));
    const cardH = Math.round(Math.min(cardW * 1.42, H - 130));
    return { cardW, cardH, gap, vertical };
  }

  function _cardPos(i, W, H) {
    const { cardW, cardH, gap, vertical } = _cardDims(W, H);
    if (vertical) {
      const totalH = CARD_COUNT * cardH + (CARD_COUNT - 1) * gap;
      const startY = Math.round(H / 2 - totalH / 2 + 30);   // místo na nadpis
      return { x: Math.round(W / 2 - cardW / 2), y: startY + i * (cardH + gap), cardW, cardH };
    }
    const totalW = CARD_COUNT * cardW + (CARD_COUNT - 1) * gap;
    const startX = Math.round(W / 2 - totalW / 2);
    return { x: startX + i * (cardW + gap), y: Math.round(H / 2 - cardH / 2 + 30), cardW, cardH };
  }

  function _cardAt(mx, my) {
    for (let i = 0; i < cards.length; i++) {
      const { x, y, cardW, cardH } = _cardPos(i, window.innerWidth, window.innerHeight);
      if (mx >= x && mx <= x + cardW && my >= y && my <= y + cardH) return i;
    }
    return -1;
  }

  function _evoCard(c, evo) {
    return {
      ...c, id: `evo_${c.weaponId}`, type: 'evolution', rarity: 'legendary',
      name: evo.name, desc: evo.desc, icon: evo.icon, weight: 20, category: 'safe', minRound: 1,
    };
  }

  // Řádek pod názvem: co karta je a jestli vede k evoluci
  function _kindLabel(card) {
    if (card.type === 'evolution') return { text: 'WEAPON EVOLUTION', color: '#f2c75c' };
    if (card.type === 'weapon') {
      const evo = CFG.EVOLUTIONS[card.weaponId];
      if (card.isLevel && evo) {
        const need = CFG.UPGRADE_CARDS.find(c => c.stat === _needs(evo));
        const has  = ownedStats.has(_needs(evo));
        return { text: `EVOLUTION: LVL 3 + ${need.name}${has ? ' ✓' : ''}`, color: '#f2c75c' };
      }
      return { text: `NEW WEAPON ${Weapons.equipped.length + 1}/${CFG.MAX_WEAPONS}`, color: '#ea8f6c' };
    }
    if (card.type === 'active')   return { text: 'ACTIVE ITEM', color: '#f0c24a' };
    if (card.type === 'ultimate') return { text: 'ULTIMATE', color: '#f2c75c' };
    const id = Object.keys(CFG.EVOLUTIONS).find(k =>
      _needs(CFG.EVOLUTIONS[k]) === card.stat && Weapons.equipped.includes(k) && !Weapons.isEvolved(k));
    if (id && !ownedStats.has(card.stat)) return { text: `EVOLUTION: ${CFG.WEAPONS[id].name}`, color: '#f2c75c' };
    return { text: 'PASSIVE ITEM', color: '#8fb9c4' };
  }

  // ── Pool building ───────────────────────────────────────────────────────────
  function _buildPool(round) {
    const pool = [];
    for (const c of CFG.UPGRADE_CARDS) {
      if (c.type === 'weapon') {
        const lv = (Weapons.levels && Weapons.levels[c.weaponId]) || 0;
        if (lv === 0) {
          // Neodemčená zbraň — běžná unlock karta
          if ((c.minRound || 1) <= round && Weapons.equipped.length < CFG.MAX_WEAPONS) pool.push(c);
        } else if (lv < 3) {
          // Vlastněná zbraň — nabídni level-up (eskalace každé kolo)
          const next = lv + 1;
          pool.push({
            ...c,
            id:     `${c.id}_lv${next}`,
            name:   `${c.name} ·\u00A0LVL\u00A0${next}`,
            desc:   next === 2 ? '+2 damage'
                  : (c.weaponId === 'orbit' ? '+2 orbiting orbs' : '−35% time between shots'),
            rarity: next === 3 ? 'legendary' : 'rare',
            weight: 3,
            category: 'safe',
            isLevel: true,
          });
        } else if (lv === 3) {
          const evo = CFG.EVOLUTIONS[c.weaponId];
          if (evo && ownedStats.has(_needs(evo))) pool.push(_evoCard(c, evo));
        }
        continue;
      }
      if ((c.minRound || 1) > round) continue;
      if (ONE_TIME.has(c.stat) && ownedStats.has(c.stat)) continue;
      if (Player.single && LIFE.has(c.stat)) continue;
      if (c.max && (taken[c.id] || 0) >= c.max) continue;
      if (Voyage.on && (c.stat === 'lives' && Player.maxLives >= CFG.VOYAGE.LIVES && ownedStats.has('lives') || SOFT[c.stat] === 'rate' && Weapons.fireRateMult <= 0.25 || c.stat === 'critChance' && Player.critChance >= 0.8)) continue;   // už by nic nepřidala
      if (c.stat === 'dualFire'   && Weapons.dualFire) continue;
      if (c.stat === 'repair'     && Player.lives >= Player.maxLives) continue;   // není co opravovat
      if (c.stat === 'armor'      && Player.armorMax >= CFG.PLAYER.ARMOR_MAX) continue;
      if (c.stat === 'dashCd'     && Player.dashCdMult < 0.5) continue;
      if (c.stat === 'dashMax'    && Player.dashExtra >= 2) continue;
      if (c.stat === 'orbitCount' && !Weapons.equipped.includes('orbit'))  continue;
      if (c.stat === 'overdrive'  && Weapons.equipped.length < 2)          continue;
      pool.push(_soft(c));
    }
    if (round >= 2) pool.push(...Abilities.cards());
    return pool;
  }

  function _weightedPick(pool, n) {
    if (pool.length <= n) return [...pool];
    const result = [], remaining = [...pool];
    for (let i = 0; i < n && remaining.length > 0; i++) {
      const totalW = remaining.reduce((s, c) => s + (c.weight || 5), 0);
      let r = Math.random() * totalW, idx = 0;
      for (let j = 0; j < remaining.length; j++) {
        r -= (remaining[j].weight || 5);
        if (r <= 0) { idx = j; break; }
      }
      result.push(remaining[idx]);
      remaining.splice(idx, 1);
    }
    return result;
  }

  // ── Category-based selection: 1 safe + 1 synergy + 1 risk ──────────────────
  // Ensures every upgrade offer has structural variety, not just random draws.
  function _categorySplit(pool) {
    const safe    = pool.filter(c => (c.category || 'safe') === 'safe');
    const synergy = pool.filter(c => c.category === 'synergy');
    const risk    = pool.filter(c => c.category === 'risk');

    const picked = new Set();
    const result = [];

    const pickOne = (cat) => {
      const avail = cat.filter(c => !picked.has(c.id));
      if (!avail.length) return null;
      const card = _weightedPick(avail, 1)[0];
      picked.add(card.id);
      return card;
    };

    const safeCard    = pickOne(safe);
    const synergyCard = pickOne(synergy);
    const riskCard    = pickOne(risk);

    if (safeCard)    result.push(safeCard);
    if (synergyCard) result.push(synergyCard);
    if (riskCard)    result.push(riskCard);

    // Fill remaining slots from any category if we're short
    if (result.length < CARD_COUNT) {
      const extras = _weightedPick(pool.filter(c => !picked.has(c.id)), CARD_COUNT - result.length);
      extras.forEach(c => { result.push(c); picked.add(c.id); });
    }

    return result.slice(0, CARD_COUNT);
  }

  // ── Public API ──────────────────────────────────────────────────────────────
  function show(W, H, callback, customTitle, opts) {
    showing = true;
    animIn  = 0;
    picked  = false;
    hovered = -1;
    onPick  = callback;
    title   = customTitle || 'CHOOSE AN UPGRADE';

    const round = (typeof Rounds !== 'undefined') ? Rounds.current : 1;
    let pool = _buildPool(round);
    if (opts && opts.chest) {
      const good = pool.filter(c => c.rarity !== 'common');
      if (good.length >= CARD_COUNT) pool = good;
    }
    cards = _categorySplit(pool);

    const ult = opts && opts.ultimate ? Ultimate.cards() : [];
    if (ult.length) { cards = ult; _setupHandlers(); if (typeof UI !== 'undefined') UI.setCovered('cards', true); return; }

    // Splněná evoluce se nabídne vždy — hráč si ji zasloužil
    const evo = pool.find(c => c.type === 'evolution');
    if (evo && !cards.some(c => c.type === 'evolution')) cards[0] = evo;

    // Po sudých kolech (2/4/6/8) garantuj aspoň jednu zbraňovou kartu
    // (nová zbraň nebo level-up) — build roste předvídatelně
    if (round % 2 === 0 && !cards.some(c => c.type === 'weapon' || c.type === 'evolution')) {
      const wpns = pool.filter(c => c.type === 'weapon' && !cards.some(k => k.id === c.id));
      if (wpns.length) cards[cards.length - 1] = _weightedPick(wpns, 1)[0];
    }

    _setupHandlers();
    if (typeof UI !== 'undefined') UI.setCovered('cards', true);   // HUD pod kartami schovat
  }

  // Alias kept for backward compat
  function showShop(W, H, onBuyCallback, onCloseCallback, customTitle, opts) {
    // Close callback fires at 360ms — AFTER hide() at 320ms — so Upgrades.showing=false
    // before any narrative/round transition begins (prevents frozen cutscene bug)
    show(W, H, card => { onBuyCallback && onBuyCallback(card); if (onCloseCallback) setTimeout(onCloseCallback, 360); }, customTitle, opts);
  }

  function hide() {
    showing = false;
    _removeHandlers();
    if (typeof UI !== 'undefined') UI.setCovered('cards', false);
  }

  // Zkušební let ?try=voyage začíná uprostřed hry, loď proto dostane výbavu, jakou by měla po deseti kolech
  function kit(n, apply) {
    for (let i = 0; i < n; i++) {
      const c = _weightedPick(_buildPool(Math.min(10, 1 + i)), 1)[0]; if (!c) return;
      _own(c); Synergies.addTags(c.tags || []); apply(c);
    }
  }

  // ── Input handlers ──────────────────────────────────────────────────────────
  let _mouseMove, _mouseClick, _keyHandler;

  function _setupHandlers() {
    _removeHandlers();
    _mouseMove = e => {
      if (!showing || picked) return;   // po výběru musí hovered zůstat na vybrané kartě
      hovered = _cardAt(e.clientX, e.clientY);
    };

    _mouseClick = e => {
      if (!showing || picked) return;
      const i = _cardAt(e.clientX, e.clientY);
      if (i >= 0) _pickCard(i);
    };

    _keyHandler = e => {
      if (!showing || picked) return;
      if (e.code === 'Digit1') _pickCard(0);
      if (e.code === 'Digit2') _pickCard(1);
      if (e.code === 'Digit3') _pickCard(2);
      // Esc tu schválně nic nedělá: zavření bez výběru by kolo nikdy nespustilo
      if (e.code === 'ArrowLeft'  || e.code === 'ArrowUp'   || e.code === 'KeyA' || e.code === 'KeyW') _move(-1);
      if (e.code === 'ArrowRight' || e.code === 'ArrowDown' || e.code === 'KeyD' || e.code === 'KeyS') _move(1);
      if (e.code === 'Enter' && hovered >= 0) _pickCard(hovered);
    };

    window.addEventListener('mousemove', _mouseMove);
    window.addEventListener('click',     _mouseClick);
    window.addEventListener('keydown',   _keyHandler);
  }

  function _removeHandlers() {
    window.removeEventListener('mousemove', _mouseMove);
    window.removeEventListener('click',     _mouseClick);
    window.removeEventListener('keydown',   _keyHandler);
  }

  function _move(dir) {
    hovered = hovered < 0 ? (dir > 0 ? 0 : cards.length - 1) : (hovered + dir + cards.length) % cards.length;
  }

  function _pickCard(i) {
    if (i < 0 || i >= cards.length) return;
    if (picked) return;
    picked = true;
    hovered = i;
    const card = cards[i];
    _own(card);

    // Register card tags with the synergy system
    if (typeof Synergies !== 'undefined') Synergies.addTags(card.tags || []);

    if (card.rarity === 'legendary') {
      Audio.sfx('legendary');
      if (typeof screenFlash !== 'undefined') {
        screenFlash.r = 240; screenFlash.g = 149; screenFlash.b = 60; screenFlash.a = 0.35;
      }
    } else if (card.rarity === 'rare') {
      Audio.sfx('rare');
    } else {
      Audio.sfx('upgrade');
    }

    onPick && onPick(card);

    // Short delay so player sees the pick, then auto-close
    setTimeout(() => { hide(); }, 320);
  }

  // ── Update / Draw ───────────────────────────────────────────────────────────
  function update() {
    if (!showing) return;
    if (animIn < 1) animIn = Math.min(1, animIn + 0.06);
    if (!picked) {
      const pad = Input.pad;
      if (pad.left  || pad.up)   _move(-1);
      if (pad.right || pad.down) _move(1);
      if (pad.a) { if (hovered >= 0) _pickCard(hovered); else _move(1); }
    }
  }

  // Vzácnost = jeden tlumený akcent: štítek, druhá tisková vrstva a barva ikony
  const RARITY = {
    common:    { label: 'COMMON',      accent: '#21687b', text: '#efe6d6', icon: '#5d9fb0' },
    rare:      { label: 'RARE',     accent: '#f0953c', text: '#14171a', icon: '#f0953c' },
    legendary: { label: 'LEGENDARY', accent: '#efe6d6', text: '#14171a', icon: '#f2c75c' },
  };
  const TAG_NAMES = {
    kinetic: 'KINETIC', fire: 'FIRE', electric: 'ELECTRIC', explosive: 'EXPLOSIVE',
    crit: 'CRITICAL', armor: 'ARMOR', tech: 'TECH', void: 'VOID',
  };

  function draw(ctx, W, H, frameCount) {
    if (!showing) return;
    const alpha = animIn;
    const { vertical } = _cardDims(W, H);
    const low = vertical || H < 480;

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = `rgba(16, 19, 22, ${0.84 * alpha})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = alpha;

    // Nadpis
    const top = _cardPos(0, W, H).y;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    Utils.fitFont(ctx, title, 700, low ? 28 : 38, 18, Utils.WORD, W - 32);
    ctx.fillStyle = Utils.INK.cream;
    ctx.fillText(title, W / 2, top - (low ? 36 : 50));
    ctx.font = `500 ${low ? 14 : 17}px ${Utils.WORD}`;
    ctx.fillStyle = Utils.INK.dim;
    ctx.fillText(vertical || Input.touchSeen ? 'Tap a card' : 'Click a card, or press 1, 2 or 3', W / 2, top - (low ? 16 : 24));

    cards.forEach((card, i) => {
      const { x, y, cardW, cardH } = _cardPos(i, W, H);
      const isPicked = picked && hovered === i;
      const isHov    = hovered === i && !picked;
      ctx.globalAlpha = alpha * (picked && !isPicked ? 0.25 : 1);
      // Karty se při otevření vysunou zdola, každá o chlup později
      const slide = Math.pow(1 - Math.min(1, alpha * (1.5 - i * 0.2)), 2) * 36;
      Utils.blit(ctx, _cardSprite(card, i, cardW, cardH, vertical, isHov || isPicked), x, y + slide - (isHov && !vertical ? 6 : 0));
    });
    ctx.restore();
  }

  // Celá karta je jeden sprite — za snímek se jen zkopíruje
  function _cardSprite(card, i, w, h, vertical, hot) {
    const kind = _kindLabel(card);
    const key  = `card|${card.id}|${card.desc}|${kind.text}|${i}|${vertical}|${hot}|${Utils.fontVer}`;
    return Utils.sprite(key, w, h, 18, g => {
      const R = RARITY[card.rarity] || RARITY.common, I = Utils.INK;
      if (card.rarity === 'legendary') {   // ještě třetí, zlatá vrstva pod krémovou
        g.fillStyle = I.amber;
        Utils.inkPath(g, hot ? 11 : 8, hot ? 11 : 8, w, h, i + 21, 2); g.fill();
      }
      Utils.paintPanel(g, w, h, {
        seed: i * 5 + 2, line: 4, off: hot ? 8 : 5, accent: R.accent,
        fill: hot ? I.bodyHi : I.body, halftone: Math.min(w, h) * 0.4,
      });
      g.textBaseline = 'alphabetic';
      if (vertical) _paintWide(g, card, kind, R, i, w, h);
      else          _paintTall(g, card, kind, R, i, w, h);
    });
  }

  function _paintLabel(g, R, x, y) {
    g.font = `700 14px ${Utils.WORD}`; g.textAlign = 'left';
    const lw = Math.ceil(g.measureText(R.label).width) + 18;
    g.fillStyle = R.accent;
    Utils.inkPath(g, x, y, lw, 22, 5, 1.6); g.fill();
    g.fillStyle = R.text;
    g.fillText(R.label, x + 9, y + 16);
  }

  function _paintNumber(g, i, xRight, y) {
    g.font = `700 14px ${Utils.NUM}`; g.textAlign = 'right';
    g.fillStyle = 'rgba(239,230,214,0.6)';
    g.fillText(String(i + 1), xRight, y);
  }

  function _paintIconPlate(g, card, R, x, y, w, h, size) {
    g.save();
    Utils.inkPath(g, x, y, w, h, 9, 2.4); g.clip();
    g.fillStyle = '#1f2327'; g.fillRect(x - 4, y - 4, w + 8, h + 8);
    Utils.halftone(g, x, y, w, h, Math.min(w, h) * 0.85, R.accent + '59');
    g.restore();
    Utils.icon(g, card.icon, x + w / 2, y + h / 2, size, R.icon);
  }

  function _paintLines(g, lines, x, y, lh) { lines.forEach((l, n) => g.fillText(l, x, y + n * lh)); return y + lines.length * lh; }

  // Vysoká karta (desktop, tablet na šířku)
  function _paintTall(g, card, kind, R, i, w, h) {
    const p = Math.round(Utils.clamp(w * 0.07, 12, 18)), low = h < 300;
    _paintLabel(g, R, p, p);
    _paintNumber(g, i, w - p - 2, p + 16);

    const plateY = p + 32, plateH = Math.round(h * (low ? 0.22 : 0.3));
    _paintIconPlate(g, card, R, p, plateY, w - p * 2, plateH, Math.min(plateH * 0.7, 80));

    const maxW = w - p * 2 - 4;
    g.textAlign = 'left';
    let y = plateY + plateH + (low ? 22 : 30);
    // Název: raději dva řádky než drobné písmo
    const nSz = Math.round(Utils.clamp(w * 0.09, 16, 24));
    g.font = `700 ${nSz}px ${Utils.WORD}`; g.fillStyle = Utils.INK.cream;
    y = _paintLines(g, Utils.wrap(g, card.name, maxW), p + 2, y, nSz) + (low ? -4 : 0);
    g.font = `700 14px ${Utils.WORD}`; g.fillStyle = kind.color;
    y = _paintLines(g, Utils.wrap(g, kind.text, maxW), p + 2, y, 16) + (low ? 2 : 9);
    const dSz = w < 200 ? 15 : 17;
    g.font = `500 ${dSz}px ${Utils.WORD}`; g.fillStyle = 'rgba(239,230,214,0.92)';
    y = _paintLines(g, Utils.wrap(g, card.desc, maxW), p + 2, y, dSz + 2);

    const tags = _tagText(card);
    if (tags && y < h - p - 14) {
      Utils.fitFont(g, tags, 700, 13, 12, Utils.WORD, maxW);
      g.fillStyle = 'rgba(239,230,214,0.62)';
      g.fillText(tags, p + 2, h - p - 2);
    }
  }

  // Nízká karta (telefon): ikona vlevo, text vpravo
  function _paintWide(g, card, kind, R, i, w, h) {
    const p = 13, plate = Math.round(Math.min(92, w * 0.25));
    _paintIconPlate(g, card, R, p, p, plate, h - p * 2, plate * 0.62);
    const x = p + plate + 12, maxW = w - x - p, big = h >= 145 ? 1 : 0;
    _paintLabel(g, R, x, p);
    _paintNumber(g, i, w - p - 2, p + 16);
    g.textAlign = 'left';
    let y = p + 44 + big * 4;
    Utils.fitFont(g, card.name, 700, 20 + big * 2, 15, Utils.WORD, maxW);
    g.fillStyle = Utils.INK.cream; g.fillText(card.name, x, y);
    y += 17 + big * 2;
    Utils.fitFont(g, kind.text, 700, 14, 12, Utils.WORD, maxW);
    g.fillStyle = kind.color; g.fillText(kind.text, x, y);
    y += 20 + big * 3;
    g.font = `500 ${15 + big}px ${Utils.WORD}`; g.fillStyle = 'rgba(239,230,214,0.92)';
    _paintLines(g, Utils.wrap(g, card.desc, maxW), x, y, 17 + big);
  }

  function _tagText(card) { return (card.tags || []).map(t => TAG_NAMES[t] || t.toUpperCase()).join(' + '); }

  function reset() { pickedTotal = 0; Object.keys(taken).forEach(k => { delete taken[k]; }); Object.keys(stacks).forEach(k => { delete stacks[k]; }); ownedStats.clear(); hide(); cards = []; picked = false; }

  return {
    show, showShop, hide, update, draw, reset, kit,
    get showing()     { return showing; },
    get pickedCount() { return pickedTotal; },
  };
})();
