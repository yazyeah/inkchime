// A postcard carries a small score for the print. It never embeds a recording,
// file name or path. Each of the 64 columns uses three URL-safe symbols.
// A sparse second register stores up to two extra pitches on a chord.
import { orbitCurve, orbitAnchor } from './orbit.mjs';
export const DETAIL = 64;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const scenes = ['R', 'T', 'G', 'O'];

export function packPrint(style, cells) {
  if (!scenes.includes(style) || cells.length !== DETAIL) throw new RangeError('Invalid print');
  const symbol = (v) => alphabet[Math.max(0, Math.min(63, Math.round(v * 63)))];
  const harmony = cells
    .map((p, i) => (p.harmony || []).map((n) => alphabet[i] + alphabet[n]).join(''))
    .join('');
  return (
    style +
    cells
      .map(
        ({ tine, on, attack, energy, bright }) =>
          alphabet[tine + (on ? 16 : 0) + (attack ? 32 : 0)] + symbol(energy) + symbol(bright)
      )
      .join('') +
    (harmony ? '.' + harmony : '')
  );
}
export function validPrint(code) {
  if (typeof code !== 'string' || !/^[RTGO][\w-]{192}(?:\.(?:[\w-][A-O]){1,128})?$/.test(code)) return false;
  let notes = 0;
  for (let i = 1; i <= 3 * DETAIL; i += 3) {
    const mark = alphabet.indexOf(code[i]);
    if ((mark & 15) > 14) return false;
    if (mark & 16) notes++;
  }
  let last = -1,
    seen = [];
  for (let k = 2 + 3 * DETAIL; k < code.length; k += 2) {
    const index = alphabet.indexOf(code[k]),
      tine = alphabet.indexOf(code[k + 1]);
    const lead = alphabet.indexOf(code[1 + 3 * index]);
    if (index < last || !(lead & 16)) return false;
    if (last !== index) seen = [lead & 15];
    if (seen.length >= 3 || seen.some((n) => Math.abs(n - tine) < 2)) return false;
    last = index;
    seen.push(tine);
  }
  return notes > 0;
}
export function unpackPrint(code) {
  const style = code[0];
  const reach = style === 'G' ? 286 : style === 'T' ? 191 : 230;
  const floor = style === 'G' ? 396 : style === 'T' ? 396 : 343;
  const cells = Array.from({ length: DETAIL }, (_, i) => {
    const k = 1 + i * 3,
      mark = alphabet.indexOf(code[k]),
      tine = mark & 15;
    const energy = alphabet.indexOf(code[k + 1]) / 63,
      bright = alphabet.indexOf(code[k + 2]) / 63;
    const x = 16 * i + 8,
      y = floor - (tine / 14) * reach - (energy - 0.5) * 28;
    return { i, tine, on: !!(mark & 16), attack: !!(mark & 32), energy, bright, x, y, harmony: [] };
  });
  for (let k = 2 + 3 * DETAIL; k < code.length; k += 2) {
    cells[alphabet.indexOf(code[k])].harmony.push(alphabet.indexOf(code[k + 1]));
  }
  if (style === 'O') {
    const pen = orbitCurve(cells);
    for (const cell of cells) [cell.x, cell.y] = pen((cell.i + 0.5) / cells.length);
  }
  return cells;
}

// When viewed on a coarser barrel, keep the strongest attack in each pair.
export function printNotes(code, steps = DETAIL) {
  const points = unpackPrint(code);
  const stride = DETAIL / steps,
    out = [];
  const weight = (p) => p.on * 3 + p.attack + p.energy;
  for (let i = 0; i < DETAIL; i += stride) {
    const p = stride === 1 || weight(points[i]) >= weight(points[i + 1]) ? points[i] : points[i + 1];
    if (!p.on) continue;
    out.push({ ...p, step: i / stride });
    for (const tine of p.harmony) {
      const y = p.y + ((p.tine - tine) * (code[0] === 'G' ? 286 : code[0] === 'T' ? 191 : 230)) / 14;
      const position = code[0] === 'O' ? orbitAnchor(p, tine) : [p.x, y];
      out.push({ ...p, tine, x: position[0], y: position[1], step: i / stride });
    }
  }
  return out;
}

// A constellation, a postmark and a printed strip are line drawings. Use the
// same anchors as the full-colour scene so that the stars sit on its contour.
export function outline(code) {
  const points = unpackPrint(code);
  if (code[0] === 'O') {
    const pen = orbitCurve(points);
    return [Array.from({ length: 1025 }, (_, i) => pen(i / 1024))];
  }
  const main = points.map((p) => [p.x, p.y]);
  const curves = [main];
  if (code[0] === 'G') {
    for (const p of points)
      if (p.on && p.attack && p.i % 2 === 0)
        curves.push([
          [p.x, p.y],
          [p.x - 18 + p.bright * 36, (p.y + 498) / 2],
          [p.x + 10, 498],
        ]);
  } else if (code[0] === 'T') {
    for (let k = 1; k <= 3; k++)
      curves.push(
        points.map((p) => [p.x, p.y * (1 - k * 0.21) + k * 0.21 * 508 + 9 * Math.sin(p.i * 0.5 + k)])
      );
  } else {
    curves.push(points.map((p) => [p.x, 347 + 0.35 * (p.y - 226) + 10 * Math.sin(p.i * 0.23)]));
    curves.push([
      [10, 424],
      [355, 424],
      [495, 412],
      [732, 424],
      [1014, 424],
    ]);
  }
  return curves;
}

export function linesFor(layer) {
  return layer.art ? [...outline(layer.art), ...layer.strokes] : layer.strokes;
}
