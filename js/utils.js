// ─── VOID RUNNER — UTILS ────────────────────────────────────────────────────

const Utils = {
  rand(min, max) { return min + Math.random() * (max - min); },
  randInt(min, max) { return Math.floor(this.rand(min, max + 1)); },
  randFrom(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
  clamp(v, min, max) { return Math.max(min, Math.min(max, v)); },

  dist(ax, ay, bx, by) {
    const dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  },

  // Pick N unique random items from array
  pickN(arr, n) {
    const copy = [...arr];
    const result = [];
    for (let i = 0; i < n && copy.length > 0; i++) {
      const idx = Math.floor(Math.random() * copy.length);
      result.push(copy.splice(idx, 1)[0]);
    }
    return result;
  },

  // Angle from point A to point B (radians)
  angleTo(ax, ay, bx, by) {
    return Math.atan2(by - ay, bx - ax);
  },

  // Move value toward target by step
  moveToward(current, target, step) {
    const diff = target - current;
    if (Math.abs(diff) <= step) return target;
    return current + Math.sign(diff) * step;
  },

  // Safe localStorage JSON read — poškozený záznam nesmí shodit hru
  loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  },
  // ─── TISKOVÝ VZHLED UI ────────────────────────────────────────────────────
  // Všechno drahé (obrys štětcem, rastr, přebarvená emoji) se kreslí jednou
  // do offscreen plátna a pak už se jen kopíruje.
  INK: {
    line: '#14171a', body: '#2e3238', bodyHi: '#3a4047', petrol: '#21687b', petrolDark: '#185a6e',
    coral: '#d9644a', amber: '#f0953c', gold: '#f2c75c', cream: '#efe6d6',
    dim: 'rgba(239,230,214,0.72)',
  },
  // Rajdhani má českou diakritiku, Orbitron ne — ten jen na číslice
  WORD: 'Rajdhani, "Segoe UI", sans-serif',
  NUM:  'Orbitron, monospace',

  _sprites: new Map(),
  fontVer: 0,   // roste po donačtení písem, aby se texty v cache překreslily

  // Offscreen plátno s klíčem; w/h v CSS px, pad = okraj navíc na všech stranách
  sprite(key, w, h, pad, paint) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const k = `${key}|${w}|${h}|${dpr}`;
    let c = this._sprites.get(k);
    if (c) return c;
    if (this._sprites.size > 220) {          // resize okna nesmí cache nafouknout
      const old = [...this._sprites.keys()].slice(0, 80);
      old.forEach(o => this._sprites.delete(o));
    }
    c = document.createElement('canvas');
    c.width  = Math.ceil((w + pad * 2) * dpr);
    c.height = Math.ceil((h + pad * 2) * dpr);
    c.cssW = w + pad * 2; c.cssH = h + pad * 2; c.pad = pad;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(pad, pad);
    paint(g);
    this._sprites.set(k, c);
    return c;
  },
  blit(ctx, spr, x, y) { ctx.drawImage(spr, x - spr.pad, y - spr.pad, spr.cssW, spr.cssH); },

  // Obdélník vedený rukou: body po obvodu lehce rozhozené, seed = vždy stejný tah
  inkPath(g, x, y, w, h, seed, amp) {
    let s = seed * 9301 + 49297;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 - 0.5; };
    const pts = [], c = Math.min(6, w * 0.15, h * 0.15);
    const edge = (x1, y1, x2, y2) => {
      const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 46));
      for (let i = 0; i <= n; i++) pts.push([x1 + (x2 - x1) * i / n + rnd() * amp, y1 + (y2 - y1) * i / n + rnd() * amp]);
    };
    edge(x + c, y, x + w - c, y);
    edge(x + w, y + c, x + w, y + h - c);
    edge(x + w - c, y + h, x + c, y + h);
    edge(x, y + h - c, x, y + c);
    g.beginPath();
    const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const st = mid(pts[n - 1], pts[0]);
    g.moveTo(st[0], st[1]);
    for (let i = 0; i < n; i++) {
      const m = mid(pts[i], pts[(i + 1) % n]);
      g.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
    }
    g.closePath();
  },

  // Rastr v pravém dolním rohu — tečky se směrem od rohu zmenšují
  halftone(g, x, y, w, h, size, color) {
    g.fillStyle = color;
    const step = 6;
    for (let j = 0; j * step < size; j++) {
      for (let i = 0; i * step < size; i++) {
        const t = 1 - (i + j) * step / size;
        if (t <= 0) continue;
        g.beginPath();
        g.arc(x + w - 5 - i * step - (j % 2) * step / 2, y + h - 5 - j * step, 0.5 + t * 2, 0, Math.PI * 2);
        g.fill();
      }
    }
  },

  // Tištěný panel: druhá barva s posunem, inkoustový obrys, grafitové tělo, rastr
  paintPanel(g, w, h, o = {}) {
    const I = this.INK, seed = o.seed || 1, line = o.line || 3, off = o.off === undefined ? 4 : o.off;
    if (off) {
      g.fillStyle = o.accent || I.petrol;
      this.inkPath(g, off, off, w, h, seed + 3, 2); g.fill();
    }
    g.fillStyle = I.line;
    this.inkPath(g, 0, 0, w, h, seed, 1.6); g.fill();
    g.save();
    this.inkPath(g, line, line, w - line * 2, h - line * 2, seed + 7, 2.4); g.clip();
    g.fillStyle = o.fill || I.body;
    g.fillRect(0, 0, w, h);
    if (!o.flat) {
      // Suché tahy štětcem
      g.strokeStyle = 'rgba(239,230,214,0.028)'; g.lineCap = 'round';
      for (let i = 0; i < h / 11; i++) {
        g.lineWidth = 2 + (i * 7 + seed) % 5;
        g.beginPath();
        g.moveTo((i * 53 + seed * 17) % (w * 0.5), i * 11 + 4);
        g.lineTo(w * 0.5 + (i * 71 + seed * 29) % (w * 0.55), i * 11);
        g.stroke();
      }
      const ht = o.halftone === undefined ? Math.min(w, h) * 0.45 : o.halftone;
      if (ht) this.halftone(g, 0, 0, w, h, ht, o.dots || 'rgba(20,23,26,0.45)');
    }
    g.restore();
  },
  panel(ctx, x, y, w, h, o = {}) {
    w = Math.round(w); h = Math.round(h);
    const key = `panel|${o.seed || 1}|${o.line || 3}|${o.off}|${o.accent}|${o.fill}|${o.flat}|${o.halftone}|${o.dots}`;
    this.blit(ctx, this.sprite(key, w, h, 14, g => this.paintPanel(g, w, h, o)), x, y);
  },

  // Emoji převedené na dvoubarevný tisk: stín / barva / krém + inkoustový okraj
  iconSprite(emoji, size, color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) color = this.INK.gold;
    size = Math.max(8, Math.round(size));
    const pad = Math.ceil(size * 0.25), ink = this.INK.line;
    return this.sprite(`icon|${emoji}|${color}`, size, size, pad, g => {
      const S = 2, d = (size + pad * 2) * S;
      const src = document.createElement('canvas'); src.width = src.height = d;
      const c = src.getContext('2d', { willReadFrequently: true });
      c.font = `700 ${size * S * (emoji.length > 1 && /^[×\d]/.test(emoji) ? 0.72 : 0.86)}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",${this.WORD}`;
      c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff';
      const m = c.measureText(emoji);          // střed podle skutečných mezí glyfu
      c.fillText(emoji, d / 2 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
                        d / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      const img = c.getImageData(0, 0, d, d), p = img.data, lum = [];
      for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 128) lum.push(p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11);
      lum.sort((a, b) => a - b);
      const lo = lum[Math.floor(lum.length * 0.25)] || 0, hi = lum[Math.floor(lum.length * 0.72)] || 255;
      const flat = (lum[lum.length - 1] || 0) - (lum[0] || 0) < 12;
      const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
      const mid = rgb(color), cream = rgb(this.INK.cream), dark = mid.map((v, i) => v * 0.42 + rgb(ink)[i] * 0.4);
      for (let i = 0; i < p.length; i += 4) {
        const l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
        const t = flat ? mid : l > hi ? cream : l >= lo ? mid : dark;
        p[i] = t[0]; p[i + 1] = t[1]; p[i + 2] = t[2];
      }
      c.putImageData(img, 0, 0);
      const sil = document.createElement('canvas'); sil.width = sil.height = d;
      const s = sil.getContext('2d');
      s.drawImage(src, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = ink; s.fillRect(0, 0, d, d);
      const full = size + pad * 2, r = Math.max(1, size * 0.045);
      for (let a = 0; a < 12; a++) g.drawImage(sil, -pad + Math.cos(a * Math.PI / 6) * r, -pad + Math.sin(a * Math.PI / 6) * r, full, full);
      g.drawImage(src, -pad, -pad, full, full);
    });
  },
  // x, y = střed ikony
  icon(ctx, emoji, x, y, size, color) {
    const s = this.iconSprite(emoji, size, color || this.INK.gold);
    ctx.drawImage(s, x - s.cssW / 2, y - s.cssH / 2, s.cssW, s.cssH);
  },
  // Kopie ikony jako <canvas> pro DOM
  iconEl(emoji, size, color) {
    const s = this.iconSprite(emoji, size, color || this.INK.gold), c = document.createElement('canvas');
    c.width = s.width; c.height = s.height;
    c.className = 'ink-icon';
    c.style.cssText = `width:${s.cssW}px;height:${s.cssH}px`;
    c.getContext('2d').drawImage(s, 0, 0);
    return c;
  },

  // Rozdělí text na řádky podle nastaveného písma
  wrap(ctx, text, maxW) {
    const out = []; let line = '';
    for (const w of String(text).split(' ')) {
      const t = line ? line + ' ' + w : w;
      if (line && ctx.measureText(t).width > maxW) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
    return out;
  },
  // Nastaví písmo a zmenšuje ho (nejméně na min), dokud se text nevejde na řádek
  fitFont(ctx, text, weight, size, min, family, maxW) {
    for (let s = size; ; s--) {
      ctx.font = `${weight} ${s}px ${family}`;
      if (s <= min || ctx.measureText(text).width <= maxW) return s;
    }
  },
};

if (document.fonts) {
  // Canvas sám na písmo nečeká — vyžádat předem včetně latin-ext znaků
  ['700 16px Rajdhani', '500 16px Rajdhani', '900 16px Orbitron'].forEach(f => document.fonts.load(f, 'AČŘŽ1'));
  document.fonts.addEventListener('loadingdone', () => { Utils.fontVer++; });
}
