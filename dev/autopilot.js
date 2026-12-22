// Development helper: plays the game by itself so whole levels can be checked in seconds.
// In the browser console: const { run } = await import('/dev/autopilot.js'); run(0)
import { SKATE } from '/src/config.js';
import { route } from '/src/util.js';
export function pilot(g, o = {}) {
  const p = g.player, I = g.items; let trick = 0;
  return () => {
    const near = I.nearest(p), full = I.carried.length >= SKATE.maxCarry || I.carried.length + g.done >= g.need || !near;
    const w = full ? route(p.x, p.z, 0, 0) : near; let tx = w.x, tz = w.z, dx = tx - p.x, dz = tz - p.z; const d = Math.hypot(dx, dz) || 1; let want = Math.atan2(dx, dz);
    for (const s of [...I.solid.filter(s => s.mesh && s.kind !== 'rough' && s.kind !== 'cracked'), ...g.actors.movers.filter(q => q.on), { x: 0, z: 0, tree: 1 }]) {
      if ((s.tree && full && !w.via) || p.path) continue; const ox = s.x - p.x, oz = s.z - p.z, od = Math.hypot(ox, oz), R = s.tree ? 9 : (s.r || 1) + 1.3; if (od > R + 9 || od > d + 1) continue;
      let a = Math.atan2(ox, oz) - want; a = Math.atan2(Math.sin(a), Math.cos(a)); const need = Math.asin(Math.min(1, R / Math.max(od, R + 0.01))); if (Math.abs(a) < need) want += a > 0 ? a - need : a + need;
    }
    let e = want - p.h; e = Math.atan2(Math.sin(e), Math.cos(e)); const v = p.speed, slow = Math.abs(e) > 0.7 && d < 14 && v > 6;
    trick++; const jump = o.tricks && !p.air && trick % 200 === 0, t = o.tricks && p.air && p.spins < 1;
    return { steer: Math.max(-1, Math.min(1, -e * 3)), go: slow ? 0 : 1, brake: slow || (full && !w.via && d < 8 && v > 5) ? 1 : 0, jump, trick: t, boost: true };
  };
}
export function run(level, o = {}) {
  const g = window.game, read = g.input.read; g.manual = true; g.start(level); g.beginPlay(); g.input.read = pilot(g, o);
  const log = { events: {}, maxSpeed: 0, maxOut: -99, bad: 0 }, ev = g.event.bind(g); g.event = (n, d) => { log.events[n] = (log.events[n] || 0) + 1; ev(n, d); };
  let t = 0, sig = '', since = 0; log.stalls = []; while (g.state === 'play' && t < (o.limit || 400)) { g.update(1 / 60); t += 1 / 60; const p = g.player; const now = g.done + '/' + g.items.carried.length; if (now !== sig) { sig = now; since = t; } else if (t - since > 14) { since = t; const n = g.near; log.stalls.push([now, p.x, p.z, p.h, p.speed, p.d, n?.x, n?.z, n?.p.x, n?.p.z].map(v => typeof v === 'number' ? +v.toFixed(1) : v).join(' ')); } log.maxSpeed = Math.max(log.maxSpeed, p.speed); log.maxOut = Math.max(log.maxOut, p.d); if (![p.x, p.y, p.z, p.vx, g.camera.position.y].every(Number.isFinite)) { log.bad++; break; } }
  delete g.event; g.input.read = read; if (!o.keep) g.manual = false;
  return { state: g.state, won: g.won, seconds: Math.round(t), timeLeft: Math.round(g.time), score: g.score, stars: g.stars, done: g.done, total: g.total, trees: g.trees, ...log };
}
