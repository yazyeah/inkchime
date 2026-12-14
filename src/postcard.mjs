import { HEIGHT, WIDTH, FINISHES, SCALES } from './score.mjs';
import { DETAIL, validPrint } from './imprint.mjs';

export const MAX_POINTS = 1500;
export const MAX_STROKES = 200;
export const BPM_MIN = 48;
export const BPM_MAX = 136;
const MAX_HASH = 16500;
const fields = { title: 48, to: 42, from: 42, message: 240 };

export function validSong(song) {
  if (!song || typeof song !== 'object') return false;
  if (song.steps !== undefined && song.steps !== DETAIL) return false;
  if (song.art !== undefined && !validPrint(song.art)) return false;
  if (!Number.isInteger(song.bpm) || song.bpm < BPM_MIN || song.bpm > BPM_MAX) return false;
  if (typeof song.scale !== 'string' || !Object.hasOwn(SCALES, song.scale)) return false;
  if (typeof song.finish !== 'string' || !Object.hasOwn(FINISHES, song.finish)) return false;
  for (const [name, length] of Object.entries(fields)) {
    if (typeof song[name] !== 'string' || song[name].length > length) return false;
  }
  if (!song.title.trim() || !validLines(song.strokes)) return false;
  const base = song.duet;
  if (base === undefined) return true;
  return Boolean(
    base &&
      typeof base.finish === 'string' &&
      Object.hasOwn(FINISHES, base.finish) &&
      base.finish !== song.finish &&
      validLines(base.strokes) &&
      (base.art === undefined || validPrint(base.art)) &&
      (base.strokes.length || base.art)
  );
}

function validLines(lines) {
  if (!Array.isArray(lines) || lines.length > MAX_STROKES) return false;
  let count = 0;
  for (const line of lines) {
    if (!Array.isArray(line) || line.length === 0) return false;
    count += line.length;
    if (count > MAX_POINTS) return false;
    for (const point of line) {
      if (!Array.isArray(point) || point.length !== 2) return false;
      const [x, y] = point;
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > WIDTH || y < 0 || y > HEIGHT)
        return false;
    }
  }
  return true;
}

// Pack (x, y) into 21 bits and use bit 21 for pen-up. With a bounded
// drawing the recipient can always reconstruct it without a remote lookup.
export function encode(song) {
  if (!validSong(song)) throw new Error('Invalid composition');
  const { title, bpm, scale, finish, to, from, message } = song;
  const header = [title, bpm, scale, finish, to, from, message];
  const original = song.duet?.strokes || [];
  const extended = Boolean(song.steps || song.art || song.duet?.art);
  if (extended)
    header.push(
      song.duet?.finish ?? null,
      original.length,
      song.steps ?? null,
      song.art ?? null,
      song.duet?.art ?? null
    );
  else if (song.duet) header.push(song.duet.finish, original.length);
  const bytes = [...new TextEncoder().encode(JSON.stringify(header)), 0];
  for (const line of [...original, ...song.strokes]) {
    line.forEach(([x, y], i) => {
      const data = x | (y << 11) | (Number(i === 0) << 21);
      bytes.push(data & 255, (data >> 8) & 255, data >> 16);
    });
  }
  return (
    (extended ? 'v3.' : song.duet ? 'v2.' : 'v1.') +
    btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '')
  );
}

export function decode(payload) {
  try {
    if (typeof payload !== 'string' || payload.length > MAX_HASH || !/^v[123]\.[\w-]+$/.test(payload))
      return null;
    const duet = payload.startsWith('v2.');
    const extended = payload.startsWith('v3.');
    const bin = atob(payload.slice(3).replaceAll('-', '+').replaceAll('_', '/'));
    const header = bin.indexOf('\0');
    if (header < 1 || (bin.length - header - 1) % 3) return null;
    const bytes = Uint8Array.from(bin.slice(0, header), (c) => c.charCodeAt(0));
    const meta = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(meta) || meta.length !== (extended ? 12 : duet ? 9 : 7)) return null;
    const [title, bpm, scale, finish, to, from, message] = meta;
    const strokes = [];
    for (let i = header + 1; i < bin.length; i += 3) {
      const data = bin.charCodeAt(i) | (bin.charCodeAt(i + 1) << 8) | (bin.charCodeAt(i + 2) << 16);
      if (data >> 22) return null;
      if (data & (1 << 21)) strokes.push([]);
      if (!strokes.length) return null;
      strokes.at(-1).push([data & 2047, (data >> 11) & 1023]);
    }
    const song = { title, bpm, scale, finish, to, from, message, strokes };
    if (extended) {
      if (meta[9] !== null) song.steps = meta[9];
      if (meta[10] !== null) song.art = meta[10];
      if (meta[7] === null && (meta[8] !== 0 || meta[11] !== null)) return null;
    }
    if (duet || (extended && meta[7] !== null)) {
      if (!Number.isInteger(meta[8]) || meta[8] < (extended ? 0 : 1) || meta[8] > strokes.length) return null;
      song.duet = { finish: meta[7], strokes: strokes.splice(0, meta[8]) };
      if (extended && meta[11] !== null) song.duet.art = meta[11];
    }
    return validSong(song) ? song : null;
  } catch {
    return null;
  }
}

// A reply carries the drawing, never a transcript of the previous message.
export function replyTo(song) {
  if (song.duet || (!song.strokes.length && !song.art)) throw new RangeError('Expected one playable drawing');
  const finish = { poppy: 'iris', iris: 'poppy', kelp: 'poppy', oat: 'kelp' }[song.finish];
  return {
    title: song.title,
    bpm: song.bpm,
    scale: song.scale,
    finish,
    to: song.from,
    from: song.to,
    message: '',
    strokes: [],
    ...(song.steps ? { steps: song.steps } : {}),
    duet: { finish: song.finish, strokes: song.strokes, ...(song.art ? { art: song.art } : {}) },
  };
}
