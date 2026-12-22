import { save } from './save.js';
import { clamp } from './util.js';

const ALT = { forward: 'ArrowUp', brake: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', boost: 'ShiftRight' };

export class Input {
  constructor() {
    this.down = new Set(); this.pressed = new Set();
    this.touch = { x: 0, y: 0 }; this.isTouch = matchMedia('(pointer: coarse)').matches;
    this.device = this.isTouch ? 'touch' : 'keys';
    this.capture = null; this.onPause = () => {}; this.onAny = () => {}; this.playing = () => false;
    this.padPrev = [];
    addEventListener('keydown', e => {
      if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; }
      if (e.code === 'Escape') { this.onPause(); return; }
      if (!this.playing()) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.setDevice('keys');
      this.down.add(e.code);
      for (const a of ['jump', 'trick', 'boost']) if (this.matches(a, e.code)) this.pressed.add(a);
      this.onAny();
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
    this.setupTouch();
  }
  matches(action, code) { return save.settings.keys[action] === code || ALT[action] === code; }
  held(action) { return this.down.has(save.settings.keys[action]) || this.down.has(ALT[action]); }
  clear() { this.down.clear(); this.pressed.clear(); this.touch.x = this.touch.y = 0; }
  setDevice(d) { if (this.device !== d) { this.device = d; document.body.dataset.device = d; } }

  setupTouch() {
    document.body.dataset.device = this.device;
    addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') this.setDevice('touch');
      if (this.playing() && !e.target.closest('button')) this.onAny();
    });
    const stick = document.getElementById('stick'), nub = stick.firstElementChild;
    let id = null;
    const move = e => {
      const r = stick.getBoundingClientRect(), R = r.width / 2;
      let x = (e.clientX - r.left - R) / (R * 0.75), y = (e.clientY - r.top - R) / (R * 0.75);
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.touch.x = x; this.touch.y = -y;
      nub.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
    };
    const end = e => { if (e.pointerId !== id) return; id = null; this.touch.x = this.touch.y = 0; nub.style.transform = ''; };
    stick.addEventListener('pointerdown', e => { id = e.pointerId; stick.setPointerCapture(id); move(e); });
    stick.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('pointerdown', e => { e.preventDefault(); this.pressed.add(b.dataset.act); });
  }

  pollPad() {
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
    this.pad = { x: 0, y: 0 };
    if (!pad) return;
    const dead = v => (Math.abs(v) < 0.18 ? 0 : v);
    this.pad.x = dead(pad.axes[0] || 0); this.pad.y = -dead(pad.axes[1] || 0);
    const now = pad.buttons.map(b => b.pressed), hit = i => now[i] && !this.padPrev[i];
    if (now.some(Boolean) || this.pad.x || this.pad.y) this.setDevice('pad');
    if (this.playing()) {
      if (hit(0)) this.pressed.add('jump'); if (hit(2)) this.pressed.add('trick'); if (hit(7)) this.pressed.add('boost');
      if (now.some((b, i) => hit(i))) this.onAny();
    } else {
      const list = [...document.querySelectorAll('.screen.on button:not(:disabled), .screen.on input')], i = list.indexOf(document.activeElement);
      if (hit(13) || hit(15)) list[(i + 1) % list.length]?.focus();
      if (hit(12) || hit(14)) list[(i - 1 + list.length) % list.length]?.focus();
      if (hit(0)) document.activeElement?.click?.();
    }
    if (hit(9)) this.onPause();
    this.padPrev = now;
  }

  read() {
    const t = this.touch, p = this.pad || { x: 0, y: 0 };
    const out = {
      steer: clamp((this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0) + t.x * 1.15 + p.x, -1, 1),
      go: clamp((this.held('forward') ? 1 : 0) + Math.max(0, t.y * 1.3) + Math.max(0, p.y), 0, 1),
      brake: clamp((this.held('brake') ? 1 : 0) + (t.y < -0.45 ? 1 : 0) + (p.y < -0.45 ? 1 : 0), 0, 1),
      jump: this.pressed.has('jump'), trick: this.pressed.has('trick'), boost: this.pressed.has('boost'),
    };
    this.pressed.clear();
    return out;
  }

  label(action) {
    if (this.device === 'touch') return { forward: 'the stick up', jump: 'Jump', trick: 'Trick', boost: 'Boost' }[action];
    if (this.device === 'pad') return { forward: 'the left stick up', jump: 'A', trick: 'X', boost: 'the right trigger' }[action];
    return keyName(save.settings.keys[action]);
  }
}
export const keyName = c => c.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'Right Shift').replace(/^Arrow/, '').replace('ControlLeft', 'Ctrl');
