import * as THREE from 'three';
import { part, model, box, cyl, cone, ball, MAT, merge } from './util.js';

const DARK = '#1d2238', STEEL = '#cfd8e3';
const pivot = (mesh, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); g.add(mesh); return g; };

// People face +z. Limbs pivot at hip and shoulder so they can be posed from code.
export function makePerson({ jacket = '#c8324a', trim = '#ffffff', pants = '#27304f', hat = '#f2c14e', scarf = '#2f9e78', skin = '#f0c4a0', style = 'classic', scale = 1 } = {}) {
  const root = new THREE.Group(), body = new THREE.Group();
  body.rotation.order = 'YXZ'; body.position.y = 0.88; root.add(body);
  const t = [];
  if (style === 'snowman') {
    t.push(part(ball(0.42, 2), '#f6fbff', 0, 0.26, 0), part(ball(0.33, 2), '#f6fbff', 0, 0.66, 0));
    for (const y of [0.2, 0.4, 0.62]) t.push(part(ball(0.04), DARK, 0, y, y < 0.5 ? 0.42 : 0.33));
  } else {
    t.push(part(cyl(0.2, 0.28, 0.62, 9), jacket, 0, 0.3, 0, 0, 0, 0, 1, 1, 0.8), part(ball(0.215), jacket, 0, 0.56, 0, 0, 0, 0, 1.1, 0.7, 0.85));
    t.push(part(cyl(0.29, 0.3, 0.09, 9), trim, 0, 0.02, 0, 0, 0, 0, 1, 1, 0.82));
  }
  if (style === 'santa') t.push(part(box(0.09, 0.56, 0.05), '#ffffff', 0, 0.32, 0.2), part(cyl(0.268, 0.272, 0.07, 9), DARK, 0, 0.17, 0, 0, 0, 0, 1, 1, 0.84), part(box(0.11, 0.09, 0.04), '#f2c14e', 0, 0.17, 0.235));
  if (style === 'reindeer') {
    for (const y of [0.18, 0.44]) t.push(part(cyl(0.25, 0.258, 0.05, 9), '#f6fbff', 0, y, 0, 0, 0, 0, 1, 1, 0.84));
    t.push(part(ball(0.06), '#e0343f', 0, 0.31, -0.2), part(ball(0.06), '#e0343f', 0, 0.31, 0.2));
  }
  if (style === 'elf') for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; t.push(part(cone(0.09, 0.18, 4), '#e0343f', Math.sin(a) * 0.24, 0.55, Math.cos(a) * 0.2, Math.PI)); }
  // Head
  const hy = style === 'snowman' ? 1.05 : 0.86;
  t.push(part(ball(0.19, 2), style === 'snowman' ? '#f6fbff' : skin, 0, hy, 0));
  t.push(part(ball(0.025), DARK, 0.07, hy + 0.03, 0.172), part(ball(0.025), DARK, -0.07, hy + 0.03, 0.172));
  if (style === 'snowman') {
    t.push(part(cone(0.045, 0.26, 6), '#f08a2c', 0, hy - 0.02, 0.29, Math.PI / 2), part(cyl(0.27, 0.27, 0.03, 12), DARK, 0, hy + 0.14, 0), part(cyl(0.17, 0.17, 0.27, 12), DARK, 0, hy + 0.28, 0), part(cyl(0.175, 0.175, 0.06, 12), '#c8324a', 0, hy + 0.19, 0));
  } else {
    t.push(part(ball(0.032), style === 'reindeer' ? '#e0343f' : '#e8a98a', 0, hy - 0.02, 0.195, 0, 0, 0, style === 'reindeer' ? 1.7 : 1));
    if (style === 'elf' || style === 'santa') {
      const c = style === 'elf' ? '#2f9e58' : '#c8324a';
      t.push(part(cone(0.2, 0.44, 9), c, 0, hy + 0.3, -0.05, -0.3), part(cyl(0.205, 0.205, 0.08, 10), style === 'elf' ? '#e0343f' : '#ffffff', 0, hy + 0.09, 0), part(ball(0.06), '#ffffff', 0, hy + 0.51, -0.12));
      if (style === 'elf') for (const s of [1, -1]) t.push(part(cone(0.05, 0.17, 5), skin, 0.22 * s, hy + 0.02, 0, 0, 0, -1.2 * s));
      else t.push(part(ball(0.15), '#ffffff', 0, hy - 0.13, 0.1, 0, 0, 0, 1, 0.9, 0.6));
    } else {
      t.push(part(new THREE.SphereGeometry(0.205, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), hat, 0, hy + 0.03, -0.01), part(cyl(0.222, 0.226, 0.09, 12), trim, 0, hy + 0.06, 0), part(ball(0.065), trim, 0, hy + 0.26, 0));
      if (style === 'reindeer') for (const s of [1, -1]) t.push(part(cyl(0.02, 0.025, 0.3, 5), '#8a5a35', 0.17 * s, hy + 0.32, 0, 0, 0, -0.5 * s), part(cyl(0.015, 0.02, 0.16, 5), '#8a5a35', 0.26 * s, hy + 0.36, 0, 0, 0, -1.3 * s));
    }
  }
  t.push(part(new THREE.TorusGeometry(0.15, 0.06, 6, 10), scarf, 0, hy - 0.18, 0, Math.PI / 2));
  body.add(model(t));

  const sleeve = style === 'snowman' ? '#7a5230' : jacket, w = style === 'snowman' ? 0.4 : 1;
  const arm = s => {
    const g = pivot(model([part(cyl(0.075, 0.07, 0.5, 7), sleeve, 0, -0.24, 0, 0, 0, 0, w, 1, w), part(cyl(0.08, 0.08, 0.06, 7), trim, 0, -0.46, 0, 0, 0, 0, w, 1, w), part(ball(0.08), scarf, 0, -0.55, 0)]), 0.28 * s, 0.55, 0);
    body.add(g); return g;
  };
  const leg = s => {
    const g = pivot(model([part(cyl(0.105, 0.085, 0.7, 7), style === 'snowman' ? '#f6fbff' : pants, 0, -0.36, 0), part(box(0.14, 0.16, 0.3), '#5b3a2a', 0, -0.74, 0.05), part(box(0.03, 0.07, 0.38), STEEL, 0, -0.845, 0.05)]), 0.12 * s, 0.88, 0);
    root.add(g); return g;
  };
  const tail = pivot(new THREE.Mesh(merge([part(box(0.12, 0.46, 0.04), scarf, 0, -0.23, 0), part(box(0.12, 0.05, 0.045), trim, 0, -0.4, 0)]), MAT), 0.08, hy - 0.16, -0.17);
  tail.children[0].castShadow = true;
  body.add(tail);
  const p = { root, body, armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1), tail };
  root.scale.setScalar(scale);
  return p;
}

