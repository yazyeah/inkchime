import * as THREE from 'three';
import {
  standard,
  painted,
  brushed,
  group,
  solid,
  box,
  cylinder,
  ring,
  stamp,
  slab,
  batch,
} from './atelier.mjs';
import {
  TINES,
  CONTACT,
  DRUM_RADIUS,
  TIP_DISTANCE,
  PIN_RADIUS,
  REST_HEIGHT,
  CRANK_RATIO,
  FINISHES,
  wrap,
  tineLift,
  noteName,
  clamp,
} from './score.mjs';

const TAU = 2 * Math.PI;
const rise = 0.12;
const axisY = 2.01 + rise,
  axisZ = -0.63,
  center = -0.41;
const spacing = 0.258;
const tineX = (i) => center + (i - (TINES - 1) / 2) * spacing;
// The small foot of each tine is the actual contact point. The rack as
// a whole is raised with the axis, leaving clearance under every pin.
const yTip = axisY - rise + REST_HEIGHT + 0.047;
const zTip = axisZ + TIP_DISTANCE;

// Involute flank, sampled in the gear's plane. A common module and matching
// pitch centres let the small driver mesh with the cylinder's gear.
function gear(parent, teeth, module, material, thickness, holes) {
  const shape = new THREE.Shape();
  const pitch = (teeth * module) / 2;
  const root = pitch - 1.16 * module;
  const tip = pitch + module;
  const base = pitch * Math.cos((20 * Math.PI) / 180);
  const inv = (r) => {
    const phi = Math.acos(Math.min(1, base / r));
    return Math.tan(phi) - phi;
  };
  for (let i = 0; i < teeth; i++) {
    const middle = (i * TAU) / teeth;
    const angle = (r) => Math.PI / (2 * teeth) + inv(pitch) - inv(r) - 0.0012 / pitch;
    const radii = [root, Math.max(root, base), (Math.max(base, root) + tip) * 0.5, tip];
    for (const side of [-1, 1]) {
      for (const radius of side === -1 ? radii : [...radii].reverse()) {
        const a = middle + side * angle(radius);
        if (i === 0 && side === -1 && radius === root)
          shape.moveTo(radius * Math.cos(a), radius * Math.sin(a));
        else shape.lineTo(radius * Math.cos(a), radius * Math.sin(a));
      }
    }
  }
  shape.closePath();
  for (let i = 0; i < holes; i++) {
    const a = (i * TAU) / holes;
    const hole = new THREE.Path();
    hole.absarc(pitch * 0.61 * Math.cos(a), pitch * 0.61 * Math.sin(a), pitch * 0.19, 0, TAU, true);
    shape.holes.push(hole);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelThickness: 0.0015,
    bevelSize: 0.0008,
    curveSegments: 8,
  });
  geometry.translate(0, 0, -thickness / 2);
  geometry.rotateY(Math.PI / 2);
  return solid(parent, geometry, material, 0, 0, 0);
}

function screw(parent, materials, x, y, z, size = 0.08) {
  const { black, steel } = materials;
  cylinder(parent, black, size * 1.17, 0.009, [x, y, z], 'y', 32);
  cylinder(parent, steel, size, 0.028, [x, y + 0.014, z], 'y', 32);
  ring(parent, steel, size * 0.91, 0.008, [x, y + 0.026, z], 'y', 28);
  const slot = box(parent, black, [size * 1.68, 0.004, size * 0.24], [x, y + 0.029, z], 0);
  slot.rotation.y = 1.76 * (x + z);
}

function enamel() {
  const brush = brushed();
  const satin = brushed(916, true);
  return {
    body: standard('#d64c30', 0.16, 0.27),
    ivory: standard('#f6eacb', 0.09, 0.33),
    steel: standard('#bdc3cc', 0.89, 0.24, { map: brush }),
    gold: standard('#dfab62', 0.85, 0.25, { map: satin }),
    brass: standard('#d99b45', 0.78, 0.25, { map: brush }),
    bright: standard('#ffe3a2', 0.83, 0.23),
    nickel: standard('#525151', 0.82, 0.29),
    black: standard('#282725', 0.25, 0.42),
    deep: standard('#342e29', 0.52, 0.31),
    red: standard('#e84720', 0.15, 0.25),
    sole: standard('#201e1a', 0.02, 0.8),
  };
}

