import * as THREE from 'three';
import { rand, pick, glowTexture } from './util.js';

const VERT = `attribute float size; attribute vec4 tint; varying vec4 vC; uniform float uScale;
void main(){ vC=tint; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=size*uScale/max(.1,-p.z); }`;
const FRAG = `uniform sampler2D map; varying vec4 vC; void main(){ float a=texture2D(map,gl_PointCoord).a*vC.a; if(a<.01)discard; gl_FragColor=vec4(vC.rgb,a);
#include <colorspace_fragment>
}`;
export const pixelScale = { value: 600 };

class Pool {
  constructor(scene, n, additive) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ life: 0 }));
    const g = (this.g = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(n), 1));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { map: { value: glowTexture() }, uScale: pixelScale }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  add(o) { const p = this.p[this.i]; this.i = (this.i + 1) % this.n; Object.assign(p, { vx: 0, vy: 0, vz: 0, g: 0, drag: 0, grow: 0, a: 1 }, o); p.max = p.life; }
  update(dt) {
    const { position: P, tint: C, size: S } = this.g.attributes;
    this.p.forEach((p, i) => {
      if (p.life <= 0) { S.array[i] = 0; C.array[i * 4 + 3] = 0; return; }
      p.life -= dt; const f = Math.exp(-p.drag * dt); p.vx *= f; p.vz *= f; p.vy = p.vy * f - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      P.setXYZ(i, p.x, p.y, p.z); C.setXYZW(i, p.c.r, p.c.g, p.c.b, p.a * Math.max(0, p.life / p.max)); S.array[i] = p.size + p.grow * (p.max - p.life);
    });
    P.needsUpdate = C.needsUpdate = S.needsUpdate = true;
  }
  clear() { this.p.forEach(p => (p.life = 0)); }
}
const WHITE = new THREE.Color('#ffffff'), GOLD = new THREE.Color('#ffb52e');
const tint = h => new THREE.Color().setHSL(((h % 1) + 1) % 1, 1, 0.52);

