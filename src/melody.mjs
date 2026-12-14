import { clamp, midiFor, cycleTime, TINES } from './score.mjs';
import { packPrint, DETAIL } from './imprint.mjs';

const round = Math.round;
const clip = (n) => clamp(n, 0, 1);
const quantile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(p * (sorted.length - 1))] || 0;
};

// In-place, radix-2 spectrum. One analyser is reused for the entire recording.
// At 16 kHz, a Hann window covers 128 ms. Parabolic interpolation between FFT
// bins keeps slow pitch movement from jumping back and forth between notes.
function analyser(rate) {
  const N = 2048,
    re = new Float64Array(N),
    im = new Float64Array(N);
  const reversal = new Uint16Array(N);
  const win = new Float64Array(N),
    cos = new Float64Array(N),
    sin = new Float64Array(N);
  const mag = new Float64Array(N / 2),
    prev = new Float64Array(N / 2);
  const binHz = rate / N,
    low = Math.max(2, Math.ceil(67 / binHz)),
    high = Math.min(N / 2 - 3, Math.floor(4400 / binHz));
  for (let i = 0; i < N; i++) {
    reversal[i] = (reversal[i >> 1] >> 1) | ((i & 1) << 10);
    const a = (2 * Math.PI * i) / N;
    cos[i] = Math.cos(a);
    sin[i] = -Math.sin(a);
    win[i] = 0.5 - 0.5 * cos[i];
  }
  return (mono, center, lastTone) => {
    let power = 0,
      dc = 0;
    const begin = center - N / 2;
    for (let i = 0; i < N; i++) {
      const v = mono[begin + i] || 0;
      dc += v;
      power += v * v;
    }
    power = Math.sqrt(Math.max(0, power / N - (dc / N) ** 2));
    if (power < 1e-6) {
      prev.fill(0);
      return { energy: 0, bright: 0, pitch: null, flux: 0, confidence: 0 };
    }
    for (let i = 0; i < N; i++) re[reversal[i]] = ((mono[begin + i] || 0) - dc / N) * win[i];
    im.fill(0);
    for (let size = 2; size <= N; size *= 2) {
      const half = size >> 1,
        skip = N / size;
      for (let begin = 0; begin < N; begin += size) {
        for (let j = begin, k = 0; j < begin + half; j++, k += skip) {
          const t = j + half,
            a = re[t] * cos[k] - im[t] * sin[k],
            b = re[t] * sin[k] + im[t] * cos[k];
          re[t] = re[j] - a;
          im[t] = im[j] - b;
          re[j] += a;
          im[j] += b;
        }
      }
    }
    let sum = 0,
      centroid = 0,
      flux = 0;
    for (let i = 1; i <= high + 2; i++) {
      const m = (mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]));
      flux += Math.max(m - prev[i], 0);
      prev[i] = m;
      if (i >= low) {
        sum += m;
        centroid += m * i;
      }
    }
    let best = 0,
      frequency = 0,
      prominence = 0;
    const cap = Math.min(high, Math.ceil(1730 / binHz));
    for (let i = low; i < cap; i++) {
      const left = mag[i - 1],
        peak = mag[i],
        right = mag[i + 1];
      if (peak <= left || peak < right || peak < best * 0.17) continue;
      const delta = (0.5 * (left - right)) / (left - 2 * peak + right || 1);
      const hz = (i + delta) * binHz;
      let weight = peak;
      // Prefer a fundamental supported by its overtones. Continuity is
      // a weak prior, so a new attack can still cross an octave.
      for (let h = 2; h <= 5; h++) {
        const j = round((i + delta) * h);
        if (j > high) break;
        weight += (Math.min(peak * 1.5, Math.max(mag[j - 1], mag[j], mag[j + 1])) * 0.87) / h;
      }
      const midi = 69 + 12 * Math.log2(hz / 440);
      if (lastTone !== null) weight *= 1 + 0.13 * Math.exp(-Math.abs(midi - lastTone) / 3);
      if (hz < 140) weight *= 0.8;
      if (weight > best) {
        best = weight;
        frequency = hz;
        prominence = peak / Math.max(1e-7, sum);
      }
    }
    const bright = clip(Math.log2(1 + (binHz * centroid) / Math.max(sum, 1e-9) / 200) / 4.2);
    return {
      energy: power,
      bright,
      pitch: frequency ? 69 + 12 * Math.log2(frequency / 440) : null,
      flux,
      confidence: prominence,
    };
  };
}

function tempoFor(frames, hop) {
  let best = 0,
    period = 0;
  if (frames.length * hop < 3 || hop > 0.125) return 84;
  const wave = frames.map((f) => Math.max(0, f.pulse - 0.14));
  const auto = (d) => {
    let dot = 0,
      left = 0,
      right = 0;
    for (let i = d; i < wave.length; i++) {
      dot += wave[i] * wave[i - d];
      left += wave[i] ** 2;
      right += wave[i - d] ** 2;
    }
    return dot / Math.max(1e-10, Math.sqrt(left * right));
  };
  for (let d = Math.ceil(60 / 136 / hop); d <= 60 / 48 / hop; d++) {
    const bpm = 60 / (d * hop);
    const match = (auto(d) + 0.28 * auto(2 * d)) * (1 - 0.0018 * Math.abs(bpm - 91));
    if (match > best) {
      period = d * hop;
      best = match;
    }
  }
  return best > 0.105 ? clamp(round(60 / period), 48, 136) : 84;
}

