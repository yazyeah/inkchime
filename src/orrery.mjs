import { orbitCurve, orbitAnchor } from './orbit.mjs';

const tau = 2 * Math.PI,
  W = 1024,
  H = 544;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ink = [
  '#c0bfee',
  '#85bfff',
  '#77d6dc',
  '#96ebe2',
  '#baf7e4',
  '#f6e3b1',
  '#ffca91',
  '#ffab7d',
  '#ffa495',
  '#faab98',
];
const turnsPerCell = 128;

// The sky on the mechanical chart is a printed grid, separate from the
// Milky Way photograph used by the music box's full-screen night view.
function circle(c, x, y, r, hue) {
  c.fillStyle = hue;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}
function mark(c, x, y, r, color, bright) {
  c.save();
  c.translate(x, y);
  if (bright) {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 5 * r);
    g.addColorStop(0, color + '91');
    g.addColorStop(0.18, color + '46');
    g.addColorStop(1, color + '00');
    circle(c, 0, 0, 5 * r, g);
  }
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-r, 0);
  c.quadraticCurveTo(0, 0, 0, -r * 1.72);
  c.quadraticCurveTo(0, 0, r, 0);
  c.quadraticCurveTo(0, 0, 0, r * 1.72);
  c.quadraticCurveTo(0, 0, -r, 0);
  c.fill();
  circle(c, 0, 0, 0.32 * r, '#fff9df');
  c.restore();
}
function ring(c, rx, ry, tilt, color, width = 0.65) {
  c.beginPath();
  c.ellipse(W / 2, H / 2, rx, ry, tilt, 0, tau);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function chart(c, d) {
  const { rand, cells } = d;
  const sky = c.createRadialGradient(W * 0.48, H * 0.48, 0, W / 2, H / 2, 556);
  sky.addColorStop(0, '#152e4b');
  sky.addColorStop(0.55, '#112136');
  sky.addColorStop(0.9, '#0c1227');
  sky.addColorStop(1, '#0a1023');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  for (let k = 0; k < 2150; k++) {
    const x = W * rand(),
      y = H * rand();
    const r = 0.18 + rand() ** 6 * 1.31;
    circle(c, x, y, r, k % 6 ? '#d9e7ff5c' : '#ffdfaf75');
    if (r > 1.37 && k % 2) mark(c, x, y, rand() * 2.62 + 1, '#d3ecfa', true);
  }
  c.save();
  c.strokeStyle = '#f1d19d45';
  c.lineWidth = 0.62;
  c.setLineDash([2, 6]);
  for (const deg of [0, 0.28, -0.28, Math.PI / 2]) {
    c.beginPath();
    c.moveTo(512 - 570 * Math.cos(deg), 272 - 570 * Math.sin(deg));
    c.lineTo(512 + 570 * Math.cos(deg), 272 + 570 * Math.sin(deg));
    c.stroke();
  }
  c.setLineDash([]);
  ring(c, 472, 240, 0, '#e6bc8464');
  ring(c, 465, 236, 0, '#f7d59c23');
  ring(c, 446, 212, 0.1, '#aacfff31');
  ring(c, 446, 212, -0.1, '#aacfff31');
  for (let k = 0; k < 256; k++) {
    const a = (k * tau) / 256,
      co = Math.cos(a),
      si = Math.sin(a),
      p = cells[Math.floor(k / 4)];
    const r = k % 4 ? 3 : k % 16 ? 7 : 12;
    c.strokeStyle = k % 4 ? '#eacda65e' : '#eec790b3';
    c.beginPath();
    c.moveTo(512 + 472 * co, 272 + 240 * si);
    c.lineTo(512 + (472 + r) * co, 272 + (240 + r) * si);
    c.stroke();
    if (k % 4 === 0 && p.on)
      circle(
        c,
        512 + 459 * co,
        272 + 231 * si,
        p.energy * 1.4 + 0.64,
        p.bright > 0.55 ? '#a1dbe8' : '#ffca85'
      );
  }
  for (const [x, y] of [
    [512, 17],
    [512, 527],
    [22, 272],
    [1002, 272],
  ])
    mark(c, x, y, 5, '#ffdea3', true);
  c.restore();
}

// Draw complete cells into a retained plate. Only the current cell and tip
// change per frame. Rewinding reconstructs the exact same line by index.
function engraver(d) {
  const { cells } = d,
    pen = orbitCurve(cells);
  const offsets = [-0.96, -0.69, -0.44, -0.22, 0, 0.23, 0.45, 0.7, 0.97];
  const trails = offsets.map((offset) => {
    const n = cells.length * turnsPerCell;
    const v = new Float32Array(2 * (n + 1));
    for (let j = 0; j <= n; j++) {
      const [x, y] = pen(j / n, offset);
      v[j * 2] = x;
      v[j * 2 + 1] = y;
    }
    return v;
  });
  function pass(c, i, progress = 1) {
    if (i >= cells.length || progress <= 0) return;
    const start = turnsPerCell * i,
      end = start + Math.round(turnsPerCell * progress),
      p = cells[i];
    const reg = Math.round(((0.64 * p.tine) / 14 + 0.36 * p.bright) * (ink.length - 1));
    const hue = ink[reg];
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.lineJoin = 'round';
    c.lineCap = 'round';
    for (let lane = 0; lane < trails.length; lane++) {
      const points = trails[lane],
        strength = 1 - Math.abs(offsets[lane]);
      c.beginPath();
      c.moveTo(points[start * 2], points[2 * start + 1]);
      for (let j = start + 1; j <= end; j++) c.lineTo(points[j * 2], points[j * 2 + 1]);
      c.strokeStyle = ink[clamp(reg + Math.round(offsets[lane] * 2), 0, ink.length - 1)];
      c.lineWidth = 0.5 + 0.38 * p.energy + 0.23 * strength;
      c.globalAlpha = (0.065 + 0.34 * strength * strength) * (0.62 + 0.42 * p.energy);
      c.stroke();
      if (lane === 4) {
        c.globalAlpha = 0.043;
        c.lineWidth = 4.1;
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    if (progress >= 0.5 && p.on) {
      mark(c, p.x, p.y, p.attack ? 2.1 + p.energy * 3.15 : 1.8, hue, true);
      for (const n of p.harmony) {
        const [x, y] = orbitAnchor(p, n);
        circle(c, x, y, 1.5, '#ffeac2');
      }
    }
    c.restore();
  }
  return { pen, pass };
}
export function drawOrbit(c, d, finish) {
  chart(c, d);
  finish(c, d);
  const { pass } = engraver(d);
  for (let i = 0; i < 64; i++) pass(c, i);
}
export function orbitPlayback(canvas, d, finish) {
  const buffer = document.createElement('canvas');
  buffer.width = canvas.width;
  buffer.height = canvas.height;
  const staticInk = buffer.getContext('2d', { willReadFrequently: true });
  const { pass, pen } = engraver(d);
  let limit = -1;
  const base = document.createElement('canvas');
  base.width = buffer.width;
  base.height = buffer.height;
  const underlay = base.getContext('2d', { willReadFrequently: true });
  underlay.setTransform(base.width / W, 0, 0, base.height / H, 0, 0);
  underlay.lineJoin = underlay.lineCap = 'round';
  chart(underlay, d);
  finish(underlay, d);
  staticInk.setTransform(base.width / W, 0, 0, base.height / H, 0, 0);
  return function draw(c, time, expression) {
    const where = clamp(time * 64, 0, 64),
      n = Math.floor(where);
    if (limit < 0 || n < limit) {
      staticInk.drawImage(base, 0, 0, W, H);
      limit = 0;
    }
    while (limit < n) {
      pass(staticInk, limit);
      limit++;
    }
    c.drawImage(buffer, 0, 0, W, H);
    pass(c, n, where - n);
    const [x, y] = pen(time);
    c.save();
    c.globalCompositeOperation = 'lighter';
    // A short, fading pen trail keeps fast turns legible on a small screen.
    const past = Math.min(time, 0.078 / (expression?.duration || 11), 0.014);
    const first = pen(time - past);
    const glow = c.createLinearGradient(first[0], first[1], x, y);
    glow.addColorStop(0, '#ffc57300');
    glow.addColorStop(1, '#ffcd85d6');
    c.beginPath();
    c.moveTo(...first);
    for (let i = 1; i <= 40; i++) c.lineTo(...pen(time - past + (past * i) / 40));
    c.strokeStyle = glow;
    c.lineWidth = 1.9;
    c.stroke();
    const hot = expression?.impulse ?? 0.55,
      r = 5.4 + hot * 3.4;
    mark(c, x, y, r, '#ffe6ae', true);
    c.strokeStyle = '#f9d898b3';
    c.lineWidth = 0.9;
    c.beginPath();
    c.arc(x, y, r * 1.52, 0, tau);
    c.stroke();
    c.restore();
  };
}
