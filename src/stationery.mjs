import * as THREE from 'three';
import { painted, randomStream, solid, ring } from './atelier.mjs';
import { FINISHES } from './score.mjs';
import { pen } from './paper.mjs';
import { linesFor } from './imprint.mjs';

const W = 1536,
  H = 960;
const flapPath = new Path2D('M0 0 H1536 L820 542 Q768 580 716 542 Z');
function stock(c, top, bottom, seed = 15) {
  const g = c.createLinearGradient(240, 0, 490, H);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  const random = randomStream(seed);
  c.lineWidth = 0.9;
  for (let i = 0; i < 36000; i++) {
    const x = random() * W,
      y = random() * H;
    c.strokeStyle = random() > 0.5 ? 'rgba(130,76,28,.071)' : 'rgba(255,255,255,.32)';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + random() * 7 - 3.5, y + random() * 7 - 3.5);
    c.stroke();
  }
}
function trace(c, path, color, width = 2) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke(new Path2D(path));
}
function inset(c, path, offset) {
  c.save();
  c.translate(0, offset);
  trace(c, path, 'rgba(104,56,18,.31)', 3.2);
  c.translate(0, -1.7);
  trace(c, path, 'rgba(255,255,255,.84)', 2.25);
  c.restore();
}

export function lining() {
  return painted(W, H, (c) => {
    stock(c, '#e5cca9', '#bba276');
    for (let x = -H; x < W; x += 28) trace(c, 'M' + x + ' 0 l960 960', '#ab824548', 2);
    c.strokeStyle = '#c39351';
    c.lineWidth = 16;
    c.strokeRect(0, 0, W, H);
  });
}
export function pocket() {
  return painted(W, H, (c) => {
    const body = new Path2D('M0 0 L768 510 L1536 0 V960 H0Z');
    c.clip(body);
    stock(c, '#f1dec0', '#ebd5b1', 8);
    const panel = new Path2D('M0 960 L705 436 Q768 390 831 436 L1536 960Z');
    c.save();
    c.shadowColor = '#5434184a';
    c.shadowBlur = 21;
    c.shadowOffsetY = -2;
    c.fillStyle = '#f6e8cb';
    c.fill(panel);
    c.restore();
    c.save();
    c.clip(panel);
    stock(c, '#fff6df', '#f4e2bd', 20);
    c.restore();
    inset(c, 'M0 960 L705 436 Q768 390 831 436 L1536 960', 1);
    c.strokeStyle = '#a67c4580';
    c.lineWidth = 2;
    c.strokeRect(22, 22, 1492, 916);
    // Corner brackets make the four touch points part of the stationery.
    for (const x of [0, W]) {
      c.save();
      c.translate(x, H);
      c.scale(x ? -1 : 1, -1);
      trace(c, 'M22 74 L74 22 M32 90 Q88 74 90 32', '#ae8354', 3);
      c.restore();
    }
    c.textAlign = 'center';
    c.font = '500 24px Plex,monospace';
    c.fillStyle = '#96683c';
    c.fillText('I N K C H I M E', W / 2, H - 75);
    trace(c, 'M498 876 h119 M919 876 h119', '#a7804e', 2);
    for (let i = -5; i <= 5; i++) {
      const h = 9 + 15 * Math.cos(i * 0.64) ** 2;
      trace(c, 'M' + (768 + i * 15) + ' ' + (775 - h) + ' v' + 2 * h, '#af8147', 4);
    }
  });
}
export function flap() {
  return painted(W, H, (c) => {
    c.clip(flapPath);
    stock(c, '#fff8e6', '#efd3a4', 42);
    inset(c, 'M0 0 L716 542 Q768 580 820 542 L1536 0', -1);
    trace(c, 'M42 1 L726 519 Q768 550 810 519 L1494 1', '#ac7f43', 2.7);
    trace(c, 'M96 21 H1440', '#ac7f436b', 2);
    c.setLineDash([11, 10]);
    trace(c, 'M75 0 L740 501 Q768 527 796 501 L1461 0', '#ba9156', 2);
    c.setLineDash([]);
    for (const x of [0, W]) {
      c.save();
      c.translate(x, 0);
      c.scale(x ? -1 : 1, 1);
      trace(c, 'M60 23 h72 l34 24 M103 35 L156 75', '#b48951', 3);
      c.restore();
    }
  });
}
export function insert(song) {
  return painted(W, H, (c) => {
    stock(c, '#fffef8', '#fff6e6', 25);
    c.strokeStyle = '#b78b55';
    c.lineWidth = 3;
    c.strokeRect(39, 38, W - 78, H - 76);
    c.save();
    c.translate(192, 113);
    c.scale(1.125, 1.125);
    if (song.duet) pen(c, linesFor(song.duet), FINISHES[song.duet.finish].ink, 6.1);
    pen(c, linesFor(song), FINISHES[song.finish].ink, 6.1);
    c.restore();
    c.textAlign = 'center';
    c.fillStyle = '#403327';
    c.font = '600 52px Bricolage,DM,sans-serif';
    c.fillText(song.title, 768, 822, 1280);
  });
}

