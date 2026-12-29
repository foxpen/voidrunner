// ─── VOID RUNNER — PŘÍBĚHOVÁ VIDEA ──────────────────────────────────────────
// Úvod po nové hře, klip po Nemesis a po Meduse a závěr. Hra i hudba pod videem
// stojí (viz loop v game.js). Přeskočit jde tlačítkem, mezerníkem, Enterem, Esc
// i gamepadem. Když se video nenačte, hra jde dál bez něj.

const Cinema = (() => {
  // lines: [od které sekundy, titulek]
  const CLIPS = {
    uvod: { lines: [
      [0.8, 'Our Sun is dying. Every winter is longer than the last.'],
      [6.6, 'Then a signal came from the black hole. Someone is out there.'],
      [12.6, 'Everyone who followed it vanished. We have one ship left.'],
      [19.5, 'One pilot. One ship. One chance.'],
      [24.6, 'There is a passage. And something inside knows we are coming.'],
      [31.8, 'If you can hear this... you have come closer than anyone before you.'] ] },
    'po-nemesis': { lines: [[0.7, 'It was not just a ship. It was alive. And it was guarding something.']] },
    'po-meduze':  { lines: [[1.6, 'I know those ships. They left before us. And they are still calling.']] },
    konec:        { lines: [[1.2, 'This is not our universe. The signal is different. It is welcoming us.']] },
  };
  const WAIT = 8000;    // déle na načtení nečekat
  const GUARD = 700;    // chvilku nejde přeskočit, hráč ještě mačká klávesy z boje
  let box, vid, cap, on = false, done = null, clip = null, t0 = 0, timer = 0, ready = '';

  function _build() {
    if (box) return;
    box = document.createElement('div'); box.id = 'cinema';
    box.innerHTML = '<video playsinline preload="auto"></video><p></p><button type="button">SKIP</button>';
    document.body.appendChild(box);
    [vid, cap] = box.children;
    box.lastChild.addEventListener('click', skip);
    vid.addEventListener('ended', _end);
    vid.addEventListener('error', () => { if (on) _end(); });
    vid.addEventListener('playing', () => clearTimeout(timer));
    vid.addEventListener('timeupdate', () => {
      if (!on) return;
      let s = ''; for (const l of clip.lines) if (vid.currentTime >= l[0]) s = l[1];
      if (cap.textContent !== s) cap.textContent = s;
    });
  }
  // Načte klip dopředu, ať začne bez čekání
  function preload(id) { _build(); if (on || ready === id) return; ready = id; vid.src = `video/${id}.mp4`; vid.load(); }

  function play(id, then) {
    preload(id); on = true; done = then; clip = CLIPS[id]; t0 = performance.now(); cap.textContent = '';
    if (vid.currentTime) vid.currentTime = 0;
    Audio.suspend(); vid.muted = !Audio.sfxEnabled;
    box.classList.add('on');
    clearTimeout(timer); timer = setTimeout(() => { if (on && !document.hidden) _end(); }, WAIT);
    _start();
  }
  function _start() {
    const p = vid.play();
    if (p) p.catch(e => {
      if (!on || document.hidden || e.name === 'AbortError') return;
      if (e.name === 'NotAllowedError' && !vid.muted) { vid.muted = true; _start(); } else _end();   // prohlížeč nepustil zvuk: aspoň obraz
    });
  }
  function skip() { if (on && performance.now() - t0 > GUARD) _end(); }
  function _end() {
    if (!on) return;
    on = false; ready = ''; clearTimeout(timer); vid.pause(); box.classList.remove('on');
    if (document.activeElement) document.activeElement.blur();
    Audio.resume();
    const f = done; done = null; if (f) f();
  }

  window.addEventListener('keydown', e => {
    if (!on) return;
    e.stopImmediatePropagation(); e.preventDefault();   // klávesy teď patří videu, ne hře
    if (!e.repeat && ['Space', 'Enter', 'Escape'].includes(e.code)) skip();
  }, true);
  document.addEventListener('visibilitychange', () => { if (!on) return; if (document.hidden) vid.pause(); else _start(); });

  return { play, preload, skip, get on() { return on; } };
})();
