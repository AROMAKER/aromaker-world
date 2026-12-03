import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
const PI = Math.PI;
export function rng(seed = 1) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------------- textures ---------------- */
// Dusk panorama over the Thames: Westminster + Big Ben, London Eye, St Paul's, City cluster, The Shard
export function skylineCanvas() {
  const W = 4096, H = 1536, HZ = Math.round(H * .6), r = rng(7), R = (a, b) => a + r() * (b - a);
  return T.canvas(W / 2, H / 2, (g) => { g.scale(.5, .5);
    let gr = g.createLinearGradient(0, 0, 0, HZ);
    gr.addColorStop(0, '#191d58'); gr.addColorStop(.3, '#35388a'); gr.addColorStop(.6, '#7d64b4'); gr.addColorStop(.84, '#d495b8'); gr.addColorStop(1, '#f7c6a6');
    g.fillStyle = gr; g.fillRect(0, 0, W, HZ);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${R(.3, .9)})`; g.fillRect(R(0, W), R(0, HZ * .35), 2, 2); }
    for (let i = 0; i < 90; i++) { const y = R(HZ * .12, HZ * .82), c = y / HZ; g.fillStyle = `rgba(${~~(170 + 80 * c)},${~~(130 + 60 * c)},${~~(200 - 10 * c)},${R(.05, .16)})`; g.beginPath(); g.ellipse(R(0, W), y, R(180, 800), R(8, 34), 0, 0, 7); g.fill(); }
    const lights = [];
    const bld = (x, w, h, col, wa = .35, wc = '255,214,160') => { g.fillStyle = col; g.fillRect(x, HZ - h, w, h); for (let yy = HZ - h + 6; yy < HZ - 6; yy += 9) for (let xx = x + 3; xx < x + w - 4; xx += 7) if (r() < wa) { g.fillStyle = `rgba(${wc},${R(.5, 1)})`; g.fillRect(xx, yy, 3, 4); } if (r() < .5) lights.push([x + w / 2, w * .5, `rgba(${wc},.35)`]); };
    for (let x = 0; x < W; x += R(18, 50)) bld(x, R(30, 80), R(30, 120), '#4b4485', .2);
    for (let x = 0; x < W; x += R(40, 110)) if (Math.abs(x - 1650) > 260) bld(x, R(40, 90), R(60, 230), '#2f2b62', .38);
    // Palace of Westminster (floodlit gold)
    const stone = (y0, y1) => { const s = g.createLinearGradient(0, y0, 0, y1); s.addColorStop(0, '#f3d79a'); s.addColorStop(1, '#a87a3e'); return s; };
    g.fillStyle = stone(HZ - 130, HZ); g.fillRect(300, HZ - 125, 760, 125);
    for (let x = 300; x < 1060; x += 17) { g.beginPath(); g.moveTo(x, HZ - 125); g.lineTo(x + 4, HZ - 152); g.lineTo(x + 8, HZ - 125); g.fill(); }
    g.fillStyle = 'rgba(255,240,200,.9)'; for (let y = HZ - 110; y < HZ - 8; y += 16) for (let x = 306; x < 1056; x += 9) if (r() < .7) g.fillRect(x, y, 4, 9);
    g.fillStyle = stone(HZ - 360, HZ); g.fillRect(340, HZ - 340, 110, 340); for (const dx of [0, 100]) { g.beginPath(); g.moveTo(340 + dx, HZ - 340); g.lineTo(345 + dx, HZ - 390); g.lineTo(350 + dx, HZ - 340); g.fill(); }
    g.fillRect(690, HZ - 210, 30, 90); g.beginPath(); g.moveTo(686, HZ - 210); g.lineTo(705, HZ - 300); g.lineTo(724, HZ - 210); g.fill();
    lights.push([680, 780, 'rgba(255,205,120,.55)']);
    // Elizabeth Tower (Big Ben)
    { const x = 1095, w = 72; g.fillStyle = stone(HZ - 440, HZ); g.fillRect(x - w / 2, HZ - 440, w, 440);
      g.strokeStyle = 'rgba(120,80,30,.6)'; g.lineWidth = 2; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * 14, HZ - 440); g.lineTo(x + k * 14, HZ); g.stroke(); }
      g.fillStyle = stone(HZ - 540, HZ - 440); g.fillRect(x - 46, HZ - 540, 92, 100);
      g.save(); g.shadowColor = '#fff2c0'; g.shadowBlur = 40; g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(x, HZ - 490, 34, 0, 7); g.fill(); g.restore();
      g.strokeStyle = '#3a2a18'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, HZ - 490); g.lineTo(x + 18, HZ - 500); g.moveTo(x, HZ - 490); g.lineTo(x - 4, HZ - 516); g.stroke();
      g.fillStyle = stone(HZ - 600, HZ - 540); g.fillRect(x - 40, HZ - 600, 80, 60); g.fillStyle = 'rgba(255,230,170,.9)'; for (let k = 0; k < 4; k++) g.fillRect(x - 32 + k * 18, HZ - 590, 10, 40);
      g.fillStyle = '#c99a55'; g.beginPath(); g.moveTo(x - 42, HZ - 600); g.lineTo(x, HZ - 735); g.lineTo(x + 42, HZ - 600); g.fill();
      g.strokeStyle = '#f2cf86'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, HZ - 735); g.lineTo(x, HZ - 780); g.stroke();
      lights.push([x, 90, 'rgba(255,214,140,.75)']); }
    // London Eye
    { const cx = 1650, cy = HZ - 270, rr = 255;
      g.strokeStyle = '#d9cbe8'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx - 170, HZ); g.lineTo(cx, cy); g.lineTo(cx + 40, HZ); g.stroke();
      g.save(); g.shadowColor = '#ff9ee0'; g.shadowBlur = 30; g.strokeStyle = '#f6c7f0'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, rr, 0, 7); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, rr - 16, 0, 7); g.stroke(); g.restore();
      g.strokeStyle = 'rgba(240,210,255,.45)'; g.lineWidth = 1.5; for (let k = 0; k < 64; k++) { const a = k / 64 * PI * 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); g.stroke(); }
      g.fillStyle = '#fff'; g.save(); g.shadowColor = '#ffd2f6'; g.shadowBlur = 12; for (let k = 0; k < 32; k++) { const a = k / 32 * PI * 2; g.beginPath(); g.ellipse(cx + Math.cos(a) * (rr + 12), cy + Math.sin(a) * (rr + 12), 9, 6, 0, 0, 7); g.fill(); } g.restore();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 10, 0, 7); g.fill(); lights.push([cx, 120, 'rgba(255,170,235,.5)']); }
    // St Paul's
    { const x = 2300; g.fillStyle = '#cfc3dc'; g.fillRect(x - 70, HZ - 140, 140, 140); g.fillRect(x - 55, HZ - 200, 110, 60); g.beginPath(); g.arc(x, HZ - 200, 58, PI, 0); g.fill(); g.fillRect(x - 9, HZ - 290, 18, 40); g.beginPath(); g.arc(x, HZ - 292, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(255,230,180,.8)'; for (let k = 0; k < 7; k++) g.fillRect(x - 48 + k * 15, HZ - 190, 6, 34); lights.push([x, 80, 'rgba(255,230,200,.45)']); }
    // City cluster
    { g.fillStyle = '#5f7fb0'; g.beginPath(); g.ellipse(2660, HZ - 120, 42, 125, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(200,230,255,.6)'; g.lineWidth = 2; for (let k = -6; k < 7; k++) { g.beginPath(); g.moveTo(2620, HZ - 120 + k * 20); g.lineTo(2700, HZ - 140 + k * 20); g.stroke(); }
      g.fillStyle = '#3f4c7c'; g.beginPath(); g.moveTo(2770, HZ); g.lineTo(2760, HZ - 250); g.lineTo(2860, HZ - 280); g.lineTo(2850, HZ); g.fill();
      g.fillStyle = '#4c5b8e'; g.beginPath(); g.moveTo(2900, HZ); g.lineTo(2900, HZ - 330); g.lineTo(2990, HZ); g.fill();
      for (const [x, w, h] of [[2560, 60, 260], [3020, 70, 300], [3110, 60, 220]]) bld(x, w, h, '#36417a', .5, '255,236,200'); }
    // The Shard
    { const x = 3400, b = 120, top = HZ - 900; const s = g.createLinearGradient(x - b, 0, x + b, 0); s.addColorStop(0, '#9fb4dc'); s.addColorStop(.5, '#6a7fb0'); s.addColorStop(1, '#2f3c6c');
      g.fillStyle = s; g.beginPath(); g.moveTo(x - b, HZ); g.lineTo(x - 8, top + 40); g.lineTo(x + 4, top); g.lineTo(x + 14, top + 60); g.lineTo(x + b, HZ); g.fill();
      g.fillStyle = 'rgba(255,240,220,.55)'; for (let y = top + 80; y < HZ; y += 11) { const hw = (y - top) / (HZ - top) * b; g.fillRect(x - hw + 4, y, hw * 2 - 8, 1.5); }
      g.save(); g.shadowColor = '#fff'; g.shadowBlur = 30; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 6, top + 70); g.lineTo(x + 4, top - 10); g.lineTo(x + 12, top + 70); g.stroke(); g.restore();
      lights.push([x, 110, 'rgba(200,220,255,.5)']); }
    for (let x = 3560; x < W; x += R(50, 120)) bld(x, R(50, 100), R(120, 360), '#2c3164', .5, '255,226,180');
    // horizon haze + embankment lamps
    gr = g.createLinearGradient(0, HZ - 80, 0, HZ + 10); gr.addColorStop(0, 'rgba(255,190,170,0)'); gr.addColorStop(1, 'rgba(255,190,170,.28)'); g.fillStyle = gr; g.fillRect(0, HZ - 80, W, 90);
    // river
    gr = g.createLinearGradient(0, HZ, 0, H); gr.addColorStop(0, '#6a5aa6'); gr.addColorStop(.25, '#3d3478'); gr.addColorStop(1, '#14143a'); g.fillStyle = gr; g.fillRect(0, HZ, W, H - HZ);
    g.fillStyle = '#1e1c3e'; g.fillRect(0, HZ, W, 10); g.fillStyle = '#ffd89a'; for (let x = 4; x < W; x += 16) { g.beginPath(); g.arc(x, HZ + 3, 2.4, 0, 7); g.fill(); }
    for (const [x, w, col] of lights) { g.fillStyle = col; for (let y = HZ + 12; y < H; y += 5) { if (r() < .55) { const k = 1 - (y - HZ) / (H - HZ); const ww = w * (.4 + r() * .8) * (.6 + k * .4); g.globalAlpha = k * .9; g.fillRect(x - ww / 2 + R(-8, 8), y, ww, 2.5); } } g.globalAlpha = 1; }
    g.fillStyle = 'rgba(230,210,255,.12)'; for (let i = 0; i < 400; i++) g.fillRect(R(0, W), R(HZ + 14, H), R(20, 90), 1.5);
    for (let i = 0; i < 6; i++) { const x = R(200, W - 200), y = R(HZ + 120, H - 120); g.fillStyle = '#121230'; g.beginPath(); g.ellipse(x, y, 60, 10, 0, 0, 7); g.fill(); g.fillStyle = '#ffe0a8'; for (let k = 0; k < 6; k++) g.fillRect(x - 40 + k * 14, y - 6, 4, 3); }
  });
}
let SKY = null;
export function skyTex() { if (!SKY) { SKY = T.tex(skylineCanvas()); SKY.wrapS = THREE.RepeatWrapping; } return SKY; }
// one shared panorama texture: each window shows its own slice via the plane's UVs (no texture clones → far less GPU memory)
export function skyPlane(w, h, offset, span) { const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, offset + uv.getX(i) * span); return g; }
export function logoCanvas(bg = '#0b0b0e', fg = '#d9b878', w = 1024, h = 1024, sub = 'LONDON') {
  return T.canvas(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    T.drawEmblem(g, w / 2 - h * .11, h * .14, h * .34, fg);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `500 ${Math.round(h * .12)}px "Cormorant Garamond",Georgia,serif`; g.fillText('AROMAKER', w / 2, h * .64);
    g.font = `500 ${Math.round(h * .05)}px "Cormorant Garamond",Georgia,serif`; g.fillText(sub.split('').join('  '), w / 2, h * .76);
  });
}
const GOWNC = ['#efe2c6', '#e8d2a8', '#c9a7d9', '#8b5aa8', '#f3ece2', '#d8c3a0', '#b48bc9', '#e9c9d2', '#cfb07a', '#6e4a8e'];
function gownPath(g, x, y, s, col) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 8 * s, y + 6 * s); g.lineTo(x - 6 * s, y + 22 * s); g.quadraticCurveTo(x - 22 * s, y + 60 * s, x - 26 * s, y + 90 * s); g.lineTo(x + 26 * s, y + 90 * s); g.quadraticCurveTo(x + 22 * s, y + 60 * s, x + 6 * s, y + 22 * s); g.lineTo(x + 8 * s, y + 6 * s); g.closePath(); g.fill(); g.beginPath(); g.arc(x, y - 6 * s, 5 * s, 0, 7); g.fill(); }
export function screenCanvas(kind) {
  return T.canvas(512, kind === 'mirror' ? 1024 : 352, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#141a33'); gr.addColorStop(1, '#232a4a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(216,187,130,.8)'; g.lineWidth = 2;
    if (kind === 'gown') { for (let i = 0; i < 6; i++) { const x = 50 + (i % 3) * 150, y = 40 + (i / 3 | 0) * 150; g.strokeRect(x - 40, y - 20, 120, 135); gownPath(g, x + 20, y + 8, 1.05, GOWNC[i]); } }
    else if (kind === 'flower') { g.save(); g.translate(w / 2, h / 2); for (let i = 0; i < 6; i++) { g.rotate(PI / 3); const pg = g.createRadialGradient(0, -50, 4, 0, -50, 60); pg.addColorStop(0, '#f4e9ff'); pg.addColorStop(1, '#8a5ac2'); g.fillStyle = pg; g.beginPath(); g.ellipse(0, -55, 30, 58, 0, 0, 7); g.fill(); } g.fillStyle = '#f2d98a'; g.beginPath(); g.arc(0, 0, 16, 0, 7); g.fill(); g.restore(); g.fillStyle = 'rgba(216,187,130,.9)'; g.font = '22px Georgia'; g.fillText('WISTERIA · NOTE DE CŒUR', 20, h - 20); for (let i = 0; i < 4; i++) g.fillRect(400, 40 + i * 50, 90, 8); }
    else if (kind === 'watch') { for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(80 + i * 120, 140, 44, 0, 7); g.stroke(); g.fillStyle = '#d8bb82'; g.fillRect(78 + i * 120, 108, 3, 32); } g.fillStyle = 'rgba(216,187,130,.9)'; g.font = '24px Georgia'; g.fillText('HAUTE HORLOGERIE', 120, 270); }
    else { // mirror: virtual try-on
      const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#2b2340'); bg.addColorStop(1, '#5a4a62'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,240,220,.08)'; g.fillRect(40, 0, 60, h); gownPath(g, 210, 230, 6.2, '#e6d7bf');
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; for (let k = 0; k < 18; k++) { g.beginPath(); g.moveTo(210 - 70 + k * 8, 380); g.quadraticCurveTo(210 - 140 + k * 16, 620, 210 - 160 + k * 18, 790); g.stroke(); }
      for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(20,20,40,.55)'; g.fillRect(400, 170 + i * 150, 90, 130); g.strokeStyle = '#d8bb82'; g.strokeRect(400, 170 + i * 150, 90, 130); gownPath(g, 445, 190 + i * 150, 1.1, GOWNC[i + 2]); }
      T.drawEmblem(g, 236, 40, 70, '#d8bb82'); g.fillStyle = '#d8bb82'; g.font = '20px Georgia'; g.textAlign = 'center'; g.fillText('VIRTUAL FITTING', 256, 140);
    }
  });
}
// upper-level shopfront strip: 8 boutique windows per tile
export function storefrontStrip() {
  const N = ['MAISON MAYFAIR', 'AROMAKER', 'CHELSEA JEWELS', 'SAVILE ROW', 'BELGRAVIA', 'AROMAKER BEAUTÉ', 'KNIGHTSBRIDGE', 'BOND STREET'], r = rng(11);
  return T.canvas(2048, 256, (g, w, h) => {
    g.fillStyle = '#efebe5'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      const x = i * 256; const gr = g.createLinearGradient(0, 50, 0, h); gr.addColorStop(0, '#fff1d6'); gr.addColorStop(1, '#d9b98a'); g.fillStyle = gr; g.fillRect(x + 14, 50, 228, h - 50);
      const k = i % 4;
      if (k === 0 || k === 2) for (let j = 0; j < 14; j++) { g.fillStyle = GOWNC[(j + i) % GOWNC.length]; g.fillRect(x + 30 + j * 14, 130 + r() * 10, 10, 120); }
      if (k === 1) { for (let s = 0; s < 4; s++) { g.fillStyle = '#c9a465'; g.fillRect(x + 24, 90 + s * 40, 208, 3); for (let j = 0; j < 12; j++) { g.fillStyle = ['#d9a35a', '#e7c3d8', '#b6a4d4', '#f3ead8'][j % 4]; g.fillRect(x + 30 + j * 17, 74 + s * 40, 10, 16); } } }
      if (k === 3) { gownPath(g, x + 80, 110, 1.4, GOWNC[i]); gownPath(g, x + 176, 110, 1.4, GOWNC[i + 1]); }
      g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(x + 40, 50); g.lineTo(x + 90, 50); g.lineTo(x + 30, h); g.lineTo(x + 14, h); g.fill();
      g.fillStyle = '#0c0c10'; g.fillRect(x + 8, 0, 240, 48); g.fillStyle = '#d9b878'; g.fillRect(x + 8, 44, 240, 3);
      g.font = '600 22px "Cormorant Garamond",Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(N[i], x + 128, 24);
      g.fillStyle = '#f7f4ef'; g.fillRect(x, 0, 10, h); g.fillRect(x + 246, 0, 10, h);
    }
  });
}
// faint lattice on the golden globe
export function globeCanvas() { return T.canvas(512, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd890'; g.lineWidth = 3; for (let i = 0; i <= 12; i++) { g.beginPath(); g.moveTo(i * w / 12, 0); g.lineTo(i * w / 12, h); g.stroke(); } for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(0, i * h / 6); g.lineTo(w, i * h / 6); g.stroke(); } }); }
export function rugCanvas() { return T.canvas(512, 512, (g, w) => { g.fillStyle = '#d9d3cc'; g.fillRect(0, 0, w, w); const r = rng(3); for (let i = 0; i < 9000; i++) { const v = 190 + r() * 50; g.fillStyle = `rgba(${v},${v - 6},${v - 12},.5)`; g.fillRect(r() * w, r() * w, 2, 2); } g.strokeStyle = 'rgba(160,150,140,.6)'; g.lineWidth = 6; for (const rr of [240, 200]) { g.beginPath(); g.arc(256, 256, rr, 0, 7); g.stroke(); } }); }

/* ---------------- geometry ---------------- */
// annular sector standing on y=0, angles measured in the xz-plane (x = cos a, z = sin a)
export function sector(rIn, rOut, a0, a1, h, seg = 40) {
  const s = new THREE.Shape(), P = (r, a) => [r * Math.cos(a), -r * Math.sin(a)];
  s.moveTo(...P(rOut, a0)); for (let i = 1; i <= seg; i++) s.lineTo(...P(rOut, a0 + (a1 - a0) * i / seg));
  for (let i = seg; i >= 0; i--) s.lineTo(...P(rIn, a0 + (a1 - a0) * i / seg));
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-PI / 2); return g;
}
// sweeping white ribbon (flat band) + its two LED edges
export function ribbon(points, w = 1.4, t = .22, closed = false, steps = 140) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  const s = new THREE.Shape(); const hw = w / 2, ht = t / 2, rr = Math.min(ht, .08);
  s.moveTo(-ht, -hw + rr); s.lineTo(-ht, hw - rr); s.quadraticCurveTo(-ht, hw, -ht + rr, hw); s.lineTo(ht - rr, hw); s.quadraticCurveTo(ht, hw, ht, hw - rr); s.lineTo(ht, -hw + rr); s.quadraticCurveTo(ht, -hw, ht - rr, -hw); s.lineTo(-ht + rr, -hw); s.quadraticCurveTo(-ht, -hw, -ht, -hw + rr);
  const geo = new THREE.ExtrudeGeometry(s, { steps, bevelEnabled: false, extrudePath: curve, curveSegments: 2 });
  const fr = curve.computeFrenetFrames(steps, closed), pts = curve.getSpacedPoints(steps);
  const edges = [-1, 1].map((k) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p, i) => p.clone().addScaledVector(fr.binormals[i], k * hw * .98).addScaledVector(fr.normals[i], ht + .01)), closed), steps, .03, 3, closed));
  return { geo, edges, curve };
}
export function stadium(VX, ZH, n = 24) { // closed outline, x half-width VX, z half-length ZH
  const S = ZH - VX, P = [];
  for (let i = 0; i <= n; i++) { const a = PI + PI * i / n; P.push(new THREE.Vector2(Math.cos(a) * VX, -S + Math.sin(a) * VX)); }
  for (let i = 0; i <= n; i++) { const a = PI * i / n; P.push(new THREE.Vector2(Math.cos(a) * VX, S + Math.sin(a) * VX)); }
  return P;
}
export function wallAlong(pts, y0, h, closed = true) { // vertical strip following an xz polyline
  const pos = [], uv = []; const n = closed ? pts.length : pts.length - 1; let acc = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; const L = a.distanceTo(b);
    pos.push(a.x, y0, a.y, b.x, y0, b.y, b.x, y0 + h, b.y, a.x, y0, a.y, b.x, y0 + h, b.y, a.x, y0 + h, a.y);
    uv.push(acc, 0, acc + L, 0, acc + L, 1, acc, 0, acc + L, 1, acc, 1); acc += L; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
export function gownGeo(flare = 1, len = 1, pleat = .07, seg = 56) {
  const P = [[0, 0], [.6 * flare, 0], [.6 * flare, .04], [.47 * flare, .34], [.33 * (.6 + .4 * flare), .74], [.22, 1.02], [.155, 1.17], [.185, 1.3], [.195, 1.4], [.15, 1.5], [.06, 1.55], [.045, 1.64], [0, 1.66]].map(([a, b]) => new THREE.Vector2(a, b));
  const g = new THREE.LatheGeometry(P, seg); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y < 1.17) { const a = Math.atan2(z, x), k = 1 + pleat * Math.sin(a * 17) * (1 - y / 1.17) * flare; p.setX(i, x * k); p.setZ(i, z * k); } p.setY(i, y * len); }
  g.computeVertexNormals(); return g;
}
const blob = new THREE.IcosahedronGeometry(1, 0);
function colored(geo, c) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
// hanging wisteria racemes (vertex-coloured: pale lilac at the top → deep violet at the tip)
export function wisteriaGeo(seed = 1, { n = 7, R = .34, L = [.35, .7], leaves = 4 } = {}) {
  const r = rng(seed), parts = [], top = new THREE.Color('#e9dcf7'), tip = new THREE.Color('#6d43a8'), leaf = new THREE.Color('#5d7a45');
  for (let k = 0; k < n; k++) {
    const a = r() * PI * 2, d = Math.sqrt(r()) * R, sx = Math.cos(a) * d, sz = Math.sin(a) * d, y0 = r() * .1, len = L[0] + r() * (L[1] - L[0]), m = 9;
    for (let j = 0; j < m; j++) { const t = j / (m - 1), rad = .052 * (1 - t * .62); const c = top.clone().lerp(tip, Math.pow(t, .8)).offsetHSL((r() - .5) * .03, 0, (r() - .5) * .06);
      for (let f = 0; f < 1; f++) { const fa = r() * PI * 2; parts.push(colored(blob.clone().scale(rad * 1.25, rad, rad * 1.25).translate(sx + Math.cos(fa) * rad * .7 + Math.sin(t * 3 + k) * .03, y0 - t * len, sz + Math.sin(fa) * rad * .7), c)); } }
  }
  for (let k = 0; k < leaves; k++) { const a = r() * PI * 2; parts.push(colored(blob.clone().scale(.12, .02, .05).rotateY(a).translate(Math.cos(a) * R * .7, .1, Math.sin(a) * R * .7), leaf)); }
  return mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }));
}
export function orchidGeo(seed = 2) { // phalaenopsis sprays: arching stems carrying five-petal white flowers
  const r = rng(seed), parts = [], wh = new THREE.Color('#fbf8f6'), lip = new THREE.Color('#d9739f'), st = new THREE.Color('#4f6b3c'), lf = new THREE.Color('#3f5f34');
  for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2 + r() * .5, dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const P = (t) => new THREE.Vector3(0, .1, 0).addScaledVector(dir, t * .32).setY(.1 + Math.sin(t * PI * .62) * .55);
    for (let i = 0; i < 10; i++) { const p0 = P(i / 10), p1 = P((i + 1) / 10), m = p0.clone().add(p1).multiplyScalar(.5), L = p0.distanceTo(p1); const c = new THREE.CylinderGeometry(.005, .005, L, 4); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize()); c.applyQuaternion(q); c.translate(m.x, m.y, m.z); parts.push(colored(c, st)); }
    for (let j = 0; j < 5; j++) { const t = .5 + j * .11, c = P(Math.min(1, t)).add(new THREE.Vector3(0, -.03, 0)); const face = Math.atan2(dir.x, dir.z) + (r() - .5) * .6;
      for (let q = 0; q < 5; q++) { const pa = q / 5 * PI * 2 + .3; const pet = blob.clone().scale(.042, .026, .006).translate(.034, 0, 0).rotateZ(pa).rotateY(face).translate(c.x, c.y, c.z); parts.push(colored(pet, wh)); }
      parts.push(colored(blob.clone().scale(.016, .016, .012).rotateY(face).translate(c.x, c.y - .006, c.z), lip)); } }
  for (let q = 0; q < 3; q++) { const a = q * 2.1; parts.push(colored(blob.clone().scale(.16, .012, .05).rotateY(a).translate(Math.cos(a) * .1, .04, Math.sin(a) * .1), lf)); }
  return mergeGeometries(parts.map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; }));
}
