import * as THREE from 'three';
import { LAKE, POND } from './config.js';
import { clamp, damp, rand, pick, wrapAngle, edgeDist, surfaceHeight, pathAt, groundHeight, part, model, ball } from './util.js';
import { makePerson, poseSkate, makeDog, makeDeer, makePenguin, makeSleigh } from './characters.js';

const COATS = ['#3b82c4', '#f2a03d', '#7b5cc4', '#2f9e78', '#e06a9a', '#e8c63f', '#4bb3c9', '#c4543b'];
const SKINS = ['#f3cba8', '#d9a27a', '#a8704a', '#7a4d33', '#f0c4a0'];
const TAU = Math.PI * 2, AXIS = new THREE.Vector3();

export class Actors {
  constructor(scene, emit) {
    this.scene = scene; this.emit = emit; this.skaters = []; this.t = 0;
    // Two families, a couple, a beginner and three solo skaters: 12 people.
    let i = 0;
    const add = (rx, rz, a, speed, o = {}) => {
      const p = makePerson({ jacket: COATS[i % 8], hat: COATS[(i + 3) % 8], scarf: COATS[(i + 5) % 8], skin: SKINS[i % 5], pants: i % 2 ? '#2b3150' : '#4a3a4e', scale: o.scale || rand(0.95, 1.05) }); i++;
      scene.add(p.root); this.skaters.push({ p, rx, rz, a0: a, a, speed, base: speed, ox: 0, oz: 0, phase: rand(6), x: 0, z: 0, h: 0, fall: 0, next: rand(4, 8), side: 0, ...o });
    };
    add(62, 42, 0.4, 5); add(62, 42, 0.36, 5, { scale: 0.68, side: 1.6 }); add(62, 42, 0.33, 5, { scale: 0.6, side: -0.9 });
    add(44, 32, 2.6, 4.2); add(44, 32, 2.6, 4.2, { side: 1.7, scale: 0.72 }); add(44, 32, 2.52, 4.2, { side: 0.6, scale: 0.62 });
    add(78, 54, 3.7, 4.6, { hold: 1 }); add(78, 54, 3.7, 4.6, { side: 1.05, hold: -1 });
    add(30, 24, 5.2, 2.2, { clumsy: true });
    add(84, 57, 5.4, 8.5); add(52, 38, 4.4, 7.2); add(36, 27, 1.2, 6.2); add(21, 15, 0.8, 5, { cx: POND.x, away: true });
    this.dog = makeDog(); scene.add(this.dog.root); this.dogS = { x: 2, z: 52, h: Math.PI, bark: 3, hop: 0, phase: 0 };
    this.deer = Array.from({ length: 7 }, (_, k) => { const d = makeDeer(k % 3 === 0); scene.add(d.root); return { ...d, a0: 1.0 + k * 0.11, off0: 7 + (k % 3) * 3 }; });
    this.movers = [...Array.from({ length: 14 }, () => ({ kind: 'penguin', m: makePenguin(), r: 0.55 })), ...Array.from({ length: 8 }, () => ({ kind: 'snowball', r: 1.05, m: model([part(ball(1.1, 1), '#ffffff'), part(ball(0.3, 0), '#cfe0f2', 0.85, 0.4, 0.2), part(ball(0.28, 0), '#cfe0f2', -0.5, -0.8, 0.4), part(ball(0.26, 0), '#cfe0f2', 0.1, 0.5, -0.9)]) }))];
    this.movers.forEach(p => scene.add(p.m));
    this.sleigh = makeSleigh(); scene.add(this.sleigh.root); this.sleigh.root.scale.setScalar(1.5);
    this.reset({ penguins: 0 });
  }
  reset(level) {
    this.party = false;
    for (const s of this.skaters) Object.assign(s, { a: s.a0, ox: 0, oz: 0, fall: 0, next: rand(4, 8), speed: s.base });
    Object.assign(this.dogS, { x: 2, z: 52, h: Math.PI, bark: 4, hop: 0 });
    this.deer.forEach(d => Object.assign(d, { a: d.a0, off: d.off0, run: 0, dir: 1, graze: rand(5), phase: rand(6), h: 0 }));
    this.moverSpeed = level.moverSpeed || 6; this.movers.forEach(p => { p.on = p.m.visible = false; });
    for (let i = 0; i < level.penguins; i++) this.addMover('penguin', i % 5 === 4); for (let i = 0; i < (level.snowballs || 0); i++) this.addMover('snowball');
    this.santa = -1; this.sleigh.root.visible = false; this.drops = 0;
  }
  // Starts away from the player's side of the lake. Every fifth penguin lives on the small lake.
  addMover(kind, pond = false) {
    const p = this.movers.find(m => m.kind === kind && !m.on); if (!p) return; const a = rand(Math.PI * 0.85, Math.PI * 2.15), dir = rand(TAU), v = this.moverSpeed * (kind === 'penguin' ? rand(0.85, 1.15) : rand(0.7, 0.9)) * (pond ? 0.7 : 1);
    Object.assign(p, { on: true, pond, x: pond ? POND.x : Math.cos(a) * 62, z: pond ? 0 : Math.sin(a) * 42, vx: Math.cos(dir) * v, vz: Math.sin(dir) * v, speed: v, spin: 0, cool: 0 }); p.m.visible = true;
  }
  flySanta() { this.santa = 0; this.drops = 0; this.sleigh.root.visible = true; this.santaZ = pick([-24, 24]); this.emit('santa'); }
  startParty() { this.party = true; }