export class Fx {
  constructor(scene) {
    this.soft = new Pool(scene, 420, false); this.bright = new Pool(scene, 2600, true);
    this.marks(scene);
  }
  spray(x, y, z, vx, vz, n = 1) { for (let i = 0; i < n; i++) this.soft.add({ x: x + rand(-0.2, 0.2), y: y + 0.08, z: z + rand(-0.2, 0.2), vx: vx * rand(0.3, 0.7) + rand(-1.2, 1.2), vy: rand(0.8, 2.6), vz: vz * rand(0.3, 0.7) + rand(-1.2, 1.2), g: 7, life: rand(0.3, 0.7), size: rand(0.12, 0.4), c: WHITE, a: 0.85 }); }
  puff(x, y, z, size = 0.25, life = 0.9, a = 0.3, vy = 0.3) { this.soft.add({ x, y, z, vx: rand(-0.15, 0.15), vy, vz: rand(-0.15, 0.15), life, size, grow: size * 1.6, c: WHITE, a }); }
  sparkle(x, y, z, n = 1, spread = 0.5, color = GOLD, v = 1) { for (let i = 0; i < n; i++) this.bright.add({ x: x + rand(-spread, spread), y: y + rand(-spread, spread), z: z + rand(-spread, spread), vx: rand(-v, v), vy: rand(-0.3, v), vz: rand(-v, v), g: 0.6, life: rand(0.5, 1.1), size: rand(0.2, 0.55), c: color }); }
  // Many-coloured fireworks: rockets climb, then burst as shells, rings, willows, rainbows or stars.
  rocket(x, y, z) { const c = tint(Math.random()); for (let i = 0; i < 16; i++) this.bright.add({ x: x + rand(-0.15, 0.15), y: y * (0.35 + (i / 16) * 0.62), z: z + rand(-0.15, 0.15), vy: rand(-1, 1), g: 1, life: 0.25 + (i / 16) * 0.5, size: 0.5, c: i % 2 ? GOLD : c }); }
  firework(x, y, z) {
    const kind = pick(['shell', 'shell', 'ring', 'willow', 'rainbow', 'rainbow', 'star']), h = Math.random(), A = tint(h), B = tint(h + rand(0.3, 0.6)), C = tint(h + 0.8), tilt = rand(-0.7, 0.7);
    this.bright.add({ x, y, z, life: 0.28, size: 7, c: A, a: 0.45 });
    const n = kind === 'ring' ? 90 : 150;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 * (kind === 'ring' ? 1 : 21), u = rand(-1, 1), q = Math.sqrt(1 - u * u); let vx = Math.cos(a) * q, vy = u, vz = Math.sin(a) * q, v = rand(9, 13), c = A, life = rand(1.3, 2.2), g = 2.4, size = rand(1, 1.7), drag = 1.15;
      if (kind === 'shell') { const inner = i % 3 === 0; c = inner ? C : i % 2 ? A : B; v = inner ? rand(3, 6) : 12.5; }
      if (kind === 'ring') { const outer = i % 3; vx = Math.cos(a); vy = Math.sin(a) * tilt; vz = Math.sin(a) * Math.sqrt(1 - tilt * tilt); v = outer ? 13 : 7; c = outer ? A : B; }
      if (kind === 'willow') { c = i % 4 ? GOLD : A; v = rand(6, 11); g = 4.6; life = rand(2, 3); size = rand(0.7, 1.2); }
      if (kind === 'rainbow') c = tint(Math.atan2(vx, vz) / 6.283 + 0.5);
      if (kind === 'star') { const k = Math.abs((((a * 5) / 6.283) % 1) - 0.5) * 2; const th = Math.atan2(x, z); vx = Math.cos(a / 21) * Math.cos(th); vz = -Math.cos(a / 21) * Math.sin(th); vy = Math.sin(a / 21); const p = Math.abs((((i / n) * 5) % 1) - 0.5) * 2; v = 6 + 8 * p + k * 0.2; c = p > 0.5 ? A : B; }
      v *= 1.3; size *= 1.25;
      this.bright.add({ x, y, z, vx: vx * v, vy: vy * v, vz: vz * v, g, drag, life, size, c });
    }
  }
  // Skate marks: a ring buffer of thin quads that fade in the shader after ten seconds.
  marks(scene) {
    this.N = 900; this.mi = 0; const g = (this.mg = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.N * 12), 3)); g.setAttribute('born', new THREE.BufferAttribute(new Float32Array(this.N * 4).fill(-99), 1));
    const idx = []; for (let i = 0; i < this.N; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); g.setIndex(idx);
    this.mm = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: 'attribute float born; varying float a; uniform float t; void main(){ a=clamp(1.-(t-born)/10.,0.,1.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(1.,1.,1.,a*.55); }' });
    const m = new THREE.Mesh(g, this.mm); m.frustumCulled = false; m.renderOrder = 3; scene.add(m); this.last = [null, null];
  }
  mark(k, x, z, on, w = 0.035, y = 0) {
    const l = this.last[k];
    if (!on) { this.last[k] = null; return; }
    if (!l) { this.last[k] = { x, z, y }; return; }
    const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz); if (d < 0.45) return;
    if (d < 4) {
      const nx = (-dz / d) * w, nz = (dx / d) * w, P = this.mg.attributes.position, B = this.mg.attributes.born, i = this.mi * 4;
      P.setXYZ(i, l.x + nx, l.y + 0.018, l.z + nz); P.setXYZ(i + 1, l.x - nx, l.y + 0.018, l.z - nz); P.setXYZ(i + 2, x + nx, y + 0.018, z + nz); P.setXYZ(i + 3, x - nx, y + 0.018, z - nz);
      for (let j = 0; j < 4; j++) B.setX(i + j, this.mm.uniforms.t.value);
      P.needsUpdate = B.needsUpdate = true; this.mi = (this.mi + 1) % this.N;
    }
    this.last[k] = { x, z, y };
  }
  update(dt) { this.mm.uniforms.t.value += dt; this.soft.update(dt); this.bright.update(dt); }
  reset() { this.soft.clear(); this.bright.clear(); this.mg.attributes.born.array.fill(-99); this.mg.attributes.born.needsUpdate = true; this.last = [null, null]; }
}
