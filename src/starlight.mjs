import { clamp, wrap, STEPS } from './score.mjs';
import { randomStream } from './atelier.mjs';
import { pen } from './paper.mjs';
import { galaxy } from './galaxy.mjs';
import { linesFor } from './imprint.mjs';

function halo(ctx, x, y, r, rgb, opacity) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(' + rgb + ',' + opacity + ')');
  g.addColorStop(0.22, 'rgba(' + rgb + ',' + opacity * 0.42 + ')');
  g.addColorStop(1, 'rgba(' + rgb + ',0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function star(c, x, y, r, rgb) {
  c.fillStyle = 'rgb(' + rgb + ')';
  c.beginPath();
  c.moveTo(x - r * 0.87, y);
  c.quadraticCurveTo(x, y, x, y - r * 1.35);
  c.quadraticCurveTo(x, y, x + r * 0.87, y);
  c.quadraticCurveTo(x, y, x, y + r * 1.35);
  c.quadraticCurveTo(x, y, x - r * 0.87, y);
  c.fill();
}

function landscape(c, w, h, rand, dots) {
  const gradient = c.createLinearGradient(0, 0, 0, h);
  for (const [y, color] of [
    [0, '#020713'],
    [0.26, '#050f26'],
    [0.52, '#122847'],
    [0.665, '#815764'],
    [0.73, '#df9869'],
    [0.75, '#344264'],
    [0.88, '#0e1a32'],
    [1, '#070c19'],
  ])
    gradient.addColorStop(y, color);
  c.fillStyle = gradient;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'screen';
  halo(c, 0.37 * w, 0.47 * h, 0.47 * h, '32,68,131', 0.32);
  halo(c, 0.86 * w, 0.43 * h, 0.46 * h, '88,52,90', 0.35);
  galaxy(c, w, h, dots, halo);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  // Four ridgelines at different distances, with correlated roughness at
  // several scales. Mirror their silhouettes into the band of still water.
  const horizon = 0.746 * h;
  for (let j = 0; j < 4; j++) {
    const offsets = Array.from({ length: 7 }, () => rand() * 6.28);
    const coast = [];
    const dx = Math.max(1, w / 1720);
    for (let x = 0; x < w + dx; x += dx) {
      const v = x / w;
      let y = h * (0.666 + 0.024 * j - 0.05 * Math.pow(Math.abs(2 * v - 1), 1.35));
      for (let k = 0; k < 7; k++)
        y += (Math.sin((11 + j * 5) * v * 2 ** k + offsets[k]) * 0.034 * h) / 2 ** k;
      y += (rand() - 0.5) * h * 0.003;
      coast.push([x, Math.min(y, horizon)]);
    }
    c.fillStyle = ['#453e60', '#2a2b4d', '#171f3b', '#0e172c'][j];
    for (const sign of [1, -1]) {
      c.beginPath();
      c.moveTo(0, horizon);
      for (const [x, y] of coast) c.lineTo(x, horizon + sign * (y - horizon) + (sign < 0 ? rand() * 3 : 0));
      c.lineTo(w, horizon);
      c.closePath();
      c.globalAlpha = sign > 0 ? 0.67 + j * 0.093 : 0.28;
      c.fill();
    }
  }
  c.globalAlpha = 1;
  for (let i = 0; i < w * 0.74; i++) {
    c.fillStyle = 'rgba(152,191,255,' + rand() * 0.104 + ')';
    c.fillRect(rand() * w, horizon + rand() * h * 0.118, rand() * 42, 0.33 + rand() * 0.68);
  }
  c.save();
  c.translate(w / 2, 0.826 * h);
  c.scale(1, 0.153);
  halo(c, 0, 0, Math.min(w * 0.42, h * 0.6), '225,170,108', 0.52);
  c.restore();
}

