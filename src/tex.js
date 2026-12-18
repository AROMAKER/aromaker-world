import * as THREE from 'three';

let _s = 1337;
export const rnd = () => { _s = (_s * 16807) % 2147483647; return (_s - 1) / 2147483646; };
export const rr = (a, b) => a + rnd() * (b - a);
export let ANISO = 4;
export function setAniso(a) { ANISO = a; }

export function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h); return c;
}
// iOS Safari caps the total memory of all <canvas> elements (≈224–384 MB). Once a static canvas texture is on the GPU,
// its 2D canvas is no longer needed, so we upload immediately and shrink the canvas to free that memory.
let REND = null; export function setRenderer(r) { REND = r; }
export function freeCanvas(c) { try { if (c && c.getContext) { c.width = 1; c.height = 1; } } catch (e) { } }
export function tex(c, { srgb = true, rep = [1, 1], dynamic = false } = {}) {
  if (c && c.__freed) console.warn('tex(): canvas reused after free');
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  t.anisotropy = ANISO;
  if (REND && !dynamic && c && c.getContext && c.width * c.height >= 65536) { try { REND.initTexture(t); freeCanvas(c); c.__freed = true; } catch (e) { } }
  return t;
}
function noise(g, w, h, amt, alpha = 0.08) {
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(id, 0, 0);
}
const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;

export function paving() {
  return canvas(1024, 1024, (g, w) => {
    g.fillStyle = '#8f877a'; g.fillRect(0, 0, w, w);
    const n = 8, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const off = (y % 2) * s / 2;
      g.fillStyle = hsl(34 + rr(-4, 4), rr(8, 13), rr(57, 64));
      g.fillRect(x * s + off + 3, y * s + 3, s - 6, s - 6);
      if (off) g.fillRect(off - s + x * s + 3 + (x === 0 ? 0 : 0), y * s + 3, 0, 0);
    }
    for (let y = 0; y < n; y += 2) { g.fillStyle = hsl(36 + rr(-6, 6), 12, rr(56, 64)); g.fillRect(-s / 2 + 3, (y + 1) * s + 3, s - 6, s - 6); }
    noise(g, w, w, 26);
    g.globalAlpha = .06; for (let i = 0; i < 2500; i++) { g.fillStyle = rnd() < .5 ? '#000' : '#fff'; g.fillRect(rr(0, w), rr(0, w), rr(1, 4), rr(1, 4)); }
    g.globalAlpha = 1;
  });
}
export function asphalt() {
  return canvas(512, 512, (g, w) => { g.fillStyle = '#3b3d40'; g.fillRect(0, 0, w, w); noise(g, w, w, 34); g.globalAlpha = .1; for (let i = 0; i < 1200; i++) { g.fillStyle = rnd() < .5 ? '#111' : '#777'; g.fillRect(rr(0, w), rr(0, w), 2, 2); } });
}
export function grass() {
  return canvas(512, 512, (g, w) => { g.fillStyle = '#4f6b37'; g.fillRect(0, 0, w, w); for (let i = 0; i < 9000; i++) { g.fillStyle = hsl(rr(78, 105), rr(30, 50), rr(22, 42)); g.fillRect(rr(0, w), rr(0, w), 1.5, rr(2, 6)); } });
}
export function marble() {
  return canvas(1024, 1024, (g, w) => {
    g.fillStyle = '#ece8e1'; g.fillRect(0, 0, w, w);
    for (let k = 0; k < 26; k++) {
      g.strokeStyle = `rgba(${rr(110, 160)},${rr(110, 150)},${rr(110, 140)},${rr(.08, .3)})`; g.lineWidth = rr(.6, 3);
      g.beginPath(); let x = rr(0, w), y = rr(0, w); g.moveTo(x, y);
      for (let i = 0; i < 30; i++) { x += rr(-50, 50); y += rr(-10, 60); g.lineTo(x, y); } g.stroke();
    }
    g.strokeStyle = 'rgba(80,70,60,.25)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, w); g.moveTo(0, i * w / 4); g.lineTo(w, i * w / 4); g.stroke(); }
  });
}

