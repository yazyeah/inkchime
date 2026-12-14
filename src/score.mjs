import { DETAIL, printNotes } from './imprint.mjs';
export const STEPS = 32;
export const slotsFor = (layer) => (layer?.steps === DETAIL ? DETAIL : STEPS);
const gapFor = (steps) => (steps === DETAIL ? 4 : 3);
export const TINES = 15;
export const WIDTH = 1024;
export const HEIGHT = 544;
export const SCALES = {
  sun: { en: 'C major', zh: 'C 大调', keys: [0, 2, 4, 5, 7, 9, 11], root: 60 },
  dew: { en: 'A minor pent.', zh: 'A 小调五声', keys: [0, 3, 5, 7, 10], root: 57 },
  haze: { en: 'D sus', zh: 'D 悬挂', keys: [0, 2, 5, 7, 9], root: 62 },
  sea: { en: 'F major pent.', zh: 'F 大调五声', keys: [0, 2, 4, 7, 9], root: 65 },
};
export const FINISHES = {
  poppy: { en: 'Poppy', zh: '朱红', body: '#d9462c', ink: '#db4c2d', print: '#fff2da' },
  kelp: { en: 'Juniper', zh: '松绿', body: '#256254', ink: '#247462', print: '#f7ebbf' },
  iris: { en: 'Cobalt', zh: '钴蓝', body: '#3359ae', ink: '#355ac9', print: '#f6edda' },
  oat: { en: 'Porcelain', zh: '暖瓷', body: '#ede2c7', ink: '#906142', print: '#493625' },
};
export const clamp = (value, a, b) => Math.min(b, Math.max(a, value));
export const wrap = (value) => value - Math.floor(value);
export const cycleTime = (bpm) => (STEPS * 30) / bpm;
export const pinPhase = (step, steps = STEPS) => (step + 0.5) / steps;

export function midiFor(tine, scale) {
  const { root, keys } = SCALES[scale];
  return root + 12 * Math.floor(tine / keys.length) + keys[tine % keys.length];
}
export function noteName(tine, scale) {
  const note = midiFor(tine, scale);
  return (
    ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][note % 12] + (Math.floor(note / 12) - 1)
  );
}

// The pin rack samples vertical intersections at equal angular distances.
// Keep separate crossings of a loop (e.g. the two edges of a heart).
function intersections(line, steps) {
  const result = [];
  let lo = WIDTH,
    hi = 0;
  if (steps === DETAIL)
    for (const [x] of line) {
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
  for (let i = 1; i < line.length; i++) {
    let [x0, y0] = line[i - 1];
    let [x1, y1] = line[i];
    if (x0 > x1) {
      [x0, x1] = [x1, x0];
      [y0, y1] = [y1, y0];
    }
    if (x0 === x1) continue;
    const begin = Math.max(0, Math.ceil((x0 * steps) / WIDTH - 0.5));
    for (let step = begin; step < steps; step++) {
      const x = pinPhase(step, steps) * WIDTH;
      if (x > x1) break;
      result.push({ step, x, y: y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) });
    }
  }
  // An almost vertical flourish occupies just one angular cell. In fine
  // mode let it lift a chord, retaining the real high and low ink points.
  if (steps === DETAIL && hi - lo < WIDTH / steps && line.length > 1) {
    const step = Math.min(steps - 1, Math.floor(((lo + hi) * steps) / (2 * WIDTH)));
    let top = line[0],
      bottom = top;
    for (const p of line) {
      if (p[1] < top[1]) top = p;
      if (p[1] > bottom[1]) bottom = p;
    }
    if (bottom[1] - top[1] > HEIGHT / 8) {
      const y = (bottom[1] + top[1]) / 2;
      let x = (bottom[0] + top[0]) / 2;
      for (let n = 1; n < line.length; n++) {
        const [a, b] = line[n - 1],
          [c, d] = line[n];
        if ((b - y) * (d - y) <= 0 && b !== d) {
          x = a + ((c - a) * (y - b)) / (d - b);
          break;
        }
      }
      result.push({ step, x: top[0], y: top[1] }, { step, x, y }, { step, x: bottom[0], y: bottom[1] });
    }
  }
  // A dot or a stroke in the gap between two slots still makes a note.
  if (result.length === 0 && line.length) {
    const [x, y] = line[Math.floor(line.length / 2)];
    result.push({ step: Math.min(steps - 1, Math.floor((x * steps) / WIDTH)), x, y });
  }
  return result;
}