function basePlate(parent, m) {
  for (const x of [-2.54, 2.54])
    for (const z of [-1.58, 1.58]) {
      cylinder(parent, m.sole, 0.265, 0.15, [x, 0.075, z]);
      cylinder(parent, m.nickel, 0.275, 0.052, [x, 0.146, z]);
    }
  slab(parent, m.deep, [6.19, 0.14, 4.12], [0, 0.215, 0], 0.36, 0.036);
  slab(parent, m.body, [6.38, 0.78, 4.34], [0, 0.615, 0], 0.36, 0.103);
  slab(parent, m.bright, [6.33, 0.054, 4.29], [0, 0.904, 0], 0.408, 0.012);
  slab(parent, m.body, [6.36, 0.13, 4.32], [0, 0.993, 0], 0.38, 0.045);
  slab(parent, m.deep, [6.085, 0.05, 4.02], [0, 1.048, 0], 0.303, 0.012);
  slab(parent, m.ivory, [6.06, 0.115, 3.995], [0, 1.09, 0], 0.298, 0.036);
  // A recessed bed under the cylinder makes the pins visible in silhouette.
  slab(parent, m.nickel, [5.13, 0.048, 2.14], [center, 1.159, -0.64], 0.22, 0.014);
  slab(parent, m.deep, [4.56, 0.02, 1.93], [center, 1.184, -0.64], 0.15, 0.006);
  slab(parent, m.brass, [4.84, 0.065, 1.66], [center, 1.166, 0.864], 0.15, 0.024);
  for (const s of [-1, 1]) {
    const x = center + s * 2.289;
    box(parent, m.brass, [0.34, 0.91 + rise, 0.59], [x, 1.594 + rise / 2, axisZ], 0.045);
    cylinder(parent, m.brass, 0.298, 0.34, [x, axisY, axisZ], 'x');
    slab(parent, m.gold, [0.47, 0.146, 1.47], [x, 1.243, axisZ], 0.145, 0.035);
    for (const dir of [-1, 1]) screw(parent, m, x, 1.318, axisZ + dir * 0.53, 0.082);
    cylinder(parent, m.nickel, 0.215, 0.056, [x + s * 0.181, axisY, axisZ], 'x');
    cylinder(parent, m.gold, 0.158, 0.086, [x + s * 0.196, axisY, axisZ], 'x');
    cylinder(parent, m.steel, 0.092, 0.107, [x + s * 0.201, axisY, axisZ], 'x');
  }
  for (const x of [-2.75, 2.75]) for (const z of [-1.7, 1.7]) screw(parent, m, x, 1.19, z, 0.087);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = side * (1.857 + i * 0.157);
      box(parent, m.deep, [0.059, 0.248, 0.023], [x, 0.598, 2.172], 0.011);
    }
    cylinder(parent, m.gold, 0.047, 0.02, [side * 1.52, 0.599, 2.171], 'z', 24);
  }
  // A counterweight on the right supports the shaft at both ends.
  slab(parent, m.brass, [0.625, 0.116, 1.55], [2.494, 1.192, 0.475], 0.17, 0.028);
  for (const z of [-0.075, 1.019]) screw(parent, m, 2.5, 1.252, z, 0.075);
  for (const x of [2.262, 2.8]) {
    box(parent, m.nickel, [0.14, 0.84 + rise, 0.39], [x, 1.615 + rise / 2, 0.32], 0.05);
    cylinder(parent, m.nickel, 0.197, 0.14, [x, axisY, 0.32], 'x');
    cylinder(parent, m.gold, 0.139, 0.2, [x, axisY, 0.32], 'x');
  }
  cylinder(parent, m.steel, 0.074, 1.35, [2.808, axisY, 0.32], 'x');
  cylinder(parent, m.gold, 0.08, 0.66, [2.196, axisY, axisZ], 'x');
  cylinder(parent, m.bright, 0.101, 0.57, [2.46, axisY, 0.32], 'x');
  // Pull the ferrule into the top of the housing.
  box(parent, m.body, [0.26, 0.9 + rise, 0.44], [3.01, 1.578 + rise / 2, 0.32], 0.084);
  cylinder(parent, m.body, 0.222, 0.26, [3.01, axisY, 0.32], 'x');
  cylinder(parent, m.nickel, 0.162, 0.077, [3.175, axisY, 0.32], 'x');
  cylinder(parent, m.gold, 0.128, 0.12, [3.224, axisY, 0.32], 'x');
  for (let i = 0; i < 5; i++) {
    const x = 2.255 + i * 0.11;
    slab(parent, m.deep, [0.056, 0.012, 0.41], [x, 1.15, 1.467], 0.021, 0.003);
  }
}

