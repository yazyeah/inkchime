/**
 * Optional integration check. Uses Poppler and FFmpeg from PATH.
 * All processing is local. The PDF and JPEG are public example inputs.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { scanStrip, checkCode } from '../src/reader.mjs';
import { arrange } from '../src/score.mjs';
import { decode, encode } from '../src/postcard.mjs';
import { renderSong, wav } from '../src/sound.mjs';

const file = (name) => fileURLToPath(new URL('../examples/' + name, import.meta.url));
const digest = (data) => createHash('sha256').update(data).digest('hex');
const compare = (notes) => notes.map(({ step, tine, strength }) => [step, tine, strength]);
const audio = (pins, bpm) => Buffer.from(wav(renderSong(pins, 'sun', bpm)));
const song = decode(encode(JSON.parse(readFileSync(file('duet.json'), 'utf8'))));
const expected = arrange(song);
const original = audio(expected, song.bpm);
const run = (exe, args, input) =>
  execFileSync(exe, args, { input, maxBuffer: 72 * 1024 * 1024, windowsHide: true });
const buffers = [
  ['Inkchime-strip.pdf', run('pdftoppm', ['-singlefile', '-r', '216', '-png', file('Inkchime-strip.pdf')])],
  ['angled-strip.jpg', readFileSync(file('angled-strip.jpg'))],
];
const readback = [];
for (const [name, bytes] of buffers) {
  const meta = run(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'json', 'pipe:0'],
    bytes
  );
  const { width, height } = JSON.parse(meta).streams[0];
  const factor = Math.min(1, 2240 / Math.max(width, height));
  const w = Math.round(width * factor),
    h = Math.round(height * factor);
  const rgba = run(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-i',
      'pipe:0',
      '-vf',
      'scale=' + w + ':' + h,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      'pipe:1',
    ],
    bytes
  );
  const result = scanStrip(rgba, w, h);
  assert.ok(result, name + ' did not scan');
  assert.equal(result.bpm, song.bpm);
  assert.equal(result.steps, song.steps);
  assert.deepEqual(compare(result.pins), compare(expected));
  const copy = audio(result.pins, result.bpm);
  assert.ok(copy.equals(original), name + ' audio mismatch');
  readback.push({
    file: name,
    inputSHA256: digest(readFileSync(file(name))),
    originalSize: [width, height],
    analysisSize: [w, h],
    bpm: result.bpm,
    notes: result.pins.length,
    steps: result.steps,
    checkCode: checkCode(result.pins, result.bpm),
    wavSHA256: digest(copy),
    byteMatch: true,
  });
}
const report = {
  test: 'Digital paper round trip',
  original: expected.filter((p) => p.original).length,
  reply: expected.filter((p) => !p.original).length,
  wavSHA256: digest(original),
  readback,
};
console.log(JSON.stringify(report, null, 2));