// speed01: 0 still .. 1 flat out. push: 0 gliding .. 1 striding. phase advances with distance.
export function poseSkate(p, phase, speed01, push, lean = 0, t = 0) {
  const s = Math.sin(phase), amp = push * (0.35 + 0.65 * speed01);
  const L = Math.max(0, s), R = Math.max(0, -s);
  p.legL.rotation.set(L * 0.85 * amp - 0.12 * speed01, 0, L * 0.5 * amp + 0.05);
  p.legR.rotation.set(R * 0.85 * amp - 0.12 * speed01, 0, -R * 0.5 * amp - 0.05);
  p.body.rotation.set(0.08 + 0.34 * speed01, s * 0.16 * amp, -s * 0.1 * amp);
  const idle = Math.sin(t * 1.6) * 0.04;
  p.armL.rotation.set(s * 0.95 * amp + idle + 0.15 * speed01, 0, 0.28 + 0.3 * speed01 + Math.abs(lean) * 0.5);
  p.armR.rotation.set(-s * 0.95 * amp - idle + 0.15 * speed01, 0, -0.28 - 0.3 * speed01 - Math.abs(lean) * 0.5);
  p.tail.rotation.x = 0.15 + speed01 * 1.0 + Math.sin(t * 9) * 0.12 * speed01;
}

export const OUTFIT_LOOKS = {
  classic: { jacket: '#d13a4e', trim: '#fff6e4', hat: '#d13a4e', scarf: '#f2c14e', pants: '#27304f' },
  elf: { style: 'elf', jacket: '#2f9e58', trim: '#f2c14e', scarf: '#e0343f', pants: '#e0343f' },
  reindeer: { style: 'reindeer', jacket: '#7d4a2b', trim: '#f6ead6', hat: '#7d4a2b', scarf: '#2f9e58', pants: '#3a2a3f' },
  santa: { style: 'santa', jacket: '#c8263a', trim: '#ffffff', scarf: '#ffffff', pants: '#c8263a' },
  snowman: { style: 'snowman', trim: '#ffffff', scarf: '#e0343f' },
};

export function makeDog() {
  const F = '#b8763a', W = '#f7e7cf', root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  body.add(model([part(ball(0.27, 1), F, 0, 0.5, 0, 0, 0, 0, 0.85, 0.85, 1.5), part(ball(0.2, 1), W, 0, 0.47, 0.25), part(ball(0.2, 1), F, 0, 0.8, 0.46), part(box(0.14, 0.12, 0.2), W, 0, 0.74, 0.64), part(ball(0.04), DARK, 0, 0.79, 0.75),
    part(ball(0.026), DARK, 0.09, 0.85, 0.62), part(ball(0.026), DARK, -0.09, 0.85, 0.62), part(cone(0.075, 0.17, 4), F, 0.12, 1.0, 0.42), part(cone(0.075, 0.17, 4), F, -0.12, 1.0, 0.42), part(new THREE.TorusGeometry(0.15, 0.04, 6, 9), '#d13a4e', 0, 0.66, 0.34, 1.0)]));
  const tail = pivot(model([part(cone(0.09, 0.4, 6), W, 0, 0.18, 0)]), 0, 0.6, -0.36); tail.rotation.x = -0.6; body.add(tail);
  const legs = [[0.13, 0.25], [-0.13, 0.25], [0.13, -0.25], [-0.13, -0.25]].map(([x, z]) => { const l = pivot(model([part(cyl(0.05, 0.045, 0.4, 5), F, 0, -0.2, 0)]), x, 0.4, z); root.add(l); return l; });
  return { root, body, tail, legs };
}

