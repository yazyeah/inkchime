import { unpackPrint } from './imprint.mjs';
import { drawOrbit, orbitPlayback } from './orrery.mjs';

// All dimensions are postcard coordinates. The same scene can be printed at
// 4×, placed on a small sketchpad, or played in time with the recording.
const W = 1024,
  H = 544,
  TAU = 2 * Math.PI;
const { sin, cos, PI, abs, min, max, floor, round } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const quad = (a, b, c, t) => mix(mix(a, b, t), mix(b, c, t), t);
const bez = (a, b, c, d, t) => mix(quad(a, b, c, t), quad(b, c, d, t), t);
const smooth = (t) => t * t * (3 - 2 * t);
const at = (a, i) => a[clamp(i, 0, a.length - 1)];
const series = (n, f) => Array.from({ length: n }, (_, i) => f(i));
function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function fingerprint(code) {
  let x = 65537;
  for (let k = 1; k < code.length; k++) x = Math.imul(x ^ code.charCodeAt(k), 16777619);
  return x >>> 0;
}
function ramp(c, y0, y1, ...colors) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  colors.forEach((fill, i) => g.addColorStop(i / (colors.length - 1), fill));
  return g;
}
function path(c, points, fill, stroke, width = 1, closed = false) {
  if (points.length < 2) return;
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  if (closed) c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
const poly = (c, pts, fill) => path(c, pts, fill, null, 1, true);
const line = (c, pts, color, width) => path(c, pts, null, color, width);
function ellipse(c, x, y, rx, ry, color, turn = 0, stroke = null, size = 1) {
  c.beginPath();
  c.ellipse(x, y, max(0.01, rx), max(0.01, ry), turn, 0, TAU);
  if (color) {
    c.fillStyle = color;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = size;
    c.stroke();
  }
}
function dot(c, x, y, r, color) {
  ellipse(c, x, y, r, r, color);
}
function curve(c, pts, stroke, width = 1) {
  c.beginPath();
  c.moveTo(...pts[0]);
  for (const p of pts.slice(1)) {
    if (p.length === 6) c.bezierCurveTo(...p);
    else if (p.length === 4) c.quadraticCurveTo(...p);
    else c.lineTo(...p);
  }
  c.strokeStyle = stroke;
  c.lineWidth = width;
  c.stroke();
}
function shape(c, pts, fill) {
  c.beginPath();
  c.moveTo(...pts[0]);
  for (const p of pts.slice(1)) {
    if (p.length === 6) c.bezierCurveTo(...p);
    else if (p.length === 4) c.quadraticCurveTo(...p);
    else c.lineTo(...p);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}
function sample(values, x) {
  const v = clamp((x - 8) / 16, 0, values.length - 1),
    i = floor(v);
  return mix(values[i], at(values, i + 1), smooth(v - i));
}
function average(a, r = 1) {
  return a.map((_, i) => {
    let value = 0,
      w = 0;
    for (let k = -r; k <= r; k++) {
      const weight = r + 1 - abs(k);
      value += at(a, i + k) * weight;
      w += weight;
    }
    return value / w;
  });
}
function phaseInfo(code) {
  const cells = unpackPrint(code),
    seed = fingerprint(code),
    rand = rng(seed);
  const bright = cells.reduce((s, p) => s + p.bright, 0) / 64;
  const strength = cells.reduce((s, p) => s + p.energy, 0) / 64;
  const high =
    [...cells].filter((p) => p.on).sort((a, b) => b.tine + 5 * b.energy - (a.tine + 5 * a.energy))[0] ||
    cells[32];
  const sun = high.x < 460 ? mix(684, 834, rand()) : mix(182, 388, rand());
  return { cells, seed, rand, bright, strength, high, sun, code };
}

function sky(c, d, top, bottom, horizon) {
  c.fillStyle = ramp(c, -30, horizon, top, bottom);
  c.fillRect(0, 0, W, H);
  // Long, dry horizontal clouds cut through the sun like layers of printing ink.
  const { rand } = d;
  for (let i = 0; i < 41; i++) {
    const x = rand() * 1200 - 90,
      y = 12 + rand() * horizon * 0.73,
      w = 10 + rand() ** 2 * 235;
    const fat = rand() * 2 + 0.5;
    shape(
      c,
      [
        [x, y],
        [x + w * 0.4, y - fat, x + w, y + 0.5],
        [x + w * 0.37, y + 0.9, x, y],
      ],
      i % 3 ? '#fffcec70' : '#c9866c1d'
    );
  }
}
function sunDisc(c, d, x, y, r, burn = '#e76434') {
  const { rand } = d;
  ellipse(c, x, y, r, r, ramp(c, y - r, y + r, burn, '#ffa865'));
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.clip();
  for (let i = 0; i < 75; i++) {
    const sy = y - r * 0.7 + rand() * r * 1.7;
    line(
      c,
      [
        [x - r + rand() * r, sy],
        [x + r, sy],
      ],
      i % 4 ? '#fff2c61b' : '#ba291a11',
      rand() * 1.2
    );
  }
  c.restore();
  for (let i = 0; i < 4; i++) {
    const sy = y + r * (0.36 + i * 0.17),
      dir = i % 2 ? 1 : -1;
    ellipse(c, x + dir * r, sy, r * (0.35 + rand() * 0.6), 0.5 + rand() * 1.6, '#ffebcfc4');
  }
}
function birds(c, d, x, y, n, size, ink = '#23374a') {
  const { rand, cells } = d;
  for (let i = 0; i < n; i++) {
    const s = size * (0.35 + 0.78 * rand()),
      a = x + (rand() - 0.5) * size * 8,
      b = y + (rand() - 0.5) * size * 2.4 + cells[(i * 11) % 64].bright * 12;
    c.save();
    c.translate(a, b);
    c.scale(s, s);
    c.rotate((rand() - 0.5) * 0.81);
    shape(
      c,
      [
        [-1, -0.43],
        [-0.58, -0.49, -0.18, -0.14, 0, -0.06],
        [0.21, -0.24, 0.61, -0.62, 0.96, -0.42],
        [0.42, -0.44, 0.18, -0.06, 0, 0.12],
        [-0.18, -0.08, -0.62, -0.39, -1, -0.43],
      ],
      ink
    );
    c.restore();
  }
}
function noiseMountain(rand, steps, scale, offset = 0) {
  const knots = series(Math.ceil(W / steps) + 2, () => rand() - 0.5);
  return (x) => {
    const where = clamp((x + offset) / steps, 0, knots.length - 1),
      i = floor(where);
    return scale * mix(knots[i], at(knots, i + 1), where - i);
  };
}
function silhouette(c, f, bottom, fill, step = 2) {
  const values = series(Math.ceil(W / step) + 1, (i) => [i * step, f(i * step)]);
  poly(c, [[0, bottom], ...values, [W, bottom]], fill);
  return values;
}
function fir(c, rand, x, y, h, col) {
  line(
    c,
    [
      [x, y],
      [x, y - h],
    ],
    col,
    max(0.54, h * 0.024)
  );
  const path = [[x, y - h]];
  for (let dir of [1, -1]) {
    const pts = [];
    for (let i = 0; i < 13; i++) {
      const v = (i + 1) / 14,
        yy = y - h + h * v * 0.95;
      const side = h * (0.022 + v * 0.17) * (0.55 + rand() * 0.45) * dir;
      pts.push(
        [x + side * 0.23, yy - 0.06 * h],
        [x + side, yy + 0.021 * h],
        [x + side * (0.32 + rand() * 0.5), yy + 0.006 * h]
      );
    }
    path.push(...(dir < 0 ? pts.reverse() : pts));
  }
  poly(c, path, col);
}

function sail(c, x, y, s, cloth = '#fff3cf') {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  poly(
    c,
    [
      [-31, -2],
      [34, -5],
      [25, 4],
      [-22, 5],
    ],
    '#172f3d'
  );
  line(
    c,
    [
      [1, -3],
      [1, -72],
    ],
    '#253f49',
    1.45
  );
  shape(
    c,
    [
      [-1, -68],
      [-8, -45, -24, -19, -29, -12],
      [-19, -13, -13, -10, -1, -9],
    ],
    cloth
  );
  shape(
    c,
    [
      [4, -61],
      [9, -45, 24, -22, 32, -12],
      [18, -16, 10, -14, 4, -10],
    ],
    '#e05a36'
  );
  shape(
    c,
    [
      [1, -72],
      [-15, -68, -8, -76, -22, -72],
      [-10, -81, -8, -74, 1, -78],
    ],
    '#bd462f'
  );
  line(
    c,
    [
      [-36, 7],
      [29, 7],
    ],
    '#fff6d4ab',
    1.5
  );
  c.restore();
}

function mountains(c, d) {
  const { cells, rand, sun, strength, bright } = d;
  sky(c, d, '#f5e4c2', '#fff6db', 365);
  sunDisc(c, d, sun, 102 - 25 * bright, 46 + strength * 24);
  const heights = cells.map((p) => p.y);
  const broad = average(heights, 5),
    mid = average(heights, 1);
  const gently = series(64, (i) => mix(mid[i], heights[i], 0.35));
  const lake = 372;
  for (let band = 0; band < 3; band++) {
    const a = noiseMountain(rand, 86 - 14 * band, 96 - band * 12),
      b = noiseMountain(rand, 24, 23),
      e = noiseMountain(rand, 5, 6);
    const k = band * 26;
    const level = (x) =>
      clamp(163 + k + sample(broad, x) * 0.19 + a(x) + b(x) + e(x) + 13 * sin(x * 0.008 + band), 90, 356);
    silhouette(c, level, lake, ['#eab994', '#cf8c72', '#ad716b'][band]);
    for (let i = 0; i < 40; i++) {
      const x = rand() * 1024,
        y = level(x);
      poly(
        c,
        [
          [x, y + 1],
          [x + 14, y + 18],
          [x + 58, y + 42],
          [x + 45, y + 41],
        ],
        '#ffdab02e'
      );
    }
  }
  const ridgeNoise = noiseMountain(rand, 7, 8);
  const ridge = (x) => clamp(sample(gently, x) + ridgeNoise(x), 94, 353);
  const primary = silhouette(c, ridge, lake, ramp(c, 145, lake, '#70506a', '#5a5169', '#324c61'), 2);
  c.save();
  c.clip();
  // Every summit has a light face and a cool face. Their lengths depend on
  // a local attack and their direction follows the position of the sun.
  for (let i = 1; i < cells.length - 1; i++) {
    const { x, energy } = cells[i],
      y = ridge(x);
    const dir = sun > x ? 1 : -1;
    if (y > ridge(x + 16) || y > ridge(x - 16)) continue;
    const spread = 31 + 90 * energy;
    const shadowY = min(lake, y + spread);
    poly(
      c,
      [
        [x, y - 2],
        [x + dir * spread * 0.55, y + spread * 0.16],
        [x + dir * spread, shadowY],
        [x + dir * 22, y + spread * 0.58],
        [x + dir * 30, y + spread * 0.51],
        [x + dir * 6, y + spread * 0.33],
      ],
      '#f8bb82aa'
    );
    poly(
      c,
      [
        [x, y],
        [x - dir * 108, shadowY],
        [x - dir * 48, y + spread * 0.64],
        [x - dir * 24, y + spread * 0.61],
      ],
      '#372d504d'
    );
  }
  for (let j = 0; j < 1950; j++) {
    const x = rand() * W,
      dir = x < sun ? 1 : -1,
      y = ridge(x) + rand() ** 1.65 * 156;
    if (y > lake) continue;
    let w = rand() * 21 + 2;
    const lit = ridge(x + dir * 6) - ridge(x - dir * 6) > 0;
    const h = rand() * 17;
    line(
      c,
      [
        [x, y],
        [x + dir * 0.36 * w, y + h * 0.35],
        [x + dir * w, y + h],
      ],
      lit ? '#ffcd9166' : '#292a4b59',
      0.25 + rand() * 0.9
    );
  }
  // Dry snow follows the very same pitches as the highlighted pins.
  for (const [x, y] of primary) {
    const depth = max(0, 226 - y);
    if (depth < 2) continue;
    const dir = x < sun ? 1 : -1;
    line(
      c,
      [
        [x, y - 3],
        [x + dir * depth * 0.08, y + depth * 0.08],
        [x + dir * depth * 0.04, y + depth * (0.06 + 0.21 * rand())],
      ],
      '#ffe7b6d9',
      2.4
    );
  }
  c.restore();
  line(c, primary, '#fff4c4b8', 0.96);
  const front = noiseMountain(rand, 30, 19);
  const shore = (x) => 342 - 78 * (0.5 + 0.5 * cos(x * 0.0063)) ** 2 + sin(0.022 * x) * 13 + front(x);
  silhouette(c, shore, lake, '#244254', 1.5);
  for (let j = 0; j < 470; j++) {
    const x = rand() * W;
    fir(c, rand, x, shore(x) + 5, 4 + rand() * 16, '#244254');
  }
  c.fillStyle = ramp(c, lake, H, '#edbc8e', '#a8b9ab', '#477788');
  c.fillRect(0, lake, W, H - lake);
  c.save();
  c.beginPath();
  c.rect(0, lake, W, H - lake);
  c.clip();
  for (let j = 0; j < 1900; j++) {
    const x = rand() * W,
      y = rand() * 178,
      size = rand() ** 2 * (4 + y * 0.37);
    const v = lake - y * 1.37;
    const color =
      abs(sun - x) < rand() * (26 + y * 0.2)
        ? '#ffefadc9'
        : v > shore(x)
          ? '#16374bb0'
          : v > ridge(x)
            ? '#41586b64'
            : '#fbecd752';
    ellipse(c, x, lake + y, size + 0.2, rand() * (0.72 + y * 0.005) + 0.14, color);
  }
  c.restore();
  line(
    c,
    [
      [0, lake],
      [W, lake],
    ],
    '#ffe8b6',
    1.6
  );
  sail(c, sun - 33, 420, 0.64);
  birds(c, d, sun < 450 ? 758 : 241, 90, 5, 12);
  const bank = (x) =>
    538 - 111 * (1 - clamp(x / 386)) ** 1.35 - 70 * clamp((x - 722) / 302) ** 1.3 + sin(x * 0.056) * 4;
  silhouette(c, bank, 557, '#142f3d', 2);
  for (let i = 0; i < 125; i++) {
    const left = i % 5 !== 0,
      x = left ? rand() ** 1.7 * 282 : W - rand() * 208;
    const h = left ? (1 - x / 296) * (177 * rand() + 16) : (1 - (W - x) / 220) * (103 * rand() + 17);
    fir(c, rand, x, bank(x) + 17, h, '#142f3d');
  }
}

function tide(c, d) {
  const { rand, sun, bright, strength, high } = d;
  // Let the strongest phrase choose which shore the surf breaks towards.
  // Reverse the lookup together with the plate, keeping time left to right.
  const reverse = high.i >= 32;
  const cells = reverse ? d.cells.slice().reverse() : d.cells;
  c.save();
  if (reverse) {
    c.translate(W, 0);
    c.scale(-1, 1);
  }
  sky(c, d, '#e4d6b5', '#ffedc8', 310);
  const xSun = 608 + (sun / 1024) * 274;
  sunDisc(c, d, xSun, 116, 53 + bright * 22, '#df5039');
  const contour = average(
    cells.map((p) => p.y),
    2
  );
  for (let k = 0; k < 3; k++) {
    const rock = noiseMountain(rand, 53 - k * 8, 30),
      speck = noiseMountain(rand, 7, 4);
    const point = (x) =>
      238 +
      (sample(contour, x) - 258) * 0.24 +
      rock(x) +
      speck(x) +
      25 * k -
      66 * ((abs(x - W / 2) / W) * 2) ** 4;
    silhouette(c, point, 320, ['#b0aca0', '#8a9390', '#5b757b'][k]);
  }
  c.fillStyle = ramp(c, 245, H, '#62a6a6', '#165074', '#12365a');
  c.fillRect(0, 274, W, H - 274);
  const stroke = (xs, color, w) => line(c, xs, color, w);
  function swell(k, x) {
    const a = 27 + 8 * k,
      b = 0.011 - k * 0.0005;
    const appear = (sample(contour, x) - 296) * 0.73;
    const tube = Math.exp(-(((x - 250) / (125 + k * 9)) ** 2));
    return (
      305 +
      k * 46 +
      sin(x * b + 1.8 * k + bright * 2) * a +
      sin(x * 0.019 + k * 0.29) * 8 +
      appear * (k < 3 ? 0.52 : 0.26) -
      tube * (k === 2 ? 104 : 28)
    );
  }
  for (let j = 0; j < 450; j++) {
    const x = rand() * W,
      y = rand() * 103 + 274;
    ellipse(c, x, y, 1 + rand() * 23, 0.34 + rand() * 0.49, abs(x - xSun) < 75 ? '#fff1b5b0' : '#d8efd980');
  }
  const areas = ['#378996', '#1e718a', '#195475', '#103961', '#0b3151'];
  for (let k = 0; k < areas.length; k++) {
    if (k === 1) {
      const x = 671 + bright * 145;
      sail(c, x, clamp(swell(1, x) - 21, 287, 337), 1.28 + 0.31 * strength);
    }
    const pts = series(258, (i) => [i * 4, swell(k, i * 4)]);
    poly(c, [...pts, [W, H + 6], [0, H + 6]], areas[k]);
    stroke(pts, '#ffefcc', 1.3);
    for (let j = 0; j < 15; j++) {
      const y0 = 2 + (j / 15) ** 1.4 * 66;
      const pts = series(258, (i) => [
        i * 4 + y0 * 0.3 - 3,
        swell(k, i * 4) + y0 * (1 + 0.19 * sin(i * 0.055)),
      ]);
      stroke(pts, j % 3 === 0 ? '#cce1cc74' : '#addccd59', j % 5 === 0 ? 1.4 : 0.69);
    }
  }
  // Sweep nested cubic contours up one side, curl the crest, then
  // break into separate, increasingly fine bristles on the lee side.
  const top = 125 - 32 * strength - 3.6 * high.tine;
  const head = 254 + 126 * bright + 0.22 * min(high.x, W - high.x);
  const fall = 345 + 36 * (1 - strength);
  const wave = (t) => [
    [-24, 343 + 160 * t],
    [134 + 40 * t, 318 + 129 * t, 106 + 80 * t, top + 32 + 145 * t, head - 18 * t, top + 107 * t],
    [
      head + 103 - 36 * t,
      top - 13 + 107 * t,
      head + 165 - 24 * t,
      top + 86 + 80 * t,
      head + 135 - 60 * t,
      top + 144 + 68 * t,
    ],
  ];
  shape(
    c,
    [
      ...wave(0),
      [head + 103, top + 72, head + 23, top + 73, head - 6, top + 118],
      [head - 63, top + 183, head + 28, 366, head + 266, 419],
      [740, 431, 853, 367, 1040, 432],
      [1040, 562],
      [-32, 562],
    ],
    ramp(c, top, fall, '#78bfb0', '#23748a', '#123e68')
  );
  c.save();
  c.clip();
  for (let j = 0; j < 112; j++) {
    const t = j / 111;
    if (t < 0.42) {
      const pts = wave(t);
      curve(c, pts, j % 6 === 0 ? '#eae7c4a6' : '#abd7c58a', j % 8 === 0 ? 1.8 : 0.8);
    } else {
      const s = (t - 0.42) / 0.58;
      const tip = head + 43 + 75 * s + 18 * sin(s * 8);
      const a = top + 66 + 380 * s;
      curve(
        c,
        [
          [-24, 391 + 143 * s],
          [135, 380 + 119 * s, 146 + 95 * s, top + 121 + 433 * s, head + 19 * s, a],
          [head + 50, a - 5, tip - 10, a + 8, tip, a + 13],
          [tip + 83, a + 59, 692, 400 + s * 86, 1040, 434 + s * 85],
        ],
        j % 6 ? '#72c2bc69' : '#b5ece07a',
        j % 7 ? 1 : 2
      );
    }
  }
  for (let j = 0; j < 42; j++) {
    const v = j / 42;
    curve(
      c,
      [
        [head + 105, top + 112 - 30 * v],
        [head + 39, top + 58 - 39 * v, head - 82 - v * 37, top + 108, head - 34 - 26 * v, top + 218 + 54 * v],
        [head + 73, top + 439 + v * 54, 654, 388 + 88 * v, 795, 403 + v * 84],
        [896, 414 + 84 * v, 964, 454 + 90 * v, 1048, 440 + 89 * v],
      ],
      j % 7 ? '#093657a8' : '#f7f1c59e',
      j % 9 ? 1 : 0.8
    );
  }
  c.restore();
  // Nonuniform foam fingers with little droplets along the leading spiral.
  const foam = '#fff0ce';
  const drawCrest = (start, p, n) => {
    for (let j = 0; j < n; j++) {
      const s = j / n,
        x = bez(start[0], p[0], p[2], p[4], s),
        y = bez(start[1], p[1], p[3], p[5], s);
      const radius = 2 + rand() ** 2 * 11;
      ellipse(c, x, y, radius * 1.6, radius, foam, -0.45);
      if (rand() < 0.36) {
        const px = x + 18 + rand() * 39,
          py = y - 7 - rand() * 32;
        curve(
          c,
          [
            [x - 4, y + 4],
            [x + 9, y - 26, px - 11, py - 12, px, py],
          ],
          foam,
          1.35 + rand() * 3.5
        );
        dot(c, px, py, 1.1 + rand() * 1.8, foam);
      }
      for (let k = 0; k < 4; k++)
        dot(c, x + rand() * 58, y + rand() * 46 - 31, rand() ** 2 * 2.7 + 0.38, foam);
    }
  };
  const pts = wave(0);
  drawCrest(pts[0], pts[1], 134);
  drawCrest([head, top], pts[2], 102);
  for (let j = 0; j < 7; j++) {
    const x = head + 112 + j * 5,
      y = top + 110 + j * 1.8;
    curve(
      c,
      [
        [x, y],
        [x + 23, y - 7, x + 46, y + 17, x + 36, y + 28],
      ],
      foam,
      1.8 + rand() * 3
    );
    dot(c, x + 36, y + 31, 2.4, foam);
  }
  for (let j = 0; j < 15; j++) {
    const w = series(129, (i) => [
      i * 8,
      477 +
        sin(i * 0.079 + 1.6) * 34 +
        sin(i * 0.169 + 0.04 * j) * 11 +
        j * 5 +
        sample(contour, i * 8) * 0.04,
    ]);
    if (j === 0) poly(c, [...w, [W, 570], [0, 570]], '#0b3258');
    stroke(w, j === 0 ? '#fce9c3' : j % 3 ? '#77b7c087' : '#cdedce95', j === 0 ? 3 : 1.35);
  }
  for (let i = 0; i < 266; i++) {
    const x = rand() * W,
      y = 470 + sin(x * 0.009875 + 1.6) * 34 + sin(x * 0.0211) * 11 + sample(contour, x) * 0.04;
    ellipse(c, x, y + rand() * 16, rand() * 8, 0.29 + rand() * 1.7, '#f9edc6d9', 0.15);
  }
  birds(c, d, 676, 79, 6, 14, '#164258');
  c.restore();
}

function leaf(c, x, y, dx, dy, width, ink, vein = true) {
  const n = Math.hypot(dx, dy) || 1;
  const a = (-dy * width) / n,
    b = (dx * width) / n;
  shape(
    c,
    [
      [x, y],
      [
        x + dx * 0.16 + a,
        y + dy * 0.16 + b,
        x + dx * 0.84 + a * 0.5,
        y + dy * 0.84 + b * 0.5,
        x + dx,
        y + dy,
      ],
      [x + dx * 0.5 - a, y + dy * 0.5 - b, x + dx * 0.18 - a * 0.54, y + dy * 0.18 - b * 0.54, x, y],
    ],
    ink
  );
  if (vein)
    line(
      c,
      [
        [x, y],
        [x + dx * 0.87, y + dy * 0.87],
      ],
      '#f2de9b8a',
      0.7
    );
}

function poppy(c, rand, x, y, r, color, tilt) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(r, r * (0.6 + 0.36 * rand()));
  const n = 5 + round(rand() * 2);
  for (let j = 0; j < n; j++) {
    const turn = (TAU * j) / n,
      s = 0.73 + 0.36 * rand();
    c.save();
    c.rotate(turn);
    c.scale(s, s);
    const g = ramp(c, -0.97, 0, ...color);
    shape(
      c,
      [
        [0, 0],
        [-0.44, -0.13, -0.78, -0.52, -0.52, -0.86],
        [-0.46, -0.95, -0.32, -1.06, -0.19, -0.98],
        [-0.09, -1.15, 0.13, -1.03, 0.21, -0.99],
        [0.48, -1.01, 0.57, -0.91, 0.59, -0.72],
        [0.58, -0.39, 0.29, -0.01, 0, 0],
      ],
      g
    );
    for (let k = 0; k < 11; k++) {
      const a = rand() - 0.5;
      curve(
        c,
        [
          [0, 0],
          [a * 0.65, -0.27, a * 0.84, -0.68 + rand() * 0.39],
        ],
        k % 3 ? '#6e241e38' : '#fcd89850',
        0.011
      );
    }
    c.restore();
  }
  ellipse(c, 0, 0, 0.24, 0.18, '#322e29', 0.38);
  for (let i = 0; i < 48; i++) {
    const a = TAU * rand(),
      k = rand() * 0.17 + 0.16;
    const v = cos(a) * k,
      u = sin(a) * k;
    line(
      c,
      [
        [v * 0.26, u * 0.26],
        [v, u],
      ],
      '#2e3831',
      0.011
    );
    dot(c, v, u, 0.015 + rand() * 0.021, i % 4 ? '#303530' : '#edbb4f');
  }
  dot(c, 0, 0, 0.084, '#c4a557');
  c.restore();
}
function daisy(c, rand, x, y, r, ink) {
  c.save();
  c.translate(x, y);
  c.rotate(rand() * PI);
  const n = 10 + floor(rand() * 8);
  for (let k = 0; k < n; k++) {
    c.rotate(TAU / n);
    ellipse(c, 0, -r * 0.5, r * (0.073 + 0.13 * rand()), r * (0.38 + 0.18 * rand()), ink, rand() * 0.08);
  }
  dot(c, 0, 0, r * 0.24, '#c67629');
  for (let i = 0; i < 16; i++)
    dot(c, r * 0.35 * (rand() - 0.5), r * 0.34 * (rand() - 0.5), r * 0.043, '#fbce63');
  c.restore();
}

function meadow(c, d) {
  const { cells, high, rand, strength, bright } = d;
  sky(c, d, '#e8e2c4', '#faf1d9', H);
  const sun = high.x < 512 ? 813 : 195;
  sunDisc(c, d, sun, 111, 49 + 18 * bright, '#e39c42');
  const layers = ['#d7c991', '#a6ae83', '#6b896c'];
  for (let k = 0; k < 3; k++) {
    const noise = noiseMountain(rand, 39, 6);
    silhouette(
      c,
      (x) => 296 + 65 * k + 42 * sin(0.007 * x + k * 0.81) - 24 * sin(x * 0.012 + k * 2) + noise(x),
      H,
      layers[k]
    );
  }
  const palette = [
    ['#ff7133', '#bf3227', '#711c2b'],
    ['#fba436', '#e66c23', '#a0321a'],
    ['#ef5734', '#b02624', '#6b2028'],
  ];
  const inks = ['#1a554b', '#2c644e', '#5f8352', '#456142', '#173c3d', '#7d913e'];
  const stems = series(302, (i) => {
    const x = rand() * 1090 - 32,
      p = cells[clamp(floor(x / 16), 0, 63)];
    return { x, y: mix(p.y + 34, H, rand() ** 0.72), p };
  });
  const events = [];
  for (const p of cells.filter((p) => p.on)) {
    const prev = events.at(-1);
    if (!prev || p.x - prev.x > 49) events.push(p);
    else if (p.energy + 0.032 * p.tine > prev.energy + 0.032 * prev.tine) events[events.length - 1] = p;
  }
  // Spent seed heads and tiny light-coloured blooms mark the softer notes.
  for (const { x, y, p } of stems) {
    const a = (p.bright - 0.52) * 84 + (rand() - 0.5) * 63,
      ink = inks[floor(rand() * inks.length)];
    const b = x + a * 0.89;
    curve(
      c,
      [
        [b, H + 11],
        [b + 24, y + 68, x, y],
      ],
      ink,
      0.52 + rand() * 1.66
    );
    if (rand() < 0.7) {
      const t = rand() * 0.6 + 0.2;
      const z = quad(H + 11, y + 68, y, t);
      leaf(c, quad(b, b + 24, x, t), z, (rand() - 0.48) * 113, -14 - rand() * 61, 2 + rand() * 9, ink);
    }
    if (rand() < 0.51) daisy(c, rand, x, y, 3 + rand() * 11, rand() < 0.5 ? '#f9eecf' : '#f9c447');
    else {
      for (let j = 0; j < 7; j++) {
        const v = (j - 3) * 3.5;
        line(
          c,
          [
            [x, y],
            [x + v, y - 17 + abs(v) * 0.5],
          ],
          ink,
          0.6
        );
        dot(c, x + v, y - 17 + abs(v) * 0.5, 1.15 + rand() * 1.88, rand() < 0.5 ? '#dcae4c' : '#fff3c9');
      }
    }
  }
  for (let n = 0; n < events.length; n++) {
    const p = events[n],
      x = p.x,
      y = p.y,
      stemTilt = 45 * (p.bright - 0.52) + 46 * (rand() - 0.5);
    const baseX = x + stemTilt,
      ink = inks[(n * 3 + 1) % inks.length],
      bend = 28 * sin(n * 3);
    curve(
      c,
      [
        [baseX, H + 14],
        [baseX + bend + 20, 408, x - 25, y + 45, x, y],
      ],
      ink,
      2.7
    );
    for (let i = 0; i < 7; i++) {
      const t = rand() * 0.74 + 0.08;
      const x0 = bez(x, x - 25, baseX + bend + 20, baseX, t),
        y0 = bez(y, y + 45, 408, H + 14, t);
      const dir = i % 2 ? 1 : -1;
      leaf(c, x0, y0, dir * (26 + 33 * rand()), -24 - 46 * rand(), 3 + 12 * rand(), ink);
    }
    const size = 20 + 20 * p.energy + 11 * rand() + 7 * (p.tine / 14);
    if (n % 4 === 1) daisy(c, rand, x, y, size * 0.84, '#fff6da');
    else poppy(c, rand, x, y, size, palette[(n + floor(p.bright * 3)) % 3], (rand() - 0.5) * 1.51);
  }
  for (let j = 0; j < 80; j++) {
    const x = W * rand(),
      y = H + rand() * 55;
    leaf(c, x, y, (rand() - 0.48) * 121, -40 - rand() * 102, rand() * 15 + 4, j % 3 ? '#194c43' : '#2f5942');
  }
  for (let j = 0; j < 73; j++) {
    const x = W * rand(),
      y = H - 52 * rand();
    if (j % 5 === 0) poppy(c, rand, x, y, rand() * 22 + 14, palette[j % 3], rand() - 0.5);
    else daisy(c, rand, x, y, 4 + rand() * 11, j % 2 ? '#f9e4ab' : '#e1a32a');
  }
  // One small butterfly for the strongest note and two fainter companions.
  for (let i = 0; i < 3; i++) {
    const x = clamp(high.x + sin(i * 17) * 156, 68, W - 69),
      y = clamp(high.y - 105 + cos(i * 11) * 42, 48, 195);
    const s = i === 0 ? 1 : 0.57;
    c.save();
    c.translate(x, y);
    c.rotate(-0.64 + i * 0.31);
    c.scale(s, s);
    for (const dir of [-1, 1]) {
      c.save();
      c.scale(dir, 1);
      shape(
        c,
        [
          [0, 0],
          [14, -31, 36, -26, 22, -8],
          [21, 1, 9, 3, 0, 1],
        ],
        '#2b4140'
      );
      shape(
        c,
        [
          [0, 2],
          [23, -12, 31, 10, 14, 15],
          [5, 19, 1, 14, 0, 2],
        ],
        '#3c5952'
      );
      ellipse(c, 14, -9, 11, 4, '#68a8a1', -0.85);
      line(
        c,
        [
          [0, -2],
          [6, -16],
        ],
        '#283331',
        0.76
      );
      c.restore();
    }
    ellipse(c, 0, 2, 2, 10, '#202e2b');
    c.restore();
  }
}

let grain;
function deckle(c, rand) {
  if (!grain) {
    grain = document.createElement('canvas');
    grain.width = grain.height = 328;
    const g = grain.getContext('2d', { willReadFrequently: true }),
      img = g.createImageData(328, 328);
    const random = rng(141);
    for (let i = 0; i < img.data.length; i += 4) {
      const value = random();
      img.data[i] = value < 0.53 ? 38 : 255;
      img.data[i + 1] = value < 0.53 ? 24 : 252;
      img.data[i + 2] = value < 0.53 ? 33 : 219;
      img.data[i + 3] = round(random() ** 2 * 25);
    }
    g.putImageData(img, 0, 0);
  }
  c.save();
  c.scale(0.6, 0.6);
  c.fillStyle = c.createPattern(grain, 'repeat');
  c.fillRect(0, 0, W / 0.6, H / 0.6);
  c.restore();
  for (let i = 0; i < 1510; i++) {
    const x = rand() * W,
      y = rand() * H,
      v = rand() * 4;
    line(
      c,
      [
        [x, y],
        [x + v, y + v * (rand() - 0.5)],
      ],
      i % 3 ? '#ffffde26' : '#12082227',
      rand() * 0.73 + 0.17
    );
  }
}
function seal(c) {
  c.save();
  c.translate(981, 502);
  c.rotate(-0.047);
  c.fillStyle = '#ba422b';
  c.beginPath();
  c.roundRect(-16, -16, 32, 32, 4);
  c.fill();
  c.strokeStyle = '#fff1cc';
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(-13.2, -13.2, 26.4, 26.4, 2);
  c.stroke();
  c.scale(0.44, 0.44);
  c.translate(-26, -22);
  curve(
    c,
    [
      [3, 27],
      [8, 26, 11, 13, 16, 13],
      [22, 13, 12, 38, 20, 38],
      [25, 38, 27, 6, 34, 6],
      [42, 6, 28, 36, 38, 34],
      [43, 33, 45, 23, 49, 22],
    ],
    '#fff1cc',
    4.25
  );
  c.restore();
}

function finishInk(c, d) {
  seal(c);
  c.save();
  if (d.code[0] === 'O') c.globalAlpha = 0.46;
  deckle(c, d.rand);
  c.restore();
}
export function paintPrint(canvas, code) {
  // Keep the thousands of ink paths off the live WebGL command queue. Only
  // the finished plate is composited on the accelerated animation surface.
  const c = canvas.getContext('2d', { willReadFrequently: true });
  const d = phaseInfo(code);
  c.save();
  c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  c.lineJoin = c.lineCap = 'round';
  if (code[0] === 'O') drawOrbit(c, d, finishInk);
  else {
    ({ R: mountains, T: tide, G: meadow })[code[0]](c, d);
    finishInk(c, d);
  }
  c.restore();
}

function brush(c, cells, t, signal) {
  const i = clamp(floor(t * 64), 0, 63);
  const x = clamp(t * W, 8, W - 8),
    heights = cells.map((p) => p.y);
  const y = sample(heights, x);
  const gold = '#fff1ac';
  const { seconds, duration, pressure, impulse } = signal || {
    seconds: t * 11,
    duration: 11,
    pressure: cells[i].energy,
    impulse: 0,
  };
  const length = clamp((W * 1.95) / duration, 46, 180);
  const trail = series(100, (j) => {
    const z = clamp(x - length + (length * j) / 99, 8, W - 8);
    return [z, sample(heights, z)];
  });
  const fade = c.createLinearGradient(x - length, 0, x, 0);
  fade.addColorStop(0, '#fff2af00');
  fade.addColorStop(1, gold);
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.shadowColor = '#5b350c94';
  c.shadowBlur = 3;
  line(c, trail, fade, 1.4 + pressure * 1.7);
  const size = 4.8 + pressure * 3.1 + impulse * 1.9;
  for (let k = max(0, i - 11); k <= i; k++) {
    const p = cells[k];
    if (!p.on || p.x > x) continue;
    const a = clamp(1 - (x - p.x) / length);
    dot(c, p.x, p.y, a * 4.4, gold);
  }
  // Time in seconds, rather than % of the song, keeps a drop in flight
  // for the same half second on a short melody and a five-minute track.
  c.shadowBlur = 0;
  for (let j = 0; j < 12; j++) {
    const age = ((seconds * 1.78 + j * 0.618034) % 1) * 0.56;
    if (age > seconds) continue;
    const pulse = signal?.sample?.((seconds - age) / duration) ?? { impulse, pressure };
    const fall = age * age * 148,
      dx = (1 - Math.exp(-age * 3)) / 3;
    const birth = clamp(x - (age * W) / duration, 8, W - 8);
    const speed = 40 + pulse.pressure * 37 + pulse.impulse * 55;
    const reach = 1 - age / 0.56;
    const vx = sin(j * 7.2) * speed,
      vy = -(0.77 + 0.54 * cos(j * 1.4)) * speed;
    c.globalAlpha = reach * clamp(0.17 + pulse.pressure * 0.8 + pulse.impulse);
    dot(
      c,
      birth + vx * dx,
      sample(heights, birth) + vy * age + fall,
      reach * (1.25 + 2 * pulse.impulse),
      gold
    );
  }
  c.globalAlpha = 1;
  c.shadowBlur = 0;
  ellipse(c, x, y, size * 1.8, size * 1.8, '#fff8c256');
  ellipse(c, x, y, size, size, '#fdf8dd', 0, '#6e451777', 0.86);
  dot(c, x, y, 3.2, '#c4492c');
  c.restore();
}

// A moving calligraphic tip follows the notes. Behind it, irregular, staggered
// brush edges lay down pigment at different speeds on the sky, land and water.
// All motion is a function of the audio clock, including backwards scrubbing.
export function easel(canvas) {
  const c = canvas.getContext('2d', { alpha: false });
  const plate = document.createElement('canvas');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let code = '',
    cells,
    orbit;
  function prepare(next) {
    if (code === next && plate.width === canvas.width && plate.height === canvas.height) return;
    code = next;
    orbit = null;
    cells = unpackPrint(code);
    plate.width = canvas.width;
    plate.height = canvas.height;
    paintPrint(plate, code);
  }
  function render(t = 1, ink = false, signal) {
    if (!code) return;
    c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    if (!ink || reduced.matches || t >= 1) {
      c.drawImage(plate, 0, 0, W, H);
      return;
    }
    if (code[0] === 'O') {
      orbit ??= orbitPlayback(canvas, phaseInfo(code), finishInk);
      orbit(c, t, signal);
      return;
    }
    const x = clamp(t) * W,
      cent = sample(
        cells.map((p) => p.y),
        x
      );
    const lift = clamp(t * 14) * clamp((1 - t) * 14);
    const strength = signal?.pressure ?? 0.48,
      hit = signal?.impulse ?? 0;
    c.fillStyle = '#faf4e3';
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 0.17;
    c.drawImage(plate, 0, 0, W, H);
    c.globalAlpha = 1;
    c.save();
    c.beginPath();
    c.moveTo(0, 0);
    for (let k = 0; k <= H; k += 2) {
      const d = k - cent,
        level = cells[floor((k * 63) / H)];
      const spread = abs(d) / H;
      const sway =
        14 * sin(k * 0.031) +
        8 * sin(k * 0.023 + x * 0.023) +
        5 * sin(k * 0.14 + 1.8 * level.bright) +
        2.8 * cos(k * 0.993);
      const reach = 12 + level.energy * 21 + strength * 11 + hit * 8;
      c.lineTo(x + lift * (reach + sway - 122 * spread), k);
    }
    c.lineTo(0, H);
    c.closePath();
    c.clip();
    c.drawImage(plate, 0, 0, W, H);
    c.restore();
    brush(c, cells, t, signal);
  }
  return { prepare, render };
}