  update(dt, player, nearest, live, solids = []) {
    this.t += dt; const t = this.t;
    this.skaters.forEach((s, i) => {
      if (this.party && !s.away) {
        const a = (i / 12) * TAU + 0.25, tx = Math.sin(a) * 11.5, tz = Math.cos(a) * 11.5, dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz), v = Math.min(d / dt, 26);
        if (d > 0.3) { s.x += (dx / d) * v * dt; s.z += (dz / d) * v * dt; s.h += wrapAngle(Math.atan2(dx, dz) - s.h) * Math.min(1, dt * 8); s.phase += dt * 8; poseSkate(s.p, s.phase, 1, 1, 0, t); s.p.root.position.y = 0; }
        else { s.h += wrapAngle(a + Math.PI - s.h) * Math.min(1, dt * 6); poseSkate(s.p, 0, 0, 0, 0, t); const w = Math.sin(t * 8 + i); s.p.armL.rotation.set(0, 0, 2.7 + w * 0.3); s.p.armR.rotation.set(0, 0, -2.7 + w * 0.3); s.p.root.position.y = Math.max(0, Math.sin(t * 7 + i * 1.3)) * 0.35; }
        s.p.root.position.x = s.x; s.p.root.position.z = s.z; s.p.root.rotation.set(0, s.h, 0); return;
      }
      if (s.clumsy) { s.next -= dt; if (s.next <= 0 && s.fall <= 0) { s.fall = 2.6; this.emit('npcFall', s); } if (s.fall > 0) { s.fall -= dt; if (s.fall <= 0) s.next = rand(5, 9); } }
      s.speed = damp(s.speed, s.fall > 0 ? 0 : s.base, 4, dt);
      const tx = -Math.sin(s.a) * s.rx, tz = Math.cos(s.a) * s.rz, tl = Math.hypot(tx, tz); s.a += (s.speed / tl) * dt;
      const nx = tz / tl, nz = -tx / tl, wob = Math.sin(s.a * 5 + s.a0 * 9) * 2 + s.side, bx = (s.cx || 0) + Math.cos(s.a) * s.rx + nx * wob, bz = Math.sin(s.a) * s.rz + nz * wob;
      // Drift aside when the player gets close, then ease back to the path.
      let gx = 0, gz = 0; const px = bx + s.ox - player.x, pz = bz + s.oz - player.z, pd = Math.hypot(px, pz) || 0.01; if (pd < 6) { const f = ((6 - pd) / 6) * 5; gx = (px / pd) * f; gz = (pz / pd) * f; }
      const dodge = (o, R) => { const ax = bx + s.ox - o.x, az = bz + s.oz - o.z, d = Math.hypot(ax, az) || 0.01; if (d < R) { const f = (R - d) * 1.6; gx += (ax / d) * f; gz += (az / d) * f; } };
      for (const m of this.movers) if (m.on) dodge(m, 4.5); for (const o of solids) if (o.mesh && o.kind !== 'rough' && o.kind !== 'cracked') dodge(o, o.r + 1.6);
      s.ox = damp(s.ox, gx, gx || gz ? 4 : 1.2, dt); s.oz = damp(s.oz, gz, gx || gz ? 4 : 1.2, dt);
      s.x = bx + s.ox; s.z = bz + s.oz; s.h = Math.atan2(tx, tz);
      s.phase += dt * (3 + s.speed * 0.32); poseSkate(s.p, s.phase, clamp(s.speed / 10, 0, 1), s.speed > 0.5 ? 0.85 : 0, 0, t);
      if (s.hold) { const arm = s.hold > 0 ? s.p.armR : s.p.armL; arm.rotation.set(-0.15, 0, s.hold > 0 ? -0.6 : 0.6); }
      const f = s.fall > 0 ? Math.min(1, s.fall * 2.5, (2.6 - s.fall) * 5) : 0;
      if (f) { s.p.legL.rotation.set(-1.4 * f, 0, 0.3); s.p.legR.rotation.set(-1.3 * f, 0, -0.3); s.p.body.rotation.x = -0.35 * f; s.p.armL.rotation.set(0.7 * f, 0, 0.5); s.p.armR.rotation.set(0.7 * f, 0, -0.5); }
      else if (s.clumsy) { s.p.armL.rotation.set(0, 0, 1.3 + Math.sin(t * 7) * 0.5); s.p.armR.rotation.set(0, 0, -1.3 + Math.cos(t * 6) * 0.5); }
      s.p.root.position.set(s.x, -0.72 * f, s.z); s.p.root.rotation.set(0, s.h, 0);
      if (live && pd < 0.95 && player.alt < 1.2) { if (player.bounce(s.x, s.z, 1, 0.15) > 2) this.emit('bump'); }
    });

