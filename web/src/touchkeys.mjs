// On-screen buttons for touch screens (the Touch buttons mod, mods.mjs). Each button is a
// key of a virtual keyboard: touching it sends the page that key's keydown and letting go
// its keyup, as a keyboard would, so the key map (keymap.mjs), the save-state keys
// (statepanel.mjs) and the page's own keys take it like a real key. Several fingers press
// several buttons; a finger that slides onto another button lets go of the first.
//
// There are two layouts, one for wide screens and one for tall ones (the layer's shape picks
// it), each edited in place: drag a button to move it, tap it to choose its key and size or
// remove it, add more. A button's place is kept from the nearest corner, in CSS pixels, so a
// layout made on one screen keeps its shape on another. Kept in localStorage (this browser,
// every game). The page styles it (classes tk-*: gm-recomp's index.html, the archive's
// play.css); the mount has tk-on while there are buttons, and tk-tall while it is taller
// than wide (a page puts the game at the top then, over the buttons).

import { KEYS } from './keys.mjs';
import { COMMON_KEYS, keyName } from './keymap.mjs';

const STORE = 'gmr.touch';

export const TOUCH_LABELS = {
  title: 'Touch buttons',
  about: 'Drag a button to move it, tap it to change it.',
  landscape: 'Layout for wide screens (turn the screen for the other)',
  portrait: 'Layout for tall screens (turn the screen for the other)',
  key: 'Key',
  size: 'Size',
  opacity: 'Opacity',
  add: 'Add a button',
  remove: 'Remove',
  reset: 'Reset',
  done: 'Done',
  common: 'Common keys',
  all: 'All keys',
};

// A button: its key, its centre (x from the left or right edge, ax 'l' | 'r'; y from the top
// or bottom, ay 't' | 'b'; CSS pixels) and its diameter s.
const b = (key, ax, x, ay, y, s) => ({ key, ax, x, ay, y, s });
const DEFAULT = {
  opacity: 0.5,
  // a phone on its side: the game in the middle, buttons left and right of it
  landscape: [
    b('ArrowLeft', 'l', 40, 'b', 100, 64), b('ArrowRight', 'l', 176, 'b', 100, 64),
    b('ArrowUp', 'l', 108, 'b', 166, 64), b('ArrowDown', 'l', 108, 'b', 36, 64),
    b('ShiftLeft', 'r', 62, 'b', 74, 84), b('KeyZ', 'r', 152, 'b', 46, 64), b('KeyR', 'r', 34, 't', 34, 46),
  ],
  // upright: the game at the top (the page puts it there), buttons under it
  portrait: [
    b('ArrowLeft', 'l', 38, 'b', 104, 62), b('ArrowRight', 'l', 174, 'b', 104, 62),
    b('ArrowUp', 'l', 106, 'b', 168, 62), b('ArrowDown', 'l', 106, 'b', 40, 62),
    b('ShiftLeft', 'r', 56, 'b', 110, 80), b('KeyZ', 'r', 122, 'b', 42, 62), b('KeyR', 'r', 40, 'b', 200, 44),
  ],
};
const SIZE_MIN = 32;
const SIZE_MAX = 160;

/** The keys a button can send: the common ones first. */
const COMMON = [...new Set([...COMMON_KEYS, 'ShiftRight', 'ControlLeft', 'F7', 'F8'])].filter((k) => KEYS[k]);

/** A key's name on a button (short: it has to fit). */
const SHORT = {
  ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt',
  Escape: 'Esc', Backspace: '⌫', Enter: 'Enter', Space: 'Space', CapsLock: 'Caps', MetaLeft: 'Win', MetaRight: 'Win',
  PageUp: 'PgUp', PageDown: 'PgDn', Insert: 'Ins', Delete: 'Del', NumLock: 'Num', ScrollLock: 'Scroll', ContextMenu: 'Menu',
};
export const buttonName = (code) => SHORT[code] ?? (code.startsWith('Numpad') ? `N${keyName(code).slice(7)}` : keyName(code));

/** The `key` a KeyboardEvent for `code` carries (only `code` matters to the player). */
const keyValue = (code) =>
  code.startsWith('Key') ? code.slice(3).toLowerCase()
  : code.startsWith('Digit') ? code.slice(5)
  : code === 'Space' ? ' '
  : code.replace(/(Left|Right)$/, '');

const valid = (list) =>
  Array.isArray(list) &&
  list.every((x) => x && KEYS[x.key] && (x.ax === 'l' || x.ax === 'r') && (x.ay === 't' || x.ay === 'b') && [x.x, x.y, x.s].every(Number.isFinite));

function load() {
  let v = null;
  try {
    v = JSON.parse(localStorage.getItem(STORE) ?? 'null');
  } catch {}
  const copy = (l) => l.map((x) => ({ ...x }));
  return {
    opacity: Number.isFinite(v?.opacity) ? v.opacity : DEFAULT.opacity,
    landscape: copy(valid(v?.landscape) ? v.landscape : DEFAULT.landscape),
    portrait: copy(valid(v?.portrait) ? v.portrait : DEFAULT.portrait),
  };
}

