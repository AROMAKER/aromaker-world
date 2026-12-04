import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
const PI = Math.PI;

/* AROMAKER SKYWAY — a quiet electric air taxi (eVTOL) and its vertiports.
   Pearl-white teardrop fuselage, smoked wrap-around canopy, champagne-gold trim, four ducted rotors on swept booms,
   and a light ring that breathes while it waits and glows cyan in flight. */
export function buildAirTaxi() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xf4f2ee, roughness: .22, metalness: .15, clearcoat: 1, clearcoatRoughness: .06 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1a2630, roughness: .04, metalness: .6, clearcoat: 1, transparent: true, opacity: .92 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a25a, metalness: 1, roughness: .28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24282c, metalness: .6, roughness: .35 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: .9 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, par = body) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; par.add(o); return o; };
  // fuselage: a stretched capsule, nose toward +z
  { const prof = [[0, -2.1], [.18, -2.0], [.42, -1.5], [.66, -.6], [.74, .2], [.7, .9], [.52, 1.5], [.26, 1.95], [0, 2.1]].map(([a, b]) => new THREE.Vector2(a, b));
    add(new THREE.LatheGeometry(prof, 36).rotateX(PI / 2).scale(1, .78, 1), pearl, 0, 1.2, 0); }
  add(new THREE.SphereGeometry(.72, 32, 18, 0, PI * 2, 0, PI * .5).scale(.96, .62, 1.9), glass, 0, 1.36, .45);
  add(new THREE.TorusGeometry(.74, .03, 8, 48).rotateY(PI / 2).scale(1, .78, 2.4), gold, 0, 1.18, -.05);
  add(new THREE.BoxGeometry(.035, .38, .8), pearl, 0, 1.62, -1.55, -.6); // low swept tail fin
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.2, .04, .45), pearl, s * .62, 1.3, -1.65, 0, -s * .25, s * .08); // flat stabilisers
  // skids
  for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(.05, 2.2, 4, 10).rotateX(PI / 2), dark, s * .62, .1, 0); for (const z of [-.7, .7]) add(new THREE.CylinderGeometry(.035, .035, .5, 8), dark, s * .58, .36, z, 0, 0, s * .2); }
  // four swept booms with ducted rotors
  const rotors = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const bx = sx * 2.05, bz = sz * 1.45;
    const boom = new THREE.Mesh(new THREE.CapsuleGeometry(.09, 1.6, 4, 10).rotateZ(PI / 2), pearl); boom.position.set(sx * 1.15, 1.45, sz * .9); boom.rotation.y = -sx * sz * .55; boom.castShadow = true; body.add(boom);
    const duct = add(new THREE.TorusGeometry(.78, .09, 10, 40).rotateX(PI / 2), pearl, bx, 1.5, bz);
    add(new THREE.TorusGeometry(.7, .025, 6, 40).rotateX(PI / 2), gold, bx, 1.58, bz);
    const ring = add(new THREE.TorusGeometry(.8, .03, 6, 40).rotateX(PI / 2), glow, bx, 1.4, bz); ring.castShadow = false;
    const hub = new THREE.Group(); hub.position.set(bx, 1.52, bz); body.add(hub);
    add(new THREE.CylinderGeometry(.12, .12, .14, 14), dark, 0, 0, 0, 0, 0, 0, hub);
    for (let k = 0; k < 5; k++) { const b = add(new THREE.BoxGeometry(.66, .02, .12), dark, Math.cos(k / 5 * PI * 2) * .36, 0, Math.sin(k / 5 * PI * 2) * .36, 0, -k / 5 * PI * 2, .18, hub); b.castShadow = false; }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(.7, 32).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xcfd6dc, transparent: true, opacity: 0, depthWrite: false })); disc.position.y = .01; hub.add(disc);
    rotors.push({ hub, disc, ring }); void duct;
  }
  // underglow & nav lights
  const under = add(new THREE.TorusGeometry(.9, .04, 6, 48).rotateX(PI / 2).scale(1, 1, 1.7), glow, 0, .58, 0); under.castShadow = false;
  const navR = add(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b3b }), -2.85, 1.5, 1.45), navG = add(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0x3bff7a }), 2.85, 1.5, 1.45);
  const strobe = add(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }), 0, 2.22, -1.25);
  // logo on the flank
  const lg = T.tex(T.canvas(512, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#b8924c'; c.font = '600 64px "Cormorant Garamond", serif'; c.textAlign = 'center'; c.fillText('AROMAKER', w / 2, 74); c.font = '500 26px "Noto Sans TC", sans-serif'; c.fillText('S K Y W A Y', w / 2, 112); }));
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.3, .33), new THREE.MeshBasicMaterial({ map: lg, transparent: true, depthWrite: false })); p.position.set(s * .76, 1.08, -.55); p.rotation.y = s * PI / 2; body.add(p); }
  g.traverse(o => { if (o.isMesh) o.userData.dyn = true; }); g.userData.dyn = true;
  const T0 = { spin: 0, rpm: 0 };
  g.userData.taxi = {
    rotors, glow, under, strobe, body,
    // power 0 parked · 1 hover/flight
    update(t, dt, power, cruise = 0) {
      T0.rpm += (power - T0.rpm) * Math.min(1, dt * 1.6); T0.spin += T0.rpm * dt * 55;
      for (const r of rotors) { r.hub.rotation.y = T0.spin; r.disc.material.opacity = Math.min(.35, T0.rpm * .4); r.hub.rotation.x = cruise * .35; }
      glow.color.setHSL(.53 - (1 - T0.rpm) * .42, .85, .62 + Math.sin(t * 2) * .06 * (1 - T0.rpm)); glow.opacity = .55 + T0.rpm * .4 + Math.sin(t * 2.2) * .1 * (1 - T0.rpm);
      strobe.material.opacity = (t * 1.1 % 1) < .08 ? 1 : .05; navR.visible = navG.visible = T0.rpm > .05 || (t % 2) < 1.6;
      body.rotation.z = Math.sin(t * 1.3) * .015 * T0.rpm; body.position.y = Math.sin(t * 2.1) * .03 * T0.rpm;
    },
  };
  return g;
}

