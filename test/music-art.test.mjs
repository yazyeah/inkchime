import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { score, arrange, keepInk, simplify, cycleTime, WIDTH, HEIGHT, TINES } from '../src/score.mjs';
import { preset } from '../src/sketches.mjs';
import { validSong, encode, decode, replyTo } from '../src/postcard.mjs';
import { readMidi } from '../src/midi.mjs';
import {
  analysePcm,
  brushSignal,
  makePrint,
  musicFromNotes,
  musicFromPins,
  phraseWindow,
} from '../src/melody.mjs';
import { unpackPrint, packPrint, validPrint, outline } from '../src/imprint.mjs';
import { orbitCurve, orbitAnchor } from '../src/orbit.mjs';
import { punch, checkCode, decodeGrid, STRIP } from '../src/reader.mjs';
import { stripSvg, paperSheet } from '../src/strip.mjs';

const sample = { ...preset(0), steps: 64 };
const source = musicFromPins(arrange(sample), sample.scale, sample.bpm);
const landscape = makePrint(source, 'R', 'sun');
const painting = { ...sample, strokes: [], art: landscape };
const label = (p) => [p.step, p.tine, p.phase, p.strength];
function checkFine(pins) {
  const prior = Array.from({ length: TINES }, () => []);
  for (const p of pins) {
    assert.equal(p.phase, (p.step + 0.5) / 64);
    prior[p.tine].push(p.step);
    const together = pins.filter((o) => o.step === p.step);
    assert.ok(together.length <= 3);
    assert.ok(together.every((o) => o === p || Math.abs(p.tine - o.tine) >= 2));
  }
  for (const steps of prior) {
    for (let i = 1; i < steps.length; i++) assert.ok(steps[i] - steps[i - 1] >= 4);
    if (steps.length) assert.ok(steps[0] + 64 - steps.at(-1) >= 4);
  }
}
test('fine grid adds notes to all four ink sketches and keeps the same revolution time', () => {
  for (const [i, counts] of [
    [39, 56],
    [31, 42],
    [34, 58],
    [30, 45],
  ].entries()) {
    const song = preset(i),
      before = arrange(song),
      after = arrange({ ...song, steps: 64 });
    assert.deepEqual([before.length, after.length], counts);
    assert.equal(cycleTime(song.bpm), 960 / song.bpm);
    checkFine(after);
    const code = encode({ ...song, steps: 64 });
    assert.match(code, /^v3\./);
    assert.deepEqual(decode(code), { ...song, steps: 64 });
    assert.deepEqual(arrange(decode(encode(song))), before);
  }
});
test('a vertical pen gesture has a high, middle and low contact on the finer cylinder', () => {
  const stroke = [
    [
      [230, 0],
      [230, HEIGHT],
    ],
  ];
  assert.equal(score(stroke).length, 1);
  assert.deepEqual(
    score(stroke, 64).map((p) => p.tine),
    [14, 7, 0]
  );
  assert.equal(score([[[WIDTH, 0]]], 64)[0].step, 63);
  assert.throws(() => score([], 12), RangeError);
});
test('retain actual pen samples on smooth runs, preserve endpoints, bound large drawings', () => {
  const wave = Array.from({ length: 500 }, (_, n) => [n * 2, Math.round(244 + 90 * Math.sin(n / 32))]);
  const fine = keepInk(wave, 1500);
  assert.ok(fine.length >= 3 * simplify(wave).length);
  assert.ok(fine.every((p) => wave.includes(p)));
  assert.deepEqual([fine[0], fine.at(-1)], [wave[0], wave.at(-1)]);
  assert.ok(keepInk(wave, 50).length <= 50);
  assert.equal(keepInk(wave, 0).length, 0);
});
test('the drawing layer carries only a bounded musical description and regenerates across styles', () => {
  assert.ok(landscape.length > 193 && landscape.length <= 450);
  assert.equal(landscape[193], '.');
  assert.deepEqual(arrange(painting).map(label), arrange(sample).map(label));
  for (const style of ['R', 'T', 'G', 'O']) {
    const art = makePrint(source, style, sample.scale);
    assert.ok(validPrint(art));
    assert.equal(art.slice(1), landscape.slice(1));
    assert.equal(packPrint(style, unpackPrint(art)), art);
    assert.deepEqual(arrange({ ...painting, art }).map(label), arrange(painting).map(label));
    assert.equal(outline(art)[0].length, style === 'O' ? 1025 : 64);
    assert.deepEqual(decode(encode({ ...painting, art })), { ...painting, art });
  }
  assert.ok(!validSong({ ...painting, steps: 65 }));
  for (const art of [
    '',
    'R',
    'R' + 'A'.repeat(192),
    'T' + '_'.repeat(192),
    'X' + landscape.slice(1),
    landscape + '?',
  ])
    assert.ok(!validSong({ ...painting, art }));
});
test('the orbital pen, the sky, and every playable chord share the same anchors after mailing', () => {
  for (let i = 0; i < 4; i++) {
    const music = { ...preset(i), steps: 64 };
    const pins = arrange(music);
    const art = makePrint(musicFromPins(pins, music.scale, music.bpm), 'O', music.scale);
    const sketch = { ...music, strokes: [], art };
    const delivered = decode(encode(sketch));
    const cells = unpackPrint(delivered.art);
    const pen = orbitCurve(cells);
    const [sky] = outline(art);
    assert.deepEqual(sky, outline(delivered.art)[0]);
    for (let j = 0; j <= 1024; j++) {
      const [x, y] = pen(j / 1024);
      assert.ok(x >= 0 && y >= 0 && x <= WIDTH && y <= HEIGHT);
      assert.deepEqual([x, y], sky[j]);
    }
    const key = ({ step, tine }) => step * TINES + tine;
    const restored = arrange(delivered);
    assert.deepEqual(restored.map(key).sort(), pins.map(key).sort());
    for (const p of restored) {
      const cell = cells[p.step];
      assert.deepEqual([cell.x, cell.y], sky[p.step * 16 + 8]);
      assert.deepEqual([p.x, p.y], orbitAnchor(cell, p.tine));
      assert.ok(p.x >= 0 && p.x <= WIDTH && p.y >= 0 && p.y <= HEIGHT);
    }
  }
});
test('new strokes, reply and scan preserve every original music contact', () => {
  const more = { ...painting, strokes: preset(2).strokes };
  const morePins = arrange(more);
  const first = arrange(painting);
  const key = (p) => p.step * 15 + p.tine;
  assert.ok(first.every((p) => morePins.some((q) => key(p) === key(q))));
  const duet = { ...replyTo(more), strokes: preset(1).strokes };
  const read = decode(encode(duet));
  assert.deepEqual(read, duet);
  const keys = arrange(read);
  checkFine(keys);
  assert.deepEqual(keys.filter((p) => p.original).map(key), morePins.map(key));
  assert.ok(arrange({ ...replyTo(painting), strokes: [[[332, 433]]] }).length >= first.length);
  assert.deepEqual(decode(encode(replyTo(painting))), replyTo(painting));
  for (const song of [painting, more, duet, sample]) {
    const pins = arrange(song),
      bits = checkCode(pins, song.bpm),
      dots = new Set(pins.map((p) => punch(p).join(',')));
    for (let i = 0; i < 32; i++)
      if (bits[i] === '1') dots.add([STRIP.start + i * STRIP.spacing, 2.2].join(','));
    const restore = decodeGrid((x, y) => dots.has([x, y].join(',')));
    assert.equal(restore.steps, 64);
    assert.deepEqual(restore.pins.map(label), pins.map(label));
    assert.deepEqual(
      arrange({ ...song, duet: undefined, art: undefined, strokes: restore.strokes }).map(label),
      pins.map(label)
    );
    assert.ok(paperSheet(song, pins, 'en').includes('2 mm per step'));
    assert.equal((stripSvg(pins, song.bpm).match(/ 5V36/g) || []).length, 64);
  }
});
test('high-density overlapping strokes retain circular pitch clearance across both layers', () => {
  let seed = 185;
  const random = (n) => Math.floor(n * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32));
  for (let i = 0; i < 16; i++) {
    const strokes = Array.from({ length: 11 }, () =>
      Array.from({ length: 8 }, () => [random(WIDTH), random(HEIGHT)])
    );
    checkFine(arrange({ ...replyTo({ ...painting, strokes }), strokes }));
  }
});
function tone(midi, rate = 16000, seconds = 1) {
  const hz = 440 * 2 ** ((midi - 69) / 12);
  return Float32Array.from(
    { length: seconds * rate },
    (_, n) => 0.4 * Math.sin((2 * Math.PI * hz * n) / rate) + 0.14 * Math.sin((4 * Math.PI * hz * n) / rate)
  );
}
test('recorded frequencies map to real pitches, including a change across an octave', async () => {
  const rate = 16000,
    pcm = new Float32Array(rate * 3);
  pcm.set(tone(60), 0);
  pcm.set(tone(72), 2 * rate);
  const model = await analysePcm(pcm, rate);
  for (const [t, n] of [
    [0.4, 60],
    [2.5, 72],
  ]) {
    const point = model.frames.find((f) => f.time >= t);
    assert.ok(Math.abs(point.pitch - n) < 0.25, [point.pitch, n]);
  }
  const art = unpackPrint(makePrint(model, 'G', 'sun'));
  assert.equal(art[5].tine, 0);
  assert.equal(art[56].tine, 7);
  assert.ok(!art.slice(25, 38).some((p) => p.on));
});
test('silence is rejected rather than manufacturing notes', async () => {
  await assert.rejects(() => analysePcm(new Float32Array(16000), 16000), /silent/);
  await assert.rejects(() => analysePcm(new Float32Array(1), 16000), /short/);
  assert.throws(() => makePrint(source, 'T', 'sun', 0, 0.001), /silent/);
});
test('different melodies change the print, and a passage can select the active section', () => {
  const data = musicFromNotes(
    Array.from({ length: 21 }, (_, i) => ({ time: 21 + i * 0.4, midi: 64 + (i % 6), velocity: 0.8 })),
    60,
    96
  );
  const { from, span } = phraseWindow(data);
  assert.equal(span, 10);
  assert.ok(from >= 18 && from < 22);
  assert.notEqual(makePrint(data, 'R', 'sun', from, from + span), landscape);
});
const midiBytes = (hex, header = '000000010060') => {
  const events = Buffer.from(hex.replaceAll(' ', ''), 'hex'),
    headerBytes = Buffer.from('4d54686400000006' + header + '4d54726b', 'hex');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(events.length);
  return Buffer.concat([headerBytes, length, events]);
};
test('MIDI tempo changes and running status keep event times intact', () => {
  const data = midiBytes(
    '00ff510307a120 00903c64 603c00 00ff51030f4240 00904060 604000 00904362 60804300 00ff2f00'
  );
  const result = readMidi(data);
  assert.deepEqual(
    result.events.map((p) => [p.midi, p.time, p.length]),
    [
      [60, 0, 0.5],
      [64, 0.5, 1],
      [67, 1.5, 1],
    ]
  );
  assert.equal(result.duration, 2.5);
  assert.equal(result.bpm, 120);
});
test('invalid MIDI bytes and missing note events never open a blank print', () => {
  for (const bytes of [
    new Uint8Array(),
    midiBytes('00ff2f00'),
    midiBytes('00904a'),
    midiBytes('00904160fffffffeff'),
    midiBytes('00904160', '000200010060'),
  ])
    assert.throws(() => readMidi(bytes), /midi|silent/);
});
test('painting a sketch retains every pin, chord, phase and accent, including old 32-step scores', () => {
  for (const steps of [32, 64])
    for (const scale of ['sun', 'dew', 'sea', 'haze'])
      for (let i = 0; i < 4; i++) {
        const seed = { ...preset(i), scale, ...(steps === 64 ? { steps } : {}) };
        const pins = arrange(seed);
        const art = makePrint(musicFromPins(pins, scale, seed.bpm), 'T', scale);
        const printed = { ...seed, strokes: [], art };
        assert.ok(validPrint(art));
        assert.deepEqual(arrange(decode(encode(printed))).map(label), pins.map(label));
      }
});
test('MIDI chords survive, unrelated notes in one time bucket are not stacked', () => {
  const events = [60, 64, 67].map((midi) => ({ time: 0, midi, length: 1, velocity: 1 }));
  events.push(
    { time: 0.5, midi: 69, length: 0.4, velocity: 0.6 },
    { time: 1.1, midi: 72, length: 0.5, velocity: 0.88 }
  );
  const code = makePrint(musicFromNotes(events, 80, 85), 'R', 'sun');
  const cells = unpackPrint(code);
  assert.deepEqual(cells[0].harmony, [0, 2]);
  assert.equal(cells[0].tine, 4);
  assert.deepEqual(
    arrange({ ...painting, art: code }).map((p) => p.tine),
    [4, 2, 0]
  );
  assert.equal(packPrint('R', cells), code);
  const lead = code.slice(0, 193);
  for (const suffix of ['.', '.A', '.ABAC', '.AAAA', '.AP', '.ACAE', '.BA', '.AACABA', '.AAACAF'])
    assert.ok(!validPrint(lead + suffix), suffix);
});
test('a simultaneous three-note chord in a type 1 MIDI file uses the tempo map track', () => {
  const chunk = (hex) => {
    const events = Buffer.from(hex.replaceAll(' ', ''), 'hex');
    const size = Buffer.alloc(4);
    size.writeUInt32BE(events.length);
    return Buffer.concat([Buffer.from('MTrk'), size, events]);
  };
  const midi = readMidi(
    Buffer.concat([
      Buffer.from('4d54686400000006000100030060', 'hex'),
      chunk('00ff51030a2c2b 00ff2f00'),
      chunk('00903c7f 0090407f 60803c00 00804000 00ff2f00'),
      chunk('0091437f 60814300 00ff2f00'),
    ])
  );
  assert.equal(midi.bpm, 90);
  assert.deepEqual(
    midi.events.map((n) => n.midi),
    [67, 64, 60]
  );
  assert.ok(midi.events.every((n) => n.time === 0 && Math.abs(n.length - 2 / 3) < 0.00001));
});
test('the brush follows real attacks in long recordings, even within one printed column', () => {
  const signal = brushSignal(
    [
      { time: 1.5, energy: 0.91, pulse: 0.84 },
      { time: 2.22, energy: 0.67, pulse: 0.77 },
    ],
    180
  );
  assert.equal(signal(0).pressure, 0);
  assert.ok(signal(1.5 / 180).pressure > 0.9);
  assert.ok(signal(1.8 / 180).pressure < 0.06);
  assert.ok(signal(2.22 / 180).impulse > 0.7);
  assert.ok(signal(1).pressure < 0.00001);
  assert.equal(signal(0.42).seconds, 180 * 0.42);
});

