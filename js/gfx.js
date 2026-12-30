// ─── VOID RUNNER — 3D SVĚTELNÁ VRSTVA (WebGL2) ──────────────────────────────
// Kreslí pod herní plátno: pozadí, modely, výbuchy, mlhu a filmové efekty.
// Herní logika o ní neví. Když WebGL2 chybí nebo telefon nestíhá, GFX.on je
// false a hra se vykreslí původním 2D způsobem.

const GFX = (() => {
  let gl = null, cv = null, on = false, lost = false;
  let W = 0, H = 0, bw = 0, bh = 0;
  let P = {}, T = {}, tex = null, hdr = false;
  let meshes = {}, batches = {}, fxBuf, fxVao, fxData = new Float32Array(12 * 512), fxN = 0;
  const STRIDE = 24;

  // ── Kvalita: 3 plná … 1 úsporná, 0 = 2D záloha ──
  const TIERS = {
    3: { dpr: 2,    msaa: 4, bg: 0.5,  steps: 72, fog: 0.25, rays: 24, lights: 14 },
    2: { dpr: 1.25, msaa: 2, bg: 0.4,  steps: 48, fog: 0.2,  rays: 14, lights: 8 },
    1: { dpr: 0.8,  msaa: 0, bg: 0.34, steps: 32, fog: 0.16, rays: 9,  lights: 4 },
  };
  const LN = 14;
  let tier = 3;
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Barvy: petrolejové stíny, teplé světlo disku. Každý úsek cesty má svou náladu. ──
  const PAL = [   // mlhovina tmavá / střední / světlá, mlha
    [[0.010, 0.022, 0.034], [0.026, 0.085, 0.110], [0.30, 0.16, 0.08], [0.030, 0.080, 0.100]],
    [[0.012, 0.024, 0.030], [0.030, 0.100, 0.098], [0.36, 0.17, 0.07], [0.034, 0.090, 0.090]],
    [[0.018, 0.020, 0.032], [0.066, 0.068, 0.110], [0.40, 0.17, 0.09], [0.060, 0.066, 0.100]],
    [[0.026, 0.016, 0.020], [0.120, 0.056, 0.052], [0.46, 0.20, 0.08], [0.105, 0.056, 0.048]],
    [[0.010, 0.020, 0.028], [0.030, 0.085, 0.105], [0.34, 0.12, 0.055], [0.050, 0.065, 0.075]],
  ];
  const pal = PAL[0].map(c => c.slice()), TONE = [0.62, 1, 1.12, 0.85], SHADE = [0.10, 0.20, 0.25], RIM = [0.16, 0.44, 0.52];

  const hex = (() => { const c = new Map(); return h => {
    let v = c.get(h);
    if (!v) { v = [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2)); c.set(h, v); }
    return v;
  }; })();

  // ── Inicializace ──────────────────────────────────────────────────────────
  function program(vs, fs) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, s]) => {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh);
      p['s' + t] = sh;
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error([gl.getProgramInfoLog(p), gl.getShaderInfoLog(p['s' + gl.VERTEX_SHADER]), gl.getShaderInfoLog(p['s' + gl.FRAGMENT_SHADER])].join('\n'));
    }
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const nm = gl.getActiveUniform(p, i).name; u[nm.replace('[0]', '')] = gl.getUniformLocation(p, nm);
    }
    return { p, u };
  }

  function target(w, h, half, depth) {
    const t = { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
    t.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, half && hdr ? gl.RGBA16F : gl.RGBA8, t.w, t.h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    t.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    if (depth) { t.rb = [gl.createRenderbuffer()]; gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb[0]); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, t.w, t.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.rb[0]); }
    return t;
  }
  // ── Stíny od bosse ────────────────────────────────────────────────────────
  // Stálé světlo zleva shora (stejné jako u hráčovy lodi); mapa pokrývá celou obrazovku
  const SUN = [-0.58, -0.56, 0.592], CAST = /^(boss|lev|naut|tentacle|frill)/, SM = new Float32Array(16);
  let shade = null, sun = 0, focus = [0, 0, 60];
  function shadowMap() {
    const n = [4, 4, 1024, 2048][tier]; if (shade && shade.n === n) return;
    if (shade) { gl.deleteTexture(shade.tex); gl.deleteFramebuffer(shade.fbo); }
    shade = { n, tex: gl.createTexture(), fbo: gl.createFramebuffer() };
    gl.activeTexture(gl.TEXTURE0 + 4); gl.bindTexture(gl.TEXTURE_2D, shade.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    gl.bindFramebuffer(gl.FRAMEBUFFER, shade.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade.tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  }
  function shadowMatrix(w, h) {   // kolmý pohled od světla na střed obrazovky
    const c = [(w / 2 - cam.x) / cam.k, (h / 2 - cam.y) / cam.k, 0], R = Math.hypot(w, h) * 0.54 / cam.k, Z = 3000, l = Math.hypot(SUN[0], SUN[1]);
    const U = [SUN[1] / l, -SUN[0] / l, 0], V = [-SUN[2] * U[1], SUN[2] * U[0], SUN[0] * U[1] - SUN[1] * U[0]];
    [[U, 1 / R], [V, 1 / R], [SUN, -1 / Z]].forEach(([a, k], r) => { for (let i = 0; i < 3; i++) SM[i * 4 + r] = a[i] * k; SM[12 + r] = -(a[0] * c[0] + a[1] * c[1] + a[2] * c[2]) * k; });
    SM[3] = SM[7] = SM[11] = 0; SM[15] = 1;
  }
  function shadowed(u, k) { sampler(u.uSh, 4, shade.tex); gl.uniformMatrix4fv(u.uSM, false, SM); gl.uniform1f(u.uSun, k); }

  function multisampled(w, h, samples) {
    const fmt = hdr ? gl.RGBA16F : gl.RGBA8;
    const max = (gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES) || [0])[0] || 0;
    const n = Math.min(samples, max);
    if (n < 2) return null;
    const t = { w, h, fbo: gl.createFramebuffer(), rb: [gl.createRenderbuffer(), gl.createRenderbuffer()] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    [[fmt, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, a], i) => {
      gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, t.rb[i]);
    });
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE ? t : null;
  }
  function free(t) { if (!t) return; if (t.tex) gl.deleteTexture(t.tex); (t.rb || []).forEach(r => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(t.fbo); }

  function init() {
    try { tier = parseInt(localStorage.getItem('vr_gfx') || '3', 10); } catch (e) { tier = 3; }
    if (!(tier >= 0 && tier <= 3)) tier = 3;
    if (tier === 0) return;
    try { start(); } catch (e) { console.warn('3D vrstva vypnuta:', e.message); on = false; if (cv) cv.style.display = 'none'; }
  }

  function start() {
    if (!cv) {
      cv = document.createElement('canvas'); cv.id = 'gfx';
      const game = document.getElementById('game'); game.parentNode.insertBefore(cv, game);
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; on = false; cv.style.display = 'none'; });
      cv.addEventListener('webglcontextrestored', () => { lost = false; gl = null; try { start(); } catch (e) { on = false; } });
    }
    if (!gl) {
      gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL2 is not available');
      hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      T = {}; meshes = {}; batches = {}; shade = null;
      P = {
        tex: program(Shaders.QUAD_VS, Shaders.TEX_FS), bg: program(Shaders.QUAD_VS, Shaders.BG_FS), realm: program(Shaders.QUAD_VS, Shaders.REALM_FS), sky: program(Shaders.QUAD_VS, Shaders.SKY_FS), hyper: program(Shaders.QUAD_VS, Shaders.HYPER_FS), rift: program(Shaders.QUAD_VS, Shaders.RIFT_FS),
        shadow: program(Shaders.SHADOW_VS, Shaders.SHADOW_FS), mesh: program(Shaders.MESH_VS, Shaders.mesh(LN)), fx: program(Shaders.FX_VS, Shaders.FX_FS), fog: program(Shaders.QUAD_VS, Shaders.FOG_FS(LN)),
        down: program(Shaders.QUAD_VS, Shaders.DOWN_FS), up: program(Shaders.QUAD_VS, Shaders.UP_FS), out: program(Shaders.QUAD_VS, Shaders.OUT_FS),
      };
      P.empty = gl.createVertexArray();
      makeTextures(); makeMeshes();
    }
    cv.style.display = 'block'; W = 0; on = true;
  }

  function makeTextures() {
    const S = 512; tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, S, S, 3);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, S, S);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(P.tex.p); gl.bindVertexArray(P.empty);
    for (let l = 0; l < 3; l++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, l);
      gl.uniform1i(P.tex.u.uLayer, l); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.deleteFramebuffer(f);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }

  function makeMeshes() {
    const add = (name, data) => {
      const m = { n: data.length / 7, vao: gl.createVertexArray(), ib: gl.createBuffer(), cap: 0 };
      gl.bindVertexArray(m.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 28, o); });
      gl.bindBuffer(gl.ARRAY_BUFFER, m.ib);
      [[3, 3, 0], [4, 3, 12], [5, 3, 24], [6, 3, 36], [7, 4, 48], [8, 4, 64], [9, 4, 80]].forEach(([l, n, o]) => {
        gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, STRIDE * 4, o); gl.vertexAttribDivisor(l, 1);
      });
      meshes[name] = m; batches[name] = { d: new Float32Array(STRIDE * 16), n: 0 };
    };
    Object.entries(Models.build).forEach(([name, f]) => {
      const data = f(); add(name, data);
      if (Burst.PLAN[name]) Burst.parts[name] = Burst.cut(data, Burst.PLAN[name]).map((p, i) => { add(name + '#' + i, p.v); return { mesh: name + '#' + i, c: p.c }; });
    });
    Burst.init(gl, program);
    batches.me = { d: new Float32Array(STRIDE * 4), n: 0 }; batches.halo = { d: new Float32Array(STRIDE * 16), n: 0 };   // síť se doplní podle zvolené lodi
    fxVao = gl.createVertexArray(); fxBuf = gl.createBuffer(); gl.bindVertexArray(fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, fxData.byteLength, gl.DYNAMIC_DRAW);
    [0, 1, 2].forEach(l => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, l * 16); gl.vertexAttribDivisor(l, 1); });
    gl.bindVertexArray(null);
  }

  function resize(w, h) {
    const q = TIERS[tier], d = tier === 1 ? q.dpr : Math.min(Math.max(window.devicePixelRatio || 1, tier === 3 ? 1.5 : 1), q.dpr);
    W = w; H = h; bw = Math.max(2, Math.round(w * d)); bh = Math.max(2, Math.round(h * d));
    cv.width = bw; cv.height = bh; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    Object.values(T).flat().forEach(free); T = {};
    shadowMap();
    T.scene = target(bw, bh, true, true); T.ms = q.msaa ? multisampled(bw, bh, q.msaa) : null;
    T.bg = target(bw * q.bg, bh * q.bg, true); T.fog = target(bw * q.fog, bh * q.fog, true);
    T.bloom = []; let x = bw / 2, y = bh / 2;
    for (let i = 0; i < 5 && x > 6 && y > 6; i++) { T.bloom.push(target(x, y, true)); x /= 2; y /= 2; }
  }

  // ── Skládání scény ────────────────────────────────────────────────────────
  // Rotace Rz(az)·Rx(ax)·Ry(ay); sx,sy,sz měřítka os modelu
  let rec = null;   // komu se zapisuje poslední poloha modelu, ať se má z čeho rozpadnout
  function raw(name) {
    const b = batches[name];
    if (b.n * STRIDE >= b.d.length) { const d = new Float32Array(b.d.length * 2); d.set(b.d); b.d = d; }
    return { d: b.d, i: b.n++ * STRIDE };
  }
  function put(name, x, y, z, az, ax, ay, sx, sy, sz, acc, base, o) {
    const { d, i } = raw(name);
    const ca = Math.cos(az), sa = Math.sin(az), cp = Math.cos(ax), sp = Math.sin(ax), cr = Math.cos(ay), sr = Math.sin(ay);
    d[i]     = (ca * cr - sa * sp * sr) * sx; d[i + 1] = (sa * cr + ca * sp * sr) * sx; d[i + 2] = -cp * sr * sx;
    d[i + 3] = -sa * cp * sy;                 d[i + 4] = ca * cp * sy;                  d[i + 5] = sp * sy;
    d[i + 6] = (ca * sr + sa * sp * cr) * sz; d[i + 7] = (sa * sr - ca * sp * cr) * sz; d[i + 8] = cp * cr * sz;
    d[i + 9] = x; d[i + 10] = y; d[i + 11] = z;
    d[i + 12] = acc[0]; d[i + 13] = acc[1]; d[i + 14] = acc[2]; d[i + 15] = o.flash || 0;
    d[i + 16] = base[0]; d[i + 17] = base[1]; d[i + 18] = base[2]; d[i + 19] = o.seed || 0;
    d[i + 20] = o.kind || 0; d[i + 21] = o.heat || 0; d[i + 22] = o.far || 0; d[i + 23] = o.glow === undefined ? 1 : o.glow;
    if (rec) { rec.mesh = name; (rec.mat || (rec.mat = new Float32Array(STRIDE))).set(d.subarray(i, i + STRIDE)); }
  }
  // Efekt: 0 záře, 1 oheň, 2 vlna, 3 plamen, 4 štít
  function fx(kind, x, y, rx, ry, life, seed, rot, c, a) {
    if (fxN >= 512) return;
    fxData.set([x, y, rx, ry, kind, life, seed, rot, c[0], c[1], c[2], a], fxN++ * 12);
  }
  const lights = []; const lp = new Float32Array(LN * 4), ls = new Float32Array(LN * 4), lc = new Float32Array(LN * 3);
  function light(x, y, z, r, c, i, pri) { lights.push({ x, y, z, r, c, i, pri }); }

  // Stálé náhodné číslo na objekt (barevné odchylky, natočení)
  const mem = new WeakMap();
  function info(o) {
    let m = mem.get(o);
    if (!m) { m = { seed: Math.random(), ax: Math.random() * 6.28, ay: Math.random() * 6.28, hp: o.hp, flash: 0, bank: 0, vx: o.vx || 0, born: now }; mem.set(o, m); }
    return m;
  }

  // Hráč: krémový trup a studený doplněk. Nepřátelé: teplé korálové, jantarové a hnědé.
  const SHIP_COL = { scout: '#2fd0b4', fighter: '#4aaee6', tank: '#7fdcae' };
  const ROLE = {
    chaser:   { m: 'chaser',   c: '#e8694a' }, shooter: { m: 'shooter', c: '#ffb23d' }, tank: { m: 'heavy', c: '#b8683e' },
    bomber:   { m: 'bomber',   c: '#ff8a2a' }, splitter: { m: 'splitter', c: '#ffab82' }, elite: { m: 'elite', c: '#f0a92e' },
  };
  // Trup má barvu lodi, doplňky jsou krémové: takhle nic jiného ve hře nevypadá
  const HULL_C = { scout: [0.01, 0.36, 0.44], fighter: [0.01, 0.13, 0.66], tank: [0.05, 0.38, 0.12] }, TRIM = [0.86, 0.80, 0.68], hullOf = id => HULL_C[id] || HULL_C.fighter;
  const HULL_N = [0.20, 0.25, 0.28], HULL_E = [0.23, 0.215, 0.22];
  const ROCKS = [[0.17, 0.165, 0.16], [0.20, 0.155, 0.125], [0.13, 0.15, 0.165]];

  let now = 0, last = 0, dt = 0.016, scroll = 0, mute = 0, warp = 0, kick = 0, bank = 0, pitch = 0, lastHd = 0, seenExp = new WeakSet();
  let hit = { x: 0, y: 0, r: 1, a: 0 }, boss = 0, menuShip = 0;

  // Kam loď doletěla od začátku; pozadí se podle toho posouvá v různých hloubkách
  const off = { x: 0, y: 0 };
  function shift(dx, dy) {
    off.x += dx; off.y += dy; Burst.shift(dx, dy); hit.x -= dx; hit.y -= dy;
    if (lev && lev.p) lev.p.forEach(q => { q.x -= dx; q.y -= dy; });
  }
  let showroom = null;   // [{ id, x, y, s, hover }] při výběru lodi
  const wrap = (v, m) => ((v % m) + m) % m;

  function impact(x, y, r, a) { if (!reduced && a > hit.a * 0.8) hit = { x, y, r, a: Math.min(1, a) }; }

  // Příběhové scény: jeden souvislý let k černé díře. d = blízkost díry
  const CINE = { signal: { d: 0.3 }, void: { d: 0.62 }, mission: { d: 0.85, ship: 1 }, approach: { d: 1.1, ship: 1 }, shift: { d: 1.25, ship: 1, pal: 2, rocks: 1 }, unstable: { d: 1.6, ship: 1, pal: 3, rocks: 1 }, guardian: { d: 1, pal: 4, lev: 1 }, passage: { d: 2.5, ship: 1, pal: 3, warp: 2.4 }, beyond: { d: 0.3, pal: 1, ship: 1, world: 1 } };
  let cine = null, cineD = 0.3, cineShip = 0;
  function cineScene() {
    const wide = W > 700, m = Math.min(W, H);
    cineShip += ((cine.ship ? 1 : 0) - cineShip) * Math.min(1, dt * 1.4);
    if (cine.rocks) for (let i = 0; i < 12; i++) {   // kameny letí proti své dráze
      const p = i * 0.618 % 1, a = i * 2.4 - now * 0.07 * (0.6 + p), r = m * (0.34 + p * 0.5), s = m * (0.018 + p * 0.035);
      put('rock' + i % 3, W * 0.5 + Math.cos(a) * r * 1.3, H * 0.36 + Math.sin(a) * r * 0.7, -160 + p * 120, a * 2, now * 0.3 + i, now * 0.2 + p * 6, s, s, s, [0, 0, 0], ROCKS[i % 3], { kind: 1, seed: p, far: 0.35 * (1 - p) });
    }
    if (cine.lev) {
      const R = m * (wide ? 0.19 : 0.26), x = W * 0.5 + Math.sin(now * 0.5) * m * 0.03, y = H * 0.38 + Math.sin(now * 0.8) * m * 0.015, az = Math.PI + Math.sin(now * 0.4) * 0.1, c = hex('#ff8a3a').map(v => v * 0.55), sk = [0.1, 0.09, 0.085];
      const at = (px, py) => [x + (px * Math.cos(az) - py * Math.sin(az)) * R, y + (px * Math.sin(az) + py * Math.cos(az)) * R];
      for (let i = 9; i > 0; i--) { const k = R * (0.96 - i * 0.05); put('levSeg', x + Math.sin(now * 0.7 - i * 0.5) * R * 0.09 * i, y - i * R * 0.42, -80 - i * 14, az, 0, Math.sin(now - i * 0.5) * 0.25, k, k, k, c, sk, { kind: 7, seed: i * 0.04, far: Math.min(0.7, i * 0.09), glow: 0.8 }); }
      const open = 0.24 + 0.14 * Math.sin(now * 1.3);
      [-1, 1].forEach(s => { const p = at(s * 0.4, -0.62); put('levJaw', p[0], p[1], R * 0.16, az + s * open, 0, 0, s * R, R, R, c, sk, { kind: 7, seed: 0.3 }); });
      put('levHead', x, y, 0, az, -0.1, 0, R, R, R, c, sk, { kind: 7, seed: 0.05, glow: 1 + 0.4 * Math.sin(now * 2) });
      light(x - R * 2.2, y, 120, R * 4, [0.25, 0.6, 0.7], 0.8, 11);
    }
    if (cine.world) {
      const R = m * 0.3, x = W * (wide ? 0.66 : 0.6), y = H * 0.36;
      put('sphere', x, y, -300, 0.4, 0.3, now * 0.04, R, R, R, hex('#6fb9c4').map(v => v * 0.6), hex('#b08a6c').map(v => v * 0.6), { kind: 2, seed: 0.37, far: 0.12 });
      put('ring', x, y, -300, 0.5, 1.18, 0, R, R, R, hex('#efe6d6').map(v => v * 0.6), hex('#6fb9c4').map(v => v * 0.6), { kind: 5, seed: 0.4, far: 0.15 });
      put('sphere', W * 0.2, H * 0.24, -400, 0, 0.2, now * 0.05, R * 0.2, R * 0.2, R * 0.2, [0.3, 0.3, 0.3], [0.45, 0.4, 0.36], { kind: 2, seed: 0.7, far: 0.3 });
    }
    if (cineShip > 0.01) {   // hráčova loď přiletí zdola a letí s kamerou
      const id = SHIP_COL[Player.ship] ? Player.ship : 'fighter', e = cineShip * cineShip * (3 - 2 * cineShip);
      const s = m * (wide ? 0.085 : 0.1), x = W * (wide ? 0.62 : 0.5) + Math.sin(now * 0.5) * 12, y = H * (1.2 - e * (wide ? 0.52 : 0.58)) + Math.sin(now * 0.8) * 7, r = Math.sin(now * 0.6) * 0.4;
      put(id, x, y, 60, 0, -0.25, r, s, s, s, TRIM, hullOf(id), { seed: 0.12 });
      (id === 'scout' ? [-0.17, 0.17] : id === 'tank' ? [-0.6, 0, 0.6] : [-0.42, 0, 0.42]).forEach((q, i) => { const L = s * (0.5 + 0.05 * Math.sin(now * 50 + i * 2)) * (1 + (cine.warp || 0) * 0.4); fx(3, x + q * s * Math.cos(r), y + s * 0.6 + L, s * 0.24, L, 1, i * 0.31, 0, [0.3, 0.75, 1], 1); });
      light(x, y + s, 20, s * 4, [0.3, 0.75, 1], 1, 9);
    }
    if (tier > 1) for (let i = 0; i < 6; i++) { const p = i * 0.618 % 1, r = 13 + p * 24; fx(5, ((i * 0.377 + 0.03 * Math.sin(now * 0.3 + i)) % 1) * W, ((p * 7.3 + scroll * 20) % 1.3 - 0.15) * H, r, r, 1, p, 0, [1, 0.62, 0.34], 0.07); }
  }

  // Průlet s kamerou za lodí: každý model se promítne podle vzdálenosti, Z určí jen pořadí
  function flightScene() {
    if (Flight.helm) return;
    const f = Flight, v = f.view, far = CFG.FLIGHT.FAR, zAt = Z => 420 - 1500 * Math.sqrt(Math.max(0, Z + 220) / (far + 220));
    const haze = Z => Math.min(1, Math.max(0, (Z - 1100) / (far - 1100)) ** 0.8);
    f.rocks.forEach(o => {
      const p = f.project(o.X, o.Y, o.Z), s = o.R * p.k * (0.35 + 0.65 * v); if (p.x < -s * 1.5 || p.x > W + s * 1.5 || p.y < -s * 1.5 || p.y > H + s * 1.5) return;
      const a = o.seed * 6.28, fr = haze(o.Z);
      if (o.kind === 2) { put('crystalRock', p.x, p.y, zAt(o.Z), o.rot, a, o.rot * 0.7, s * 1.1, s * 1.1, s * 1.1, hex('#f2d488'), ROCKS[1], { kind: 1, seed: o.seed, flash: o.hit * 0.5, far: fr, glow: 1.4 }); if (o.Z < 2600) light(p.x, p.y, zAt(o.Z) + s, s * 3 + 30, hex('#f2d488'), 0.8, 3); }
      else put('rock' + (o.seed * 3 | 0), p.x, p.y, zAt(o.Z), o.rot, a + o.rot * 0.6, a * 2, s, s, s, [0, 0, 0], o.kind ? [0.30, 0.17, 0.10] : ROCKS[o.seed * 3 | 0], { kind: 1, seed: o.seed, flash: o.hit * 0.45, heat: o.kind ? 0.75 : 0, far: fr });
    });
    f.gates.forEach(g => {
      const got = g.got ? 1 + g.got * 0.05 : 1, n = 14, c = hex(g.got ? '#a8f0c0' : '#f2c75c');
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + now * 0.5, p = f.project(g.X + Math.cos(a) * CFG.FLIGHT.RING * 1.12 * got, g.Y + Math.sin(a) * CFG.FLIGHT.RING * 1.12 * got, g.Z), s = 17 * p.k;
        put('gem', p.x, p.y, zAt(g.Z), a, 0, now * 2 + i, s, s * 1.3, s, c, [0.2, 0.2, 0.2], { kind: 4, seed: i / n, glow: 1.5, far: haze(g.Z) * 0.75 });
        if (g.Z > 0) fx(0, p.x, p.y, s * 2.2, s * 2.2, 1, 0, 0, c, 0.3);
      }
    });
    if (state !== STATE.PLAYING) return;
    const inv = Player.invincible, id = SHIP_COL[Player.ship] ? Player.ship : 'fighter', s0 = Player.h * 2, s = s0 + (60 * f.project(0, 0, f.ship.Z).k - s0) * v, x = Player.x, y = Player.y;
    const side = f.ship.side, ax = side ? 0.16 : (1.2 + Utils.clamp(f.ship.vy * 0.02, -0.28, 0.28)) * v, az = side ? 1.5 + f.ship.bank * 0.3 : Player.heading * (1 - v) + f.ship.bank * 0.25 * v, ay = side ? -1.3 + f.ship.bank : f.ship.bank * 0.9 * v, ox = Math.cos(ay), sx = Math.sin(az), cx = Math.cos(az);
    meshes.me = meshes.halo = meshes[id];
    for (let i = 0; i < 8; i++) { const a = i * 0.7854; put('halo', x + Math.cos(a) * 1.9, y + Math.sin(a) * 1.9, 18, az, ax, ay, s, s, s, TRIM, TRIM, { seed: 0.12, flash: 0.7 }); put('halo', x + Math.cos(a) * 5, y + Math.sin(a) * 5, -50, az, ax, ay, s, s, s, [0, 0, 0], [0, 0, 0], { seed: 0.12, far: 1 }); }
    put('me', x, y, 18, az, ax, ay, s, s, s, TRIM.map(q => q * 0.6), hullOf(id), { seed: 0.12, flash: inv > 0 && Math.floor(inv / 4) % 2 ? 0.75 : 0 });
    // Trysky míří do kamery: plamen je vidět jako žhavé kolo a krátký ohon dolů
    const pw = (Player.dashing ? 1.7 : activePU.speed > 0 ? 1.35 : 1) * (1 + 0.08 * Math.sin(now * 47)), ec = activePU.speed > 0 ? [0.35, 1, 0.6] : [0.3, 0.75, 1];
    (id === 'scout' ? [-0.17, 0.17] : id === 'tank' ? [-0.6, 0, 0.6] : [-0.42, 0, 0.42]).forEach((e, i) => {
      const q = e * s * ox, d = s * 0.6 * Math.cos(ax), px = x + q * cx - d * sx, py = y + q * sx + d * cx - e * s * Math.sin(ay) * Math.sin(ax), r = s * 0.42 * pw;
      if (side) {   // z boku je vidět celý plamen za motorem
        if (!i) for (let j = 0; j < 7; j++) jets.push([x - s * (0.62 + j * 0.13) * Math.sin(az), y + s * (0.62 + j * 0.13) * Math.cos(az), r * (0.8 - j * 0.1), ec, i]);
      } else jets.push([px, py, r, ec, i]);
    });
    light(x, y + s, 60, s * 5, ec, 0.7, 9);
    if (activePU.shield > 0) fx(4, x, y, s * 1.5, s * 1.5, Math.min(1, activePU.shield / 120), 0, 0, [0.25, 0.7, 1], 1);
    if (tier > 1) for (let i = 0; i < 5; i++) { const p = i * 0.618 % 1; fx(5, ((i * 0.377 + 0.03 * Math.sin(now * 0.3 + i)) % 1) * W, wrap(p * 7.3, 1) * H, 15 + p * 20, 15 + p * 20, 1, p, 0, [0.35, 0.75, 0.85], 0.04); }
  }
  // Kamera příchodu: hotové díly bosse natočí kolem zvoleného bodu, přiblíží a dá jim hloubku
  function stageFrom() { const m = { fx: fxN, l: lights.length }; Object.entries(batches).forEach(([k, b]) => { m[k] = b.n; }); return m; }
  function stage(from, V) {
    const M = V.m, k = 1 / cam.k, turn = (x, y, z) => [M[0][0] * x + M[0][1] * y + M[0][2] * z, M[1][0] * x + M[1][1] * y + M[1][2] * z, M[2][0] * x + M[2][1] * y + M[2][2] * z];
    const spot = (x, y, z) => { const p = turn((x - V.x) * V.z, (y - V.y) * V.z, (z - V.h) * V.z), s = V.D / Math.max(V.D * 0.3, V.D - p[2]); return [(V.sx + p[0] * s - cam.x) * k, (V.sy + p[1] * s - cam.y) * k, p[2], V.z * s * k]; };
    Object.entries(batches).forEach(([name, b]) => {
      for (let j = from[name]; j < b.n; j++) {
        const d = b.d, i = j * STRIDE, p = spot(d[i + 9], d[i + 10], d[i + 11]);
        for (let c = 0; c < 3; c++) { const v = turn(d[i + c * 3], d[i + c * 3 + 1], d[i + c * 3 + 2]); for (let q = 0; q < 3; q++) d[i + c * 3 + q] = v[q] * p[3]; }
        if (name === 'bossEye') { const s = Math.hypot(d[i], d[i + 1], d[i + 2]), down = Arrival.back, a = down ? 0.05 * Math.sin(now * 0.9) : 0.16 * Math.sin(now * 0.9), e = down ? -0.62 : 0.12; d.set([s * Math.cos(a), 0, -s * Math.sin(a), 0, s * Math.cos(e), s * Math.sin(e), s * Math.sin(a), -s * Math.sin(e), s * Math.cos(a)], i); }   // oči se dívají do kamery, Medusa dolů na loď
        d[i + 9] = p[0]; d[i + 10] = p[1]; d[i + 11] = p[2] * k;
      }
    });
    for (let j = from.fx; j < fxN; j++) {
      const i = j * 12, p = spot(fxData[i], fxData[i + 1], 0), a = fxData[i + 7], v = turn(Math.sin(a), -Math.cos(a), 0);
      fxData[i] = p[0]; fxData[i + 1] = p[1]; fxData[i + 2] *= p[3]; fxData[i + 3] *= p[3] * (fxData[i + 4] === 3 ? Math.max(0.2, Math.hypot(v[0], v[1])) : 1); fxData[i + 7] = Math.atan2(v[0], -v[1]); fxData[i + 11] *= Math.min(1, Math.min(W, H) * 0.7 * k / fxData[i + 2]);   // velká záře by zblízka zalila obraz
    }
    for (let j = from.l; j < lights.length; j++) { const l = lights[j], p = spot(l.x, l.y, l.z); l.x = p[0]; l.y = p[1]; l.z = p[2] * k; l.r *= p[3]; l.i *= 0.45; }
  }

  // Věci v dálce, které dělají prostředí: jen dekorace za bojem, proto napůl v mlze
  function prop(o, R) {
    const far = [0.80, 0.68, 0.54][o.layer], z = -520 + o.layer * 40, c = R.rock[o.seed * 3 | 0], s = o.s, a = o.seed * 6.28, S = { kind: 1, seed: o.seed, far };
    if (o.kind === 'ice') put('rock' + (o.seed * 3 | 0), o.x, o.y, z, o.rot, a + o.rot, a * 2, s, s * 0.8, s, [0, 0, 0], c, S);
    else if (o.kind === 'coal') put('rock' + (o.seed * 3 | 0), o.x, o.y, z, o.rot, a + o.rot, a * 2, s, s, s, [0, 0, 0], c, { ...S, heat: R.heat });
    else if (o.kind === 'shard') put(o.seed > 0.5 ? 'shard' : 'crystalRock', o.x, o.y, z, o.rot, a + o.rot, a * 2, s, s * 1.5, s, hex('#6fc4d8'), c, { ...S, glow: 0.5 });
    else if (o.kind === 'ship') put(o.mesh, o.x, o.y, z, o.rot, 0.5 + 0.4 * Math.sin(a), a + o.rot * 2, s, s, s, [0.05, 0.045, 0.03], HULL_N, { seed: o.seed, far, glow: 0.1, heat: 0.2 });
    else if (o.kind === 'beam') put('pillar', o.x, o.y, z, o.rot, 0, a, s * 0.4, s * 4, s * 0.4, [0.06, 0.05, 0.03], HULL_N, { seed: o.seed, far, glow: 0.1 });
    else if (o.kind === 'ray') { const k = hex('#e0a050').map(v => v * 0.6); put('bossManta', o.x, o.y, z, o.rot, -0.1, 0.2 * Math.sin(now + a), s, s, s, k, [0.05, 0.13, 0.11], { kind: 7, seed: o.seed, far: far * 0.85, glow: 0.7 }); }
    else if (o.kind === 'jelly') {
      const k = hex('#7fe0b8').map(v => v * 0.7), t = 0.15 * Math.sin(now * 0.6 + a), b = [0.05, 0.15, 0.12];
      for (let i = 0; i < 5; i++) put('tentacle', o.x + (i - 2) * s * 0.36, o.y + s * 0.1, z - 6, t - (i - 2) * 0.12, 0, i, s * 0.7, s * (1.7 + 0.4 * Math.sin(i * 2.4)), s * 0.7, k, b, { kind: 8, seed: o.seed + i * 0.08, far: far * 0.85, glow: 0.8 });
      put('bossBell', o.x, o.y, z, t, 0.32, 0, s, s, s, k, b, { kind: 9, seed: o.seed, far: far * 0.8, glow: 0.9 }); fx(0, o.x, o.y - s * 0.2, s * 2, s * 2, 1, 0, 0, k, 0.10);
    }
  }
  let simDt = 0, corpse = null, blurX = 0, blurY = 0;
  let jets = [];   // trysky při průletu se kreslí až přes loď

  function gather(playing) {
    jets.length = 0;
    Object.values(batches).forEach(b => { b.n = 0; }); fxN = 0; lights.length = 0;
    const F = playing ? Math.min(3, dt * 60) : 0;

    if (Flight.on && !cine && state !== STATE.MENU) { Burst.clear(); flightScene(); boom(); return; }

    const film = Arrival.on && !cine && state === STATE.PLAYING;   // příchod bosse: na scéně je jen on
    world: { if (film) break world;
    // Vzdálené kameny v mlze (paralaxa)
    const realm = cine ? null : Realms.now, ROCK = realm ? realm.rock : ROCKS;
    if (realm) Realms.props.forEach(o => prop(o, realm));
    BG.swarm.forEach(p => {
      if (!p.verts.length) return;
      const far = p.layerIdx === 1 ? 0.86 : 0.7, m = info(p);
      put('rock' + (m.seed * 3 | 0), p.x, p.y, -500 + p.layerIdx * 60, p.rot, m.ax + p.rot * 0.7, m.ay, p.size * 1.3, p.size * 1.3, p.size * 1.3, [0, 0, 0], ROCK[m.seed * 3 | 0], { kind: 1, seed: m.seed, far });
    });
    BG.debris.forEach(p => { const m = info(p); put('rock' + (m.seed * 3 | 0), p.x, p.y, -420, p.rot, m.ax + p.rot, m.ay, p.size * 0.8, p.size * 0.8, p.size * 0.8, [0, 0, 0], ROCK[m.seed * 3 | 0], { kind: 1, seed: m.seed, far: 0.62 + 0.38 * (1 - Math.min(1, p.alpha * 5)) }); });

    if (cine) { cineScene(); return; }

    // Překážky a planety
    Hazards.list.forEach(h => {
      const m = info(h);
      if (h.type === 'planet') {
        const far = 0.55 - (h.depth || 1) * 0.25, c = hex(h.color), a = hex(h.atmo), g = (c[0] + c[1] + c[2]) / 3;
        const mute = v => v.map(k => (k * 0.22 + g * 0.78) * 0.3);   // tlumené barvy, ať planeta nekřičí přes nepřátele
        put('sphere', h.x, h.y, -480, h.rot + 0.4, 0.3, now * 0.03 + m.ay, h.size, h.size, h.size, mute(a), mute(c), { kind: 2, seed: m.seed, far });
        if (h.rings) put('ring', h.x, h.y, -480, h.ringAngle * 0.2 + 0.35, 1.18, 0, h.size, h.size, h.size, mute(c), mute(a), { kind: 5, seed: m.seed, far: far * 0.7 });
      } else if (h.type === 'pillar') {
        put('pillar', h.x, h.y, -10, 0, 0, Math.sin(now * 0.4 + m.seed * 6) * 0.25, h.w, h.h, h.w, hex('#e08a4a'), HULL_N, { seed: m.seed, glow: 0.7 + 0.3 * Math.sin(now * 2.4) });
      } else if (h.wreck && h.wreck !== 'rock') {   // vrak: kus nákladní lodi nebo utržený nosník
        const s = h.size * (h.wreck === 'cargo' ? 1.15 : 1);
        if (h.wreck === 'cargo') put('cargo', h.x, h.y, -10, h.rot, m.ax * 0.3 + Drift.tilt, h.rot * 0.6 + m.ay, s, s, s, hex('#8a5a34'), HULL_N, { seed: m.seed, heat: 0.35 });
        else { const L = s * 1.9; put('pillar', h.x + Math.sin(h.rot) * L / 2, h.y - Math.cos(h.rot) * L / 2, -10, h.rot, 0, h.rot * 0.8, s * 0.7, L, s * 0.7, hex('#8a5a34'), HULL_N, { seed: m.seed, glow: 0.3 }); }
      } else {
        put('rock' + (m.seed * 3 | 0), h.x, h.y, -20, h.rot, m.ax + h.rot * 0.5, m.ay, h.size * 1.02, h.size * 1.02, h.size * 1.02, [0, 0, 0], ROCK[2], { kind: 1, seed: m.seed, heat: realm && realm.heat || 0 });
      }
    });

    if (Drift.gate) { const g = Drift.gate, c = hex('#f2c75c'); for (let i = 0; i < 8; i++) { const a = now * 0.5 + i * Math.PI / 4; put('gem', g.x + Math.cos(a) * g.size * 1.14, g.y + Math.sin(a) * g.size * 1.14, 20, a, 0.3, now * 2 + i, 11, 16, 11, c, [0.2, 0.2, 0.2], { kind: 4, seed: 0.3, glow: 1.3 }); } fx(0, g.x, g.y, g.size * 1.5, g.size * 1.5, 1, 0, 0, c, 0.3); light(g.x, g.y, 50, g.size * 3, c, 1.4, 9); }
    Voyage.things.forEach(o => {   // palivo, vrak s díly a truhla na prodej
      const s = o.seed * 6;
      if (o.kind === 'cell') { const c = hex('#7fe6a0'); put('fuel', o.x, o.y, 6, Math.sin(now + s) * 0.4, 0.35, now * 1.4 + s, 13, 13, 13, c, [0.10, 0.18, 0.15], { seed: 0.3, glow: 1.3 }); fx(0, o.x, o.y, 46, 46, 1, 0, 0, c, 0.3); }
      else if (o.kind === 'kit') { const c = hex('#fff0dc'); fx(0, o.x, o.y, 70, 70, 1, 0, 0, [1, 0.62, 0.45], 0.4); light(o.x, o.y, 40, 190, c, 0.8, 7); }
      else if (o.kind === 'hulk') { put('cargo', o.x, o.y, -6, s + now * 0.05, 0.25, now * 0.12 + s, 46, 46, 46, hex('#8fd3ea'), HULL_N, { seed: o.seed, heat: 0.15, glow: 0.6 + o.q }); light(o.x, o.y, 40, 190, hex('#8fd3ea'), 0.5 + o.q, 4); }
      else if (o.kind === 'flare') { const c = hex('#f0953c'), v = 1 + o.q * 5; for (let i = 0; i < 3; i++) { const a = now * v + i * Math.PI * 2 / 3; put('gem', o.x + Math.cos(a) * 26, o.y + Math.sin(a) * 26, 20, a, 0.5, now * 2 + i, 9, 21, 9, c, [0.2, 0.12, 0.06], { kind: 4, seed: 0.3, glow: 1.1 + o.q }); } fx(0, o.x, o.y, 70 + o.q * 60, 70 + o.q * 60, 1, 0, 0, c, 0.35); light(o.x, o.y, 40, 170, c, 0.6 + o.q, 7); }
      else { put('chest', o.x, o.y, 10, Math.sin(now) * 0.1, 0.25, Math.sin(now * 1.3) * 0.35, 25, 25, 25, hex('#c9a65a'), [0.16, 0.12, 0.08], { seed: 0.3, glow: 0.7 }); light(o.x, o.y, 30, 130, hex('#ffc23d'), 0.4, 3); }
    });
    if (Voyage.gate) { const g = Voyage.gate, c = hex('#f2c75c'), v = 0.5 + g.q * 3; for (let i = 0; i < 12; i++) { const a = now * v + i * Math.PI / 6; put('gem', g.x + Math.cos(a) * g.r * 0.8, g.y + Math.sin(a) * g.r * 0.8, 20, a, 0.3, now * 2 + i, 12, 18, 12, c, [0.2, 0.2, 0.2], { kind: 4, seed: 0.3, glow: 1.3 + g.q }); } fx(0, g.x, g.y, g.r * (0.7 + g.q), g.r * (0.7 + g.q), 1, 0, 0, c, 0.25 + g.q * 0.35); light(g.x, g.y, 50, g.r * 2, c, 0.8 + g.q, 9); }
    if (Sectors.beacon) { const b = Sectors.beacon, c = hex(b.in ? '#8fe6b0' : '#f2c75c'); put('gem', b.x, b.y, 30, 0, 0.3, now * (1 + b.q * 5), 24, 30, 24, c, [0.2, 0.2, 0.2], { kind: 4, seed: 0.3, glow: 1.2 + b.q }); fx(0, b.x, b.y, 80 + b.q * 60, 80 + b.q * 60, 1, 0, 0, c, 0.4); light(b.x, b.y, 50, b.r * 1.4, c, 0.8 + b.q, 9); }

    // Nepřátelé
    Enemies.list.forEach(o => {
      const m = info(o); rec = m;
      if (o.hp < m.hp) m.flash = 1;
      m.hp = o.hp; m.flash *= Math.pow(0.78, F);
      const dmg = o.maxHp > 1 ? 1 - o.hp / o.maxHp : 0, heat = Math.min(1, dmg * 0.8 + (o.burnTimer > 0 ? 0.5 : 0));
      const pop = 1 + m.flash * 0.1, base = { flash: m.flash * 0.38, seed: m.seed, heat };
      if (o.role === 'freighter') { const s = o.size * 1.15 * pop, a = Math.atan2(o.vy, o.vx) + Math.PI / 2, bx = -Math.sin(a), by = Math.cos(a); put('cargo', o.x, o.y, 4, a + Math.PI / 2, 0, Math.sin(now + m.ax) * 0.12, s, s, s, hex('#a9d86a'), HULL_E, base); fx(3, o.x + bx * s * 1.5, o.y + by * s * 1.5, s * 0.4, s * 0.6, 0.9, m.seed, a, [1, 0.5, 0.2], 1); light(o.x, o.y, 20, 110, hex('#a9d86a'), 0.6, 2); return; }
      if (o.role === 'cargo') { const s = o.size * 1.05 * pop; put('cargo', o.x, o.y, 0, 0, 0, Math.sin(now * 1.5 + m.ax) * 0.35, s, s, s, hex('#a9d86a'), HULL_N, base); light(o.x, o.y, -10, 80, hex('#a9d86a'), 0.5, 1); return; }
      if (o.role === 'fuel') { const s = o.size * 1.15 * pop; put('fuel', o.x, o.y, 0, o.rot, 0.3, now * 0.8, s, s, s, hex('#ff8a2a'), [0.22, 0.15, 0.1], base); light(o.x, o.y, -10, 80, hex('#ff8a2a'), 0.5, 1); return; }
      if (o.role === 'crystalRock') { const s = o.size * 1.15 * pop; put('crystalRock', o.x, o.y, 0, o.rot, Math.sin(now * 0.6 + m.ax) * 0.4, Math.cos(now * 0.5 + m.ay) * 0.4, s, s, s, hex('#f2d488'), ROCKS[2], { ...base, kind: 1 }); light(o.x, o.y, -20, 120, hex('#f2d488'), 0.7, 2); return; }
      if (o.tier === 1 && !o.minion) { const s = o.size * 1.08 * pop; put('rock' + (m.seed * 3 | 0), o.x, o.y, 0, o.rot, m.ax + o.rot * 0.8, m.ay + o.rot * 0.5, s, s, s, [0, 0, 0], ROCKS[m.seed * 3 | 0], { ...base, kind: 1 }); return; }

      const R = ROLE[o.role] || ROLE.chaser, c = hex(R.c), ang = o.face ?? Math.atan2(o.vy, o.vx) + Math.PI / 2;
      const s = (o.role === 'elite' ? o.size * 1.2 : Math.max(o.minion ? 15 : 24, o.size * 0.98)) * pop;
      // Náklon do zatáčky podle změny směru
      const turn = Utils.clamp((o.vx - m.vx) * 0.9, -0.8, 0.8); m.vx = o.vx; m.bank += (turn * 3 - m.bank) * Math.min(1, 0.08 * F);
      const roll = Utils.clamp(m.bank, -0.7, 0.7) + Math.sin(now * 1.7 + m.ax) * 0.1;
      put(R.m, o.x, o.y, o.role === 'elite' ? 12 : 4, ang, 0, roll, s, s, s, c, R.hull || (R.hull = HULL_E.map((v, i) => v * 0.5 + c[i] * 0.24)), base);
      const bx = -Math.sin(ang), by = Math.cos(ang), fl = s * (0.5 + 0.12 * Math.sin(now * 40 + m.ax));
      fx(3, o.x + bx * (s * 0.62 + fl), o.y + by * (s * 0.62 + fl), s * 0.34, fl, 0.85, m.seed, ang, [1, 0.36, 0.12], 1);
      if (o.role === 'elite') light(o.x, o.y + s * 0.8, -20, 200, c, 0.7, 5);
      else if (o.role === 'bomber') { const p = 0.5 + 0.5 * Math.sin(now * 8); light(o.x, o.y, 30, 100, c, 0.6 * p, 2); }
    });
    rec = null; Burst.draw(simDt, raw);

    // Loot
    Enemies.gems.forEach(g => { const c = g.value >= 10 ? '#ffd257' : g.value >= 3 ? '#d3e06a' : g.value === 2 ? '#a9e07a' : '#7fd98c', s = (g.value >= 10 ? 9.5 : g.value >= 3 ? 8 : 6.5), m = info(g);
      put('gem', g.x, g.y, 6, Math.sin(now + m.ax) * 0.2, 0, now * 2.4 + m.ax, s, s, s, hex(c), [0.2, 0.2, 0.2], { kind: 4, seed: m.seed, glow: 1.5 }); fx(0, g.x, g.y, s * 2.6, s * 2.6, 1, 0, 0, hex(c), 0.35); });
    Enemies.crystals.forEach(g => { const m = info(g), s = g.size * 0.95, y = g.y + Math.sin(g.bobPhase) * 4; put('gem', g.x, y, 6, 0.2, 0, now * 1.8 + m.ax, s, s, s, hex('#f2d488'), [0.2, 0.2, 0.2], { kind: 4, seed: m.seed, glow: 0.7 }); fx(0, g.x, y, s * 2.6, s * 2.6, 1, 0, 0, hex('#f2d488'), 0.14); });
    Enemies.chests.forEach(c => { const y = c.y + Math.sin(c.age * 0.07) * 4; put('chest', c.x, y, 10, Math.sin(now) * 0.1, 0.25, Math.sin(now * 1.3) * 0.35, 21, 21, 21, hex('#ffc23d'), [0.16, 0.09, 0.05], { seed: 0.3, glow: 1.3 }); fx(0, c.x, y, 64, 64, 1, 0, 0, hex('#ffb13d'), 0.3); light(c.x, y, -30, 170, hex('#ffb13d'), 1.2, 6); });
    Enemies.pickups.forEach(p => { const y = p.y + Math.sin(p.bobPhase) * 5, s = p.size * 1.12; put('pickup', p.x, y, 8, 0, Math.sin(now * 1.4) * 0.22, Math.cos(now * 1.1) * 0.3, s, s, s, hex(p.color), HULL_N, { seed: 0.7 }); fx(0, p.x, y, s * 2.4, s * 2.4, 1, 0, 0, hex(p.color), 0.35); light(p.x, y, -20, 110, hex(p.color), 0.7, 2); });
    Enemies.bullets.forEach(b => light(b.x, b.y, 24, 80, hex('#ff6a4a'), 1, 3));

    }

    // Boss
    const B = film && !Arrival.boss ? null : Boss.view, dead = B && B.b.dying, mark = B && (film || dead) ? stageFrom() : null;
    if (!B && corpse) { Burst.corpse(corpse.items, corpse.x, corpse.y); impact(corpse.x, corpse.y, 700, 1); [[1, 0.62, 0.25], [1, 0.88, 0.6]].forEach((c, i) => Burst.spark(corpse.x + off.x, corpse.y + off.y, c, 700, 900 - i * 420, 1.5)); }
    if (!dead) corpse = null;
    if (B) {
      const m = info(B.b), r = B.b.size, p2 = B.phase === 2, wk = B.charge * B.charge * (3 - 2 * B.charge), rc = B.recoil, pu = (0.7 + 0.3 * Math.sin(now * (p2 ? 8 : 3.6))) * (1 + wk * 0.9 + rc * 0.5);
      // Nápřah: tělo se stáhne (wk), při výstřelu vyrazí (rc). Loď zpětný ráz odhodí, leviathan vystřelí hlavou.
      const lunge = B.kind === 'guardian' ? rc * 0.3 - wk * 0.3 : B.kind === 'cruiser' ? wk * 0.06 - rc * 0.24 : 0, tremble = reduced ? 0 : Math.sin(now * 55) * 1.6 * Math.max(0, wk - 0.55);
      const x = B.b.x + (B.b.shakeX || 0) + Math.cos(B.face) * lunge * r + tremble, y = B.b.y + Math.sin(B.face) * lunge * r;
      const sqx = B.kind === 'crystal' ? 1 + wk * 0.16 - rc * 0.16 : 1 + wk * 0.12 - rc * 0.09, sqy = B.kind === 'crystal' ? 1 - wk * 0.24 + rc * 0.26 : 1 - wk * 0.13 + rc * 0.17;
      const fl = B.b.hitFlash > 0 ? B.b.hitFlash / 8 * (B.kind === 'nautilus' ? 0.16 : 0.45) : 0, die = B.b.dying ? 1 : 0, hurt = 1 - B.b.hp / (B.b.maxHp || 1);
      const heat = Math.min(1, 0.42 + hurt * 0.35 + (p2 ? 0.15 : 0) + die * 0.4), c = p2 ? hex('#ff5a30') : hex('#ff9a3c');
      const wound = Math.min(0.9, hurt * 0.6 + die * 0.5);
      // Bod na těle (px, py v délkách modelu) → obrazovka
      const at = (az, px, py, k) => { px *= sqx; py *= sqy; return [x + (px * Math.cos(az) - py * Math.sin(az)) * k, y + (px * Math.sin(az) + py * Math.cos(az)) * k]; };
      const lx = Utils.clamp((Player.x - x) / 400, -0.6, 0.6), ly2 = Utils.clamp((Player.y - y) / 400, -0.6, 0.6);
      const eye = (az, px, py, k, z, s, col) => { const p = at(az, px, py, k); s *= 1 + wk * 0.4 + rc * 0.15; put('bossEye', p[0], p[1], z, 0, -ly2, lx, s, s, s, col, [0.05, 0.1, 0.11], { kind: 6, seed: 0.4 + px, glow: 1.3 * pu, flash: fl }); };
      if (B.kind === 'cruiser') {
        // Živá loď: rejnok s hlavou k hráči
        const roll = Utils.clamp((B.b.vx || 0) * -0.14, -0.4, 0.4), R = r * 1.2, cc = hex(p2 ? '#e2704c' : '#f0a04a'), az = B.face + Math.PI / 2 + roll * 0.25;
        put('bossManta', x, y, 10, az, -0.12 + wk * 0.2 - rc * 0.22, roll, R * sqx, R * sqy, R, cc, [0.055, 0.13, 0.15], { kind: 7, seed: 0.05, heat: wound, flash: fl, glow: 0.8 + 0.5 * pu });
        eye(az, 0, -0.74, R, R * 0.17, R * 0.17, cc); [-1, 1].forEach(s => eye(az, s * 0.24, -0.5, R, R * 0.27, R * 0.075, cc));
        [-0.3, 0.3].forEach((e, i) => { const L = r * (0.5 + 0.05 * Math.sin(now * 9 + i * 2)), p = at(az, e, 0.78, R); fx(3, p[0] - Math.sin(az) * L, p[1] + Math.cos(az) * L, r * 0.22, L, 0.8, i * 0.3, az, [0.3, 0.75, 0.72], 1); });
        // Hlavně po bocích se před salvou rozžhaví
        if (B.wind && B.wind.kind === 'salvo') [-1, 1].forEach(s => { const p = at(az, s * 0.75, -0.25, R); fx(0, p[0], p[1], r * (0.2 + wk * 0.5), r * (0.2 + wk * 0.5), 1, 0, 0, [1, 0.5, 0.2], 0.7); light(p[0], p[1], 40, 160, [1, 0.5, 0.2], 1.4 * wk, 9); });
      } else if (B.kind === 'crystal') {
        // Vesmírná medúza: zvon, krajková ramena, chapadla
        const f = B.b.fade === undefined ? 1 : B.b.fade, R = r * 1.15 * (0.3 + 0.7 * f), cc = hex(p2 ? '#ee8f6a' : '#6fd0c4'), wc = hex('#ff9a6e'), tilt = Math.sin(now * 0.7) * 0.16;
        if (f > 0.04) {
          for (let i = 0; i < 11; i++) { const e = i / 10 * 2 - 1, L = R * (1.7 + 0.5 * Math.sin(i * 2.4)) * (1 - wk * 0.35 + rc * 0.3), p = at(tilt, e * 0.92, 0.08, R); put('tentacle', p[0], p[1], -R * 0.4 * Math.cos(i * 2.1), tilt - e * (0.3 + wk * 0.55 - rc * 0.22), 0, i, R * 0.75, L, R * 0.75, cc, [0.06, 0.14, 0.16], { kind: 8, seed: i * 0.083, flash: fl, glow: (0.8 + pu) * f }); }
          for (let i = 0; i < 4; i++) { const e = i / 3 * 2 - 1, p = at(tilt, e * 0.3, 0.05, R); put('frill', p[0], p[1], R * 0.1 * i, tilt - e * 0.16, 0, i * 0.7, R * 1.2, R * (1.25 + 0.2 * (i % 2)), R, wc, [0.2, 0.11, 0.1], { kind: 8, seed: i * 0.21, flash: fl, glow: 0.8 * f }); }
          put('bossBell', x, y, 0, tilt, 0.32, 0, R * sqx, R * sqy, R * sqx, cc, [0.055, 0.14, 0.17], { kind: 9, seed: 0.55, heat: wound, flash: fl, glow: (0.7 + 0.5 * pu) * f });
          [[0, -0.36, 0.27]].forEach(e => eye(tilt, e[0], e[1], R, R * 1.1, R * e[2], wc));
        }
        if (f < 0.98) fx(2, x, y, r * (1 + (1 - f) * 1.6), r * (1 + (1 - f) * 1.6), f, 0.4, 0, cc, 1);
      } else if (B.kind === 'nautilus') {
        // Loděnka: ulita s komorami plnými hvězd, z ústí kouká hlava s jedním okem a věncem chapadel. Při kutálení se schová
        const R = r * 1.15, cc = hex(p2 ? '#ffab62' : '#ffcf86'), az = B.face + Math.PI / 2 + (B.b.spin || 0) + Math.sin(now * 0.8) * 0.05, k = 1 - (B.b.tuck || 0), flesh = [0.34, 0.20, 0.13], ha = az + 0.52;
        const hx = -0.546 + 0.10 * (1 - k), hy = -0.315 - 0.17 * (1 - k), head = at(az, hx, hy, R), hs = R * (0.45 + 0.55 * k) * (1 - wk * 0.08 + rc * 0.12), hp = (px, py) => [head[0] + (px * Math.cos(ha) - py * Math.sin(ha)) * hs, head[1] + (px * Math.sin(ha) + py * Math.cos(ha)) * hs];
        const pull = B.wind && B.wind.kind === 'well' ? wk : 0;
        if (k > 0.08) for (let i = 0; i < 16; i++) {
          const e = (i % 8) / 7 * 2 - 1, up = i >> 3, L = R * (up ? 1.15 : 1.45) * (0.85 + 0.25 * Math.sin(i * 2.3)) * k * (1 - wk * 0.25 + rc * 0.35), p = hp(e * 0.17, -0.4);
          put('tentacle', p[0], p[1], up ? R * 0.16 : -R * 0.14, ha + Math.PI + e * (0.62 + pull * 0.9 + 0.12 * Math.sin(now * 1.3 + i)), 0, i, R * 0.62, L, R * 0.62, cc, flesh, { kind: 8, seed: i * 0.083, flash: fl, glow: 0.5 + pu * 0.5 });
        }
        if (k > 0.02) put('nautHead', head[0], head[1], 0, ha, 0, 0, hs, hs, hs, cc, [0.36, 0.27, 0.19], { kind: 10, seed: 0.17, flash: fl, heat: wound * 0.4, glow: pu });
        put('nautShell', x, y, 0, az, 0.06 * Math.sin(now * 0.7), 0.08 * Math.sin(now * 0.55), R * sqx, R * sqy, R, cc, [0.60, 0.50, 0.37], { kind: 10, seed: 0.31, flash: fl, heat: wound * 0.6, glow: (film ? 1 : 0.85) * (0.75 + 0.45 * pu + wk * 0.45) });
        if (k > 0.12) { const p = hp(-0.09, -0.1), s = R * 0.17 * k * (1 + wk * 0.3); put('bossEye', p[0], p[1], R * 0.42, 0, -ly2, lx, s, s, s, cc, [0.05, 0.1, 0.11], { kind: 6, seed: 0.4, glow: 1.3 * pu, flash: fl }); }
        if (B.roll) fx(2, x, y, R * 1.35, R * 1.35, 0.55, 0.3, 0, cc, 0.7);
        if (pull > 0) { fx(0, x, y, r * (2 + pull * 2.4), r * (2 + pull * 2.4), 1, 0, 0, [1, 0.74, 0.42], 0.09 * pull); light(x, y, -R, 460, [1, 0.72, 0.4], 1.1 * pull, 10); }
      } else {
        // Leviathan: hlava míří na hráče, tělo se táhne za ní a mizí v dálce
        const cc = hex(p2 ? '#e2704c' : '#f0a04a'), R = r * 1.12, gap = R * 0.92, N = 20, skinC = [0.06, 0.125, 0.14];
        if (!lev || lev.b !== B.b) lev = { b: B.b, a: Math.PI, p: Array.from({ length: N }, (_, i) => ({ x: x + Math.sin(i * 0.5) * R, y: y - i * gap })) };
        let da = B.face + Math.PI / 2 - lev.a; da = Math.atan2(Math.sin(da), Math.cos(da)); lev.a += da * Math.min(1, 0.25 * F);
        const az = lev.a, P = lev.p, nk = at(az, 0, 0.75, R); P[0].x = nk[0]; P[0].y = nk[1];
        for (let i = 1; i < N; i++) {
          const q = P[i], o = P[i - 1], sw = now * 1.1 - i * 0.55;   // plave: vlna běží od hlavy k ocasu, tělo se táhne směrem od hráče
          const reach = i * gap * 0.62, side = Math.sin(now * 0.3 + i * 0.35) * R * (0.6 + i * 0.16);
          q.x += (Math.cos(az) * Math.cos(sw) * 1.5 + (x - Math.cos(B.face) * reach - Math.sin(B.face) * side - q.x) * 0.012) * F; q.y += (Math.sin(az) * Math.cos(sw) * 1.5 + (y - Math.sin(B.face) * reach + Math.cos(B.face) * side - q.y) * 0.012) * F;
          const dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy) || 1, g = gap * (1 - i / N * 0.55); q.x = o.x + dx / d * g; q.y = o.y + dy / d * g;
        }
        for (let i = N - 1; i > 0; i--) {
          const q = P[i], o = P[i - 1], t = i / N, k = R * (0.96 - 0.72 * t * t - 0.08 * t), a = Math.atan2(o.y - q.y, o.x - q.x) + Math.PI / 2;
          put(i === N - 1 ? 'levTail' : 'levSeg', q.x, q.y, -80 - i * 12, a, 0, Math.sin(now * 1.1 - i * 0.55) * 0.3, k, k * 1.08, k, cc, skinC, { kind: 7, seed: i * 0.041, heat: wound * 0.6, far: Math.min(0.62, t * 0.75), flash: fl, glow: (0.8 + 0.4 * pu) * (1 - t * 0.5) });
          if (die && Math.random() < 0.04 * F) Particles.spawnExplosion(q.x, q.y, 16 + Math.random() * 18);
        }
        for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, n = 1 + (i >> 1), p = at(az, s * (0.4 + n * 0.13), -0.55 + n * 0.26, R); put('tentacle', p[0], p[1], -6, az + Math.PI - s * (0.45 + n * 0.42) * -1, 0, i, R * 0.9, R * (1.25 + n * 0.2), R * 0.9, cc, skinC, { kind: 8, seed: i * 0.13, flash: fl, glow: pu }); }
        const mouth = B.breath ? 0.62 : B.wind && /breath|roar|swarm/.test(B.wind.kind) ? wk * 0.6 : B.dash ? 0.5 : 0, open = 0.18 + 0.12 * Math.sin(now * 2.2) + (p2 ? 0.16 : 0) + die * 0.35 + Math.max(mouth, rc * 0.45);
        if (mouth > 0.05) { const p = at(az, 0, -0.85, R), g = r * (0.35 + mouth); fx(0, p[0], p[1], g, g, 1, 0, 0, [1, 0.52, 0.2], 0.75); light(p[0], p[1], 40, 240, [1, 0.5, 0.2], 1.6 * mouth, 10); }
        for (let i = 0; i < 12; i++) {   // kry obíhají hlavu, při útoku se rozestoupí
          const a = i / 12 * 6.2832 + now * 0.35, e = 1.02 + open * 0.7 + 0.06 * Math.sin(i * 5), p = at(az, Math.cos(a) * e, -0.35 + Math.sin(a) * 0.34), k = R * (0.10 + 0.05 * Math.sin(i * 2.7) ** 2);
          put('shard', p[0], p[1], Math.sin(a) * R * 0.95, a + i, i + now * 0.4, i * 2, k, k * 1.7, k, cc, ROCKS[2], { kind: 1, seed: i * 0.08, heat: 0.35 });
        }
        { const p = at(az, 0, 0.42, R); put('ring', p[0], p[1], 0, az, 0.35, 0, R * 0.66, R * 0.66, R * 0.66, cc.map(v => v * (film ? 0.2 : 0.13)), hex('#6fb9c4').map(v => v * 0.2), { kind: 5, seed: 0.4, far: film ? 0.2 : 0.4 }); }
        put('levHead', x, y, 0, az, -0.1 + wk * 0.18 - rc * 0.15, Utils.clamp(da * -0.6, -0.4, 0.4), R * sqx, R * sqy, R, cc, skinC, { kind: 7, seed: 0.05, heat: wound, flash: fl, glow: 0.8 + 0.5 * pu });
        eye(az, 0, -0.7, R, R * 0.36, R * 0.38, cc);
      }
      const aura = B.kind === 'nautilus' ? [1, 0.72, 0.4] : null;
      fx(0, x, y, r * 3, r * 3, 1, 0, 0, aura || (B.kind === 'crystal' ? hex('#58c9b8') : [1, 0.32, 0.12]), 0.13 * pu * (B.b.fade || 1));
      light(x, y, -r * 0.6, 420, aura || (B.kind === 'crystal' ? hex('#6fdccb') : c), 1.3 * pu * (B.b.fade || 1), 9);
      B.bullets.forEach(b => {
        if (b.mine) { const k = 13 + 3 * Math.sin(now * (6 + 14 * (1 - Math.min(1, b.fuse / 95)))); put('mine', b.x, b.y, 8, now + b.seed, 0.4, now * 0.7, k, k, k, hex('#e2604c'), [0.13, 0.13, 0.14], { seed: b.seed / 7, glow: 1.4 }); }
      });
      B.bullets.forEach(b => {   // kameny, které loděnka vrhá: žhavé, ať je vidět, odkud letí
        if (!b.stone) return; const k = b.size * 1.35 * (b.orb && b.hold > 0 ? Utils.clamp(b.orb.born / 26, 0.05, 1) : 1), q = now * (b.hold > 0 ? 1.4 : 5) + b.seed * 9;
        put('rock' + (b.seed * 3 | 0), b.x, b.y, 14, q, q * 0.7, b.seed * 6, k, k, k, [1, 0.62, 0.3], ROCKS[1], { kind: 1, seed: b.seed, heat: 0.95 }); fx(0, b.x, b.y, k * 2.4, k * 2.4, 1, 0, 0, [1, 0.55, 0.22], 0.45);
        if (b.hold <= 0) { const v = Math.atan2(b.vy, b.vx); fx(3, b.x - Math.cos(v) * k * 2.2, b.y - Math.sin(v) * k * 2.2, k * 0.8, k * 2, 0.7, b.seed, v + Math.PI / 2, [1, 0.5, 0.18], 1); }
      });
      B.beams.forEach(l => { if (l.warn <= 0) for (let i = 0; i < 3; i++) light(l.x, H * (0.2 + i * 0.3), 30, 260, [1, 0.6, 0.3], 2.2, 11); });
      B.bullets.forEach(b => { if (Math.random() < 0.6) light(b.x, b.y, 24, 90, hex(b.halo && b.halo.length === 7 ? b.halo : '#ff8a2a'), 1, 3); });
      if (die && Math.random() < 0.3 * F) Particles.spawnExplosion(x + (Math.random() - 0.5) * r * 2, y + (Math.random() - 0.5) * r * 2, 18 + Math.random() * 20);
      if (die) impact(x, y, r * 7, 0.7);
      if (dead) {   // zapamatovat tělo, až zmizí, rozletí se na kusy
        corpse = { x, y, items: [] };
        Object.entries(batches).forEach(([k, b]) => { for (let j = mark[k]; j < b.n; j++) if (k !== 'mine' && k !== 'ring' && !k.includes('#')) corpse.items.push({ name: k, M: b.d.slice(j * STRIDE, (j + 1) * STRIDE) }); });
      }
    }
    if (film) {
      if (mark) stage(mark, Arrival.view);
      (Arrival.arms || []).forEach(a => {   // chapadla, která roztahují trhlinu
        const c = hex('#f0a04a'), k = 1 / cam.k; put('tentacle', (a.x - cam.x) * k, (a.y - cam.y) * k, 0, a.a, 0, a.i, a.w * 1.9 * k, a.L * k, a.w * 1.9 * k, c, [0.06, 0.125, 0.14], { kind: 8, seed: a.i * 0.083, glow: 1, far: -0.001 });
      });
      if (!Arrival.ship) return;
    }

    // Hráč
    if (state === STATE.PLAYING) {
      const inv = Player.invincible, vis = true, spinning = Drift.loop || Player.loop, blink = !film && !spinning && inv > 0 && Math.floor(inv / 4) % 2 ? 0.75 : 0;   // po zásahu bliká, ale nikdy nezmizí
      // Náklon do zatáčky: jak rychle se čumák otáčí a kolik loď letí bokem
      const back = film && Arrival.back, hd = film ? 0 : Player.heading, hx = Math.sin(hd), hy = -Math.cos(hd), fwd = Player.vx * hx + Player.vy * hy, lat = -Player.vx * hy + Player.vy * hx;
      const dh = Math.atan2(Math.sin(hd - lastHd), Math.cos(hd - lastHd)); lastHd = hd;
      bank  += (Utils.clamp((F ? dh / F : 0) * 6 + lat * 0.06, -0.85, 0.85) - bank) * Math.min(1, 0.16 * F);
      pitch += (Utils.clamp(fwd * 0.03, -0.3, 0.3) - pitch) * Math.min(1, 0.14 * F);
      if (film) { bank = 0.06 * Math.sin(now * 1.3); pitch = back ? 1.22 + 0.03 * Math.sin(now) : 0; }   // za lodí: je vidět zezadu s motory
      const x = Player.x, y = Player.y, s = Player.h * 2;
      const boost = activePU.speed > 0, ec = boost ? [0.35, 1, 0.6] : [0.3, 0.75, 1];
      if (vis) {
        meshes.me = meshes.halo = meshes[SHIP_COL[Player.ship] ? Player.ship : 'fighter'];
        const yb = y + Math.sin(now * 2) * 0.8;
        // Světlý obrys: silueta posunutá do osmi směrů, loď se kreslí přes ni
        for (let i = 0; i < 8; i++) {
          const ox = Math.cos(i * 0.7854), oy = Math.sin(i * 0.7854);
          put('halo', x + ox * 1.9, yb + oy * 1.9, 18, hd, pitch + spinning, bank, s, s, s, TRIM, TRIM, { seed: 0.12, flash: 0.7 });
          put('halo', x + ox * 6, yb + oy * 6, -50, hd, pitch + spinning, bank, s, s, s, [0, 0, 0], [0, 0, 0], { seed: 0.12, far: 1 });   // tmavý okraj ji odřízne od záře za ní
        }
        put('me', x, yb, 18, hd, pitch + spinning, bank, s, s, s, TRIM.map(v => v * 0.6), hullOf(Player.ship), { seed: 0.12, flash: blink });
        const thr = Drift.on && !Player.dashing ? 0 : Utils.clamp(0.7 + fwd * 0.1, 0.6, 1.6) * (Player.dashing ? 2.4 : boost ? 1.5 : 1), cb = Math.cos(bank);
        (Player.ship === 'scout' ? [-0.17, 0.17] : Player.ship === 'tank' ? [-0.6, 0, 0.6] : [-0.42, 0, 0.42]).forEach((e, i) => {
          const L = s * (0.52 + 0.06 * Math.sin(now * 50 + i * 2)) * thr;
          const q = e * s * cb, d = s * 0.6 + L;
          if (back) { jets.push([x + q, y + s * 0.24, s * 0.34 * (1 + 0.08 * Math.sin(now * 47 + i)), ec, i]); return; }
          if (thr) fx(3, x - hy * q - hx * d, y + hx * q - hy * d, s * 0.19, L, 0.6, i * 0.31, hd, ec, 1);
        });
        if (thr) light(x - hx * s * 1.1, y - hy * s * 1.1, 14, 90, ec, 0.45, 8);
      }
      if (activePU.shield > 0) { const a = Math.min(1, activePU.shield / 120); fx(4, x, y, s * 1.55, s * 1.55, a, 0, 0, [0.25, 0.7, 1], 1); light(x, y, 40, 140, [0.25, 0.7, 1], 0.7, 7); }
    }

    // Výběr lodí: stejné modely jako ve hře, natočené šikmo, ať je vidět tvar
    if (state === STATE.MENU && showroom) {
      showroom.forEach((o, i) => {
        const h = o.hover, r = Math.sin(now * 0.7 + i * 1.7) * (0.35 + h * 0.35), tilt = -0.5 - h * 0.12, s = o.s * (1 + h * 0.14), az = Math.sin(now * 0.45 + i) * 0.1;
        put(o.id, o.x, o.y, 60, az, tilt, r, s, s, s, TRIM, hullOf(o.id), { seed: 0.12 });
        (o.id === 'scout' ? [-0.17, 0.17] : o.id === 'tank' ? [-0.6, 0, 0.6] : [-0.42, 0, 0.42]).forEach((e, k) => {
          const L = s * (0.3 + h * 0.22 + 0.04 * Math.sin(now * 50 + k * 2)), q = e * s * Math.cos(r), d = s * 0.52 + L;
          fx(3, o.x + q * Math.cos(az) - d * Math.sin(az), o.y + q * Math.sin(az) + d * Math.cos(az), s * 0.19, L, 0.5 + h * 0.5, k * 0.31, az, [0.3, 0.75, 1], 1);
        });
        light(o.x - s * 0.8, o.y - s * 1.1, 150, s * 4, [1, 0.86, 0.66], 0.9 + h * 0.8, 9);
      });
    }
    // Střely svítí na okolí, ale ne na vlastní loď: ta by se jinak přepálila do bílé
    const pr = Weapons.projectiles, st = Math.max(1, Math.ceil(pr.length / 8)), far = p => state !== STATE.PLAYING || Math.hypot(p.x - Player.x, p.y - Player.y) > 150;
    for (let i = 0; i < pr.length; i += st) { const p = pr[i]; if (!p.ring && far(p)) light(p.x, p.y, 20, 90, hex(p.color), 0.8, 2 + (i % 2)); }

    boom();
    ambient();
  }
  // Trosky a výbuchy
  function boom() {
    Particles.debris.forEach(d => { const m = info(d), s = 8 * Math.min(1, d.life * 2); put('shard', d.x, d.y, 14, d.rot, m.ax + d.rot * 1.7, m.ay + d.rot, s, s * 0.8, s * 0.6, [0, 0, 0], ROCKS[1], { kind: 1, seed: m.seed, heat: Math.max(0, d.life - 0.35) }); });
    Particles.explosions.forEach(e => {
      const m = info(e), k = Particles.calm(e.x, e.y, e.radius);   // u lodi a v davu výbuchy ustoupí
      if (e.type === 'fire') {
        fx(1, e.x, e.y, e.radius * 1.12, e.radius * 1.12, e.life, m.seed, m.ax, [1, 1, 1], 0.9 * k); light(e.x, e.y, 40, e.maxR * 3 + 50, [1, 0.5, 0.18], 1.8 * e.life * k, 10 + e.maxR * 0.02);
        if (!seenExp.has(e)) { seenExp.add(e); if (e.maxR > 90) impact(e.x, e.y, e.maxR * 2.6, Math.min(0.85, e.maxR / 150)); }
      } else if (e.type === 'flash') fx(0, e.x, e.y, e.radius * 1.2, e.radius * 1.2, e.life * e.life, 0, 0, [1, 0.72, 0.4], 0.45 * k);
      else fx(2, e.x, e.y, e.radius * 1.14, e.radius * 1.14, e.life, m.seed, 0, [1, 0.6, 0.28], 0.4 * k);
    });
  }
  function ambient() {
    if (tier > 1) for (let i = 0, n = W < 560 ? 5 : 9; i < n; i++) {
      const p = i * 0.618 % 1, sp = 0.5 + p, yy = (wrap(p * 7.3 + scroll * 26 * sp - off.y / H * sp * 1.3, 1.3) - 0.15) * H, xx = (wrap(i * 0.377 + 0.03 * Math.sin(now * 0.3 + i) - off.x / W * sp * 1.3, 1.2) - 0.1) * W, r = 13 + p * 24;
      fx(5, xx, yy, r, r, 1, p, 0, i % 3 && !inPlay ? [1, 0.62, 0.34] : [0.35, 0.75, 0.85], inPlay ? 0.045 : 0.075);
    }
    const ub = Ultimate.beam, uh = Ultimate.hole, ap = Abilities.wave;
    if (ub && ub.x1 !== undefined) for (let i = 1; i < 5; i++) light(ub.x1 + (ub.x2 - ub.x1) * i * 0.13, ub.y1 + (ub.y2 - ub.y1) * i * 0.13, 40, 240, [1, 0.7, 0.3], 1.3, 12);
    if (uh) { light(uh.x, uh.y, 50, 300, [1, 0.55, 0.2], 1.4, 12); impact(uh.x, uh.y, 200, 0.4); }
    if (ap) impact(ap.x, ap.y, ap.r * 1.4, 0.35);
    const w = Ultimate.wave;
    if (w) { fx(2, w.x, w.y, w.r * 1.14, w.r * 1.14, 1, 0.3, 0, [0.35, 1, 0.85], 1); light(w.x, w.y, 70, w.r + 260, [0.3, 1, 0.82], 1.6, 12); impact(w.x, w.y, w.r * 1.5, 0.45); }
  }

  // ── Průchody ──────────────────────────────────────────────────────────────
  function bind(prog, t, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); gl.viewport(0, 0, t ? t.w : w, t ? t.h : h); gl.useProgram(prog.p); return prog.u; }
  function sampler(u, unit, t, array) { if (!u) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, t); gl.uniform1i(u, unit); }
  function quad() { gl.bindVertexArray(P.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  let held = 0;   // o kolik stojí čas (zmrazený obraz se jménem bosse)
  let cam = { k: 1, x: 0, y: 0 }, lev = null, inPlay = false;   // lev = články leviathana
  function render(w, h, sx, sy, camera) {
    cam = camera || { k: 1, x: sx, y: sy };
    const t = performance.now() / 1000; dt = Math.min(0.1, Math.max(0.001, t - last)); last = t;
    const film = Arrival.on && state === STATE.PLAYING && !(camera && camera.cine); if (film && (Arrival.freeze || paused)) { held += dt; dt = 0.0001; } now = (t - held) % 3600;
    if (w !== W || h !== H) resize(w, h);
    const next = camera && camera.cine ? CINE[camera.cine] : null;
    if (next && !cine) { cineD = next.d * 0.7; cineShip = next.ship ? 0.4 : 0; }
    cine = next; if (cine) cineD += (cine.d - cineD) * Math.min(1, dt * 0.55);
    const inGame = state === STATE.PLAYING && !cine;
    const playing = inGame && !paused, q = TIERS[tier];
    const slow = activePU.slow > 0 ? 0.35 : 1, diff = playing ? Rounds.getDifficulty() : 0.4;
    inPlay = inGame;
    scroll = (scroll + dt * 0.012 * (inGame ? 0.25 : diff) * slow) % 64;   // ve hře dělá pohyb let lodi, ne samospád
    const crowd = Utils.clamp((Enemies.list.length + Enemies.bullets.length * 0.5 + (Boss.view ? Boss.view.bullets.length * 0.4 : 0) - 8) / 26, 0, 1);
    mute += ((inGame ? Flight.cine || film ? 0.1 : 0.72 + 0.28 * crowd : 0) - mute) * Math.min(1, dt * (film ? 3 : inGame ? 1.6 : 4));
    const wantWarp = cine ? cine.warp || 0 : Flight.on || film ? 0 : typeof warpFlash !== 'undefined' && warpFlash > 0 ? 3 : 0; warp += (wantWarp - warp) * Math.min(1, dt * 5);
    kick = reduced || !inGame ? kick * 0.9 : Math.min(1, Fx.damagePulse * 1.2 + Fx.bossHitFlash * 0.25);
    hit.a *= Math.pow(0.9, dt * 60);
    boss += ((Rounds.isBossRound() && inGame ? 1 : 0) - boss) * Math.min(1, dt * 1.5);

    const idx = cine ? cine.pal || 0 : !inGame ? 0 : Rounds.isBossRound() ? 4 : Math.min(3, Math.floor(((Rounds.current - 1) % 10) / 2.6));
    const realm = cine || state === STATE.MENU ? null : Realms.now, mood = realm ? realm.pal : PAL[idx];
    pal.forEach((c, i) => c.forEach((_, k) => { c[k] += (mood[i][k] - c[k]) * (Flight.white > 0.9 ? 1 : Math.min(1, dt * 0.9)); }));

    simDt = inGame && paused ? 0 : Math.min(0.05, dt) * (inGame ? slow * (slowmo > 0 ? 0.5 : 1) : 1);
    gather(playing);
    lights.sort((a, b) => b.pri - a.pri);
    const n = Math.min(q.lights, lights.length);
    for (let i = 0; i < n; i++) { const l = lights[i]; lp.set([l.x, l.y, l.z, l.r], i * 4); ls.set([l.x * cam.k + cam.x, l.y * cam.k + cam.y, l.z, l.r * cam.k], i * 4); lc.set([l.c[0] * l.i * 0.62, l.c[1] * l.i * 0.62, l.c[2] * l.i * 0.62], i * 3); }

    // Pozadí se proti pohybu lodi jemně posouvá — kamera není přibitá
    const cx = inGame ? (Player.x - w / 2) * -0.035 : Math.sin(now * 0.12) * 14, cy = inGame ? (Player.y - h * 0.5) * -0.02 : Math.cos(now * 0.1) * 8;
    const menu = state === STATE.MENU, s = cine ? cineD : menu ? (showroom ? 0.62 : 1.15) : BG.scale < 0.55 ? BG.scale : 0.55 + (BG.scale - 0.55) * 0.65,   // s každým kolem blíž
      hy = menu || cine ? 0 : Flight.scene, dr = inGame ? 1 : 0, fv = Flight.on && !menu && !cine ? Flight.view : 0, unit = realm ? realm.r * Math.min(w * 1.15, h) * (1 + (cam.k - 1) * 0.4) : Math.max(0.01, 150 * Math.pow(s, 0.8) / 2.6) * Math.min(1, Math.max(0.5, w / 900) * (1 + (cam.k - 1) * 0.4)), dusk = realm ? 0.45 : 0.86;
    let bx0 = w * (menu && w > 700 ? 0.6 : 0.5) + cx + sx * 0.4 - Math.tanh(off.x / 7000) * w * 0.24 * dr, by0 = h * (menu && !cine && !showroom && w > 700 ? 0.46 : 0.35) + cy + sy * 0.4 - Math.tanh(off.y / 7000) * h * 0.16 * dr;
    const vis = cine ? (cine.world ? 0 : cine.lev ? 0.12 : 1) : (1 - boss * dusk) * (hy ? 0 : Flight.jumping ? 1 - 0.85 * fv : 1) * (film ? Arrival.bh[2] : 1), AB = film ? Arrival.bh : null;
    if (realm && !AB) { bx0 += w * (realm.at[0] - 0.5); by0 += h * (realm.at[1] - 0.35); }
    const bhx = AB ? w * AB[0] : bx0 + (w * 0.5 - Flight.cam.X * 0.06 - bx0) * fv, bhy = AB ? h * AB[1] : by0 + (h * CFG.FLIGHT.HORIZON - (Flight.cam.Y + CFG.FLIGHT.ABOVE) * 0.06 - by0) * fv;   // při průletu letíme přímo k díře
    const keyC = (realm ? realm.key : [1.55, 0.98, 0.6]).map((v, i) => v + ([1.22, 1.08, 0.94][i] - v) * mute * 0.75), rayC = keyC.map(v => v * (1 - mute * 0.72)), ox = off.x, oy = off.y, keyR = h * (0.55 + s * 0.35);

    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true);

    // Beztíže: obloha je koule kolem lodi a díra na ní má svůj směr; mizí a vrací se prolnutím
    const sph = menu || cine || film || hy || fv ? 0 : Drift.sph, O = Drift.view; let bx = bhx, by = bhy, bv = vis, turn = 0;
    if (sph) {
      bv *= Math.abs(2 * sph - 1);
      if (sph > 0.5) {
        const f = h * 0.9, see = (x, y) => { const d = [(x - w / 2) / f, (y - h / 2) / f, 1], v = O.map(r => r[0] * d[0] + r[1] * d[1] + r[2] * d[2]); return v[2] > 0.05 ? [w / 2 + v[0] / v[2] * f, h / 2 + v[1] / v[2] * f] : null; }, p = see(bhx, bhy), q = see(bhx + 2, bhy);
        if (p && q) { bx = p[0]; by = p[1]; turn = Math.atan2(q[1] - p[1], q[0] - p[0]); } else { bx = by = -9999; bv = 0; }
      }
    }
    const sphere = () => { gl.uniform1f(u.uSph, sph); if (sph) gl.uniformMatrix3fv(u.uO, false, O.flat()); };
    const helm = film && Arrival.helm, mix = film ? Arrival.mix : 0, deep = film && Arrival.boss ? Arrival.view.range / cam.k / 1400 : 1;
    if (film && Arrival.boss && !T.refl) T.refl = target(bw * 0.6, bh * 0.6, true, true);
    let u; if (!hy && !helm) { u = bind(realm ? P.realm : P.bg, T.bg); sampler(u.uT, 0, tex, true); if (realm) gl.uniform1i(u.uRealm, realm.id);
    gl.uniform2f(u.uRes, w, h); gl.uniform4f(u.uBH, bx, by, unit, bv); sphere(); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uScroll, scroll); gl.uniform1f(u.uDisk, menu ? 1 : Utils.clamp(0.95 - s * 0.38, 0.42, 0.9) * (1 - mute * Math.min(0.7, 0.3 + s * 0.28))); gl.uniform2f(u.uOff, ox, oy); gl.uniform1f(u.uBoss, boss); gl.uniform1f(u.uSpin, turn); gl.uniform1f(u.uSteps, q.steps);
    gl.uniform3fv(u.uC0, pal[0]); gl.uniform3fv(u.uC1, pal[1]); gl.uniform3fv(u.uC2, pal[2]); quad(); }

    const main = T.ms || T.scene;
    // Pilotova helma se skutečným odrazem bosse; při prolnutí se kreslí průhledně přes jeho oko
    const visor = (t, fade) => {
      const m = Math.min(h, w * 1.15), e = 1 - fade, wide = Math.max(w / m * 0.5 - 0.56, 0.12), j = Arrival.helmJ, k = j * j * (3 - 2 * j), off = wide + (Math.max(w / m * 0.22, 0.14) - wide) * k;
      u = bind(P.hyper, t); sampler(u.uT, 0, tex, true); sampler(u.uRefl, 1, T.refl.tex);
      gl.uniform2f(u.uRes, w, h); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uMode, 0); gl.uniform1f(u.uJ, fade < 1 ? 1 : j); gl.uniform1f(u.uStretch, 0); gl.uniform1f(u.uBoss, 1);
      const cx = w * 0.5 + (off - 0.24) * m, cy = h * Arrival.lookY; gl.uniform3f(u.uZoom, cx - sx, cy - sy, Math.pow(0.16, e)); quad();
    };
    if (helm) {}
    else if (hy) {
      const F = Flight.hyper, G = CFG.FLIGHT, Y = G.HYPER; u = bind(P.hyper, main); sampler(u.uT, 0, tex, true);
      gl.uniform2f(u.uRes, w, h); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uMode, hy - 1); gl.uniform1f(u.uJ, F.j); gl.uniform1f(u.uBend, _calmCamera ? 0.25 : 1); gl.uniform1f(u.uStretch, F.stretch); gl.uniform1f(u.uBoss, 0); gl.uniform3f(u.uZoom, 0, 0, 1); sampler(u.uRefl, 1, T.bg.tex); gl.uniform1f(u.uS, F.dist); gl.uniform1f(u.uStab, F.stab);
      gl.uniform4f(u.uCam, Flight.cam.X - sx, Flight.cam.Y - sy, Flight.k0, 0); gl.uniform4f(u.uGeo, G.BACK, Y.R, G.HORIZON, Y.LOOK); quad();
    } else {
    const bent = film && Arrival.sky; u = bind(bent ? P.rift : P.sky, main); sampler(u.uBG, 1, T.bg.tex);
    if (bent) { const L = bent.L; sampler(u.uT, 0, tex, true); gl.uniform1f(u.uMode, bent.mode); gl.uniform4f(u.uL, L[0] * w + sx, L[1] * h + sy, (L[2] || 0) * w + sx, (L[3] || 0) * h + sy); gl.uniform4fv(u.uE, bent.E); }
    gl.uniform2f(u.uRes, w, h); gl.uniform1f(u.uScroll, scroll); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uWarp, warp); gl.uniform1f(u.uMute, mute * (1 - 0.65 * sph)); gl.uniform4fv(u.uTone, realm ? realm.tone : TONE); gl.uniform1f(u.uGloom, realm ? realm.dim : 0.6); sphere(); gl.uniform2f(u.uOff, ox, oy); quad();
    }

    const drawBatch = (k, b) => {
      if (!b.n) return;
      const m = meshes[k]; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.ib);
      const view = b.d.subarray(0, b.n * STRIDE);
      if (view.byteLength > m.cap) { gl.bufferData(gl.ARRAY_BUFFER, b.d.byteLength, gl.DYNAMIC_DRAW); m.cap = b.d.byteLength; }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, view); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, b.n);
    };
    const casts = tier > 1 && !hy && !cine && (!(realm && realm.life) || !!Boss.view) && Object.keys(batches).some(k => batches[k].n && CAST.test(k)); sun += ((casts ? 1 : 0) - sun) * (film ? 1 : Math.min(1, dt * 3)); if (sun < 0.01) sun = 0;
    shadowMatrix(w, h);
    if (sun) {
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearDepth(1); u = bind(P.shadow, { fbo: shade.fbo, w: shade.n, h: shade.n }); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(u.uSM, false, SM); gl.uniform1f(u.uTime, now); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 4);
      Object.entries(batches).forEach(([k, b]) => { if (CAST.test(k)) drawBatch(k, b); }); gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.DEPTH_TEST);
    }

    const into = helm ? T.refl : main;   // při záběru na helmu se boss kreslí jen do odrazu
    if (helm) { gl.bindFramebuffer(gl.FRAMEBUFFER, into.fbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearDepth(1); u = bind(P.mesh, into); gl.clear(gl.DEPTH_BUFFER_BIT); sampler(u.uT, 0, tex, true);
    gl.uniform4f(u.uV, w, h, cam.x, cam.y); gl.uniform1f(u.uK, cam.k); gl.uniform1f(u.uDeep, deep); gl.uniform1f(u.uLens, film && Arrival.boss ? 1 / Arrival.view.D : 0); gl.uniform1f(u.uPix, into.h); gl.uniform2f(u.uRes, w, h); gl.uniform1f(u.uTime, now);
    shadowed(u, sun);
    { const D = 1500, a = sun * sun * (3 - 2 * sun), mixv = (p, q) => p + (q - p) * a; gl.uniform4f(u.uKey, mixv(bhx, w / 2 + SUN[0] * D), mixv(bhy, h / 2 + SUN[1] * D), mixv(210, SUN[2] * D), mixv(keyR, D * 1.4)); } gl.uniform3fv(u.uKeyC, keyC); gl.uniform3fv(u.uShC, realm ? realm.shade : SHADE); gl.uniform3fv(u.uRimC, realm ? realm.rim : RIM);
    gl.uniform3f(u.uFogC, pal[3][0] * 0.55 + 0.01, pal[3][1] * 0.55 + 0.01, pal[3][2] * 0.55 + 0.012);
    if (film && Arrival.boss) { const S = Math.min(w, h) / cam.k; gl.uniform4f(u.uKey, w * 0.5 - S * 0.75, h * 0.5 - S * 0.7, S * 0.8, S * 1.6); gl.uniform3f(u.uKeyC, 1.05, 0.8, 0.58); gl.uniform3f(u.uFogC, 0.010, 0.006, 0.004); }
    if (hy) { gl.uniform3f(u.uFogC, 0.5, 0.46, 0.36); gl.uniform4f(u.uKey, w * 0.5, h * 0.35, 400, h); gl.uniform3f(u.uKeyC, 1.5, 1.3, 1); }
    gl.uniform4fv(u.uLP, lp); gl.uniform3fv(u.uLC, lc); gl.uniform1i(u.uLN, n);
    Object.entries(batches).forEach(([k, b]) => { if (k !== 'me' && k !== 'halo') drawBatch(k, b); });

    if (fxN) {   // efekty nemění masku kontur (alfa)
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      u = bind(P.fx, into); sampler(u.uT, 0, tex, true); gl.uniform4f(u.uV, w, h, cam.x, cam.y); gl.uniform1f(u.uK, cam.k); gl.uniform1f(u.uTime, now);
      gl.bindVertexArray(fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fxData.subarray(0, fxN * 12)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fxN);
      gl.disable(gl.BLEND);
    }
    if (!film) Burst.drawSparks(gl, simDt, w, h, cam, off);
    if (batches.me.n) {   // loď hráče až nakonec, žádný výbuch ji nepřekryje
      gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
      bind(P.mesh, main); sampler(P.mesh.u.uT, 0, tex, true); gl.uniform1f(P.mesh.u.uDeep, 1); gl.uniform1f(P.mesh.u.uLens, 0);
      // Vlastní stálé světlo: ani blízká díra, ani výbuchy loď nevybělí
      gl.uniform4f(P.mesh.u.uKey, Player.x - 260, Player.y - 320, 300, 600); gl.uniform3f(P.mesh.u.uKeyC, 1.15, 1.1, 1); gl.uniform1i(P.mesh.u.uLN, 0); gl.uniform3f(P.mesh.u.uFogC, 0.004, 0.008, 0.012);
      gl.uniform1f(P.mesh.u.uSun, 0); drawBatch('halo', batches.halo); gl.uniform1f(P.mesh.u.uSun, sun * 0.6); gl.clear(gl.DEPTH_BUFFER_BIT); drawBatch('me', batches.me);
      if (jets.length) {
        fxN = 0; jets.forEach(([x, y, r, c, i]) => { fx(0, x, y, r * 1.25, r * 1.25, 1, 0, 0, c, 0.6); fx(0, x, y, r * 0.42, r * 0.42, 1, 0, 0, [1, 1, 1], 0.9); });
        gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        const f = bind(P.fx, main); sampler(f.uT, 0, tex, true); gl.uniform4f(f.uV, w, h, cam.x, cam.y); gl.uniform1f(f.uK, cam.k); gl.uniform1f(f.uTime, now);
        gl.bindVertexArray(fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fxData.subarray(0, fxN * 12)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fxN); gl.disable(gl.BLEND);
      }
    }
    gl.disable(gl.DEPTH_TEST);
    if (helm) visor(main, 1);
    else if (mix > 0.004) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, mix); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); visor(main, mix); gl.disable(gl.BLEND); }
    if (T.ms) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.scene.fbo);
      gl.blitFramebuffer(0, 0, bw, bh, 0, 0, bw, bh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }

    u = bind(P.fog, T.fog); sampler(u.uT, 0, tex, true); sampler(u.uS, 1, T.scene.tex);
    gl.uniform2f(u.uRes, w, h); gl.uniform4f(u.uBH, bx, by, unit, bv); gl.uniform2f(u.uOff, ox + Drift.flow.x, oy + Drift.flow.y); gl.uniform3fv(u.uKeyC, rayC); gl.uniform3fv(u.uFogC, pal[3].map(v => v * (1 - mute * 0.5))); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uScroll, scroll);
    shadowed(u, helm ? 0 : sun); gl.uniform3f(u.uCam, cam.x, cam.y, cam.k); if (Boss.view) { const b = Boss.view.b; focus = [b.x, b.y, b.size]; } gl.uniform3f(u.uFoc, focus[0] * cam.k + cam.x, focus[1] * cam.k + cam.y, film ? 1 : focus[2] * cam.k); gl.uniform1f(u.uRays, q.rays); gl.uniform1f(u.uDens, hy || helm ? 0.15 : film ? 0.5 : 1); gl.uniform4fv(u.uLP, ls); gl.uniform3fv(u.uLC, lc); gl.uniform1i(u.uLN, n); quad();

    let src = T.scene;
    T.bloom.forEach((b, i) => { u = bind(P.down, b); sampler(u.uS, 1, src.tex); gl.uniform2f(u.uPx, 0.5 / b.w, 0.5 / b.h); gl.uniform1f(u.uTh, i ? 0 : 0.75); quad(); src = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = T.bloom.length - 1; i > 0; i--) { const b = T.bloom[i - 1]; u = bind(P.up, b); sampler(u.uS, 1, T.bloom[i].tex); gl.uniform2f(u.uPx, 1 / T.bloom[i].w, 1 / T.bloom[i].h); quad(); }
    gl.disable(gl.BLEND);

    u = bind(P.out, null, bw, bh); sampler(u.uT, 0, tex, true); sampler(u.uS, 1, T.scene.tex); sampler(u.uF, 2, T.fog.tex); sampler(u.uB, 3, T.bloom[0].tex);
    gl.uniform2f(u.uRes, w, h); gl.uniform2f(u.uPx, 1 / bw, 1 / bh); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uKick, kick); gl.uniform1f(u.uInk, 1.25 * bw / w); gl.uniform1f(u.uDim, 1); gl.uniform1f(u.uDof, tier > 1 ? 4.5 * bw / w : 0);
    {   // rozmazání pohybem: jen při úskoku a otočce, loď zůstává ostrá
      const go = inGame && !film && !reduced && !_calmCamera && !Flight.on && tier > 1 && Player.dashing ? 1.25 * cam.k : 0, k = Math.min(1, dt * 22);
      blurX += ((go && Player.vx * go) - blurX) * k; blurY += ((go && Player.vy * go) - blurY) * k;
      gl.uniform4f(u.uMb, Math.abs(blurX) + Math.abs(blurY) > 1 ? blurX / w : 0, Math.abs(blurX) + Math.abs(blurY) > 1 ? -blurY / h : 0, Player.x * cam.k + cam.x, Player.y * cam.k + cam.y);
    }
    gl.uniform4f(u.uHit, hit.x * cam.k + cam.x, hit.y * cam.k + cam.y, hit.r, hit.a > 0.03 ? hit.a : 0); quad();
    gl.bindVertexArray(null);
    if (camera && camera.still) prev = performance.now() - 1e4; else watch();   // hangár kreslí okno jen občas, to není sekání
  }

  // ── Hlídač plynulosti: když se nestíhá, ubere kvalitu (nikdy ji sám nepřidá) ──
  // Když ubrání nepomůže, brzdí něco jiného (úsporný režim na 30 fps, slabé CPU):
  // kvalita se vrátí a hlídač už do ní nemluví.
  let prev = 0, acc = 0, cnt = 0, bad = 0, before = 0, from = 0, watching = true;
  function watch() {
    const t = performance.now(), d = t - prev; prev = t;
    if (!watching) return;
    if (d > 250 || document.hidden) { acc = cnt = bad = 0; return; }   // přepnutí okna nepočítat
    acc += d;
    if (++cnt < 60) return;
    const avg = acc / cnt; acc = cnt = 0;
    if (before) {   // první měření po ubrání
      const helped = avg < before * 0.88; before = 0; bad = 0;
      if (!helped) { watching = false; setTier(from); return; }
    }
    bad = avg > 24 ? bad + 1 : 0;
    if (bad >= 2) { bad = 0; before = avg; from = tier; setTier(tier - 1); }
  }
  function setTier(n) {
    tier = Utils.clamp(n, 0, 3);
    try { localStorage.setItem('vr_gfx', String(tier)); } catch (e) { /* soukromý režim */ }
    if (tier === 0) { on = false; if (cv) cv.style.display = 'none'; return; }
    if (lost) return;
    try { start(); } catch (e) { on = false; }
  }

  // Chyba ve 3D vrstvě nesmí shodit hru — přepne na 2D a hraje se dál
  function safeRender(...a) {
    if (!(innerWidth > 1 && innerHeight > 1)) return;   // skryté nebo zmenšené okno: počkat, nevypínat
    try { render(...a); } catch (e) { console.error('3D vrstva vypnuta:', e); on = false; cv.style.display = 'none'; }
  }

  init();
  return {
    render: safeRender, shift,
    // Sestřelený nepřítel se rozletí na kusy ve směru zásahu
    shatter(o) {
      if (!on || Flight.on) return; const m = mem.get(o); if (!m || !m.mat) return;
      const hx = o.hx ?? o.x - Player.x, hy = o.hy ?? o.y - Player.y, l = Math.hypot(hx, hy) || 1; m.mat[9] = o.x; m.mat[10] = o.y; Burst.cap = [0, 60, 130, 220][tier];
      Burst.shatter(m.mesh, m.mat, [hx / l, hy / l], [o.vx || 0, o.vy || 0]);
      Burst.spark(o.x + off.x, o.y + off.y, [1, 0.62, 0.24], Math.round((24 + o.size) * [0, 0.4, 0.8, 1.3][tier]), 260 + o.size * 6, 1.5 * Particles.calm(o.x, o.y, 0), [hx / l, hy / l]);
    },
    sparks(x, y, color, n, power) { Burst.spark(x + off.x, y + off.y, hex(color), Math.round(n * [0, 0.7, 1.6, 2.6][tier]), power, 1.25 * Particles.calm(x, y, 0)); },
    get pieces() { return Burst.count; },
    get leviathan() { return on && lev && lev.b === (Boss.view && Boss.view.b) ? lev.p : null; },   // články těla, i ty zraňují
    // Ruční volba v nastavení platí — hlídač ji pak nepřebíjí
    setTier(n) { watching = false; setTier(n); }, impact,
    set showroom(v) { showroom = v; },
    get on() { return on; }, get tier() { return tier; },
    get label() { return on ? ['', 'LOW', 'MEDIUM', 'FULL'][tier] : 'OFF'; },
    get stats() { return { tier, bw, bh, hdr, msaa: !!T.ms, lights: lights.length, fx: fxN, inst: Object.values(batches).reduce((a, b) => a + b.n, 0), err: gl && gl.getError() }; },
  };
})();
