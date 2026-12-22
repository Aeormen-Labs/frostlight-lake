import { save, store, totalStars, DEFAULT_KEYS } from './save.js';
import { LEVELS, OUTFITS } from './config.js';
import { keyName } from './input.js';

const $ = id => document.getElementById(id);
const STAR = 'M12 1.500l3.100 6.700 7.400.9-5.400 5 1.400 7.200L12 17.700l-6.500 3.600 1.400-7.200-5.400-5 7.400-.9z';
const stars = (n, of = 3) => Array.from({ length: of }, (_, i) => `<svg viewBox="0 0 24 24" class="${i < n ? 'on' : ''}"><path d="${STAR}"/></svg>`).join('');
const gift = k => k ? `<svg viewBox="0 0 30 32"><rect x="3" y="11" width="24" height="19" rx="2" fill="${k === 'gold' ? '#ffbe2e' : '#e0344a'}" stroke="#0b1533"/><path fill="#fff" d="M13 11h4v19h-4z"/><path fill="none" stroke="#fff" stroke-width="2.500" d="M15 11C8 10 7 3 11 3s4 8 4 8 0-8 4-8 3 7-4 8"/>${k === 'gold' ? '<path fill="#0b1533" transform="translate(9 14) scale(.5)" d="' + STAR + '"/>' : ''}</svg>` : '<svg viewBox="0 0 30 32" class="empty"><rect x="4" y="11" width="22" height="18" rx="2" fill="#0b1533" stroke="#fff" stroke-width="2" stroke-dasharray="4 3"/></svg>';
export const mmss = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const NAMES = { forward: 'Skate', brake: 'Brake', left: 'Turn left', right: 'Turn right', jump: 'Jump', trick: 'Trick', boost: 'Boost' };

