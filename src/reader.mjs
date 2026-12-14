import { STEPS, TINES, WIDTH, HEIGHT, pinPhase, score } from './score.mjs';
import { BPM_MIN, BPM_MAX } from './postcard.mjs';
import { DETAIL } from './imprint.mjs';

export const STRIP = { width: 176, height: 41, margin: 6.5, pitch: 2, start: 26, spacing: 4 };
export const FIDUCIALS = [
  [5, 5],
  [171, 5],
  [171, 36],
  [5, 36],
];

export function punch({ step, tine, steps = STEPS }) {
  return [
    STRIP.start + (STRIP.spacing * step * STEPS) / steps,
    STRIP.height - STRIP.margin - STRIP.pitch * tine,
  ];
}

// Only the tempo, count and error check are printed above the grid. The
// melody itself comes from 32 or 64 photographed columns and 15 pitches.
export function checkCode(pins, bpm) {
  const cells = new Uint8Array((pins[0]?.steps ?? STEPS) * TINES + 2);
  cells[0] = bpm;
  cells[1] = pins.length;
  for (const pin of pins) cells[pin.step * TINES + pin.tine + 2] = 1;
  let crc = 0xffff;
  for (const byte of cells) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return [bpm, pins.length, crc >> 8, crc & 255].map((n) => n.toString(2).padStart(8, '0')).join('');
}

// Perspective projection from the four printed targets. Solving the square
// mapping once avoids inverting a matrix for each sampled hole.
export function projection([a, b, c, d]) {
  const dx1 = b[0] - c[0],
    dx2 = d[0] - c[0],
    dx3 = a[0] - b[0] + c[0] - d[0];
  const dy1 = b[1] - c[1],
    dy2 = d[1] - c[1],
    dy3 = a[1] - b[1] + c[1] - d[1];
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-6) throw new RangeError('Collapsed corners');
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  const ax = b[0] - a[0] + g * b[0],
    bx = d[0] - a[0] + h * d[0];
  const ay = b[1] - a[1] + g * b[1],
    by = d[1] - a[1] + h * d[1];
  return (x, y) => {
    const u = (x - 5) / 166,
      v = (y - 5) / 31,
      scale = 1 + g * u + h * v;
    return [(ax * u + bx * v + a[0]) / scale, (ay * u + by * v + a[1]) / scale];
  };
}

function threshold(rgba, w, h) {
  const g = new Uint8Array(w * h);
  const integral = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = 0; x < w; x++) {
      const j = y * w + x;
      const value =
        255 -
        ((255 - (rgba[4 * j] * 0.299 + rgba[4 * j + 1] * 0.587 + rgba[4 * j + 2] * 0.114)) *
          rgba[4 * j + 3]) /
          255;
      sum += g[j] = Math.floor(value);
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + sum;
    }
  }
  const radius = Math.max(12, Math.round(Math.max(w, h) / 44));
  const binary = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const t = Math.max(0, y - radius),
      b = Math.min(y + radius, h);
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - radius),
        r = Math.min(x + radius, w);
      const sum =
        integral[b * (w + 1) + r] -
        integral[b * (w + 1) + l] -
        integral[t * (w + 1) + r] +
        integral[t * (w + 1) + l];
      binary[y * w + x] = Number(g[y * w + x] < (0.69 * sum) / ((b - t) * (r - l)));
    }
  }
  return binary;
}

