import * as THREE from 'three';
import { BRIDGE, CAMERA, ENDLESS, ITEMS, LAKE, LEVELS, TUNNEL, OUTFITS, SCORE, SKATE, SPIRIT } from './config.js';
import { clamp, damp, lerp, rand, smooth, wrapAngle, groundHeight, pathHeight, route, pick } from './util.js';
import { save, store, totalStars } from './save.js';
import { Input } from './input.js';
import { Player } from './player.js';
import { World } from './world.js';
import { Items } from './items.js';
import { Actors } from './actors.js';
import { Fx, pixelScale } from './fx.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const IDLE = { steer: 0, go: 0, brake: 0, jump: false, trick: false, boost: false };

class Game {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view'), antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.toneMapping = THREE.NeutralToneMapping; this.ratio = Math.min(1.75, devicePixelRatio);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 900);
    const emit = (n, d) => this.event(n, d);
    this.input = new Input(); this.audio = new Audio(); this.fx = new Fx(this.scene); this.world = new World(this.scene);
    this.player = new Player(this.scene, emit); this.items = new Items(this.scene, emit); this.actors = new Actors(this.scene, emit);
    this.look = V(); this.shake = 0; this.t = 0; this.slowFrames = 0; this.avg = 1 / 60; this.level = LEVELS[2]; this.levelIndex = 0; this.delayed = [];
    this.input.playing = () => ['play', 'intro', 'win', 'lose'].includes(this.state); this.input.onPause = () => this.togglePause(); this.input.onAny = () => { this.audio.start(); this.skip(); };
    this.ui = new UI(this.input, {
      click: () => { this.audio.start(); this.audio.play('click'); }, go: s => this.go(s), level: i => this.start(i), restart: () => this.start(this.levelIndex), quit: () => (this.level.endless && this.done ? this.finish(true) : this.go('levels')),
      resume: () => this.togglePause(), pause: () => this.togglePause(), next: () => this.start(Math.min(3, this.levelIndex + 1)), outfit: id => this.player.setOutfit(id), setting: k => this.setting(k), settingsBack: () => (this.paused ? this.ui.show('pause') : this.go('title')),
    });
    this.player.setOutfit(OUTFITS.some(o => o.id === save.outfit && o.stars <= totalStars()) ? save.outfit : 'classic');
    this.setting('contrast'); this.setting('reflections');
    addEventListener('resize', () => this.resize()); this.resize();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state === 'play' && !this.paused) this.togglePause(); this.audio.hold(true); } else if (!this.paused) this.audio.hold(false); });
    this.go('title'); this.last = performance.now(); this.renderer.setAnimationLoop(() => this.frame());
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); pixelScale.value = (h * this.ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }
  setting(k) {
    const S = save.settings; if (k === 'volume') this.audio.volumes(); if (k === 'contrast') this.items.setContrast(S.contrast); if (k === 'reflections') this.world.setReflections(S.reflections);
    if (k === 'reduced') this.world.setTheme(this.level.theme, S.reduced); if (k === 'relaxed' && this.paused) this.relaxed = this.relaxed || S.relaxed;
  }

  // ---------- Screens and level flow ----------
  go(screen) {
    if (screen === 'settings' && this.paused) { this.ui.show('settings'); return; }
    if (this.state !== 'menu') {
      this.state = 'menu'; this.paused = false; this.audio.hold(false); this.audio.silence(); this.ui.hud(false); this.ui.skip(false); this.delayed = []; this.level = LEVELS[2]; this.wind = 0; this.world.wind.set(0, 0, 0);
      this.fx.reset(); this.player.reset(); this.player.cheer = 0; this.items.setup({ ...LEVELS[2], red: 6, gold: 3, snowmen: 6 }); this.items.restack(this.player); this.actors.reset({ penguins: 4 }); this.world.setTheme('night', save.settings.reduced); this.world.setLit(1, true); this.audio.setProgress(0.6);
    }
    this.menu = screen; this.ui.show(screen);
  }
  start(i) {
    const L = (this.level = LEVELS[i]); this.levelIndex = i; this.audio.start(); this.paused = false; this.audio.hold(false); this.ui.show(null); document.activeElement?.blur(); this.input.clear();
    this.relaxed = save.settings.relaxed; Object.assign(this, { score: 0, tricks: 0, done: 0, need: L.endless ? ENDLESS.treeSize : L.red + L.gold, time: L.time, base: L.time, trees: 0, total: 0, deliverWait: 0, santaAt: L.time * 0.45, played: 0, wind: 0, gustIn: 9, gust: 0, windDir: 0, fullToast: 0, hintStep: L.hints ? 0 : 99, hintT: 0, boostHinted: false, spinSeen: false, lastTick: 0, delayed: [] });
    this.fx.reset(); this.player.reset(); this.items.setup(L); this.items.setContrast(save.settings.contrast); this.items.restack(this.player); this.actors.reset(L); this.world.setTheme(L.theme, save.settings.reduced); this.world.setLit(0, true); this.world.wind.set(0, 0, 0); this.audio.setProgress(0);
    this.state = 'intro'; this.introT = 0; this.ui.hud(false); this.ui.skip(true);
  }
  skip() { if (this.state === 'intro' && this.introT > 0.3) this.beginPlay(); else if ((this.state === 'win' || this.state === 'lose') && this.endT > 1.5) this.showResult(); }
  beginPlay() { this.state = 'play'; this.ui.skip(false); this.ui.hud(true); this.input.pressed.clear(); const p = this.player; this.camH = p.h; this.placeCamera(1, true); }
  togglePause() {
    if (this.state !== 'play') { if (this.state === 'intro') this.skip(); else if (this.state === 'menu' && this.menu !== 'title') this.go('title'); return; }
    this.paused = !this.paused; this.input.clear(); this.audio.hold(this.paused); this.ui.show(this.paused ? 'pause' : null); if (!this.paused) document.activeElement?.blur();
  }
  finish(won) {
    this.won = won; this.endT = 0; this.paused = false; this.audio.hold(false); this.ui.show(null); this.ui.hud(false); this.input.clear(); this.audio.silence();
    const L = this.level; this.timeBonus = won && !L.endless && !this.relaxed ? Math.floor(this.time) * SCORE.perSecondLeft : 0; this.score += this.timeBonus;
    this.stars = L.endless ? null : !won ? 0 : 1 + (this.score >= L.stars[0]) + (this.score >= L.stars[1]);
    const before = totalStars(), i = this.levelIndex; this.newBest = false;
    if (!this.relaxed && (won || L.endless) && this.score > save.best[i]) { this.newBest = save.best[i] > 0; save.best[i] = this.score; }
    if (won && !L.endless) { save.stars[i] = Math.max(save.stars[i], this.stars); save.unlocked = Math.max(save.unlocked, i + 2); }
    store(); this.gained = OUTFITS.filter(o => o.stars > before && o.stars <= totalStars());
    if (L.endless) { this.audio.play('lose'); this.showResult(); return; }
    this.state = won ? 'win' : 'lose';
    if (won) { this.partyAngle = Math.atan2(this.player.x, this.player.z) + 0.45; this.t = 0; this.world.nightfall(); this.world.setLit(1); this.audio.setProgress(1); this.audio.play('win'); this.actors.startParty(); this.player.cheer = 1; this.player.vx = this.player.vz = 0; for (let k = 0; k < 20; k++) this.after(0.5 + k * 0.36, () => { const a = this.partyAngle + Math.PI + (k % 2 ? 1 : -1) * rand(0.15, 0.85), r = rand(24, 44); const x = Math.sin(a) * r, y = rand(19, 33), z = Math.cos(a) * r; this.fx.rocket(x, y, z); this.after(0.3, () => { this.fx.firework(x, y, z); if (k % 2 === 0) this.audio.play('firework'); }); }); }
    else this.audio.play('lose');
  }
  showResult() {
    this.state = 'result'; const L = this.level, n = v => v.toLocaleString('en'), extra = this.gained.length ? `New outfit: ${this.gained.map(o => o.name).join(', ')}` : this.newBest ? 'That is your new best score.' : '';
    if (L.endless) this.ui.result({ won: false, title: 'The bell has rung', text: `You delivered ${this.total} ${this.total === 1 ? 'present' : 'presents'} and lit the tree ${this.trees} ${this.trees === 1 ? 'time' : 'times'}.`, stars: null, rows: [['Tricks', n(this.tricks)], ['Score', n(this.score)], ['Best', n(save.best[3])]], extra });
    else if (this.won) this.ui.result({ won: true, title: 'The tree is lit', text: 'The whole village can see it from here.', stars: this.stars, next: this.levelIndex < 3, rows: [['Presents', n(this.score - this.tricks - this.timeBonus)], ['Tricks', n(this.tricks)], ...(this.relaxed ? [] : [['Time left', n(this.timeBonus)]]), ['Score', n(this.score)], ...(this.stars < 3 ? [['Next star at', n(L.stars[this.stars - 1])]] : [])], extra });
    else this.ui.result({ won: false, title: 'Midnight came early', text: `The tree still needed ${this.need - this.done} more ${this.need - this.done === 1 ? 'present' : 'presents'}. The village will wait for you.`, stars: 0, rows: [['Score', n(this.score)]], extra });
  }
  after(t, f) { this.delayed.push({ t, f }); }

  // ---------- Game events ----------
  event(n, d) {
    const p = this.player, a = this.audio, f = this.fx, ui = this.ui, live = this.state === 'play';
    if (!live && !['jump', 'land'].includes(n)) return;
    switch (n) {
      case 'jump': a.play('jump'); f.spray(p.x, p.floor, p.z, p.vx, p.vz, 5); break;
      case 'land': a.play('land'); f.spray(p.x, p.floor, p.z, p.vx, p.vz, 8); break;
      case 'spin': a.play('spin'); this.spinSeen = true; break;
      case 'trick': this.score += d.pts; this.tricks += d.pts; a.play('trick'); ui.pop(`${d.name[0].toUpperCase() + d.name.slice(1)} +${d.pts}`); f.sparkle(p.x, 0.6, p.z, 14, 0.5); break;
      case 'fall': a.play('fall'); ui.pop('Whoops!'); f.spray(p.x, p.floor, p.z, p.vx, p.vz, 16); this.shake = 0.25; break;
      case 'thud': a.play('thud'); this.shake = Math.min(0.25, d.v * 0.02); p.flow = 0; f.spray(p.x, p.floor + 0.2, p.z, 0, 0, 12); break;
      case 'dogBump': a.play('bark', 1); break;
      case 'hit': {
        a.play('hit'); this.shake = 0.35; p.flow = 0; f.spray(p.x, 0.3, p.z, 0, 0, 16);
        if (p.safe <= 0) { p.safe = 1.3; if (this.items.dropOne(p)) ui.pop({ penguin: 'Penguin! You dropped a present', snowball: 'Snowball! You dropped a present' }[d.what] || 'Dropped one! Grab it back'); }
        break;
      }
      case 'bump': a.play('bump'); break;
      case 'pickup': a.play('pickup', d.kind); f.sparkle(d.x, 0.8, d.z, 12, 0.4); break;
      case 'full': if (this.fullToast <= 0) { this.fullToast = 3; ui.pop('Sled full. Head for the tree!'); } break;
      case 'moved': ui.pop('The wind took that present'); break;
      case 'extra': a.play(d.kind); ui.pop(d.kind === 'cocoa' ? 'Hot chocolate! Spirit up' : 'Candy cane! Presents come to you'); f.sparkle(p.x, 1, p.z, 16, 0.5); break;
      case 'spiritFull': a.play('full'); if (!this.boostHinted) { this.boostHinted = true; this.boostHint = 4; } break;
      case 'boost': a.play('boost'); this.boostHint = 0; ui.pop('Christmas Spirit!', true); break;
      case 'bark': a.play('bark', clamp(1.2 - Math.hypot(d.x - p.x, d.z - p.z) / 30, 0.1, 1)); break;
      case 'santa': a.play('santa'); ui.pop('Look up! Santa is passing', true); break;
      case 'santaDrop': this.items.dropFromSky(clamp(d.x, -70, 70), clamp(d.z, -38, 38)); break;
    }
  }
  deliver(dt) {
    const p = this.player; this.deliverWait -= dt;
    if (this.deliverWait > 0 || !this.items.carried.length || Math.hypot(p.x, p.z) > LAKE.deliverRadius + 0.3) return;
    this.deliverWait = 0.16; const r = this.items.deliver(p); this.score += r.pts; this.done++; this.total++; p.addSpirit(SPIRIT.perDelivery);
    const add = this.level.endless ? Math.max(ENDLESS.addMin, ENDLESS.addFirst - ENDLESS.addShrink * (this.total - 1)) : ITEMS.timePerDelivery; this.time += add;
    this.ui.pop(`+${r.pts}`, r.kind === 'gold'); this.audio.play('deliver');
    if (this.level.endless) {
      this.items.addPresent(this.total % 4 === 3 ? 'gold' : 'red', this.total % 4 === 2 ? this.items.spot(5, 5, null, true) : null);
      if (this.total % ENDLESS.harderEvery === 0) { const ball = this.total % (ENDLESS.harderEvery * 3) === 0; this.actors.addMover(ball ? 'snowball' : 'penguin'); this.after(0.8, () => this.ui.pop(ball ? 'Another snowball is rolling' : 'Another penguin joins in')); }
      if (this.done >= this.need) { this.done = 0; this.trees++; this.score += SCORE.endlessTree; this.ui.pop(`Tree lit! +${SCORE.endlessTree}`, true); for (let k = 0; k < 3; k++) this.after(k * 0.5, () => { this.fx.firework(rand(-20, 20), 28, rand(-15, 15)); this.audio.play('firework'); }); } }
    this.world.setLit(this.done / this.need); this.audio.setProgress(this.done / this.need);
    if (!this.level.endless && this.done >= this.need) this.finish(true);
  }
  hints(dt) {
    const p = this.player, I = this.input, touch = I.device === 'touch', K = a => I.label(a); this.hintT += dt; const next = () => { this.hintStep++; this.hintT = 0; };
    if (this.boostHint > 0) { this.boostHint -= dt; this.ui.hint(`Your Spirit is full. Press ${K('boost')} to boost!`); return; }
    const steer = touch ? 'Lean the stick to turn.' : I.device === 'pad' ? 'Lean the left stick to turn.' : `Turn with ${K('left')} and ${K('right')}.`;
    switch (this.hintStep) {
      case 0: this.ui.hint(touch || I.device === 'pad' ? `Push ${K('forward')} to skate` : `Hold ${K('forward')} to skate`); if (p.speed > 5) next(); break;
      case 1: this.ui.hint(`${steer} Follow the arrow to a present.`); if (this.items.carried.length || this.done) next(); break;
      case 2: this.ui.hint('Skate into the golden ring around the tree to deliver'); if (this.done) next(); break;
      case 3: this.ui.hint(this.hintT < 1 ? '' : `Press ${K('jump')} to jump, then ${K('trick')} in the air to spin`); if (this.spinSeen || this.hintT > 12) next(); break;
      case 4: { const n = this.near; if (!n?.via) { this.ui.hint(''); break; } this.ui.hint(n.via === BRIDGE ? 'More presents this way. Cross the glass bridge!' : 'More presents this way. Skate down the ice tunnel!'); if (this.hintT > 40 || p.path) next(); break; }
      default: this.ui.hint('');
    }
  }

  // ---------- Simulation ----------
  update(dt) {
    this.t += dt; const p = this.player, W = this.world, S = save.settings;
    for (const d of [...this.delayed]) { d.t -= dt; if (d.t <= 0) { this.delayed.splice(this.delayed.indexOf(d), 1); d.f(); } }
    const live = this.state === 'play'; let inp = IDLE;
    if (live) {
      inp = this.input.read(); this.played += dt; this.fullToast -= dt;
      const L = this.level;
      if (L.wind) { this.gustIn -= dt; if (this.gustIn <= 0) { this.gust = 3; this.gustIn = rand(9, 15); this.windDir = rand(6.28); this.audio.play('gust'); this.ui.pop('A gust of wind!'); } this.gust = Math.max(0, this.gust - dt); }
      this.wind = damp(this.wind, this.gust > 0 ? 1 : 0, 2.5, dt); W.wind.set(Math.sin(this.windDir), 0, Math.cos(this.windDir)).multiplyScalar(this.wind * (L.wind || 0));
      const surface = { ...this.items.surface(p), wind: W.wind, carry: this.items.carried.length }; if (this.t && !p.air) { if (surface.wobble) this.shake = Math.max(this.shake, 0.06); }
      p.update(dt, inp, surface);
      // Tree base: slide round it, no penalty.
      if (Math.hypot(p.x, p.z) < LAKE.treeBase + 0.9 && p.floor < 1) p.bounce(0, 0, LAKE.treeBase + 0.9, 0.1);
      this.deliver(dt);
      if (this.state === 'play') {
        if (!this.relaxed) { this.time -= dt; if (this.time < 10 && Math.ceil(this.time) !== this.lastTick) { this.lastTick = Math.ceil(this.time); this.audio.play('tick'); } if (this.time <= 0) { this.time = 0; this.finish(false); } }
        if (!L.endless && this.santaAt > 0 && (this.played > this.santaAt || this.done >= this.need * 0.4)) { this.santaAt = 0; this.actors.flySanta(); }
      }
    } else if (this.state === 'win' || this.state === 'lose') { this.endT += dt; p.t += dt; p.effort = 0; if (this.state === 'lose') { p.update(dt, IDLE, { slow: 1, wobble: 0, drag: 1.5, wind: { x: 0, z: 0 }, carry: 0 }); } if (this.endT > (this.won ? 8 : 2.6)) this.showResult(); }
    else { p.t += dt; p.effort = 0; }

    const near = (this.near = this.items.nearest(p)); this.items.update(dt, p, this.state === 'play'); this.actors.update(dt, p, near, this.state === 'play', this.items.solid); p.animate(dt); this.effects(dt, p);
    if (this.state === 'play') { this.placeCamera(dt); this.drawHud(near); this.hints(dt); }
    else if (this.state === 'intro') { this.introT += dt; this.introCamera(); if (this.introT >= CAMERA.intro) this.beginPlay(); }
    else this.menuCamera(dt);
    const crowd = clamp(1 - Math.min(...this.actors.skaters.map(s => Math.hypot(s.x - p.x, s.z - p.z))) / 22, 0, 1) + clamp((-p.x - 60) / 40, 0, 1);
    if (this.state === 'play') this.audio.ambient(p.speed, p.drift, !p.air, this.wind, Math.min(1, crowd));
    W.update(dt, this.camera.position, p, this.fx, live && this.items.carried.length > 0); this.fx.update(dt);
  }
  effects(dt, p) {
    const f = this.fx, r = { x: -Math.cos(p.h), z: Math.sin(p.h) }, on = !p.air && p.speed > 0.8 && p.onIce; for (const k of [0, 1]) { const o = k ? 0.14 : -0.14; f.mark(k, p.x + r.x * o, p.z + r.z * o, on, 0.018 + Math.min(0.035, p.drift * 0.006), p.path ? pathHeight(p.path, p.x + r.x * o) : 0); }
    if (on && p.drift > 2.2) f.spray(p.x, p.floor, p.z, p.vx * 0.8, p.vz * 0.8, 1 + (Math.random() < p.drift * 0.12));
    if (p.boost > 0) f.sparkle(p.x - Math.sin(p.h) * 0.6, p.y + 0.6, p.z - Math.cos(p.h) * 0.6, 2, 0.35);
    if (this.items.magnet > 0 && Math.random() < dt * 20) f.sparkle(p.x, 1, p.z, 1, 1.4, new THREE.Color('#ff9fb4'));
    this.breath = (this.breath || 0) - dt; if (this.breath < 0) { this.breath = 1.5 - Math.min(0.8, p.speed * 0.05); const y = p.y + 1.7; f.puff(p.x + Math.sin(p.h) * 0.35, y, p.z + Math.cos(p.h) * 0.35, 0.22, 0.9, 0.3); const s = pick(this.actors.skaters); f.puff(s.x + Math.sin(s.h) * 0.3, 1.6 * s.p.root.scale.x, s.z + Math.cos(s.h) * 0.3, 0.2, 0.9, 0.3); }
  }
  drawHud(near) {
    const p = this.player, I = this.items, full = I.carried.length >= SKATE.maxCarry || (!I.presents.length && I.carried.length > 0); const w = !full && near ? near : route(p.x, p.z, p.x < 0 ? -LAKE.treeBase : LAKE.treeBase, 0), tx = !full && near ? w.x : w.via ? w.x : 0, tz = w.via || (!full && near) ? w.z : 0, d = w.d;
    let what = !full && near ? (near.p.kind === 'gold' ? 'Gold present' : 'Present') : 'Tree'; const via = w.via && !p.path ? (w.via === BRIDGE ? ', over the bridge' : ', through the tunnel') : '';
    this.ui.draw({ score: this.score, time: this.time, relaxed: this.relaxed, endless: this.level.endless, carried: I.carried, done: this.done, need: this.need, spirit: p.boost > 0 ? p.boost / SPIRIT.boostTime : p.spirit / SPIRIT.max, ready: p.spirit >= SPIRIT.max, boosting: p.boost > 0, arrow: -wrapAngle(Math.atan2(tx - p.x, tz - p.z) - this.camH), arrowText: `${what} ${Math.round(d)} m${via}` });
  }

  // ---------- Cameras ----------
  treeRadius(y) { let r = 0; for (const [R, h, c] of this.world.tiers) { const f = (y - (c - h / 2)) / h; if (f > -0.15 && f < 1) r = Math.max(r, R * (1 - Math.max(0, f))); } return y < 1.2 ? 5 : r; }
  placeCamera(dt, snap) {
    const p = this.player, k = clamp(p.speed / SKATE.topSpeed, 0, 1.4), R = save.settings.reduced, fast = smooth(0.55, 1.3, k) * (R ? 0.3 : 1);
    const move = p.speed > 2 && p.slide <= 0 ? Math.atan2(p.vx, p.vz) : p.h, want = p.speed > 2 && Math.sin(p.h) * p.vx + Math.cos(p.h) * p.vz > 0 ? p.h + wrapAngle(move - p.h) * 0.35 : p.h;
    this.camH = snap ? p.h : this.camH + wrapAngle(want - this.camH) * (1 - Math.exp(-3.9 * dt)) - (R || snap ? 0 : p.steer * k * 0.22 * dt); // leads slightly into the turn
    const portrait = this.camera.aspect < 0.8 ? 1.25 : 1, back = lerp(CAMERA.back, CAMERA.fastBack, fast) * portrait, up = lerp(CAMERA.up, CAMERA.fastUp, fast) * portrait, dx = -Math.sin(this.camH), dz = -Math.cos(this.camH);
    // Shorten the boom until nothing solid sits between camera and skater.
    let len = back; for (let s = 1.5; s <= back; s += 0.35) { const x = p.x + dx * s, z = p.z + dz * s, y = 1.2 + (up - 1.2) * (s / back); if (Math.hypot(x, z) < this.treeRadius(y) + 0.7 || this.items.solid.some(o => (o.kind === 'snowman' || o.kind === 'crystal') && y < 3.2 && Math.hypot(o.x - x, o.z - z) < 1.15)) { len = Math.max(1.5, s - 0.5); break; } }
    this.boom = snap ? back : len < this.boom ? damp(this.boom, len, 16, dt) : damp(this.boom, len, 2.5, dt);
    const c = this.camera.position; c.set(p.x + dx * this.boom, 0, p.z + dz * this.boom); const lift = up + (back - this.boom) * 0.28 + p.alt * 0.35;
    this.base = snap ? p.floor : damp(this.base, p.floor, 9, dt);
    this.camY = snap ? lift : damp(this.camY, lift, 7, dt); c.y = this.base + this.camY;
    // In the tunnel the camera stays inside the ice walls; everywhere else it stays above the snow.
    const T = TUNNEL, dzT = c.z - T.z, inX = c.x > T.x0 && c.x < T.x1;
    if (p.path === T && p.d > -1) c.z = T.z + clamp(dzT, -T.w + 1, T.w - 1);
    if (inX && Math.abs(c.z - T.z) < T.w && (p.path === T || p.d < 0)) { const f = pathHeight(T, c.x), q = (c.z - T.z) / T.w; c.y = clamp(c.y, f + 0.7, f + T.h * Math.sqrt(1 - q * q) - 0.45); }
    else c.y = Math.max(c.y, groundHeight(c.x, c.z) + 1);
    this.shake = Math.max(0, this.shake - dt); if (this.shake && !R) { c.x += rand(-1, 1) * this.shake * 0.25; c.y += rand(-1, 1) * this.shake * 0.25; }
    this.look.set(p.x - dx * 3.2, this.base + 1.35 + p.alt * 0.4, p.z - dz * 3.2); this.camera.up.set(0, 1, 0); this.camera.lookAt(this.look); if (!R) this.camera.rotateZ(-p.lean * 0.12);
    this.setFov(lerp(CAMERA.fov, CAMERA.fastFov, fast)); this.actors.skaters.forEach(s => (s.p.root.visible = Math.hypot(s.x - c.x, s.z - c.z) > 1.3));
  }
  setFov(f) { if (Math.abs(this.camera.fov - f) > 0.05) { this.camera.fov = f; this.camera.updateProjectionMatrix(); } }
  introCamera() {
    const q = smooth(0, 1, this.introT / CAMERA.intro), c = this.camera.position, a = lerp(1.9, 0, q), r = lerp(92, 54, q); if (save.settings.reduced) { c.set(0, 14, 78); this.camera.lookAt(0, 4, 0); this.setFov(60); return; }
    c.set(Math.sin(a) * r, lerp(34, 3, q), Math.cos(a) * r * lerp(0.75, 1, q)); this.camera.lookAt(0, lerp(4, 1.6, q), lerp(0, 30, q * q)); this.setFov(60); this.actors.skaters.forEach(s => (s.p.root.visible = true));
  }
  menuCamera(dt) {
    const c = this.camera.position, p = this.player, a = this.t * (save.settings.reduced ? 0 : 0.035); this.setFov(this.camera.aspect < 0.8 ? 68 : 50); this.actors.skaters.forEach(s => (s.p.root.visible = true));
    if (this.state === 'win' || this.state === 'result' || this.state === 'lose') { const b = (this.partyAngle || 0) + a, t = V(Math.sin(b) * 30, 8, Math.cos(b) * 30); if (this.state === 'lose') return; c.lerp(t, 1 - Math.exp(-1.6 * dt)); this.look.lerp(V(0, 9, 0), 1 - Math.exp(-2 * dt)); this.camera.lookAt(this.look); return; }
    if (this.menu === 'outfits') { const wide = this.camera.aspect > 0.9; p.h = this.t * 0.5; p.sx = p.x + 6; c.set(p.x + (wide ? -0.9 : 0), wide ? 1.6 : 1.1, p.z + (wide ? 4.2 : 5.6)); this.camera.lookAt(p.x + (wide ? -0.9 : 0), wide ? 1.05 : 0.15, p.z); return; }
    const side = this.camera.aspect > 1 ? 0.2 : 0, b = 0.5 + Math.sin(a) * 0.45; c.set(Math.sin(b) * 40, 5.5, Math.cos(b) * 40); this.camera.lookAt(-Math.cos(b) * 40 * side, 7, Math.sin(b) * 40 * side);
  }

  frame() {
    const now = performance.now(), raw = (now - this.last) / 1000; this.last = now; if (this.manual) return; this.input.pollPad();
    if (!this.paused) { let dt = Math.min(raw, 0.1); const n = Math.ceil(dt / (1 / 50)); for (let i = 0; i < n; i++) this.update(dt / n); }
    this.renderer.render(this.scene, this.camera); this.adapt(raw);
  }
  // Lower the resolution a little if the device cannot keep up.
  adapt(raw) {
    if (raw > 0.2 || document.hidden) return; this.avg = lerp(this.avg, raw, 0.03); this.slowFrames = this.avg > (this.ratio > 1 ? 1 / 52 : 1 / 38) ? this.slowFrames + 1 : 0;
    if (this.slowFrames > 70) { this.slowFrames = 0; if (this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.35); this.resize(); } else if (this.world.mirror.visible) this.world.setReflections(false); }
  }
}

try { const g = new Game(); if (import.meta.env.DEV) window.game = g; } catch (e) { console.error(e); document.getElementById('fail').hidden = false; }
