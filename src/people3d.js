import * as THREE from 'three';
import { loadKit, loadAnims, makePerson, preloadSkins, KITS } from './chars.js';
import { LOOKS } from './looks.js';

/* Everyone in the world as a real-proportioned, rigged 3D person: the player (Clara), the named
   staff and the passers-by. Passers-by share a small pool of people placed on the nearest crowd
   handles, so the street stays full while only the closest are drawn in 3D. */

export const P3 = { ready: false, male: false, err: null };
export async function initPeople() {
  try {
    await Promise.all([loadKit('f'), loadAnims()]);

    P3.ready = true;
    loadKit('m').then(() => { P3.male = true; }).catch(() => { });
  } catch (e) { P3.err = e; }
  return P3.ready;
}

const F_POOL = ['w_trench', 'w_navy', 'w_black', 'w_sage', 'w_lavender', 'w_wine', 'w_ivory', 'w_trench', 'w_navy'];
const M_POOL = ['m_navy', 'm_charcoal', 'm_black', 'm_camel', 'm_knit', 'm_coat_grey', 'm_tweed', 'm_navy'];
const VARIANT = { R_navy: 'm_black', R_beige: 'm_tweed', R_black: 'w_black', R_gown: 'w_gown', R_trench: 'w_trench', R_grey: 'w_lavender', R_floral: 'w_ivory', R_sage: 'w_sage' };
// named characters dressed for their sprite look
export const OUT2LOOK = { evening: 'w_gown', business: 'w_navy', casual: 'w_sage', travel: 'w_trench', resort: 'w_ivory', sporty: 'w_wine', smart: 'w_lavender' };

export function lookFor(h) {
  if (h.look3 && !LOOKS[h.look3]) h.look3 = null;
  if (h.look3 && (LOOKS[h.look3].kit === 'f' || P3.male)) return h.look3;
  if (VARIANT[h.variant]) h.look3 = VARIANT[h.variant];
  else { const r = h.r3 ??= Math.random(), q = h.q3 ??= Math.random(); const pool = r < .42 ? M_POOL : F_POOL; h.look3 = pool[Math.floor(q * pool.length)]; }
  if (LOOKS[h.look3].kit === 'm' && !P3.male) return null;
  return h.look3;
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler();
// seated: thighs forward, shins down, hips at chair height; typing hands rest on the desk
function seat(p, typing, t) {
  const b = p.bones, s = p.root.scale.y || 1;
  for (const side of ['Left', 'Right']) {
    const up = b[side + 'UpLeg'], lg = b[side + 'Leg'], ft = b[side + 'Foot'];
    if (up) up.quaternion.setFromEuler(_e.set(-1.5, 0, side === 'Left' ? -.08 : .08));
    if (lg) lg.quaternion.setFromEuler(_e.set(1.5, 0, 0));
    if (ft) ft.quaternion.setFromEuler(_e.set(-.15, 0, 0));
    if (typing) {
      const ar = b[side + 'Arm'], fa = b[side + 'ForeArm'], sg = side === 'Left' ? 1 : -1;
      if (ar) ar.quaternion.setFromEuler(_e.set(.55, 0, sg * -1.15));
      if (fa) fa.quaternion.setFromEuler(_e.set(0, sg * -1.2 + Math.sin(t * 9 + (side === 'Left' ? 0 : 1.7)) * .04, 0));
    }
  }
  if (b.Hips) { b.Hips.position.y = 52 / s / .01 / 100; b.Hips.position.z = -6; }
}

export function personFor(look) {
  const L = LOOKS[look] || LOOKS.w_navy; const kit = KITS[L.kit]; if (!kit) return null;
  const p = makePerson(kit, L); p.look = look;
  p.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return p;
}

export class People3D {
  constructor(scene, crowd, cap = 16, range = 60) { this.scene = scene; this.crowd = crowd; this.cap = cap; this.range = range; this.pool = []; this.active = new Map(); this.t = 0; this.on = true; }
  take(look) {
    let i = this.pool.findIndex((p) => p.look === look);
    if (i < 0 && this.pool.length > 6) i = this.pool.findIndex((p) => LOOKS[p.look].kit === LOOKS[look].kit);
    if (i >= 0) { const p = this.pool.splice(i, 1)[0]; if (p.look !== look) { p.setOutfit(LOOKS[look]); p.look = look; } p.root.visible = true; return p; }
    const p = personFor(look); if (p) this.scene.add(p.root); return p;
  }
  update(cam, dt) {
    this.t += dt;
    if (!P3.ready || !this.on) { for (const h of this.crowd.handles) h._3d = false; return; }
    const cand = [];
    for (const h of this.crowd.handles) {
      h._3d = false;
      if (!h.visible || h.no3d) continue;
      const d = Math.hypot(cam.position.x - h.pos.x, cam.position.z - h.pos.z);
      if (d < this.range) cand.push([d, h]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const want = new Set();
    for (const [, h] of cand) { if (want.size >= this.cap) break; if (lookFor(h)) want.add(h); }
    for (const [h, p] of this.active) if (!want.has(h) || p.look !== h.look3) { p.root.visible = false; this.pool.push(p); this.active.delete(h); }
    for (const h of want) {
      let p = this.active.get(h);
      if (!p) { p = this.take(h.look3); if (!p) continue; this.active.set(h, p); p.ph = Math.random() * 3; }
      h._3d = true;
      p.root.position.set(h.pos.x, h.pos.y, h.pos.z);
      let d = (h.face || 0) - p.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.root.rotation.y += d * Math.min(1, dt * 10);
      p.update(dt, h.sit ? 0 : (h.speed || 0));
      if (h.sit) seat(p, h.typing, this.t + p.ph);
    }
    // hide pooled bodies; release crowd sprites only beyond the 3D range so nobody pops in close up
    for (const p of this.pool) p.root.visible = false;
    for (const h of this.crowd.handles) h._hide = !h._3d && !h.no3d;
  }
}

// one named character driven from the game (player, Clara, staff)
export function actor(o, look, parent) {
  if (!LOOKS[look]) look = 'w_navy';
  if (o.p3 && o.p3.look === look) return o.p3;
  if (o.p3) { if (LOOKS[o.p3.look].kit === LOOKS[look].kit) { o.p3.setOutfit(LOOKS[look]); o.p3.look = look; return o.p3; } o.p3.root.removeFromParent(); o.p3 = null; }
  const p = personFor(look); if (!p) return null; o.p3 = p; if (parent) parent.add(p.root); return p;
}
