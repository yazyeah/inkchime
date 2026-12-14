import { SCALES, TINES, midiFor, cycleTime, clamp, crossings } from './score.mjs';

export const RATE = 48000;
// A seeded noise envelope gives the paper a soft, reproducible rasp.
export function rustle(open = false) {
  const pcm = new Float32Array(Math.floor(RATE * (open ? 1.32 : 0.29)));
  let seed = open ? 1729 : 441,
    low = 0,
    soft = 0,
    texture = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / RATE;
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    const white = seed / 2147483648;
    low += 0.09 * (white - low);
    soft += 0.57 * (white - soft);
    if (i % 233 === 0) texture = 0.45 + Math.abs(white);
    const puff = (at, width) => Math.exp(-(((t - at) / width) ** 2));
    const envelope = open
      ? 1.33 * puff(0.021, 0.009) + 0.5 * puff(0.16, 0.09) + 0.24 * puff(0.43, 0.14) + 0.36 * puff(0.92, 0.17)
      : 0.61 * puff(0.047, 0.031) + 0.22 * puff(0.153, 0.054);
    pcm[i] = 0.13 * (soft - low) * texture * envelope * Math.min(1, i / 260, (pcm.length - i) / 270);
  }
  return pcm;
}
const tail = 3.6;
const bank = new Map();

// A decaying fundamental, a short inharmonic strike and a soft duplex beat.
// A seeded noise burst models the tiny click at the tip of the brass pin.
// Generate once per pitch. Live playback and WAV export use the same PCM.
export function voice(midi) {
  if (bank.has(midi)) return bank.get(midi);
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  const decay = 1.48 + frequency * 0.00096;
  const length = Math.ceil(tail * RATE);
  const pcm = new Float32Array(length);
  let seed = 22673 + midi;
  let noise = 0;
  const modes = [
    [1, 0.82, decay],
    [1.0022, 0.22, decay * 1.34],
    [2.008, 0.125, 5.1],
    [3.017, 0.043, 10.2],
    [6.267, 0.16 * Math.min(1, 450 / frequency), 17.5],
    [9.63, 0.035, 38],
  ];
  for (const [ratio, amplitude, falloff] of modes) {
    if (frequency * ratio > 15500) continue;
    const omega = (2 * Math.PI * frequency * ratio) / RATE;
    const rotation = 2 * Math.cos(omega);
    const loss = Math.exp(-falloff / RATE);
    let prev = 0;
    let wave = Math.sin(omega);
    let gain = amplitude;
    for (let i = 0; i < length && gain > 0.000015; i++) {
      pcm[i] += wave * gain;
      const next = rotation * wave - prev;
      prev = wave;
      wave = next;
      gain *= loss;
    }
  }
  const gain = 0.307 * Math.min(1.16, (520 / frequency) ** 0.26);
  for (let i = 0; i < length; i++) {
    if (i < 1056) {
      seed = (Math.imul(1664525, seed) + 1013904223) | 0;
      noise = 0.54 * noise + (0.46 * seed) / 2147483648;
      pcm[i] += 0.28 * noise * Math.exp(-i / 220);
    }
    pcm[i] *= gain * Math.min(1, i / 68, (length - i) / 1800);
  }
  // A short cluster of diffuse echoes gives the note a wooden enclosure.
  for (const [offset, level] of [
    [637, 0.085],
    [1289, -0.051],
    [2017, 0.042],
    [3371, 0.03],
    [5827, 0.021],
  ]) {
    for (let i = offset; i < length; i++) pcm[i] += level * pcm[i - offset];
  }
  bank.set(midi, pcm);
  if (bank.size > 40) bank.delete(bank.keys().next().value);
  return pcm;
}

function channels(tine, gain) {
  const angle = ((0.41 + (0.18 * tine) / (TINES - 1)) * Math.PI) / 2;
  return [gain * Math.cos(angle), gain * Math.sin(angle)];
}

export function renderSong(pins, scale, bpm, loops = 1) {
  const period = cycleTime(bpm);
  const length = Math.ceil((period * loops + tail) * RATE);
  const left = new Float32Array(length),
    right = new Float32Array(length);
  for (const { pin, at } of crossings(pins, 0, loops)) {
    const pcm = voice(midiFor(pin.tine, scale));
    const start = Math.round(at * period * RATE);
    const [l, r] = channels(pin.tine, pin.strength);
    for (let i = 0; i < pcm.length && start + i < length; i++) {
      left[i + start] += pcm[i] * l;
      right[i + start] += pcm[i] * r;
    }
  }
  return [left, right];
}

export function wav(samples) {
  const [left, right] = samples;
  const data = new ArrayBuffer(44 + left.length * 4);
  const view = new DataView(data);
  const word = (at, value) => view.setUint16(at, value, true);
  const dword = (at, value) => view.setUint32(at, value, true);
  const tag = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  dword(4, data.byteLength - 8);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  dword(16, 16);
  word(20, 1);
  word(22, 2);
  dword(24, RATE);
  dword(28, RATE * 4);
  word(32, 4);
  word(34, 16);
  tag(36, 'data');
  dword(40, data.byteLength - 44);
  let peak = 0;
  for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const gain = Math.min(2.4, 0.92 / Math.max(0.01, peak));
  for (let i = 0; i < left.length; i++) {
    view.setInt16(44 + 4 * i, Math.round(left[i] * gain * 32767), true);
    view.setInt16(46 + 4 * i, Math.round(right[i] * gain * 32767), true);
  }
  return data;
}