function barrel(parent, m) {
  cylinder(parent, m.gold, DRUM_RADIUS, 3.986, [0, 0, 0], 'x', 112);
  const spacer = standard('#835325', 0.69, 0.4);
  for (let i = 0; i <= TINES; i++) {
    ring(parent, spacer, DRUM_RADIUS - 0.001, 0.0045, [(i - TINES / 2) * spacing, 0, 0], 'x');
  }
  for (const s of [-1, 1]) {
    cylinder(parent, m.nickel, 0.195, 0.332, [2.065 * s, 0, 0], 'x');
    cylinder(parent, m.bright, 0.806, 0.067, [1.98 * s, 0, 0], 'x');
    cylinder(parent, m.brass, 0.785, 0.069, [2.039 * s, 0, 0], 'x');
    cylinder(parent, m.bright, 0.71, 0.041, [2.082 * s, 0, 0], 'x');
    cylinder(parent, m.nickel, 0.62, 0.043, [2.095 * s, 0, 0], 'x');
    ring(parent, m.bright, 0.519, 0.021, [s * 2.122, 0, 0], 'x');
    cylinder(parent, m.brass, 0.34, 0.08, [s * 2.116, 0, 0], 'x');
    for (let i = 0; i < 56; i++) {
      const t = (TAU * i) / 56;
      const rib = box(
        parent,
        m.bright,
        [0.043, 0.012, 0.046],
        [s * 2.036, 0.7855 * Math.cos(t), 0.7855 * Math.sin(t)],
        0
      );
      rib.rotation.x = t;
    }
  }
  batch(parent);
}

function crank(parent, m) {
  cylinder(parent, m.brass, 0.135, 0.17, [0, 0, 0], 'x');
  cylinder(parent, m.steel, 0.085, 0.19, [0.026, 0, 0], 'x');
  box(parent, m.gold, [0.098, 0.216, 0.886], [0, 0, 0.414], 0.042, 3);
  cylinder(parent, m.gold, 0.123, 0.109, [0, 0, 0.84], 'x');
  cylinder(parent, m.nickel, 0.065, 0.255, [0.1, 0, 0.84], 'x');
  for (const x of [0.22, 0.816]) cylinder(parent, m.bright, 0.116, 0.06, [x, 0, 0.84], 'x');
  const profile = [
    [0.012, 0.211],
    [0.122, 0.211],
    [0.15, 0.237],
    [0.16, 0.26],
    [0.175, 0.405],
    [0.197, 0.625],
    [0.198, 0.732],
    [0.185, 0.784],
    [0.159, 0.816],
    [0.123, 0.833],
    [0.01, 0.833],
  ];
  const geometry = new THREE.LatheGeometry(
    profile.map((p) => new THREE.Vector2(...p)),
    52
  );
  geometry.rotateZ(-Math.PI / 2);
  solid(parent, geometry, m.body, 0, 0, 0.84);
  cylinder(parent, m.gold, 0.082, 0.034, [0.846, 0, 0.84], 'x');
  cylinder(parent, m.nickel, 0.038, 0.04, [0.851, 0, 0.84], 'x');
  for (let i = 0; i < 3; i++)
    ring(parent, m.bright, 0.183 + i * 0.001, 0.005, [0.55 + i * 0.032, 0, 0.84], 'x');
  batch(parent);
}

