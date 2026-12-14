// A pen carried by two counter-rotating arms. The two angular velocities
// come from a small musical interval. Friction reduces the radius. A smooth
// cam, cut from the song, changes the reach and phase of the second arm.
// This is shared by the pen, the engraved image, the paper and the sky.
const tau = 2 * Math.PI;
const ratios = [
  [1, 1],
  [3, 2],
  [2, 1],
  [4, 3],
  [5, 3],
  [5, 4],
  [3, 1],
];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (x) => x * x * (3 - 2 * x);
export function orbitCurve(cells) {
  const notes = cells.filter((n) => n.on);
  const count = notes.length;
  const steps = notes.map((n, i) => Math.abs(n.tine - notes[(i + count - 1) % count].tine));
  const intervals = steps.reduce((n, k) => n + k, 0);
  const chordCount = notes.reduce((n, p) => n + p.harmony.length, 0);
  const mean = (key) => cells.reduce((s, p) => s + p[key], 0) / cells.length;
  const bright = mean('bright'),
    pressure = mean('energy'),
    tune = mean('tine') / 14;
  const id = (intervals + chordCount + Math.round(tune * 11)) % ratios.length;
  const [p, q] = ratios[id];
  const turns = q * Math.max(4, Math.round((14 + pressure * 5) / q));
  const twist = (notes[0]?.tine || 0) * 0.12 + tune * 0.8;
  const drift = 0.22 + bright * 0.54;
  const loss = 0.25 + 0.28 * (1 - pressure);
  const tilt = (bright - 0.56) * 0.23;
  const c = Math.cos(tilt),
    s = Math.sin(tilt);
  const knots = cells.map((pt, i) => {
    const a = cells[Math.max(0, i - 1)],
      b = cells[Math.min(cells.length - 1, i + 1)];
    return {
      note: (pt.tine * 2 + a.tine + b.tine) / 56 - 0.5,
      force: (2 * pt.energy + a.energy + b.energy) / 4,
      tint: (a.bright + pt.bright * 2 + b.bright) / 4,
    };
  });
  return function pen(time, lane = 0) {
    const where = clamp(time * cells.length - 0.5, 0, cells.length - 1);
    const j = Math.floor(where),
      u = smooth(where - j),
      a = knots[j],
      b = knots[Math.min(j + 1, cells.length - 1)];
    const value = (key) => a[key] + (b[key] - a[key]) * u;
    const pitch = value('note'),
      energy = value('force'),
      tint = value('tint');
    const phase = turns * tau * time;
    const outer = phase + twist + 0.28 * pitch;
    const inner = -((phase * p) / q + tau * time * drift) + 0.52 * pitch + twist + lane * 0.13;
    const radius = (0.575 + 0.064 * pitch + lane * 0.017) * Math.exp(-loss * time);
    const nib = (0.325 + 0.058 * energy - lane * 0.024) * Math.exp(-loss * time * 0.62);
    const x = radius * Math.cos(outer) + nib * Math.cos(inner);
    const y = radius * Math.sin(outer) + nib * Math.sin(inner) + 0.043 * Math.sin(2 * outer + 1.8 * tint);
    const dx = 446 * x,
      dy = 223 * y;
    return [512 + dx * c - dy * s, 272 + dx * s + dy * c];
  };
}
export function orbitAnchor(cell, tine = cell.tine) {
  const angle = Math.atan2(cell.y - 272, cell.x - 512);
  const offset = (cell.tine - tine) * 1.9;
  return [cell.x + offset * Math.cos(angle), cell.y + offset * Math.sin(angle)];
}
