import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAKE, POND, BRIDGE, TUNNEL } from './config.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = list => list[Math.floor(Math.random() * list.length)];

export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let u = x - xi, v = y - yi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export function ridged(x, y) {
  let sum = 0, amp = 0.55;
  for (let i = 0; i < 4; i++) { sum += (1 - Math.abs(noise(x, y) * 2 - 1)) * amp; x = x * 2.1 + 7; y = y * 2.1 + 3; amp *= 0.5; }
  return sum;
}

// Distance outside a lake's edge along the line from its centre. Negative on the ice.
const ellipse = (x, z, a, b) => { const r = Math.hypot(x, z); return r < 0.001 ? -b : r - 1 / Math.sqrt((x / r / a) ** 2 + (z / r / b) ** 2); };
export const mainDist = (x, z) => ellipse(x, z, LAKE.a, LAKE.b);
export const pondDist = (x, z) => ellipse(x - POND.x, z - POND.z, POND.a, POND.b);
export const edgeDist = (x, z) => Math.min(mainDist(x, z), pondDist(x, z));

// Which passage is above or below this spot, if any.
export function pathAt(x, z) {
  if (Math.abs(z - BRIDGE.z) < BRIDGE.w && x > BRIDGE.x0 && x < BRIDGE.x1) return BRIDGE;
  if (Math.abs(z - TUNNEL.z) < TUNNEL.w && x > TUNNEL.x0 && x < TUNNEL.x1) return TUNNEL;
  return null;
}
export function pathHeight(p, x) {
  if (p === BRIDGE) return (BRIDGE.h * (1 - Math.cos(2 * Math.PI * clamp((x - p.x0) / (p.x1 - p.x0), 0, 1)))) / 2;
  return -p.depth * smooth(p.x0, p.x0 + p.ramp, x) * (1 - smooth(p.x1 - p.ramp, p.x1, x));
}
export const surfaceHeight = (x, z) => { const p = pathAt(x, z); return p ? pathHeight(p, x) : Math.max(0, groundHeight(x, z)); };

// Where to head next to reach a target that may be on the other lake.
export function route(x, z, tx, tz) {
  const area = q => (q < 97 ? 0 : q > 143.5 ? 2 : 1), a = area(x), b = area(tx), direct = { x: tx, z: tz, d: Math.hypot(tx - x, tz - z), via: null };
  if (a === b && a !== 1) return direct;
  if (a === 1) { const p = Math.abs(z - BRIDGE.z) < Math.abs(z - TUNNEL.z) ? BRIDGE : TUNNEL; if (b === 1 && Math.abs(tz - p.z) < p.w) return direct; const ex = tx > x ? p.x1 + 3 : p.x0 - 3; return { x: ex, z: p.z, d: Math.abs(ex - x) + Math.hypot(tx - ex, tz - p.z), via: p }; }
  let best = null;
  for (const p of [BRIDGE, TUNNEL]) {
    if (b === 1 && Math.abs(tz - p.z) >= p.w) continue;
    const mx = a === 0 ? p.x0 - 4 : p.x1 + 4, near = Math.hypot(mx - x, p.z - z), d = near + Math.hypot(tx - mx, tz - p.z);
    if (!best || d < best.d) best = { x: near < 5 ? mx + (a === 0 ? 14 : -14) : mx, z: p.z, d, via: p };
  }
  return best;
}

export function groundHeight(x, z) {
  const d = edgeDist(x, z);
  let h = smooth(-1.5, 6, d) * 1.7 - 0.08 - (1 - smooth(-6, -2, d)) * 0.6;
  h += smooth(12, 60, d) * (4 + 9 * noise(x * 0.03 + 9, z * 0.03));
  h += smooth(45, 190, d) * (18 + 60 * ridged(x * 0.011 + 3, z * 0.011)) * (1 - 0.5 * smooth(230, 330, d));
  const peak = Math.hypot(x - 58, (z + 235) * 0.9);
  h += 98 * Math.max(0, 1 - peak / 95) ** 1.25 * (0.75 + 0.35 * ridged(x * 0.03, z * 0.03));
  // A mound hides the tunnel and a shallow gorge opens under the bridge.
  h += 4 * Math.exp(-(((z - TUNNEL.z) / 8) ** 2)) * smooth(100, 108, x) * (1 - smooth(134, 142, x));
  const gorge = Math.exp(-(((z - BRIDGE.z) / 7) ** 4)) * smooth(99, 106, x) * (1 - smooth(135, 142, x));
  h = lerp(h, Math.min(h, 0.4), gorge);
  const village = Math.min(1, 1.6 * Math.exp(-(((x + 128) / 32) ** 2) - ((z / 48) ** 2)));
  return lerp(h, Math.min(h, 1.62), village);
}

// Coloured geometry part. Parts are merged so each model costs very few draw calls.
export function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
export const merge = parts => mergeGeometries(parts);
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
export const cone = (r, h, s = 7) => new THREE.ConeGeometry(r, h, s);
export const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);

export const MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export function model(parts, shadow = true) {
  const m = new THREE.Mesh(merge(parts), MAT);
  m.castShadow = shadow;
  return m;
}

let glowTex;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (glowTex = new THREE.CanvasTexture(c));
}
export function glow(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}
export function starShape(r = 1, inner = 0.45, depth = 0.3) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * inner : r;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}