function comb(parent, m) {
  const bridge = group(parent);
  // Tips share a line of contact. On higher notes the bridge extends farther
  // forward, shortening the free end of each tooth.
  for (let i = 0; i < TINES; i++) {
    const x = tineX(i);
    const z = 1.416 - i * 0.027;
    box(bridge, m.nickel, [spacing - 0.008, 0.828, 1.68 - z], [x, 1.612, (z + 1.68) / 2], 0.018, 1);
    box(bridge, m.steel, [spacing - 0.016, 0.121, 1.66 - z], [x, yTip - 0.044, (z + 1.66) / 2], 0.012, 1);
  }
  box(bridge, m.nickel, [4.26, 0.67, 0.35], [center, 1.533, 1.525], 0.065);
  box(bridge, m.brass, [4.09, 0.39, 0.085], [center, 1.558, 1.7], 0.032);
  for (const x of [-1.85, 1.85]) cylinder(bridge, m.steel, 0.063, 0.036, [center + x, 1.558, 1.741], 'z', 24);
  box(bridge, m.deep, [4.22, 0.157, 0.488], [center, 2.195, 1.542], 0.045);
  box(bridge, m.bright, [4.165, 0.021, 0.024], [center, 2.252, 1.782], 0.008);
  for (const x of [-1.9, 1.9]) screw(bridge, m, center + x, 2.274, 1.543, 0.103);
  for (const x of [-1, 0, 1]) screw(bridge, m, center + x, 2.274, 1.55, 0.072);
  batch(bridge);
  const tines = [];
  for (let i = 0; i < TINES; i++) {
    const x = tineX(i),
      z = 1.416 - i * 0.027;
    const hinge = group(parent, x, yTip, z);
    const mat = m.steel.clone();
    const length = z - zTip;
    box(hinge, mat, [0.214, 0.076, length], [0, 0, -length / 2], 0.015, 1);
    box(hinge, mat, [0.135, 0.053, 0.096], [0, -0.023, -length + 0.048], 0.012, 1);
    batch(hinge);
    tines.push({ hinge, mat, length });
  }
  return tines;
}

function brandTexture(color) {
  return painted(1024, 144, (ctx) => {
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 120px Georgia';
    ctx.fillText('Inkchime', 512, 78);
    for (const x of [137, 887]) {
      ctx.beginPath();
      for (let n = 0; n < 8; n++) {
        const a = (n * Math.PI) / 4,
          r = n % 2 ? 8 : 28;
        ctx.lineTo(x + r * Math.cos(a), 74 + r * Math.sin(a));
      }
      ctx.closePath();
      ctx.fill();
    }
  });
}