export function constellation(song, pins, onClose, t) {
  const wrapper = document.createElement('div');
  wrapper.className = 'dusk';
  const base = document.createElement('canvas'),
    signals = document.createElement('canvas');
  const close = document.createElement('button');
  close.className = 'leave-night';
  close.textContent = t('Return to daylight', '回到白天');
  close.addEventListener('click', onClose);
  const title = document.createElement('span');
  title.className = 'star-title';
  title.textContent = song.title;
  wrapper.append(base, signals);
  document.querySelector('#app').prepend(wrapper);
  document.querySelector('header').append(title, close);
  const dots = [];
  const art = [...(song.duet ? linesFor(song.duet) : []), ...linesFor(song)];
  let loX = 1024,
    hiX = 0,
    loY = 544,
    hiY = 0;
  for (const line of art)
    for (const [x, y] of line) {
      loX = Math.min(loX, x);
      loY = Math.min(loY, y);
      hiX = Math.max(hiX, x);
      hiY = Math.max(hiY, y);
    }
  let w = 0,
    h = 0,
    scale,
    dx,
    dy;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const signal = signals.getContext('2d');
  function resize() {
    const ratio = Math.min(devicePixelRatio, 2.7);
    w = wrapper.clientWidth;
    h = wrapper.clientHeight;
    const rand = randomStream(486);
    signals.width = base.width = Math.floor(w * ratio);
    signals.height = base.height = Math.floor(h * ratio);
    const ctx = base.getContext('2d');
    for (const c of [signal, ctx]) c.setTransform(ratio, 0, 0, ratio, 0, 0);
    dots.length = 0;
    landscape(ctx, w, h, rand, dots);
    scale = Math.min(
      (w * (w < 720 ? 0.87 : 0.59)) / Math.max(530, hiX - loX),
      (h * (w < 720 ? 0.325 : 0.294)) / Math.max(165, hiY - loY)
    );
    dx = w / 2 - ((loX + hiX) / 2) * scale;
    dy = h * (w < 720 ? 0.288 : 0.251) - ((loY + hiY) / 2) * scale;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(scale, scale);
    ctx.shadowBlur = 12 * ratio;
    ctx.lineJoin = 'round';
    if (song.duet) {
      ctx.shadowColor = '#ffa259';
      const orbit = song.duet.art?.startsWith('O');
      pen(ctx, linesFor(song.duet), orbit ? '#ffcd8fc2' : '#ffcd8fe6', (orbit ? 0.85 : 1.67) / scale);
    }
    ctx.shadowColor = song.duet ? '#61aafa' : '#ffbb60';
    const orbit = song.art?.startsWith('O');
    pen(
      ctx,
      linesFor(song),
      song.duet ? '#9dd7ffff' : orbit ? '#ffe9b9b0' : '#ffe9b9dd',
      (orbit ? 0.91 : 1.74) / scale
    );
    ctx.restore();
    for (const p of pins) {
      const x = p.x * scale + dx,
        y = p.y * scale + dy;
      halo(ctx, x, y, 16, p.original || !song.duet ? '255,192,82' : '108,194,255', 0.56);
      star(ctx, x, y, w < 590 ? 2.8 : 4.4, '255,249,224');
    }
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(wrapper);
  let prev = -1;
  function draw(phase, now, playing) {
    if (reduced && prev === phase) return;
    prev = phase;
    signal.clearRect(0, 0, w, h);
    for (const p of dots) {
      signal.globalAlpha = 0.52 + 0.46 * Math.sin(p.f + now * 1.28);
      star(signal, p.x, p.y, p.r, p.color);
    }
    signal.globalAlpha = 1;
    if (!playing && (phase <= 0 || phase >= 1)) return;
    signal.globalCompositeOperation = 'lighter';
    for (const pin of pins) {
      const diff = wrap(phase - pin.phase) * STEPS;
      if (diff > 3.4) continue;
      const k = Math.exp(-1.04 * diff);
      const x = pin.x * scale + dx,
        y = pin.y * scale + dy;
      const amber = pin.original || !song.duet;
      const col = amber ? '254,156,64' : '72,171,250';
      halo(signal, x, y, 68 * k + 21, col, 0.76 * k);
      star(signal, x, y, (w < 620 ? 10 : 19) * k + 2, amber ? '255,244,195' : '188,231,255');
      if (!reduced)
        for (let i = 0; i < 13; i++) {
          const a = i * 2.4 + pin.tine * 0.3;
          const reach = (1 - k) * (24 + 18 * Math.sin(i * 1.4));
          const sx = x + reach * Math.cos(a),
            sy = y + reach * Math.sin(a) + 2 * diff ** 2;
          star(signal, sx, sy, k * 2.65, col);
        }
    }
    signal.globalCompositeOperation = 'source-over';
  }
  close.focus({ preventScroll: true });
  return {
    draw,
    dispose() {
      observer.disconnect();
      wrapper.remove();
      close.remove();
      title.remove();
    },
  };
}