// A fast crank can put a chord inside the compressor's attack window.
// Give the shaper 12 dB of input room. Its middle section exactly restores
// that trim, so quiet plucks and the paper keep their dynamics.
const PEAK_RANGE = 4;
export function outputCurve() {
  const knee = 0.635;
  const room = 0.9 - knee;
  const curve = new Float32Array(16385);
  for (let i = 0; i < curve.length; i++) {
    const x = ((2 * i) / (curve.length - 1) - 1) * PEAK_RANGE;
    curve[i] =
      Math.abs(x) <= knee ? x : Math.sign(x) * (knee + room * Math.tanh((Math.abs(x) - knee) / room));
  }
  return curve;
}

export class Player {
  constructor() {
    this.active = false;
    this.loop = true;
    this.muted = false;
    this.start = 0;
    this.epoch = 0;
    this.period = 12;
    this.buffers = new Map();
    this.pending = new Map();
    this.pins = [];
    this.scale = Object.keys(SCALES)[0];
  }
  unlock() {
    if (!this.audio) {
      this.audio = new AudioContext({ latencyHint: 'interactive' });
      this.out = this.audio.createGain();
      this.out.gain.value = this.muted ? 0 : 0.92;
      const limit = this.audio.createDynamicsCompressor();
      limit.threshold.value = -6;
      limit.ratio.value = 4;
      limit.attack.value = 0.003;
      limit.release.value = 0.16;
      const trim = this.audio.createGain();
      trim.gain.value = 1 / PEAK_RANGE;
      const peaks = this.audio.createWaveShaper();
      peaks.curve = outputCurve();
      peaks.oversample = '2x';
      this.out.connect(limit).connect(trim).connect(peaks).connect(this.audio.destination);
    }
    if (this.audio.state === 'suspended') this.audio.resume();
  }
  toggleSound() {
    this.muted = !this.muted;
    if (this.out) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.92, this.now, 0.008);
  }
  get now() {
    return this.audio?.currentTime ?? 0;
  }
  paperSound(open, pan = 0) {
    if (!this.audio || this.muted) return;
    const samples = rustle(open);
    const source = this.audio.createBufferSource();
    source.buffer = this.audio.createBuffer(1, samples.length, RATE);
    source.buffer.copyToChannel(samples, 0);
    const panner = this.audio.createStereoPanner();
    panner.pan.value = pan;
    source.connect(panner).connect(this.out);
    source.start();
  }
  get position() {
    if (!this.active) return this.start;
    const current = this.start + (this.now - this.epoch) / this.period;
    return this.loop ? current : Math.min(1, current);
  }
  setSong(pins, scale, bpm) {
    const here = this.position;
    this.cancelQueued();
    this.pins = pins;
    this.scale = scale;
    this.period = cycleTime(bpm);
    this.seek(here);
  }
  seek(phase) {
    this.cancelQueued();
    this.start = this.loop ? phase : clamp(phase, 0, 1);
    this.epoch = this.now;
    this.queued = this.start;
    if (this.active) this.schedule();
  }
  cancelQueued() {
    // Web Audio exposes one clock value for a whole render quantum. An
    // immediate strike in this quantum belongs to the user's gesture.
    const now = this.now;
    for (const [node, time] of this.pending) {
      if (time > now) {
        node.stop();
        this.pending.delete(node);
      }
    }
  }
  wind(delta, onContact) {
    const from = this.position;
    const to = this.loop ? from + delta : clamp(from + delta, 0, 1);
    this.seek(to);
    // A ratchet disengages the comb on the return stroke.
    for (const { pin } of crossings(this.pins, from, to)) {
      this.strike(pin);
      onContact?.(pin);
    }
  }
  play() {
    if (this.active) return;
    this.unlock();
    this.active = true;
    this.seek(!this.loop && this.start >= 1 ? 0 : this.start);
    this.timer = setInterval(() => this.schedule(), 24);
  }
  pause() {
    const phase = this.position;
    this.active = false;
    clearInterval(this.timer);
    this.seek(phase);
  }
  schedule() {
    if (!this.active) return;
    const current = this.position;
    const horizon = current + 0.12 / this.period;
    const until = this.loop ? horizon : Math.min(1, horizon);
    // After a background-tab interruption do not fire a burst of missed pins.
    const from = Math.max(this.queued, current - 0.025 / this.period);
    for (const { pin, at } of crossings(this.pins, from, until)) {
      this.strike(pin, this.epoch + (at - this.start) * this.period);
    }
    this.queued = until;
  }
  strike(pin, at = this.now, force = 1) {
    if (!this.audio || this.muted) return;
    const note = midiFor(pin.tine, this.scale);
    if (!this.buffers.has(note)) {
      const samples = voice(note);
      const buf = this.audio.createBuffer(1, samples.length, RATE);
      buf.copyToChannel(samples, 0);
      this.buffers.set(note, buf);
      if (this.buffers.size > 32) this.buffers.delete(this.buffers.keys().next().value);
    }
    const source = this.audio.createBufferSource();
    source.buffer = this.buffers.get(note);
    const pan = this.audio.createStereoPanner();
    pan.pan.value = (pin.tine / (TINES - 1) - 0.5) * 0.36;
    const level = this.audio.createGain();
    level.gain.value = pin.strength * force;
    source.connect(level).connect(pan).connect(this.out);
    this.pending.set(source, at);
    source.onended = () => this.pending.delete(source);
    source.start(Math.max(at, this.now));
  }
}
