import test from 'node:test';
import assert from 'node:assert/strict';
import {
  score,
  arrange,
  pinPhase,
  crossings,
  cycleTime,
  wrap,
  midiFor,
  noteName,
  TINES,
  WIDTH,
  HEIGHT,
  STEPS,
  simplify,
  segmentDistance,
  CRANK_RATIO,
  CONTACT,
  REST_HEIGHT,
  PIN_RADIUS,
  LIFT,
  tineLift,
} from '../src/score.mjs';
import { preset } from '../src/sketches.mjs';
import { replyTo } from '../src/postcard.mjs';
import { bendAt, advanceBend, curlPoint, letGo, pullBend } from '../src/folds.mjs';
import { contour, findHorizon } from '../src/horizon.mjs';

const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, a + ' ≠ ' + b);
const dot = (step, tine) => [[pinPhase(step) * WIDTH, Math.round(HEIGHT * (1 - tine / 14))]];
export function checkGeometry(pins) {
  const byTime = Array.from({ length: STEPS }, () => []);
  const byNote = Array.from({ length: TINES }, () => []);
  for (const pin of pins) {
    assert.ok(pin.phase > 0 && pin.phase < 1 && pin.strength > 0 && pin.strength <= 1);
    assert.equal(pin.phase, pinPhase(pin.step));
    byTime[pin.step].push(pin.tine);
    byNote[pin.tine].push(pin.step);
  }
  for (const chord of byTime) {
    assert.ok(chord.length <= 3);
    for (let i = 1; i < chord.length; i++) assert.ok(chord[i - 1] - chord[i] >= 2);
  }
  for (const steps of byNote) {
    for (let i = 1; i < steps.length; i++) assert.ok(steps[i] - steps[i - 1] >= 3);
    if (steps.length) assert.ok(steps[0] + STEPS - steps.at(-1) >= 3);
  }
}