    // Dog: keeps pace with the player, on the side of the nearest present.
    const d = this.dogS; let tx = player.x + Math.cos(player.h) * 2.4, tz = player.z - Math.sin(player.h) * 2.4;
    if (nearest) { const wx = nearest.x - player.x, wz = nearest.z - player.z, wd = Math.hypot(wx, wz) || 1, q = Math.min(4.5, wd); tx = player.x + (wx / wd) * q; tz = player.z + (wz / wd) * q; if (Math.hypot(tx - player.x, tz - player.z) < 1.5) { tx += Math.cos(player.h) * 2.6; tz -= Math.sin(player.h) * 2.6; } }
    // Trots at the player's side instead of cutting across the line being skated.
    const fx = Math.sin(player.h), fz = Math.cos(player.h), ahead = (tx - player.x) * fx + (tz - player.z) * fz, across = (tx - player.x) * -fz + (tz - player.z) * fx; if (ahead > 0 && Math.abs(across) < 1.9) { const add = (1.9 - Math.abs(across)) * (Math.sign(across) || 1); tx += -fz * add; tz += fx * add; }
    if (player.path) tz = clamp(tz, player.path.z - player.path.w + 0.7, player.path.z + player.path.w - 0.7);
    if (this.party) { tx = player.x + 1.6; tz = player.z + 0.6; }
    const dl = Math.hypot(tx, tz); if (dl < 6) { tx *= 6 / dl; tz *= 6 / dl; }
    let vx = (tx - d.x) * 3.2, vz = (tz - d.z) * 3.2; const nx = d.x - player.x, nz = d.z - player.z, nd = Math.hypot(nx, nz) || 0.01;
    if (nd < 2.3) { const away = (2.3 - nd) * 9, sd = Math.sign(nx * -Math.cos(player.h) + nz * Math.sin(player.h)) || 1; vx += (nx / nd) * away - Math.cos(player.h) * sd * away; vz += (nz / nd) * away + Math.sin(player.h) * sd * away; } // hops out of the way
    const v = Math.hypot(vx, vz), cap = 23; if (v > cap) { vx *= cap / v; vz *= cap / v; }
    d.x += vx * dt; d.z += vz * dt; const dv = Math.min(v, cap);
    
