import * as THREE from 'three';
import { ITEMS, LAKE, POND, BRIDGE, TUNNEL, SCORE, SKATE, SPIRIT } from './config.js';
import { part, model, merge, box, cyl, cone, ball, MAT, glow, starShape, edgeDist, surfaceHeight, route, clamp, rand, pick, smooth } from './util.js';

const outlineMat = new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.BackSide, fog: false });
const ribbon = (c, r, s) => [part(box(s, s, s), c, 0, s / 2, 0), part(box(s * 1.03, s * 1.02, s * 0.2), r, 0, s / 2, 0), part(box(s * 0.2, s * 1.02, s * 1.03), r, 0, s / 2, 0), part(ball(s * 0.15), r, s * 0.13, s * 1.1, 0, 0, 0, 0.5, 1.4, 0.7, 0.8), part(ball(s * 0.15), r, -s * 0.13, s * 1.1, 0, 0, 0, -0.5, 1.4, 0.7, 0.8)];
const GEO = {
  red: merge(ribbon('#e0344a', '#fff1d8', 0.85)),
  gold: merge([...ribbon('#ffbe2e', '#b3203a', 0.85), part(starShape(0.36, 0.45, 0.12), '#fff3b0', 0, 1.42, 0)]),
};
const bigBox = new THREE.BoxGeometry(1.08, 1.12, 1.08).translate(0, 0.43, 0);
const SHARED = new Set([GEO.red, GEO.gold, bigBox]);
export const presentMesh = kind => { const m = new THREE.Mesh(GEO[kind], MAT); m.castShadow = true; return m; };

// top: jump height that clears it. soft: stops you without costing a present.
const SOLID = { snowman: { r: 0.85, top: 1.9, spring: 0.35, wobble: 0.16 }, drift: { r: 1.45, top: 0.5, spring: 0.05, soft: true, wobble: 0 }, log: { r: 0.42, half: 2.2, top: 0.62, spring: 0.25, wobble: 0.03 }, crystal: { r: 0.9, top: 2, spring: 0.35, wobble: 0.03 } };

export class Items {
  constructor(scene, emit) { this.scene = scene; this.emit = emit; this.group = null; this.contrast = false; }

  // Random spot on the ice away from the tree, the shore and everything already placed.
  spot(space = 5, margin = 7, near = null, pond = false) {
    const L = pond ? POND : { x: 0, z: 0, ...LAKE }; if (pond) margin = Math.min(margin, 4);
    for (let i = 0; i < 300; i++) {
      let x, z;
      if (near && i < 120) { const a = rand(6.28), r = rand(2.6, 5); x = near.x + Math.cos(a) * r; z = near.z + Math.sin(a) * r; }
      else { x = L.x + rand(-L.a, L.a); z = L.z + rand(-L.b, L.b); }
      if (edgeDist(x, z) > -margin || Math.hypot(x, z) < 15) continue;
      // Keep the mouths of the bridge and tunnel open.
      if ([BRIDGE, TUNNEL].some(p => Math.abs(z - p.z) < 6 && x > p.x0 - 12 && x < p.x1 + 10)) continue;
      const gap = near && i < 120 ? 2.2 : space;
      if (this.solid.some(o => Math.hypot(o.x - x, o.z - z) < gap + o.r) || this.presents.some(o => Math.hypot(o.x - x, o.z - z) < gap) || this.extras.some(o => Math.hypot(o.x - x, o.z - z) < gap)) continue;
      return { x, z };
    }
    return pond ? { x: POND.x + rand(-12, 12), z: rand(-10, 10) } : { x: rand(-50, 50), z: 30 };
  }