test('a tap at either corner plays a pitched note, a blank score is silent', () => {
  assert.deepEqual(score([]), []);
  const pins = score([[[0, 0]], [[WIDTH, HEIGHT]]]);
  assert.deepEqual(
    pins.map((x) => [x.step, x.tine]),
    [
      [0, 14],
      [31, 0],
    ]
  );
  assert.equal(noteName(0, 'sun'), 'C4');
  assert.equal(noteName(14, 'sun'), 'C6');
  assert.equal(midiFor(0, 'dew'), 57);
  assert.equal(cycleTime(96), 10);
});
test('closed curves make chords and reversing a segment does not change its notes', () => {
  const square = [
    [78, 38],
    [857, 38],
    [857, 410],
    [78, 410],
    [78, 38],
  ];
  assert.deepEqual(score([square]), score([[...square].reverse()]));
  assert.equal(score([square]).filter((p) => p.step === 2).length, 2);
});
test('one column seats at most three tones, and the seam cannot retrigger a tine', () => {
  const all = score(Array.from({ length: 15 }, (_, tine) => dot(6, tine)));
  assert.deepEqual(
    all.map((p) => p.tine),
    [14, 7, 0]
  );
  assert.deepEqual(
    score([0, 1, 3, 29, 30, 31].map((i) => dot(i, 5))).map((p) => p.step),
    [0, 3, 29]
  );
});
test('the four published sketches keep their reference note counts', () => {
  for (const [i, n] of [39, 31, 34, 30].entries()) {
    const pins = score(preset(i).strokes);
    assert.equal(pins.length, n);
    checkGeometry(pins);
  }
});
test('an identical reply finds nearby, playable teeth and leaves the first layer in place', () => {
  const song = { ...preset(0), strokes: [dot(12, 7), dot(17, 9)] };
  const reply = replyTo(song);
  const pins = arrange({ ...reply, strokes: song.strokes });
  assert.equal(pins.length, 4);
  assert.deepEqual(
    pins.filter((p) => p.original).map((p) => [p.step, p.tine]),
    [
      [12, 7],
      [17, 9],
    ]
  );
  checkGeometry(pins);
});
test('random overlapping drawings preserve the original and obey circular spacing', () => {
  let seed = 86;
  const rand = (max) =>
    Math.floor(max * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32));
  const layer = () =>
    Array.from({ length: 4 }, () => Array.from({ length: 9 }, () => [rand(1025), rand(545)]));
  for (let i = 0; i < 70; i++) {
    const original = layer();
    const pins = arrange({ duet: { strokes: original }, strokes: layer() });
    checkGeometry(pins);
    const id = (p) => p.step * 15 + p.tine;
    assert.deepEqual(pins.filter((p) => p.original).map(id), score(original).map(id));
  }
});
test('half-open scheduling triggers notes just once across adjacent windows and turns', () => {
  const pins = score(preset(0).strokes);
  const expected = crossings(pins, -1, 2);
  const actual = Array.from({ length: 192 }, (_, i) =>
    crossings(pins, -1 + i / 64, -1 + (i + 1) / 64)
  ).flat();
  assert.equal(actual.length, 3 * pins.length);
  assert.deepEqual(actual, expected);
  assert.deepEqual(crossings(pins, 0.4, 0.1), []);
  assert.equal(wrap(-0.25), 0.75);
});
test('stroke reduction keeps an elbow and handles degenerate segments', () => {
  const elbow = [
    [0, 0],
    [3, 1],
    [60, 0],
    [60, 19],
    [60, 88],
  ];
  assert.deepEqual(simplify(elbow, 1.8), [
    [0, 0],
    [60, 0],
    [60, 88],
  ]);
  assert.equal(segmentDistance([3, 4], [0, 0], [0, 0]), 5);
});
test('tine release joins the lift continuously, then dissipates its motion', () => {
  assert.equal(CRANK_RATIO, 48 / 12);
  close(PIN_RADIUS * Math.sin(CONTACT) - REST_HEIGHT, LIFT);
  close(tineLift(-1e-10, -1, 4), tineLift(0, 0, 4));
  close(tineLift(-CONTACT / (2 * Math.PI), -1, 4), 0);
  assert.ok(Math.abs(tineLift(0, 0.42, 4)) < 0.001);
  assert.equal(tineLift(0, 1, 4), 0);
});
test('a corner curls into a developable arc without stretching or bending the opposite edge', () => {
  const fold = bendAt(-3, 1.95);
  assert.equal(fold.side, 0);
  pullBend(fold, -2.3, 1.55);
  advanceBend(fold, 0.2);
  const far = { x: 3.2, y: -2, z: 0 };
  assert.deepEqual(curlPoint({ ...far }, fold), far);
  const pos = (x) => curlPoint({ x, y: 1.96, z: 0 }, fold);
  assert.ok(pos(-3.1).z > 0.74);
  let sum = 0,
    prev = pos(-3.1);
  for (let i = 1; i <= 420; i++) {
    const cur = pos(-3.1 + i * 0.01);
    sum += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    prev = cur;
  }
  close(sum, 4.2, 1e-5);
});
test('a sub-frame tap rebounds at the same rate on 30, 60 and 120 Hz displays', () => {
  const runs = [30, 60, 120].map((hz) => {
    const f = bendAt(0.1, -1.9);
    assert.equal(f.side, -1);
    letGo(f);
    for (let i = 0; i < hz / 3; i++) advanceBend(f, 1 / hz);
    const sample = f.angle;
    advanceBend(f, 1.5);
    assert.ok(Math.abs(f.angle) < 0.0001);
    return sample;
  });
  close(runs[0], runs[1]);
  close(runs[0], runs[2]);
});
test('skyline fitting follows the boundary and a user anchor changes the route', () => {
  const w = 96,
    h = 64,
    rgba = new Uint8ClampedArray(w * h * 4);
  const edge = (x) => Math.round(28 + 6 * Math.sin(x / 19));
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) {
      const v = y < edge(x) ? 231 : 23;
      rgba.set([v, v, v, 255], (y * w + x) * 4);
    }
  const skyline = findHorizon(rgba, w, h);
  assert.ok(skyline.every((y, x) => Math.abs(y - edge(x)) < 2.6));
  const anchored = findHorizon(rgba, w, h, [[47, 49]]);
  assert.ok(anchored[47] > skyline[47] + 10);
  const path = contour(skyline, h);
  assert.ok(path.length >= 3 && path.length < w);
  assert.ok(score([path]).length > 0);
  assert.throws(() => findHorizon(rgba, 2, 2), RangeError);
});
