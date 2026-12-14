import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { preset } from '../src/sketches.mjs';
import { encode, decode, replyTo, validSong, MAX_POINTS, MAX_STROKES } from '../src/postcard.mjs';
import { esc } from '../src/ui.mjs';
import { score, arrange } from '../src/score.mjs';
import { projection, punch, checkCode, decodeGrid, scanStrip, FIDUCIALS, STRIP } from '../src/reader.mjs';
import { paperSheet } from '../src/strip.mjs';
import { renderSong, wav } from '../src/sound.mjs';

test('Unicode, quotation marks and emoji survive an offline gift', () => {
  const song = {
    ...preset(3, 'zh'),
    title: '云海 🎵',
    to: '阿宁 & Jess',
    from: 'M.',
    message: '“往山那边看”\n<hello>',
  };
  const code = encode(song);
  assert.match(code, /^v1\.[\w-]+$/);
  assert.deepEqual(decode(code), song);
  assert.equal(esc('"<img>&'), '&quot;&lt;img&gt;&amp;');
  assert.ok(
    !paperSheet({ ...song, title: '</h1><script>' }, score(song.strokes), 'en').includes('<script>')
  );
});
test('a reply reverses the address, protects the first sketch, and omits earlier words', () => {
  const original = { ...preset(0), message: 'Private to the recipient', to: 'Sam', from: 'June' };
  const next = replyTo(original);
  assert.equal(next.to, 'June');
  assert.equal(next.from, 'Sam');
  assert.equal(next.message, '');
  next.strokes = preset(2).strokes;
  const data = encode(next);
  assert.match(data, /^v2\./);
  const read = decode(data);
  assert.deepEqual(read, next);
  assert.doesNotMatch(JSON.stringify(read), /Private to/);
  assert.throws(() => replyTo(read));
});
test('invalid codes, versions and out-of-range drawings fail closed', () => {
  const base = preset(0);
  for (const change of [
    { bpm: 44 },
    { bpm: 137 },
    { bpm: 103.5 },
    { title: '  ' },
    { message: 'i'.repeat(241) },
    { strokes: [[[1025, 544]]] },
    { strokes: [[[3, 4.5]]] },
    { strokes: [[]] },
    { strokes: Array(MAX_STROKES + 1).fill([[10, 100]]) },
    { scale: '__proto__' },
    { finish: 'constructor' },
    { duet: { strokes: base.strokes, finish: base.finish } },
  ])
    assert.equal(validSong({ ...base, ...change }), false);
  for (const value of [
    '',
    null,
    4,
    './',
    'v1.',
    'v1.++',
    'v3.AAAA',
    'v1.' + 'a'.repeat(17001),
    encode(base).replace('v1.', 'v2.'),
    encode(base).slice(0, -1),
  ])
    assert.equal(decode(value), null);
  const src = atob(encode(base).slice(3).replaceAll('-', '+').replaceAll('_', '/'));
  const corrupted = src.slice(0, -1) + '\xff';
  assert.equal(
    decode('v1.' + btoa(corrupted).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')),
    null
  );
});
test('both maximum-size drawing layers fit through the bounded decoder', () => {
  const line = Array(MAX_POINTS).fill([1024, 544]);
  const next = replyTo({ ...preset(0), strokes: [line] });
  next.strokes = [line];
  next.message = '湖'.repeat(240);
  assert.deepEqual(decode(encode(next)), next);
});

function sampler(pins, bpm) {
  const bits = checkCode(pins, bpm);
  const marks = new Set(pins.map((p) => punch(p).join(',')));
  Array.from(bits, (flag, i) => {
    if (flag === '1') marks.add([STRIP.start + i * STRIP.spacing, 2.2].join(','));
  });
  return (x, y) => marks.has([x, y].join(','));
}
const keys = (pins) => pins.map(({ step, tine, strength }) => [step, tine, strength]);
test('all four sketches and a two-layer strip restore the exact note times and accents', () => {
  const examples = [0, 1, 2, 3].map((i) => preset(i));
  examples.push({ ...replyTo(examples[0]), strokes: examples[1].strokes });
  for (const example of examples) {
    const pins = arrange(example);
    const restored = decodeGrid(sampler(pins, example.bpm));
    assert.equal(restored.bpm, example.bpm);
    assert.deepEqual(keys(restored.pins), keys(pins));
  }
});
test('a hole can move without changing the count, but the checksum rejects it', () => {
  const dots = [[[48, 544]], [[272, 244]]];
  const pins = score(dots),
    tap = sampler(pins, 82);
  const [x0, y0] = punch(pins[0]);
  assert.equal(
    decodeGrid((x, y) => (x === x0 && (y === y0 || y === y0 - 2) ? !tap(x, y) : tap(x, y))),
    null
  );
  assert.equal(
    decodeGrid((x, y) => (x === 150 && y === 2.2 ? !tap(x, y) : tap(x, y))),
    null
  );
  assert.equal(
    decodeGrid(() => false),
    null
  );
});
test('projective correction maps all four registration targets', () => {
  const corners = [
    [70, 49],
    [936, 130],
    [916, 349],
    [60, 220],
  ];
  const transform = projection(corners);
  FIDUCIALS.forEach(([x, y], i) => {
    const p = transform(x, y);
    assert.ok(Math.hypot(p[0] - corners[i][0], p[1] - corners[i][1]) < 1e-7);
  });
  assert.throws(
    () =>
      projection([
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
      ]),
    RangeError
  );
});

// Actual pixel analysis, including local thresholding and target detection.
// A left-to-right light fall-off challenges a single global threshold.
function photographed(pins, bpm) {
  const k = 6,
    w = STRIP.width * k,
    h = STRIP.height * k;
  const bytes = new Uint8ClampedArray(w * h * 4).fill(255);
  const marks = pins.map(punch);
  Array.from(checkCode(pins, bpm), (v, i) => {
    if (v === '1') marks.push([26 + 4 * i, 2.2]);
  });
  const disk = (x, y, r, alpha) => {
    for (let u = Math.floor((x - r) * k); u <= (x + r) * k; u++) {
      for (let v = Math.floor((y - r) * k); v <= (y + r) * k; v++) {
        if (Math.hypot(u / k - x, v / k - y) > r) continue;
        const p = 4 * (v * w + u);
        bytes[p] = bytes[p + 1] = bytes[p + 2] = alpha;
      }
    }
  };
  for (const [x, y] of FIDUCIALS) {
    disk(x, y, 2.69, 23);
    disk(x, y, 1.72, 250);
    disk(x, y, 0.92, 20);
  }
  for (const [x, y] of marks) disk(x, y, 0.91, 12);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      for (let i = 0; i < 3; i++) bytes[4 * (y * w + x) + i] *= 0.51 + (0.47 * x) / w;
    }
  return { bytes, w, h };
}
test('the entire optical round trip yields bit-identical stereo audio', () => {
  const duet = { ...replyTo(preset(0)), strokes: preset(2).strokes };
  const pins = arrange(duet);
  const { bytes, w, h } = photographed(pins, duet.bpm);
  const result = scanStrip(bytes, w, h);
  assert.ok(result);
  assert.deepEqual(keys(result.pins), keys(pins));
  const heard = (notes, bpm) => Buffer.from(wav(renderSong(notes, 'sun', bpm)));
  assert.equal(Buffer.compare(heard(result.pins, result.bpm), heard(pins, duet.bpm)), 0);
  assert.equal(scanStrip(new Uint8ClampedArray(bytes.length), w, h), null);
  assert.equal(scanStrip(bytes, 10, 10), null);
});
test('the local celestial catalog includes the measured faint field and bright samples', () => {
  const bytes = readFileSync(new URL('../src/galaxy.bin', import.meta.url));
  const peaks = (bytes.length - 1056 * 368 - 3168 * 180) / 4;
  assert.equal(peaks, 23321);
  assert.ok(bytes[184 * 1056 + 826] > 0);
});
