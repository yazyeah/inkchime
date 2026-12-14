import {
  clamp,
  WIDTH,
  HEIGHT,
  TINES,
  STEPS,
  FINISHES,
  keepInk,
  slotsFor,
  segmentDistance,
  pinPhase,
} from './score.mjs';
import { MAX_STROKES, MAX_POINTS } from './postcard.mjs';
import { linesFor, unpackPrint } from './imprint.mjs';
import { orbitCurve } from './orbit.mjs';
import { easel, paintPrint } from './music-art.mjs';

export function pen(ctx, strokes, color, weight = 5.7) {
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = weight;
  for (const line of strokes) {
    if (line.length === 1) {
      ctx.beginPath();
      ctx.arc(...line[0], weight, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(...line[0]);
    for (let i = 1; i < line.length - 1; i++) {
      const [x, y] = line[i],
        [u, v] = line[i + 1];
      const f = Math.min(0.28, 4 / (Math.hypot(x - u, y - v) || 1));
      ctx.quadraticCurveTo(x, y, x + (u - x) * f, y + (v - y) * f);
    }
    ctx.lineTo(...line.at(-1));
    ctx.stroke();
  }
}

function dot(c, x, y, r, ink) {
  c.fillStyle = ink;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

export function thumbnail(canvas, song, color) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  pen(ctx, song.strokes, color, 12);
}

function pinPoint(pin, inspect) {
  if (!inspect) return [pin.x, pin.y];
  return [pin.phase * WIDTH, HEIGHT - ((pin.tine + 0.5) * HEIGHT) / TINES];
}

function traceImage(ctx, image) {
  const factor = 0.9 * Math.min(WIDTH / image.width, HEIGHT / image.height);
  const w = image.width * factor,
    h = image.height * factor;
  ctx.drawImage(image, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
}

export class Paper {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.events = handlers;
    this.tool = 'pen';
    this.keyboard = null;
    this.base = document.createElement('canvas');
    this.resize = () => {
      const dpr = Math.min(3, Math.max(1, devicePixelRatio));
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width === w && canvas.height === h && this.base.width === w && this.base.height === h) return;
      canvas.width = this.base.width = w;
      canvas.height = this.base.height = h;
      this.changed = true;
      // ResizeObserver runs after animation frames. A resized bitmap is blank
      // until painted, so restore the current stroke before the next composite.
      if (this.song && w > 1 && h > 1) this.paint(this.last ?? 0, false, this.selected, this.reveal);
    };
    this.resize();
    const invalidate = () => {
      this.changed = true;
      this.artCache = null;
    };
    canvas.addEventListener('contextrestored', invalidate);
    this.base.addEventListener('contextrestored', invalidate);
    new ResizeObserver(this.resize).observe(canvas);
    canvas.addEventListener('pointerdown', (e) => this.begin(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.end(e));
    canvas.addEventListener('pointercancel', (e) => this.end(e, true));
    canvas.addEventListener('lostpointercapture', (e) => this.end(e, true));
    canvas.addEventListener('keydown', (e) => this.key(e));
    canvas.addEventListener('blur', () => {
      this.keyboard = null;
      this.changed = true;
    });
  }
  setSong(song, pins, part = 'both') {
    if (this.steps !== slotsFor(song)) this.keyboard = null;
    this.steps = slotsFor(song);
    this.song = song;
    this.pins = pins;
    this.part = part;
    this.changed = true;
  }
  setMode(inspect, tool) {
    this.inspect = inspect;
    this.tool = tool;
    this.canvas.dataset.tool = inspect ? 'select' : tool;
    this.changed = true;
  }
  setPhoto(image) {
    if (this.photo && this.photo !== image) this.photo.close?.();
    this.photo = image;
    this.changed = true;
  }
  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    return [
      Math.round(WIDTH * clamp((event.clientX - rect.left) / rect.width, 0, 1)),
      Math.round(HEIGHT * clamp((event.clientY - rect.top) / rect.height, 0, 1)),
    ];
  }
  key(e) {
    const allowed = ['Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    if (!allowed.includes(e.key)) return;
    e.preventDefault();
    if (this.inspect) {
      const delta = ['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : e.key === 'Enter' ? 0 : -1;
      const i = Math.max(0, this.pins.indexOf(this.selected));
      if (this.pins.length) this.events.pick(this.pins[(i + delta + this.pins.length) % this.pins.length]);
      return;
    }
    if (!this.keyboard) this.keyboard = [this.steps / 2 - 1, 7];
    const [i, j] = this.keyboard;
    const x = Math.round(pinPhase(i, this.steps) * WIDTH),
      y = Math.round((j * HEIGHT) / (TINES - 1));
    if (e.key === 'Enter') {
      this.events.unlock();
      if (this.tool === 'pen') this.commit([[x, y]]);
      else {
        this.hidden = new Set();
        this.erase([x, y]);
        this.events.commit(this.visibleLines());
        this.hidden = null;
      }
    } else {
      this.keyboard = [
        clamp(i + Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'), 0, this.steps - 1),
        clamp(j + Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp'), 0, TINES - 1),
      ];
    }
    this.changed = true;
  }
  begin(e) {
    if (this.dragging !== undefined || e.button !== 0) return;
    this.keyboard = null;
    const [x, y] = this.point(e);
    if (this.inspect) {
      let closest = null,
        distance = Infinity;
      for (const pin of this.pins) {
        const [u, v] = pinPoint(pin, true);
        const d = Math.hypot(u - x, v - y);
        if (d < distance) {
          distance = d;
          closest = pin;
        }
      }
      if (closest) this.events.pick(closest);
      return;
    }
    this.events.unlock();
    this.canvas.setPointerCapture(e.pointerId);
    this.dragging = e.pointerId;
    this.live = [];
    this.hidden = new Set();
    this.append([x, y]);
  }
  append(point) {
    if (this.live.length >= 8192) this.live = this.live.filter((_, i) => !(i % 2) || i === 8191);
    const last = this.live.at(-1);
    if (last && point[0] === last[0] && point[1] === last[1]) return;
    this.live.push(point);
    if (this.tool === 'erase') this.erase(point);
    else this.events.preview(point, last);
    this.changed = true;
  }
  move(e) {
    if (e.pointerId !== this.dragging) return;
    const events = e.getCoalescedEvents?.();
    for (const item of events?.length ? events : [e]) this.append(this.point(item));
  }
  visibleLines() {
    if (!this.hidden?.size) return this.song.strokes;
    return this.song.strokes.filter((_, i) => !this.hidden.has(i));
  }
  erase(point) {
    const tolerance = clamp((11 * WIDTH) / this.canvas.clientWidth, 15, 42);
    this.song.strokes.forEach((line, i) => {
      if (this.hidden.has(i)) return;
      for (let j = 0; j < line.length; j++) {
        if (segmentDistance(point, line[j], line[j + 1] || line[j]) < tolerance) {
          this.hidden.add(i);
          break;
        }
      }
    });
  }
  end(e, cancel = false) {
    if (e.pointerId !== this.dragging) return;
    this.dragging = undefined;
    if (!cancel) {
      this.append(this.point(e));
      if (this.tool === 'pen') {
        const budget = MAX_POINTS - this.song.strokes.reduce((sum, line) => sum + line.length, 0);
        this.commit(keepInk(this.live, budget));
      } else if (this.hidden.size) this.events.commit(this.visibleLines());
    }
    this.hidden = null;
    this.live = null;
    this.changed = true;
  }
  commit(line) {
    const original = this.song.strokes;
    if (
      !line.length ||
      original.length >= MAX_STROKES ||
      original.reduce((sum, l) => sum + l.length, line.length) > MAX_POINTS
    ) {
      this.events.full();
      return;
    }
    this.events.commit([...original, line]);
  }
  prepare() {
    const c = this.base.getContext('2d', { willReadFrequently: true });
    c.setTransform(this.base.width / WIDTH, 0, 0, this.base.height / HEIGHT, 0, 0);
    c.clearRect(0, 0, WIDTH, HEIGHT);
    const ink = FINISHES[this.song.finish].ink;
    if (this.photo && !this.inspect) {
      c.globalAlpha = 0.28;
      traceImage(c, this.photo);
      c.globalAlpha = 1;
    }
    const first = this.song.duet;
    const originalInk = first && FINISHES[first.finish].ink;
    const code = first?.art || this.song.art;
    if (!code) this.artCache = null;
    if (this.inspect) {
      for (let y = 0; y < TINES; y++)
        for (let x = 0; x < this.steps; x++)
          dot(
            c,
            pinPhase(x, this.steps) * WIDTH,
            ((y + 0.5) * HEIGHT) / TINES,
            x % 4 === 0 ? 2.8 : 1.9,
            '#d0cbc2'
          );
      if (first) pen(c, linesFor(first), originalInk + '43', 4.3);
      pen(c, linesFor(this.song), ink + '43', 4.3);
      for (const pin of this.pins)
        dot(c, ...pinPoint(pin, true), this.steps === STEPS ? 8.8 : 6.6, pin.original ? originalInk : ink);
    } else {
      if (code) {
        if (this.artCache?.code !== code) {
          const art = document.createElement('canvas');
          art.width = 1536;
          art.height = 816;
          paintPrint(art, code);
          const orbit = code[0] === 'O' ? orbitCurve(unpackPrint(code)) : null;
          this.artCache = { code, art, orbit };
        }
        // A thin warm keyline keeps a drawn reply legible against dark ink.
        if (first) pen(c, first.strokes, '#fff6dba8', 9);
        pen(c, this.visibleLines(), '#fff6dba8', 9);
        if (this.live?.length && this.tool === 'pen') pen(c, [this.live], '#fff6dba8', 9);
      }
      if (first) pen(c, first.strokes, originalInk + (this.part === 'reply' ? '40' : ''));
      pen(c, this.visibleLines(), ink + (this.part === 'original' ? '40' : ''));
      if (this.live?.length && this.tool === 'pen') pen(c, [this.live], ink);
    }
  }
  paint(phase, moving, selected, reveal = false) {
    if (
      !this.song ||
      (!this.changed &&
        !moving &&
        phase === this.last &&
        selected === this.selected &&
        reveal === this.reveal)
    )
      return;
    if (this.changed) this.prepare();
    this.selected = selected;
    this.changed = false;
    this.last = phase;
    this.reveal = reveal;
    const c = this.ctx,
      W = this.canvas.width,
      H = this.canvas.height;
    const ink = FINISHES[this.song.finish].ink;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    const picture = !this.inspect && this.artCache;
    if (picture) {
      c.globalAlpha = this.part === 'reply' ? 0.32 : 1;
      if (reveal && phase < 1) {
        if (!picture.scene) {
          const preview = document.createElement('canvas');
          preview.width = 1024;
          preview.height = 544;
          picture.scene = easel(preview);
          picture.scene.prepare(picture.code);
          picture.preview = preview;
        }
        picture.scene.render(phase, true);
        c.drawImage(picture.preview, 0, 0, W, H);
      } else c.drawImage(picture.art, 0, 0, W, H);
      c.globalAlpha = 1;
    }
    c.save();
    if (reveal) {
      c.beginPath();
      c.rect(0, 0, W * phase, H);
      c.clip();
    }
    c.drawImage(this.base, 0, 0);
    c.restore();
    c.setTransform(W / WIDTH, 0, 0, H / HEIGHT, 0, 0);
    if (moving || (phase > 0 && phase < 1 && !reveal)) {
      if (picture?.orbit && !reveal && this.part !== 'reply') {
        const [x, y] = picture.orbit(phase);
        dot(c, x, y, 24, '#ffd98b72');
        dot(c, x, y, 10, '#fff3c8');
      }
      if (
        !picture ||
        this.song.strokes.length ||
        this.song.duet?.strokes.length ||
        (!reveal && !picture.orbit)
      ) {
        const px = phase * WIDTH;
        const fade = c.createLinearGradient(px - 72, 0, px, 0);
        fade.addColorStop(0, ink + '00');
        fade.addColorStop(1, ink + '19');
        c.fillStyle = fade;
        c.fillRect(px - 72, 0, 72, HEIGHT);
        c.fillStyle = ink;
        c.fillRect(px - 1.3, 0, 2.6, HEIGHT);
        dot(c, px, 1, 6, ink);
      }
      for (const pin of this.pins) {
        const difference = (phase - pin.phase) * STEPS;
        if (difference < 0 || difference > 0.89) continue;
        const [x, y] = pinPoint(pin, this.inspect);
        const color = pin.original ? FINISHES[this.song.duet.finish].ink : ink;
        dot(c, x, y, 17 + difference * 21, color + '36');
        dot(c, x, y, 12, color);
        dot(c, x, y, 5.3, '#fff');
      }
    }
    if (selected && this.inspect) {
      const [x, y] = pinPoint(selected, true);
      c.strokeStyle = '#27251f';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x, y, 15, 0, Math.PI * 2);
      c.stroke();
    }
    if (this.keyboard) {
      c.lineWidth = 4;
      c.strokeStyle = '#17191f';
      c.strokeRect(
        pinPhase(this.keyboard[0], this.steps) * WIDTH - 10,
        (this.keyboard[1] * HEIGHT) / (TINES - 1) - 10,
        20,
        20
      );
    }
  }
}

export function transportArt(canvas, pins, ink, originalInk) {
  const density = Math.max(1, devicePixelRatio);
  canvas.width = Math.max(1, Math.round(canvas.clientWidth * density));
  canvas.height = Math.max(1, Math.round(canvas.clientHeight * density));
  const plot = canvas.getContext('2d');
  const W = canvas.width,
    H = canvas.height;
  const cache = document.createElement('canvas');
  cache.width = W;
  cache.height = H;
  const c = cache.getContext('2d');
  const steps = pins[0]?.steps ?? STEPS;
  const size = W / steps;
  const unit = H / (TINES + 1);
  for (let i = 0; i < steps; i++) {
    dot(c, size * (i + 0.5), H * 0.5, Math.min(1.4 * density, size * 0.11), '#d2cdc4');
  }
  for (const { step, tine, original } of pins) {
    c.fillStyle = originalInk ? (original ? originalInk : ink) : '#6f6c67';
    c.beginPath();
    c.roundRect(
      (step + 0.12) * size,
      H - (tine + 1.4) * unit,
      size * 0.76,
      Math.max(2 * density, unit * 1.29),
      1.5 * density
    );
    c.fill();
  }
  return (phase) => {
    plot.clearRect(0, 0, W, H);
    plot.drawImage(cache, 0, 0);
    if (!originalInk) {
      plot.globalCompositeOperation = 'source-in';
      plot.fillStyle = ink;
      plot.fillRect(0, 0, W * phase, H);
      plot.globalCompositeOperation = 'source-over';
      plot.drawImage(cache, Math.round(W * phase), 0, W - W * phase, H, W * phase, 0, W - W * phase, H);
    }
    plot.fillStyle = ink;
    plot.fillRect(clamp(W * phase, 0, W - 2 * density), 0, 2 * density, H);
  };
}
