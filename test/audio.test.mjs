import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Player, voice, wav, renderSong, RATE, rustle, outputCurve } from '../src/sound.mjs';
import { preset } from '../src/sketches.mjs';
import { score } from '../src/score.mjs';

test('the 48 kHz voice is finite, pitched at A4 and decays into silence', () => {
  const samples = voice(69);
  assert.equal(RATE, 48000);
  assert.ok(samples.every(Number.isFinite));
  const frames = Math.floor(RATE * 0.5);
  let crossings = 0;
  for (let i = 5000; i < 5000 + frames; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
  assert.ok(Math.abs(crossings * 2 - 440) <= 4);
  const energy = (pcm) => pcm.reduce((s, x) => s + x * x, 0);
  assert.ok(energy(samples.slice(-4800)) < energy(samples.slice(0, 4800)) * 0.0003);
});
test('an exported WAV is deterministic, unclipped and framed as signed stereo PCM', () => {
  const song = preset(0);
  const data = Buffer.from(wav(renderSong(score(song.strokes), song.scale, song.bpm)));
  assert.equal(data.toString('ascii', 0, 4), 'RIFF');
  assert.equal(data.readUInt32LE(4), data.length - 8);
  assert.equal(data.readUInt16LE(22), 2);
  assert.equal(data.readUInt32LE(24), 48000);
  assert.equal(data.readUInt16LE(34), 16);
  assert.equal(data.readUInt32LE(40), data.length - 44);
  let peak = 0;
  for (let i = 44; i < data.length; i += 2) peak = Math.max(peak, Math.abs(data.readInt16LE(i)));
  assert.ok(peak > 10000 && peak < 32000);
  const digest = (b) => createHash('sha256').update(b).digest('hex');
  assert.equal(digest(data), digest(Buffer.from(wav(renderSong(score(song.strokes), song.scale, song.bpm)))));
});
test('changing tempo preserves phase and cancels queued strikes', () => {
  const p = new Player();
  p.audio = { currentTime: 2.5 };
  p.active = true;
  p.start = 0.3;
  p.epoch = 1.5;
  p.period = 10;
  let stopped = 0;
  p.pending.set({ stop: () => stopped++ }, 3);
  p.setSong([], 'sun', 120);
  assert.equal(p.position, 0.4);
  assert.equal(stopped, 1);
  assert.equal(p.period, 8);
  p.audio.currentTime += 0.8;
  assert.equal(p.position, 0.5);
});
test('the audio lookahead does not double-strike after a loop or burst on a stalled tab', () => {
  const p = new Player();
  p.audio = { currentTime: 0 };
  p.active = true;
  const hits = [];
  p.strike = (pin, at) => hits.push([pin.step, at]);
  const pins = score(preset(0).strokes);
  p.setSong(pins, 'sun', 96);
  for (let i = 1; i <= 990; i++) {
    p.audio.currentTime = i * 0.02;
    p.schedule();
  }
  assert.deepEqual(
    hits.map((v) => v[0]),
    [...pins, ...pins].map((p) => p.step)
  );
  const count = hits.length;
  p.audio.currentTime = 37.123;
  p.schedule();
  assert.ok(hits.slice(count).every((v) => v[1] >= 37.098));
});
test('paper transients are procedural and a fold is shorter than an opening', () => {
  const tap = rustle(),
    opened = rustle(true);
  assert.ok(tap.length < opened.length);
  assert.ok(opened.every((x) => Number.isFinite(x) && Math.abs(x) < 0.34));
  assert.deepEqual(tap, rustle(false));
});
test('hand cranking keeps strikes alive within the same audio quantum and winds back silently', () => {
  const player = new Player();
  player.audio = { currentTime: 3.25 };
  player.setSong(
    [
      { phase: 0.01, tine: 2 },
      { phase: 0.03, tine: 4 },
      { phase: 0.03, tine: 7 },
    ],
    'sun',
    84
  );
  const contacts = [],
    sounds = [];
  player.strike = (pin, at = player.now) => {
    const hit = {
      tine: pin.tine,
      stop() {
        this.canceled = true;
      },
    };
    player.pending.set(hit, at);
    sounds.push(hit);
  };
  player.wind(0.02, (pin) => contacts.push(pin.tine));
  player.wind(0.02, (pin) => contacts.push(pin.tine));
  player.wind(-0.04, (pin) => contacts.push(pin.tine));
  assert.deepEqual(contacts, [2, 4, 7]);
  assert.deepEqual(
    sounds.filter((s) => !s.canceled).map((s) => s.tine),
    contacts
  );
  assert.equal(player.position, 0);
  player.loop = false;
  player.wind(-1);
  assert.equal(player.position, 0);
  player.wind(1.5);
  assert.equal(player.position, 1);
  assert.equal(sounds.length, 6);
});

test('the output stage leaves quiet sounds linear and rolls loud chords off symmetrically', () => {
  const curve = outputCurve();
  const mid = (curve.length - 1) / 2;
  assert.equal(curve[mid], 0);
  for (let i = 1; i <= mid; i++) {
    const x = (4 * i) / mid;
    const y = curve[mid + i];
    if (x < 0.63) assert.equal(y, x);
    assert.ok(y >= curve[mid + i - 1] && y <= Math.min(0.9, x));
    assert.equal(-y, curve[mid - i]);
  }
  assert.ok(curve.at(-1) > 0.89);
});

test('unlock connects one oversampled stereo safety stage after compression and before output', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'AudioContext', previous);
    else delete globalThis.AudioContext;
  });
  const nodes = [];
  function node(type, props = {}) {
    const instance = {
      type,
      ...props,
      connect(dest) {
        this.next = dest;
        return dest;
      },
    };
    nodes.push(instance);
    return instance;
  }
  globalThis.AudioContext = class {
    destination = node('speaker');
    createGain() {
      return node('gain', { gain: {} });
    }
    createDynamicsCompressor() {
      return node('compressor', { threshold: {}, ratio: {}, attack: {}, release: {} });
    }
    createWaveShaper() {
      return node('peaks');
    }
  };
  const p = new Player();
  p.unlock();
  p.unlock();
  assert.equal(nodes.length, 5);
  const trim = p.out.next.next;
  assert.equal(p.out.next.type, 'compressor');
  assert.equal(trim.gain.value, 0.25);
  assert.equal(trim.next.oversample, '2x');
  assert.deepEqual(trim.next.curve, outputCurve());
  assert.equal(trim.next.next, p.audio.destination);
});
