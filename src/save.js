const KEY = 'frostlight-lake';
export const DEFAULT_KEYS = { forward: 'KeyW', brake: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', trick: 'KeyE', boost: 'ShiftLeft' };
const fresh = () => ({
  best: [0, 0, 0, 0], stars: [0, 0, 0], unlocked: 1, outfit: 'classic',
  settings: { music: 0.6, sfx: 0.8, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, contrast: false, relaxed: false, reflections: true, keys: { ...DEFAULT_KEYS } },
});
function load() {
  const base = fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (!s) return base;
    return { ...base, ...s, settings: { ...base.settings, ...s.settings, keys: { ...DEFAULT_KEYS, ...s.settings?.keys } } };
  } catch { return base; }
}
export const save = load();
export function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage blocked: play without saving */ } }
export const totalStars = () => save.stars.reduce((a, b) => a + b, 0);
