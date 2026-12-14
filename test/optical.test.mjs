import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arrange } from '../src/score.mjs';
import { checkCode, scanStrip } from '../src/reader.mjs';
import { encode, decode } from '../src/postcard.mjs';

// Original, already-mailed 32-step links remain playable after the film changed.
const sample = decode(
  'v2.WyJBbHBpbmUgRWNobyIsODQsInN1biIsImlyaXMiLCJKdW5lIiwiU2FtIiwiWW91IHJlbWVtYmVyZWQgdGhlIG1vdW50YWlucy4gSSByZW1lbWJlcmVkIHRoZSByaXZlci4gTm93IEkgY2FuIGhlYXIgYm90aC4iLCJwb3BweSIsMV0AD1gqHEgKRsgJWEgJZTAJeaAIljgIvQgIx9AH2aAH5jgH8TAH-QAHCEEHE1EHGpkHLLkHOQEIUUkIZjkIcGEIgGEIkjEIqbkHtpkHyyEH2pkG8mkG_yEGDhoGHtoFJpIFOHIFReoEUtIEXGoEaZIEc4oEg8IEmoIFrXoFt8IFweIF1pIG5toG89oGBTsHLEsHOwsHRgsHYrsGbeMGhHsHkZMHm8sHpssHujMI8ZMIMwgsY8ALtgAL2dAK8sgKQCkLXDELdhkLvoEK4GEKGYIKeSoLn0oLxDILD8sKPNMKfjsLzPsLGIIq3DEL03EL1aEL6ukLMmoMTsIMWyINVWINOLoNFPoN0FEOb_kORnkPNekPWWosjcIMowoNrloNsIoNrsINpwIOlGoOedIOLqoPqQAkvwAE1GAE5egD8sgD_8gDCLkiGsECJRkDM5kCRIEC'
);
const classicLetter = decode(
  'v1.WyJBbHBpbmUgRWNobyIsODQsInN1biIsInBvcHB5IiwiU2FtIiwiSnVuZSIsIlJlbWVtYmVyIGhvdyBxdWlldCBpdCB3YXMgdXAgdGhlcmU_Il0AD1gqHEgKRsgJWEgJZTAJeaAIljgIvQgIx9AH2aAH5jgH8TAH-QAHCEEHE1EHGpkHLLkHOQEIUUkIZjkIcGEIgGEIkjEIqbkHtpkHyyEH2pkG8mkG_yEGDhoGHtoFJpIFOHIFReoEUtIEXGoEaZIEc4oEg8IEmoIFrXoFt8IFweIF1pIG5toG89oGBTsHLEsHOwsHRgsHYrsGbeMGhHsHkZMHm8sHpssHujMI8ZMI'
);
const film = JSON.parse(readFileSync(new URL('../examples/duet.json', import.meta.url)));
const pins = arrange(sample);
const cells = pins.map(({ step, tine }) => [step, tine]);

