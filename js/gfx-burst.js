// ─── VOID RUNNER — ROZPAD NA KUSY A JISKRY ──────────────────────────────────
// Kusy: model se při startu rozřeže na díly, řez je žhavý. Při sestřelu díly letí
// ve směru zásahu, točí se a chladnou. Jiskry: dráhu každé počítá grafická karta,
// procesor jen jednou zapíše, odkud a kam letí.

const Burst = (() => {
  // Rozřezat síť na n dílů: každý trojúhelník patří nejbližšímu semínku, otevřený okraj uzavře žhavá plocha
  function cut(data, n) {
    const T = data.length / 21, cen = new Float32Array(T * 3), own = new Uint8Array(T), best = new Float32Array(T).fill(1e9);
    for (let i = 0; i < T; i++) for (let k = 0; k < 3; k++) cen[i * 3 + k] = (data[i * 21 + k] + data[i * 21 + 7 + k] + data[i * 21 + 14 + k]) / 3;
    let far = 0;
    for (let s = 0; s < n; s++) {
      const c = [cen[far * 3], cen[far * 3 + 1], cen[far * 3 + 2]]; let m = -1;
      for (let i = 0; i < T; i++) {
        const x = cen[i * 3] - c[0], y = cen[i * 3 + 1] - c[1], z = cen[i * 3 + 2] - c[2], d = x * x + y * y + z * z;
        if (d < best[i]) { best[i] = d; own[i] = s; }
        if (best[i] > m) { m = best[i]; far = i; }
      }
    }
    const out = [];
    for (let s = 0; s < n; s++) {
      const v = [], c = [0, 0, 0], edges = new Map(); let q = 0;
      for (let i = 0; i < T; i++) if (own[i] === s) { q++; for (let k = 0; k < 3; k++) c[k] += cen[i * 3 + k]; }
      if (!q) continue;
      for (let k = 0; k < 3; k++) c[k] /= q;
      const key = o => Math.round(data[o] * 500) + ',' + Math.round(data[o + 1] * 500) + ',' + Math.round(data[o + 2] * 500);
      for (let i = 0; i < T; i++) if (own[i] === s) for (let j = 0; j < 3; j++) {
        const a = i * 21 + j * 7, b = i * 21 + (j + 1) % 3 * 7, ka = key(a), kb = key(b), e = ka < kb ? ka + '|' + kb : kb + '|' + ka;
        v.push(data[a] - c[0], data[a + 1] - c[1], data[a + 2] - c[2], data[a + 3], data[a + 4], data[a + 5], data[a + 6]);
        if (edges.has(e)) edges.set(e, null); else edges.set(e, [a, b]);
      }
      // Dno řezu leží kousek směrem ke středu modelu, takže kus má tloušťku
      const p = c.map(k => -k * 0.35), l = Math.hypot(...c) || 1, nn = c.map(k => -k / l);
      edges.forEach(e => { if (e) [e[0], e[1], -1].forEach(o => v.push(...(o < 0 ? p : [data[o] - c[0], data[o + 1] - c[1], data[o + 2] - c[2]]), ...nn, MAT.HOT)); });
      out.push({ v: new Float32Array(v), c });
    }
    return out;
  }
  // Co se řeže a na kolik dílů
  const PLAN = { chaser: 7, shooter: 7, heavy: 8, bomber: 7, splitter: 6, elite: 10, cargo: 7, fuel: 6, crystalRock: 6, rock0: 5, rock1: 5, rock2: 5, bossManta: 12, bossBell: 10, levHead: 10, nautShell: 14, nautHead: 5 };

  // ── Kusy ──
  let list = [], CAP = 200;
  const parts = {};   // model → [{ mesh, c }]
  const rnd = (a, b) => a + Math.random() * (b - a);

  function _add(mesh, M, c, size, vx, vy, vz, life, spin) {
    const ax = [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)], l = Math.hypot(...ax) || 1;
    list.push({ mesh, M: Float32Array.from(M), x: M[9] + M[0] * c[0] + M[3] * c[1] + M[6] * c[2], y: M[10] + M[1] * c[0] + M[4] * c[1] + M[7] * c[2], z: M[11] + M[2] * c[0] + M[5] * c[1] + M[8] * c[2],
      vx, vy, vz, ax: ax.map(k => k / l), a: 0, spin, age: 0, life, size });
  }
  // M = poslední vykreslená poloha (24 čísel instance), h = směr zásahu, v = rychlost cíle v px za snímek
  function shatter(name, M, h, v, big) {
    const P = parts[name]; if (!P || !big && list.length >= CAP) return;
    const size = Math.hypot(M[0], M[1], M[2]), room = CAP - list.length, step = room < P.length ? 3 : room < CAP * 0.4 ? 2 : 1, k = Math.sqrt(size / 24) * (big ? 0.8 : 1);
    for (let i = 0; i < P.length; i += step) {
      const c = P[i].c, ox = M[0] * c[0] + M[3] * c[1] + M[6] * c[2], oy = M[1] * c[0] + M[4] * c[1] + M[7] * c[2], l = Math.hypot(ox, oy) || 1, out = rnd(50, 150) * k, push = rnd(40, 170) * k;
      _add(P[i].mesh, M, c, size, ox / l * out + h[0] * push + v[0] * 36, oy / l * out + h[1] * push + v[1] * 36, rnd(-60, 60), rnd(0.8, 1.5) * (big ? 2.2 : 1), rnd(2, 8) * (Math.random() < 0.5 ? -1 : 1) / Math.max(1, k * k));
    }
  }
  // Celé tělo bosse: velké díly se rozřežou, články a chapadla odlétají vcelku
  function corpse(items, x, y) {
    items.forEach(({ name, M }) => {
      const dx = M[9] - x, dy = M[10] - y, l = Math.hypot(dx, dy) || 1, d = [dx / l, dy / l];
      if (parts[name]) shatter(name, M, l < 20 ? [0, 0] : d, [0, 0], true);
      else if (list.length < CAP + 60) _add(name, M, [0, 0, 0], Math.hypot(M[0], M[1], M[2]), d[0] * rnd(30, 130), d[1] * rnd(30, 130), rnd(-40, 40), rnd(1.8, 3.2), rnd(-1.4, 1.4));
    });
  }
  const _rot = (M, i, o, u, c, s) => {   // Rodriguesova rotace jednoho sloupce
    const x = M[i], y = M[i + 1], z = M[i + 2], d = (u[0] * x + u[1] * y + u[2] * z) * (1 - c);
    o[0] = x * c + (u[1] * z - u[2] * y) * s + u[0] * d; o[1] = y * c + (u[2] * x - u[0] * z) * s + u[1] * d; o[2] = z * c + (u[0] * y - u[1] * x) * s + u[2] * d;
  };
  const _c = [0, 0, 0];
  function draw(dt, raw) {
    if (!list.length) return;
    list.forEach(p => {
      p.age += dt; const t = p.age / p.life, drag = Math.pow(0.45, dt); if (t >= 1) return;
      p.vx *= drag; p.vy *= drag; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.spin * dt;
      const M = p.M, D = raw(p.mesh), d = D.d, i = D.i, c = Math.cos(p.a), s = Math.sin(p.a), k = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      for (let j = 0; j < 3; j++) { _rot(M, j * 3, _c, p.ax, c, s); d[i + j * 3] = _c[0] * k; d[i + j * 3 + 1] = _c[1] * k; d[i + j * 3 + 2] = _c[2] * k; }
      d[i + 9] = p.x; d[i + 10] = p.y; d[i + 11] = Utils.clamp(p.z, -300, 40);
      const cool = Math.pow(1 - t, 2.2), dim = 0.75;
      for (let j = 12; j < 15; j++) { d[i + j] = M[j] * dim; d[i + j + 4] = M[j + 4] * dim; }
      d[i + 15] = Math.max(0, 0.3 - p.age * 2.5); d[i + 19] = M[19];
      d[i + 20] = M[20]; d[i + 21] = Math.max(M[21], 0.5) * cool; d[i + 22] = Math.min(0.9, Math.pow(t, 1.4) * 0.92); d[i + 23] = 0.85 * cool;
    });
    list = list.filter(p => p.age < p.life);
  }

  // ── Jiskry ──
  const F = 12;
  let N = 12000, buf = null, vao = null, prog = null, data = null, head = 0, lo = 1e9, hi = -1, clock = 0, last = -1, wrapd = false;
  const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 iP; layout(location=1) in vec4 iT; layout(location=2) in vec4 iC; uniform vec4 uV; uniform vec2 uOff; uniform float uK,uNow; out vec2 q; flat out vec4 fC; flat out float fL;
void main(){ float a=uNow-iT.x, t=a/iT.y; q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; fC=iC; fL=t;
  if(a<0.||t>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float e=exp(-iT.w*a); vec2 v=iP.zw*e, p=iP.xy-uOff+iP.zw*(1.-e)/iT.w; float s=length(v), w=iT.z*(1.-t*.55), l=max(w,s*.028);
  vec2 d=s>1.?v/s:vec2(1.,0.); p+=d*q.x*l+vec2(-d.y,d.x)*q.y*w; p=p*uK+uV.zw;
  gl_Position=vec4(p.x/uV.x*2.-1.,1.-p.y/uV.y*2.,0.,1.); }`;
  const FS = `#version 300 es
precision highp float;
in vec2 q; flat in vec4 fC; flat in float fL; out vec4 o;
void main(){ float b=exp(-q.y*q.y*5.)*smoothstep(1.,.35,abs(q.x))*(q.x*.35+.65), k=1.-fL; vec3 c=mix(fC.rgb*.7,mix(fC.rgb,vec3(1.,.95,.86),.6),k*k); o=vec4(c*b*k*fC.a,0.); }`;

  function init(gl, program) {
    prog = program(VS, FS); buf = gl.createBuffer(); vao = gl.createVertexArray(); data = new Float32Array(N * F); head = 0; lo = 1e9; hi = -1; last = -1;
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    [0, 1, 2].forEach(l => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, F * 4, l * 16); gl.vertexAttribDivisor(l, 1); });
    gl.bindVertexArray(null);
  }
  // n jisker z bodu světa; dir = převládající směr, power = rychlost v px/s
  function spark(x, y, rgb, n, power, glow, dir) {
    if (!data) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, s = power * Math.pow(Math.random(), 1.6) + power * 0.12, life = rnd(0.25, 0.95) * (Math.random() < 0.15 ? 1.7 : 1), o = head * F, w = Math.random();
      data[o] = x; data[o + 1] = y; data[o + 2] = Math.cos(a) * s + (dir ? dir[0] * power * rnd(0, 0.9) : 0); data[o + 3] = Math.sin(a) * s + (dir ? dir[1] * power * rnd(0, 0.9) : 0);
      data[o + 4] = clock; data[o + 5] = life; data[o + 6] = rnd(0.9, 2.3); data[o + 7] = rnd(2, 4.5);
      data[o + 8] = rgb[0] + (1 - rgb[0]) * w * 0.25; data[o + 9] = rgb[1] + (0.8 - rgb[1]) * w * 0.25; data[o + 10] = rgb[2]; data[o + 11] = glow;
      lo = Math.min(lo, head); hi = Math.max(hi, head); if (++head >= N) head = 0;
      last = Math.max(last, clock + life);
    }
  }
  function drawSparks(gl, dt, w, h, cam, off) {
    clock += dt; if (!vao || clock > last) { if (hi < 0) return; }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    if (hi >= 0) { gl.bufferSubData(gl.ARRAY_BUFFER, lo * F * 4, data.subarray(lo * F, (hi + 1) * F)); lo = 1e9; hi = -1; }
    gl.useProgram(prog.p); const u = prog.u; gl.uniform4f(u.uV, w, h, cam.x, cam.y); gl.uniform1f(u.uK, cam.k); gl.uniform2f(u.uOff, off.x, off.y); gl.uniform1f(u.uNow, clock);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N); gl.disable(gl.BLEND);
  }

  return {
    PLAN, cut, parts, shatter, corpse, draw, init, spark, drawSparks,
    shift(dx, dy) { list.forEach(p => { p.x -= dx; p.y -= dy; }); },
    clear() { list = []; }, set cap(v) { CAP = v; }, get count() { return list.length; }, get live() { return clock < last; },
  };
})();
