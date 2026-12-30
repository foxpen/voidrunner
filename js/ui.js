// ─── VOID RUNNER — UI ───────────────────────────────────────────────────────

const UI = (() => {
  // DOM refs
  const scoreVal   = document.getElementById('score-value');
  const highVal    = document.getElementById('highscore-value');
  const scoreDisp  = document.getElementById('score-display');
  const highDisp   = document.getElementById('highscore-display');
  const puHud      = document.getElementById('powerup-hud');
  const pickupNote = document.getElementById('pickup-notify');
  const gpIndicator = document.getElementById('gamepad-indicator');
  const gpText     = document.getElementById('gamepad-text');
  const startScreen = document.getElementById('start-screen');
  const gameOverScreen = document.getElementById('game-over-screen');
  const finalScore  = document.getElementById('final-score');
  const statsRow    = document.getElementById('stats-row');
  const newRecord   = document.getElementById('new-record');
  const roundDisp   = document.getElementById('round-display');
  const bossBar     = document.getElementById('boss-bar-wrap');
  const bossHpFill  = document.getElementById('boss-hp-fill');
  const bossLabel   = document.getElementById('boss-label');

  let _roundHtml = '';
  let _notifyT = 0;

  // Power-up HUD slot refs
  const puSlots = {};
  for (const [key, def] of Object.entries(CFG.POWERUPS)) {
    const el = document.getElementById('pu-' + key);
    if (el) puSlots[key] = { el, timer: el.querySelector('.pu-timer') };
  }

  function showGame() {
    startScreen.classList.add('hidden');
    gameOverScreen.classList.remove('visible');
    scoreDisp.classList.add('visible');
    highDisp.classList.add('visible');
    puHud.classList.add('visible');
    gpIndicator.classList.add('visible');
    if (roundDisp) roundDisp.classList.add('visible');
  }

  function showMenu() {
    startScreen.classList.remove('hidden');
    gameOverScreen.classList.remove('visible');
    scoreDisp.classList.remove('visible');
    highDisp.classList.remove('visible');
    puHud.classList.remove('visible');
    if (roundDisp) roundDisp.classList.remove('visible');
    if (bossBar) bossBar.classList.remove('visible');
    updateLeaderboard();
  }

  // r: { score, highScore, isNew, won, crystals, kills, level, round, frames, damage }
  function showGameOver(r) {
    finalScore.textContent = r.score.toLocaleString('en-US');
    document.getElementById('go-title').textContent = r.won ? 'VICTORY' : r.system ? (Voyage.fresh ? 'LOST IN THE VOID' : 'LOST BEYOND THE EDGE') : 'GAME OVER';
    gameOverScreen.classList.toggle('won', !!r.won);
    const sec  = Math.floor(r.frames / 60);
    const time = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    statsRow.innerHTML = [
      r.system ? ['System', r.system] : ['Round', r.round], ['Time', time], ['Kills', r.kills], ['Level', r.level], ['Crystals', `+${r.crystals}`],
    ].map(([k, v]) => `<span><b>${v}</b>${k}</span>`).join('');

    // Poškození po zbraních — ukáže, co v buildu opravdu táhlo
    const rows  = Object.entries(r.damage).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const max   = rows.length ? rows[0][1] : 1;
    document.getElementById('dmg-table').innerHTML = rows.map(([id, d]) => {
      const name = Weapons.isEvolved(id) ? CFG.EVOLUTIONS[id].name : CFG.WEAPONS[id].name;
      return `<div class="dmg-row"><span>${name}</span>
        <i style="--w:${(d / max * 100).toFixed(1)}%;--c:${CFG.WEAPONS[id].color}"></i>
        <b>${Math.round(d).toLocaleString('en-US')}</b></div>`;
    }).join('');

    retryLabel();
    newRecord.textContent  = r.isNew ? '★ NEW RECORD ★' : '';
    highVal.textContent    = r.highScore;
    setTimeout(() => {
      if (state !== STATE.DEAD || Hangar.showing) return;   // hráč mezitím začal znovu
      const kids = [...gameOverScreen.children].filter(el => el.offsetHeight);
      const h = kids[kids.length - 1].getBoundingClientRect().bottom - kids[0].getBoundingClientRect().top;
      gameOverScreen.style.setProperty('--go-h', `${Math.round(h + 88)}px`);
      gameOverScreen.classList.add('visible');
    }, 600);
  }

  function retryLabel() { document.getElementById('btn-retry').textContent = Wreck.on && Lobby.works ? 'REPAIR SHIP' : 'PLAY AGAIN'; }

  function updateScore(score) {
    if (scoreVal) scoreVal.textContent = score;
  }

  function updateHighScore(hs) {
    if (highVal) highVal.textContent = hs;
  }

  function updateRound(round, total, timeLeft, phase) {
    if (!roundDisp) return;
    // Voláno každý frame — do DOM sahat jen při změně
    const time = phase === 'PLAYING' ? (Sectors.kind ? Sectors.hud(timeLeft) : `${timeLeft}s`) : '';
    const V = Voyage.on && Voyage, N = V && V.need;
    const html = V && phase === 'PLAYING'
      ? `<span class="label">SYSTEM ${V.system}</span><span class="value">${V.clock}</span><span class="load">${V.gate ? '<b class="go">GATE OPEN</b>' : `<b class="fuel">FUEL ${V.fuel}/${N.fuel}</b> <b class="part">PARTS ${V.parts}/${N.parts}</b>`}${V.risk ? ` <b class="risk">RISK ${V.risk}</b>` : ''}</span>`
      : V ? `<span class="label">SYSTEM ${V.system}</span><span class="value boss">${phase === 'BOSS' ? 'BOSS' : ''}</span>`
      : phase === 'BOSS'
      ? `<span class="label">ROUND ${round}</span><span class="value boss">BOSS</span>`
      : `<span class="label">ROUND</span><span class="value">${round}<span class="of"> / ${total}</span></span><span id="round-timer">${time}</span>`;
    if (html !== _roundHtml) { _roundHtml = html; roundDisp.innerHTML = html; }
  }

  function updateBossBar(hp, maxHp, phase) {
    if (!bossBar) return;
    if (hp <= 0) { bossBar.classList.remove('visible'); return; }
    bossBar.classList.add('visible');
    const pct = hp / maxHp;
    // Voláno každý frame — barvu měnit jen při přechodu pásma
    const band = pct > 0.5 ? '' : pct > 0.25 ? 'mid' : 'low';
    if (bossHpFill) {
      bossHpFill.style.transform = `scaleX(${pct})`;
      if (bossHpFill.dataset.band !== band) bossHpFill.dataset.band = band;
    }
    const label = `${Boss.name}, PHASE ${phase}`;
    if (bossLabel && bossLabel.textContent !== label) bossLabel.textContent = label;
  }

  function hideBossBar() {
    if (bossBar) bossBar.classList.remove('visible');
  }

  function updatePowerups(activePU) {
    for (const [key, def] of Object.entries(CFG.POWERUPS)) {
      if (key === 'emp') continue;
      const slot = puSlots[key];
      if (!slot) continue;
      if (activePU[key] > 0) {
        slot.el.classList.add('active');
        slot.timer.style.transform = `scaleX(${activePU[key] / def.duration})`;
      } else {
        slot.el.classList.remove('active');
        slot.timer.style.transform = 'scaleX(0)';
      }
    }
  }

  function showNotify(text, color) {
    // Emoji v textu → jedna tištěná ikona před zprávou
    const emoji = text.match(/\p{Extended_Pictographic}\uFE0F?|×2(?= )/u);
    const words = text.replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/^×2 /, '').replace(/ {2,}/g, ' ').trim();
    pickupNote.replaceChildren();
    if (emoji) pickupNote.append(Utils.iconEl(emoji[0], 22, color));
    pickupNote.append(words);
    pickupNote.style.setProperty('--note', color);
    pickupNote.classList.add('show');
    clearTimeout(_notifyT);
    _notifyT = setTimeout(() => pickupNote.classList.remove('show'), 1500);
  }

  function setGamepad(connected, id) {
    if (connected) {
      gpIndicator.classList.add('connected', 'visible');
      gpText.textContent = id;
    } else {
      gpIndicator.classList.remove('connected');
      gpText.textContent = 'GAMEPAD NOT CONNECTED';
    }
  }

  // Karty a hangár zakryjí celou plochu — DOM HUD se mezitím schová
  const _covers = new Set();
  function setCovered(who, on) {
    if (on) _covers.add(who); else _covers.delete(who);
    document.getElementById('ui-overlay').classList.toggle('covered', _covers.size > 0);
  }

  // Emoji v HTML (sloty, menu, zvuk) nahradit stejným tiskem jako na plátně
  function _inkDomIcons() {
    const swap = (sel, size, color) => document.querySelectorAll(sel).forEach(el => {
      const c = typeof color === 'function' ? color(el) : color;
      el.replaceChildren(Utils.iconEl(el.textContent.trim(), size, c));
    });
    swap('.pu-icon', 24, el => el.closest('.pu-slot').style.getPropertyValue('--pu-color').trim());
    swap('.m-pu-ico', 24, '#f0953c');
    swap('#btn-music, #btn-sfx, #btn-pause', 18, '#5d9fb0');
    swap('#btn-music-menu, #btn-sfx-menu', 18, '#f0953c');
  }
  _inkDomIcons();

  // Zprávy pro každé kolo — co přichází dál
  const ROUND_MSGS = [
    '',
    'THE VOID IS CALLING...',           // po kole 1
    'DANGER IS RISING',                // 2
    'GRAVITY IS INCREASING',           // 3
    'STAR DEBRIS IS THICKENING',        // 4
    'WE ARE IN REACH OF THE BLACK HOLE',       // 5
    'THERE IS NO WAY BACK',          // 6
    'SPACETIME IS WARPING',       // 7
    'SPAGHETTIFICATION BEGINS',         // 8
    'THE BOSS AWAKENS FROM THE DARK',     // 9
  ];

  // ── Celoplošné překryvy (mezikolí, odpočet) ───────────────────────────────
  function drawIntermissionOverlay(ctx, W, H, round, totalRounds, frameCount) {
    const I = Utils.INK;
    const isBoss   = round >= totalRounds || Voyage.on;
    const mainText = isBoss ? 'THE BOSS AWAKENS' : `ROUND ${round} COMPLETE`;
    const msg      = isBoss ? '' : (ROUND_MSGS[round] || '');

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(16,19,22,0.5)';
    ctx.fillRect(0, 0, W, H);

    const pw = Math.round(Math.min(W - 40, 620)), ph = msg ? 116 : 84;
    const px = Math.round(W / 2 - pw / 2), py = Math.round(H / 2 - ph / 2 - 12);
    Utils.panel(ctx, px, py, pw, ph, { seed: 8, line: 5, off: 7, accent: isBoss ? I.coral : I.petrol, halftone: 56 });

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const sz = Utils.fitFont(ctx, mainText, 700, 46, 22, Utils.WORD, pw - 44);
    ctx.fillStyle = I.cream;
    ctx.fillText(mainText, W / 2, py + (msg ? 40 : ph / 2) + sz * 0.33);
    if (msg) {
      Utils.fitFont(ctx, msg, 500, 21, 14, Utils.WORD, pw - 44);
      ctx.fillStyle = I.gold;
      ctx.fillText(msg, W / 2, py + 88);
    }
    ctx.font = `700 16px ${Utils.WORD}`;
    ctx.fillStyle = I.dim;
    if (!isBoss) ctx.fillText('CHOOSE AN UPGRADE', W / 2, py + ph + 36);
    ctx.restore();
  }

  function drawCountdownOverlay(ctx, W, H, value, frameCount, info) {
    const I = Utils.INK;
    const col  = value === 1 ? I.coral : value === 2 ? I.amber : I.cream;
    const sz   = Math.round(Utils.clamp(W * 0.17, 92, 150));
    // Číslice s inkoustovým okrajem a posunutou petrolovou vrstvou — jeden sprite, jen se škáluje
    const spr  = Utils.sprite(`count|${value}|${Utils.fontVer}`, sz, sz, Math.round(sz * 0.3), g => {
      g.font = `900 ${sz}px ${Utils.NUM}`;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
      const x = sz / 2, y = sz * 0.86;
      g.fillStyle = g.strokeStyle = I.petrol; g.lineWidth = sz * 0.08;
      g.strokeText(value, x + sz * 0.05, y + sz * 0.05);
      g.strokeStyle = I.line; g.lineWidth = sz * 0.1; g.strokeText(value, x, y);
      g.fillStyle = col; g.fillText(value, x, y);
    });
    const frac  = (frameCount % 60) / 60;
    const scale = 1 + Math.pow(1 - Math.min(1, frac * 2.4), 3) * 0.3;   // dosedne a drží

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = Math.min(1, frac / 0.1);
    const s = spr.cssW * scale;
    ctx.drawImage(spr, W / 2 - s / 2, H / 2 - s / 2, s, s);
    ctx.globalAlpha = 1;
    ctx.font = `700 20px ${Utils.WORD}`;
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.lineWidth = 5; ctx.strokeStyle = I.line; ctx.fillStyle = I.cream;
    if (info) {   // zvláštní kolo: jméno nad číslicí, úkol pod ní
      const line = (txt, max, y, col, wt) => { Utils.fitFont(ctx, txt, wt, max, 15, Utils.WORD, W - 36); ctx.fillStyle = col; ctx.lineWidth = max * 0.24; ctx.strokeText(txt, W / 2, y); ctx.fillText(txt, W / 2, y); };
      line(info[0], 46, H / 2 - sz * 0.5 - 34, I.gold, 700); line(info[1], 24, H / 2 + sz * 0.5 + 44, I.cream, 700);
    } else {
      ctx.strokeText('GET READY', W / 2, H / 2 + sz * 0.5 + 40);
      ctx.fillText('GET READY', W / 2, H / 2 + sz * 0.5 + 40);
    }
    ctx.restore();
  }

  // ── Aktivní synergie — odznaky na levém okraji ────────────────────────────
  function drawSynergiesHUD(ctx, W, H, frameCount) {
    if (typeof Synergies === 'undefined') return;
    const list = Synergies.getActive();
    if (!list.length) return;

    const badgeH = 30, gap = 8, x = 8;
    const showLabel = W > 700;               // na úzkém displeji jen ikona
    let y = Math.round(H / 2 - (list.length * (badgeH + gap) - gap) / 2);

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = `700 14px ${Utils.WORD}`;
    list.forEach((syn, i) => {
      const w = showLabel ? Math.ceil(ctx.measureText(syn.name).width) + 46 : 32;
      Utils.panel(ctx, x, y, w, badgeH, { seed: i + 3, line: 2, off: 2, flat: true });
      Utils.icon(ctx, syn.icon, x + 17, y + badgeH / 2, 18, syn.color);
      if (showLabel) {
        ctx.fillStyle = Utils.INK.cream;
        ctx.fillText(syn.name, x + 34, y + badgeH / 2 + 1);
      }
      y += badgeH + gap;
    });
    ctx.restore();
  }

  // ── Výzbroj — pravý okraj: ikona + dílky úrovně, evoluce zlatě ───────────
  function drawLoadoutHUD(ctx, W, H) {
    const I = Utils.INK, ids = Weapons.equipped;
    const sz = W > 700 && H > 480 ? 42 : 34, gap = 7;
    const x = W - sz - 12;
    const slots = Math.max(ids.length, CFG.MAX_WEAPONS);
    let y = Math.round(H / 2 - (slots * (sz + gap) - gap) / 2);
    ctx.save();
    ctx.shadowBlur = 0;
    ids.forEach((id, n) => {
      const evo = Weapons.isEvolved(id), lv = Weapons.levels[id];
      const col = evo ? I.gold : CFG.WEAPONS[id].color;
      Utils.panel(ctx, x, y, sz, sz, { seed: n + 1, line: 2.5, off: evo ? 3 : 2, accent: evo ? I.gold : I.petrol, flat: true });
      Utils.icon(ctx, evo ? CFG.EVOLUTIONS[id].icon : CFG.WEAPONS[id].icon, x + sz / 2, y + sz * 0.42, sz * 0.5, col);
      const dw = Math.floor((sz - 14) / 3);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < lv ? (evo ? I.gold : I.cream) : 'rgba(20,23,26,0.8)';
        ctx.fillRect(x + (sz - dw * 3 - 4) / 2 + i * (dw + 2), y + sz - 9, dw, 3);
      }
      y += sz + gap;
    });
    ctx.strokeStyle = 'rgba(239,230,214,0.28)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
    for (let n = ids.length; n < slots; n++) { ctx.strokeRect(x + 2, y + 2, sz - 4, sz - 4); y += sz + gap; }   // volné místo na zbraň
    ctx.setLineDash([]);
    ctx.restore();
  }

  function updateLeaderboard() {
    const lb = document.getElementById('leaderboard');
    if (!lb) return;
    const scores = JSON.parse(localStorage.getItem('vr_scores') || '[]');
    if (scores.length === 0) {
      lb.innerHTML = '<div class="lb-empty">No records yet</div>';
      return;
    }
    lb.innerHTML = scores.map((s, i) =>
      `<div class="lb-row">
        <span class="lb-rank">#${i + 1}</span>
        <span class="lb-score">${s.score.toLocaleString('en-US')}</span>
        <span class="lb-meta">${s.system ? `SYSTEM ${s.system}` : `ROUND ${s.round}`} \u00B7 ${s.date}</span>
      </div>`
    ).join('');
  }

  return {
    showGame, showMenu, showGameOver, updateScore, updateHighScore,
    updateRound, updateBossBar, hideBossBar, updatePowerups,
    showNotify, setGamepad, setCovered, drawIntermissionOverlay, drawLoadoutHUD, drawCountdownOverlay,
    drawSynergiesHUD, updateLeaderboard, retryLabel,
  };
})();