test('the bundled Trailhead score fits a single 84 bpm cylinder after chord clearance', () => {
  const b = readFileSync(new URL('../examples/Trailhead.mid', import.meta.url));
  const { events, duration, bpm } = readMidi(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  assert.equal(events.length, 38);
  assert.equal(bpm, 84);
  assert.ok(Math.abs(duration - cycleTime(bpm)) < 0.001);
  const art = makePrint(musicFromNotes(events, duration, bpm), 'O', 'sun');
  const pins = arrange({ ...painting, scale: 'sun', bpm, art });
  assert.equal(pins.length, 34);
  checkFine(pins);
});

test('the film recording becomes the same playable 25 pins in all four prints and in the mailed card', async () => {
  const b = readFileSync(new URL('../examples/Trailhead.wav', import.meta.url));
  assert.equal(b.toString('ascii', 0, 4), 'RIFF');
  assert.equal(b.readUInt32LE(24), 48000);
  assert.equal(b.readUInt16LE(22), 2);
  assert.equal(b.readUInt16LE(34), 16);
  assert.equal(b.toString('ascii', 36, 40), 'data');
  const pcm = Float32Array.from({ length: Math.floor((b.length - 44) / 12) }, (_, i) =>
    (0.65 * b.readInt16LE(44 + i * 12) + 0.35 * b.readInt16LE(46 + i * 12)) / 32768
  );
  const model = await analysePcm(pcm, 16000);
  let first;
  for (const style of ['R', 'T', 'G', 'O']) {
    const art = makePrint(model, style, 'sun');
    const card = { ...painting, scale: 'sun', bpm: 84, art };
    const pins = arrange(card);
    assert.equal(pins.length, 25);
    assert.equal(art.length, 193);
    checkFine(pins);
    first ??= pins.map(label);
    assert.deepEqual(pins.map(label), first);
    assert.deepEqual(arrange(decode(encode(card))).map(label), first);
  }
});