// A synthetic camera uses known physical dimensions and an independent
// inverse perspective transform. One side of the page is in deep shade.
// Do not call the production projection, marker or threshold routines here.
function exposure({ rotate = false, missing = false, corrupt = false, empty = false, fine = false } = {}) {
  const notes = fine ? arrange(film) : pins;
  const cells = notes.map(({ step, tine }) => [step, tine]);
  const expected = checkCode(notes, sample.bpm);
  const stepSize = fine ? 2 : 4;
  const width = 1070,
    height = 356;
  const pixels = new Uint8ClampedArray(4 * width * height);
  const occupied = new Set(cells.map(([beat, tooth]) => beat * 15 + tooth));
  let noise = 1357;
  if (corrupt) {
    occupied.delete(cells[0][0] * 15 + cells[0][1]);
    occupied.add(cells[0][0] * 15 + ((cells[0][1] + 6) % 15));
  }
  for (let v = 0; v < height; v++)
    for (let u = 0; u < width; u++) {
      const k = 1 + 0.00009 * (u - 500) - 0.00015 * (v - 178);
      const x = 88 + (0.184 * (u - 535) + 0.013 * (v - 178)) / k;
      const y = 20.5 + (0.192 * (v - 178) - 0.009 * (u - 535)) / k;
      let shade = 0.93;
      if (!empty && x >= 0 && y >= 0 && x <= 176 && y <= 41) {
        const r = Math.hypot(Math.min(x, 176 - x) - 5, Math.min(y, 41 - y) - 5);
        if ((r <= 0.92 || (r >= 1.72 && r <= 2.69)) && !(missing && x < 10 && y < 10)) shade = 0.078;
        const beat = Math.round((x - 26) / stepSize),
          tooth = Math.round((34.5 - y) / 2);
        const dx = x - 26 - beat * stepSize,
          dy = y - 34.5 + tooth * 2;
        const header = Math.round((x - 26) / 4);
        if (Math.abs(y - 2.2) < 0.74 && Math.abs(x - 26 - 4 * header) < 0.74 && expected[header] === '1')
          shade = 0.1;
        if (beat >= 0 && beat < (fine ? 64 : 32)) {
          if (tooth >= 0 && tooth < 15) {
            if (Math.min(Math.abs(dx), Math.abs(dy)) < 0.057) shade = 0.71;
            const d = Math.hypot(dx, dy);
            if (d > 0.15 && d < 0.95 && occupied.has(15 * beat + tooth)) shade = 0.12;
          }
        }
      }
      noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
      const light = shade * (135 + (110 * u) / width) + (noise >> 24) / 16;
      const i = 4 * (rotate ? u * height + height - 1 - v : v * width + u);
      pixels[i] = light;
      pixels[i + 1] = light * 0.95;
      pixels[i + 2] = light * 0.87;
      pixels[i + 3] = 255;
    }
  return scanStrip(pixels, rotate ? height : width, rotate ? width : height);
}
test('the current film letters preserve 19 + 33 notes across sharing, printing and replay', () => {
  const first = JSON.parse(readFileSync(new URL('../examples/letter.json', import.meta.url)));
  const both = decode(encode(film));
  assert.equal(both.steps, 64);
  assert.equal(first.strokes[0].length, 129);
  assert.deepEqual(both.duet.strokes, first.strokes);
  assert.deepEqual(both, film);
  assert.equal(both.bpm, 84);
  const original = arrange(first);
  assert.equal(original.length, 19);
  const restored = arrange(both);
  assert.equal(restored.length, 52);
  // Simultaneous strikes rebalance their shared accent. All of the original
  // positions and pitches, including the first drawing's anchors, must stay.
  const contact = ({ step, tine, phase, x, y }) => [step, tine, phase, x, y];
  assert.deepEqual(restored.filter((p) => p.original).map(contact), original.map(contact));
  assert.deepEqual(arrange(decode(encode(both))), restored);
  assert.equal(checkCode(restored, both.bpm), '01010100001101001111010001000011');
});
test('the first two example letters retain both voice identities through their offline codes', () => {
  const first = classicLetter;
  const both = decode(encode(sample));
  assert.deepEqual(both.duet.strokes, first.strokes);
  assert.equal(encode(both), encode(sample));
  assert.equal(pins.filter((p) => p.original).length, 13);
  assert.equal(pins.filter((p) => !p.original).length, 22);
  assert.equal(sample.bpm, 84);
});
test('fine strips resolve 960 cells under perspective, noise, shading and rotation', () => {
  const expected = arrange(film).map((p) => [p.step, p.tine]);
  for (const rotate of [false, true]) {
    const read = exposure({ fine: true, rotate });
    assert.equal(read?.steps, 64);
    assert.deepEqual(
      read.pins.map((p) => [p.step, p.tine]),
      expected
    );
    assert.equal(exposure({ fine: true, rotate, corrupt: true }), null);
  }
});
test('noisy and shaded perspective captures scan in landscape and portrait', () => {
  for (const rotate of [false, true]) {
    const result = exposure({ rotate });
    assert.ok(result);
    assert.equal(result.bpm, sample.bpm);
    assert.deepEqual(
      result.pins.map(({ step, tine }) => [step, tine]),
      cells
    );
    assert.deepEqual(
      result.pins.map((p) => p.strength),
      pins.map((p) => p.strength)
    );
  }
});
test('a missing corner, a displaced dot or a blank photo cannot silently load a melody', () => {
  assert.equal(exposure({ missing: true }), null);
  assert.equal(exposure({ corrupt: true }), null);
  assert.equal(exposure({ empty: true }), null);
});
