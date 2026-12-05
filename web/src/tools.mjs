// The settings of the page mods set while a game plays (mods.mjs `tools`): Game speed,
// Rapid fire, Jump cancel. Kept in this browser for every game (localStorage gmr.tools);
// each has an editor a page puts in a panel of its own. The editors' elements carry
// classes for the page's styles: gt-row, gt-presets, gt-num, gt-note, gt-keys, gt-key,
// gt-remove, gt-on (a chosen preset).

import { KEYS } from './keys.mjs';
import { COMMON_KEYS, keyName } from './keymap.mjs';
import { SPEED_MIN, SPEED_MAX } from './player.mjs';

const KEY = 'gmr.tools';
const DEFAULTS = { speed: 1, rapid: { keys: ['KeyZ'], frames: 2 }, jump: { key: 'KeyC', frames: 1 } };

/** {speed, rapid: {keys, frames}, jump: {key, frames}} */
export function loadTools() {
  let v = null;
  try {
    v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {}
  const t = v && typeof v === 'object' ? v : {};
  const speed = Number(t.speed);
  return {
    speed: speed >= SPEED_MIN && speed <= SPEED_MAX ? speed : DEFAULTS.speed,
    rapid: {
      keys: Array.isArray(t.rapid?.keys) ? t.rapid.keys.filter((k) => KEYS[k]) : [...DEFAULTS.rapid.keys],
      frames: Math.min(60, Math.max(2, Math.round(t.rapid?.frames) || DEFAULTS.rapid.frames)),
    },
    jump: {
      key: KEYS[t.jump?.key] ? t.jump.key : DEFAULTS.jump.key,
      frames: Math.min(30, Math.max(1, Math.round(t.jump?.frames) || DEFAULTS.jump.frames)),
    },
  };
}

export function saveTools(t) {
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {}
}

/** Speeds offered as buttons. */
export const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 4, 10];

/** "1×", "0.25×" */
export const speedText = (s) => `${+s.toFixed(s < 1 ? 2 : 1)}×`;

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

/** A <select> of keys: the common ones, then all; `value` chosen. */
function keySelect(value, labels, onChange) {
  const sel = el('select', { className: 'gt-key' });
  const group = (label, codes) => el('optgroup', { label }, ...codes.map((c) => el('option', { value: c, textContent: keyName(c), selected: c === value })));
  const common = [...new Set([...COMMON_KEYS, 'KeyA', 'KeyC', 'KeyV', 'KeyD', 'KeyF', 'Tab'])];
  sel.append(group(labels.common, common), group(labels.all, Object.keys(KEYS).filter((c) => !common.includes(c))));
  sel.onchange = () => onChange(sel.value);
  return sel;
}

const L = (labels, defaults) => ({ ...defaults, ...labels });

/**
 * The game's speed: buttons for SPEEDS and a number (SPEED_MIN to SPEED_MAX). `onChange(s)`
 * as it changes.
 */
export function speedEditor(root, { value, onChange, labels = {} }) {
  const l = L(labels, { speed: 'Speed', note: 'Sound plays as fast. A game faster than this device can run it goes as fast as it can.' });
  let cur = value;
  const presets = el('div', { className: 'gt-presets' });
  const num = el('input', { type: 'number', className: 'gt-num', min: SPEED_MIN, max: SPEED_MAX, step: 0.05, value: cur });
  const set = (v, from) => {
    const s = Math.min(SPEED_MAX, Math.max(SPEED_MIN, Number(v) || 1));
    cur = s;
    if (from !== num) num.value = String(+s.toFixed(2));
    for (const b of presets.children) b.classList.toggle('gt-on', Number(b.dataset.v) === s);
    onChange(s);
  };
  for (const s of SPEEDS) {
    const b = el('button', { type: 'button', textContent: speedText(s) });
    b.dataset.v = String(s);
    b.classList.toggle('gt-on', s === cur);
    b.onclick = () => set(s);
    presets.append(b);
  }
  num.onchange = () => set(num.value, num);
  root.append(presets, el('label', { className: 'gt-row' }, el('span', { textContent: l.speed }), num, el('span', { textContent: '×' })), el('div', { className: 'gt-note', textContent: l.note }));
}

/**
 * Rapid fire: the game keys pressed again and again while held, and every how many frames.
 * `onChange({keys, frames})`.
 */
export function rapidEditor(root, { value, onChange, labels = {} }) {
  const l = L(labels, { keys: 'Keys', add: 'Add a key…', remove: 'Remove', every: 'Every', frames: 'frames', note: 'A key is pressed for half the frames and let go for the rest. At 50 frames a second, 2 frames is 25 presses a second. The keys are the game\'s (after your key map).', common: 'Common keys', all: 'All keys' });
  const v = { keys: [...value.keys], frames: value.frames };
  const list = el('div', { className: 'gt-keys' });
  const draw = () => {
    list.replaceChildren(
      ...v.keys.map((k) => {
        const x = el('button', { type: 'button', className: 'gt-remove', textContent: '×', title: l.remove });
        x.onclick = () => {
          v.keys = v.keys.filter((c) => c !== k);
          draw();
          onChange({ ...v });
        };
        return el('span', { className: 'gt-chip' }, keyName(k), x);
      }),
    );
  };
  draw();
  const add = keySelect('', l, (code) => {
    if (code && !v.keys.includes(code)) v.keys.push(code);
    add.value = '';
    draw();
    onChange({ ...v });
  });
  add.prepend(el('option', { value: '', textContent: l.add, selected: true }));
  const num = el('input', { type: 'number', className: 'gt-num', min: 2, max: 60, step: 1, value: v.frames });
  num.onchange = () => {
    v.frames = Math.min(60, Math.max(2, Math.round(Number(num.value)) || 2));
    num.value = String(v.frames);
    onChange({ ...v });
  };
  root.append(el('div', { className: 'gt-row' }, el('span', { textContent: l.keys }), list), el('div', { className: 'gt-row' }, add), el('label', { className: 'gt-row' }, el('span', { textContent: l.every }), num, el('span', { textContent: l.frames })), el('div', { className: 'gt-note', textContent: l.note }));
}

/**
 * Jump cancel: the key that does it and the frames until the second Shift is let go.
 * `onChange({key, frames})`.
 */
export function jumpEditor(root, { value, onChange, labels = {} }) {
  const l = L(labels, { key: 'Key', second: 'Second Shift let go after', frames: 'frames', note: '1 frame is the lowest jump; each frame more is higher, up to a jump cut only once (about 7 frames or more). In I wanna be the clear a double jump rises 4.1 px at 1 frame, 6.0 at 2, 8.9 at 4 and 10.9 cut once (a one-frame jump: 16.2).', common: 'Common keys', all: 'All keys' });
  const v = { key: value.key, frames: value.frames };
  const sel = keySelect(v.key, l, (code) => {
    v.key = code;
    onChange({ ...v });
  });
  const num = el('input', { type: 'number', className: 'gt-num', min: 1, max: 30, step: 1, value: v.frames });
  num.onchange = () => {
    v.frames = Math.min(30, Math.max(1, Math.round(Number(num.value)) || 1));
    num.value = String(v.frames);
    onChange({ ...v });
  };
  root.append(el('label', { className: 'gt-row' }, el('span', { textContent: l.key }), sel), el('label', { className: 'gt-row' }, el('span', { textContent: l.second }), num, el('span', { textContent: l.frames })), el('div', { className: 'gt-note', textContent: l.note }));
}
