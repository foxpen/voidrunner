// ─── VOID RUNNER — INPUT ────────────────────────────────────────────────────

const Input = (() => {
  const keys = {};
  let _gpConnected = false;
  let _gpId = '';

  let _startEdge = false;   // Enter/mezerník stisknutý od posledního kroku

  // Dash a aktivní věc: stisk platí chvilku, ať se neztratí mezi kroky ani nespustí po zavření karet
  const _press = { dash: -1e9, active: -1e9 };
  function press(k) { _press[k] = performance.now(); }
  function take(k) { const ok = performance.now() - _press[k] < 160; _press[k] = -1e9; return ok; }
  window.addEventListener('mousedown', e => { if (e.button === 2) press('dash'); });
  window.addEventListener('contextmenu', e => { if (typeof state !== 'undefined' && state === STATE.PLAYING) e.preventDefault(); });

  window.addEventListener('keydown', e => {
    // Psaní do políčka (jméno pilota) není herní vstup
    if (e.target && e.target.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (!e.repeat && (e.code === 'ShiftLeft' || e.code === 'ShiftRight')) press('dash');
    if (!e.repeat && e.code === 'KeyE') press('active');
    if (!e.repeat && (e.code === 'Enter' || e.code === 'Space')) _startEdge = true;
  });
  window.addEventListener('keyup',   e => { keys[e.code] = false; });
  // Při ztrátě fokusu (alt-tab) nepřijde keyup — vynuluj, ať loď neletí sama
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  window.addEventListener('gamepadconnected', e => {
    _gpConnected = true;
    _gpId = e.gamepad.id.substring(0, 30);
    if (typeof UI !== 'undefined') UI.setGamepad(true, _gpId);
  });
  window.addEventListener('gamepaddisconnected', () => {
    _gpConnected = false;
    if (typeof UI !== 'undefined') UI.setGamepad(false, '');
  });

  // ── GYROSCOPE / TILT ───────────────────────────────────────────────────────
  let tiltX      = 0, tiltY = 0;
  let tiltCalibX = 0, tiltCalibY = 0;
  let tiltEnabled = false;
  let tiltWanted  = localStorage.getItem('vr_tilt') === '1';   // volba v nastavení
  let _rawGamma  = 0, _rawBeta = 90;

  const TILT_DEAD = 5;   // degrees dead zone
  const TILT_MAX  = 28;  // degrees = full speed

  function _normTilt(v) {
    const sign = v < 0 ? -1 : 1;
    const abs  = Math.abs(v);
    if (abs < TILT_DEAD) return 0;
    return sign * Math.min(1, (abs - TILT_DEAD) / (TILT_MAX - TILT_DEAD));
  }

  function _onOrientation(e) {
    if (e.gamma === null) return;
    tiltEnabled = true;
    _rawGamma   = e.gamma || 0;
    _rawBeta    = e.beta  || 90;
    tiltX = _normTilt(_rawGamma - tiltCalibX);
    tiltY = _normTilt((_rawBeta - 90) - tiltCalibY);
  }

  function _startTilt() {
    window.addEventListener('deviceorientation', _onOrientation, { passive: true });
  }

  function calibrateTilt() {
    // Set current orientation as neutral
    tiltCalibX = _rawGamma;
    tiltCalibY = _rawBeta - 90;
  }

  // Volat z kliknutí — iOS si o povolení senzoru řekne jen v reakci na gesto
  function setTilt(on) {
    tiltWanted = on;
    localStorage.setItem('vr_tilt', on ? '1' : '0');
    if (!on) {
      window.removeEventListener('deviceorientation', _onOrientation);
      tiltEnabled = false; tiltX = tiltY = 0;
      return;
    }
    if (typeof DeviceOrientationEvent === 'undefined') return;
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission()
        .then(r => { if (r === 'granted') _startTilt(); })
        .catch(() => {});
    } else {
      _startTilt();
    }
  }

  if (tiltWanted) {
    if (typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function') {
      window.addEventListener('touchend', () => setTilt(true), { once: true });
    } else {
      setTilt(true);
    }
  }

  // ── MYŠ — kam ukazuje, tam se loď dívá a střílí. Zapne se prvním pohybem ve hře,
  // takže kdo hraje jen klávesnicí, má dál čumák po směru letu.
  const mouse = { x: 0, y: 0, on: false, moved: 0, down: false };
  window.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) mouse.down = true; });
  window.addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) mouse.down = false; });
  window.addEventListener('blur', () => { mouse.down = false; });
  window.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    mouse.moved += Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y);
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (mouse.moved > 12) mouse.on = true;
  }, { passive: true });
  window.addEventListener('touchstart', () => { mouse.on = false; mouse.moved = 0; }, { passive: true });

  // ── DOTYK — plovoucí joystick: vznikne tam, kam hráč položí prst ──────────
  const STICK_R  = 56;     // px do plné rychlosti
  const TAP_MS   = 220;
  const TAP_DIST = 12;
  const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0, t: 0, moved: 0 };
  let _novaTap = false;
  let _touchSeen = false;

  window.addEventListener('touchstart', e => {
    _touchSeen = true;
    if (e.target.closest && e.target.closest('button')) return;   // tlačítko není joystick ani ultimátka
    for (const t of e.changedTouches) {
      if (stick.id === null) {
        Object.assign(stick, { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY, t: performance.now(), moved: 0 });
      } else {
        _novaTap = true;   // druhý prst = NOVA, první dál řídí
      }
    }
  }, { passive: true });

  window.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier !== stick.id) continue;
      stick.x = t.clientX; stick.y = t.clientY;
      const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy);
      stick.moved = Math.max(stick.moved, d);
      // Střed se veze za prstem, takže změna směru reaguje hned
      if (d > STICK_R) {
        stick.ox = stick.x - dx / d * STICK_R;
        stick.oy = stick.y - dy / d * STICK_R;
      }
    }
  }, { passive: true });

  function _touchEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier !== stick.id) continue;
      if (e.type === 'touchend' && performance.now() - stick.t < TAP_MS && stick.moved < TAP_DIST) _novaTap = true;
      stick.id = null;
    }
  }
  window.addEventListener('touchend',    _touchEnd, { passive: true });
  window.addEventListener('touchcancel', _touchEnd, { passive: true });

  // ── GAMEPAD ────────────────────────────────────────────────────────────────
  function getGamepad() {
    const gamepads = navigator.getGamepads?.() || [];
    for (const gp of gamepads) {
      if (!gp) continue;
      const dz = 0.15;
      let x = Math.abs(gp.axes[0]) > dz ? gp.axes[0] : 0;
      let y = Math.abs(gp.axes[1]) > dz ? gp.axes[1] : 0;
      if (gp.buttons[14]?.pressed) x = -1;
      if (gp.buttons[15]?.pressed) x =  1;
      if (gp.buttons[12]?.pressed) y = -1;
      if (gp.buttons[13]?.pressed) y =  1;
      const ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
      return { x, y, aim: Math.hypot(ax, ay) > 0.35 ? { x: ax, y: ay } : null, a: !!gp.buttons[0]?.pressed, b: !!gp.buttons[1]?.pressed, x2: !!gp.buttons[2]?.pressed, start: !!gp.buttons[9]?.pressed };
    }
    return { x: 0, y: 0, a: false, start: false };
  }

  // Hrany gamepadu (stisk, ne držení). Drží, dokud je nespotřebuje krok hry.
  const pad = { a: false, start: false, left: false, right: false, up: false, down: false };
  const _padHeld = { b: false, x: false };
  const _padPrev = { ...pad };
  function poll() {
    const g = getGamepad();
    const now = { a: g.a, start: g.start, left: g.x < -0.5, right: g.x > 0.5, up: g.y < -0.5, down: g.y > 0.5 };
    if (g.b && !_padHeld.b) press('dash'); if (g.x2 && !_padHeld.x) press('active');
    _padHeld.b = g.b; _padHeld.x = g.x2;
    for (const k in pad) { pad[k] = pad[k] || (now[k] && !_padPrev[k]); _padPrev[k] = now[k]; }
  }

  return {
    getMove() {
      const gp = getGamepad();
      let ix = 0, iy = 0;
      if (keys['ArrowLeft'] || keys['KeyA']) ix -= 1;
      if (keys['ArrowRight'] || keys['KeyD']) ix += 1;
      if (keys['ArrowUp']   || keys['KeyW']) iy -= 1;
      if (keys['ArrowDown'] || keys['KeyS']) iy += 1;
      ix += gp.x;
      iy += gp.y;
      if (stick.id !== null) {
        const dx = (stick.x - stick.ox) / STICK_R, dy = (stick.y - stick.oy) / STICK_R;
        if (Math.hypot(dx, dy) > 0.12) { ix += dx; iy += dy; }
      } else if (tiltEnabled) {
        ix += tiltX;
        iy += tiltY;
      }
      const mag = Math.sqrt(ix * ix + iy * iy);
      if (mag > 1) { ix /= mag; iy /= mag; }
      return { x: ix, y: iy };
    },

    // Kam se má loď dívat: { x, y } na obrazovce od myši, nebo { dx, dy } od pravé páčky
    getAim() {
      const g = getGamepad().aim;
      if (g) return { dx: g.x, dy: g.y };
      return mouse.on ? { x: mouse.x, y: mouse.y } : null;
    },
    // Drží hráč spoušť? (levé tlačítko nebo vychýlená pravá páčka)
    get firing() { return mouse.down || !!getGamepad().aim; },
    resetAim() { mouse.on = false; mouse.moved = 0; },

    // Jen nový stisk — držený mezerník (NOVA) nesmí po smrti hned restartovat
    isStartPressed() {
      const pressed = _startEdge || pad.start || pad.a;
      _startEdge = false;
      return pressed;
    },

    press, take,
    takeNovaTap() { const t = _novaTap; _novaTap = false; return t; },

    poll, pad, clearPad() { for (const k in pad) pad[k] = false; }, calibrateTilt, setTilt,

    isDown(code) { return !!keys[code]; },

    // Joystick se kreslí až když prst opravdu táhne
    drawStick(ctx) {
      if (stick.id === null || stick.moved < 8) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(92,214,192,0.28)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(stick.ox, stick.oy, STICK_R, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(92,214,192,0.30)';
      ctx.beginPath(); ctx.arc(stick.x, stick.y, 22, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },

    get tiltWanted()   { return tiltWanted; },
    get touchSeen()    { return _touchSeen; },
    get gpConnected()  { return _gpConnected; },
    get gpId()         { return _gpId; },
    get tiltEnabled()  { return tiltEnabled; },
  };
})();
