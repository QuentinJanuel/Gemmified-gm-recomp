// Plays the runtime's mix from a SharedArrayBuffer ring written by the worker.
// Ring layout: Int32 [write frame, read frame] then interleaved stereo Float32 frames.
// The worker writes sound as the game's clock moves (about every millisecond while it
// waits, a frame's worth at worst), so playback waits until `target` frames are
// queued (and again after running dry) to ride out that jitter. The target starts at
// what the system's audio period needs, grows a little after each underrun during
// play and shrinks back after quiet stretches, so sound stays as close as it can.
// A game made faster or slower (`speed`, the Game speed mod) makes its sound as much
// faster or slower: it plays at that rate (higher or lower), so it keeps up.
class RingPlayer extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const { sab, frames, latency = 0.02, speed = 1 } = options.processorOptions;
    this.speed = speed;
    // (between two frames of the ring, at another speed)
    this.frac = 0;
    this.idx = new Int32Array(sab, 0, 2);
    this.data = new Float32Array(sab, 8, frames * 2);
    this.frames = frames;
    this.base = Math.floor(sampleRate * latency);
    this.target = this.base;
    this.calm = 0; // frames played since the last underrun
    this.buffering = true;
    // Totals the page can ask for.
    this.stats = { played: 0, starved: 0, underruns: 0, skipped: 0, sumsq: 0, start: -1, events: [], target: 0 };
    this.port.onmessage = ({ data }) => {
      if (data?.speed > 0) {
        this.speed = data.speed;
        this.frac = 0;
      } else this.port.postMessage({ ...this.stats, target: this.target / sampleRate });
    };
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    const l = out[0];
    const r = out[1] ?? out[0];
    const st = this.stats;
    const w = Atomics.load(this.idx, 0);
    let rd = Atomics.load(this.idx, 1);
    const sp = this.speed;
    // (the queue, in the ring's frames: as long in time at any speed)
    const target = Math.ceil(this.target * sp);
    // More than this queued means the producer ran ahead: drop back to the target.
    if (w - rd > target + sampleRate * 0.04 * sp) {
      st.skipped += w - rd - target;
      rd = w - target;
    }
    if (this.buffering && w - rd >= target) {
      this.buffering = false;
      if (st.start < 0) st.start = currentTime;
    }
    let n = 0;
    if (this.buffering) {
      // (nothing)
    } else if (sp === 1) {
      n = Math.min(l.length, w - rd);
      for (let i = 0; i < n; i++) {
        const k = ((rd + i) % this.frames) * 2;
        l[i] = this.data[k];
        r[i] = this.data[k + 1];
        st.sumsq += l[i] * l[i] + r[i] * r[i];
      }
      rd += n;
    } else {
      // another speed: `sp` ring frames per output frame, between two of them linearly
      let pos = this.frac;
      while (n < l.length) {
        const i0 = Math.floor(pos);
        if (i0 + 1 >= w - rd) break;
        const f = pos - i0;
        const k0 = ((rd + i0) % this.frames) * 2;
        const k1 = ((rd + i0 + 1) % this.frames) * 2;
        l[n] = this.data[k0] + (this.data[k1] - this.data[k0]) * f;
        r[n] = this.data[k0 + 1] + (this.data[k1 + 1] - this.data[k0 + 1]) * f;
        st.sumsq += l[n] * l[n] + r[n] * r[n];
        n++;
        pos += sp;
      }
      const used = Math.floor(pos);
      rd += used;
      this.frac = pos - used;
    }
    for (let i = n; i < l.length; i++) l[i] = r[i] = 0;
    if (!this.buffering && n < l.length) {
      this.buffering = true;
      st.underruns++;
      if (st.events.length < 64) st.events.push(+currentTime.toFixed(2));
      this.target = Math.min(this.target + Math.floor(sampleRate * 0.005), Math.floor(sampleRate * 0.08));
      this.calm = 0;
    } else if (n > 0) {
      // a second without running dry: back off 1 ms toward the base
      this.calm += n;
      if (this.calm >= sampleRate && this.target > this.base) {
        this.target = Math.max(this.base, this.target - Math.floor(sampleRate * 0.001));
        this.calm = 0;
      }
    }
    if (st.played > 0) st.starved += l.length - n;
    st.played += n;
    Atomics.store(this.idx, 1, rd);
    return true;
  }
}

registerProcessor('ring-player', RingPlayer);