/* Georgian / Victorian facade. 4 bays x 4 floors per tile. Returns {map, emissive} */
export function facade(kind) {
  const W = 1024, H = 1024, bays = 4, fl = 4, bw = W / bays, fh = H / fl;
  const lit = [];
  for (let f = 0; f < fl; f++) for (let b = 0; b < bays; b++) lit.push(rnd() < .5);
  const base = kind === 'brick' ? '#8a4b38' : kind === 'stone' ? '#cfc2a6' : '#e9e0cc';
  const map = canvas(W, H, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    if (kind === 'brick') {
      for (let y = 0; y < H; y += 12) for (let x = -(y / 12 % 2) * 14; x < W; x += 28) { g.fillStyle = hsl(14 + rr(-5, 5), rr(35, 50), rr(28, 40)); g.fillRect(x + 1, y + 1, 26, 10); }
    } else noise(g, W, H, 14);
    for (let f = 0; f < fl; f++) {
      const y0 = f * fh;
      g.fillStyle = kind === 'brick' ? '#e7dfcf' : 'rgba(0,0,0,.07)'; g.fillRect(0, y0 + fh - 10, W, kind === 'brick' ? 8 : 3);
      for (let b = 0; b < bays; b++) {
        const x0 = b * bw, ww = bw * .42, wh = fh * (f === 0 ? .62 : .56), wx = x0 + (bw - ww) / 2, wy = y0 + fh * .2;
        g.fillStyle = kind === 'brick' ? '#efe7d6' : '#f6f1e6'; g.fillRect(wx - 9, wy - 9, ww + 18, wh + 18);
        if (kind !== 'brick') { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(wx - 14, wy - 22, ww + 28, 9); }
        const gl = g.createLinearGradient(wx, wy, wx + ww, wy + wh); gl.addColorStop(0, '#3e4f58'); gl.addColorStop(.5, '#26333a'); gl.addColorStop(1, '#4b5d66');
        g.fillStyle = gl; g.fillRect(wx, wy, ww, wh);
        g.strokeStyle = '#f4efe4'; g.lineWidth = 4; g.strokeRect(wx, wy, ww, wh);
        g.lineWidth = 2.5; g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh);
        for (let k = 1; k < 3; k++) { g.moveTo(wx, wy + wh * k / 3); g.lineTo(wx + ww, wy + wh * k / 3); } g.stroke();
        g.fillStyle = '#d9d1c0'; g.fillRect(wx - 12, wy + wh + 2, ww + 24, 8);
        if (f === 1 && kind !== 'brick') { g.fillStyle = '#1d2422'; for (let i = 0; i < 10; i++) g.fillRect(wx - 8 + i * (ww + 16) / 9, wy + wh - 18, 2, 26); g.fillRect(wx - 10, wy + wh - 20, ww + 20, 3); }
      }
    }
  });
  const em = canvas(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    for (let f = 0; f < fl; f++) for (let b = 0; b < bays; b++) {
      if (!lit[f * bays + b]) continue;
      const x0 = b * bw, ww = bw * .42, wh = fh * (f === 0 ? .62 : .56), wx = x0 + (bw - ww) / 2, wy = f * fh + fh * .2;
      g.fillStyle = rnd() < .7 ? '#ffc47a' : '#ffe2b0'; g.globalAlpha = rr(.55, 1); g.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
    }
    g.globalAlpha = 1;
  });
  return { map, em };
}
export function slate() {
  return canvas(256, 256, (g, w) => { g.fillStyle = '#3d4447'; g.fillRect(0, 0, w, w); for (let y = 0; y < w; y += 16) for (let x = -(y / 16 % 2) * 12; x < w; x += 24) { g.fillStyle = hsl(200, 8, rr(20, 32)); g.fillRect(x + 1, y + 1, 22, 14); } });
}
export function gothic() {
  return canvas(512, 1024, (g, w, h) => {
    g.fillStyle = '#cdbb90'; g.fillRect(0, 0, w, h); noise(g, w, h, 18);
    for (let x = 0; x < w; x += 64) { g.fillStyle = 'rgba(80,60,30,.25)'; g.fillRect(x, 0, 6, h); g.fillStyle = 'rgba(255,245,220,.25)'; g.fillRect(x + 6, 0, 3, h); }
    for (let y = 0; y < h; y += 128) { g.fillStyle = 'rgba(80,60,30,.3)'; g.fillRect(0, y, w, 8); }
    for (let x = 16; x < w; x += 64) for (let y = 30; y < h; y += 128) {
      g.fillStyle = '#41443f'; g.beginPath(); g.moveTo(x, y + 80); g.lineTo(x, y + 20); g.quadraticCurveTo(x + 16, y, x + 32, y + 20); g.lineTo(x + 32, y + 80); g.fill();
    }
  });
}
/* Tower glass curtain wall: 8 panels x 8 floors */
export function curtain() {
  const W = 1024, n = 8, s = W / n;
  const map = canvas(W, W, (g) => {
    for (let f = 0; f < n; f++) for (let p = 0; p < n; p++) {
      const gr = g.createLinearGradient(p * s, f * s, p * s + s, f * s + s);
      const l = rr(18, 30); gr.addColorStop(0, hsl(190, 28, l + 12)); gr.addColorStop(.6, hsl(195, 30, l)); gr.addColorStop(1, hsl(200, 22, l + 6));
      g.fillStyle = gr; g.fillRect(p * s, f * s, s, s);
    }
    g.fillStyle = '#b89a62'; for (let i = 0; i <= n; i++) { g.fillRect(i * s - 3, 0, 6, W); g.fillRect(0, i * s - 7, W, 12); }
    g.fillStyle = 'rgba(30,20,8,.6)'; for (let i = 0; i <= n; i++) g.fillRect(0, i * s + 5, W, 4);
  });
  const em = canvas(W, W, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
    for (let f = 0; f < n; f++) { const on = rnd() < .62; if (!on) continue; for (let p = 0; p < n; p++) if (rnd() < .8) { g.fillStyle = rnd() < .8 ? '#ffd9a0' : '#cfe6ff'; g.globalAlpha = rr(.35, .9); g.fillRect(p * s + 4, f * s + 8, s - 8, s - 18); } }
    g.globalAlpha = 1; g.fillStyle = '#c9a25e'; for (let i = 0; i <= n; i++) g.fillRect(0, i * s - 2, W, 3);
  });
  return { map, em };
}
export function coreBands() {
  return canvas(64, 512, (g, w, h) => { g.fillStyle = '#20272a'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { g.fillStyle = '#d6b678'; g.fillRect(0, y, w, 3); g.fillStyle = '#ffdca0'; g.globalAlpha = .5; g.fillRect(0, y + 8, w, 18); g.globalAlpha = 1; } });
}
export function water() { // tileable normal map from sines
  const N = 256;
  return canvas(N, N, (g) => {
    const id = g.createImageData(N, N), d = id.data, waves = [];
    for (let i = 0; i < 14; i++) waves.push([Math.round(rr(-6, 6)) || 1, Math.round(rr(-6, 6)), rr(0, 6.28), rr(.4, 1)]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let dx = 0, dy = 0;
      for (const [a, b, p, am] of waves) { const ph = (a * x + b * y) / N * 6.2832 + p, c = Math.cos(ph) * am; dx += c * a; dy += c * b; }
      const k = (y * N + x) * 4; d[k] = 128 + dx * 5; d[k + 1] = 128 + dy * 5; d[k + 2] = 255; d[k + 3] = 255;
    }
    g.putImageData(id, 0, 0);
  });
}
export function stripes(a, b, n = 10) {
  return canvas(256, 128, (g, w, h) => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * w / n, 0, w / n + 1, h); } });
}
export function sign(text, { w = 1024, h = 256, bg = '#0d241f', fg = '#e4c98f', font = '600 120px "Cormorant Garamond",Georgia,serif', sub = '', emblem = false, border = true } = {}) {
  return canvas(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (border) { g.strokeStyle = fg; g.globalAlpha = .6; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20); g.globalAlpha = 1; }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let cx = w / 2;
    if (emblem) { drawEmblem(g, 60, h / 2 - h * .32, h * .64, fg); cx = w / 2 + 40; }
    g.font = font; g.fillText(text, cx, sub ? h * .42 : h / 2);
    if (sub) { g.font = `500 ${Math.round(h * .13)}px "Cormorant Garamond",Georgia,serif`; g.fillText(sub.split('').join(' '), cx, h * .76); }
  });
}
const EM = ['M27.5 3.2c1.6-.8 3.1.4 2.6 2l-1.1 2.6-.3 9.6-2.4 6.7L8.6 55.2c-.8 1.4-2.8 1.6-4 .6l.7-1.8 16.9-31.2.9-7.3 2.7-10.4z', 'M23.8 25.6l2 .3 13.7 27.6-1.7 1.4-15.6-24.4z', 'M28.6 22.6l1.6-.5 12 26.4-1.7 1-12.4-24.2z', 'M15 13.3c1.2-.6 2.2-.3 3.2.6l5.1 6.8-1.1 3.4-6.3-7.6c-1-1-1.6-2.4-.9-3.2z'];
export function drawEmblem(g, x, y, h, col) {
  g.save(); g.translate(x, y); const s = h / 60; g.scale(s, s); g.fillStyle = col;
  for (const p of EM) g.fill(new Path2D(p)); g.restore();
}
export function emblemCanvas(col = '#e4c98f', bg = null) {
  return canvas(256, 320, (g, w, h) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } drawEmblem(g, 40, 20, 280, col); });
}
export function label(text, sub) {
  return canvas(512, 128, (g, w, h) => {
    g.font = '700 46px "Noto Sans TC",sans-serif'; const tw = Math.max(g.measureText(text).width, 200) + 60;
    g.fillStyle = 'rgba(12,36,31,.82)'; const x = (w - tw) / 2; g.beginPath(); g.roundRect(x, 8, tw, sub ? 108 : 70, 20); g.fill();
    g.strokeStyle = 'rgba(216,187,130,.7)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#f6e9cb'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, 44);
    if (sub) { g.font = '500 30px "Noto Sans TC",sans-serif'; g.fillStyle = '#d8bb82'; g.fillText(sub, w / 2, 92); }
  });
}
export function clockFace(h, m) {
  return canvas(512, 512, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#1c1a14'; g.fillRect(0, 0, w, w);
    const gr = g.createRadialGradient(c, c, 20, c, c, c); gr.addColorStop(0, '#fbf4dd'); gr.addColorStop(1, '#e8dab5');
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, c - 22, 0, 7); g.fill();
    g.strokeStyle = '#c59c4e'; g.lineWidth = 14; g.beginPath(); g.arc(c, c, c - 16, 0, 7); g.stroke();
    g.fillStyle = '#1f1c16'; g.font = '600 46px "Cormorant Garamond",Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const R = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.save(); g.translate(c + Math.sin(a) * (c - 70), c - Math.cos(a) * (c - 70)); g.rotate(a); g.fillText(R[i], 0, 0); g.restore(); }
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, r1 = c - 36, r2 = i % 5 ? c - 44 : c - 52; g.lineWidth = i % 5 ? 2 : 5; g.beginPath(); g.moveTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1); g.lineTo(c + Math.sin(a) * r2, c - Math.cos(a) * r2); g.stroke(); }
    const hand = (a, len, wd) => { g.lineWidth = wd; g.lineCap = 'round'; g.strokeStyle = '#151310'; g.beginPath(); g.moveTo(c - Math.sin(a) * 20, c + Math.cos(a) * 20); g.lineTo(c + Math.sin(a) * len, c - Math.cos(a) * len); g.stroke(); };
    hand(((h % 12) + m / 60) / 12 * Math.PI * 2, c * .5, 14); hand(m / 60 * Math.PI * 2, c * .75, 8);
    g.fillStyle = '#c59c4e'; g.beginPath(); g.arc(c, c, 14, 0, 7); g.fill();
  });
}
export function skylinePainting(night) {
  return canvas(2048, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    if (night) { gr.addColorStop(0, '#0a1424'); gr.addColorStop(.7, '#1d2a44'); gr.addColorStop(1, '#3a3346'); }
    else { gr.addColorStop(0, '#8fb3cf'); gr.addColorStop(.7, '#d8dde0'); gr.addColorStop(1, '#efe0c8'); }
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let layer = 0; layer < 3; layer++) {
      let x = 0; const base = h * (.62 + layer * .12);
      while (x < w) {
        const bw = rr(30, 110), bh = rr(40, 220) * (1 - layer * .25);
        g.fillStyle = night ? `rgba(${20 + layer * 10},${26 + layer * 10},${40 + layer * 10},1)` : `rgba(${120 - layer * 25},${130 - layer * 25},${140 - layer * 25},1)`;
        g.fillRect(x, base - bh, bw, h); if (night) { g.fillStyle = '#ffd38a'; for (let i = 0; i < bh / 6; i++) if (rnd() < .3) g.fillRect(x + rr(2, bw - 4), base - rr(0, bh), 3, 3); }
        x += bw + rr(2, 12);
      }
    }
    g.fillStyle = night ? '#18203a' : '#6f7d86'; g.beginPath(); g.arc(w * .35, h * .55, 70, Math.PI, 0); g.fill(); g.fillRect(w * .35 - 8, h * .55 - 120, 16, 50);
    g.strokeStyle = night ? '#6fa0ff' : '#8a959b'; g.lineWidth = 5; g.beginPath(); g.arc(w * .72, h * .45, 110, 0, 7); g.stroke();
  });
}