  setup(level, relaxed) {
    if (this.group) { this.scene.remove(this.group); this.group.traverse(o => { if (o.isMesh && !SHARED.has(o.geometry)) o.geometry.dispose(); }); }
    this.group = new THREE.Group(); this.scene.add(this.group); this.t = 0;
    this.solid = []; this.presents = []; this.extras = []; this.carried = []; this.flying = []; this.magnet = 0; this.level = level;
    // Keep the starting lane clear.
    this.solid.push({ kind: 'start', x: 0, z: 46, r: 7 });
    const put = (kind, r, make, n) => { for (let i = 0; i < n; i++) { const p = this.spot(4 + r, 7, null, i % 7 === 3); const m = make(); m.position.set(p.x, 0, p.z); const turn = rand(6.28); m.rotation.y = turn; this.group.add(m); this.solid.push({ kind, ...p, r, mesh: m, wob: 0, turn }); } };
    put('snowman', 0.85, () => this.snowman(), level.snowmen);
    put('drift', 1.85, () => model([part(ball(1.7, 1), '#f7fbff', 0, 0, 0, 0, 0.3, 0, 1.15, 0.34, 0.9), part(ball(1.0, 1), '#e4eefb', 0.9, 0, 0.5, 0, 0, 0, 1, 0.38, 1)]), level.drifts);
    put('log', 2.7, () => model([part(cyl(0.34, 0.38, 4.6, 9), '#7a4f33', 0, 0.36, 0, 0, 0, Math.PI / 2), part(cyl(0.3, 0.3, 4.64, 9), '#e2bd8b', 0, 0.36, 0, 0, 0, Math.PI / 2), part(box(3.9, 0.12, 0.42), '#f7fbff', 0, 0.72, 0), part(cyl(0.09, 0.12, 0.6, 5), '#7a4f33', 0.9, 0.75, 0.15, 0.5), part(cyl(0.08, 0.1, 0.5, 5), '#7a4f33', -1.2, 0.6, -0.3, -0.9)]), level.logs);
    put('crystal', 1.05, () => model(Array.from({ length: 6 }, (_, i) => { const a = i * 1.05, r = i ? 0.55 : 0, h = i ? rand(1, 1.9) : 2.7; return part(cone(i ? 0.36 : 0.5, h, 5), i % 2 ? '#bdeaff' : '#7fcdf5', Math.cos(a) * r, h * 0.42, Math.sin(a) * r, Math.sin(a) * 0.32, a, -Math.cos(a) * 0.32); })), level.crystals);
    put('rough', 4, () => this.rough(), level.rough);
    put('cracked', 3.6, () => this.cracked(), level.cracked);
    if (level.endless) for (let i = 0; i < 8; i++) this.addPresent(i % 4 === 3 ? 'gold' : 'red', i % 4 === 2 ? this.spot(5, 5, null, true) : null);
    else {
      const t = level.inTunnel, b = level.onBridge;
      for (let i = 0; i < t; i++) this.addPresent('gold', { x: (TUNNEL.x0 + TUNNEL.x1) / 2 + (i - (t - 1) / 2) * 12, z: TUNNEL.z });
      for (let i = 0; i < b; i++) this.addPresent('gold', { x: (BRIDGE.x0 + BRIDGE.x1) / 2, z: BRIDGE.z });
      for (let i = 0; i < level.gold - t - b; i++) this.addPresent('gold');
      for (let i = 0; i < level.red; i++) this.addPresent('red', i < level.far ? this.spot(5, 5, null, true) : null);
    }
    for (let i = 0; i < level.cocoa; i++) this.addExtra('cocoa');
    for (let i = 0; i < level.candy; i++) this.addExtra('candy');
  }
  snowman() {
    return model([part(ball(0.75, 1), '#ffffff', 0, 0.6, 0), part(ball(0.54, 1), '#ffffff', 0, 1.45, 0), part(ball(0.38, 1), '#ffffff', 0, 2.1, 0), part(cone(0.07, 0.4, 6), '#f08a2c', 0, 2.1, 0.5, Math.PI / 2), part(ball(0.05), '#1d2238', 0.13, 2.22, 0.34), part(ball(0.05), '#1d2238', -0.13, 2.22, 0.34),
      ...[1.25, 1.45, 1.65].map(y => part(ball(0.055), '#1d2238', 0, y, 0.53)), part(cyl(0.45, 0.45, 0.05, 12), '#1d2238', 0, 2.38, 0), part(cyl(0.29, 0.29, 0.42, 12), '#1d2238', 0, 2.6, 0), part(cyl(0.3, 0.3, 0.09, 12), '#d13a4e', 0, 2.46, 0), part(new THREE.TorusGeometry(0.33, 0.1, 6, 12), pick(['#2f9e78', '#d13a4e', '#f2c14e']), 0, 1.82, 0, Math.PI / 2),
      part(cyl(0.035, 0.045, 0.95, 5), '#6b4632', 0.8, 1.65, 0, 0, 0, -1.1), part(cyl(0.035, 0.045, 0.95, 5), '#6b4632', -0.8, 1.65, 0, 0, 0, 1.1)]);
  }
  rough() {
    // Flat frosted scrapes: clearly part of the surface, so skating over them makes sense.
    const p = [part(new THREE.CircleGeometry(4, 16), '#a9cfe6', 0, 0.012, 0, -Math.PI / 2)]; for (let i = 0; i < 60; i++) { const a = rand(6.28), r = 3.7 * Math.sqrt(Math.random()); p.push(part(box(rand(0.4, 1.5), 0.02, rand(0.05, 0.16)), pick(['#e6f2fc', '#cfe4f3', '#ffffff']), Math.cos(a) * r, 0.03, Math.sin(a) * r, 0, rand(-0.5, 0.5) + 0.6, 0)); }
    return model(p, false);
  }
  cracked() {
    const p = [part(new THREE.CircleGeometry(3.6, 18), '#1f4f7d', 0, 0.02, 0, -Math.PI / 2)];
    for (let i = 0; i < 9; i++) { let a = (i / 9) * 6.28 + rand(0.4), x = 0, z = 0; for (let k = 0; k < 4; k++) { a += rand(-0.5, 0.5); const l = 0.95; p.push(part(box(l, 0.02, rand(0.05, 0.13)), '#f2faff', x + (Math.cos(a) * l) / 2, 0.035, z + (Math.sin(a) * l) / 2, 0, -a, 0)); x += Math.cos(a) * l; z += Math.sin(a) * l; } }
    return model(p, false);
  }