export class UI {
  constructor(input, on) {
    this.input = input; this.on = on; this.screen = null; this.cache = {};
    document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; on.click(); if (b.dataset.go) on.go(b.dataset.go); });
    $('resume').onclick = on.resume; $('restart').onclick = on.restart; $('quit').onclick = on.quit; $('pauseBtn').onclick = on.pause; $('resAgain').onclick = on.restart; $('resLevels').onclick = () => on.go('levels'); $('resNext').onclick = on.next; $('settingsBack').onclick = on.settingsBack;
    const S = save.settings; $('setMusic').value = S.music; $('setSfx').value = S.sfx;
    $('setMusic').oninput = e => { S.music = +e.target.value; store(); on.setting('volume'); }; $('setSfx').oninput = e => { S.sfx = +e.target.value; store(); on.setting('volume'); };
    for (const k of ['relaxed', 'reduced', 'contrast', 'reflections']) { const el = $('set' + k[0].toUpperCase() + k.slice(1)); el.checked = S[k]; el.onchange = () => { S[k] = el.checked; store(); on.setting(k); }; }
    $('keyReset').onclick = () => { S.keys = { ...DEFAULT_KEYS }; store(); this.keys(); }; this.keys();
  }
  keys() {
    const S = save.settings, box = $('keyList'); box.innerHTML = '';
    for (const a in NAMES) {
      const row = document.createElement('div'); row.className = 'row'; row.innerHTML = `<span>${NAMES[a]}</span><button></button>`; const b = row.lastChild; b.textContent = keyName(S.keys[a]); b.setAttribute('aria-label', `${NAMES[a]}: ${keyName(S.keys[a])}. Change key`);
      b.onclick = () => { b.textContent = 'Press a key'; this.input.capture = code => { if (code !== 'Escape') { for (const o in S.keys) if (S.keys[o] === code) S.keys[o] = S.keys[a]; S.keys[a] = code; store(); } this.keys(); }; };
      box.append(row);
    }
  }
  show(id) {
    this.input.capture = null; this.screen = id; document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id));
    if (id === 'levels') this.levels(); if (id === 'outfits') this.outfits(); if (id === 'settings') this.keys();
    if (id) document.querySelector(`#${id} button:not(:disabled)`)?.focus({ preventScroll: true });
  }
  levels() {
    $('levelList').innerHTML = LEVELS.map((l, i) => {
      const open = i < save.unlocked, need = i === 3 ? 'Finish Christmas Eve Night to unlock.' : `Finish ${LEVELS[i - 1]?.name} to unlock.`;
      return `<button class="level" data-level="${i}" ${open ? '' : 'disabled'}><b>${l.name}</b><span>${open ? l.blurb : need}</span>${open && !l.endless ? `<div class="stars" aria-label="${save.stars[i]} of 3 stars">${stars(save.stars[i])}</div>` : ''}${save.best[i] ? `<span>Best ${save.best[i].toLocaleString('en')}</span>` : ''}</button>`;
    }).join('');
    document.querySelectorAll('[data-level]').forEach(b => (b.onclick = () => this.on.level(+b.dataset.level)));
  }
  outfits() {
    const n = totalStars(); $('starTotal').textContent = `You have ${n} of 9 stars.`;
    $('outfitList').innerHTML = OUTFITS.map(o => `<button class="outfit ${save.outfit === o.id ? 'sel' : ''}" data-outfit="${o.id}" ${n >= o.stars ? '' : 'disabled'} aria-pressed="${save.outfit === o.id}">${o.name}<small>${n < o.stars ? `Needs ${o.stars} stars` : save.outfit === o.id ? 'Wearing' : 'Wear'}</small></button>`).join('');
    document.querySelectorAll('[data-outfit]').forEach(b => (b.onclick = () => { save.outfit = b.dataset.outfit; store(); this.on.outfit(save.outfit); this.outfits(); document.querySelector('.outfit.sel').focus(); }));
  }
  hud(on) { $('hud').hidden = $('touch').hidden = !on; if (!on) { this.hint(''); $('pops').innerHTML = ''; } }
  skip(on) { $('skip').hidden = !on; }
  fade(on) { $('fade').classList.toggle('on', on); }
  set(k, v, f) { if (this.cache[k] !== v) { this.cache[k] = v; f(v); } }
  draw(s) {
    this.set('score', s.score, v => ($('score').textContent = v.toLocaleString('en')));
    this.set('clock', s.relaxed ? 'Relaxed' : mmss(s.time), v => ($('clock').textContent = v));
    this.set('clockLabel', s.relaxed ? 'no clock' : s.endless ? 'time left' : 'until midnight', v => ($('clockLabel').textContent = v));
    this.set('low', !s.relaxed && s.time < 15, v => $('clock').classList.toggle('low', v));
    this.set('slots', s.carried.join() + '|', () => ($('slots').innerHTML = Array.from({ length: 5 }, (_, i) => gift(s.carried[i])).join('')));
    this.set('tree', s.done + '/' + s.need, () => { $('treeCount').textContent = `${s.done} / ${s.need}`; $('treeFill').setAttribute('y', 84 - 74 * Math.min(1, s.done / s.need)); $('treeStar').classList.toggle('on', s.done >= s.need); });
    this.set('spirit', Math.round(s.spirit * 200), () => ($('spirit').firstElementChild.style.transform = `scaleX(${s.spirit})`));
    this.set('ready', s.ready + this.input.device + s.boosting, () => { $('hud').classList.toggle('ready', s.ready); $('spiritLabel').textContent = s.boosting ? 'Boosting' : s.ready ? `Boost ready: ${this.input.label('boost')}` : 'Christmas Spirit'; });
    this.set('arrow', Math.round(s.arrow * 60), () => ($('arrow').firstElementChild.style.transform = `rotate(${s.arrow}rad)`));
    this.set('atext', s.arrowText, v => ($('arrowText').textContent = v));
  }
  hint(t) { this.set('hint', t, () => { $('hint').classList.toggle('on', !!t); if (t) $('hint').textContent = t; }); }
  pop(text, gold) { const d = document.createElement('div'); d.className = 'pop' + (gold ? ' gold' : ''); d.textContent = text; const p = $('pops'); while (p.children.length > 2) p.firstChild.remove(); p.append(d); setTimeout(() => d.remove(), 1150); }
  result(r) {
    $('resTitle').textContent = r.title; $('resText').textContent = r.text; $('resStars').hidden = r.stars == null; $('resStars').className = 'stars'; $('resStars').innerHTML = stars(r.stars || 0); $('resStars').setAttribute('aria-label', `${r.stars} of 3 stars`);
    $('resTable').innerHTML = r.rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); $('resExtra').textContent = r.extra || ''; $('resNext').hidden = !r.next; $('resAgain').textContent = r.won === false ? 'Try again' : 'Play again'; $('resAgain').classList.toggle('primary', !r.next); this.show('result');
  }
}