    // The dog is solid: it is nudged aside and you lose a little speed if you skate into it.
    const hx = d.x - player.x, hz = d.z - player.z, hd = Math.hypot(hx, hz) || 0.01; d.yelp = Math.max(0, (d.yelp || 0) - dt);
    if (hd < 1.15 && player.alt < 0.9) { const push = (1.16 - hd) * 0.6; d.x += (hx / hd) * push; d.z += (hz / hd) * push; if (live && player.bounce(d.x, d.z, Math.min(1.15, Math.hypot(d.x - player.x, d.z - player.z) + 0.2), 0.05) > 2.5 && !d.yelp) { d.yelp = 1.2; d.hop = 1; this.emit('dogBump', d); } }
    const face = dv > 1.6 ? Math.atan2(vx, vz) : nearest ? Math.atan2(nearest.x - d.x, nearest.z - d.z) : player.h;
    d.h += wrapAngle(face - d.h) * Math.min(1, dt * 9); d.phase += dt * (4 + dv * 1.1); d.bark -= dt; d.hop = Math.max(0, d.hop - dt * 3.2);
    if (d.bark <= 0 && live && nearest) { d.bark = nearest.d < 14 ? 2.6 : 6; d.hop = 1; this.emit('bark', d); }
    const run = Math.min(1, dv / 6); this.dog.root.position.set(d.x, (player.path && pathAt(d.x, d.z) !== player.path ? player.floor : surfaceHeight(d.x, d.z)) + Math.sin(d.hop * Math.PI) * 0.35 + Math.abs(Math.sin(d.phase)) * 0.12 * run, d.z); this.dog.root.rotation.y = d.h;
    this.dog.legs.forEach((l, k) => (l.rotation.x = Math.sin(d.phase + (k % 3 ? Math.PI : 0)) * 0.85 * run)); this.dog.tail.rotation.z = Math.sin(t * 14) * 0.5; this.dog.body.rotation.x = Math.sin(d.phase) * 0.07 * run - Math.sin(d.hop * Math.PI) * 0.25;

    // Deer graze along the shore and bolt when the player comes near.
    for (const e of this.deer) {
      const R = 1 / Math.hypot(Math.cos(e.a) / LAKE.a, Math.sin(e.a) / LAKE.b) + e.off, x = Math.cos(e.a) * R, z = Math.sin(e.a) * R;
      if (e.a > 2.45) e.dir = -1; if (e.a < 0.65) e.dir = 1; // stay clear of the village and the bridge
      if (Math.hypot(x - player.x, z - player.z) < 24 && e.run <= 0) { e.run = 4.5; e.dir = Math.sign(wrapAngle(e.a - Math.atan2(player.z, player.x))) || 1; }
      e.run -= dt; const running = e.run > 0; e.graze -= dt; if (e.graze < -4) e.graze = rand(3, 7);
      const sp = running ? 9 : e.graze > 0 ? 0.9 : 0; e.a += ((e.dir * sp) / R) * dt; e.off = clamp(damp(e.off, running ? e.off0 + 14 : e.off0, running ? 0.7 : 0.2, dt), 6, 30);
      const want = Math.atan2(-Math.sin(e.a) * e.dir, Math.cos(e.a) * e.dir); e.h += wrapAngle(want - e.h) * Math.min(1, dt * 6);
      e.phase += dt * (running ? 13 : 4); const y = groundHeight(x, z);
      e.root.position.set(x, y + (running ? Math.abs(Math.sin(e.phase * 0.5)) * 0.5 : 0), z); e.root.rotation.set(running ? Math.sin(e.phase) * 0.1 : 0, e.h, 0); e.legs.forEach((l, k) => (l.rotation.x = sp ? Math.sin(e.phase + (k % 3 ? Math.PI : 0)) * (running ? 0.8 : 0.35) : 0));
    }