export async function analysePcm(mono, rate, { progress = () => {}, cancelled = () => false } = {}) {
  const duration = mono.length / rate;
  if (!Number.isFinite(duration) || duration < 0.2 || rate < 4000) throw Error('short');
  const read = analyser(rate);
  const hop = Math.max(round(rate * 0.04), Math.ceil(mono.length / 10500));
  const frames = [];
  let tone = null,
    then = performance.now();
  for (let center = 0; center < mono.length; center += hop) {
    const frame = read(mono, center, tone);
    frames.push({ ...frame, time: center / rate });
    if (frame.pitch !== null && frame.confidence > 0.018) tone = frame.pitch;
    if (performance.now() - then > 22) {
      progress(center / mono.length);
      await new Promise((r) => setTimeout(r, 0));
      if (cancelled()) throw Error('cancel');
      then = performance.now();
    }
  }
  const peak = quantile(
    frames.map((f) => f.energy).filter((x) => x > 1e-6),
    0.96
  );
  if (peak < 1e-5) throw Error('silent');
  const strong =
    quantile(
      frames.map((f) => f.flux),
      0.94
    ) || 1;
  for (const f of frames) {
    f.energy = clip(f.energy / peak) ** 0.66;
    f.pulse = clip(f.flux / strong);
    if (f.energy < 0.055) {
      f.pitch = null;
      f.pulse = 0;
    } else if (f.confidence < 0.012) f.pitch = null;
  }
  progress(1);
  return { frames, duration, bpm: tempoFor(frames, hop / rate), hop: hop / rate };
}

// MIDI contains literal note onsets. Keep them exact instead of reanalysing
// synthesized audio. If several voices coincide the upper melody leads.
export function musicFromNotes(notes, duration, bpm) {
  const frames = notes
    .map((n) => ({
      time: n.time,
      pitch: n.midi,
      energy: clip(n.velocity),
      pulse: clip(n.velocity),
      bright: clip((n.midi - 42) / 50),
      confidence: 1,
      held: n.length || 0.1,
      tine: n.tine,
    }))
    .sort((a, b) => a.time - b.time);
  if (!frames.length) throw Error('silent');
  return { frames, duration: Math.max(0.25, duration), bpm: clamp(round(bpm) || 84, 48, 136), exact: true };
}
export function musicFromPins(pins, scale, bpm) {
  const duration = cycleTime(bpm);
  return musicFromNotes(
    pins.map((pin) => ({
      time: pin.phase * duration,
      midi: midiFor(pin.tine, scale),
      tine: pin.tine,
      velocity: pin.strength,
      length: duration / pin.steps,
    })),
    duration,
    bpm
  );
}

function nearestTine(midi, scale) {
  let best = 0,
    d = Infinity;
  for (let i = 0; i < TINES; i++) {
    const distance = Math.abs(midiFor(i, scale) - midi);
    if (distance < d) {
      best = i;
      d = distance;
    }
  }
  return best;
}
function octaveOffset(frames, scale) {
  const tones = frames.filter((f) => f.pitch !== null).map((f) => f.pitch);
  if (!tones.length) return 0;
  // Keep a phrase in its written octave when it already fits the comb.
  // Ignore isolated noise at the extreme ends of a recorded spectrum.
  const floor = midiFor(0, scale),
    ceiling = midiFor(TINES - 1, scale);
  const low = quantile(tones, 0.04),
    high = quantile(tones, 0.96);
  let offset = 0,
    penalty = Infinity;
  for (let k = -10; k <= 10; k++) {
    const shift = 12 * k;
    const loss =
      Math.max(0, floor - low - shift) ** 2 + Math.max(0, high + shift - ceiling) ** 2 + Math.abs(k) * 0.9;
    if (loss < penalty) {
      penalty = loss;
      offset = shift;
    }
  }
  return offset;
}

