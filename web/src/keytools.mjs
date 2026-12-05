// Keys the page's tools press for the player, on the game's frames (host.mjs
// `input_drain`, at the guest's first message poll of each frame): exact whatever the
// browser's timers do and whatever the game's speed.
//  - Rapid fire: a key of the set, held, is pressed every `period` frames (down for the
//    first half of them, up for the rest) until it is let go.
//  - Jump cancel: one key press does what two Shift keys do by hand in an I Wanna game
//    (or Shift and a keypad key, through Windows's keypad Shift): Left Shift goes down,
//    Right Shift goes down and Left Shift up in the same frame, and Right Shift up
//    `frames` frames later. The game jumps and sees Shift let go in the frame of the
//    jump (a jump smaller than a one-frame jump), and Right Shift's release lets go of
//    Shift a second time, which cuts the jump again: the sooner, the lower.
//    A game reads the messages that came in during a frame at the start of the next
//    (GameMaker 8 between its Present and its step): the keys go at the first poll of a
//    frame, so that each release falls in the frame meant (one pressed later in a frame
//    goes at the next one's first poll).

/** In the page's key ring, the key field of a jump cancel (its scan field: the frames). */
export const JUMP_CANCEL = -1;

const LSHIFT = [0xa0, 0x2a];
const RSHIFT = [0xa1, 0x36];

/** `press(vk, scan, down)` gives a key event to the game. */
export function keyTools(press) {
  let rapid = new Set();
  let period = 2;
  // rapid-fire keys held: vk -> {scan, start frame, down now}
  const held = new Map();
  // key events due later: [frame, vk, scan, down]
  const later = [];
  let frame = 0;
  // whether this poll is the first of its frame
  let first = false;
  const jumpCancel = (frames, numlock) => {
    // a release still to come goes first, or it would cut the next jump too
    for (let i = later.length - 1; i >= 0; i--) if (later[i][1] === RSHIFT[0]) press(...later.splice(i, 1)[0].slice(1));
    press(LSHIFT[0], LSHIFT[1] | numlock, 1);
    press(RSHIFT[0], RSHIFT[1] | numlock, 1);
    press(LSHIFT[0], LSHIFT[1] | numlock, 0);
    later.push([frame + Math.max(1, frames | 0), RSHIFT[0], RSHIFT[1] | numlock, 0]);
  };
  const due = () => {
    for (let i = 0; i < later.length; ) {
      if (later[i][0] <= frame) {
        const [, vk, scan, down] = later.splice(i, 1)[0];
        if (vk === JUMP_CANCEL) jumpCancel(scan, down);
        else press(vk, scan, down);
      } else i++;
    }
  };
  return {
    /** Rapid fire for these keys (virtual-key codes), pressed every `frames` frames (2 or more). */
    setRapid(vks, frames) {
      rapid = new Set(vks);
      period = Math.max(2, Math.round(frames) || 2);
      // keys no longer in the set stay down as they are held
      for (const [vk, h] of held)
        if (!rapid.has(vk)) {
          if (!h.down) press(vk, h.scan, 1);
          held.delete(vk);
        }
    },
    /** A key event from the page; `true` when a tool took it. */
    key(vk, scan, down) {
      if (vk === JUMP_CANCEL) {
        const numlock = down ? 0x200 : 0;
        if (first) jumpCancel(scan, numlock);
        else later.push([frame + 1, JUMP_CANCEL, scan, numlock]);
        return true;
      }
      if (!rapid.has(vk)) return false;
      const h = held.get(vk);
      if (down) {
        if (h) return true;
        held.set(vk, { scan, start: frame, down: true });
        press(vk, scan, 1);
      } else if (h) {
        held.delete(vk);
        if (h.down) press(vk, scan, 0);
      } else press(vk, scan, 0);
      return true;
    },
    /** The guest is at `f` frames shown: what is due now. */
    tick(f) {
      first = f !== frame;
      if (!first && !later.length) return;
      frame = f;
      due();
      for (const [vk, h] of held) {
        const want = (frame - h.start) % period < Math.ceil(period / 2);
        if (want !== h.down) {
          h.down = want;
          press(vk, h.scan, want ? 1 : 0);
        }
      }
    },
  };
}