    // Penguins slide in straight lines and turn at the snow bank and tree.
    for (const p of this.movers) {
      if (!p.on) continue;
      if (!this.party) { p.x += p.vx * dt; p.z += p.vz * dt; }
      const flip = (nx, nz) => { const q = p.vx * nx + p.vz * nz; if (q < 0) { p.vx -= 2 * q * nx; p.vz -= 2 * q * nz; const a = rand(-0.5, 0.5), c = Math.cos(a), s = Math.sin(a); [p.vx, p.vz] = [p.vx * c - p.vz * s, p.vx * s + p.vz * c]; } };
      const L = p.pond ? POND : { x: 0, z: 0, ...LAKE };
      if (edgeDist(p.x, p.z) > -4) { const nx = -(p.x - L.x) / L.a ** 2, nz = -(p.z - L.z) / L.b ** 2, n = Math.hypot(nx, nz); flip(nx / n, nz / n); }
      const r = Math.hypot(p.x, p.z); if (r < 12) flip(p.x / r, p.z / r);
      for (const o of solids) { if (!o.mesh || o.kind === 'rough' || o.kind === 'cracked') continue; const ox = p.x - o.x, oz = p.z - o.z, od = Math.hypot(ox, oz); if (od < o.r + p.r) flip(ox / od, oz / od); }
      p.spin = Math.max(0, p.spin - dt); p.cool = Math.max(0, p.cool - dt);
      if (p.kind === 'penguin') { p.m.position.set(p.x, 0, p.z); p.m.rotation.set(0, Math.atan2(p.vx, p.vz) + p.spin * 9, Math.sin(t * 6 + p.x) * 0.08); }
      else { p.m.position.set(p.x, 1.05, p.z); const s = Math.hypot(p.vx, p.vz); if (!this.party) p.m.rotateOnWorldAxis(AXIS.set(p.vz / s, 0, -p.vx / s), (s / 1.05) * dt); }
      if (live && player.alt < (p.kind === 'penguin' ? 0.62 : 1.9) && Math.hypot(p.x - player.x, p.z - player.z) < p.r + 0.5) { player.bounce(p.x, p.z, p.r + 0.52, 0.3); if (!p.cool) { p.cool = 1; p.spin = 1; this.emit('hit', { what: p.kind }); } }
    }

    if (this.santa >= 0) {
      this.santa += dt / 11; const q = this.santa, x = -230 + 460 * q, r = this.sleigh.root; r.position.set(x, 23 + Math.sin(q * 9) * 2, this.santaZ + Math.sin(q * 5) * 10); r.rotation.set(-Math.cos(q * 9) * 0.05, Math.PI / 2, 0);
      this.sleigh.deer.forEach((e, k) => e.legs.forEach((l, j) => (l.rotation.x = Math.sin(t * 10 + k + (j % 3 ? Math.PI : 0)) * 0.7))); this.sleigh.santa.armR.rotation.z = Math.sin(t * 6) * 0.4;
      if (this.drops < 3 && q > 0.36 + this.drops * 0.13) { this.drops++; this.emit('santaDrop', { x, z: r.position.z }); }
      if (q >= 1) { this.santa = -1; r.visible = false; }
    }
  }
}
