// Development helper: puts the skater somewhere and draws one frame.
export function at(level, x, z, h, o = {}) {
  const g = window.game, p = g.player; g.manual = true; if (level !== null) { g.start(level); g.beginPlay(); }
  p.x = x; p.z = z; p.h = h; const v = o.v ?? 9; p.vx = Math.sin(h) * v; p.vz = Math.cos(h) * v; p.sx = x - Math.sin(h) * 1.9; p.sz = z - Math.cos(h) * 1.9; p.sh = h; p.path = o.path || null; g.camH = h;
  const read = g.input.read; g.input.read = () => ({ steer: 0, go: 1, brake: 0, jump: false, trick: false, boost: false, ...o.inp });
  g.update(1 / 60); g.beginPlay(); for (let i = 0; i < (o.frames ?? 30); i++) g.update(1 / 60); g.input.read = read; g.renderer.render(g.scene, g.camera); g.renderer.render(g.scene, g.camera); return [p.x, p.y, p.z, p.speed].map(v => +v.toFixed(1));
}
// Skates straight at every kind of solid object and reports whether it stops you.
export function solidity() {
  const g = window.game, p = g.player, out = {}; g.manual = true; g.start(2); g.beginPlay(); const read = g.input.read, kinds = ['snowman', 'drift', 'log', 'crystal'], all = g.items.solid;
  const drive = (x, z, jumpAt, step) => { Object.assign(p, { x: x - 9, z, h: Math.PI / 2, vx: 11, vz: 0, y: 0, vy: 0, air: false, path: null, safe: 0, slide: 0, boost: 0 }); p.sx = p.x - 1.9; p.sz = z; g.items.carried = ['red', 'red']; let hit = 0, closest = 9; for (let i = 0; i < 75; i++) { g.input.read = () => ({ steer: 0, go: 1, brake: 0, jump: jumpAt === i, trick: false, boost: false }); step?.(); const c = g.items.carried.length; g.update(1 / 60); closest = Math.min(closest, Math.hypot(p.x - x, p.z - z)); if (g.items.carried.length < c) hit++; } return { passed: p.x > x + 1.5, closest: +closest.toFixed(2), dropped: hit }; };
  g.actors.movers.forEach(m => (m.on = false)); g.actors.skaters.forEach(s => (s.rx = 5000)); g.items.presents.forEach(q => (q.lock = 99)); g.items.extras.forEach(e => (e.wait = 99)); g.actors.dogS.x = -60;
  for (const k of kinds) { const o = all.find(s => s.kind === k); o.x = 0; o.z = 40; o.turn = Math.PI / 2; g.items.solid = [o]; out[k] = { skate: drive(0, 40, -1), jump: drive(0, 40, 23) }; }
  g.items.solid = []; for (const k of ['penguin', 'snowball']) { const m = g.actors.movers.find(q => q.kind === k), hold = () => Object.assign(m, { on: true, x: 0, z: 40, vx: 0.01, vz: 0 }); out[k] = { skate: drive(0, 40, -1, hold), jump: drive(0, 40, 24, hold) }; m.on = false; }
  const d = g.actors.dogS; let min = 9; for (let i = 0; i < 90; i++) { if (i === 0) { Object.assign(p, { x: -9, z: 40, h: Math.PI / 2, vx: 11, vz: 0, y: 0, air: false }); d.x = 0; d.z = 40; } g.input.read = () => ({ steer: 0, go: 1, brake: 0 }); g.update(1 / 60); min = Math.min(min, Math.hypot(d.x - p.x, d.z - p.z)); } out.dogClosest = +min.toFixed(2);
  g.input.read = read; g.manual = false; return out;
}