// The wax rim has an irregular meniscus and a recessed stamped centre. The
// little gold wave and the dots are raised solids, lit along with the paper.
export function waxSeal() {
  const root = new THREE.Group();
  const wax = new THREE.MeshStandardMaterial({ color: '#bb341f', roughness: 0.35, metalness: 0.14 });
  const profile = [
    [0, 0.012],
    [0.44, 0.012],
    [0.49, 0.026],
    [0.513, 0.052],
    [0.505, 0.085],
    [0.484, 0.12],
    [0.455, 0.143],
    [0.424, 0.148],
    [0.402, 0.124],
    [0.388, 0.083],
    [0.365, 0.072],
    [0, 0.072],
  ];
  const segments = 120,
    verts = [],
    indices = [];
  for (const [r, h] of profile) {
    for (let i = 0; i < segments; i++) {
      const a = (i * 2 * Math.PI) / segments;
      const edge = Math.max(0, (r - 0.38) / 0.13);
      const radius =
        r + edge * (0.019 * Math.cos(5 * a) + 0.016 * Math.cos(8 * a + 0.8) + 0.008 * Math.sin(13 * a + 1));
      verts.push(radius * Math.cos(a), radius * Math.sin(a), h + 0.011 * edge * Math.cos(7 * a));
    }
  }
  for (let j = 0; j < profile.length - 1; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * segments + i,
        b = j * segments + ((i + 1) % segments);
      indices.push(a, b, b + segments, a, b + segments, a + segments);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  solid(root, geo, wax, 0, 0, 0);
  const gold = new THREE.MeshStandardMaterial({ color: '#ffd186', roughness: 0.25, metalness: 0.22 });
  ring(root, gold, 0.354, 0.011, [0, 0, 0.079], 'z');
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 8, 6), gold, 30);
  for (let i = 0; i < 30; i++) {
    const a = (i * Math.PI) / 15;
    dots.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0.315 * Math.cos(a), 0.315 * Math.sin(a), 0.078));
  }
  root.add(dots);
  const curve = new THREE.CurvePath();
  const v = (x, y) => new THREE.Vector3(x * 0.009, -y * 0.009, 0.09);
  curve.add(new THREE.CubicBezierCurve3(v(-23, 3), v(-16, 3), v(-16, -8), v(-12, -8)));
  curve.add(new THREE.CubicBezierCurve3(v(-12, -8), v(-6, -8), v(-14, 12), v(-8, 12)));
  curve.add(new THREE.CubicBezierCurve3(v(-8, 12), v(-2, 12), v(-2, -13), v(4, -13)));
  curve.add(new THREE.CubicBezierCurve3(v(4, -13), v(11, -13), v(3, 10), v(10, 10)));
  curve.add(new THREE.CubicBezierCurve3(v(10, 10), v(17, 10), v(15, -1), v(23, -1)));
  solid(root, new THREE.TubeGeometry(curve, 76, 0.019, 8, false), gold, 0, 0, 0);
  return { root, wax };
}
