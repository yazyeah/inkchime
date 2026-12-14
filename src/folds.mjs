import { clamp } from './score.mjs';

// Material coordinates, in units of 25 mm. The paper pivots along a line
// perpendicular to the drag. A circular cylindrical bend preserves arc length
// and is exactly flat at the hinge. The 2D picture never gets stretched.
export const HALF_W = 3.2;
export const HALF_H = 2;
export function bendAt(x, y) {
  const u = x / HALF_W,
    v = y / HALF_H;
  const corner = Math.abs(u) > 0.72 && Math.abs(v) > 0.59;
  const edge = Math.abs(u) >= Math.abs(v);
  const nx = corner ? Math.sign(u) : edge ? Math.sign(u) || 1 : 0.66 * u;
  const ny = corner ? Math.sign(v) : edge ? 0.85 * v : Math.sign(v) || 1;
  const length = Math.hypot(nx, ny);
  const depth = corner ? 1.87 : 1.62 + Math.min(0.68, 0.8 * Math.abs(edge ? v : u));
  const extent = (HALF_W * Math.abs(nx) + HALF_H * Math.abs(ny)) / length;
  const side = corner ? (u > 0 ? (v > 0 ? 1 : 2) : v > 0 ? 0 : 3) : -1;
  return {
    x,
    y,
    nx: nx / length,
    ny: ny / length,
    offset: Math.max(0.34, extent - depth),
    depth,
    side,
    angle: 0,
    velocity: 0,
    target: 1.09,
    held: true,
  };
}

// Exact solution of a damped torsion spring for a constant target over dt.
// Closed form keeps the recovery stable on 30, 60 and 120 Hz displays alike.
export function advanceBend(fold, dt) {
  const loss = fold.held ? 15.5 : 8.8;
  const frequency = fold.held ? 22 : 17.8;
  const w = Math.sqrt(frequency * frequency - loss * loss);
  const a = fold.angle - fold.target;
  const b = (fold.velocity + loss * a) / w;
  const c = Math.cos(w * dt),
    s = Math.sin(w * dt),
    decay = Math.exp(-loss * dt);
  const delta = (a * c + b * s) * decay;
  fold.angle = fold.target + delta;
  fold.velocity = (b * c - a * s) * w * decay - loss * delta;
}

export function pullBend(fold, x, y) {
  const distance = (fold.x - x) * fold.nx + (fold.y - y) * fold.ny;
  fold.target = clamp(1.05 + distance * 1.4, 0.14, 2.08);
}
export function letGo(fold) {
  // A tap is an impulse even when down and up land between animation frames.
  if (fold.held && fold.angle < 0.53) fold.velocity = Math.max(fold.velocity, 22 * (1 - fold.angle));
  fold.held = false;
  fold.target = 0;
}

export function curlPoint(p, fold) {
  const d = p.x * fold.nx + p.y * fold.ny - fold.offset;
  if (d <= 0 || Math.abs(fold.angle) < 1e-5) return p;
  const radius = fold.depth / fold.angle;
  const angle = d / radius;
  const shift = (radius - p.z) * Math.sin(angle) - d;
  p.x += shift * fold.nx;
  p.y += shift * fold.ny;
  p.z = radius - (radius - p.z) * Math.cos(angle);
  return p;
}