export function instrument(scene) {
  const m = enamel();
  const root = group(scene);
  const casing = group(root);
  basePlate(casing, m);
  batch(casing);
  const logo = stamp(root, brandTexture('#fff2da'), 2.71, 0.39, 0, 0.604, 2.175, 'z');
  const drum = group(root, center, axisY, axisZ);
  barrel(drum, m);
  const wheel = group(root, 2.518, axisY, axisZ);
  const driver = group(root, 2.518, axisY, 0.32);
  const module = (0.32 - axisZ) / 30;
  gear(wheel, 48, module, m.brass, 0.096, 7);
  cylinder(wheel, m.bright, 0.217, 0.152, [0, 0, 0], 'x');
  cylinder(wheel, m.steel, 0.121, 0.204, [0, 0, 0], 'x');
  ring(wheel, m.bright, 0.63, 0.015, [0.054, 0, 0], 'x');
  gear(driver, 12, module, m.bright, 0.114, 0);
  batch(wheel);
  const handle = group(root, 3.324, axisY, 0.32);
  crank(handle, m);
  const rack = group(root);
  const teeth = comb(rack, m);
  const nameplate = stamp(
    rack,
    painted(32, 32, () => {}),
    3.6,
    0.24,
    center,
    1.558,
    1.745,
    'z'
  );
  const labelColor = new THREE.Color('#e47432');
  const pinMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.038, 0.048, PIN_RADIUS - DRUM_RADIUS + 0.012, 12),
    m.bright,
    192
  );
  pinMesh.castShadow = true;
  pinMesh.receiveShadow = true;
  pinMesh.frustumCulled = false;
  drum.add(pinMesh);
  const selectedPin = new THREE.Mesh(
    new THREE.SphereGeometry(0.071, 20, 12),
    new THREE.MeshBasicMaterial({ color: '#ff4122', toneMapped: false })
  );
  selectedPin.visible = false;
  drum.add(selectedPin);
  let selection = null;
  const tool = new THREE.Object3D();
  let lastFinish, lastScale;
  let pins = [];
  const lastPluck = new Float64Array(TINES).fill(-100);
  const recent = new Float64Array(TINES);
  const next = new Float64Array(TINES);

  function configure(song, notes) {
    if (lastFinish !== song.finish) {
      const finish = FINISHES[song.finish];
      m.body.color.set(finish.body);
      labelColor.set(finish.ink);
      logo.material.map.dispose();
      logo.material.map = brandTexture(finish.print);
      lastFinish = song.finish;
    }
    if (lastScale !== song.scale) {
      nameplate.material.map.dispose();
      nameplate.material.map = painted(1800, 120, (ctx) => {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 56px monospace';
        ctx.fillStyle = '#29241c';
        for (let i = 0; i < TINES; i++) ctx.fillText(noteName(i, song.scale), 60 + 120 * i, 62);
      });
      lastScale = song.scale;
    }
    pins = notes;
    pinMesh.count = notes.length;
    notes.forEach(({ tine, phase }, i) => {
      const a = CONTACT - TAU * phase;
      const r = (PIN_RADIUS + DRUM_RADIUS - 0.012) / 2;
      tool.position.set(tineX(tine) - center, r * Math.sin(a), r * Math.cos(a));
      tool.rotation.set(Math.PI / 2 - a, 0, 0);
      tool.updateMatrix();
      pinMesh.setMatrixAt(i, tool.matrix);
    });
    pinMesh.instanceMatrix.needsUpdate = true;
  }
  function turn(phase, time, period, running) {
    const p = wrap(phase);
    drum.rotation.x = -TAU * p;
    wheel.rotation.x = drum.rotation.x;
    driver.rotation.x = TAU * p * CRANK_RATIO + Math.PI / 12;
    handle.rotation.x = TAU * p * CRANK_RATIO - 0.27;
    recent.fill(1);
    next.fill(-1);
    for (const pin of pins) {
      const dt = wrap(p - pin.phase);
      recent[pin.tine] = Math.min(recent[pin.tine], dt);
      next[pin.tine] = Math.max(next[pin.tine], dt - 1);
    }
    teeth.forEach(({ hinge, mat, length }, i) => {
      if (running && recent[i] * period < 0.25) lastPluck[i] = time - recent[i] * period;
      const elapsed = time - lastPluck[i];
      const lift = tineLift(next[i], elapsed, i);
      hinge.rotation.x = Math.asin(clamp(lift / length, -1, 1));
      mat.emissive
        .copy(labelColor)
        .multiplyScalar(
          (selection?.tine === i ? 0.53 : 0) + (elapsed >= 0 ? 1.06 * Math.exp(-elapsed * 10) : 0)
        );
    });
  }
  function select(pin) {
    selection = pin;
    selectedPin.visible = Boolean(pin);
    if (!pin) return;
    const a = CONTACT - TAU * pin.phase;
    selectedPin.position.set(tineX(pin.tine) - center, PIN_RADIUS * Math.sin(a), PIN_RADIUS * Math.cos(a));
  }
  function separate(amount) {
    drum.position.y = axisY + 1.18 * amount;
    drum.position.z = axisZ - 0.49 * amount;
    rack.position.set(-0.08 * amount, rise + 0.45 * amount, 0.9 * amount);
    wheel.position.set(2.518 + 0.98 * amount, axisY + 1.18 * amount, axisZ - 0.49 * amount);
    driver.position.set(wheel.position.x, wheel.position.y, 0.32 - 0.49 * amount);
    handle.position.set(3.324 + 0.98 * amount, axisY + 1.18 * amount, 0.32 - 0.49 * amount);
  }
  return {
    root,
    handle,
    drum,
    wheel,
    rack,
    logo,
    configure,
    turn,
    select,
    separate,
    pluck(tine, time) {
      lastPluck[tine] = time;
    },
  };
}