export function score(strokes, steps = STEPS) {
  if (steps !== STEPS && steps !== DETAIL) throw new RangeError('Unsupported grid');
  const gap = gapFor(steps);
  const columns = Array.from({ length: steps }, () => new Map());
  for (const stroke of strokes) {
    for (const hit of intersections(stroke, steps)) {
      const tine = clamp(Math.round((1 - hit.y / HEIGHT) * (TINES - 1)), 0, TINES - 1);
      const column = columns[hit.step];
      if (!column.has(tine)) column.set(tine, { ...hit, tine, steps, phase: pinPhase(hit.step, steps) });
    }
  }
  const last = new Int16Array(TINES).fill(-steps);
  const first = new Int16Array(TINES).fill(steps);
  const pins = [];
  for (const [step, column] of columns.entries()) {
    // Give the contour priority, then a low voice and, if there is room,
    // one inner voice. Repeated flat runs need room for the bell to decay.
    const choices = [...column.keys()].sort((a, b) => a - b);
    const priorities = [choices.at(-1), choices[0], choices[Math.floor(choices.length / 2)]];
    const picked = [];
    for (const tine of new Set(priorities)) {
      if (tine === undefined || step - last[tine] < gap || steps + first[tine] - step < gap) continue;
      if (picked.some((other) => Math.abs(other - tine) < 2)) continue;
      picked.push(tine);
      last[tine] = step;
      first[tine] = Math.min(first[tine], step);
      pins.push(column.get(tine));
    }
  }
  return articulate(pins);
}

// Accents depend solely on the actual holes, even if a discarded crossing
// changed the order of the candidates. A paper round trip reproduces the PCM.
function articulate(pins) {
  pins.sort((a, b) => a.step - b.step || b.tine - a.tine);
  return pins.map((pin, i) => {
    const beat = (pin.step * STEPS) / pin.steps;
    const accent = beat % 4 === 0 ? 1 : beat % 2 === 0 ? 0.9 : beat % 1 === 0 ? 0.78 : 0.68;
    const strength = accent * (pins[i - 1]?.step === pin.step ? 0.7 : 1);
    return { ...pin, strength };
  });
}

// Keep every original pin on the cylinder. If a reply lands on an occupied
// tooth, try its nearest playable neighbours, at most two scale steps away.
// Search both directions in time because the cylinder has no end seam.
export function arrange(song) {
  const steps = slotsFor(song);
  const reply = scoreLayer(song, steps);
  if (!song.duet) return reply;
  const combined = scoreLayer(song.duet, steps).map((pin) => ({ ...pin, original: true }));
  return mergePins(combined, reply, steps);
}

function scoreLayer(layer, steps) {
  const strokes = score(layer.strokes, steps);
  if (!layer.art) return strokes;
  const notes = printNotes(layer.art, steps);
  const anchors = new Map(notes.map((p) => [p.step * TINES + p.tine, p]));
  const guide = notes.map(({ step, tine }) => [
    [pinPhase(step, steps) * WIDTH, HEIGHT * (1 - tine / (TINES - 1))],
  ]);
  const lead = score(guide, steps).map((pin) => {
    const { x, y } = anchors.get(pin.step * TINES + pin.tine);
    return { ...pin, x, y };
  });
  return mergePins(lead, strokes, steps);
}
function mergePins(combined, reply, steps) {
  for (const point of reply) {
    const now = combined.filter((p) => p.step === point.step);
    if (now.length >= 3) continue;
    for (const offset of [0, -1, 1, -2, 2]) {
      const tine = point.tine + offset;
      if (tine < 0 || tine >= TINES || now.some((p) => Math.abs(p.tine - tine) < 2)) continue;
      if (
        combined.some((p) => {
          const dt = Math.abs(p.step - point.step);
          return p.tine === tine && Math.min(dt, steps - dt) < gapFor(steps);
        })
      )
        continue;
      combined.push({ ...point, tine });
      break;
    }
  }
  return articulate(combined);
}

