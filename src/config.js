// Every number worth tuning lives in this file.

export const SKATE = {
  topSpeed: 14,          // m/s
  acceleration: 10,      // m/s^2 on average: stronger from standstill, gentler near top speed
  flowBonus: 0.2,        // extra top speed for skating cleanly without hitting things
  flowTime: 6,           // seconds of clean fast skating to reach full flow
  carvePump: 0.7,        // m/s gained by swinging from one turn into the other
  slopePull: 6,          // how strongly slopes speed you up or slow you down
  glideFriction: 0.6,    // m/s^2, how slowly you lose speed when coasting
  brake: 18,             // m/s^2
  turnSlow: 170,         // degrees per second when nearly still
  turnFast: 95,          // degrees per second at top speed
  grip: 5,               // how fast sideways slip dies away
  driftGrip: 2.2,        // the same during a sharp, fast turn
  driftKeep: 0.97,       // share of slip speed carried into the new direction
  carrySlowdown: 0.04,   // top speed lost per present carried
  maxCarry: 5,
  airTime: 0.7,          // seconds
  gravity: 18,
  spinTime: 0.29,        // seconds for one full spin
  slideTime: 1,          // seconds lost to a bad landing
};

export const SPIRIT = { max: 100, perPoint: 0.2, perDelivery: 5, cocoa: 50, boostTime: 4, boostSpeed: 1.45, boostAccel: 2 };

export const SCORE = { red: 100, gold: 300, spin: 100, doubleSpin: 250, backwards: 50, perSecondLeft: 10, endlessTree: 500 };

export const LAKE = { a: 100, b: 70, treeHeight: 15, treeBase: 4.2, deliverRadius: 9 };

// The small second lake and the two ways to reach it. Both run along the x axis at a fixed z.
export const POND = { x: 172, z: 0, a: 34, b: 27 };
export const BRIDGE = { z: 14, x0: 94, x1: 147, w: 3, h: 5.5 };
export const TUNNEL = { z: -14, x0: 96, x1: 145, w: 3.4, h: 4.4, depth: 5.5, ramp: 15 };

export const ITEMS = { timePerDelivery: 3, dropTime: 6, magnetTime: 5, magnetRadius: 14, magnetSpeed: 18, pickupRadius: 2.1, respawn: 20, bonusPresents: 3 };

export const ENDLESS = { active: 8, startTime: 50, addFirst: 8, addShrink: 0.15, addMin: 2, treeSize: 15, harderEvery: 4 };

export const CAMERA = { back: 6, up: 3, fastBack: 8, fastUp: 3.5, fov: 60, fastFov: 70, intro: 4 };

// red + gold = presents needed. far = how many reds lie on the second lake; bridge and tunnel hold golds.
// stars = scores needed for 2 and 3 stars. Obstacles grow in number, kind and speed from level to level.
export const LEVELS = [
  { name: 'Golden Afternoon', blurb: 'Snowmen, logs and a second lake to find.', theme: 'afternoon', time: 110, red: 7, gold: 3, far: 2, inTunnel: 1, onBridge: 0, stars: [2100, 2900],
    snowmen: 7, drifts: 8, logs: 4, crystals: 4, rough: 3, cracked: 2, penguins: 2, snowballs: 0, moverSpeed: 5.5, cocoa: 2, candy: 2, wind: 0, hints: true },
  { name: 'Blue Dusk', blurb: 'More penguins, and snowballs on the roll.', theme: 'dusk', time: 125, red: 10, gold: 5, far: 4, inTunnel: 1, onBridge: 1, stars: [3000, 3900],
    snowmen: 10, drifts: 11, logs: 7, crystals: 8, rough: 5, cracked: 4, penguins: 6, snowballs: 3, moverSpeed: 7.5, cocoa: 2, candy: 2, wind: 0 },
  { name: 'Christmas Eve Night', blurb: 'Gusts, fast penguins and a crowded lake.', theme: 'night', time: 140, red: 13, gold: 7, far: 5, inTunnel: 2, onBridge: 1, stars: [4000, 5200],
    snowmen: 13, drifts: 14, logs: 10, crystals: 13, rough: 6, cracked: 6, penguins: 10, snowballs: 5, moverSpeed: 9.5, cocoa: 3, candy: 3, wind: 2.2 },
  { name: 'Endless', blurb: 'Less time and more trouble with every delivery.', theme: 'night', endless: true, time: ENDLESS.startTime, red: 0, gold: 0, far: 0, stars: [0, 0],
    snowmen: 9, drifts: 10, logs: 6, crystals: 7, rough: 4, cracked: 4, penguins: 4, snowballs: 1, moverSpeed: 7.5, cocoa: 3, candy: 3, wind: 1.4 },
];

export const OUTFITS = [
  { id: 'classic', name: 'Winter jacket', stars: 0 },
  { id: 'elf', name: 'Elf', stars: 2 },
  { id: 'reindeer', name: 'Reindeer jumper', stars: 4 },
  { id: 'santa', name: 'Santa coat', stars: 6 },
  { id: 'snowman', name: 'Snowman', stars: 9 },
];

export const THEMES = {
  afternoon: { top: '#3f8fd0', mid: '#a9d3ee', low: '#ffe3b5', fog: '#d9e2ea', sun: '#ffd9a0', sunDir: [-0.75, 0.5, 0.35], sunI: 2.5, hemiSky: '#cfe6ff', hemiGround: '#a8b8cc', hemiI: 1.5,
    stars: 0, aurora: 0, lamps: 0.15, snow: 0.35, glow: 0.9, ice: '#6fb0d6' },
  dusk: { top: '#1c2f66', mid: '#5570ad', low: '#f0a58c', fog: '#7f8fbd', sun: '#ffab84', sunDir: [-0.8, 0.32, -0.3], sunI: 1.5, hemiSky: '#8fa8e8', hemiGround: '#5e6b9a', hemiI: 1.5,
    stars: 0.35, aurora: 0, lamps: 0.85, snow: 0.6, glow: 0.7, ice: '#4c80b8' },
  night: { top: '#060b22', mid: '#13224d', low: '#2b4478', fog: '#1c2c57', sun: '#a9c4ff', sunDir: [0.5, 0.7, 0.4], sunI: 1.15, hemiSky: '#6f8ad0', hemiGround: '#34457a', hemiI: 1.35,
    stars: 1, aurora: 1, lamps: 1, snow: 1, glow: 0.15, ice: '#2f5f9c' },
};