export function makeDeer(antlers, nose = DARK) {
  const F = '#9a6a43', root = new THREE.Group();
  const p = [part(ball(0.36, 1), F, 0, 1.15, 0, 0, 0, 0, 0.8, 0.85, 1.6), part(cyl(0.12, 0.18, 0.7, 6), F, 0, 1.55, 0.6, 0.5), part(ball(0.18, 1), F, 0, 1.92, 0.82, 0, 0, 0, 0.8, 0.85, 1.2), part(box(0.14, 0.13, 0.22), '#c49a72', 0, 1.86, 1.02), part(ball(0.05), nose, 0, 1.9, 1.14), part(ball(0.12), '#fff4e4', 0, 1.25, -0.56),
    part(cone(0.06, 0.2, 4), F, 0.17, 2.06, 0.74, 0, 0, -0.9), part(cone(0.06, 0.2, 4), F, -0.17, 2.06, 0.74, 0, 0, 0.9), part(ball(0.025), DARK, 0.12, 1.97, 0.95), part(ball(0.025), DARK, -0.12, 1.97, 0.95)];
  if (antlers) for (const s of [1, -1]) p.push(part(cyl(0.02, 0.03, 0.5, 4), '#d9c3a0', 0.16 * s, 2.3, 0.7, 0, 0, -0.45 * s), part(cyl(0.015, 0.02, 0.28, 4), '#d9c3a0', 0.3 * s, 2.35, 0.74, 0, 0, -1.2 * s), part(cyl(0.015, 0.02, 0.24, 4), '#d9c3a0', 0.2 * s, 2.5, 0.76, 0.6, 0, 0.1 * s));
  root.add(model(p));
  const legs = [[0.17, 0.4], [-0.17, 0.4], [0.17, -0.4], [-0.17, -0.4]].map(([x, z]) => { const l = pivot(model([part(cyl(0.06, 0.04, 0.95, 5), '#7f5535', 0, -0.47, 0)]), x, 0.95, z); root.add(l); return l; });
  return { root, legs };
}

export function makePenguin() {
  const root = new THREE.Group();
  root.add(model([part(ball(0.32, 1), '#232c47', 0, 0.3, 0, 0, 0, 0, 1, 0.85, 1.6), part(ball(0.27, 1), '#ffffff', 0, 0.22, 0.05, 0, 0, 0, 0.95, 0.8, 1.6), part(ball(0.2, 1), '#232c47', 0, 0.45, 0.55), part(cone(0.06, 0.2, 5), '#f5a02c', 0, 0.43, 0.8, Math.PI / 2),
    part(ball(0.045), '#ffffff', 0.09, 0.52, 0.7), part(ball(0.045), '#ffffff', -0.09, 0.52, 0.7), part(ball(0.022), DARK, 0.1, 0.53, 0.74), part(ball(0.022), DARK, -0.1, 0.53, 0.74),
    part(box(0.36, 0.04, 0.2), '#232c47', 0.42, 0.28, 0, 0, 0.5, -0.2), part(box(0.36, 0.04, 0.2), '#232c47', -0.42, 0.28, 0, 0, -0.5, 0.2), part(box(0.13, 0.05, 0.22), '#f5a02c', 0.11, 0.18, -0.58), part(box(0.13, 0.05, 0.22), '#f5a02c', -0.11, 0.18, -0.58), part(new THREE.TorusGeometry(0.17, 0.05, 6, 9), '#d13a4e', 0, 0.38, 0.4)]));
  return root;
}

export function makeSleigh() {
  const root = new THREE.Group(), deer = [];
  root.add(model([part(box(1.6, 0.7, 2.6), '#c8263a', 0, 0.8, 0), part(box(1.7, 0.12, 2.7), '#f2c14e', 0, 1.18, 0), part(box(1.6, 0.9, 0.25), '#c8263a', 0, 1.4, -1.25), part(box(0.1, 0.1, 3.4), '#f2c14e', 0.65, 0.25, 0.1), part(box(0.1, 0.1, 3.4), '#f2c14e', -0.65, 0.25, 0.1), part(ball(0.8, 1), '#7d4a2b', 0, 1.7, -0.7), part(box(0.5, 0.5, 0.5), '#2f9e58', 0.4, 2.2, -0.6, 0.3, 0.4)], false));
  const santa = makePerson(OUTFIT_LOOKS.santa); santa.root.position.set(0, 0.7, 0.35); santa.legL.rotation.x = santa.legR.rotation.x = -1.4; santa.armR.rotation.x = -2.6; santa.armL.rotation.x = -1; root.add(santa.root);
  for (let i = 0; i < 6; i++) { const d = makeDeer(true, i > 3 ? '#ff3b3b' : DARK); d.root.position.set(i % 2 ? 0.75 : -0.75, 0, 3.4 + Math.floor(i / 2) * 2.6); root.add(d.root); deer.push(d); }
  return { root, deer, santa };
}
