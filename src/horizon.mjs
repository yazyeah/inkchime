import { WIDTH, HEIGHT, keepInk, simplify, clamp } from './score.mjs';

// Find one continuous boundary through a local image, column by column.
// The data term favours a strong drop in luminance from sky to foreground.
// A bounded slope prior keeps texture in trees and rocks from causing jumps.
export function findHorizon(rgba, w, h, guides = []) {
  if (w < 8 || h < 12 || rgba.length !== w * h * 4) throw new RangeError('Invalid analysis grid');
  const brightness = new Float32Array(w * h);
  for (let i = 0; i < brightness.length; i++) {
    const luma = rgba[i * 4] * 0.299 + rgba[i * 4 + 1] * 0.587 + rgba[i * 4 + 2] * 0.114;
    brightness[i] = 255 - ((255 - luma) * rgba[i * 4 + 3]) / 255;
  }
  const path = new Int16Array(w * h);
  let previous = new Float32Array(h),
    current = new Float32Array(h);
  const low = 4,
    high = h - 4;
  const maxSlope = 6;
  for (let x = 0; x < w; x++) {
    const anchors = guides.filter(([u]) => Math.abs(x - u) < 24);
    for (let y = low; y < high; y++) {
      const offset = y * w + x;
      const difference =
        (brightness[offset - w] - brightness[offset + w]) * 0.6 +
        (brightness[offset - 3 * w] - brightness[offset + 3 * w]) * 0.4;
      const edge = Math.max(difference, -difference * 0.62);
      let cost = 9 * Math.abs(y / h - 0.46) - Math.min(edge, 160);
      for (const [u, v] of anchors) {
        const weight = 1 - Math.abs(x - u) / 24;
        cost += weight ** 2 * Math.min(440, 18 * Math.abs(y - v));
      }
      let best = Infinity;
      for (let k = Math.max(low, y - maxSlope); k <= Math.min(high - 1, y + maxSlope); k++) {
        const delta = Math.abs(k - y);
        const value = previous[k] + 2.8 * delta + 1.6 * delta * delta;
        if (value < best) {
          best = value;
          path[offset] = k;
        }
      }
      current[y] = cost + best;
    }
    [previous, current] = [current, previous];
  }
  let y = low;
  for (let k = low + 1; k < high; k++) if (previous[k] < previous[y]) y = k;
  const ridge = new Array(w);
  for (let x = w - 1; x >= 0; x--) {
    ridge[x] = y;
    y = path[y * w + x];
  }
  return ridge.map((_, i) => {
    const value = (j) => ridge[clamp(j, 0, w - 1)];
    return (value(i - 2) + 2 * value(i - 1) + 4 * value(i) + 2 * value(i + 1) + value(i + 2)) / 10;
  });
}

export function contour(ridge, h, fine = false) {
  const line = ridge.map((y, x) => [
    Math.round(15 + (x / (ridge.length - 1)) * (WIDTH - 30)),
    Math.round((y * HEIGHT) / (h - 1)),
  ]);
  return fine ? keepInk(line, line.length) : simplify(line, 2.05);
}
