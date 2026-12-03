import * as THREE from 'three';
/* Eye-catching ambience, all GPU-light:
   fireworks over London at dusk/night · drifting wisteria petals · golden dust motes indoors ·
   light shafts under the atrium roof · a glow halo + sparkle trail around the player · a pulsing ring on what you can interact with */
const PI = Math.PI, R = (a, b) => a + Math.random() * (b - a);
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const dotT = cv(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.85)'); r.addColorStop(.6, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const petalT = cv(64, 64, (g) => { const r = g.createRadialGradient(28, 26, 2, 32, 32, 30); r.addColorStop(0, '#f6ecff'); r.addColorStop(.55, '#c9a6ea'); r.addColorStop(1, '#8a5ac2'); g.fillStyle = r; g.beginPath(); g.moveTo(32, 4); g.bezierCurveTo(58, 14, 54, 50, 32, 60); g.bezierCurveTo(10, 50, 6, 14, 32, 4); g.fill(); });
const shaftT = cv(64, 256, (g, w, h) => { const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(255,240,210,.9)'); v.addColorStop(.5, 'rgba(255,236,200,.35)'); v.addColorStop(1, 'rgba(255,236,200,0)'); g.fillStyle = v; g.fillRect(0, 0, w, h); const hz = g.createLinearGradient(0, 0, w, 0); hz.addColorStop(0, 'rgba(0,0,0,1)'); hz.addColorStop(.3, 'rgba(0,0,0,0)'); hz.addColorStop(.7, 'rgba(0,0,0,0)'); hz.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = hz; g.fillRect(0, 0, w, h); });

// one shader for every glowing particle: per-point colour (HDR, so it blooms), size and alpha
function pointPool(max) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), a = new Float32Array(max), s = new Float32Array(max);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aA', new THREE.BufferAttribute(a, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aS', new THREE.BufferAttribute(s, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: dotT }, uScale: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: 'attribute float aA;attribute float aS;varying vec3 vC;varying float vA;uniform float uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(aS*uScale/max(-mv.z,.1),0.,96.);gl_Position=projectionMatrix*mv;vC=color;vA=aA;}',
    fragmentShader: 'uniform sampler2D map;varying vec3 vC;varying float vA;void main(){vec4 t=texture2D(map,gl_PointCoord);gl_FragColor=vec4(vC*t.rgb,t.a*vA);}' });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 30;
  const P = []; // live particles
  return { pts, mat, P, max, add(p) { if (P.length < max) P.push(p); },
    flush() { let n = 0; for (const p of P) { pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z; col[n * 3] = p.r; col[n * 3 + 1] = p.g; col[n * 3 + 2] = p.b; a[n] = p.a; s[n] = p.s; n++; }
      geo.setDrawRange(0, n); for (const k of ['position', 'color', 'aA', 'aS']) geo.attributes[k].needsUpdate = true; } };
}
const FWC = [[1, .82, .45], [.85, .62, 1], [1, .55, .75], [1, 1, 1], [.55, .8, 1], [1, .7, .3]];