function targets(image, w, h) {
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const result = [];
  for (let i = 0; i < image.length; i++) {
    if (!image[i] || seen[i]) continue;
    let start = 0,
      end = 1;
    queue[0] = i;
    seen[i] = 1;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0,
      sx = 0,
      sy = 0;
    while (start < end) {
      const k = queue[start++],
        x = k % w,
        y = Math.floor(k / w);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      sx += x;
      sy += y;
      for (const n of [k - w, k - 1, k + 1, k + w]) {
        if (image[n] && !seen[n] && Math.abs((n % w) - x) <= 1) {
          seen[n] = 1;
          queue[end++] = n;
        }
      }
    }
    const width = x1 - x0 + 1,
      height = y1 - y0 + 1;
    if (
      end < 9 ||
      width > Math.max(w, h) * 0.033 ||
      height > Math.max(w, h) * 0.033 ||
      width / height < 0.48 ||
      width / height > 2.1 ||
      end / (width * height) < 0.51
    )
      continue;
    const cx = sx / end,
      cy = sy / end;
    // A valid centre is surrounded by a white band, a dark ring and paper.
    let quality = 0;
    for (let k = 0; k < 20; k++) {
      const a = (k * Math.PI) / 10;
      const sample = (r) =>
        image[
          Math.round(cy + (Math.sin(a) * height * r) / 2) * w + Math.round(cx + (Math.cos(a) * width * r) / 2)
        ] || 0;
      quality += Number(!sample(1.49)) + Number(sample(2.42)) + Number(!sample(3.55));
    }
    if (quality >= 49) result.push({ point: [cx, cy], quality, size: Math.sqrt(end) });
  }
  return result.sort((a, b) => b.quality - a.quality).slice(0, 10);
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function* cornerOrders(markers) {
  for (let i = 0; i < markers.length; i++) {
    const a = markers[i];
    const others = markers.filter((m) => m !== a && m.size / a.size > 0.45 && m.size / a.size < 2.2);
    for (const b of others) {
      const long = dist(a.point, b.point);
      if (long < 43 * a.size) continue;
      for (const d of others) {
        const short = dist(a.point, d.point);
        if (short / long < 0.092 || short / long > 0.37) continue;
        for (const c of others) {
          if (
            c === b ||
            c === d ||
            dist(c.point, b.point) > short * 1.85 ||
            dist(c.point, d.point) < long * 0.54
          )
            continue;
          yield [a.point, b.point, c.point, d.point];
        }
      }
    }
  }
}

export function decodeGrid(sample) {
  const bits = Array.from({ length: STEPS }, (_, i) =>
    Number(sample(STRIP.start + i * STRIP.spacing, 2.2))
  ).join('');
  const bpm = parseInt(bits.slice(0, 8), 2);
  const count = parseInt(bits.slice(8, 16), 2);
  if (bpm < BPM_MIN || bpm > BPM_MAX || !count || count > DETAIL * 3) return null;
  // Metadata stays on the old 32-bit header. Check all cells, including
  // silence, so fine strips cannot alias to the original angular grid.
  for (const steps of [STEPS, DETAIL]) {
    if (count > steps * 3) continue;
    const result = readCells(sample, bpm, bits, count, steps);
    if (result) return result;
  }
  return null;
}

function readCells(sample, bpm, bits, count, steps) {
  const strokes = [];
  for (let step = 0; step < steps; step++) {
    for (let tine = 0; tine < TINES; tine++) {
      if (!sample(...punch({ step, tine, steps }))) continue;
      strokes.push([
        [Math.round(pinPhase(step, steps) * WIDTH), Math.round(((TINES - 1 - tine) * HEIGHT) / (TINES - 1))],
      ]);
      if (strokes.length > count) return null;
    }
  }
  if (strokes.length !== count) return null;
  const pins = score(strokes, steps);
  if (checkCode(pins, bpm) !== bits) return null;
  return { bpm, strokes, pins, steps };
}

export function scanStrip(rgba, w, h) {
  if (w < 80 || h < 80 || w * h > 6000000 || rgba.length !== 4 * w * h) return null;
  const image = threshold(rgba, w, h);
  const markers = targets(image, w, h);
  for (const corners of cornerOrders(markers)) {
    let map;
    try {
      map = projection(corners);
    } catch {
      continue;
    }
    const read = (x, y) => {
      let dark = 0;
      for (const dx of [-0.35, 0, 0.35])
        for (const dy of [-0.35, 0, 0.35]) {
          const [u, v] = map(x + dx, y + dy);
          if (u >= 0 && u < w && v >= 0 && v < h && image[Math.round(v) * w + Math.round(u)]) dark++;
        }
      return dark >= 5;
    };
    const result = decodeGrid(read);
    if (result) return { ...result, corners };
  }
  return null;
}