// Condense the chosen window to one turn of the barrel. Quiet intervals still
// shape the illustration but never acquire a pin just because a line exists.
export function makePrint(model, style, scale, from = 0, to = model.duration) {
  const duration = to - from;
  if (!(duration > 0)) throw Error('short');
  const bins = Array.from({ length: DETAIL }, () => []);
  const frames = model.frames.filter((f) => f.time >= from && f.time < to);
  if (!frames.length) throw Error('silent');
  const offset = octaveOffset(frames, scale);
  for (const f of frames)
    bins[clamp(Math.floor((DETAIL * (f.time - from)) / duration), 0, DETAIL - 1)].push(f);
  let prior = null,
    last = -12;
  const cells = bins.map((bin, i) => {
    let strongest = 0,
      energy = 0,
      bright = 0,
      peak = null,
      pulse = 0;
    for (const f of bin) {
      energy += f.energy * f.energy;
      bright += f.bright * f.energy * f.energy;
      pulse = Math.max(pulse, f.pulse);
      if (f.pitch === null) continue;
      const weight = model.exact
        ? f.energy * (1 + 0.018 * (f.pitch - 55))
        : (0.48 * f.energy + 0.32 * f.pulse + 0.2 * Math.min(1, f.confidence * 7)) *
          (1 + 0.002 * (f.pitch - 60));
      if (weight > strongest) {
        peak = f;
        strongest = weight;
      }
    }
    bright = energy ? bright / energy : 0;
    energy = bin.length ? Math.sqrt(energy / bin.length) : 0;
    // A drum loop with no stable fundamental can still draw via timbre.
    const rhythm = !model.exact && !peak && energy > 0.14 && pulse > 0.52;
    const tine = peak
      ? (peak.tine ?? nearestTine(peak.pitch + offset, scale))
      : rhythm
        ? round(2 + bright * 10)
        : null;
    const harmony = [];
    if (model.exact && peak && bin.length > 1) {
      // Preserve simultaneous notes. Events separated by time must not
      // turn into a chord simply because a full track fits in one turn.
      const together = bin
        .filter((f) => Math.abs(f.time - peak.time) < 0.025)
        .map((f) => f.tine ?? nearestTine(f.pitch + offset, scale))
        .sort((a, b) => a - b);
      for (const n of together) {
        if (Math.abs(n - tine) < 2 || harmony.some((other) => Math.abs(n - other) < 2)) continue;
        harmony.push(n);
        if (harmony.length === 2) break;
      }
    }
    const attack = !!(tine !== null && (model.exact || pulse > 0.59 || prior === null));
    const on = tine !== null && (attack || prior !== tine || i - last >= 9);
    if (on) last = i;
    if (bin.length) prior = tine;
    return { tine, on, attack, energy, bright, harmony };
  });
  if (!cells.some((p) => p.on)) throw Error('silent');
  // Fill *visual* gaps using the nearest two real events. Each interpolated
  // column remains silent, including empty space at either end of the song.
  for (let i = 0; i < DETAIL; ) {
    if (cells[i].tine !== null) {
      i++;
      continue;
    }
    const first = i;
    while (i < DETAIL && cells[i].tine === null) i++;
    const a = cells[first - 1] ?? cells[i],
      b = cells[i] ?? a;
    for (let j = first; j < i; j++) {
      const s = (j - first + 1) / (i - first + 1),
        f = s * s * (3 - 2 * s);
      cells[j].tine = round(a.tine + (b.tine - a.tine) * f);
      if (!bins[j].length) {
        cells[j].bright = a.bright + (b.bright - a.bright) * f;
        cells[j].energy = (a.energy + (b.energy - a.energy) * f) * 0.68;
      }
    }
  }
  return packPrint(style, cells);
}

export function phraseWindow(model) {
  const span = Math.min(model.duration, cycleTime(model.bpm));
  const hop = span / 16;
  let best = -1,
    begin = 0;
  const weights = new Float32Array(1 + Math.ceil(model.duration / hop));
  for (const p of model.frames) {
    const i = Math.floor(p.time / hop);
    weights[i] += p.energy + 0.8 * p.pulse + (p.pitch !== null ? 0.15 : 0);
  }
  let sum = 0;
  for (let i = 0; i < weights.length; i++) {
    sum += Math.sqrt(weights[i]);
    if (i >= 16) sum -= Math.sqrt(weights[i - 16]);
    if (i >= 15 && sum > best) {
      best = sum;
      begin = hop * (i - 15);
    }
  }
  return { from: clamp(begin, 0, model.duration - span), span };
}

export function waveform(model, n = 216) {
  const bins = new Float32Array(n);
  for (const f of model.frames) {
    const i = Math.min(n - 1, Math.floor((n * f.time) / model.duration));
    bins[i] = Math.max(bins[i], f.energy);
  }
  return bins;
}

// A print can travel in a short link. While the source is available we can
// also follow every transient, independently of its 64 printable columns.
// Two smoothed envelopes control bristle pressure and the spray of pigment.
export function brushSignal(frames, duration, exact = false) {
  const hz = 50,
    count = Math.ceil(duration * hz) + 2;
  const pressure = new Float32Array(count),
    impulse = new Float32Array(count);
  for (const f of frames) {
    const k = clamp(round(f.time * hz), 0, count - 1);
    pressure[k] = Math.max(pressure[k], f.energy);
    impulse[k] = Math.max(impulse[k], f.pulse);
  }
  const decay = Math.exp(-1 / (hz * (exact ? 0.24 : 0.1)));
  for (let k = 1; k < count; k++) {
    pressure[k] = Math.max(pressure[k], pressure[k - 1] * decay);
    impulse[k] = Math.max(impulse[k], impulse[k - 1] * 0.81);
  }
  function sample(position) {
    const age = clip(position) * duration * hz,
      k = Math.floor(age);
    const read = (a) => a[k] + (a[k + 1] - a[k]) * (age - k);
    return { seconds: age / hz, duration, pressure: read(pressure), impulse: read(impulse), sample };
  }
  return sample;
}