export class FX {
  constructor(low) {
    this.low = low;
    this.root = new THREE.Group(); this.root.name = 'fx';
    this.fw = pointPool(low ? 700 : 1300); this.root.add(this.fw.pts); this.rockets = []; this.nextShow = 5; this.burstLeft = 0;
    this.spark = pointPool(140); this.root.add(this.spark.pts); this.sparkT = 0; this.last = new THREE.Vector3();
    // petals
    const NP = low ? 110 : 220;
    this.petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(.2, .15), new THREE.MeshBasicMaterial({ map: petalT, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: .92 }), NP);
    this.petals.frustumCulled = false; this.petals.renderOrder = 25; this.root.add(this.petals);
    this.pd = Array.from({ length: NP }, () => ({ x: R(-22, 22), y: R(0, 14), z: R(-22, 22), v: R(.35, .8), ph: R(0, 6.3), sp: R(1, 3), ax: R(0, 6.3) }));
    this._o = new THREE.Object3D();
    // dust motes (indoors), animated entirely in the vertex shader
    const NM = low ? 160 : 320, mg = new THREE.BufferGeometry(), mp = new Float32Array(NM * 3), ms = new Float32Array(NM);
    for (let i = 0; i < NM; i++) { mp.set([Math.random(), Math.random(), Math.random()], i * 3); ms[i] = Math.random(); }
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('aSeed', new THREE.BufferAttribute(ms, 1));
    this.moteM = new THREE.ShaderMaterial({ uniforms: { map: { value: dotT }, uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uScale: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aSeed;uniform float uT;uniform vec3 uC;uniform float uScale;varying float vA;void main(){vec3 b=vec3(18.,7.,18.);vec3 q=position+vec3(sin(uT*.07+aSeed*40.)*.02,uT*.012*(.4+aSeed),cos(uT*.05+aSeed*30.)*.02);vec3 w=uC+(fract(q-uC/b)-.5)*b;w.y=uC.y-1.2+fract(q.y)*7.;vec4 mv=modelViewMatrix*vec4(w,1.);gl_PointSize=(.05+.05*aSeed)*uScale/max(-mv.z,.1);gl_Position=projectionMatrix*mv;vA=(.35+.65*abs(sin(uT*(.6+aSeed)+aSeed*20.)))*smoothstep(0.,4.,-mv.z);}',
      fragmentShader: 'uniform sampler2D map;varying float vA;void main(){vec4 t=texture2D(map,gl_PointCoord);gl_FragColor=vec4(vec3(1.,.86,.58)*1.6*t.rgb,t.a*vA*.8);}' });
    this.motes = new THREE.Points(mg, this.moteM); this.motes.frustumCulled = false; this.root.add(this.motes);
    // player halo + interaction ring
    this.halo = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: dotT, color: 0xffd9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .4 }));
    this.halo.renderOrder = 5; this.root.add(this.halo);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.55, .66, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8, side: THREE.DoubleSide }));
    this.ring2 = this.ring.clone(); this.ring2.material = this.ring.material.clone(); this.root.add(this.ring, this.ring2);
  }
  // soft god-rays falling through the atrium's glass roof (added once to the mall scene)
  addShafts(scene) {
    const m = new THREE.MeshBasicMaterial({ map: shaftT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .05, side: THREE.DoubleSide, toneMapped: false, color: 0xfff0d8 });
    for (const [x, z, w] of [[-2.5, -18, 3.2], [3, -6, 2.6], [-3.4, 4, 2.8], [2.2, 17, 3], [3.6, -26, 2.2]]) {
      const g = new THREE.Group(); g.position.set(x, 11.5, z); g.rotation.set(0, 0, .2); scene.add(g);
      for (const ry of [0, PI / 2]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, 23), m); pl.rotation.y = ry; pl.renderOrder = 4; g.add(pl); }
    }
  }
  // warm halos around the street-lamp lanterns, fading in with the night
  addLampHalos(scene, lamps) {
    this.halos = pointPool(lamps.length * 2); this.halos.pts.renderOrder = 6; scene.add(this.halos.pts);
    for (const [x, z] of lamps) { this.halos.add({ x, y: 5.2, z, r: 1.5, g: 1.05, b: .55, a: 0, s: 3.2, base: .8 }); this.halos.add({ x, y: 5.2, z, r: 2.2, g: 1.8, b: 1.2, a: 0, s: .9, base: 1 }); }
    this.halos.flush();
  }
  shell(x, y, z) { // one firework burst
    const kind = Math.random(), c = FWC.at(Math.floor(Math.random() * FWC.length)), c2 = FWC.at(Math.floor(Math.random() * FWC.length)), n = this.low ? 70 : 120;
    const ax = new THREE.Vector3(R(-1, 1), R(-.3, .3), R(-1, 1)).normalize(); const u = new THREE.Vector3().crossVectors(ax, new THREE.Vector3(0, 1, 0)).normalize(), v = new THREE.Vector3().crossVectors(ax, u);
    for (let i = 0; i < n; i++) {
      let d; if (kind < .25) { const a = i / n * PI * 2; d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); } else { d = new THREE.Vector3(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(); }
      const willow = kind > .78, sp = willow ? R(6, 8) : R(10, 14), cc = i % 3 ? c : c2, k = willow ? 1.5 : 1.6;
      this.fw.add({ x, y, z, vx: d.x * sp, vy: d.y * sp, vz: d.z * sp, life: willow ? R(2.6, 3.4) : R(1.5, 2.3), age: 0, r: cc[0] * k, g: cc[1] * k, b: cc[2] * k, a: 1, s: willow ? .55 : .75, drag: willow ? 1.6 : 1.1, grav: willow ? 4 : 6, tw: Math.random() < .3 });
    }
    // bright core flash
    this.fw.add({ x, y, z, vx: 0, vy: 0, vz: 0, life: .35, age: 0, r: 3, g: 2.6, b: 2, a: 1, s: 4, drag: 0, grav: 0, flash: true });
  }
  update(t, dt, { cur, city: cityScene, scene, player, camera, night, nearPos, renderer, active }) {
    if (this.halos && cur === 'city') { this.halos.mat.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)); const k = Math.min(1, night * 1.4); this.halos.P.forEach((p, i) => { p.a = k * p.base * (.92 + .08 * Math.sin(t * 3.1 + i * 1.7)); }); this.halos.flush(); this.halos.pts.visible = k > .02; }
    dt = Math.min(dt, .05);
    if (this.root.parent !== scene) scene.add(this.root);
    const H = renderer.domElement.height, sc = H / (2 * Math.tan(camera.fov * PI / 360));
    this.fw.mat.uniforms.uScale.value = this.spark.mat.uniforms.uScale.value = this.moteM.uniforms.uScale.value = sc;
    const pp = player ? player.g.position : camera.position, city = cur === 'city', inside = !city;
    // --- fireworks (city, from dusk on): a volley every few seconds in front of the camera ---
    if (city && active && night > .2) {
      this.nextShow -= dt;
      if (this.nextShow <= 0) { const n = 1 + Math.floor(Math.random() * 3); for (let k = 0; k < n; k++) { const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize(); const side = new THREE.Vector3(-f.z, 0, f.x), d = R(60, 90);
          this.rockets.push({ x: pp.x + f.x * d + side.x * R(-40, 40), y: R(4, 10), z: pp.z + f.z * d + side.z * R(-40, 40), vy: R(20, 26), top: R(18, 30), delay: k * R(.25, .6) }); }
        this.nextShow = R(3.5, 8); }
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) { const r = this.rockets[i]; if (r.delay > 0) { r.delay -= dt; continue; } r.y += r.vy * dt; r.vy *= Math.exp(-.35 * dt);
      this.fw.add({ x: r.x + R(-.2, .2), y: r.y, z: r.z + R(-.2, .2), vx: 0, vy: -2, vz: 0, life: .5, age: 0, r: 2.6, g: 2, b: 1.2, a: 1, s: .32, drag: 2, grav: 2 });
      if (r.y >= r.top) { this.shell(r.x, r.y, r.z); this.rockets.splice(i, 1); } }
    const P = this.fw.P;
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.age += dt; if (p.age >= p.life || !city) { P[i] = P[P.length - 1]; P.pop(); continue; }
      const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy = p.vy * dr - p.grav * dt; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = 1 - p.age / p.life; p.a = p.flash ? k * k : Math.pow(k, 1.4) * (p.tw ? (.4 + .6 * (Math.sin(t * 40 + i) > 0)) : 1); }
    this.fw.flush(); this.fw.pts.visible = city;
    // --- player halo + sparkle trail while moving ---
    if (player) { this.halo.visible = true; this.halo.position.set(pp.x, (pp.y || 0) + .025, pp.z); const s = 1.05 + Math.sin(t * 2.4) * .06; this.halo.scale.set(s, 1, s); this.halo.material.opacity = (inside ? .26 : .3 + .2 * night);
      const mv = Math.hypot(pp.x - this.last.x, pp.z - this.last.z) / Math.max(dt, 1e-3); this.last.copy(pp);
      this.sparkT -= dt; if (mv > .8 && mv < 30 && this.sparkT <= 0) { this.sparkT = mv > 4 ? .025 : .05; const c = Math.random() < .6 ? [2.2, 1.7, 1] : [1.6, 1.2, 2.2];
        this.spark.add({ x: pp.x + R(-.25, .25), y: (pp.y || 0) + R(.05, .4), z: pp.z + R(-.25, .25), vx: R(-.3, .3), vy: R(.4, 1.1), vz: R(-.3, .3), life: R(.5, .9), age: 0, r: c[0], g: c[1], b: c[2], a: 1, s: R(.07, .12), drag: 1.5, grav: -.2 }); } }
    else this.halo.visible = false;
    const S = this.spark.P; for (let i = S.length - 1; i >= 0; i--) { const p = S[i]; p.age += dt; if (p.age >= p.life) { S[i] = S[S.length - 1]; S.pop(); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= p.grav * dt; const k = 1 - p.age / p.life; p.a = k * (.6 + .4 * Math.sin(t * 30 + i)); }
    this.spark.flush();
    // --- drifting wisteria petals (boulevard + mall) ---
    const petalsOn = cur === 'city' || cur === 'mall'; this.petals.visible = petalsOn;
    if (petalsOn) { const o = this._o; this.pd.forEach((d, i) => { d.y -= d.v * dt; d.x += Math.sin(t * .8 + d.ph) * .35 * dt + .12 * dt; d.z += Math.cos(t * .6 + d.ph) * .25 * dt;
        let rx = d.x - pp.x, rz = d.z - pp.z; if (d.y < (pp.y || 0) - .2 || Math.abs(rx) > 22 || Math.abs(rz) > 22) { d.x = pp.x + R(-22, 22); d.z = pp.z + R(-22, 22); d.y = (pp.y || 0) + R(8, 14); }
        o.position.set(d.x, d.y, d.z); o.rotation.set(t * d.sp + d.ax, t * d.sp * .7, d.ax); o.updateMatrix(); this.petals.setMatrixAt(i, o.matrix); }); this.petals.instanceMatrix.needsUpdate = true; }
    // --- golden dust indoors ---
    this.motes.visible = inside; if (inside) { this.moteM.uniforms.uT.value = t; this.moteM.uniforms.uC.value.copy(camera.position); }
    // --- pulsing ring on the thing you can interact with ---
    const on = !!nearPos; this.ring.visible = this.ring2.visible = on;
    if (on) { const k1 = (t * .9) % 1, k2 = (t * .9 + .5) % 1; this.ring.position.set(nearPos.x, (nearPos.y || 0) + .04, nearPos.z); this.ring2.position.copy(this.ring.position);
      this.ring.scale.setScalar(.7 + k1 * 1.2); this.ring.material.opacity = (1 - k1) * .85; this.ring2.scale.setScalar(.7 + k2 * 1.2); this.ring2.material.opacity = (1 - k2) * .85; }
  }
}
