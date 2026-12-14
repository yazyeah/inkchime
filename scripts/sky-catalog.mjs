// Optional offline reduction of angular radiance samples, not a build step.
// NASA/Goddard Space Flight Center Scientific Visualization Studio.
// Gaia DR2: ESA/Gaia/DPAC. Source and reproduction instructions in README.
import { readFileSync, writeFileSync } from 'node:fs';

const width = 8192,
  height = 4096,
  n = width * height;
const source = readFileSync(process.argv[2]);
if (source.length !== n * 6) throw new Error('Expected 8192 × 4096 planar half floats, GBR');
const half = new Uint16Array(source.buffer, source.byteOffset, n * 3);
const lut = Float32Array.from({ length: 65536 }, (_, i) => {
  const exponent = (i >> 10) & 31,
    fraction = (i & 1023) / 1024;
  if (i >> 15 || exponent === 31) return 0;
  return exponent ? 2 ** (exponent - 15) * (1 + fraction) : 2 ** -14 * fraction;
});
const light = new Float32Array(n);
const shade = new Uint8Array(n);
for (let i = 0; i < n; i++) {
  const g = lut[half[i]],
    b = lut[half[i + n]],
    r = lut[half[i + 2 * n]];
  light[i] = 0.56 * g + 0.29 * r + 0.15 * b;
  const rb = (r + 0.0001) / (b + 0.0001);
  shade[i] = rb < 0.9 ? 0 : rb < 1.24 ? 1 : rb < 1.96 ? 2 : 3;
}

// The first plane is a faint-star density field. Pool the nine samples
// per cell in linear space, limiting bright cores that are plotted below.
const field = new Uint8Array(1056 * 368);
for (let y = 0; y < 368; y++)
  for (let x = 0; x < 1056; x++) {
    let total = 0,
      heat = 0;
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) {
        const p = (1496 + y * 3 + j) * width + 1616 + x * 3 + i;
        const flux = Math.min(0.072, light[p]);
        total += flux;
        heat += flux * shade[p];
      }
    const l = Math.min(63, Math.round(15.7 * Math.log1p(total * 73)));
    field[y * 1056 + x] = l | (Math.round(heat / Math.max(1e-8, total)) << 6);
  }

// Preserve angular detail through the dust lanes, within eight degrees of
// the galactic plane. Each residual stores a fine log exposure correction
// to the diffuse field. Packing pairs keeps gifts small enough for email.
const dust = new Uint8Array((3168 * 360) / 2);
for (let row = 0; row < 360; row++)
  for (let col = 0; col < 3168; col++) {
    const i = (1868 + row) * width + 1616 + col;
    const smooth = field[(124 + Math.floor(row / 3)) * 1056 + Math.floor(col / 3)] & 63;
    const flux =
      light[i] * 0.7 + 0.075 * (light[i - 1] + light[i + 1] + light[i + width] + light[i - width]);
    const full = 15.7 * Math.log1p(Math.min(0.086, flux) * 657);
    const residual = Math.max(0, Math.min(15, Math.round(8 + (full - smooth) * 0.63)));
    dust[(row * 3168 + col) >> 1] |= residual << ((col & 1) * 4);
  }

// Galactic longitude increases to the left. Preserve the angular location
// of local maxima to 360 / 8192 degrees, with six bits of log flux.
const points = [];
for (let y = 1; y < height - 1; y++)
  for (let x = 1024; x < 5120; x++) {
    const i = y * width + x,
      v = light[i];
    if (
      v < 0.058 ||
      v < light[i - 1] ||
      v <= light[i + 1] ||
      v < light[i - width] ||
      v <= light[i + width] ||
      v < light[i - width - 1] ||
      v < light[i - width + 1] ||
      v < light[i + width - 1] ||
      v < light[i + width + 1]
    )
      continue;
    const pos = (x - 1024) | (y << 12);
    const level = Math.min(63, Math.round(12 * Math.log(v / 0.058)));
    points.push(pos & 255, (pos >> 8) & 255, pos >> 16, level | (shade[i] << 6));
  }
const target = new URL('../src/galaxy.bin', import.meta.url);
writeFileSync(target, Buffer.concat([field, dust, Uint8Array.from(points)]));
console.log(field.length + ' flux cells and ' + points.length / 4 + ' bright local peaks');