/**
 * Shows the buttons over `mount` (the element around the game; positioned).
 * @param {object} o
 * @param {HTMLElement} o.mount
 * @param {Partial<typeof TOUCH_LABELS>} [o.labels]
 * @param {(on: boolean) => void} [o.onEdit]  editing started or ended
 * @returns {{edit(on?: boolean): void, editing(): boolean, destroy(): void}}
 */
export function touchKeys({ mount, labels = {}, onEdit }) {
  const L = { ...TOUCH_LABELS, ...labels };
  const conf = load();
  const save = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify(conf));
    } catch {}
  };

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const layer = el('div', 'tk-layer');
  mount.append(layer);
  mount.classList.add('tk-on');

  let W = 0, H = 0;
  let editing = false;
  let selected = -1;
  let els = []; // the buttons' elements, as in the layout
  const layout = () => (W >= H ? conf.landscape : conf.portrait);
  const orientation = () => (W >= H ? 'landscape' : 'portrait');
  /** Where button `x` is on the layer: its centre and radius. */
  const place = (x) => {
    const r = x.s / 2;
    const cx = Math.min(Math.max(x.ax === 'l' ? x.x : W - x.x, r), Math.max(r, W - r));
    const cy = Math.min(Math.max(x.ay === 't' ? x.y : H - x.y, r), Math.max(r, H - r));
    return { cx, cy, r };
  };

  // ---- keys ---------------------------------------------------------------------------------
  const held = new Map(); // key -> how many fingers hold it
  const send = (code, down) => {
    const e = new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: keyValue(code), bubbles: true, cancelable: true, modifierNumLock: true });
    (document.body ?? window).dispatchEvent(e);
  };
  const press = (code, down) => {
    const was = held.get(code) ?? 0;
    const n = Math.max(0, was + (down ? 1 : -1));
    if (n) held.set(code, n);
    else held.delete(code);
    if (!was !== !n) send(code, down);
  };
  const fingers = new Map(); // pointerId -> index of the button it holds (-1: none)
  const hold = (id, i) => {
    const was = fingers.get(id) ?? -1;
    if (was === i) return;
    const list = layout();
    if (was >= 0) {
      els[was]?.classList.remove('tk-down');
      if (list[was]) press(list[was].key, false);
    }
    fingers.set(id, i);
    if (i >= 0) {
      els[i]?.classList.add('tk-down');
      press(list[i].key, true);
    }
  };
  const releaseAll = () => {
    for (const id of [...fingers.keys()]) hold(id, -1);
    fingers.clear();
    for (const [code] of held) send(code, false);
    held.clear();
  };
  /** The button under a point of the page (a little beyond its edge counts), or -1. */
  const hit = (clientX, clientY) => {
    const box = layer.getBoundingClientRect();
    const px = clientX - box.left, py = clientY - box.top;
    let best = -1, bestD = Infinity;
    layout().forEach((x, i) => {
      const { cx, cy, r } = place(x);
      const d = Math.hypot(px - cx, py - cy);
      if (d <= r * 1.12 && d - r < bestD) [best, bestD] = [i, d - r];
    });
    return best;
  };

  // ---- drawing ------------------------------------------------------------------------------
  let panel = null;
  /** Draws the buttons (and, while editing, the panel unless `buttonsOnly`: a slider or a
   * drag must keep the panel's elements). */
  const draw = (buttonsOnly = false) => {
    const list = layout();
    layer.style.setProperty('--tk-opacity', String(conf.opacity));
    // a new layout (or more or fewer buttons): new elements; otherwise only moved
    if (els.length !== list.length || els.some((e, i) => e.dataset.key !== list[i].key)) {
      releaseAll();
      for (const e of els) e.remove();
      els = list.map((x) => {
        const e = el('div', 'tk-btn', buttonName(x.key));
        e.dataset.key = x.key;
        layer.append(e);
        return e;
      });
    }
    list.forEach((x, i) => {
      const { cx, cy } = place(x);
      const s = els[i].style;
      s.left = `${cx}px`;
      s.top = `${cy}px`;
      s.width = s.height = `${x.s}px`;
      s.fontSize = `${Math.max(10, Math.min(20, x.s * 0.26))}px`;
      els[i].classList.toggle('tk-selected', editing && i === selected);
    });
    layer.classList.toggle('tk-editing', editing);
    if (editing && !buttonsOnly) drawPanel();
  };
  const size = () => {
    const r = layer.getBoundingClientRect();
    const was = orientation();
    [W, H] = [r.width, r.height];
    mount.classList.toggle('tk-tall', H > W);
    const turned = orientation() !== was;
    if (turned) {
      releaseAll();
      selected = -1;
    }
    draw(!turned);
  };
  const ro = new ResizeObserver(size);
  ro.observe(layer);

  // ---- editing ------------------------------------------------------------------------------
  const drawPanel = () => {
    panel ??= el('div', 'tk-panel');
    if (!panel.isConnected) mount.append(panel);
    panel.replaceChildren();
    const head = el('div', 'tk-head');
    const done = el('button', 'primary', L.done);
    done.type = 'button';
    done.onclick = () => edit(false);
    head.append(el('span', 'tk-title', L.title), done);
    panel.append(head, el('div', 'tk-about', `${L[orientation()]} · ${L.about}`));

    const list = layout();
    const x = list[selected];
    if (x) {
      const row = el('div', 'tk-row');
      const keyLab = el('label', 'tk-field');
      const select = el('select');
      const group = (label, codes) => {
        const g = el('optgroup');
        g.label = label;
        for (const c of codes) {
          const opt = el('option', null, keyName(c));
          opt.value = c;
          g.append(opt);
        }
        select.append(g);
      };
      group(L.common, COMMON);
      group(L.all, Object.keys(KEYS).filter((c) => !COMMON.includes(c)).sort((a, z) => keyName(a).localeCompare(keyName(z))));
      select.value = x.key;
      select.onchange = () => {
        x.key = select.value;
        save();
        draw();
      };
      keyLab.append(el('span', null, L.key), select);
      const sizeLab = el('label', 'tk-field');
      const range = el('input');
      Object.assign(range, { type: 'range', min: SIZE_MIN, max: SIZE_MAX, step: 2, value: x.s });
      range.oninput = () => {
        x.s = Number(range.value);
        save();
        draw(true);
      };
      sizeLab.append(el('span', null, L.size), range);
      const remove = el('button', null, L.remove);
      remove.type = 'button';
      remove.onclick = () => {
        list.splice(selected, 1);
        selected = -1;
        save();
        draw();
      };
      row.append(keyLab, sizeLab, remove);
      panel.append(row);
    }

    const row = el('div', 'tk-row');
    const add = el('button', null, L.add);
    add.type = 'button';
    add.onclick = () => {
      // in the middle, with a key no button has yet
      const used = new Set(list.map((y) => y.key));
      const key = COMMON.find((c) => !used.has(c)) ?? 'KeyX';
      list.push(b(key, 'l', Math.round(W / 2), 't', Math.round(H / 2), 64));
      selected = list.length - 1;
      save();
      draw();
    };
    const opLab = el('label', 'tk-field');
    const op = el('input');
    Object.assign(op, { type: 'range', min: 0.15, max: 1, step: 0.05, value: conf.opacity });
    op.oninput = () => {
      conf.opacity = Number(op.value);
      save();
      layer.style.setProperty('--tk-opacity', String(conf.opacity));
    };
    opLab.append(el('span', null, L.opacity), op);
    const reset = el('button', null, L.reset);
    reset.type = 'button';
    reset.onclick = () => {
      conf[orientation()] = DEFAULT[orientation()].map((y) => ({ ...y }));
      selected = -1;
      save();
      draw();
    };
    row.append(add, opLab, reset);
    panel.append(row);
  };
  const edit = (on = !editing) => {
    if (on === editing) return;
    releaseAll();
    editing = on;
    selected = -1;
    if (!on) panel?.remove();
    draw();
    onEdit?.(on);
  };
  const drags = new Map(); // pointerId -> {i, dx, dy}: a button being moved

  // ---- pointers -----------------------------------------------------------------------------
  const down = (e) => {
    const i = hit(e.clientX, e.clientY);
    if (editing) {
      e.preventDefault();
      selected = i;
      if (i >= 0) {
        const box = layer.getBoundingClientRect();
        const { cx, cy } = place(layout()[i]);
        drags.set(e.pointerId, { i, dx: e.clientX - box.left - cx, dy: e.clientY - box.top - cy });
      }
      draw();
      return;
    }
    if (i < 0) return;
    e.preventDefault();
    hold(e.pointerId, i);
  };
  const move = (e) => {
    const d = drags.get(e.pointerId);
    if (d) {
      const box = layer.getBoundingClientRect();
      const cx = Math.min(Math.max(e.clientX - box.left - d.dx, 0), W);
      const cy = Math.min(Math.max(e.clientY - box.top - d.dy, 0), H);
      const x = layout()[d.i];
      if (!x) return;
      // kept from the nearest edges
      x.ax = cx < W / 2 ? 'l' : 'r';
      x.x = Math.round(x.ax === 'l' ? cx : W - cx);
      x.ay = cy < H / 2 ? 't' : 'b';
      x.y = Math.round(x.ay === 't' ? cy : H - cy);
      draw(true);
      return;
    }
    if (fingers.has(e.pointerId)) hold(e.pointerId, hit(e.clientX, e.clientY));
  };
  const up = (e) => {
    if (drags.delete(e.pointerId)) save();
    if (fingers.has(e.pointerId)) {
      hold(e.pointerId, -1);
      fingers.delete(e.pointerId);
    }
  };
  layer.addEventListener('pointerdown', down);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  layer.addEventListener('contextmenu', (e) => e.preventDefault());
  const hidden = () => document.hidden && releaseAll();
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', hidden);

  size();
  return {
    edit,
    editing: () => editing,
    destroy() {
      releaseAll();
      ro.disconnect();
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', hidden);
      layer.remove();
      panel?.remove();
      mount.classList.remove('tk-on', 'tk-tall');
    },
  };
}