// The shaft uses unwrapped turns. The half-open interval means each pin is
// heard exactly once even when the audio clock crosses the seam mid-frame.
export function crossings(pins, from, to) {
  const result = [];
  if (to <= from) return result;
  for (let turn = Math.floor(from); turn <= Math.floor(to); turn++) {
    for (const pin of pins) {
      const at = turn + pin.phase;
      if (at >= from && at < to) result.push({ pin, at });
    }
  }
  return result;
}

export const DRUM_RADIUS = 0.79;
export const PIN_RADIUS = 0.885;
export const CONTACT = 0.186;
export const TIP_DISTANCE = PIN_RADIUS * Math.cos(CONTACT);
export const LIFT = 0.055;
export const REST_HEIGHT = PIN_RADIUS * Math.sin(CONTACT) - LIFT;
export const CRANK_RATIO = 4;

// A kinematic cam lifts a tine. At the end of contact we release a damped
// spring. The visible flex is an exaggerated slow mode of the steel tooth.
export function tineLift(delta, elapsed, pitch) {
  const angle = CONTACT + delta * 2 * Math.PI;
  if (delta < 0 && angle >= 0) {
    return Math.max(0, PIN_RADIUS * Math.sin(angle) - REST_HEIGHT);
  }
  if (elapsed < 0 || elapsed > 0.8) return 0;
  const omega = 2 * Math.PI * (8 + pitch * 0.31);
  const damping = 10;
  return (
    LIFT *
    Math.exp(-damping * elapsed) *
    (Math.cos(omega * elapsed) + (damping / omega) * Math.sin(omega * elapsed))
  );
}

export function segmentDistance(point, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const t = length ? clamp(((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length, 0, 1) : 0;
  return Math.hypot(point[0] - a[0] - dx * t, point[1] - a[1] - dy * t);
}

// Ramer–Douglas–Peucker keeps strokes compact enough to travel in a URL.
export function simplify(line, tolerance = 1.8) {
  if (line.length < 3) return line;
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack = [[0, line.length - 1]];
  while (stack.length) {
    const [lo, hi] = stack.pop();
    let largest = tolerance;
    let split = -1;
    for (let i = lo + 1; i < hi; i++) {
      const distance = segmentDistance(line[i], line[lo], line[hi]);
      if (distance > largest) {
        largest = distance;
        split = i;
      }
    }
    if (split !== -1) {
      keep[split] = 1;
      stack.push([lo, split], [split, hi]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

// Freehand input has two kinds of useful information: sharp turns and the
// samples along an otherwise straight gesture. Retain real pointer samples
// at a regular arc length as well as corners. Back off near the URL budget.
export function keepInk(line, budget) {
  if (!line.length || budget < Math.min(2, line.length)) return [];
  if (line.length < 3) return line;
  const corners = simplify(line, 0.75);
  if (corners.length > budget) {
    for (let epsilon = 1.15; epsilon <= 8; epsilon *= 1.6) {
      const fit = simplify(line, epsilon);
      if (fit.length <= budget) return fit;
    }
    return [];
  }
  const important = new Set(corners);
  const samples = [];
  let distance = 0;
  for (let i = 1; i < line.length; i++) {
    const p = line[i],
      prev = line[i - 1];
    distance += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    if (important.has(p)) distance = 0;
    else if (distance >= 12) {
      samples.push(p);
      distance = 0;
    }
  }
  const count = Math.min(samples.length, budget - corners.length);
  for (let i = 0; i < count; i++) important.add(samples[Math.floor(((i + 0.5) * samples.length) / count)]);
  return line.filter((p) => important.has(p));
}