/* vertiport: a stone-and-glass landing pad with animated light rings, a curved glass shelter and a holo sign */
export function buildVertiport(label = 'AROMAKER SKYWAY') {
  const g = new THREE.Group(); g.userData.dyn = true;
  const stone = new THREE.MeshStandardMaterial({ color: 0xe6e0d4, roughness: .55, metalness: .05 }), dark = new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: .4, metalness: .5 });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, .22, 48), stone); pad.position.y = .11; pad.receiveShadow = true; pad.castShadow = true; g.add(pad);
  const deck = new THREE.Mesh(new THREE.CircleGeometry(3.15, 48).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: 0x2c3237, roughness: .35, metalness: .3 })); deck.position.y = .225; deck.receiveShadow = true; g.add(deck);
  const ringM = new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: .8, depthWrite: false });
  const rings = [2.9, 2.2, 1.5].map((r, i) => { const m = new THREE.Mesh(new THREE.RingGeometry(r - .05, r, 64).rotateX(-PI / 2), ringM.clone()); m.position.y = .23 + i * .001; g.add(m); return m; });
  const hT = T.tex(T.canvas(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = '#d8bb82'; c.lineWidth = 14; c.beginPath(); c.moveTo(70, 50); c.lineTo(70, 206); c.moveTo(186, 50); c.lineTo(186, 206); c.moveTo(70, 128); c.lineTo(186, 128); c.stroke(); }));
  const hm = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: hT, transparent: true, depthWrite: false })); hm.position.y = .232; g.add(hm);
  const edge = []; for (let k = 0; k < 16; k++) { const a = k / 16 * PI * 2, l = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, .1, 10), new THREE.MeshBasicMaterial({ color: 0xffd58a })); l.position.set(Math.cos(a) * 3.3, .27, Math.sin(a) * 3.3); g.add(l); edge.push(l); }
  // glass shelter with bench
  const sh = new THREE.Group(); sh.position.set(-3.9, 0, -1.2); g.add(sh);
  for (const z of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 2.6, 8), dark); p.position.set(0, 1.3, z * 1.1); sh.add(p); }
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.6, 24, 1, true, -PI * .1, PI * .6).rotateX(PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xcfe6ee, transparent: true, opacity: .28, roughness: .05, side: THREE.DoubleSide, depthWrite: false })); canopy.position.set(.5, 2.2, 0); sh.add(canopy);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(.5, .45, 1.8), stone); bench.position.set(.1, .23, 0); bench.castShadow = true; sh.add(bench);
  // holographic departures sign
  const sT = T.tex(T.canvas(512, 256, (c, w, h) => { c.fillStyle = 'rgba(10,30,40,.55)'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8fe8ff'; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#e8f8ff'; c.font = '600 44px "Cormorant Garamond", serif'; c.textAlign = 'center'; c.fillText(label, w / 2, 64); c.font = '500 30px "Noto Sans TC", sans-serif'; c.fillStyle = '#8fe8ff'; c.fillText('倫敦 ⇄ 科茲窩  18 分鐘', w / 2, 128); c.fillStyle = 'rgba(232,248,255,.7)'; c.font = '500 24px "Noto Sans TC", sans-serif'; c.fillText('格拉斯 Hyperloop · 台北 亞軌道  規劃中', w / 2, 186); }), { dynamic: true });
  const sign = new THREE.Group(); for (const ry of [PI / 2, -PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: sT, transparent: true, depthWrite: false })); m.rotation.y = ry; m.position.x = ry > 0 ? .01 : -.01; sign.add(m); } sign.position.set(-3.9, 3.3, -1.2); g.add(sign); sign.material = sign.children[0].material; const sm2 = sign.children[1].material;
  const washM = new THREE.MeshBasicMaterial({ color: 0xe6ecef, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const washes = [0, 1, 2, 3].map(i => { const m = new THREE.Mesh(new THREE.RingGeometry(.8, 1.1, 48).rotateX(-PI / 2), washM.clone()); m.position.y = .26; g.add(m); return m; }); let washK = 0;
  g.traverse(o => { o.userData.dyn = true; });
  g.userData.port = { wash(k) { washK = k; }, update(t, busy) { rings.forEach((m, i) => { const u = (t * .6 + i / 3) % 1; m.material.opacity = (busy ? .95 : .55) * (.4 + .6 * Math.sin(u * PI)); m.material.color.setHSL(busy ? .13 : .53, .8, .65); }); edge.forEach((l, k) => { l.material.color.setHSL(.12, .9, .5 + .3 * ((Math.sin(t * 4 - k * .6) + 1) / 2) * (busy ? 1 : .4)); }); sign.material.opacity = sm2.opacity = .85 + Math.sin(t * 7) * .05 * (Math.random() < .03 ? 4 : 1); washes.forEach((m, i) => { const u = (t * 1.6 + i / 4) % 1; m.scale.setScalar(1.2 + u * 4.2); m.material.opacity = washK * .32 * (1 - u); m.visible = washK > .01; }); } };
  return g;
}

/* small taxis cruising far overhead, blinking — the ambient sign that the skyway is busy */
export function ambientFlyers(scene, n = 3, R = 70, H = 45) {
  const list = []; for (let i = 0; i < n; i++) { const f = buildAirTaxi(); f.scale.setScalar(.9); scene.add(f); list.push({ f, a: i / n * PI * 2, r: R * (.7 + i * .2), h: H + i * 8, sp: .03 + i * .012, dir: i % 2 ? 1 : -1 }); f.traverse(o => { o.castShadow = false; }); }
  return (t, dt, on = true) => { for (const q of list) { q.f.visible = on; q.a += q.sp * dt * q.dir; const x = Math.cos(q.a) * q.r, z = Math.sin(q.a) * q.r * .7 - 20; q.f.position.set(x, q.h + Math.sin(t * .4 + q.r) * 2, z); q.f.rotation.y = Math.atan2(-Math.sin(q.a) * q.dir, Math.cos(q.a) * .7 * q.dir) + (q.dir > 0 ? 0 : 0); q.f.userData.taxi.update(t, dt, 1, .4); } };
}

/* Members' Lounge kiosk: a slim brass-and-glass totem with the three membership cards turning in a holographic halo */
export function buildPerkKiosk() {
  const g = new THREE.Group(); g.userData.dyn = true;
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a25a, metalness: 1, roughness: .25 }), stone = new THREE.MeshStandardMaterial({ color: 0x1d2a25, roughness: .35, metalness: .3 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1.0, .18, 40), stone); base.position.y = .09; base.castShadow = base.receiveShadow = true; g.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.92, .03, 8, 60).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: 0xf1dfb4 })); ring.position.y = .19; g.add(ring);
  const post = new THREE.Mesh(new THREE.BoxGeometry(.5, 1.25, .16), stone); post.position.y = .8; post.castShadow = true; g.add(post);
  for (const x of [-.26, .26]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.025, 1.27, .18), brass); b.position.set(x, .8, 0); g.add(b); }
  const screenT = T.tex(T.canvas(256, 512, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#10302a'); gr.addColorStop(1, '#081a16'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = '#c9a25a'; c.lineWidth = 4; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#f1dfb4'; c.textAlign = 'center'; c.font = '600 30px "Cormorant Garamond", serif'; c.fillText("MEMBERS'", w / 2, 70); c.fillText('LOUNGE', w / 2, 104); c.font = '600 34px "Noto Sans TC", sans-serif'; c.fillText('會員禮遇', w / 2, 170);
    c.font = '500 22px "Noto Sans TC", sans-serif'; c.fillStyle = '#f1dfb4'; c.font = '600 26px "Cormorant Garamond", serif'; ['Stylish', 'Premier', 'Private Circle'].forEach((t, i) => c.fillText(t, w / 2, 250 + i * 46)); c.fillStyle = '#8fe8ff'; c.font = '500 20px "Noto Sans TC", sans-serif'; c.fillText('走近查看你的權益', w / 2, 440); }));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.44, .88), new THREE.MeshBasicMaterial({ map: screenT, color: 0xffffff })); scr.position.set(0, .86, .085); g.add(scr); const scr2 = scr.clone(); scr2.rotation.y = PI; scr2.position.z = -.085; g.add(scr2);
  const cardTex = (bg, fg, name) => T.tex(T.canvas(512, 320, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]); c.fillStyle = gr; c.beginPath(); c.roundRect(0, 0, w, h, 28); c.fill(); c.strokeStyle = fg; c.lineWidth = 3; c.beginPath(); c.roundRect(14, 14, w - 28, h - 28, 20); c.stroke(); c.fillStyle = fg; c.font = '600 40px "Cormorant Garamond", serif'; c.fillText('AROMAKER', 40, 82); c.font = '500 22px "Cormorant Garamond", serif'; c.fillText('L O N D O N', 42, 116); c.font = 'italic 600 46px "Cormorant Garamond", serif'; c.fillText(name, 40, 262); }));
  const cards = [[['#f6f0e4', '#d9ccb2'], '#6a5636', 'Stylish'], [['#17191b', '#3a3226'], '#d8bb82', 'Premier'], [['#0f3a2e', '#062019'], '#f1dfb4', 'Private Circle']].map(([bg, fg, n], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.86, .54), new THREE.MeshBasicMaterial({ map: cardTex(bg, fg, n), side: THREE.DoubleSide, transparent: true })); g.add(m); return m; });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(.62, .012, 6, 60).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: .7 })); halo.position.y = 1.95; g.add(halo);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.62, .3, .5, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: .08, side: THREE.DoubleSide, depthWrite: false })); beam.position.y = 1.68; g.add(beam);
  g.traverse(o => { o.userData.dyn = true; });
  g.userData.kiosk = { update(t) { cards.forEach((m, i) => { const a = t * .5 + i * PI * 2 / 3; m.position.set(Math.cos(a) * .55, 1.95 + Math.sin(t * 1.3 + i) * .05, Math.sin(a) * .55); m.rotation.set(0, -a + PI / 2, 0); }); halo.rotation.y = t * .3; halo.material.opacity = .45 + Math.sin(t * 2) * .2; ring.material.color.setHSL(.11, .6, .72 + Math.sin(t * 2) * .08); } };
  return g;
}
