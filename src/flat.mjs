import { TINES, wrap, FINISHES } from './score.mjs';

// A working plan view for browsers that cannot create a WebGL 2 context.
export function flatStage(canvas, callbacks) {
  const ctx = canvas.getContext('2d');
  let pins = [],
    body = '',
    ink = '',
    chosen = null,
    opened = 0,
    last,
    dirty = true;
  let drag = null;
  const resize = () => {
    canvas.width = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio));
    canvas.height = Math.round(canvas.clientHeight * Math.min(2, devicePixelRatio));
    dirty = true;
  };
  resize();
  new ResizeObserver(resize).observe(canvas);
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e.clientY;
    callbacks.start();
  };
  canvas.onpointermove = (e) => {
    if (drag === null) return;
    callbacks.turn((drag - e.clientY) / canvas.clientHeight);
    drag = e.clientY;
  };
  canvas.onlostpointercapture = () => {
    drag = null;
    callbacks.stop();
  };
  function block(x, y, w, h, r, paint) {
    ctx.fillStyle = paint;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function grad(y, h, colors) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function draw(phase, now, period, playing) {
    if (!playing && last === phase && !dirty) return;
    dirty = false;
    last = phase;
    const scale = Math.min(canvas.width / 860, canvas.height / 570);
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2 - 430 * scale, canvas.height / 2 - 285 * scale);
    ctx.clearRect(-3000, -3000, 7000, 7000);
    ctx.shadowColor = '#5a3c2c50';
    ctx.shadowBlur = 30 * scale;
    ctx.shadowOffsetY = 15 * scale;
    block(80, 83, 628, 420, 32, body);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    block(96, 99, 596, 352, 20, '#f3e7cf');
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.font = 'bold 25px Georgia';
    ctx.fillText('Inkchime', 393, 484);
    ctx.save();
    ctx.translate(0, -opened * 60);
    block(153, 124, 464, 203, 16, '#59422f');
    block(170, 116, 430, 204, 10, grad(116, 204, ['#88521e', '#ffe8b0', '#bf8547', '#f8c774', '#945c24']));
    for (const p of pins) {
      const d = wrap(p.phase - phase);
      if (d > 0.5) continue;
      const x = 189 + 28 * p.tine,
        y = 217 + 90 * Math.cos(d * Math.PI * 2);
      block(x - 5, y - 4, 10, 10, 4, p === chosen ? '#ef4126' : '#754210');
      block(x - 4, y - 5, 8, 7, 4, p === chosen ? '#ef4126' : '#ffefbf');
    }
    ctx.restore();
    for (let i = 0; i < TINES; i++) {
      const active = pins.some(
        (p) => p.tine === i && (p === chosen || wrap(phase - p.phase) * period < 0.2)
      );
      block(
        178 + 28 * i,
        312 + opened * 26,
        22,
        87,
        3,
        active ? '#ef734a' : grad(316, 90, ['#726f69', '#fff', '#aaaca8'])
      );
    }
    block(154, 394, 461, 31, 6, '#3d3a34');
    block(625, 233, 126, 12, 5, '#6a4a26');
    const y = 239 + 85 * Math.cos(phase * 8 * Math.PI);
    block(741, Math.min(y, 239) - 8, 17, Math.abs(y - 239) + 16, 8, '#bf843c');
    block(750, y - 13, 67, 26, 12, body);
  }
  return {
    draw,
    zoom() {},
    pluck() {},
    setSong(song, notes) {
      pins = notes;
      body = FINISHES[song.finish].body;
      ink = FINISHES[song.finish].print;
      dirty = true;
    },
    view(name) {
      opened = Number(name === 'exploded');
      dirty = true;
    },
    select(pin) {
      chosen = pin;
      dirty = true;
    },
  };
}