/* ---------- upgrade: plain facades (windows are real geometry now) ---------- */
export function facadePlain(kind) {
  const W = 512;
  const col = canvas(W, W, (g) => {
    if (kind === 'brick') {
      g.fillStyle = '#7a4030'; g.fillRect(0, 0, W, W);
      for (let y = 0; y < W; y += 16) for (let x = -(y / 16 % 2) * 18; x < W; x += 36) { g.fillStyle = hsl(12 + rr(-6, 6), rr(32, 48), rr(26, 40)); g.fillRect(x + 1.5, y + 1.5, 33, 13); }
      noise(g, W, W, 14);
    } else {
      g.fillStyle = kind === 'stone' ? '#cbbd9e' : '#e6dcc7'; g.fillRect(0, 0, W, W); noise(g, W, W, 10);
      g.strokeStyle = 'rgba(90,75,55,.13)'; g.lineWidth = 2;
      for (let y = 0; y < W; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); for (let x = (y / 64 % 2) * 64; x < W; x += 128) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); } }
      // weathering streaks
      for (let i = 0; i < 40; i++) { const x = rr(0, W), gr = g.createLinearGradient(0, 0, 0, W); gr.addColorStop(0, 'rgba(60,50,40,0)'); gr.addColorStop(1, 'rgba(60,50,40,.05)'); g.fillStyle = gr; g.fillRect(x, rr(0, W / 2), rr(2, 8), W); }
    }
  });
  const nrm = heightToNormal(canvas(W, W, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, W);
    if (kind === 'brick') { g.fillStyle = '#000'; for (let y = 0; y < W; y += 16) { g.fillRect(0, y, W, 2); for (let x = -(y / 16 % 2) * 18; x < W; x += 36) g.fillRect(x, y, 2, 16); } }
    else { g.fillStyle = '#555'; for (let y = 0; y < W; y += 64) { g.fillRect(0, y, W, 3); for (let x = (y / 64 % 2) * 64; x < W; x += 128) g.fillRect(x, y, 3, 64); } }
    noise(g, W, W, 40);
  }), kind === 'brick' ? 3 : 2);
  return { col, nrm };
}
export function heightToNormal(src, k = 2) {
  const w = src.width, h = src.height, s = src.getContext('2d').getImageData(0, 0, w, h).data;
  return canvas(w, h, (g) => {
    const out = g.createImageData(w, h), d = out.data, H = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (H(x - 1, y) - H(x + 1, y)) * k, dy = (H(x, y - 1) - H(x, y + 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      d[i] = (dx / l * .5 + .5) * 255; d[i + 1] = (-dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    freeCanvas(src);
  });
}
export function pavingPair() {
  const W = 1024, n = 16, s = W / n; const cells = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) cells.push([x * s + (y % 2) * s / 2, y * s, hsl(34 + rr(-5, 5), rr(6, 12), rr(55, 66))]);
  const col = canvas(W, W, (g) => {
    g.fillStyle = '#6f685e'; g.fillRect(0, 0, W, W);
    for (const [x, y, c] of cells) { g.fillStyle = c; g.fillRect(x + 2, y + 2, s - 4, s - 4); g.fillRect(x + 2 - W, y + 2, s - 4, s - 4); }
    noise(g, W, W, 22);
    g.globalAlpha = .05; for (let i = 0; i < 6000; i++) { g.fillStyle = rnd() < .5 ? '#000' : '#fff'; g.fillRect(rr(0, W), rr(0, W), rr(1, 3), rr(1, 3)); }
    g.globalAlpha = .08; for (let i = 0; i < 30; i++) { g.fillStyle = '#2a261f'; g.beginPath(); g.ellipse(rr(0, W), rr(0, W), rr(20, 80), rr(10, 40), rr(0, 3), 0, 7); g.fill(); }
    g.globalAlpha = 1;
  });
  const nrm = heightToNormal(canvas(W, W, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
    for (const [x, y] of cells) { const gr = g.createRadialGradient(x + s / 2, y + s / 2, 4, x + s / 2, y + s / 2, s * .75); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#bbb'); g.fillStyle = gr; g.fillRect(x + 3, y + 3, s - 6, s - 6); g.fillRect(x + 3 - W, y + 3, s - 6, s - 6); }
    noise(g, W, W, 30);
  }), 2.5);
  return { col, nrm };
}
export function asphaltNormal() { return heightToNormal(canvas(256, 256, (g, w) => { g.fillStyle = '#888'; g.fillRect(0, 0, w, w); noise(g, w, w, 120); }), 1.2); }
export function leafAtlas(pal, blossom) {
  return canvas(512, 512, (g, w) => {
    g.clearRect(0, 0, w, w);
    const N = blossom ? 260 : 190;
    for (let i = 0; i < N; i++) {
      const cx = rr(40, w - 40), cy = rr(40, w - 40), dx = cx - w / 2, dy = cy - w / 2;
      if (dx * dx + dy * dy > (w / 2 - 30) ** 2) continue;
      g.save(); g.translate(cx, cy); g.rotate(rr(0, 6.28));
      const c = pal[Math.floor(rnd() * pal.length)];
      if (blossom) { const r = rr(7, 12); g.fillStyle = c; for (let p = 0; p < 5; p++) { g.rotate(1.2566); g.beginPath(); g.ellipse(r * .7, 0, r * .6, r * .42, 0, 0, 7); g.fill(); } g.fillStyle = '#f4e3a0'; g.beginPath(); g.arc(0, 0, 2.5, 0, 7); g.fill(); }
      else { const L = rr(18, 30); g.fillStyle = c; g.beginPath(); g.moveTo(0, -L); g.quadraticCurveTo(L * .55, 0, 0, L * .6); g.quadraticCurveTo(-L * .55, 0, 0, -L); g.fill(); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -L); g.lineTo(0, L * .6); g.stroke(); }
      g.restore();
    }
    if (blossom) for (let i = 0; i < 40; i++) { g.save(); g.translate(rr(60, w - 60), rr(60, w - 60)); g.rotate(rr(0, 6)); g.fillStyle = '#5b7a3d'; g.beginPath(); g.ellipse(0, 0, 12, 5, 0, 0, 7); g.fill(); g.restore(); }
  });
}
export function bark() { return canvas(128, 256, (g, w, h) => { g.fillStyle = '#4a3a2e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 140; i++) { g.fillStyle = hsl(25, rr(10, 25), rr(15, 38)); g.fillRect(rr(0, w), rr(0, h), rr(2, 6), rr(10, 40)); } }); }

/* ---------- London realism textures ---------- */
// York stone flags: random-length courses, grey-buff tones, dark joints, gum spots, tea-stain patches, one or two newer replacement slabs
export function yorkStone() {
  const W = 1024; const slabs = [];
  let y = 0;
  while (y < W) { const h = Math.min(W - y, Math.round(rr(52, 92))); let x = rr(-60, 0); while (x < W) { const w = Math.round(rr(70, 150)); slabs.push([x, y, w, h]); x += w; } y += h; }
  const col = canvas(W, W, (g) => {
    g.fillStyle = '#4c4943'; g.fillRect(0, 0, W, W);
    for (const [x, y, w, h] of slabs) {
      const fresh = rnd() < .05, l = fresh ? rr(66, 72) : rr(46, 60);
      const base = hsl(fresh ? 40 : rr(30, 48), fresh ? 10 : rr(5, 13), l);
      for (const ox of [0, -W, W]) {
        g.fillStyle = base; g.fillRect(x + ox + 2, y + 2, w - 4, h - 4);
        // subtle bedding lines in the sandstone
        g.globalAlpha = .07; for (let k = 0; k < 4; k++) { g.fillStyle = rnd() < .5 ? '#2b2620' : '#fff6e6'; g.fillRect(x + ox + 2, y + 2 + rr(0, h - 6), w - 4, rr(1, 3)); } g.globalAlpha = 1;
        // edges worn darker
        g.strokeStyle = 'rgba(30,26,22,.22)'; g.lineWidth = 3; g.strokeRect(x + ox + 3, y + 3, w - 6, h - 6);
      }
    }
    noise(g, W, W, 26);
    // grime and rain-tea stains
    g.globalAlpha = .1; for (let i = 0; i < 46; i++) { g.fillStyle = rnd() < .7 ? '#2a241c' : '#5a4a32'; g.beginPath(); g.ellipse(rr(0, W), rr(0, W), rr(25, 110), rr(15, 60), rr(0, 3), 0, 7); g.fill(); }
    // chewing gum spots
    g.globalAlpha = .55; for (let i = 0; i < 140; i++) { g.fillStyle = rnd() < .6 ? '#3a3732' : '#8c877c'; g.beginPath(); g.arc(rr(0, W), rr(0, W), rr(1.5, 4.5), 0, 7); g.fill(); }
    g.globalAlpha = 1;
  });
  const nrm = heightToNormal(canvas(W, W, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
    for (const [x, y, w, h] of slabs) { const tilt = rr(170, 215) | 0; for (const ox of [0, -W, W]) { const gr = g.createLinearGradient(x + ox, y, x + ox + w, y + h); gr.addColorStop(0, `rgb(${tilt},${tilt},${tilt})`); gr.addColorStop(1, `rgb(${tilt - 25},${tilt - 25},${tilt - 25})`); g.fillStyle = gr; g.fillRect(x + ox + 3, y + 3, w - 6, h - 6); } }
    noise(g, W, W, 34);
  }), 2.2);
  return { col, nrm };
}
// London plane bark: camouflage patches of olive, cream and grey
export function planeBark() {
  return canvas(256, 512, (g, w, h) => {
    g.fillStyle = '#8d8a6c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = [hsl(52, 18, rr(55, 70)), hsl(70, 14, rr(38, 50)), hsl(40, 8, rr(62, 78)), hsl(30, 12, rr(30, 40))][Math.floor(rnd() * 4)]; g.beginPath(); const x = rr(0, w), y = rr(0, h), rx = rr(8, 30), ry = rr(10, 44); g.ellipse(x, y, rx, ry, rr(-.4, .4), 0, 7); g.fill(); g.beginPath(); g.ellipse(x - w, y, rx, ry, 0, 0, 7); g.ellipse(x + w, y, rx, ry, 0, 0, 7); g.fill(); }
    noise(g, w, h, 18);
  });
}
// bare winter crown: fine branching twigs with a few hanging seed balls and last leaves (drawn on the leaf cards)
export function twigAtlas(lastLeaves = 0) {
  return canvas(512, 512, (g, w) => {
    g.clearRect(0, 0, w, w); g.lineCap = 'round';
    const br = (x, y, a, L, wd, d) => { if (d > 5 || L < 8) { if (rnd() < .08) { g.strokeStyle = 'rgba(70,58,44,.9)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 14); g.stroke(); g.fillStyle = '#6b5a3c'; g.beginPath(); g.arc(x, y + 17, 4.5, 0, 7); g.fill(); } return; }
      const x2 = x + Math.cos(a) * L, y2 = y + Math.sin(a) * L; g.strokeStyle = hsl(30, 14, rr(24, 34)); g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      if (lastLeaves && rnd() < lastLeaves) { g.fillStyle = [hsl(34, 55, 38), hsl(28, 45, 30), hsl(42, 50, 45)][Math.floor(rnd() * 3)]; g.beginPath(); g.ellipse(x2, y2, 6, 4, rr(0, 3), 0, 7); g.fill(); }
      const n = rnd() < .7 ? 2 : 3; for (let i = 0; i < n; i++) br(x2, y2, a + rr(-.75, .75), L * rr(.62, .8), Math.max(.8, wd * .66), d + 1); };
    for (let i = 0; i < 7; i++) br(w / 2 + rr(-30, 30), w / 2 + rr(-30, 30), rr(0, 6.28), rr(60, 90), 4, 0);
  });
}

/* ---------- London street facade materials ---------- */
// Flemish-bond brick: kind 0 = red brick, 1 = yellow London stock; 512 px covers 2.4 m
export function brickWall(kind = 0) {
  const W = 512, ch = 16, bw = 48, hw = 24;
  const brick = () => kind === 0 ? (rnd() < .07 ? hsl(rr(5, 15), rr(25, 40), rr(18, 26)) : hsl(rr(6, 16), rr(42, 58), rr(30, 42)))
    : (rnd() < .1 ? hsl(rr(28, 36), rr(12, 22), rr(30, 40)) : rnd() < .18 ? hsl(rr(18, 28), rr(35, 50), rr(46, 56)) : hsl(rr(38, 47), rr(42, 58), rr(60, 72)));
  const rows = [];
  for (let r = 0; r < W / ch; r++) { const row = []; let x = r % 2 ? -hw * .5 : 0; let i = 0; while (x < W) { const w = i % 2 === 0 ? bw : hw; row.push([x, w, brick()]); x += w; i++; } rows.push(row); }
  const col = canvas(W, W, (g) => {
    g.fillStyle = kind === 0 ? '#b8ae9d' : '#c9c0ae'; g.fillRect(0, 0, W, W);
    rows.forEach((row, r) => row.forEach(([x, w, c]) => { g.fillStyle = c; g.fillRect(x + 1.5, r * ch + 1.5, w - 3, ch - 3); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x + 1.5, r * ch + ch - 4, w - 3, 2.5); }));
    noise(g, W, W, 22);
    noise(g, W, W, 10);
  });
  const nrm = heightToNormal(canvas(W, W, (g) => { g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, W, W); rows.forEach((row, r) => row.forEach(([x, w]) => { const v = rr(190, 225) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 2, r * ch + 2, w - 4, ch - 4); })); noise(g, W, W, 40); }), 2.4);
  return { col, nrm };
}
// Portland stone ashlar: pale courses with soft black rain-streaking under ledges
export function ashlarWall() {
  const W = 512, ch = 80;
  const col = canvas(W, W, (g) => {
    g.fillStyle = '#a8a294'; g.fillRect(0, 0, W, W);
    for (let r = 0; r < W / ch; r++) { let x = r % 2 ? -rr(40, 120) : 0; while (x < W) { const w = rr(150, 260); g.fillStyle = hsl(rr(38, 46), rr(6, 12), rr(80, 88)); g.fillRect(x + 1.5, r * ch + 1.5, w - 3, ch - 3); x += w; } }
    noise(g, W, W, 14);
    g.globalAlpha = .05; for (let i = 0; i < 300; i++) { g.fillStyle = '#6a6458'; g.beginPath(); g.arc(rr(0, W), rr(0, W), rr(1, 3), 0, 7); g.fill(); }
    g.globalAlpha = .09; for (let i = 0; i < 14; i++) { const x = rr(0, W), gr = g.createLinearGradient(0, 0, 0, W); gr.addColorStop(0, 'rgba(30,28,24,1)'); gr.addColorStop(1, 'rgba(30,28,24,0)'); g.fillStyle = gr; g.fillRect(x, 0, rr(6, 30), rr(120, W)); }
    g.globalAlpha = 1;
  });
  const nrm = heightToNormal(canvas(W, W, (g) => { g.fillStyle = '#555'; g.fillRect(0, 0, W, W); for (let r = 0; r < W / ch; r++) { let x = r % 2 ? -80 : 0; while (x < W) { const w = rr(150, 260); g.fillStyle = '#d0d0d0'; g.fillRect(x + 2, r * ch + 2, w - 4, ch - 4); x += w; } } noise(g, W, W, 18); }), 1.6);
  return { col, nrm };
}
// six-over-six sash window seen from the street: white frames, glazing bars, sky reflection or a lit room with curtains
export function sashWindow(lit = false) {
  const w = 128, h = 256;
  const col = canvas(w, h, (g) => {
    g.fillStyle = '#ece8df'; g.fillRect(0, 0, w, h);
    const pane = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(0, y0, 0, y1);
      if (lit) { gr.addColorStop(0, '#6a4a2c'); gr.addColorStop(1, '#3a2818'); } else { gr.addColorStop(0, '#9fb0c0'); gr.addColorStop(.35, '#4a5866'); gr.addColorStop(1, '#1d242c'); }
      g.fillStyle = gr; g.fillRect(x0, y0, x1 - x0, y1 - y0); };
    pane(10, 10, w - 10, h / 2 - 4); pane(10, h / 2 + 4, w - 10, h - 10);
    // curtains or blinds inside
    const cc = [hsl(rr(0, 360), rr(10, 35), rr(55, 80)), '#f2ede2', '#7d2430', '#25384d'][Math.floor(rnd() * 4)];
    g.globalAlpha = lit ? .85 : .55; g.fillStyle = cc; g.fillRect(10, 10, 20, h - 20); g.fillRect(w - 30, 10, 20, h - 20); if (rnd() < .5) g.fillRect(10, 10, w - 20, rr(14, 40)); g.globalAlpha = 1;
    // inner shadow of the reveal at the top
    const sg = g.createLinearGradient(0, 10, 0, 50); sg.addColorStop(0, 'rgba(0,0,0,.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(10, 10, w - 20, 40);
    g.fillStyle = '#ece8df'; for (const x of [w / 3, 2 * w / 3]) g.fillRect(x - 2, 10, 4, h - 20); for (const y of [h / 4, 3 * h / 4]) g.fillRect(10, y - 2, w - 20, 4); g.fillRect(10, h / 2 - 5, w - 20, 10);
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.strokeRect(9, 9, w - 18, h - 18);
  });
  const em = canvas(w, h, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); if (!lit) return; const gr = g.createRadialGradient(w / 2, h * .45, 10, w / 2, h / 2, h * .6); gr.addColorStop(0, '#ffd9a0'); gr.addColorStop(1, '#a0602a'); g.fillStyle = gr; g.fillRect(12, 12, w - 24, h - 24); g.fillStyle = '#000'; for (const x of [w / 3, 2 * w / 3]) g.fillRect(x - 2, 10, 4, h - 20); for (const y of [h / 4, 3 * h / 4]) g.fillRect(10, y - 2, w - 20, 4); g.fillRect(10, h / 2 - 5, w - 20, 10); });
  return { col, em };
}
// granite setts for the carriageway of a pedestrianised London street: small grey-pink blocks in staggered courses; 1024 px covers 4 m
export function granitesetts() {
  const W = 1024, rh = 26, blocks = [];
  for (let y = 0; y < W; y += rh) { let x = (y / rh) % 2 ? -rr(10, 30) : 0; while (x < W) { const w = rr(40, 62); blocks.push([x, y, w, rh]); x += w; } }
  const col = canvas(W, W, (g) => {
    g.fillStyle = '#3d3a37'; g.fillRect(0, 0, W, W);
    for (const [x, y, w, h] of blocks) { g.fillStyle = hsl(rr(0, 35), rr(3, 10), rr(36, 54)); g.beginPath(); g.roundRect ? g.roundRect(x + 2, y + 2, w - 4, h - 4, 4) : g.rect(x + 2, y + 2, w - 4, h - 4); g.fill();
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 4, y + 3, w - 8, 3); }
    noise(g, W, W, 30);
    g.globalAlpha = .08; for (let i = 0; i < 40; i++) { g.fillStyle = '#16130f'; g.beginPath(); g.ellipse(rr(0, W), rr(0, W), rr(40, 160), rr(20, 90), rr(0, 3), 0, 7); g.fill(); } g.globalAlpha = 1;
  });
  const nrm = heightToNormal(canvas(W, W, (g) => { g.fillStyle = '#222'; g.fillRect(0, 0, W, W); for (const [x, y, w, h] of blocks) { const gr = g.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, w / 2); gr.addColorStop(0, '#e8e8e8'); gr.addColorStop(1, '#8a8a8a'); g.fillStyle = gr; g.fillRect(x + 3, y + 3, w - 6, h - 6); } noise(g, W, W, 30); }), 3);
  return { col, nrm };
}
