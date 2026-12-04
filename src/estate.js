import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
import { mergeStatic } from './batch.js';
import { rng, wisteriaGeo } from './mallkit.js';
import { buildAirTaxi, buildVertiport, ambientFlyers } from './transit.js';
const PI = Math.PI;

/* AROMAKER 香料莊園 v2 — modelled on the reference photographs: a honey-limestone Cotswold manor with gables,
   clustered chimneys, mullioned bay windows and climbing roses; a Victorian glass orangery with a domed lantern;
   a two-tier fountain; gravel walks edged in stone between deep mixed borders (peony, hydrangea, lavender,
   daisies, salvia, foxglove); a pond with a cascade and a timber gazebo; apple trees; patchwork hills beyond. */
export const PLOT_COLS = [-14.5, -11.5, -8.5, -5.5], PLOT_ROWS = [1, 3.6, 6.2, 8.8, 11.4, 14];

export function buildEstate(renderer, goldM) {
  const scene = new THREE.Scene();
  const O = { scene, colliders: [], circles: [], spots: {}, anim: [], plots: [], lamps: [], L: 68, D: 68, H: 30 };
  const M = (o) => new THREE.MeshStandardMaterial(o);
  const add = (g, m, x, y, z, { cast = true, recv = true, ry = 0, rx = 0, rz = 0 } = {}) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = cast; o.receiveShadow = recv; scene.add(o); return o; };
  const box = (x0, x1, z0, z1) => O.colliders.push({ x0, x1, z0, z1, y1: 3 });
  const tmp = new THREE.Object3D();
  const mtx = (x, y, z, ry = 0, s = 1, sy, sz) => { tmp.position.set(x, y, z); tmp.rotation.set(0, ry, 0); tmp.scale.set(s, sy ?? s, sz ?? s); tmp.updateMatrix(); return tmp.matrix.clone(); };
  const inst = (geo, mat, list, { cast = true, tint } = {}) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); if (tint) { const c = new THREE.Color(); list.forEach((m, i) => im.setColorAt(i, c.setHSL(0, 0, 1).offsetHSL(0, 0, -tint * r()))); } im.castShadow = cast; im.receiveShadow = true; scene.add(im); return im; };
  const r = rng(29), rr = (a, b) => a + r() * (b - a);
  // box whose UVs are in world metres / s, so tiling textures keep their scale on any size
  const B = (w, h, d, s = 2) => { const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); const [a, b] = ax > .5 ? [d, h] : ay > .5 ? [w, d] : [w, h]; uv.setXY(i, uv.getX(i) * a / s, uv.getY(i) * b / s); } return g; };
  const scaleUV = (g, su, sv) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; };
  const RB = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cv = (w, h, f) => T.canvas(w, h, f);

  /* =========================================================== textures (all procedural) */
  // honey Cotswold limestone ashlar, 2 m per tile
  const ashlarC = (dark = 0) => cv(512, 512, (g, w, h) => {
    g.fillStyle = '#dcd2bb'; g.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h; row++) { const rh = 52 + Math.floor(r() * 3) * 6; let x = -r() * 120;
      while (x < w) { const bw = 110 + r() * 110, l = 68 + r() * 10 - dark, s = 20 + r() * 12; g.fillStyle = `hsl(${36 + r() * 6},${s}%,${l}%)`; g.fillRect(x + 2, y + 2, bw - 4, rh - 4);
        // tooling marks & weathering
        for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(${r() < .5 ? '90,70,40' : '255,245,220'},${.04 + r() * .06})`; g.fillRect(x + r() * bw, y + r() * rh, 4 + r() * 30, 1 + r() * 3); }
        if (r() < .25) { const gr = g.createLinearGradient(0, y, 0, y + rh); gr.addColorStop(0, 'rgba(70,60,40,.16)'); gr.addColorStop(1, 'rgba(70,60,40,0)'); g.fillStyle = gr; g.fillRect(x + 2, y + 2, bw - 4, rh - 4); }
        x += bw; }
      y += rh; }
    for (let i = 0; i < 6000; i++) { const v = r(); g.fillStyle = `rgba(${v < .5 ? '60,50,35' : '255,250,235'},.10)`; g.fillRect(r() * w, r() * h, 1.5, 1.5); }
    for (let i = 0; i < 18; i++) { const x = r() * w, gr = g.createLinearGradient(x, 0, x + 6, 0); g.fillStyle = 'rgba(80,72,55,.07)'; g.fillRect(x, r() * h * .5, 3 + r() * 8, 60 + r() * 200); }
  });
  const ashC = ashlarC(), ashT = T.tex(ashC), ashB = ashT; // map doubles as bump
  // blue-grey Welsh slate, 2 m per tile
  const slateT = T.tex(cv(512, 512, (g, w, h) => { g.fillStyle = '#2f3338'; g.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h; y += 26, row++) { for (let x = -(row % 2) * 22; x < w; x += 44) { const l = 30 + r() * 14, sat = 6 + r() * 8; g.fillStyle = `hsl(${205 + r() * 20},${sat}%,${l}%)`; g.fillRect(x + 1.5, y + 1, 41, 24); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 1.5, y + 22, 41, 3); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x + 1.5, y + 1, 41, 3);
        if (r() < .05) { g.fillStyle = `rgba(${150 + r() * 60},${150 + r() * 40},90,.35)`; g.beginPath(); g.arc(x + r() * 40, y + r() * 20, 2 + r() * 5, 0, 7); g.fill(); } } }
  }));
  // dense leaves for hedges, topiary and tree crowns
  const leafC = (hue = 95, light = 26) => cv(256, 256, (g, w, h) => { g.fillStyle = `hsl(${hue},38%,${light - 8}%)`; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h, a = r() * PI, l = light - 6 + r() * 22; g.fillStyle = `hsl(${hue - 8 + r() * 22},${34 + r() * 22}%,${l}%)`; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, 2.2 + r() * 2.4, 1.1 + r() * 1.2, 0, 0, 7); g.fill(); g.restore(); }
    for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(10,20,5,.35)'; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 2.5, 0, 7); g.fill(); } });
  const boxLeafT = T.tex(leafC(98, 26), { rep: [1, 1] }), treeLeafT = T.tex(leafC(88, 30)), darkLeafT = T.tex(leafC(110, 20));
  const hedgeM = M({ map: boxLeafT, bumpMap: boxLeafT, bumpScale: 2.5, roughness: .9 });
  const treeM = M({ map: treeLeafT, bumpMap: treeLeafT, bumpScale: 3, roughness: .9 });
  const yewM = M({ map: darkLeafT, bumpMap: darkLeafT, bumpScale: 2.5, roughness: .9 });
  // fine pale gravel
  const gravelT = T.tex(cv(512, 512, (g, w, h) => { g.fillStyle = '#d6c8ad'; g.fillRect(0, 0, w, h); for (let i = 0; i < 14000; i++) { const v = 175 + r() * 70; g.fillStyle = `rgb(${v},${v - 8 - r() * 8},${v - 26 - r() * 12})`; g.beginPath(); g.arc(r() * w, r() * h, .7 + r() * 1.8, 0, 7); g.fill(); } for (let i = 0; i < 2500; i++) { g.fillStyle = 'rgba(70,60,45,.25)'; g.fillRect(r() * w, r() * h, 1.2, 1.2); } }), { rep: [1, 1] });
  // mown grass with fine blades
  const grassT = T.tex(cv(512, 512, (g, w, h) => { g.fillStyle = '#5f8a3a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const v = r(); g.strokeStyle = `hsla(${84 + r() * 18},${40 + r() * 20}%,${24 + v * 26}%,.55)`; g.lineWidth = .9; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 3, y - 3 - r() * 5); g.stroke(); } for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(${r() < .5 ? '40,60,20' : '170,190,90'},.06)`; g.beginPath(); g.arc(r() * w, r() * h, 10 + r() * 30, 0, 7); g.fill(); } }), { rep: [40, 40] });
  // mullioned window: cream stone mullion + transom, leaded panes, warm interior
  const winPaint = (emis) => (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); if (emis) { gr.addColorStop(0, '#1a1108'); gr.addColorStop(.6, '#8a5a22'); gr.addColorStop(1, '#e3a654'); } else { gr.addColorStop(0, '#6f8796'); gr.addColorStop(.35, '#3a3a36'); gr.addColorStop(1, '#5a4226'); }
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (!emis) { g.fillStyle = 'rgba(210,230,240,.35)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * .55, 0); g.lineTo(0, h * .5); g.fill(); }
    // curtains
    g.fillStyle = emis ? '#2a1408' : '#6b2f2a'; g.fillRect(4, 10, w * .14, h - 14); g.fillRect(w - 4 - w * .14, 10, w * .14, h - 14);
    g.strokeStyle = emis ? '#000' : 'rgba(30,28,24,.8)'; g.lineWidth = 1.6; for (let x = 0; x < w; x += w / 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += w / 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = emis ? '#000' : '#e4d7b8'; g.fillRect(w / 2 - 7, 0, 14, h); g.fillRect(0, h * .36 - 6, w, 12); g.lineWidth = 10; g.strokeStyle = g.fillStyle; g.strokeRect(0, 0, w, h);
  };
  const winT = T.tex(cv(128, 256, winPaint(0))), winE = T.tex(cv(128, 256, winPaint(1)));
  const winM = M({ map: winT, emissive: 0xffffff, emissiveMap: winE, emissiveIntensity: .55, roughness: .15, metalness: .2 });
  const doorT = T.tex(cv(128, 256, (g, w, h) => { g.fillStyle = '#3b2616'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += w / 5) { g.fillStyle = `hsl(25,${35 + r() * 10}%,${15 + r() * 6}%)`; g.fillRect(x + 1, 0, w / 5 - 2, h); } g.fillStyle = '#1b1108'; for (const y of [h * .2, h * .55, h * .85]) g.fillRect(0, y, w, 7); g.fillStyle = '#c9a25a'; g.beginPath(); g.arc(w * .78, h * .55, 5, 0, 7); g.fill(); }));
  const doorM = M({ map: doorT, roughness: .55 });

  /* plant cards: crossed, double-faced quads with alpha-tested hand-drawn plants (upward normals = soft, even lighting) */
  const card = (draw, W = 256, H = 256) => { const c = cv(W, H, (g, w, h) => { g.clearRect(0, 0, w, h); draw(g, w, h); }); return T.tex(c, { rep: [1, 1] }); };
  const cardGeo = (w, h, n = 3) => { const parts = []; for (let k = 0; k < n; k++) for (const f of [0, PI]) parts.push(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY(k * PI / n + f)); const g = mergeGeometries(parts), nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0); return g; };
  const cardMat = (map, rough = .85) => { const m = M({ map, alphaTest: .5, roughness: rough }); m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .5 }); return m; };
  const instCards = (geo, mat, list, cast = true) => { const im = inst(geo, mat, list, { cast, tint: .18 }); if (im) im.userData.noAO = true; if (im && cast) im.customDepthMaterial = mat.userData.depth; return im; };
  // drawing helpers
  const stem = (g, x0, y0, x1, y1, col, lw = 1.6) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (r() - .5) * 20, (y0 + y1) / 2, x1, y1); g.stroke(); };
  const leaf = (g, x, y, a, L, Wd, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * .5, -Wd, L, 0); g.quadraticCurveTo(L * .5, Wd, 0, 0); g.fill(); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = .8; g.beginPath(); g.moveTo(0, 0); g.lineTo(L * .9, 0); g.stroke(); g.restore(); };
  const foliage = (g, w, h, n, top, hue = 100, sz = 1) => { const k = w / 256; n = Math.round(n * k * k * (k > 1 ? 1.4 : 1)); sz *= k > 1 ? 1.5 : 1; for (let i = 0; i < n; i++) { const x = w * .5 + (r() - .5) * w * .85, y = h - r() * (h - top); leaf(g, x, y, -PI / 2 + (r() - .5) * 2.6, (16 + r() * 18) * sz, (6 + r() * 5) * sz, `hsl(${hue - 10 + r() * 25},${35 + r() * 25}%,${18 + r() * 20}%)`); } };
  const lavDraw = (hue = 266) => (g, w, h) => { foliage(g, w, h, 40, h * .72, 110, .6); for (let i = 0; i < 46; i++) { const x0 = w / 2 + (r() - .5) * 40, x1 = w / 2 + (r() - .5) * w * .9, y1 = h * (.06 + r() * .3); stem(g, x0, h, x1, y1 + 40, '#7d8f62', 1.4); for (let k = 0; k < 12; k++) { const t = k / 12; g.fillStyle = `hsl(${hue + r() * 14},${40 + r() * 20}%,${42 + r() * 20 + t * 8}%)`; g.beginPath(); g.ellipse(x1 + (r() - .5) * 4, y1 + t * 42, 3.2 - t, 4, 0, 0, 7); g.fill(); } } };
  const daisyDraw = (g, w, h) => { foliage(g, w, h, 60, h * .55, 100, .7); for (let i = 0; i < 26; i++) { const x1 = w / 2 + (r() - .5) * w * .9, y1 = h * (.12 + r() * .4); stem(g, w / 2 + (r() - .5) * 50, h, x1, y1, '#5d7d3a', 1.3); const R = 6 + r() * 4; for (let p = 0; p < 13; p++) { const a = p / 13 * PI * 2; g.fillStyle = `hsl(50,30%,${93 + r() * 6}%)`; g.save(); g.translate(x1, y1); g.rotate(a); g.beginPath(); g.ellipse(R * .6, 0, R * .6, 1.9, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#e9b72a'; g.beginPath(); g.arc(x1, y1, R * .32, 0, 7); g.fill(); } };
  const peonyDraw = (hue, sat, lit) => (g, w, h) => { foliage(g, w, h, 90, h * .32, 115, 1.3); for (let i = 0; i < 6; i++) { const x = w * (.18 + r() * .64), y = h * (.18 + r() * .38), R = 20 + r() * 12; for (let L = 0; L < 5; L++) { const n = 11 - L, rad = R * (1 - L * .17); for (let p = 0; p < n; p++) { const a = p / n * PI * 2 + L; g.fillStyle = `hsl(${hue + r() * 8},${sat}%,${lit - 8 + L * 5 + r() * 6}%)`; g.save(); g.translate(x + Math.cos(a) * rad * .45, y + Math.sin(a) * rad * .35); g.rotate(a); g.beginPath(); g.ellipse(0, 0, rad * .5, rad * .36, 0, 0, 7); g.fill(); g.restore(); } } g.fillStyle = `hsla(${hue},${sat}%,${lit + 18}%,.9)`; g.beginPath(); g.arc(x, y - 2, R * .22, 0, 7); g.fill(); } };
  const hydDraw = (hue, sat, lit) => (g, w, h) => { foliage(g, w, h, 70, h * .4, 110, 1.4); for (let i = 0; i < 6; i++) { const x = w * (.18 + r() * .64), y = h * (.2 + r() * .35), R = 24 + r() * 8; for (let f = 0; f < 120; f++) { const a = r() * PI * 2, d = Math.sqrt(r()) * R; const fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d * .85; const l = lit - 10 + (1 - d / R) * 12 + r() * 8 - (fy - y) * .15; g.fillStyle = `hsl(${hue + (r() - .5) * 26},${sat}%,${l}%)`; for (let q = 0; q < 4; q++) { g.beginPath(); g.arc(fx + Math.cos(q * 1.57) * 2, fy + Math.sin(q * 1.57) * 2, 1.9, 0, 7); g.fill(); } } } };
  const coneDraw = (g, w, h) => { foliage(g, w, h, 40, h * .6, 100, .8); for (let i = 0; i < 16; i++) { const x1 = w / 2 + (r() - .5) * w * .85, y1 = h * (.1 + r() * .35); stem(g, w / 2 + (r() - .5) * 40, h, x1, y1, '#4f6a32', 1.6); for (let p = 0; p < 12; p++) { const a = PI * .15 + p / 12 * PI * .7; g.fillStyle = `hsl(${325 + r() * 15},55%,${62 + r() * 10}%)`; g.save(); g.translate(x1, y1); g.rotate(a); g.beginPath(); g.ellipse(9, 0, 9, 2.4, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#9a4a1c'; g.beginPath(); g.ellipse(x1, y1 - 2, 5, 6, 0, 0, 7); g.fill(); } };
  const spikeDraw = (hue, sat, lit, tall) => (g, w, h) => { foliage(g, w, h, 40, h * .7, 105, .8); const n = tall ? 6 : 30; for (let i = 0; i < n; i++) { const x1 = w / 2 + (r() - .5) * w * (tall ? .6 : .9), y1 = h * (tall ? .03 + r() * .15 : .2 + r() * .3); stem(g, w / 2 + (r() - .5) * 40, h, x1, y1 + 20, '#526b36', tall ? 2.4 : 1.2); const L = tall ? 120 : 60, nb = tall ? 16 : 14; for (let k = 0; k < nb; k++) { const t = k / nb, y = y1 + t * L; g.fillStyle = `hsl(${hue + r() * 10},${sat}%,${lit + t * 10 + r() * 6}%)`; g.beginPath(); g.ellipse(x1 + (tall ? 5 : (r() - .5) * 4), y, tall ? 6.5 - t * 2 : 2.6, tall ? 5 : 3.5, 0, 0, 7); g.fill(); if (tall) { g.fillStyle = 'rgba(80,20,60,.5)'; g.beginPath(); g.arc(x1 + 7, y + 1, 1.5, 0, 7); g.fill(); } } } };
  const roseDraw = (hue, sat, lit, n = 14) => (g, w, h) => { foliage(g, w, h, 110, h * .15, 112, 1); const k = w / 256; for (let i = 0; i < n; i++) { const x = w * (.1 + r() * .8), y = h * (.1 + r() * .75), R = (7 + r() * 6) * (k > 1 ? 1.3 : 1); for (let L = 0; L < 4; L++) { g.fillStyle = `hsl(${hue + r() * 8},${sat}%,${lit - 6 + L * 6}%)`; g.beginPath(); g.arc(x + (r() - .5) * 2, y + (r() - .5) * 2, R * (1 - L * .22), 0, 7); g.fill(); g.strokeStyle = `hsla(${hue},${sat}%,${lit - 20}%,.5)`; g.lineWidth = .8; g.beginPath(); g.arc(x, y, R * (1 - L * .22) * .8, r() * 3, r() * 3 + 3.5); g.stroke(); } } };
  const ramblerDraw = (g, w, h) => { foliage(g, w, h, 160, 0, 108, .9); for (let c = 0; c < 26; c++) { const cx = r() * w, cy = r() * h; for (let i = 0; i < 9; i++) { const x = cx + (r() - .5) * 40, y = cy + (r() - .5) * 30; for (let p = 0; p < 5; p++) { const a = p / 5 * PI * 2; g.fillStyle = `hsl(48,${15 + r() * 20}%,${90 + r() * 9}%)`; g.beginPath(); g.arc(x + Math.cos(a) * 4.5, y + Math.sin(a) * 4.5, 4.6, 0, 7); g.fill(); } g.fillStyle = '#e8c74a'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } } };
  const wisDraw = (g, w, h) => { foliage(g, w, h, 70, 0, 95, .9); for (let i = 0; i < 22; i++) { const x = r() * w, y = r() * h * .45, L = 50 + r() * 70; for (let k = 0; k < 26; k++) { const t = k / 26; g.fillStyle = `hsl(${268 + r() * 10},${40 + r() * 15}%,${52 + t * 20 + r() * 8}%)`; g.beginPath(); g.ellipse(x + (r() - .5) * 9 * (1 - t), y + t * L, 3.6 * (1 - t * .5), 3, 0, 0, 7); g.fill(); } } };
  const grassDraw = (g, w, h) => { for (let i = 0; i < 160; i++) { const x0 = w / 2 + (r() - .5) * 80, x1 = x0 + (r() - .5) * 120, y1 = h * (.1 + r() * .6); g.strokeStyle = `hsl(${70 + r() * 30},${30 + r() * 20}%,${30 + r() * 25}%)`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x0, h); g.quadraticCurveTo(x0, (h + y1) / 2, x1, y1); g.stroke(); } };

  const C = {
    lav: cardMat(card(lavDraw())), daisy: cardMat(card(daisyDraw)), peony: cardMat(card(peonyDraw(338, 62, 72))), peonyW: cardMat(card(peonyDraw(30, 40, 86))),
    hydB: cardMat(card(hydDraw(222, 55, 66))), hydW: cardMat(card(hydDraw(80, 18, 88))), cone: cardMat(card(coneDraw)), salvia: cardMat(card(spikeDraw(255, 50, 42, false))),
    fox: cardMat(card(spikeDraw(318, 45, 60, true))), rose: cardMat(card(roseDraw(345, 55, 74))), roseB: cardMat(card(roseDraw(18, 60, 80))), grass: cardMat(card(grassDraw)),
  };
  const climbRose = cardMat(card(roseDraw(338, 52, 70, 40), 512, 512)), climbWhite = cardMat(card(ramblerDraw, 512, 512)), climbWis = cardMat(card(wisDraw, 512, 512));
  const G1 = cardGeo(1, 1), G2 = cardGeo(1, 1, 2);
  const plants = {}; const plant = (k, x, z, s = 1, h) => (plants[k] = plants[k] || []).push(mtx(x, 0, z, r() * PI, s * rr(.85, 1.15), (h || s) * rr(.85, 1.15)));
  const flush = () => { for (const k in plants) if (k !== 'tuft') instCards(k === 'fox' ? G2 : G1, C[k], plants[k], k !== 'grass'); };
  const flushTufts = () => { if (plants.tuft) instCards(G1, C.tuft, plants.tuft, false); };
  // a flat climber patch hung on a wall: (x, y, z) centre, facing angle ry
  const climbers = []; const climb = (mat, x, y, z, w, h, ry = 0) => climbers.push([mat, x, y, z, w, h, ry]);

  /* =========================================================== sky with drifting clouds, light, environment */
  const SUN = new THREE.Vector3(-.55, .42, .72).normalize();
  const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: { value: 0 }, uSun: { value: SUN }, uGround: { value: 0 }, uCover: { value: .25 }, uOver: { value: 0 }, uDark: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; uniform float uT, uGround, uCover, uOver, uDark, uFlash; uniform vec3 uSun;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * n2(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
      void main(){ float h = vP.y; vec3 zen = vec3(.24, .46, .82), mid = vec3(.48, .68, .92), hor = vec3(.90, .90, .86);
        vec3 c = mix(hor, mid, smoothstep(.0, .22, h)); c = mix(c, zen, smoothstep(.22, .8, h));
        float sd = max(0., dot(vP, uSun)); c += vec3(1., .86, .62) * (pow(sd, 8.) * .25 + pow(sd, 900.) * 6.) * (1. - uOver);
        vec3 ov = vec3(.66, .7, .74) * (1. - .5 * uDark); c = mix(c, ov, uOver);
        if (h > .02) { vec2 uv = vP.xz / (h + .12) * 1.4 + vec2(uT * .006, uT * .002); float cl = smoothstep(.66 - uCover * .5, .84 - uCover * .34, fbm(uv)); float sh = fbm(uv + uSun.xz * .08);
          vec3 cc = mix(vec3(1., .98, .95), vec3(.68, .72, .8), smoothstep(.45, .8, sh)) + vec3(1., .85, .6) * pow(sd, 6.) * .4 * (1. - uOver); cc = mix(cc, vec3(.52, .55, .6) * (1. - .55 * uDark) * (.8 + .3 * sh), uOver); c = mix(c, cc, cl * smoothstep(.02, .14, h) * .95); }
        c += vec3(.75, .8, 1.) * uFlash;
        if (uGround > .5 && h < 0.) c = mix(vec3(.42, .5, .32), c, smoothstep(-.12, 0., h));
        gl_FragColor = vec4(c, 1.); }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 40, 20), skyM); sky.userData.dyn = true; scene.add(sky);
  O.anim.push((t) => { skyM.uniforms.uT.value = t; });
  scene.fog = new THREE.Fog(0xdde4e4, 70, 330);
  const hemi = new THREE.HemisphereLight(0xd8e6ff, 0x6a7448, .55); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe7c4, 2.5); sun.position.copy(SUN).multiplyScalar(60); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 160 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target); O.sun = sun;
  const envSky = skyM.clone(); envSky.uniforms.uGround.value = 1; const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), envSky)); let pmrem = null, envRT = null;
  const regenEnv = () => { try { pmrem = pmrem || new THREE.PMREMGenerator(renderer); for (const k of ['uCover', 'uOver', 'uDark']) envSky.uniforms[k].value = skyM.uniforms[k].value; const old = envRT; envRT = pmrem.fromScene(envScene, .03); scene.environment = envRT.texture; if (old) old.dispose(); } catch (e) { } };
  regenEnv(); scene.environmentIntensity = .55;

  /* =========================================================== ground: lawns with mowing stripes, gravel walks, patchwork hills */
  { const g = new THREE.PlaneGeometry(84, 84, 84, 84).rotateX(-PI / 2), p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); let v = .9 + Math.sin(x * .21 + z * .13) * .04 + Math.sin(x * .05 - z * .08) * .05 + (r() - .5) * .04;
      if (Math.abs(x) < 18 && z > -17.5 && z < -3) v *= Math.floor((x + 40) / 2.4) % 2 ? 1.1 : .93; // formal lawn stripes before the house
      col.push(v, v * (1.0 + (r() - .5) * .03), v * .96); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    O.groundM = M({ map: grassT, vertexColors: true, roughness: .95 }); add(g, O.groundM, 0, 0, 0, { cast: false }); }
  const gravel = M({ map: gravelT, roughness: 1 });
  const walk = (x, z, w, d) => { add(scaleUV(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), w / 3, d / 3), gravel, x, .014, z, { cast: false }); };
  walk(0, 8.5, 3.4, 49); walk(-1, 17.4, 38, 2.4); walk(-17, 7.5, 2.2, 20); walk(10, -4.6, 18, 2.2);
  walk(0, -18.2, 27, 4.4); // terrace walk before the house
  { const g = new THREE.CircleGeometry(6.2, 48).rotateX(-PI / 2); scaleUV(g, 4, 4); add(g, gravel, 0, .015, -11, { cast: false }); } // fountain court
  // stone kerbs along the main walk
  { const ks = []; const kerb = (x, z0, z1) => ks.push(mtx(x, .04, (z0 + z1) / 2, 0, 1, 1, z1 - z0)); for (const s of [-1, 1]) { kerb(s * 1.76, 18.7, 33); kerb(s * 1.76, -3.3, 16.1); }
    inst(RB(.16, .1, 1), M({ map: ashT, roughness: .9 }), ks, { cast: false }); }
  // hills
  const hy = (x, z) => THREE.MathUtils.smoothstep(Math.hypot(x, z), 40, 78) * (7 + Math.sin(x * .028) * 6 + Math.cos(z * .022 + 1) * 7 + Math.sin((x + z) * .06) * 2) - .25;
  { const fields = cv(1024, 1024, (g, w, h) => { g.fillStyle = '#6a8448'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 520; i++) { const x = r() * w, y = r() * h, fw = 30 + r() * 80, fh = 24 + r() * 60, k = r(); g.save(); g.translate(x, y); g.rotate((r() - .5) * .6);
        g.fillStyle = k < .7 ? `hsl(${86 + r() * 22},${24 + r() * 14}%,${34 + r() * 12}%)` : k < .84 ? `hsl(${50 + r() * 8},${26 + r() * 12}%,${54 + r() * 8}%)` : `hsl(${72 + r() * 10},${20 + r() * 10}%,${42 + r() * 8}%)`; g.fillRect(-fw / 2, -fh / 2, fw, fh);
        g.strokeStyle = `rgba(${r() < .5 ? '20,35,10' : '230,225,170'},.12)`; g.lineWidth = 1; for (let k = -fw / 2; k < fw / 2; k += 3) { g.beginPath(); g.moveTo(k, -fh / 2); g.lineTo(k, fh / 2); g.stroke(); } g.strokeStyle = 'rgba(38,58,26,.85)'; g.lineWidth = 3 + r() * 2; g.strokeRect(-fw / 2, -fh / 2, fw, fh); g.restore(); }
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < .5 ? '30,45,20' : '200,210,150'},.08)`; g.fillRect(r() * w, r() * h, 2, 2); } });
    const g = new THREE.PlaneGeometry(460, 460, 110, 110).rotateX(-PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, hy(p.getX(i), p.getZ(i)));
    g.computeVertexNormals(); const hm = add(g, M({ map: T.tex(fields, { rep: [1, 1] }), roughness: 1 }), 0, 0, 0, { cast: false }); hm.position.y = -.02;
    // copses and hedgerow oaks on the hills
    const cp = [], tk = []; for (let i = 0; i < 260; i++) { const a = r() * PI * 2, d = 50 + r() * 150, x = Math.cos(a) * d, z = Math.sin(a) * d; const s = 1.4 + r() * 2.6; for (let k = 0; k < 3; k++) { const ox = rr(-1.2, 1.2) * s, oz = rr(-1.2, 1.2) * s, ss = s * rr(.6, 1); cp.push(mtx(x + ox, hy(x + ox, z + oz) + ss * .45, z + oz, r() * PI, ss, ss * rr(.6, .85))); } }
    inst(new THREE.IcosahedronGeometry(1, 2), M({ map: treeLeafT, color: 0xb4c49a, roughness: 1 }), cp, { cast: false, tint: .2 });
    // a village church tower and spire on the far hill
    const cx = 72, cz = -120, cy = hy(cx, cz); const chM = M({ map: ashT, color: 0xd8ccb0, roughness: .95 });
    add(B(4, 11, 4), chM, cx, cy + 5.5, cz, { cast: false }); add(new THREE.ConeGeometry(2.4, 8, 4), M({ color: 0x5e6168, roughness: .8 }), cx, cy + 15, cz, { cast: false, ry: PI / 4 }); add(B(9, 6, 5), chM, cx - 6, cy + 3, cz, { cast: false });
    for (let i = 0; i < 7; i++) { const x = cx - 18 + r() * 34, z = cz + 10 + r() * 14, y = hy(x, z); add(B(4 + r() * 3, 3, 3), chM, x, y + 1.5, z, { cast: false }); add(new THREE.ConeGeometry(3.4, 2, 4).rotateY(PI / 4).scale(1.2, 1, .8), M({ color: 0x6a6460, roughness: .9 }), x, y + 4, z, { cast: false }); }
    // grazing sheep
    const sheep = []; for (let i = 0; i < 16; i++) { const a = -PI * .2 + r() * PI * .9, d = 52 + r() * 40, x = Math.cos(a) * d, z = Math.sin(a) * d; sheep.push(mtx(x, hy(x, z) + .5, z, r() * PI, 1)); }
    inst(new THREE.IcosahedronGeometry(.6, 2).scale(1.35, .85, .85), M({ color: 0xf1ece0, roughness: 1 }), sheep, { cast: false }); }

  /* =========================================================== dry-stone boundary walls & gate */
  const rubbleT = T.tex(cv(512, 256, (g, w, h) => { g.fillStyle = '#7f6f55'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8 + r() * 4) for (let x = -r() * 20; x < w; x += 10 + r() * 22) { const v = 140 + r() * 80; g.fillStyle = `rgb(${v + 10},${v + 2},${v - 22})`; g.beginPath(); g.ellipse(x, y + 4, 5 + r() * 12, 2.4 + r() * 1.8, (r() - .5) * .2, 0, 7); g.fill(); g.fillStyle = 'rgba(80,90,40,.25)'; if (r() < .2) { g.beginPath(); g.arc(x, y + 4, 3 + r() * 4, 0, 7); g.fill(); } } }), { rep: [1, 1] });
  const rockT = T.tex(cv(256, 256, (g, w, h) => { g.fillStyle = '#a69c88'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { const v = 110 + r() * 110; g.fillStyle = `rgba(${v + 8},${v + 2},${v - 14},.5)`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); } for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() < .5 ? '90,105,60' : '60,55,45'},.25)`; g.beginPath(); g.arc(r() * w, r() * h, 4 + r() * 12, 0, 7); g.fill(); } }), { rep: [1, 1] });
  const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + Math.sin(v.x * 3.3 + v.z * 1.7) * .1 + Math.sin(v.y * 4.1 - v.x * 2.3) * .07; v.multiplyScalar(n); v.y *= v.y < 0 ? .5 : 1; p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; })();
  const rubble = M({ map: rubbleT, bumpMap: rubbleT, bumpScale: 3, roughness: .95 }), stone = M({ map: ashT, bumpMap: ashB, bumpScale: 1.2, roughness: .9 });
  const wall = (x0, z0, x1, z1, h = 1.1) => { const L = Math.hypot(x1 - x0, z1 - z0), ry = -Math.atan2(z1 - z0, x1 - x0); add(scaleUV(B(L, h, .6, 1), .5, .5), rubble, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, { ry });
    add(B(L, .16, .72), stone, (x0 + x1) / 2, h + .08, (z0 + z1) / 2, { ry, cast: false }); };
  wall(-34, -34, 34, -34); wall(-34, -34, -34, 34); wall(34, -34, 34, 34); wall(-34, 34, -2.6, 34); wall(2.6, 34, 34, 34);
  for (const s of [-1, 1]) { add(B(.8, 2.6, .8), stone, s * 2.6, 1.3, 34); add(new THREE.SphereGeometry(.34, 20, 14), stone, s * 2.6, 2.95, 34); }
  // wrought-iron gates swung open
  { const iron = M({ color: 0x1c1d1f, roughness: .45, metalness: .7 }); for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * 2.2, 0, 34); g.rotation.y = s * 1.25; scene.add(g); for (let i = 0; i <= 10; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1.9 + Math.sin(i / 10 * PI) * .3, 5), iron); b.position.set(-s * (i * .2), .95 + Math.sin(i / 10 * PI) * .15, 0); g.add(b); } for (const y of [.25, 1.6]) { const b = new THREE.Mesh(RB(2.1, .05, .05), iron); b.position.set(-s * 1.0, y, 0); g.add(b); } } }
  add(RB(5.6, .6, .1), M({ map: T.tex(T.sign('AROMAKER ESTATE · COTSWOLDS', { bg: '#23331f', fg: '#e8d3a0', font: '600 92px "Cormorant Garamond", serif' })), roughness: .6 }), 0, 3.35, 34.15, { cast: false });
  add(RB(5.8, .08, .14), M({ color: 0x1c1d1f, metalness: .7, roughness: .4 }), 0, 3.02, 34.15, { cast: false });
  O.spots.exit = new THREE.Vector3(0, 0, 31.6); O.spawn = new THREE.Vector3(0, 0, 29.4);
  // AROMAKER SKYWAY vertiport inside the gate, with the air taxi waiting
  { const port = buildVertiport(); port.position.set(9.2, 0, 30.8); port.scale.setScalar(.85); port.rotation.y = PI; scene.add(port); O.port = port;
    const taxi = buildAirTaxi(); taxi.position.set(9.2, .2, 30.8); taxi.rotation.y = -PI / 2; scene.add(taxi); O.taxi = taxi; O.taxiHome = taxi.position.clone(); O.taxiRot = taxi.rotation.y;
    O.circles.push({ x: 9.2, z: 30.8, r: 2.9 }); O.spots.exit = new THREE.Vector3(5.6, 0, 30.2); O.skyBusy = 0;
    const flyers = ambientFlyers(scene, 3, 80, 48);
    O.anim.push((t, dt) => { if (!O.taxiFlying) taxi.userData.taxi.update(t, dt || .016, 0); port.userData.port.update(t, O.skyBusy > 0); flyers(t, dt || .016, (O.rainAmt || 0) < .5 && (scene.fog.far > 80)); }); }

  /* =========================================================== player garden: 24 weathered-oak raised beds */
  const oakT = T.tex(cv(256, 64, (g, w, h) => { g.fillStyle = '#8b7a64'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${r() < .5 ? '60,48,36' : '190,175,150'},.35)`; g.lineWidth = .8; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (r() - .5) * 4, w * .7, y + (r() - .5) * 4, w, y); g.stroke(); } }), { rep: [1, 1] });
  const woodM = M({ map: oakT, roughness: .9 }), soilT = T.tex(cv(128, 128, (g, w, h) => { g.fillStyle = '#3e2b1d'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1800; i++) { const v = 30 + r() * 50; g.fillStyle = `rgb(${v + 12},${v},${v - 8})`; g.fillRect(r() * w, r() * h, 1.5, 1.5); } }), { rep: [2, 1] }), soilM = M({ map: soilT, roughness: 1 });
  const frame = mergeGeometries([RB(2.3, .36, .14).translate(0, .18, .62), RB(2.3, .36, .14).translate(0, .18, -.62), RB(.14, .36, 1.36).translate(1.12, .18, 0), RB(.14, .36, 1.36).translate(-1.12, .18, 0), RB(.16, .42, .16).translate(1.12, .21, .62), RB(.16, .42, .16).translate(-1.12, .21, .62), RB(.16, .42, .16).translate(1.12, .21, -.62), RB(.16, .42, .16).translate(-1.12, .21, -.62)]);
  const frames = [], soils = [];
  PLOT_ROWS.forEach((z, ri) => PLOT_COLS.forEach((x, ci) => { const i = ri * PLOT_COLS.length + ci; frames.push(mtx(x, 0, z)); soils.push(mtx(x, .3, z)); box(x - 1.18, x + 1.18, z - .68, z + .68);
    const g = new THREE.Group(); g.position.set(x, .32, z); g.userData.dyn = true; scene.add(g); O.plots.push({ i, x, z, g, key: '' }); }));
  inst(frame, woodM, frames); inst(RB(2.12, .06, 1.12), soilM, soils, { cast: false });
  const tags = O.plots.map(p => mtx(p.x - 1.3, .48, p.z, PI / 2)); inst(RB(.36, .24, .03), M({ color: 0x2c2c30, roughness: .6 }), tags, { cast: false });
  // gravel between the beds
  walk(-10, 7.5, 12.4, 15.6);
  O.spots.garden = new THREE.Vector3(-10, 0, 7.5);

  /* plant visuals by kind & stage */
  const leafM = M({ color: 0x4f7a3a, roughness: .85 }), stemM = M({ color: 0x5c7a3c, roughness: .9 }), bushM = M({ map: treeLeafT, bumpMap: treeLeafT, bumpScale: 2, roughness: .85 });
  const moundG = new THREE.SphereGeometry(.13, 8, 6, 0, PI * 2, 0, PI / 2), sproutG = new THREE.ConeGeometry(.07, .22, 5), bushG = new THREE.IcosahedronGeometry(.24, 2), blobG = new THREE.IcosahedronGeometry(.07, 1), spikeG = new THREE.ConeGeometry(.04, .5, 4);
  const wisG = wisteriaGeo(7, { n: 5, R: .16, L: [.18, .32], leaves: 3 }).rotateX(PI).translate(0, .05, 0), wisM = M({ vertexColors: true, roughness: .8 });
  const cloverT = T.tex(cv(128, 128, (g, w, h) => { g.fillStyle = '#4c6e2e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `hsl(${88 + r() * 25},${35 + r() * 20}%,${26 + r() * 22}%)`; g.beginPath(); g.arc(r() * w, r() * h, 1.5 + r() * 2.2, 0, 7); g.fill(); } for (let i = 0; i < 40; i++) { g.fillStyle = r() < .5 ? '#f4f0e6' : '#e8a8c4'; g.beginPath(); g.arc(r() * w, r() * h, 1.6, 0, 7); g.fill(); } }), { rep: [2, 1] }), cloverM = M({ map: cloverT, roughness: .9 });
  const brassM = M({ color: 0xc9a25a, metalness: .9, roughness: .3 }), lockG = mergeGeometries([RB(.14, .12, .05).translate(0, .3, 0), new THREE.TorusGeometry(.045, .012, 6, 12, PI).translate(0, .36, 0)]);
  const coverT = T.tex(cv(128, 128, (g, w, h) => { g.fillStyle = '#a8946e'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,70,40,.5)'; for (let i = 0; i < w; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } }), { rep: [3, 2] }), coverM = M({ map: coverT, roughness: 1 });
  const flowerM = {}; const fm = (hex, glow) => { const k = hex + (glow ? 'g' : ''); return flowerM[k] || (flowerM[k] = M({ color: hex, roughness: .6, emissive: glow ? hex : 0x000000, emissiveIntensity: glow ? .3 : 0 })); };
  const SPOTS6 = [[-.7, -.3], [0, -.3], [.7, -.3], [-.7, .3], [0, .3], [.7, .3]];
  O.setPlot = (i, st) => {
    const P = O.plots[i]; const key = st ? `${st.lock ? 'L' : ''}${st.kind || ''}${st.stage ?? ''}${st.ready ? 'r' : ''}` : ''; if (P.key === key) return; P.key = key;
    while (P.g.children.length) P.g.remove(P.g.children[0]);
    if (!st) return;
    if (st.lock) { const cm = new THREE.Mesh(RB(2.08, .06, 1.08), cloverM); cm.position.y = .03; P.g.add(cm);
      for (let k = 0; k < 9; k++) { const sx = -.85 + (k % 5) * .42 + ((i * 7 + k) % 3) * .05, sz = k < 5 ? -.25 : .25; const mat = k % 3 === 1 ? C.daisy : C.tuft; const q = new THREE.Mesh(G1, mat); q.position.set(sx, .02, sz); q.rotation.y = (i * 13 + k * 7) % 6; const sc = mat === C.daisy ? .42 : .5; q.scale.set(sc, sc * .7, sc); P.g.add(q); }
      const lk = new THREE.Mesh(lockG, brassM); lk.position.set(0, .02, .69); P.g.add(lk); return; }
    const col = new THREE.Color(st.color || '#ffffff').getHex();
    for (const [sx, sz] of SPOTS6) {
      const q = new THREE.Group(); q.position.set(sx, 0, sz); q.rotation.y = (sx * 7 + sz * 13) % PI; P.g.add(q);
      if (st.stage === 0) { q.add(new THREE.Mesh(moundG, soilM)); continue; }
      if (st.stage === 1) { for (const a of [0, 2.1, 4.2]) { const s = new THREE.Mesh(sproutG, leafM); s.position.set(Math.cos(a) * .05, .1, Math.sin(a) * .05); s.rotation.z = Math.cos(a) * .3; q.add(s); } continue; }
      const sc = st.stage === 2 ? .7 : 1;
      if (st.kind === 'orris') { for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(spikeG, leafM); s.position.set((k - 2) * .04, .25 * sc, 0); s.rotation.z = (k - 2) * .15; s.scale.setScalar(sc); q.add(s); } }
      else if (st.kind === 'wisteria') { const t = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .7, 4), stemM); t.position.y = .35; q.add(t); const b = new THREE.Mesh(bushG, bushM); b.scale.set(.7, .35, .7); b.position.y = .7; q.add(b); }
      else { const b = new THREE.Mesh(bushG, bushM); b.castShadow = true; b.scale.set(sc, sc * (st.tree ? 1.2 : .9), sc); b.position.y = .22 * sc + (st.tree ? .25 : 0); q.add(b); if (st.tree) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.03, .04, .35, 5), M({ color: 0x5a4030 })); t.position.y = .17; q.add(t); } }
      if (st.stage >= 3) {
        if (st.kind === 'wisteria') { const w = new THREE.Mesh(wisG, wisM); w.position.y = .62; w.scale.setScalar(st.ready ? 1.1 : .8); q.add(w); }
        else { const n = st.ready ? 7 : 4; for (let k = 0; k < n; k++) { const a = k / n * PI * 2 + sx, rr2 = .16; const f = new THREE.Mesh(blobG, fm(col, st.ready)); f.position.set(Math.cos(a) * rr2, (st.kind === 'orris' ? .48 : st.tree ? .6 : .36) + (k % 2) * .06, Math.sin(a) * rr2); q.add(f); } }
      } else if (st.stage === 2 && st.kind !== 'orris') { for (let k = 0; k < 3; k++) { const f = new THREE.Mesh(blobG, fm(0x7a9a5a, false)); f.scale.setScalar(.6); f.position.set(Math.cos(k * 2) * .14, .3, Math.sin(k * 2) * .14); q.add(f); } }
    }
    if (st.ready) { const glow = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.25, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: .5, depthWrite: false })); glow.scale.set(1.05, 1, .6); glow.position.y = .02; P.g.add(glow); }
  };

  /* =========================================================== deep mixed borders along the main walk */
  const MIX = ['peony', 'peony', 'hydB', 'hydW', 'daisy', 'daisy', 'lav', 'salvia', 'cone', 'fox', 'rose', 'peonyW', 'roseB'];
  const border = (x0, x1, z0, z1, dens = 2.2, kinds = MIX) => { const n = Math.round(Math.abs((x1 - x0) * (z1 - z0)) * dens); for (let i = 0; i < n; i++) { const x = rr(x0, x1), z = rr(z0, z1), k = kinds[Math.floor(r() * kinds.length)]; const tall = k === 'fox' ? 1.5 : k === 'hydB' || k === 'hydW' || k === 'peony' || k === 'peonyW' || k === 'rose' || k === 'roseB' ? 1.05 : .8; plant(k, x, z, rr(.8, 1.1) * (k.startsWith('hyd') ? 1.15 : 1), tall); } };
  // east side: deep border; west side: a narrower one so the beds stay reachable
  border(1.9, 4.6, 19, 32.5); border(1.9, 4.6, -3.4, 15.9, 2); border(-2.9, -1.9, 19, 32.5); border(-2.9, -1.9, -2.4, 15.9, 1.6, ['lav', 'daisy', 'salvia', 'cone', 'grass']);
  // low box-hedge edging behind the east border + topiary balls & stone urns along the walk
  const hedges = [], balls = [], urns = [];
  const hedge = (x, z, w, d, h = .55) => { hedges.push(mtx(x, h / 2, z, 0, w, h, d)); };
  hedge(4.9, 25.8, .45, 13.4); hedge(4.9, 6.2, .45, 19.4);
  for (const z of [31, 25, 19.6, 15, 9, 3, -3]) for (const s of [-1, 1]) { if (s < 0 && z < 16 && z > -3) continue; balls.push(mtx(s * 2.35, .55, z, r() * PI, .62)); O.circles.push({ x: s * 2.35, z, r: .55 }); }
  const urnG = new THREE.LatheGeometry([[0, 0], [.32, 0], [.34, .08], [.2, .16], [.16, .36], [.2, .5], [.42, .72], [.5, .9], [.46, .96], [0, .96]].map(([a, b]) => new THREE.Vector2(a, b)), 28);
  const urnSpots = [[-3.4, 22.5], [3.4, 22.5], [-3.4, -6.2], [3.4, -6.2], [-4.2, -19.2], [4.2, -19.2], [-6.6, -7.2], [6.6, -7.2]];
  for (const [x, z] of urnSpots) { add(B(.8, .9, .8), stone, x, .45, z); urns.push(mtx(x, .9, z, 0, 1.15)); const k = r() < .5 ? 'hydW' : 'peony'; (plants[k] = plants[k] || []).push(mtx(x, 1.75, z, r() * PI, 1.25, 1.05)); O.circles.push({ x, z, r: .6 }); }
  inst(urnG, M({ map: ashT, color: 0xf2ebdc, roughness: .85 }), urns);

  /* =========================================================== fountain court: two-tier fountain in a clipped-box parterre */
  const waterNormal = (() => { const c = cv(256, 256, (g, w, h) => { const id = g.createImageData(w, h), d = id.data; const H = (x, y) => Math.sin(x * .11 + y * .05) + Math.sin(x * .05 - y * .13) * .8 + Math.sin((x + y) * .21) * .35 + Math.sin(x * .31 - y * .07) * .2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1), i = (y * w + x) * 4; d[i] = 128 + dx * 55; d[i + 1] = 128 + dy * 55; d[i + 2] = 255; d[i + 3] = 255; } g.putImageData(id, 0, 0); }); return T.tex(c, { srgb: false, rep: [3, 3] }); })();
  const waterM = new THREE.MeshPhysicalMaterial({ color: 0x3d5e5c, roughness: .04, metalness: .1, normalMap: waterNormal, normalScale: new THREE.Vector2(.35, .35), transparent: true, opacity: .9, envMapIntensity: 1.4 });
  O.anim.push((t) => { waterNormal.offset.set(t * .012, t * .007); });
  const FX = 0, FZ = -11;
  { const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg);
    const fm2 = M({ map: ashT, color: 0xf0e8d8, bumpMap: ashB, bumpScale: .6, roughness: .8 });
    add(lathe([[3.2, 0], [3.25, .05], [3.25, .55], [3.45, .6], [3.45, .7], [2.95, .7], [2.95, .12], [0, .12]]), fm2, FX, 0, FZ);
    const pool = add(new THREE.CircleGeometry(2.95, 48).rotateX(-PI / 2), waterM, FX, .5, FZ, { cast: false }); pool.userData.dyn = true;
    add(lathe([[.55, 0], [.4, .3], [.3, 1.1], [.45, 1.3], [.3, 1.4]], 32), fm2, FX, .5, FZ);
    add(lathe([[0, 1.85], [.3, 1.4], [1.0, 1.55], [1.55, 1.9], [1.6, 2.05], [1.45, 2.05], [0, 1.95]], 40), fm2, FX, 0, FZ);
    add(lathe([[.22, 2.0], [.14, 2.4], [.12, 2.8], [.2, 2.95]], 24), fm2, FX, 0, FZ);
    add(lathe([[0, 3.25], [.15, 2.95], [.6, 3.05], [.85, 3.25], [.8, 3.32], [0, 3.28]], 32), fm2, FX, 0, FZ);
    add(lathe([[0, 3.3], [.1, 3.4], [.06, 3.6], [.14, 3.75], [0, 3.95]], 16), fm2, FX, 0, FZ);
    const pool2 = add(new THREE.CircleGeometry(1.48, 40).rotateX(-PI / 2), waterM, FX, 2.0, FZ, { cast: false }); pool2.userData.dyn = true;
    // falling water sheets with streaks
    const streakT = T.tex(cv(64, 256, (g, w, h) => { g.clearRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, L = 20 + r() * 80; const gr = g.createLinearGradient(0, y, 0, y + L); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, `rgba(235,245,250,${.35 + r() * .5})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, y, 1 + r() * 2, L); } }), { srgb: true, rep: [8, 1], dynamic: true });
    const fallM = new THREE.MeshBasicMaterial({ map: streakT, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: .85 });
    const f1 = add(new THREE.CylinderGeometry(1.62, 1.95, 1.5, 48, 1, true), fallM, FX, 1.28, FZ, { cast: false }); f1.userData.dyn = true;
    const f2 = add(new THREE.CylinderGeometry(.86, 1.0, 1.25, 32, 1, true), fallM, FX, 2.65, FZ, { cast: false }); f2.userData.dyn = true;
    const jet = add(new THREE.CylinderGeometry(.03, .08, .7, 8, 1, true), fallM, FX, 4.2, FZ, { cast: false }); jet.userData.dyn = true;
    const rip = add(new THREE.RingGeometry(1.9, 2.6, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .18, depthWrite: false }), FX, .52, FZ, { cast: false }); rip.userData.dyn = true;
    O.anim.push((t) => { streakT.offset.y = -t * 1.6; rip.scale.setScalar(1 + (t * .5 % 1) * .12); rip.material.opacity = .22 * (1 - t * .5 % 1); });
    O.circles.push({ x: FX, z: FZ, r: 3.6 });
    // parterre: four quarter-circle box hedges with lavender, topiary at the quarters
    const seg = (a0) => { for (let k = 0; k < 9; k++) { const a = a0 + .18 + k * (PI / 2 - .36) / 8; hedges.push(mtx(FX + Math.cos(a) * 5.6, .3, FZ + Math.sin(a) * 5.6, -a + PI / 2, 1.05, .6, .45)); } };
    for (const a0 of [0, PI / 2, PI, 1.5 * PI]) { seg(a0); balls.push(mtx(FX + Math.cos(a0 + PI / 4) * 6.4, .75, FZ + Math.sin(a0 + PI / 4) * 6.4, 0, .8)); O.circles.push({ x: FX + Math.cos(a0 + PI / 4) * 6.4, z: FZ + Math.sin(a0 + PI / 4) * 6.4, r: .7 }); }
    for (let i = 0; i < 90; i++) { const a = r() * PI * 2; if (Math.abs(((a + PI / 4) % (PI / 2)) - PI / 4) < .2) continue; const d = rr(6.1, 7.1); plant(r() < .6 ? 'lav' : 'salvia', FX + Math.cos(a) * d, FZ + Math.sin(a) * d, .8, .7); } }

  /* =========================================================== the manor house */
  const honey = M({ map: ashT, bumpMap: ashB, bumpScale: 1.4, roughness: .88 });
  const dress = M({ map: ashT, color: 0xf3ead6, bumpMap: ashB, bumpScale: .8, roughness: .8 }); // paler dressed stone for quoins, mullions, copings
  const slate = M({ map: slateT, bumpMap: slateT, bumpScale: 2, roughness: .7 });
  const leadM = M({ color: 0x5b5f62, roughness: .5, metalness: .4 });
  const HX = 0, HZ = -25, HF = -20; // centre and front face
  // a gable-ended roof (ridge along X) or (ridge along Z) with slate slopes and stone gable triangles
  const roofX = (cx, cz, w, d, y0, rise, gableEnds = true, over = .35) => { const L = Math.hypot(d / 2 + over, rise), a = Math.atan2(rise, d / 2 + over);
    for (const s of [-1, 1]) add(scaleUV(B(w + over * 2, .22, L), 1, 1), slate, cx, y0 + rise / 2 - .05, cz + s * (d / 4 + over / 2), { rx: s * a });
    add(new THREE.CylinderGeometry(.12, .12, w + over * 2, 8).rotateZ(PI / 2), leadM, cx, y0 + rise + .02, cz, { cast: false });
    if (gableEnds) for (const s of [-1, 1]) { const sh = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]); const g = new THREE.ShapeGeometry(sh); scaleUV(g, .5, .5); add(g, honey, cx + s * w / 2, y0, cz, { ry: s * PI / 2 }); } };
  const roofZ = (cx, cz, w, d, y0, rise, frontGable = true, over = .35) => { const L = Math.hypot(w / 2 + over, rise), a = Math.atan2(rise, w / 2 + over);
    for (const s of [-1, 1]) add(scaleUV(B(L, .22, d + over * 2), 1, 1), slate, cx + s * (w / 4 + over / 2), y0 + rise / 2 - .05, cz, { rz: -s * a });
    add(new THREE.CylinderGeometry(.12, .12, d + over * 2, 8).rotateX(PI / 2), leadM, cx, y0 + rise + .02, cz, { cast: false });
    if (frontGable) { const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]); const g = new THREE.ShapeGeometry(sh); scaleUV(g, .5, .5); add(g, honey, cx, y0, cz + d / 2);
      // raised stone coping on the gable + apex finial
      for (const s of [-1, 1]) add(B(Math.hypot(w / 2, rise) + .3, .22, .5), dress, cx + s * w / 4, y0 + rise / 2 + .1, cz + d / 2 + .02, { rz: -s * Math.atan2(rise, w / 2) });
      add(new THREE.ConeGeometry(.16, .9, 8), dress, cx, y0 + rise + .55, cz + d / 2 + .02); add(B(.5, .3, .5), dress, cx, y0 + rise + .1, cz + d / 2 + .02); } };
  const windowAt = (x, y, z, w, h, ry = 0, hood = true) => { // stone surround + glazed mullion window + drip-mould
    const o = .06; const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    const P = (geo, m, px, py, pz) => { const q = new THREE.Mesh(geo, m); q.position.set(px, py, pz); q.castShadow = true; q.receiveShadow = true; g.add(q); return q; };
    P(new THREE.PlaneGeometry(w, h), winM, 0, 0, o);
    P(B(w + .36, .2, .3), dress, 0, -h / 2 - .1, o + .05); // sill
    for (const s of [-1, 1]) P(B(.18, h + .2, .22), dress, s * (w / 2 + .09), 0, o);
    P(B(w + .36, .18, .22), dress, 0, h / 2 + .09, o);
    if (hood) { P(B(w + .7, .12, .3), dress, 0, h / 2 + .28, o + .05); for (const s of [-1, 1]) P(B(.12, .32, .3), dress, s * (w / 2 + .29), h / 2 + .08, o + .05); } };
  const chimney = (x, z, y0, n = 3, h = 3) => { add(B(.55 * n + .45, h, 1.1), honey, x, y0 + h / 2, z); add(B(.55 * n + .65, .25, 1.3), dress, x, y0 + h + .12, z);
    for (let k = 0; k < n; k++) { const px = x - (n - 1) * .275 + k * .55; add(new THREE.CylinderGeometry(.2, .23, 1.1, 8), M({ color: 0xb45f3e, roughness: .9 }), px, y0 + h + .8, z); add(new THREE.CylinderGeometry(.24, .24, .12, 8), M({ color: 0x9a4e33, roughness: .9 }), px, y0 + h + 1.3, z); } };
  { // main range: 18 m × 9 m, two storeys + attic, ridge along X
    const W0 = 18, D0 = 9, H0 = 7.6;
    add(B(W0, H0, D0), honey, HX, H0 / 2, HZ + .5);
    add(B(W0 + .2, .5, D0 + .2), M({ map: ashT, color: 0xc9b896, roughness: .95 }), HX, .25, HZ + .5); // plinth
    add(B(W0 + .1, .16, .18), dress, HX, 3.75, HF + .02, { cast: false }); // string course
    add(B(W0 + .4, .32, D0 + .5), dress, HX, H0 + .05, HZ + .5); // cornice
    roofX(HX, HZ + .5, W0, D0, H0 + .2, 4.4, true);
    // gabled wings projecting forward
    for (const s of [-1, 1]) { const wx = HX + s * 10.5, wz = -22.6, ww = 6, wd = 10.6, wh = 7.6;
      add(B(ww, wh, wd), honey, wx, wh / 2, wz); add(B(ww + .2, .5, wd + .2), M({ map: ashT, color: 0xc9b896, roughness: .95 }), wx, .25, wz);
      add(B(ww + .1, .16, .18), dress, wx, 3.75, wz + wd / 2 + .02, { cast: false });
      roofZ(wx, wz, ww, wd, wh, 4.2, true);
      // quoins
      for (const qx of [-1, 1]) for (let y = .5; y < wh; y += .6) add(B(.5 + (y * 1.7 % 1 > .5 ? .25 : 0), .3, .5), dress, wx + qx * (ww / 2 - .2), y + .15, wz + wd / 2 - .2, { cast: false });
      // canted bay window on the ground floor, oriel above
      const bz = wz + wd / 2; add(B(3.6, 3.3, 1.2), honey, wx, 1.65, bz + .6); add(B(3.9, .35, 1.5), dress, wx, 3.45, bz + .75);
      for (let k = 0; k < 6; k++) add(B(.3, .32, .14), dress, wx - 1.6 + k * .64, 3.78, bz + 1.4, { cast: false }); // parapet
      windowAt(wx, 1.85, bz + 1.2, 2.6, 2.1); windowAt(wx - 1.75, 1.85, bz + .62, .9, 2.1, -PI / 2, false); windowAt(wx + 1.75, 1.85, bz + .62, .9, 2.1, PI / 2, false);
      windowAt(wx, 5.6, bz, 2.4, 1.9); windowAt(wx, 8.6, bz, 1.1, 1.2, 0, false);
      box(wx - ww / 2, wx + ww / 2, wz - wd / 2, bz + 1.3); }
    // central porch: arched doorway, columns, balustraded balcony
    const pz = HF + .9; add(B(5, 3.6, 1.8), dress, HX, 1.8, HF + .4);
    add(new THREE.PlaneGeometry(1.5, 2.3), doorM, HX, 1.25, pz + .41, { cast: false });
    { const sh = new THREE.Shape(); sh.absarc(0, 0, .75, 0, PI); const g = new THREE.ShapeGeometry(sh, 24); const fan = add(g, M({ color: 0x2a1c0e, emissive: 0xffc070, emissiveIntensity: .9 }), HX, 2.4, pz + .41, { cast: false }); }
    { const arch = new THREE.TorusGeometry(.9, .14, 8, 28, PI); add(arch, dress, HX, 2.4, pz + .45); }
    for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.17, .2, 3, 16), dress, HX + s * 1.75, 1.6, pz + .62); add(B(.5, .25, .5), dress, HX + s * 1.75, .12, pz + .62); add(B(.48, .2, .48), dress, HX + s * 1.75, 3.15, pz + .62);
      // carriage lanterns
      add(RB(.22, .36, .22), M({ color: 0x1c1d1f, emissive: 0xffc77a, emissiveIntensity: 1.4 }), HX + s * 1.15, 2.6, pz + .55, { cast: false }); }
    add(B(5.4, .3, 2.2), dress, HX, 3.75, HF + .55); // balcony slab
    { const bl = []; for (let k = 0; k < 13; k++) bl.push(mtx(HX - 2.4 + k * .4, 4.2, HF + 1.5, 0, 1)); for (let k = 0; k < 4; k++) for (const s of [-1, 1]) bl.push(mtx(HX + s * 2.55, 4.2, HF - .2 + k * .45, 0, 1));
      inst(new THREE.LatheGeometry([[.1, 0], [.07, .1], [.13, .3], [.06, .5], [.09, .6], [0, .6]].map(([a, b]) => new THREE.Vector2(a, b)), 10), dress, bl); }
    add(B(5.4, .14, .3), dress, HX, 4.86, HF + 1.5); for (const s of [-1, 1]) add(B(.3, .14, 2.1), dress, HX + s * 2.55, 4.86, HF + .55);
    windowAt(HX, 5.65, HF, 1.4, 2.2); // French window to the balcony
    // central gabled dormer above the porch
    add(B(3.2, 2.2, 1.6), honey, HX, H0 + 1.1, HF + .1); roofZ(HX, HF - .3, 3.2, 2.6, H0 + 2.2, 1.6, true, .2); windowAt(HX, H0 + 1.1, HF + .9, 1.3, 1.3, 0, false);
    // ground & first floor windows of the main range
    for (const x of [-5.6, -3, 3, 5.6]) { windowAt(HX + x, 1.85, HF, 1.5, 2.2); windowAt(HX + x, 5.6, HF, 1.5, 2); }
    // small gabled dormers
    for (const x of [-5, 5]) { add(B(1.8, 1.6, 1.4), honey, HX + x, H0 + 1.2, HF - 1.2); roofZ(HX + x, HF - 1.6, 1.8, 2.2, H0 + 2.0, 1.1, true, .15); windowAt(HX + x, H0 + 1.15, HF - .5, .9, 1, 0, false); }
    // clustered chimney stacks
    chimney(HX - 6.3, HZ + .5, H0 + 2.6, 3, 4.2); chimney(HX + 6.3, HZ + .5, H0 + 2.6, 3, 4.2); chimney(HX - 12.6, -24, 8.2, 2, 4.8); chimney(HX + 12.6, -24, 8.2, 2, 4.8);
    // steps down to the terrace
    for (let k = 0; k < 3; k++) add(B(5.6 + k * .4, .18 * (3 - k), .45), dress, HX, .09 * (3 - k), HF + 1.95 + k * .45);
    box(HX - W0 / 2, HX + W0 / 2, HZ - 5, HF + .2); box(HX - 2.6, HX + 2.6, HF, pz + .7);
    // climbing roses & wisteria up the façade (as in the photographs)
    climb(climbRose, HX - 1.5, 3.4, HF + .95, 1.6, 2.8); climb(climbRose, HX + 1.5, 3.4, HF + .95, 1.6, 2.8);
    climb(climbRose, HX - 6.9, 3.6, HF + .1, 1.1, 5.6); climb(climbWhite, HX + 6.9, 3.6, HF + .1, 1.1, 5.6);
    climb(climbWis, HX - 4.3, 7.05, HF + .12, 3.4, 1.0); climb(climbWis, HX + 4.3, 7.05, HF + .12, 3.4, 1.0);
    for (const s of [-1, 1]) { climb(climbRose, s * 8.2, 2.8, -17.2, 1.3, 5, 0); climb(climbWis, s * 12.2, 5.7, -17.2, 1.8, 2.4); }
    // clipped yew pillars against the house and box balls at the steps
    for (const s of [-1, 1]) { balls.push(mtx(HX + s * 3.2, .6, HF + 2.4, 0, .7)); O.circles.push({ x: HX + s * 3.2, z: HF + 2.4, r: .7 }); }
    // terrace: paving, parasols and rattan seats
    const paveT = T.tex(cv(256, 256, (g, w, h) => { g.fillStyle = '#b9a98b'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 64) for (let x = (y / 64 % 2) * 40; x < w + 64; x += 64 + r() * 40) { g.fillStyle = `hsl(38,${18 + r() * 12}%,${66 + r() * 12}%)`; g.fillRect(x + 2, y + 2, 60 + r() * 30, 60); } }), { rep: [1, 1] });
    add(scaleUV(new THREE.PlaneGeometry(13, 3.4).rotateX(-PI / 2), 6.5, 1.7), M({ map: paveT, roughness: .85 }), HX - 13.5 + 6.5 + 0, .02, -15.6, { cast: false });
    add(scaleUV(new THREE.PlaneGeometry(9, 3.4).rotateX(-PI / 2), 4.5, 1.7), M({ map: paveT, roughness: .85 }), 9.5, .02, -15.6, { cast: false });
    const canvasM = M({ color: 0xf1e9da, roughness: .9, side: THREE.DoubleSide }), rattan = M({ color: 0x8a6a48, roughness: .85 }), cushion = M({ color: 0xece3d2, roughness: .95 });
    const parasol = (x, z) => { add(new THREE.CylinderGeometry(.04, .04, 2.6, 8), M({ color: 0xd8d0c0, roughness: .5 }), x, 1.3, z); add(new THREE.ConeGeometry(1.7, .6, 12, 1, true), canvasM, x, 2.55, z); add(new THREE.CylinderGeometry(1.72, 1.72, .14, 12, 1, true), canvasM, x, 2.2, z);
      add(new THREE.CylinderGeometry(.6, .6, .05, 24), M({ color: 0xe9e4da, roughness: .4 }), x, .74, z); add(new THREE.CylinderGeometry(.06, .2, .72, 10), rattan, x, .36, z);
      for (const a of [0, PI / 2, PI, PI * 1.5]) { const cx2 = x + Math.cos(a) * 1.05, cz2 = z + Math.sin(a) * 1.05; add(RB(.62, .42, .62), rattan, cx2, .21, cz2, { ry: -a }); add(RB(.56, .12, .56), cushion, cx2, .48, cz2, { ry: -a }); add(RB(.62, .5, .1), rattan, cx2 + Math.cos(a) * .3, .65, cz2 + Math.sin(a) * .3, { ry: -a + PI / 2 }); }
      O.circles.push({ x, z, r: 1.5 }); };
    parasol(-8.4, -14.4); parasol(8.4, -14.4); }

  /* =========================================================== Victorian orangery with domed lantern, attached to the west wing */
  { const gx = -18.3, gz = -21.4, w = 8.6, d = 7.4, h = 3.3, base = .65;
    const frameM = M({ color: 0x3b4146, roughness: .4, metalness: .3 });
    const glassM = new THREE.MeshPhysicalMaterial({ color: 0xe8f2f0, transparent: true, opacity: .2, roughness: .02, metalness: .1, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide });
    add(B(w + .3, base, d + .3), stone, gx, base / 2, gz); add(B(w + .5, .12, d + .5), dress, gx, base + .06, gz);
    const pane = (x, z, ry, len) => { add(new THREE.PlaneGeometry(len, h), glassM, x, base + h / 2, z, { ry, cast: false });
      const n = Math.round(len / .62); for (let i = 0; i <= n; i++) { const t = -len / 2 + i * len / n; const px = x + Math.cos(ry) * t, pz = z - Math.sin(ry) * t; add(B(.07, h, .1), frameM, px, base + h / 2, pz, { ry, cast: i % 2 === 0 }); }
      for (const y of [base + .05, base + h * .72, base + h - .04]) add(B(len, .08, .11), frameM, x, y, z, { ry, cast: false });
      // arched top lights
      for (let i = 0; i < n; i++) { const t = -len / 2 + (i + .5) * len / n; const a = new THREE.TorusGeometry(len / n / 2 - .04, .025, 4, 12, PI); add(a, frameM, x + Math.cos(ry) * t, base + h * .72 + .02, z - Math.sin(ry) * t, { ry, cast: false }); } };
    pane(gx, gz + d / 2, 0, w); pane(gx - w / 2, gz, -PI / 2, d); pane(gx, gz - d / 2, PI, w);
    // cornice & cresting
    add(B(w + .3, .26, d + .3), frameM, gx, base + h + .13, gz); { const cr = []; for (let x = -w / 2; x <= w / 2; x += .28) for (const s of [-1, 1]) cr.push(mtx(gx + x, base + h + .36, gz + s * (d / 2 + .1), 0, 1)); inst(new THREE.ConeGeometry(.04, .22, 4), frameM, cr, { cast: false }); }
    // hipped glazed roof rising to a raised octagonal lantern with a lead dome
    const rh = 1.5, rf = new THREE.CylinderGeometry(1.6, Math.hypot(w, d) / 2 + .1, rh, 4, 1, true).rotateY(PI / 4).scale(w / Math.hypot(w, d) * 1.41, 1, d / Math.hypot(w, d) * 1.41);
    add(rf, glassM, gx, base + h + .26 + rh / 2, gz, { cast: false }); add(new THREE.CylinderGeometry(1.6, Math.hypot(w, d) / 2 + .1, rh, 4, 6, true).rotateY(PI / 4).scale(w / Math.hypot(w, d) * 1.41, 1, d / Math.hypot(w, d) * 1.41), new THREE.MeshStandardMaterial({ color: 0x3b4146, wireframe: true }), gx, base + h + .26 + rh / 2, gz, { cast: false });
    const ly = base + h + .26 + rh; add(new THREE.CylinderGeometry(1.25, 1.3, .9, 8, 1, true), glassM, gx, ly + .45, gz, { cast: false }); add(new THREE.CylinderGeometry(1.25, 1.3, .9, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0x3b4146, wireframe: true }), gx, ly + .45, gz, { cast: false });
    add(new THREE.CylinderGeometry(1.4, 1.4, .14, 8), frameM, gx, ly + .95, gz); add(new THREE.SphereGeometry(1.3, 24, 12, 0, PI * 2, 0, PI / 2), M({ color: 0x4a5056, roughness: .35, metalness: .6 }), gx, ly + 1.0, gz);
    add(new THREE.ConeGeometry(.08, .9, 8), M({ color: 0xc9a25a, metalness: 1, roughness: .3 }), gx, ly + 2.7, gz); add(new THREE.SphereGeometry(.12, 12, 8), M({ color: 0xc9a25a, metalness: 1, roughness: .3 }), gx, ly + 2.3, gz);
    // warm interior: chandelier, dining tables, potted citrus
    const glow = M({ color: 0xfff2d0, emissive: 0xffc77a, emissiveIntensity: 2.2 }); for (const dz of [-1.6, 1.6]) { add(new THREE.SphereGeometry(.28, 14, 10), glow, gx + 1, base + h - .4, gz + dz, { cast: false }); const pl = new THREE.PointLight(0xffc888, 4, 8, 2); pl.position.set(gx + 1, base + h - .7, gz + dz); scene.add(pl); }
    for (const [tx, tz] of [[-1.8, -1.8], [-1.8, 1.6], [1.6, 0]]) { add(new THREE.CylinderGeometry(.55, .55, .05, 20), M({ color: 0xf6f2ea, roughness: .4 }), gx + tx, base + .76, gz + tz); add(new THREE.CylinderGeometry(.05, .05, .74, 8), frameM, gx + tx, base + .38, gz + tz); for (const a of [0, PI]) add(RB(.45, .5, .45), cushion0(), gx + tx + Math.cos(a) * .85, base + .25, gz + tz, { cast: false }); }
    function cushion0() { return M({ color: 0xe8dfcf, roughness: .9 }); }
    const ct = [], fr = []; for (const [tx, tz] of [[-3.4, -2.8], [-3.4, 2.8], [3.4, -2.8], [3.4, 2.8], [-3.6, 0]]) { add(new THREE.CylinderGeometry(.38, .3, .55, 16), M({ color: 0xb06a4a, roughness: .85 }), gx + tx, base + .28, gz + tz); ct.push(mtx(gx + tx, base + 1.5, gz + tz, r() * PI, .8)); for (let f = 0; f < 9; f++) { const a = r() * PI * 2, e = r() * 1.2; fr.push(mtx(gx + tx + Math.cos(a) * .6 * Math.cos(e - .6), base + 1.5 + Math.sin(e - .6) * .55, gz + tz + Math.sin(a) * .6 * Math.cos(e - .6), 0, 1)); } }
    inst(new THREE.IcosahedronGeometry(.75, 3), treeM, ct); inst(new THREE.SphereGeometry(.08, 10, 8), M({ color: 0xf2c63a, roughness: .45 }), fr, { cast: false });
    box(gx - w / 2 - .2, gx + w / 2 + .2, gz - d / 2 - .2, gz + d / 2 + .2); O.spots.greenhouse = new THREE.Vector3(gx + 1.5, 0, gz + d / 2 + 1.3);
    // lemon trees in terracotta pots outside the door, white hydrangeas along the front
    for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.42, .34, .65, 18), M({ color: 0xb46c4a, roughness: .85 }), gx + 1.5 + s * 1.6, .33, gz + d / 2 + .9); add(new THREE.CylinderGeometry(.05, .06, .9, 6), M({ color: 0x5a4434 }), gx + 1.5 + s * 1.6, 1, gz + d / 2 + .9); const c = add(new THREE.IcosahedronGeometry(.62, 3), treeM, gx + 1.5 + s * 1.6, 1.75, gz + d / 2 + .9); for (let f = 0; f < 10; f++) { const a = r() * PI * 2, e = r() * 1.4 - .5; add(new THREE.SphereGeometry(.075, 10, 8), M({ color: 0xf2c63a, roughness: .45 }), c.position.x + Math.cos(a) * .58 * Math.cos(e), 1.75 + Math.sin(e) * .58, c.position.z + Math.sin(a) * .58 * Math.cos(e), { cast: false }); } O.circles.push({ x: gx + 1.5 + s * 1.6, z: gz + d / 2 + .9, r: .5 }); }
    border(gx - w / 2, gx - .6, gz + d / 2 + .4, gz + d / 2 + 1.4, 3, ['hydW', 'hydW', 'peony', 'daisy']); }

  /* =========================================================== pond with a stone cascade, lilies, and a timber gazebo (west) */
  { const px = -25, pz = 6, shape = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = i / 40 * PI * 2, R = 5 + Math.sin(a * 3) * .6 + Math.cos(a * 2) * .5; i ? shape.lineTo(Math.cos(a) * R * 1.15, Math.sin(a) * R) : shape.moveTo(Math.cos(a) * R * 1.15, Math.sin(a) * R); }
    const pg = new THREE.ShapeGeometry(shape, 40).rotateX(-PI / 2); scaleUV(pg, .2, .2);
    add(pg.clone().translate(0, 0, 0), M({ color: 0x2e3a2c, roughness: 1 }), px, .01, pz, { cast: false });
    const pw = add(pg, waterM, px, .06, pz, { cast: false }); pw.userData.dyn = true;
    const rocks = []; for (let i = 0; i < 64; i++) { const a = i / 64 * PI * 2, R = 5 + Math.sin(a * 3) * .6 + Math.cos(a * 2) * .5 + .15; rocks.push(mtx(px + Math.cos(a) * R * 1.15, .08, pz + Math.sin(a) * R, r() * PI, rr(.35, .6), rr(.25, .4))); }
    // cascade: a stack of rocks at the north rim with a falling sheet
    for (let i = 0; i < 26; i++) { const a = -PI / 2 + (r() - .5) * 1.1, R = rr(5, 6.6); rocks.push(mtx(px + Math.cos(a) * R, rr(.2, 1.3), pz + Math.sin(a) * R, r() * PI, rr(.5, 1), rr(.4, .7))); }
    inst(rockGeo, M({ map: rockT, bumpMap: rockT, bumpScale: 4, color: 0xcbc2b0, roughness: .95 }), rocks);
    const fallT = T.tex(cv(64, 128, (g, w, h) => { g.clearRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(240,248,250,${.3 + r() * .5})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 10 + r() * 40); } }), { rep: [3, 1], dynamic: true });
    const fall = add(new THREE.PlaneGeometry(1.8, 1.2), new THREE.MeshBasicMaterial({ map: fallT, transparent: true, depthWrite: false, side: THREE.DoubleSide }), px, .68, pz - 5.2, { cast: false, rx: -.15 }); fall.userData.dyn = true;
    O.anim.push((t) => { fallT.offset.y = -t * 1.4; });
    // lily pads & flowers
    const pads = [], lil = []; for (let i = 0; i < 26; i++) { const a = r() * PI * 2, d = Math.sqrt(r()) * 3.6; const x = px + Math.cos(a) * d * 1.1, z = pz + Math.sin(a) * d; pads.push(mtx(x, .075, z, r() * PI, rr(.25, .45), 1)); if (r() < .35) lil.push(mtx(x, .12, z, r() * PI, 1)); }
    inst(new THREE.CircleGeometry(1, 16, .3, PI * 1.85).rotateX(-PI / 2), M({ color: 0x4f7a34, roughness: .6, side: THREE.DoubleSide }), pads, { cast: false });
    inst(new THREE.ConeGeometry(.12, .1, 8, 1, true).rotateX(PI), M({ color: 0xf6e6ee, roughness: .5, emissive: 0x402a30, emissiveIntensity: .2, side: THREE.DoubleSide }), lil, { cast: false });
    for (let i = 0; i < 40; i++) { const a = r() * PI * 2, R = 5.6 + r() * .9; plant(r() < .4 ? 'grass' : r() < .5 ? 'salvia' : 'cone', px + Math.cos(a) * R * 1.15, pz + Math.sin(a) * R, rr(.9, 1.3), rr(1, 1.4)); }
    O.circles.push({ x: px, z: pz, r: 5.4 }, { x: px - 2, z: pz + 1, r: 4.8 }, { x: px + 2, z: pz - 1, r: 4.8 });
    // gazebo south-west of the pond with sofas and warm lights
    const zx = -27.5, zz = 18.5, tim = M({ color: 0xc9b493, roughness: .7 }), sh = M({ color: 0x6a5c4e, roughness: .9 });
    add(new THREE.CylinderGeometry(3, 3, .25, 8), stone, zx, .12, zz); for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2 + PI / 8; add(B(.18, 2.6, .18), tim, zx + Math.cos(a) * 2.7, 1.55, zz + Math.sin(a) * 2.7); }
    add(new THREE.CylinderGeometry(2.95, 2.95, .25, 8), tim, zx, 2.95, zz); add(new THREE.ConeGeometry(3.3, 1.6, 8), sh, zx, 3.85, zz); add(new THREE.SphereGeometry(.18, 10, 8), dress, zx, 4.75, zz);
    add(RB(2.8, .45, .8), M({ color: 0xece3d2, roughness: .95 }), zx, .48, zz - 1.6); add(RB(2.8, .6, .2), M({ color: 0xece3d2, roughness: .95 }), zx, .8, zz - 2); add(new THREE.CylinderGeometry(.5, .5, .4, 16), tim, zx, .45, zz);
    add(new THREE.SphereGeometry(.22, 12, 8), M({ color: 0xfff2d0, emissive: 0xffc77a, emissiveIntensity: 2 }), zx, 2.6, zz, { cast: false }); const gl = new THREE.PointLight(0xffc888, 3, 7, 2); gl.position.set(zx, 2.4, zz); scene.add(gl);
    O.circles.push({ x: zx, z: zz, r: 3 }); }

  /* =========================================================== rose arches over the walk */
  { const iron = M({ color: 0x23252a, roughness: .45, metalness: .6 });
    for (const az of [27.6, 21.6]) { for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.05, .05, 2.4, 8), iron, s * 1.9, 1.2, az - .3); add(new THREE.CylinderGeometry(.05, .05, 2.4, 8), iron, s * 1.9, 1.2, az + .3); O.circles.push({ x: s * 1.9, z: az, r: .3 }); }
      for (const dz of [-.3, .3]) add(new THREE.TorusGeometry(1.9, .045, 8, 32, PI), iron, 0, 2.4, az + dz);
      // blooms trained over the arch: rambler cards along the curve
      for (let k = 0; k <= 12; k++) { const a = k / 12 * PI, x = Math.cos(a) * 1.9, y = 2.4 + Math.sin(a) * 1.9; climb(az > 25 ? climbWhite : climbRose, x, y, az, 1.2, 1.1, 0); climb(az > 25 ? climbWhite : climbRose, x, y, az, 1.2, 1.1, PI / 2); }
      for (const s of [-1, 1]) for (const y of [.7, 1.6]) { climb(az > 25 ? climbWhite : climbRose, s * 1.9, y, az, .9, 1.1, PI / 2); climb(az > 25 ? climbWhite : climbRose, s * 1.9, y, az, 1, 1.1, 0); } } }

  /* =========================================================== rose wall north of the garden */
  wall(-20, -2.6, -3.2, -2.6, 1.7);
  for (let x = -19; x < -3.6; x += 1.5) climb(r() < .6 ? climbRose : climbWhite, x, 1.2, -2.25, 1.6, 1.5, 0);
  border(-19.8, -3.6, -2, -1.4, 3, ['peony', 'daisy', 'lav', 'hydB', 'cone']);

  /* =========================================================== Cotswold cottages (seed shop, tea house) */
  const cottage = (x, z, w, d, ry, signText) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const P = (geo, m, px, py, pz, rz = 0, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.set(rx, 0, rz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
    P(B(w, 3.2, d), honey, 0, 1.6, 0); P(B(w + .15, .35, d + .15), M({ map: ashT, color: 0xc9b896, roughness: .95 }), 0, .17, 0);
    const rise = 2.6, L = Math.hypot(d / 2 + .35, rise), a = Math.atan2(rise, d / 2 + .35);
    for (const s of [-1, 1]) P(scaleUV(B(w + .7, .2, L), 1, 1), slate, 0, 3.2 + rise / 2 - .05, s * (d / 4 + .17), 0, s * a);
    for (const s of [-1, 1]) { const sh = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]); const q = new THREE.Mesh(scaleUV(new THREE.ShapeGeometry(sh), .5, .5), honey); q.position.set(s * w / 2, 3.2, 0); q.rotation.y = s * PI / 2; q.castShadow = true; g.add(q); }
    // front gabled porch dormer
    P(B(1.8, 1.4, .9), honey, 0, 3.6, d / 2 - .2); { const sh = new THREE.Shape([new THREE.Vector2(-1.05, 0), new THREE.Vector2(1.05, 0), new THREE.Vector2(0, 1.1)]); const q = new THREE.Mesh(new THREE.ShapeGeometry(sh), slate); q.position.set(0, 4.3, d / 2 + .26); g.add(q); }
    P(B(.9, 2.2, .8), honey, w * .32, 5, 0); for (const k of [-1, 1]) P(new THREE.CylinderGeometry(.13, .15, .55, 8), M({ color: 0xb45f3e, roughness: .9 }), w * .32 + k * .2, 6.35, 0);
    const wq = (px, py, ww, hh) => { const q = P(new THREE.PlaneGeometry(ww, hh), winM, px, py, d / 2 + .04); q.castShadow = false; P(B(ww + .2, .14, .2), dress, px, py - hh / 2 - .07, d / 2 + .08); P(B(ww + .3, .1, .2), dress, px, py + hh / 2 + .1, d / 2 + .08); };
    wq(-w * .3, 1.8, 1.1, 1.3); wq(w * .3, 1.8, 1.1, 1.3); wq(0, 3.6, .9, .8);
    P(new THREE.PlaneGeometry(1, 2.1), doorM, 0, 1.05, d / 2 + .03); P(B(1.5, .12, .5), slate, 0, 2.35, d / 2 + .25, 0, -.2);
    if (signText) { const sg = P(RB(1.9, .48, .06), M({ map: T.tex(T.sign(signText, { w: 1024, h: 256, bg: '#23331f', fg: '#e8d3a0', font: '600 96px "Noto Sans TC", sans-serif' })), roughness: .6 }), 0, 2.75, d / 2 + .14); sg.castShadow = false; }
    const c = Math.cos(ry), s = Math.sin(ry), ex = Math.abs(w / 2 * c) + Math.abs(d / 2 * s), ez = Math.abs(w / 2 * s) + Math.abs(d / 2 * c); box(x - ex, x + ex, z - ez, z + ez);
    // roses round the door
    const fz = z + (d / 2 + .1) * Math.cos(ry), fx = x + (d / 2 + .1) * Math.sin(ry);
    climb(climbRose, fx - .9 * Math.cos(ry), 1.6, fz, 1, 2.6, ry); climb(climbRose, fx + .9 * Math.cos(ry), 1.6, fz, 1, 2.6, ry);
    return g;
  };
  cottage(-8, 25.5, 6.4, 4.4, 0, '種子舖 · SEED SHOP'); O.spots.seed = new THREE.Vector3(-8, 0, 22.4);
  cottage(9.5, 25.5, 6.6, 4.4, 0, '莊園茶屋 · TEA HOUSE'); O.spots.tea = new THREE.Vector3(9.5, 0, 21.6);
  cottage(27, 26, 5.4, 4.2, -PI / 2); cottage(24, -27, 6, 4.4, 0);
  border(-11, -5, 22.9, 23.3, 6, ['lav', 'daisy', 'peony', 'cone']); border(6.4, 12.6, 22.9, 23.3, 6, ['hydB', 'daisy', 'rose', 'lav']);
  // seed stall
  add(RB(2.4, .9, .7), woodM, -8, .45, 21.4); box(-9.2, -6.8, 21.05, 21.75);
  { const pk = []; for (let i = 0; i < 10; i++) pk.push(mtx(-9 + i * .22, .96, 21.3 + (i % 2) * .15, 0, 1)); inst(RB(.16, .12, .04), M({ color: 0xe8d3a0, roughness: .7 }), pk, { cast: false });
    for (const dx of [-.8, 0, .8]) { add(new THREE.CylinderGeometry(.2, .16, .3, 14), M({ color: 0xb46c4a, roughness: .85 }), -8 + dx, 1.05, 21.55); } }
  // tea-house garden tables under parasols
  { const rattan = M({ color: 0x8a6a48, roughness: .85 }), cloth = M({ color: 0xf2ece0, roughness: .6 }), canvasM = M({ color: 0xf1e9da, roughness: .9, side: THREE.DoubleSide });
    for (const [tx, tz] of [[7.4, 20], [11.6, 20]]) { add(new THREE.CylinderGeometry(.5, .5, .05, 24), cloth, tx, .76, tz); add(new THREE.CylinderGeometry(.05, .05, .74, 8), rattan, tx, .37, tz); O.circles.push({ x: tx, z: tz, r: .6 });
      add(new THREE.CylinderGeometry(.03, .03, 2.5, 6), rattan, tx, 1.25, tz); add(new THREE.ConeGeometry(1.4, .5, 10, 1, true), canvasM, tx, 2.45, tz);
      for (const s of [-1, 1]) { add(RB(.48, .45, .48), rattan, tx + s * .85, .23, tz); add(RB(.44, .1, .44), cloth, tx + s * .85, .5, tz); add(RB(.1, .5, .48), rattan, tx + s * 1.08, .7, tz); }
      // tea set
      add(new THREE.SphereGeometry(.09, 12, 8), M({ color: 0xf8f6f2, roughness: .2 }), tx, .86, tz); for (const k of [0, 2.1, 4.2]) add(new THREE.CylinderGeometry(.05, .04, .06, 10), M({ color: 0xf8f6f2, roughness: .2 }), tx + Math.cos(k) * .3, .82, tz + Math.sin(k) * .3, { cast: false }); } }
  O.seats = [[6.55, 20, PI / 2], [8.25, 20, -PI / 2], [10.75, 20, PI / 2], [12.45, 20, -PI / 2]];

  /* =========================================================== lavender field (east) */
  { const bl = [], sl = [];
    for (let z = -1; z <= 21; z += 1.25) for (let x = 7.2; x <= 30; x += .7) { const jx = x + (r() - .5) * .18, jz = z + (r() - .5) * .15; bl.push(mtx(jx, 0, jz, r() * PI, rr(.95, 1.15), .5)); plant('lav', jx, jz, rr(1.05, 1.3), rr(.9, 1.15)); }
    inst(new THREE.IcosahedronGeometry(.42, 2).scale(1, .55, 1), M({ color: 0x5f6e4e, roughness: .95 }), bl, { cast: false });
    O.spots.lavender = new THREE.Vector3(6, 0, 10); }

  /* =========================================================== distillery barn + copper still (north-east) */
  { const bx = 21, bz = -13, w = 10, d = 7, timber = M({ color: 0x6a4a30, roughness: .85 });
    add(B(w, 3.6, .4), honey, bx, 1.8, bz - d / 2); for (const s of [-1, 1]) add(B(.4, 3.6, d), honey, bx + s * w / 2, 1.8, bz);
    for (const s of [-1, 1]) { const sh = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, 2.3)]); add(scaleUV(new THREE.ShapeGeometry(sh), .5, .5), honey, bx + s * w / 2, 3.6, bz, { ry: s * PI / 2 }); }
    for (let i = 0; i <= 4; i++) add(B(.3, 3.6, .3), timber, bx - w / 2 + i * w / 4, 1.8, bz + d / 2);
    add(B(w, .35, .35), timber, bx, 3.55, bz + d / 2);
    const L = Math.hypot(d / 2 + .4, 2.3), a = Math.atan2(2.3, d / 2 + .4); for (const s of [-1, 1]) add(scaleUV(B(w + .8, .2, L), 1, 1), slate, bx, 3.6 + 1.15, bz + s * (d / 4 + .2), { rx: s * a });
    box(bx - w / 2 - .2, bx + w / 2 + .2, bz - d / 2 - .2, bz - d / 2 + .3); box(bx - w / 2 - .2, bx - w / 2 + .3, bz - d / 2, bz + d / 2); box(bx + w / 2 - .3, bx + w / 2 + .2, bz - d / 2, bz + d / 2);
    const cu = new THREE.MeshPhysicalMaterial({ color: 0xc8744a, metalness: .95, roughness: .25, clearcoat: .6 }), sx = bx, sz = -7.6;
    add(new THREE.CylinderGeometry(.9, 1, .5, 24), stone, sx, .25, sz);
    add(new THREE.SphereGeometry(.85, 32, 20), cu, sx, 1.2, sz); add(new THREE.CylinderGeometry(.18, .45, .7, 24), cu, sx, 2.15, sz);
    const neck = new THREE.CatmullRomCurve3([new THREE.Vector3(sx, 2.5, sz), new THREE.Vector3(sx + .5, 2.75, sz), new THREE.Vector3(sx + 1.4, 2.1, sz), new THREE.Vector3(sx + 1.8, 1.2, sz)]);
    add(new THREE.TubeGeometry(neck, 32, .07, 10), cu, 0, 0, 0); add(new THREE.CylinderGeometry(.35, .35, 1.1, 24), cu, sx + 1.9, .75, sz);
    for (let k = 0; k < 4; k++) add(new THREE.TorusGeometry(.36, .025, 6, 24).rotateX(PI / 2), M({ color: 0x8a5a30, metalness: .9, roughness: .4 }), sx + 1.9, .35 + k * .27, sz, { cast: false });
    O.circles.push({ x: sx, z: sz, r: 1.1 }, { x: sx + 1.9, z: sz, r: .45 });
    O.spots.still = new THREE.Vector3(sx, 0, sz + 2);
    walk(sx - 1, -7, 9, 5);
    // oak barrels and lavender crates
    for (const [ox, oz] of [[-3.4, -.6], [-2.6, .3], [3.6, -.5]]) { add(new THREE.CylinderGeometry(.42, .42, .95, 16).scale(1, 1, 1), M({ color: 0x6d4a2c, roughness: .8 }), sx + ox, .48, sz + oz); add(new THREE.TorusGeometry(.43, .02, 6, 20).rotateX(PI / 2), M({ color: 0x333333, metalness: .6 }), sx + ox, .72, sz + oz, { cast: false }); O.circles.push({ x: sx + ox, z: sz + oz, r: .45 }); }
    const steam = []; const sm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 6), sm.clone()); s.userData.dyn = true; scene.add(s); steam.push(s); }
    O.steamOn = 0; O.anim.push((t, dt) => { O.steamOn = Math.max(0, O.steamOn - dt); steam.forEach((s, i) => { const u = (t * .4 + i / 8) % 1; s.position.set(sx + 1.9 + Math.sin(i * 3 + t) * .2 * u, 1.4 + u * 2.2, sz + Math.cos(i * 2) * .2 * u); s.scale.setScalar(.6 + u * 1.6); s.material.opacity = (O.steamOn > 0 ? .5 : .12) * (1 - u); }); });
    const racks = []; for (let i = 0; i < 4; i++) racks.push(mtx(bx - 3.6 + i * 2.4, 2.6, bz - 1.5, 0, 1)); inst(RB(1.8, .05, .05), timber, racks, { cast: false });
    const bunch = []; for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) bunch.push(mtx(bx - 4.3 + i * 2.4 + k * .28, 2.35, bz - 1.5, 0, 1)); inst(new THREE.ConeGeometry(.07, .4, 5).rotateX(PI), M({ color: 0x8f72c8, roughness: .8 }), bunch, { cast: false });
    climb(climbWis, bx - 2, 3.3, bz + d / 2 + .25, 5, 1.2); }

  /* =========================================================== trees: apple, oak, lime; clipped yew cones */
  { const trunkG = new THREE.CylinderGeometry(.22, .36, 3, 8), crownG = mergeGeometries([new THREE.IcosahedronGeometry(1.9, 3), new THREE.IcosahedronGeometry(1.5, 3).translate(1.4, -.5, .4), new THREE.IcosahedronGeometry(1.4, 3).translate(-1.3, -.3, -.6), new THREE.IcosahedronGeometry(1.3, 3).translate(.2, .6, -1.3), new THREE.IcosahedronGeometry(1.2, 3).translate(-.4, .2, 1.4)]);
    { const p = crownG.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + Math.sin(v.x * 3.1) * Math.cos(v.z * 2.7) * .06 + Math.sin(v.y * 4.3 + v.x) * .05; p.setXYZ(i, v.x * n, v.y * n, v.z * n); } crownG.computeVertexNormals(); }
    const trunks = [], crowns = [], apples = [], apTrunks = [], apCrowns = [];
    for (const [x, z, s] of [[-30, -10, 1.4], [30, -18, 1.5], [-22, -30, 1.3], [16, -31, 1.4], [32.2, 2, 1.1], [-30, 30, 1.1], [18, 31, .9], [-17, -31.5, 1.2], [32.4, 16, 1.2], [-31, -24, 1.3]]) { trunks.push(mtx(x, 1.5 * s, z, 0, s)); crowns.push(mtx(x, 4.4 * s, z, r() * PI, s)); O.circles.push({ x, z, r: .5 * s }); }
    for (const [x, z] of [[-20, 25], [-28, 26], [-21, 30], [17, 27.5], [-31.5, 13]]) { const s = .75; apTrunks.push(mtx(x, 1.1, z, 0, s * .9, .75)); apCrowns.push(mtx(x, 3, z, r() * PI, s * 1.05, s * .8)); O.circles.push({ x, z, r: .4 });
      for (let f = 0; f < 34; f++) { const a = r() * PI * 2, e = rr(-.4, .9), R = 1.9 * s; apples.push(mtx(x + Math.cos(a) * R * Math.cos(e) * 1.05, 3 + Math.sin(e) * R * .8, z + Math.sin(a) * R * Math.cos(e) * 1.05, 0, 1)); } }
    const bark = M({ color: 0x5b4a3c, roughness: .95 }); inst(trunkG, bark, [...trunks, ...apTrunks]); inst(crownG, treeM, [...crowns, ...apCrowns], { tint: .15 });
    { const lt = card((g, w, h) => { for (let i = 0; i < 260; i++) { const a = r() * PI * 2, d = Math.sqrt(r()) * w * .45; leaf(g, w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, r() * PI * 2, 12 + r() * 10, 5 + r() * 3, `hsl(${88 + r() * 24},${32 + r() * 22}%,${20 + r() * 24}%)`); } });
      const lm = cardMat(lt, .85); O._leafM = lm; const lobes = [[0, 0, 0, 1.9], [1.4, -.5, .4, 1.5], [-1.3, -.3, -.6, 1.4], [.2, .6, -1.3, 1.3], [-.4, .2, 1.4, 1.2]];
      const leafCards = [], cm = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc3 = new THREE.Vector3();
      for (const m of [...crowns, ...apCrowns]) { m.decompose(v3, q4, sc3); for (let k = 0; k < 34; k++) { const L = lobes[k % 5], dir = new THREE.Vector3(rr(-1, 1), rr(-.35, 1), rr(-1, 1)).normalize(); const lp = new THREE.Vector3(L[0], L[1], L[2]).addScaledVector(dir, L[3] * .92).applyQuaternion(q4).multiply(sc3).add(v3);
        tmp.position.copy(lp); tmp.rotation.set(rr(-.6, .6), Math.atan2(dir.x, dir.z) + r() * .6, rr(-.5, .5)); tmp.scale.setScalar(1.5 * sc3.x * rr(.8, 1.2)); tmp.updateMatrix(); leafCards.push(tmp.matrix.clone()); } }
      const lg = mergeGeometries([new THREE.PlaneGeometry(1, 1), new THREE.PlaneGeometry(1, 1).rotateY(PI)]); { const nn = lg.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0); }
      instCards(lg, lm, leafCards, true); }
    inst(new THREE.SphereGeometry(.09, 10, 8), M({ color: 0xc23a2c, roughness: .4 }), apples, { cast: false });
    // yew cones flanking the house front
    const yews = []; for (const x of [14.6, 16.4]) { yews.push(mtx(x, 0, -16.2, 0, 1)); O.circles.push({ x, z: -16.2, r: .7 }); }
    inst(new THREE.ConeGeometry(.75, 3.6, 16, 4).translate(0, 1.8, 0), yewM, yews); }
  inst(new THREE.IcosahedronGeometry(1, 3), hedgeM, balls);
  inst(RB(1, 1, 1), hedgeM, hedges);

  /* =========================================================== long borders inside the boundary walls; sundial & benches on the west lawn */
  border(-33.2, -31.4, -30, 30, 1.3); border(31.4, 33.2, -32, -6, 1.3); border(-30, -6, 31.4, 33.2, 1.2); border(14, 30, 31.4, 33.2, 1.2);
  { add(new THREE.LatheGeometry([[0, 0], [.5, 0], [.5, .15], [.22, .25], [.16, .9], [.3, 1.0], [.32, 1.08], [0, 1.08]].map(([a, b]) => new THREE.Vector2(a, b)), 24), dress, -24, 0, -8); add(new THREE.CylinderGeometry(.32, .32, .03, 24), M({ color: 0x8a6a3a, metalness: .9, roughness: .35 }), -24, 1.1, -8); add(B(.02, .25, .3), M({ color: 0x8a6a3a, metalness: .9, roughness: .35 }), -24, 1.22, -8); O.circles.push({ x: -24, z: -8, r: .5 });
    walk(-24, -8, 3.2, 3.2); border(-27, -21, -10.2, -9.6, 4, ['lav', 'salvia']); border(-27, -21, -6.4, -5.8, 4, ['lav', 'salvia']);
    const bench = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); const tm = M({ color: 0xcdbfa6, roughness: .8 }); for (const [w, h, d, px, py, pz] of [[1.8, .06, .5, 0, .45, 0], [1.8, .4, .05, 0, .75, -.24], [.06, .45, .5, -.85, .22, 0], [.06, .45, .5, .85, .22, 0]]) { const o = new THREE.Mesh(RB(w, h, d), tm); o.position.set(px, py, pz); o.castShadow = true; g.add(o); } O.circles.push({ x, z, r: .9 }); };
    bench(-27.5, -8, PI / 2); bench(-20.5, -8, -PI / 2); bench(-6, 20.6, 0); bench(26, -2, -PI / 2); }

  /* =========================================================== lamps, meadow tufts, pollen */
  { const lampP = [[2.4, 28.5], [-2.4, 24.6], [2.4, 13], [-2.4, 6.5], [2.4, .2], [-17, 14], [-17, 1], [4.2, -11], [-4.2, -11]]; const posts = [], heads = [];
    for (const [x, z] of lampP) { posts.push(mtx(x, 1.4, z, 0, 1)); heads.push(mtx(x, 2.95, z, PI / 4, .8)); O.circles.push({ x, z, r: .18 }); }
    inst(new THREE.CylinderGeometry(.05, .09, 2.8, 8), M({ color: 0x1f2124, roughness: .45, metalness: .6 }), posts); inst(new THREE.CylinderGeometry(.12, .2, .42, 4), O.lampM = M({ color: 0x2a2418, emissive: 0xffc77a, emissiveIntensity: .2, roughness: .3 }), heads, { cast: false }); }
  for (let i = 0; i < 260; i++) { const a = r() * PI * 2, d = rr(28, 33.5), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) > 33.5 || Math.abs(z) > 33.5 || (z > 30 && Math.abs(x) < 5) || Math.hypot(x - 9.2, z - 30.8) < 3.8) continue; plant(r() < .7 ? 'grass' : r() < .5 ? 'daisy' : 'cone', x, z, rr(1, 1.5), rr(.8, 1.3)); }
  { const n = 140, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = 6 + r() * 26; pos[i * 3 + 1] = .4 + r() * 1.8; pos[i * 3 + 2] = -2 + r() * 24; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff2c8, size: .06, transparent: true, opacity: .6, depthWrite: false })); pts.userData.dyn = true; pts.userData.noAO = true; O.pollen = pts; scene.add(pts);
    O.anim.push((t) => { pts.position.y = Math.sin(t * .7) * .15; pts.position.x = Math.sin(t * .3) * .3; }); }

  /* =========================================================== commit the climbers and the planting */
  { const byMat = new Map(); for (const [mat, x, y, z, w, h, ry] of climbers) { if (!byMat.has(mat)) byMat.set(mat, []); tmp.position.set(x, y - h / 2, z); tmp.rotation.set(0, ry, 0); tmp.scale.set(w, h, 1); tmp.updateMatrix(); byMat.get(mat).push(tmp.matrix.clone()); }
    const flat = mergeGeometries([new THREE.PlaneGeometry(1, 1).translate(0, .5, .02), new THREE.PlaneGeometry(1, 1).translate(0, .5, -.02).rotateY(PI)]); { const nn = flat.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, .55, nn.getZ(i) * .8); }
    for (const [mat, list] of byMat) instCards(flat, mat, list, true); }
  flush();

  /* =========================================================== short grass tufts over the lawns (they sway and part around you) */
  { const tuftT = card((g, w, h) => { for (let i = 0; i < 220; i++) { const x0 = w / 2 + (r() - .5) * 150, x1 = x0 + (r() - .5) * 60, y1 = h * (.15 + r() * .7); g.strokeStyle = `hsl(${80 + r() * 25},${38 + r() * 22}%,${24 + r() * 26}%)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0, h); g.quadraticCurveTo(x0, (h + y1) / 2, x1, y1); g.stroke(); } });
    C.tuft = cardMat(tuftT, .9); const free = (x, z) => { if (Math.abs(x) < 2.2 && z > -17 && z < 34) return false; if (x > -16.8 && x < -3.4 && z > -.8 && z < 15.8) return false; if (z > 15.8 && z < 19 && x > -20 && x < 17) return false; if (x > -18.6 && x < -15.4 && z > -3 && z < 18) return false;
      if (z < -13.4 && Math.abs(x) < 23) return false; if (Math.hypot(x - FX, z - FZ) < 7.4) return false; if (Math.hypot((x + 25) / 1.15, z - 6) < 6) return false; if (x > 6.8 && x < 30.6 && z > -1.6 && z < 21.6) return false;
      if (z > 22.6 && z < 28.4 && ((x > -11.6 && x < -4.4) || (x > 5.8 && x < 13.4))) return false; if (x > 15 && x < 27 && z > -17 && z < -4) return false; if (z > -6 && z < -3.2 && x > 0 && x < 20) return false; if (Math.hypot(x + 27.5, z - 18.5) < 3.2) return false; if (Math.hypot(x - 9.2, z - 30.8) < 3.6) return false; return true; };
    for (let i = 0, n = 0; i < 9000 && n < 2600; i++) { const x = rr(-33, 33), z = rr(-33, 33); if (!free(x, z)) continue; n++; plant('tuft', x, z, rr(.35, .6), rr(.22, .42)); } }
  flushTufts();

  /* =========================================================== wind: every plant card bends with the breeze and parts around the player */
  const WU = { uT: { value: 0 }, uWind: { value: new THREE.Vector3(.86, 0, .5) }, uGust: { value: .2 }, uP: { value: new THREE.Vector3(0, -99, 0) } };
  const sway = (mat, amp = 1, mode = 0) => { if (!mat) return; const f = (sh) => { Object.assign(sh.uniforms, WU); sh.uniforms.uAmp = { value: amp };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uGust, uAmp; uniform vec3 uWind, uP;').replace('#include <project_vertex>', `
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp; vec3 base = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        #else
          vec3 base = (modelMatrix * vec4(0., 0., 0., 1.)).xyz;
        #endif
        wp = modelMatrix * wp;
        float hh = ${mode === 0 ? 'clamp(position.y, 0., 1.6)' : '1.'};
        float ph = dot(base.xz, vec2(.37, .23));
        float sw = sin(uT * 1.6 + ph) * .5 + sin(uT * 2.9 + ph * 1.7) * .22 + sin(uT * .45 + ph * .3) * .3 + .5;
        vec2 off = uWind.xz * sw * (.1 + uGust) * hh * hh * uAmp;
        ${mode === 0 ? 'vec2 dp = base.xz - uP.xz; float dl = length(dp); if (dl < 1.15) off += normalize(dp + 1e-4) * (1.15 - dl) * .6 * hh * hh;' : ''}
        wp.xz += off; wp.y -= dot(off, off) * .4 * hh;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;`); };
    for (const m of [mat, mat.userData.depth]) if (m) { m.onBeforeCompile = f; m.customProgramCacheKey = () => 'sway' + mode + amp; } };
  for (const k in C) sway(C[k], k === 'tuft' || k === 'grass' ? 1.4 : 1);
  sway(climbRose, .25); sway(climbWhite, .25); sway(climbWis, .5); sway(treeM, .35, 1); sway(O._leafM, .35, 1);

  /* =========================================================== rain with real fall speed, wind drift, splashes and pond rings */
  const RN = 3200, rainPos = new Float32Array(RN * 6), drops = new Float32Array(RN * 3); const rainG = new THREE.BufferGeometry(); rainG.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  for (let i = 0; i < RN; i++) { drops[i * 3] = rr(-24, 24); drops[i * 3 + 1] = rr(0, 22); drops[i * 3 + 2] = rr(-24, 24); }
  const rainM = new THREE.LineBasicMaterial({ color: 0xc8d4dc, transparent: true, opacity: 0, depthWrite: false }); const rainL = new THREE.LineSegments(rainG, rainM); rainL.frustumCulled = false; rainL.userData.dyn = true; rainL.userData.noAO = true; scene.add(rainL);
  const SPN = 260, splashM = new THREE.MeshBasicMaterial({ color: 0xe8eef2, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide });
  const splash = new THREE.InstancedMesh(new THREE.RingGeometry(.7, 1, 16).rotateX(-PI / 2), splashM, SPN); splash.frustumCulled = false; splash.userData.dyn = true; splash.userData.noAO = true; scene.add(splash);
  const spl = Array.from({ length: SPN }, () => ({ x: 0, y: -9, z: 0, t: 9, s: .1 })); let splI = 0;
  const addSplash = (x, y, z, s = .14) => { const q = spl[splI++ % SPN]; q.x = x; q.y = y; q.z = z; q.t = 0; q.s = s; };
  const inPond = (x, z) => Math.hypot((x + 25) / 1.15, z - 6) < 4.6, inBasin = (x, z) => Math.hypot(x - FX, z - FZ) < 2.9;
  // puddles that appear on the gravel as it soaks
  const pudA = T.tex(cv(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(.55, '#ddd'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(64 + Math.cos(i) * (44 + r() * 20), 64 + Math.sin(i) * (44 + r() * 20), 6 + r() * 10, 0, 7); g.fill(); } }), { srgb: false });
  const pudM = new THREE.MeshStandardMaterial({ color: 0x6a6e70, roughness: .02, metalness: .4, transparent: true, opacity: 0, alphaMap: pudA, depthWrite: false, envMapIntensity: 2 });
  { const pl = []; for (let i = 0; i < 34; i++) { const z = rr(-15, 32), x = rr(-1.4, 1.4); pl.push(mtx(x, .022, z, r() * PI, rr(.35, .9), 1, rr(.25, .6))); } for (let i = 0; i < 12; i++) { const a = r() * PI * 2, d = rr(3.8, 5.8); pl.push(mtx(FX + Math.cos(a) * d, .022, FZ + Math.sin(a) * d, r() * PI, rr(.4, .9), 1, rr(.3, .6))); } for (let i = 0; i < 10; i++) pl.push(mtx(rr(-12, 12), .022, rr(-20, -16.5), r() * PI, rr(.4, 1), 1, rr(.3, .6)));
    const im = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-PI / 2), pudM, pl.length); pl.forEach((m, i) => im.setMatrixAt(i, m)); im.receiveShadow = true; im.userData.dyn = true; im.userData.noAO = true; im.renderOrder = 1; scene.add(im); }

  /* =========================================================== fountain spray: ballistic droplets under gravity and wind */
  const FN = 520, fPos = new Float32Array(FN * 3), fVel = new Float32Array(FN * 3); const fG = new THREE.BufferGeometry(); fG.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fRespawn = (i) => { const k = r(), a = r() * PI * 2; if (k < .45) { fPos.set([FX, 4.45, FZ], i * 3); const sp = rr(.5, 1.1); fVel.set([Math.cos(a) * sp, rr(2.1, 2.9), Math.sin(a) * sp], i * 3); }
    else if (k < .7) { fPos.set([FX + Math.cos(a) * .86, 3.28, FZ + Math.sin(a) * .86], i * 3); fVel.set([Math.cos(a) * .35, rr(-.1, .2), Math.sin(a) * .35], i * 3); }
    else { fPos.set([FX + Math.cos(a) * 1.6, 2.04, FZ + Math.sin(a) * 1.6], i * 3); fVel.set([Math.cos(a) * .45, rr(-.1, .2), Math.sin(a) * .45], i * 3); } };
  for (let i = 0; i < FN; i++) { fRespawn(i); fPos[i * 3 + 1] -= r() * 2.5; }
  const fPts = new THREE.Points(fG, new THREE.PointsMaterial({ color: 0xf2f8fb, size: .045, transparent: true, opacity: .75, depthWrite: false })); fPts.frustumCulled = false; fPts.userData.dyn = true; fPts.userData.noAO = true; scene.add(fPts);

  /* =========================================================== petals and leaves carried by the wind, settling on the ground */
  const PN = 180, petals = Array.from({ length: PN }, () => ({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), rot: new THREE.Euler(), sp: new THREE.Vector3(), rest: 99 }));
  const petalIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(.05, .04), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .7, side: THREE.DoubleSide }), PN); petalIM.frustumCulled = false; petalIM.userData.dyn = true; petalIM.userData.noAO = true; scene.add(petalIM);
  { const cols = [0xf4b8c8, 0xffffff, 0xe88aa6, 0xfbe4ea, 0x9a7ac8, 0x8aa05a]; const c = new THREE.Color(); for (let i = 0; i < PN; i++) petalIM.setColorAt(i, c.setHex(cols[i % cols.length])); }
  const SRC = [[0, 4.2, 27.6], [0, 4.2, 21.6], [-1.5, 4, -19], [1.5, 4, -19], [-20, 3.5, 25], [-28, 3.5, 26], [17, 3.5, 27.5], [-11, 1.5, -2.3], [-6, 1.5, -2.3], [12, 1, 10], [20, 1, 4]];
  const petalSpawn = (q) => { const s = SRC[Math.floor(r() * SRC.length)]; q.p.set(s[0] + rr(-1.6, 1.6), s[1] + rr(-.6, .6), s[2] + rr(-.6, .6)); q.v.set(0, 0, 0); q.sp.set(rr(-6, 6), rr(-6, 6), rr(-6, 6)); q.rest = 0; };
  petals.forEach((q) => { petalSpawn(q); q.p.y = rr(.02, 3); });

  /* =========================================================== rainbow after the rain */
  const bowM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uA: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vU; uniform float uA; vec3 hue(float h){ return clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); } void main(){ float t = vU.y; vec3 c = hue(t * .8); float a = smoothstep(0., .15, t) * (1. - smoothstep(.85, 1., t)) * uA * .35; if (a < .002) discard; gl_FragColor = vec4(c, a); }' });
  { const g = new THREE.RingGeometry(150, 162, 96, 1, 0, PI); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setY(i, (Math.hypot(p.getX(i), p.getY(i)) - 150) / 12);
    const bow = new THREE.Mesh(g, bowM); bow.position.set(-SUN.x * 220, -30, -SUN.z * 220); bow.lookAt(0, -30, 0); bow.userData.dyn = true; bow.renderOrder = -1; bow.visible = false; O.bow = bow; scene.add(bow); }

  /* =========================================================== the weather engine */
  const WX = {
    clear: { n: '晴', cover: .25, over: 0, dark: 0, sun: 2.5, hemi: .55, fogN: 70, fogF: 330, fogC: 0xdde4e4, wind: .22, rain: 0, env: .55 },
    cloud: { n: '多雲', cover: .68, over: .12, dark: 0, sun: 2.0, hemi: .62, fogN: 60, fogF: 280, fogC: 0xd8dee0, wind: .42, rain: 0, env: .55 },
    overcast: { n: '陰', cover: 1, over: .78, dark: .2, sun: .45, hemi: .95, fogN: 40, fogF: 220, fogC: 0xc6cccf, wind: .5, rain: 0, env: .5 },
    rain: { n: '雨', cover: 1, over: .92, dark: .45, sun: .22, hemi: .8, fogN: 16, fogF: 140, fogC: 0xa9b1b5, wind: .75, rain: .6, env: .45 },
    storm: { n: '雷雨', cover: 1, over: 1, dark: .78, sun: .08, hemi: .6, fogN: 10, fogF: 105, fogC: 0x899196, wind: 1.25, rain: 1, env: .35 },
    fog: { n: '晨霧', cover: .3, over: .55, dark: .05, sun: 1.0, hemi: .9, fogN: 2, fogF: 46, fogC: 0xdadedd, wind: .06, rain: 0, env: .5 },
  };
  const NEXT = { clear: ['cloud', 'cloud', 'fog', 'clear'], cloud: ['clear', 'overcast', 'overcast'], overcast: ['rain', 'cloud', 'rain'], rain: ['storm', 'overcast', 'clear'], storm: ['rain'], fog: ['clear', 'cloud'] };
  const cur = Object.assign({}, WX.clear), fogC = new THREE.Color(0xdde4e4), tmpC = new THREE.Color(), SUNC = new THREE.Color(0xffe7c4), GREYC = new THREE.Color(0xc8ccd4);
  const W = { k: 'clear', tLeft: 90, hold: 0, wet: 0, bow: 0, flash: 0, nextFlash: 8, envT: 0, last: '' };
  const WET = [[O.groundM, .95, .55], [gravel, 1, .3], [honey, .88, .35], [dress, .8, .3], [stone, .9, .3], [rubble, .95, .4], [slate, .7, .2], [woodM, .9, .45]].filter(x => x[0]).map(([m, r0, r1]) => ({ m, r0, r1, c0: m.color.clone() }));
  O.setWeather = (k, hold = 240, instant = false) => { if (!WX[k]) return; if (W.k === 'rain' || W.k === 'storm') W.bow = k === 'clear' || k === 'cloud' ? 1 : W.bow; W.k = k; W.hold = hold; W.tLeft = hold; if (instant) { Object.assign(cur, WX[k]); fogC.setHex(WX[k].fogC); W.envT = 0; } };
  O.nextWeather = () => { const ks = Object.keys(WX); O.setWeather(ks[(ks.indexOf(W.k) + 1) % ks.length], 240); return WX[W.k].n; };
  O.wxName = () => WX[W.k].n; O.rainAmt = 0; O.weather = W;
  let player = null, camP = null, lastPP = new THREE.Vector3(), stepT = 0;
  O.anim.push((t, dt) => {
    dt = Math.min(dt || .016, .05); WU.uT.value = t;
    player = O.getPlayer ? O.getPlayer() : null; camP = O.getCam ? O.getCam() : null;
    // scheduler
    W.tLeft -= dt; if (W.tLeft <= 0) { const opts = NEXT[W.k]; const nk = opts[Math.floor(r() * opts.length)]; if ((W.k === 'rain' || W.k === 'storm') && (nk === 'clear' || nk === 'cloud')) W.bow = 1; W.k = nk; W.tLeft = rr(70, 150); }
    // smooth transition of every parameter (~10 s)
    const T = WX[W.k], kk = 1 - Math.exp(-dt / 6); for (const key of ['cover', 'over', 'dark', 'sun', 'hemi', 'fogN', 'fogF', 'wind', 'rain', 'env']) cur[key] += (T[key] - cur[key]) * kk; fogC.lerp(tmpC.setHex(T.fogC), kk);
    O.rainAmt = cur.rain;
    // gusty wind
    const gust = cur.wind * (.65 + .35 * Math.sin(t * .37) * Math.sin(t * .91 + 1.3) + .25 * Math.max(0, Math.sin(t * .23 + 2)));
    WU.uGust.value = gust; WU.uWind.value.set(.86, 0, .5).multiplyScalar(.6 + gust);
    if (player) WU.uP.value.copy(player);
    // sky, sun with drifting cloud shadows, fog, hemisphere, env
    const u = skyM.uniforms; u.uCover.value = cur.cover; u.uOver.value = cur.over; u.uDark.value = cur.dark;
    const shade = THREE.MathUtils.smoothstep(Math.sin(t * .11) * .5 + Math.sin(t * .047 + 2) * .5, -.1, .5) * THREE.MathUtils.clamp((cur.cover - .3) * 1.6, 0, .75);
    sun.intensity = cur.sun * (1 - shade); sun.color.copy(SUNC).lerp(GREYC, cur.over);
    hemi.intensity = cur.hemi; hemi.color.setHex(0xd8e6ff).lerp(GREYC, cur.over);
    scene.fog.near = cur.fogN; scene.fog.far = cur.fogF; scene.fog.color.copy(fogC); scene.environmentIntensity = cur.env;
    winM.emissiveIntensity = .55 + cur.dark * .9 + (1 - sun.intensity / 2.5) * .3; if (O.lampM) O.lampM.emissiveIntensity = .12 + cur.dark * 1.4 + Math.max(0, 1 - sun.intensity / 1.6) * .6;
    W.envT -= dt; const sig = (cur.over * 10 | 0) + ':' + (cur.dark * 10 | 0) + ':' + (cur.cover * 10 | 0); if (W.envT <= 0 && sig !== W.last) { W.last = sig; W.envT = 3; regenEnv(); }
    // lightning in storms
    if (W.k === 'storm' || cur.dark > .65) { W.nextFlash -= dt; if (W.nextFlash <= 0) { W.flash = 1; W.nextFlash = rr(5, 16); if (O.onThunder) setTimeout(O.onThunder, 400 + r() * 2200); } }
    W.flash = Math.max(0, W.flash - dt * 3.5); const fl = W.flash * (W.flash > .55 || W.flash < .3 ? 1 : .2); u.uFlash.value = fl * .9; hemi.intensity += fl * 3;
    // soak and dry: wet surfaces darken and turn glossy, puddles form on gravel
    W.wet = THREE.MathUtils.clamp(W.wet + (cur.rain > .08 ? cur.rain * .05 : -.011) * dt, 0, 1);
    for (const q of WET) { q.m.roughness = THREE.MathUtils.lerp(q.r0, q.r1, W.wet); q.m.color.copy(q.c0).multiplyScalar(1 - .28 * W.wet); }
    pudM.opacity = THREE.MathUtils.smoothstep(W.wet, .3, .8) * .6; if (O.pollen) O.pollen.visible = cur.rain < .1 && cur.fogF > 80;
    waterM.normalScale.setScalar(.3 + cur.rain * .7 + gust * .25); waterNormal.offset.x += dt * (.004 + gust * .02);
    // rainbow fades in once the rain clears and the sun returns
    if (W.bow > 0) W.bow = Math.max(0, W.bow - dt / 90); bowM.uniforms.uA.value = Math.max(0, W.bow * THREE.MathUtils.clamp(sun.intensity / 2 - .2, 0, 1) * (1 - cur.rain * 3)); if (O.bow) O.bow.visible = bowM.uniforms.uA.value > .01;
    // rain: terminal velocity ~9 m/s, pushed by the wind, splashing on the ground and ringing the water
    const active = Math.floor(RN * Math.min(1, cur.rain * 1.1)); rainM.opacity = Math.min(.42, cur.rain * .6); rainL.visible = active > 10; rainG.setDrawRange(0, active * 2);
    if (rainL.visible) { const cx = camP ? camP.x : 0, cz = camP ? camP.z : 0, wx = WU.uWind.value.x * 2.2, wz = WU.uWind.value.z * 2.2, vy = -9 - cur.rain * 2;
      for (let i = 0; i < active; i++) { const j = i * 3; let x = drops[j] + wx * dt, y = drops[j + 1] + vy * dt, z = drops[j + 2] + wz * dt;
        if (y < 0) { const gx = x, gz = z; if (i % 3 === 0) { const w2 = inPond(gx, gz) || inBasin(gx, gz); addSplash(gx, w2 ? (inBasin(gx, gz) ? .52 : .08) : .03, gz, w2 ? .3 : .1); } x = cx + rr(-24, 24); z = cz + rr(-24, 24); y = 18 + r() * 6; }
        if (x - cx > 25) x -= 50; else if (x - cx < -25) x += 50; if (z - cz > 25) z -= 50; else if (z - cz < -25) z += 50;
        drops[j] = x; drops[j + 1] = y; drops[j + 2] = z; const k6 = i * 6; rainPos[k6] = x; rainPos[k6 + 1] = y; rainPos[k6 + 2] = z; rainPos[k6 + 3] = x - wx * .05; rainPos[k6 + 4] = y - vy * .05; rainPos[k6 + 5] = z - wz * .05; }
      rainG.attributes.position.needsUpdate = true; }
    // footsteps splash once the ground is wet
    if (player) { const sp = player.distanceTo(lastPP) / dt; lastPP.copy(player); stepT -= dt; if (W.wet > .35 && sp > 1 && sp < 20 && stepT <= 0 && player.y < .1) { stepT = .28; addSplash(player.x + rr(-.1, .1), .03, player.z + rr(-.1, .1), .22); } }
    for (let i = 0; i < SPN; i++) { const q = spl[i]; q.t += dt; const life = q.s > .2 ? .9 : .35, a = q.t / life; if (a >= 1) tmp.scale.setScalar(0); else tmp.scale.setScalar(q.s * (.3 + a * 1.4)); tmp.position.set(q.x, q.y, q.z); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); splash.setMatrixAt(i, tmp.matrix); }
    splash.instanceMatrix.needsUpdate = true; splashM.opacity = .55;
    // fountain droplets
    for (let i = 0; i < FN; i++) { const j = i * 3; fVel[j + 1] -= 9.8 * dt; fVel[j] += WU.uWind.value.x * .5 * dt; fVel[j + 2] += WU.uWind.value.z * .5 * dt; fPos[j] += fVel[j] * dt; fPos[j + 1] += fVel[j + 1] * dt; fPos[j + 2] += fVel[j + 2] * dt;
      const d = Math.hypot(fPos[j] - FX, fPos[j + 2] - FZ); if ((d < 1.5 && fPos[j + 1] < 2.0 && fPos[j + 1] > 1.6 && fVel[j + 1] < 0) || fPos[j + 1] < .52) { if (i % 9 === 0 && d < 3) addSplash(fPos[j], fPos[j + 1] < .6 ? .52 : 2.02, fPos[j + 2], .12); fRespawn(i); } }
    fG.attributes.position.needsUpdate = true;
    // petals: gravity with drag, pushed by gusts, fluttering, settling and resting before lifting again
    const wv = WU.uWind.value; for (let i = 0; i < PN; i++) { const q = petals[i];
      if (q.p.y <= .015) { q.rest += dt; q.p.y = .012; if (gust > .9 && r() < dt * .5) { q.p.y = .05; q.v.set(wv.x, .8, wv.z); } if (q.rest > 9) petalSpawn(q); }
      else { const drag = 2.2; q.v.x += ((wv.x * (1 + gust) * 1.1) - q.v.x) * drag * dt + Math.sin(t * 3 + i) * .4 * dt; q.v.z += ((wv.z * (1 + gust) * 1.1) - q.v.z) * drag * dt + Math.cos(t * 2.7 + i) * .4 * dt;
        q.v.y += (-9.8 * (1 + cur.rain * 2) * .05 - q.v.y) * 3 * dt + Math.sin(t * 4 + i * 1.7) * .3 * dt; q.p.addScaledVector(q.v, dt); q.rot.x += q.sp.x * dt; q.rot.y += q.sp.y * dt; q.rot.z += q.sp.z * dt;
        if (Math.abs(q.p.x) > 34 || Math.abs(q.p.z) > 34) petalSpawn(q); }
      tmp.position.copy(q.p); if (q.p.y <= .015) tmp.rotation.set(-PI / 2, 0, q.rot.z); else tmp.rotation.copy(q.rot); tmp.scale.setScalar(1); tmp.updateMatrix(); petalIM.setMatrixAt(i, tmp.matrix); }
    petalIM.instanceMatrix.needsUpdate = true;
  });

  /* =========================================================== living details: smoke, mist, butterflies, bees, birds, swans, flag, balloons, glints, lightning */
  const softT = T.tex(cv(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), { srgb: false });
  // instanced camera-facing puffs (chimney smoke, pond & meadow mist) in one draw call
  const PUFF = 260, pOff = new Float32Array(PUFF * 3), pSA = new Float32Array(PUFF * 3), pg = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  pg.index = quad.index; pg.setAttribute('position', quad.attributes.position); pg.setAttribute('uv', quad.attributes.uv); pg.setAttribute('aOff', new THREE.InstancedBufferAttribute(pOff, 3)); pg.setAttribute('aSA', new THREE.InstancedBufferAttribute(pSA, 3)); pg.instanceCount = PUFF;
  const puffM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: softT }, uLit: { value: 1 } }]),
    vertexShader: 'attribute vec3 aOff; attribute vec3 aSA; varying vec2 vUv; varying float vA, vC;\n#include <fog_pars_vertex>\nvoid main(){ vUv = uv; vA = aSA.y; vC = aSA.z; vec4 mvPosition = viewMatrix * vec4(aOff, 1.); mvPosition.xy += position.xy * aSA.x; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: 'uniform sampler2D uMap; uniform float uLit; varying vec2 vUv; varying float vA, vC;\n#include <fog_pars_fragment>\nvoid main(){ float a = texture2D(uMap, vUv).a * vA; if (a < .003) discard; gl_FragColor = vec4(mix(vec3(.5, .5, .53), vec3(.97, .97, .96), vC) * uLit, a);\n#include <fog_fragment>\n}' });
  const puffMesh = new THREE.Mesh(pg, puffM); puffMesh.frustumCulled = false; puffMesh.userData.dyn = true; puffMesh.userData.noAO = true; puffMesh.renderOrder = 2; scene.add(puffMesh);
  const puffs = Array.from({ length: PUFF }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), age: 9, life: 1, s0: 1, s1: 2, a: .3, c: 1 })); let puffI = 0;
  const emit = (x, y, z, vx, vy, vz, life, s0, s1, a, c) => { const q = puffs[puffI++ % PUFF]; q.p.set(x, y, z); q.v.set(vx, vy, vz); q.age = 0; q.life = life; q.s0 = s0; q.s1 = s1; q.a = a; q.c = c; };
  const CHIM = [[-6.3, 15.8, -24.5], [6.3, 15.8, -24.5], [-12.6, 14.4, -24], [12.6, 14.4, -24], [-5.95, 6.7, 25.5], [11.6, 6.7, 25.5], [27, 6.7, 27.7], [25.9, 6.7, -27]]; const chimAcc = CHIM.map(() => r());

  // butterflies that visit the flowers and rest on them
  const wingT = T.tex(cv(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(30, 22, 30, 20, -.25, 0, 7); g.fill(); g.beginPath(); g.ellipse(22, 46, 18, 16, .4, 0, 7); g.fill(); g.fillStyle = 'rgba(20,15,10,.85)'; g.beginPath(); g.ellipse(46, 14, 12, 7, -.3, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(50, 13, 3, 0, 7); g.fill(); g.strokeStyle = 'rgba(30,20,10,.6)'; g.lineWidth = 1.5; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(2, 32); g.lineTo(60 - k * 6, 6 + k * 11); g.stroke(); } }), { srgb: true });
  const wingM = new THREE.MeshStandardMaterial({ map: wingT, alphaTest: .4, side: THREE.DoubleSide, roughness: .6 });
  const wingG = new THREE.PlaneGeometry(1, 1).translate(.5, .5, 0).rotateX(-PI / 2);
  const BN = 30, bL = new THREE.InstancedMesh(wingG, wingM, BN), bR = new THREE.InstancedMesh(wingG, wingM, BN); for (const m of [bL, bR]) { m.frustumCulled = false; m.userData.dyn = true; m.userData.noAO = true; scene.add(m); }
  const flowerSpots = []; for (const k of ['peony', 'peonyW', 'hydB', 'hydW', 'lav', 'daisy', 'cone', 'rose', 'roseB', 'salvia']) for (const m of (plants[k] || [])) { if (r() < .35) { const e = m.elements; flowerSpots.push(new THREE.Vector3(e[12], e[13] + (e[5] || 1) * .85, e[14])); } }
  { const cols = [0xff9b3a, 0xfff6e0, 0x7fb0ff, 0xffe066, 0xf6a6d0, 0xd9c0ff]; const c = new THREE.Color(); for (let i = 0; i < BN; i++) { c.setHex(cols[i % cols.length]); bL.setColorAt(i, c); bR.setColorAt(i, c); } }
  const flies = Array.from({ length: BN }, () => ({ p: flowerSpots.length ? flowerSpots[Math.floor(r() * flowerSpots.length)].clone().add(new THREE.Vector3(0, .5, 0)) : new THREE.Vector3(), tg: null, rest: 0, h: r() * 7, ph: r() * 7, sz: rr(.07, .1) }));
  // bees over the lavender
  const BEE = 70, beeP = new Float32Array(BEE * 3), beeH = Array.from({ length: BEE }, () => [rr(7.5, 29.5), rr(-.5, 20.5), r() * 7]); const beeG = new THREE.BufferGeometry(); beeG.setAttribute('position', new THREE.BufferAttribute(beeP, 3));
  const bees = new THREE.Points(beeG, new THREE.PointsMaterial({ color: 0x3a2a08, size: .035 })); bees.frustumCulled = false; bees.userData.dyn = true; bees.userData.noAO = true; scene.add(bees);
  // a flock of birds wheeling over the estate
  const birdM = new THREE.MeshBasicMaterial({ color: 0x2a2a2e, side: THREE.DoubleSide, fog: true }), birdG = new THREE.BufferGeometry(); birdG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.12, 0, 0, .12, .5, 0, .02], 3)); birdG.computeVertexNormals();
  const FN2 = 16, wL = new THREE.InstancedMesh(birdG, birdM, FN2), wR = new THREE.InstancedMesh(birdG, birdM, FN2); for (const m of [wL, wR]) { m.frustumCulled = false; m.userData.dyn = true; m.userData.noAO = true; scene.add(m); }
  const flock = Array.from({ length: FN2 }, (_, i) => ({ off: new THREE.Vector3(-Math.floor((i + 1) / 2) * 1.6, rr(-.6, .6), (i % 2 ? 1 : -1) * Math.floor((i + 1) / 2) * 1.3), ph: r() * 7 }));
  // swans gliding on the pond, leaving a wake
  const swans = []; { const white = M({ color: 0xf8f6f0, roughness: .55 }), beak = M({ color: 0xe0782a, roughness: .5 }), blk = M({ color: 0x111111 });
    for (let k = 0; k < 2; k++) { const g = new THREE.Group(); g.userData.dyn = true; scene.add(g);
      const body = new THREE.Mesh(new THREE.SphereGeometry(.32, 18, 12).scale(1.5, .7, .9), white); body.position.y = .12; body.castShadow = true; g.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(.16, .32, 10).rotateZ(PI / 2 + .5), white); tail.position.set(-.5, .22, 0); g.add(tail);
      const neck = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(.35, .2, 0), new THREE.Vector3(.48, .45, 0), new THREE.Vector3(.4, .72, 0), new THREE.Vector3(.5, .86, 0)]), 16, .05, 8), white); neck.castShadow = true; g.add(neck);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8).scale(1.3, 1, 1), white); head.position.set(.53, .87, 0); g.add(head);
      const bk = new THREE.Mesh(new THREE.ConeGeometry(.03, .13, 8).rotateZ(-PI / 2), beak); bk.position.set(.65, .85, 0); g.add(bk); const ey = new THREE.Mesh(new THREE.SphereGeometry(.015, 6, 4), blk); ey.position.set(.57, .9, .055); g.add(ey);
      swans.push({ g, ph: k * 2.7, rx: 2.8 - k * .7, rz: 2.2 - k * .5, wake: 0, last: new THREE.Vector3() }); } }
  // AROMAKER house flag on the main ridge, rippling with the wind
  { const poleY = 12.2; add(new THREE.CylinderGeometry(.05, .07, 4.4, 8), M({ color: 0xeeeeea, roughness: .4 }), 0, poleY + 2.2, -24.5); add(new THREE.SphereGeometry(.1, 10, 8), M({ color: 0xc9a25a, metalness: 1, roughness: .3 }), 0, poleY + 4.45, -24.5);
    const flagT = T.tex(cv(512, 296, (g, w, h) => { g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9a25a'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = '#e8d3a0'; g.textAlign = 'center'; g.font = '600 70px "Cormorant Garamond", serif'; g.fillText('AROMAKER', w / 2, h / 2 + 10); g.font = '500 28px "Cormorant Garamond", serif'; g.fillText('L O N D O N', w / 2, h / 2 + 58); }));
    const flagM = M({ map: flagT, side: THREE.DoubleSide, roughness: .85 });
    flagM.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, WU); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uGust;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fu = uv.x; float amp = .06 + uGust * .22; transformed.z += (sin(fu * 7. - uT * (5. + uGust * 6.)) * .6 + sin(fu * 13. - uT * 9. + uv.y * 3.) * .25) * amp * fu * 1.4; transformed.y -= fu * fu * .45 * max(0., .6 - uGust); transformed.x -= fu * fu * .25 * max(0., .6 - uGust);'); };
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5, 28, 12).translate(1.3, -.75, 0), flagM); fl.position.set(0, poleY + 4.3, -24.5); fl.rotation.y = -Math.atan2(.5, .86); fl.castShadow = true; fl.userData.dyn = true; scene.add(fl); }
  // hot-air balloons drifting over the Cotswold hills
  const balloons = []; { const prof = [[0, -1.2], [.35, -1.1], [.9, -.6], [1.35, .2], [1.55, 1.1], [1.45, 1.9], [1.05, 2.55], [.5, 2.9], [0, 3]].map(([a, b]) => new THREE.Vector2(a * 5, b * 5));
    for (const [cols, x, y, z] of [[['#c8323a', '#f2e6c8', '#2a4a8a'], -40, 62, -150], [['#1f3a2c', '#e8d3a0', '#1f3a2c'], 90, 78, -120], [['#f0a030', '#d8304a', '#f6e8b0'], -150, 70, -60]]) {
      const tx = T.tex(cv(256, 64, (g, w, h) => { for (let i = 0; i < 12; i++) { g.fillStyle = cols[i % 3]; g.fillRect(i * w / 12, 0, w / 12 + 1, h); } }));
      const g = new THREE.Group(); g.position.set(x, y, z); g.userData.dyn = true; scene.add(g);
      const env = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), new THREE.MeshStandardMaterial({ map: tx, roughness: .7 })); g.add(env);
      const bas = new THREE.Mesh(RB(1.6, 1.2, 1.6), M({ color: 0x8a6a40, roughness: .9 })); bas.position.y = -9.6; g.add(bas);
      const rp = []; for (const [a, b] of [[-.75, -.75], [.75, -.75], [-.75, .75], [.75, .75]]) rp.push(a, -9, b, a * 2.4, -6, b * 2.4); const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x3a3028 })));
      const burn = new THREE.Mesh(new THREE.SphereGeometry(.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0 })); burn.position.y = -7.5; g.add(burn);
      balloons.push({ g, burn, bob: r() * 7, nextBurn: rr(2, 8) }); } }
  // sun glints dancing on the water
  const GL = 60, glP = new Float32Array(GL * 3), glG = new THREE.BufferGeometry(); glG.setAttribute('position', new THREE.BufferAttribute(glP, 3));
  const glM = new THREE.PointsMaterial({ color: 0xffffff, size: .09, map: softT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); const glints = new THREE.Points(glG, glM); glints.frustumCulled = false; glints.userData.dyn = true; glints.userData.noAO = true; scene.add(glints);
  // lightning bolt geometry, rebuilt for each strike
  const boltM = new THREE.MeshBasicMaterial({ color: 0xeef3ff, transparent: true, opacity: 0, fog: false, depthWrite: false }); let bolt = null, lastFlash = 0;
  const strike = () => { if (bolt) { scene.remove(bolt); bolt.geometry.dispose(); } const a = r() * PI * 2, d = rr(90, 150), x0 = Math.cos(a) * d, z0 = Math.sin(a) * d; const parts = [];
    const branch = (sx, sy, sz, steps, rad) => { const pts = [new THREE.Vector3(sx, sy, sz)]; let x = sx, y = sy, z = sz; for (let i = 0; i < steps; i++) { x += rr(-5, 5); z += rr(-5, 5); y -= rr(4, 8); pts.push(new THREE.Vector3(x, Math.max(y, hy(x, z)), z)); if (y <= 0) break; if (rad > .3 && r() < .18) branch(x, y, z, 5, rad * .5); }
      parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), pts.length * 3, rad, 4)); };
    branch(x0, 110, z0, 30, .7); bolt = new THREE.Mesh(mergeGeometries(parts), boltM); bolt.userData.dyn = true; bolt.userData.noAO = true; scene.add(bolt); };

  O.anim.push((t, dt) => {
    dt = Math.min(dt || .016, .05); const wv = WU.uWind.value, gust = WU.uGust.value, sunny = THREE.MathUtils.clamp(sun.intensity / 2.2, 0, 1), dry = cur.rain < .05, cam = O.getCam ? O.getCam() : null;
    // smoke from every chimney, bent by the wind; mist over the pond and meadows in fog or after rain
    CHIM.forEach((c, i) => { chimAcc[i] += dt * (i < 4 ? 2.2 : 1.4); while (chimAcc[i] > 1) { chimAcc[i]--; emit(c[0] + rr(-.15, .15), c[1], c[2] + rr(-.15, .15), wv.x * .3, rr(.5, .8), wv.z * .3, rr(5, 8), .5, rr(2.4, 3.6), .32 + cur.over * .15, .78); } });
    const mist = Math.max(THREE.MathUtils.clamp((90 - cur.fogF) / 60, 0, 1), W.wet * .6 * (1 - cur.rain));
    if (mist > .05 && r() < mist * dt * 18) { const k = r(); const [x, z] = k < .45 ? [-25 + rr(-5, 5), 6 + rr(-4, 4)] : k < .75 ? [rr(8, 29), rr(0, 20)] : [rr(-30, 30), rr(-12, 30)]; emit(x, rr(.2, .6), z, wv.x * .15, .015, wv.z * .15, rr(9, 15), 2, rr(5, 8), .13 * mist, 1); }
    for (let i = 0; i < PUFF; i++) { const q = puffs[i]; q.age += dt; const u = q.age / q.life; const j = i * 3; if (u >= 1) { pSA[j + 1] = 0; continue; }
      q.v.x += (wv.x * (q.c > .9 ? .3 : 1.1) - q.v.x) * .4 * dt; q.v.z += (wv.z * (q.c > .9 ? .3 : 1.1) - q.v.z) * .4 * dt; q.v.y *= 1 - .25 * dt; q.p.addScaledVector(q.v, dt);
      pOff[j] = q.p.x; pOff[j + 1] = q.p.y; pOff[j + 2] = q.p.z; pSA[j] = q.s0 + (q.s1 - q.s0) * Math.sqrt(u); pSA[j + 1] = q.a * Math.sin(Math.min(1, u * 4) * PI / 2) * (1 - u); pSA[j + 2] = q.c; }
    pg.attributes.aOff.needsUpdate = true; pg.attributes.aSA.needsUpdate = true; puffM.uniforms.uLit.value = .55 + sunny * .45 + hemi.intensity * .1;
    // butterflies: steer to a flower, flutter, rest with slow wing beats, then fly on; shelter (hide) in rain
    const bfOn = dry && sunny > .35 && cur.fogF > 60; bL.visible = bR.visible = bfOn && flowerSpots.length > 0;
    if (bL.visible) for (let i = 0; i < BN; i++) { const f = flies[i]; let flap;
      if (f.rest > 0) { f.rest -= dt; flap = .2 + Math.sin(t * 2 + f.ph) * .25; if (f.rest <= 0) f.tg = null; }
      else { if (!f.tg) f.tg = flowerSpots[Math.floor(r() * flowerSpots.length)]; const d = new THREE.Vector3().subVectors(f.tg, f.p); const dist = d.length();
        if (dist < .08) { f.rest = rr(2, 6); flap = .2; } else { const want = Math.atan2(d.x, d.z) + Math.sin(t * 3 + f.ph) * .8; f.h += Math.atan2(Math.sin(want - f.h), Math.cos(want - f.h)) * Math.min(1, dt * 3); const sp = Math.min(1.4, .3 + dist);
          f.p.x += Math.sin(f.h) * sp * dt + wv.x * gust * .3 * dt; f.p.z += Math.cos(f.h) * sp * dt + wv.z * gust * .3 * dt; f.p.y += (f.tg.y + (dist > 1 ? .6 : 0) - f.p.y) * dt * 1.5 + Math.sin(t * 9 + f.ph) * .4 * dt; flap = .9 + Math.sin(t * 22 + f.ph) * .8; } }
      for (const [m, s] of [[bL, 1], [bR, -1]]) { tmp.position.copy(f.p); tmp.rotation.set(0, f.h, s * flap, 'YXZ'); tmp.scale.set(f.sz * s, 1, f.sz); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); } }
    bL.instanceMatrix.needsUpdate = bR.instanceMatrix.needsUpdate = true;
    // bees
    bees.visible = dry && sunny > .4; if (bees.visible) { for (let i = 0; i < BEE; i++) { const b = beeH[i]; if (r() < dt * .3) { b[0] = rr(7.5, 29.5); b[1] = rr(-.5, 20.5); } const j = i * 3; const tt = t * 2.3 + b[2]; beeP[j] = b[0] + Math.sin(tt * 3.1) * .35 + Math.sin(tt * 7.3) * .05; beeP[j + 1] = .75 + Math.sin(tt * 2.2) * .12; beeP[j + 2] = b[1] + Math.cos(tt * 2.6) * .35; } beeG.attributes.position.needsUpdate = true; }
    // bird flock
    const flyOn = cur.rain < .2 && cur.fogF > 70; wL.visible = wR.visible = flyOn;
    if (flyOn) { const la = t * .045, lx = Math.cos(la) * 70, lz = Math.sin(la) * 55 - 20, ly = 32 + Math.sin(t * .2) * 4, hd = Math.atan2(-Math.sin(la) * 70, Math.cos(la) * 55);
      for (let i = 0; i < FN2; i++) { const b = flock[i], o = b.off; const ch = Math.cos(hd), sh = Math.sin(hd); const fx = lx + o.x * sh + o.z * ch + Math.sin(t * .7 + b.ph) * .5, fz = lz + o.x * ch - o.z * sh + Math.cos(t * .6 + b.ph) * .5, fy = ly + o.y + Math.sin(t * 1.3 + b.ph) * .4;
        const glide = Math.sin(t * .5 + b.ph) > .4, fl = glide ? .12 : Math.sin(t * 11 + b.ph) * .7;
        for (const [m, s] of [[wL, 1], [wR, -1]]) { tmp.position.set(fx, fy, fz); tmp.rotation.set(0, hd + (s < 0 ? PI : 0), 0, 'YXZ'); tmp.rotation.z = fl * s * (s < 0 ? -1 : 1); tmp.scale.setScalar(1.3); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); } }
      wL.instanceMatrix.needsUpdate = wR.instanceMatrix.needsUpdate = true; }
    // swans
    for (const S2 of swans) { const a = t * .06 + S2.ph, x = -25 + Math.cos(a) * S2.rx, z = 6 + Math.sin(a) * S2.rz; S2.g.position.set(x, .06 + Math.sin(t * 1.3 + S2.ph) * .015, z); S2.g.rotation.y = -Math.atan2(Math.cos(a) * S2.rz, -Math.sin(a) * S2.rx); S2.wake -= dt; if (S2.wake <= 0) { S2.wake = .55; addSplash(x - Math.cos(S2.g.rotation.y) * .5, .08, z + Math.sin(S2.g.rotation.y) * .5, .26); } }
    // balloons drift with the wind, burners flare now and then
    const balOn = cur.over < .45 && dry; for (const b of balloons) { b.g.visible = balOn; b.g.position.x += (.6 + wv.x * .8) * dt; b.g.position.z += wv.z * .3 * dt; if (b.g.position.x > 200) b.g.position.x = -200; b.g.position.y += Math.sin(t * .3 + b.bob) * .05 * dt * 10;
      b.nextBurn -= dt; if (b.nextBurn < 0) { b.nextBurn = rr(4, 10); b.burnT = 1.2; } b.burnT = Math.max(0, (b.burnT || 0) - dt); b.burn.material.opacity = b.burnT > 0 ? .6 + Math.random() * .4 : 0; }
    // water glints
    glints.visible = sunny > .45 && cur.rain < .1; if (glints.visible) { for (let i = 0; i < GL; i++) { const j = i * 3; if (r() < .25) { if (i < 18) { const a = r() * PI * 2, d = Math.sqrt(r()) * 2.8; glP[j] = FX + Math.cos(a) * d; glP[j + 1] = .53; glP[j + 2] = FZ + Math.sin(a) * d; } else { const a = r() * PI * 2, d = Math.sqrt(r()) * 4.4; glP[j] = -25 + Math.cos(a) * d * 1.1; glP[j + 1] = .09; glP[j + 2] = 6 + Math.sin(a) * d; } } } glG.attributes.position.needsUpdate = true; glM.opacity = .9 * sunny; }
    // lightning: a new bolt on each strike, flickering with the flash
    if (W.flash > .95 && lastFlash < .95) strike(); lastFlash = W.flash; boltM.opacity = W.flash > .02 ? Math.min(1, W.flash * 1.4) * (Math.random() < .85 ? 1 : .3) : 0; if (bolt) bolt.visible = boltM.opacity > 0;
  });

  O.bounds = (x, z) => [THREE.MathUtils.clamp(x, -33, 33), THREE.MathUtils.clamp(z, -33, 33)];
  O.update = (t, dt) => { for (const f of O.anim) f(t, dt); };
  try { mergeStatic(scene); } catch (e) { }
  return O;
}