  addPresent(kind, at, y = 0, bonus = false) {
    const p = at || this.spot(5, 7, kind === 'gold' ? pick(this.solid.filter(s => ['snowman', 'cracked', 'crystal'].includes(s.kind))) : null);
    const g = new THREE.Group(), m = presentMesh(kind), gl = glow(kind === 'gold' ? '#ffd34d' : '#ff7d86', kind === 'gold' ? 2.9 : 2.5, 0.6); gl.position.y = 1.15;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.5, 9, 8, 1, true), new THREE.MeshBasicMaterial({ color: kind === 'gold' ? '#ffd34d' : '#ff8a92', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); beam.position.y = 4.5;
    const line = new THREE.Mesh(bigBox, outlineMat), halo = new THREE.Mesh(bigBox, new THREE.MeshBasicMaterial({ color: '#ffff00', side: THREE.BackSide, fog: false })); halo.scale.setScalar(1.14); halo.position.y = -0.06; line.visible = halo.visible = this.contrast;
    m.add(line, halo); g.add(m, gl, beam); g.position.set(p.x, y, p.z); this.group.add(g);
    const o = { kind, base: bonus ? 0 : surfaceHeight(p.x, p.z), x: p.x, z: p.z, y, vy: 0, g, m, beam, gl, lines: [line, halo], phase: rand(6), bonus, ttl: 0, lock: 0 };
    this.presents.push(o); return o;
  }
  addExtra(kind) {
    const p = this.spot(5), g = new THREE.Group();
    const m = kind === 'cocoa' ? model([part(cyl(0.42, 0.34, 0.75, 12), '#ffffff', 0, 0.45, 0), part(cyl(0.425, 0.4, 0.2, 12), '#d13a4e', 0, 0.5, 0), part(cyl(0.37, 0.37, 0.04, 12), '#5b3221', 0, 0.82, 0), part(new THREE.TorusGeometry(0.2, 0.06, 6, 10), '#ffffff', 0.48, 0.48, 0), part(ball(0.13), '#fff8ec', 0.1, 0.87, 0.06), part(ball(0.11), '#fff8ec', -0.12, 0.87, -0.05)])
      : model([...Array.from({ length: 8 }, (_, i) => part(cyl(0.11, 0.11, 0.16, 8), i % 2 ? '#ffffff' : '#e0344a', 0, 0.1 + i * 0.155, 0)), ...Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * Math.PI; return part(cyl(0.11, 0.11, 0.17, 8), i % 2 ? '#e0344a' : '#ffffff', 0.27 - Math.cos(a) * 0.27, 1.27 + Math.sin(a) * 0.27, 0, 0, 0, -a); })]);
    /* no glow: only presents glow */ g.add(m); g.position.set(p.x, 0, p.z); this.group.add(g);
    this.extras.push({ kind, x: p.x, z: p.z, g, m, wait: 0, beat: rand(5) });
  }
  setContrast(on) { this.contrast = on; this.presents?.forEach(p => p.lines.forEach(l => (l.visible = on))); }
  remove(p) { this.group.remove(p.g); this.presents.splice(this.presents.indexOf(p), 1); }
  dropFromSky(x, z) { const p = this.addPresent('gold', { x, z }, 21, true); p.fall = true; }

  restack(player) {
    player.load.clear();
    const at = [[0.17, 0, 0.25], [-0.17, 0, -0.22], [-0.17, 0, 0.26], [0.17, 0, -0.2], [0, 0.42, 0]];
    this.carried.forEach((k, i) => { const m = presentMesh(k); m.scale.setScalar(0.48); m.position.set(at[i][0], 0.3 + at[i][1], at[i][2]); player.load.add(m); });
  }
  dropOne(player) {
    if (!this.carried.length) return false;
    const kind = this.carried.pop(), a = player.h + Math.PI + rand(-0.9, 0.9);
    const p = this.addPresent(kind, { x: player.x, z: player.z }, 1); p.vx = Math.sin(a) * 4; p.vz = Math.cos(a) * 4; p.vy = 4; p.lock = 0.9; p.ttl = ITEMS.dropTime; p.fall = true;
    this.restack(player); return true;
  }

  surface(player) {
    const s = { slow: 1, wobble: 0, drag: 0 }; if (player.alt > 0.3) return s;
    for (const o of this.solid) {
      const d = Math.hypot(o.x - player.x, o.z - player.z);
      if (o.kind === 'rough' && d < o.r) s.slow = 0.55; else if (o.kind === 'cracked' && d < o.r) s.wobble = 2.6;
    }
    if (s.slow < 1 && !s.drag) s.drag = 0.7;
    return s;
  }

  update(dt, player, live) {
    this.t += dt; this.magnet = Math.max(0, this.magnet - dt);
    for (const o of this.solid) {
      const S = SOLID[o.kind]; if (!S) continue;
      if (o.wob > 0) { o.wob = Math.max(0, o.wob - dt); o.mesh.rotation.z = Math.sin(o.wob * 22) * S.wobble * o.wob; }
      if (!live || player.alt > S.top || player.floor < -0.5) continue;
      let cx = o.x, cz = o.z; // logs collide along their whole length
      if (S.half) { const ax = Math.cos(o.turn), az = -Math.sin(o.turn), q = clamp((player.x - o.x) * ax + (player.z - o.z) * az, -S.half, S.half); cx += ax * q; cz += az * q; }
      if (Math.hypot(cx - player.x, cz - player.z) < S.r + 0.35) { const v = player.bounce(cx, cz, S.r + 0.36, S.spring); if (v > 1.5) { o.wob = 1; this.emit(S.soft ? 'thud' : 'hit', { what: o.kind, v }); } }
    }
    for (const p of [...this.presents]) {
      p.lock = Math.max(0, p.lock - dt);
      if (p.fall) {
        if (p.bonus) p.y = Math.max(0, p.y - 7 * dt); else { p.vy -= 14 * dt; p.y = Math.max(0, p.y + p.vy * dt); if (edgeDist(p.x + p.vx * dt, p.z + p.vz * dt) < -1.5) { p.x += p.vx * dt; p.z += p.vz * dt; } }
        if (p.y === 0) p.fall = false;
      }
      if (p.ttl > 0) { p.ttl -= dt; p.g.visible = p.ttl > 2.5 || Math.sin(p.ttl * 18) > -0.2; if (p.ttl <= 0) { const k = p.kind; this.remove(p); this.addPresent(k); this.emit('moved'); continue; } }
      const dx = player.x - p.x, dz = player.z - p.z, d = Math.hypot(dx, dz), room = this.carried.length < SKATE.maxCarry;
      if (live && this.magnet > 0 && room && d < ITEMS.magnetRadius && d > 0.1 && !p.lock) { const v = Math.min(d, ITEMS.magnetSpeed * dt); p.x += (dx / d) * v; p.z += (dz / d) * v; }
      p.g.position.set(p.x, p.base + p.y + 0.18 + Math.sin(this.t * 2.4 + p.phase) * 0.12, p.z); p.m.rotation.y = this.t * 0.9 + p.phase;
      const far = smooth(5, 26, d); p.beam.material.opacity = 0.17 * far; p.beam.visible = far > 0.01; p.gl.material.opacity = 0.25 + 0.35 * far;
      if (live && d < ITEMS.pickupRadius && p.y < 2.2 && player.alt < 2 && !p.lock) {
        if (room) { this.carried.push(p.kind); this.remove(p); this.restack(player); this.emit('pickup', { kind: p.kind, x: p.x, z: p.z }); }
        else this.emit('full');
      }
    }
    for (const e of this.extras) {
      if (e.wait > 0) { e.wait -= dt; if (e.wait <= 0) { Object.assign(e, this.spot(5), { beat: 0 }); e.g.visible = true; } continue; }
      // Sits still, then every few seconds spins through three quick hops to catch the eye.
      e.beat = (e.beat + dt) % 5; const q = e.beat / 1.8, hop = q < 1 ? Math.abs(Math.sin(q * Math.PI * 3)) : 0, sq = q < 1 ? 1 + (hop - 0.35) * 0.14 : 1;
      e.g.position.set(e.x, 0.04 + hop * 0.85, e.z); e.m.rotation.y = q < 1 ? smooth(0, 1, q) * Math.PI * 4 : 0; e.m.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      if (live && Math.hypot(player.x - e.x, player.z - e.z) < 1.6 && player.alt < 1.6) {
        e.wait = ITEMS.respawn; e.g.visible = false; this.emit('extra', { kind: e.kind });
        if (e.kind === 'cocoa') player.addSpirit(SPIRIT.cocoa); else this.magnet = ITEMS.magnetTime;
      }
    }
    // Delivered presents hop from the sled to the foot of the tree.
    for (const f of [...this.flying]) {
      f.t += dt * 1.7; const q = Math.min(1, f.t); f.m.position.lerpVectors(f.a, f.b, q); f.m.position.y += Math.sin(q * Math.PI) * 4; f.m.rotation.y += dt * 8;
      if (q === 1) this.flying.splice(this.flying.indexOf(f), 1);
    }
  }
  deliver(player) {
    const kind = this.carried.pop(); if (!kind) return null;
    const m = presentMesh(kind), a = Math.atan2(player.x, player.z) + rand(-1.4, 1.4), r = rand(4.3, 4.9);
    m.scale.setScalar(0.75); this.group.add(m);
    this.flying.push({ m, t: 0, a: new THREE.Vector3(player.sx, 0.6, player.sz), b: new THREE.Vector3(Math.sin(a) * r, 0.45, Math.cos(a) * r) });
    this.restack(player); return { kind, pts: SCORE[kind] };
  }
  nearest(player) { let best = null, bd = 1e9; for (const p of this.presents) { const w = route(player.x, player.z, p.x, p.z); if (w.d < bd) { bd = w.d; best = { p, ...w }; } } return best; }
}
