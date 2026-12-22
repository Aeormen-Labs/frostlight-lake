import * as THREE from 'three';
import { SKATE as T, SPIRIT, SCORE, LAKE, POND } from './config.js';
import { clamp, lerp, damp, mainDist, pondDist, pathAt, pathHeight, surfaceHeight, groundHeight, wrapAngle, part, box, cyl, model } from './util.js';
import { makePerson, poseSkate, OUTFIT_LOOKS } from './characters.js';

const RAD = Math.PI / 180, TAU = Math.PI * 2;

export class Player {
  constructor(scene, emit) {
    this.emit = emit; this.group = new THREE.Group(); scene.add(this.group);
    this.sled = new THREE.Group();
    this.sled.add(model([part(box(0.7, 0.07, 1.1), '#a9693a', 0, 0.26, 0), part(box(0.06, 0.06, 1.3), '#d13a4e', 0.28, 0.05, 0.05), part(box(0.06, 0.06, 1.3), '#d13a4e', -0.28, 0.05, 0.05), ...[[0.28, 0.35], [-0.28, 0.35], [0.28, -0.35], [-0.28, -0.35]].map(([x, z]) => part(cyl(0.03, 0.03, 0.2, 5), '#d13a4e', x, 0.15, z))]));
    this.load = new THREE.Group(); this.sled.add(this.load); scene.add(this.sled);
    this.rope = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: '#6b4a32' }));
    this.rope.frustumCulled = false; scene.add(this.rope);
    this.setOutfit('classic'); this.reset();
  }
  setOutfit(id) {
    if (this.model) this.group.remove(this.model.root);
    this.model = makePerson(OUTFIT_LOOKS[id]); this.group.add(this.model.root);
  }
  reset() {
    Object.assign(this, { x: 0, z: 48, y: 0, vx: 0, vz: 0, vy: 0, h: Math.PI, air: false, steer: 0, spins: 0, spun: 0, spinGoal: 0, back: 0, backShow: 0, slide: 0, slideDir: 1,
      boost: 0, spirit: 0, phase: 0, push: 0, drift: 0, lean: 0, brakeLock: false, jumpBuffer: 0, safe: 0, t: 0, cheer: 0, effort: 0, d: -20, flow: 0, carveSide: 0, carveT: 0, path: null, floor: 0, slope: 0, onIce: true });
    this.sx = 0; this.sz = 49.9; this.sh = Math.PI;
  }
  // Height above whatever is underfoot, so jumps work the same on the bridge and in the tunnel.
  get alt() { return this.y - this.floor; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  addSpirit(n) { const was = this.spirit; this.spirit = clamp(this.spirit + n, 0, SPIRIT.max); if (was < SPIRIT.max && this.spirit >= SPIRIT.max) this.emit('spiritFull'); }

  // surface: { slow, wobble, drag, wind:{x,z}, carry }
  update(dt, inp, surface) {
    this.t += dt; this.safe = Math.max(0, this.safe - dt); this.slide = Math.max(0, this.slide - dt); this.boost = Math.max(0, this.boost - dt);
    const sliding = this.slide > 0, sp0 = this.speed, k = clamp(sp0 / T.topSpeed, 0, 1);
    if (inp.boost && this.spirit >= SPIRIT.max && this.boost <= 0) { this.spirit = 0; this.boost = SPIRIT.boostTime; this.emit('boost'); }
    if (!inp.brake) this.brakeLock = false;
    const steerIn = sliding ? 0 : inp.steer;
    this.steer = damp(this.steer, steerIn, Math.abs(steerIn) > Math.abs(this.steer) ? 9 : 7, dt);
    const pivot = inp.brake && !this.brakeLock && !this.air ? 1 + 0.5 * k : 1; // brake into a turn for a tight hockey turn
    this.h -= this.steer * lerp(T.turnSlow, T.turnFast, k) * RAD * dt * pivot * (this.air ? 0.6 : 1);
    this.flow = clamp(this.flow + (sliding || inp.brake || k < 0.6 ? -dt / 2 : dt / T.flowTime), 0, 1);
    if (!this.air && surface.wobble) this.h += Math.sin(this.t * 11) * surface.wobble * dt;

    const s = Math.sin(this.h), c = Math.cos(this.h);
    let fw = this.vx * s + this.vz * c, side = -this.vx * c + this.vz * s;
    const top = T.topSpeed * (1 - T.carrySlowdown * surface.carry) * (1 + T.flowBonus * this.flow) * (this.boost > 0 ? SPIRIT.boostSpeed : 1) * surface.slow;
    if (!this.air) {
      const hard = Math.abs(this.steer) > 0.8 && k > 0.65;
      const before = Math.hypot(fw, side);
      side *= Math.exp(-(sliding ? 0.6 : hard ? T.driftGrip : T.grip) * dt);
      if (!sliding) fw += Math.sign(fw || 1) * (before - Math.hypot(fw, side)) * T.driftKeep;
      const go = sliding ? 0 : inp.go * (this.boost > 0 ? SPIRIT.boostAccel : 1);
      if (go && fw < top) fw = Math.min(top, fw + T.acceleration * (1.5 - 0.9 * clamp(fw / T.topSpeed, 0, 1)) * go * dt);
      else if (fw > 0) fw = Math.max(0, fw - T.glideFriction * dt);
      else fw = Math.min(0, fw + T.glideFriction * dt);
      if (fw > top) fw = Math.max(top, fw - 3 * dt);
      // Swinging smoothly from one side to the other pumps a little extra speed, like real carving.
      const lean = Math.abs(this.steer) > 0.45 ? Math.sign(this.steer) : 0;
      if (lean && lean === this.carveSide) this.carveT += dt;
      else if (lean) { if (this.carveT > 0.2 && go && fw > 6 && fw < top * 1.1) fw += T.carvePump; this.carveSide = lean; this.carveT = 0; }
      fw -= T.slopePull * this.slope * s * dt;
      if (inp.brake && !this.brakeLock && !sliding) fw = fw > 0.2 ? Math.max(0, fw - T.brake * inp.brake * (Math.abs(this.steer) > 0.5 ? 0.45 : 1) * dt) : Math.max(-2.5, fw - 4 * dt);
      if (surface.drag) { fw *= Math.exp(-surface.drag * dt); side *= Math.exp(-surface.drag * dt); }
      this.drift = Math.abs(side);
      this.effort = go;
      this.vx = s * fw - c * side + surface.wind.x * dt; this.vz = c * fw + s * side + surface.wind.z * dt;
    }

    // Snow bank: friction and slope bring you gently back round to the lake.
    const d1 = mainDist(this.x, this.z), d2 = pondDist(this.x, this.z), here = pathAt(this.x, this.z), on = this.path;
    this.d = Math.min(d1, d2);
    // A passage is entered from its ends. Once inside, its sides hold you until you reach a lake.
    if (on && this.d > -1 && this.x > on.x0 && this.x < on.x1) this.path = on; else this.path = here && (here === on || this.d < 1) ? here : null;
    this.onIce = !!this.path || this.d < -1;
    if (this.path && this.d > -1) {
      const q = this.z - this.path.z, lim = this.path.w - 0.6;
      if (Math.abs(q) > lim) { this.z = this.path.z + Math.sign(q) * lim; if (this.vz * q > 0) this.vz *= -0.1; const along = s >= 0 ? Math.PI / 2 : -Math.PI / 2; this.h += clamp(wrapAngle(along - this.h), -1, 1) * 5 * dt; }
    } else if (this.d > -1) {
      const L = d1 < d2 ? { x: 0, z: 0, ...LAKE } : POND, g = (this.d + 1) / 5; let nx = (this.x - L.x) / L.a ** 2, nz = (this.z - L.z) / L.b ** 2; const n = Math.hypot(nx, nz); nx /= n; nz /= n;
      const f = Math.exp(-1.4 * g * dt), a = (12 * g + 45 * g * g) * dt;
      this.vx = this.vx * f - nx * a; this.vz = this.vz * f - nz * a;
      if (s * nx + c * nz > -0.25) {
        const side2 = Math.sign(wrapAngle(Math.atan2(-nx, -nz) - this.h)) || 1;
        this.h += side2 * Math.min(1, g * 1.6) * 3.4 * dt;
      }
      if (this.d > 5.5) { const out = this.vx * nx + this.vz * nz; if (out > 0) { this.vx -= nx * out; this.vz -= nz * out; } this.x -= nx * (this.d - 5.5); this.z -= nz * (this.d - 5.5); }
    }
    this.x += this.vx * dt; this.z += this.vz * dt;

    // Jumping and tricks
    const ground = this.path ? pathHeight(this.path, this.x) : Math.max(0, groundHeight(this.x, this.z));
    this.slope = this.path ? (pathHeight(this.path, this.x + 0.4) - pathHeight(this.path, this.x - 0.4)) / 0.8 : 0;
    this.floor = ground;
    this.jumpBuffer = inp.jump ? 0.14 : Math.max(0, this.jumpBuffer - dt);
    if (!this.air && this.jumpBuffer > 0 && !sliding) {
      this.air = true; this.vy = (T.gravity * T.airTime) / 2; this.jumpBuffer = 0; this.spins = 0; this.spun = this.spinGoal = 0; this.back = 0; this.brakeLock = true; this.emit('jump');
    } else if (this.air) {
      if (inp.trick && this.spins < 2) { this.spins++; this.spinGoal += TAU; this.emit('spin'); }
      this.spun = Math.min(this.spinGoal, this.spun + (TAU / T.spinTime) * dt);
      this.back = clamp(this.back + (inp.brake ? 1 : -1) * dt * 4.5, 0, 1);
      if (inp.brake) this.brakeLock = true;
      this.vy -= T.gravity * dt; this.y += this.vy * dt;
      if (this.y <= ground && this.vy < 0) this.land();
    }
    if (!this.air) this.y = this.path ? damp(this.y, ground, 40, dt) : damp(this.y, ground, 18, dt);
    this.backShow = Math.max(0, this.backShow - dt);
  }
  land() {
    this.air = false; this.vy = 0;
    const left = this.spinGoal - this.spun, backwards = this.back > 0.75;
    if (this.spins && left > TAU * 0.22) { this.flow = 0; this.slide = T.slideTime; this.slideDir = Math.random() < 0.5 ? 1 : -1; this.emit('fall'); }
    else {
      const pts = (this.spins === 2 ? SCORE.doubleSpin : this.spins ? SCORE.spin : 0) + (backwards ? SCORE.backwards : 0);
      if (backwards) this.backShow = 0.9;
      if (pts) { this.flow = Math.min(1, this.flow + 0.25); this.vx += Math.sin(this.h) * 1.2; this.vz += Math.cos(this.h) * 1.2; this.addSpirit(pts * SPIRIT.perPoint); this.emit('trick', { pts, name: [this.spins === 2 ? 'Double spin' : this.spins ? 'Spin' : '', backwards ? 'backwards landing' : ''].filter(Boolean).join(' + ') }); }
      this.emit('land');
    }
    this.spins = 0; this.spun = this.spinGoal = 0; this.back = 0;
  }
  bounce(x, z, r, strength = 0.5) {
    let nx = this.x - x, nz = this.z - z; const d = Math.hypot(nx, nz) || 0.01; nx /= d; nz /= d;
    this.x = x + nx * r; this.z = z + nz * r;
    const into = this.vx * nx + this.vz * nz;
    if (into < 0) { this.vx -= nx * into * (1 + strength); this.vz -= nz * into * (1 + strength); }
    return -into;
  }

  animate(dt) {
    const sp = this.speed, k = clamp(sp / T.topSpeed, 0, 1.2), m = this.model, g = this.group;
    this.push = damp(this.push, this.air || this.slide > 0 ? 0 : this.effort > 0 ? 1 : 0, 6, dt);
    this.phase += dt * (2.9 + 3.1 * k) * (this.push > 0.05 ? 1 : 0.2);
    this.lean = damp(this.lean, this.steer * k * 0.5, 9, dt);
    const back = this.backShow > 0 ? Math.min(1, this.backShow * 4) : this.back;
    g.position.set(this.x, this.y, this.z);
    g.rotation.order = 'YXZ';
    poseSkate(m, this.phase, Math.min(1, k), this.push, this.lean, this.t);
    m.root.position.x = Math.sin(this.phase) * 0.1 * this.push; // weight shifts over the gliding skate
    m.legL.rotation.z -= this.lean * 0.45; m.legR.rotation.z -= this.lean * 0.45;
    const hill = -Math.atan(this.slope * Math.sin(this.h)) * (this.air ? 0 : 0.8);
    let pitch = 0, drop = 0;
    if (this.slide > 0) {
      const q = Math.min(1, this.slide * 4, (T.slideTime - this.slide) * 7);
      pitch = -1.15 * q; drop = 0.12 * q;
      m.legL.rotation.set(-0.7 * q, 0, 0.4); m.legR.rotation.set(-0.5 * q, 0, -0.4); m.armL.rotation.set(-2.2 * q, 0, 0.7); m.armR.rotation.set(-2.4 * q, 0, -0.7);
      g.rotation.set(pitch, this.h + this.slideDir * (T.slideTime - this.slide) * 6.3, 0);
    } else {
      if (this.air) { const tuck = this.spinGoal > this.spun ? 1 : 0; m.legL.rotation.set(0.25, 0, 0.05); m.legR.rotation.set(-0.5, 0, -0.05); m.armL.rotation.set(tuck ? -1.5 : 0, 0, tuck ? -0.6 : 1.5); m.armR.rotation.set(tuck ? -1.5 : 0, 0, tuck ? 0.6 : -1.5); }
      g.rotation.set(hill, this.h + this.spun + back * Math.PI, this.lean * (1 - 2 * back));
    }
    if (this.cheer > 0) { m.armL.rotation.set(0, 0, 2.7 + Math.sin(this.t * 9) * 0.25); m.armR.rotation.set(0, 0, -2.7 - Math.sin(this.t * 9) * 0.25); }
    g.position.y += drop;

    // The sled trails on a rope and stays on the ice when you jump.
    let dx = this.x - this.sx, dz = this.z - this.sz; const d = Math.hypot(dx, dz) || 0.01, L = 1.9;
    if (d > L) { this.sx += dx * (1 - L / d); this.sz += dz * (1 - L / d); }
    this.sh += wrapAngle(Math.atan2(dx, dz) - this.sh) * Math.min(1, dt * 14);
    const onPath = pathAt(this.sx, this.sz) === this.path, sled = (x, z) => (this.path && !onPath ? this.floor : surfaceHeight(x, z)), sy = sled(this.sx, this.sz), fx = Math.sin(this.sh) * 0.5, fz = Math.cos(this.sh) * 0.5;
    this.sled.rotation.order = 'YXZ'; this.sled.position.set(this.sx, sy, this.sz); this.sled.rotation.set(this.path ? -Math.atan(sled(this.sx + fx, this.sz + fz) - sled(this.sx - fx, this.sz - fz)) : 0, this.sh, 0);
    const a = this.rope.geometry.attributes.position;
    a.setXYZ(0, this.x, this.y + 0.8, this.z); a.setXYZ(1, this.sx + Math.sin(this.sh) * 0.6, sy + 0.25, this.sz + Math.cos(this.sh) * 0.6); a.needsUpdate = true;
  }
}
