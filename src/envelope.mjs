import * as THREE from 'three';
import { lining, pocket, insert, flap, waxSeal } from './stationery.mjs';
import { HALF_W, HALF_H, bendAt, pullBend, advanceBend, letGo, curlPoint } from './folds.mjs';
import { songbird } from './songbird.mjs';
import { clamp, FINISHES } from './score.mjs';

const point = new THREE.Vector3();
const ease = (v) => {
  const f = clamp(v, 0, 1);
  return f * f * (3 - 2 * f);
};
const now = () => performance.now() / 1000;
let studio;

// One small scene is reused across letters. Only the insert and the seal
// change between recipients. All layers share the same material coordinates.
function paperStudio() {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-5.12, 5.12, 5.2, -5.2, 0.1, 40);
  camera.position.z = 16;
  const key = new THREE.DirectionalLight(0xfff7ec, 2.04);
  key.position.set(-3.2, 5.3, 7.7);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -5.25, right: 5.25, top: 6.5, bottom: -5, near: 0.1, far: 18 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.normalBias = 0.012;
  key.shadow.bias = -0.00019;
  key.shadow.radius = 5;
  const fill = new THREE.HemisphereLight(0xffffff, 0xe8e1de, 1.87);
  fill.position.set(0, 3, 7);
  const rim = new THREE.DirectionalLight(0xeaeffe, 0.54);
  rim.position.set(3, 1, 1.5);
  scene.add(key, fill, rim);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.ShadowMaterial({ color: 0x653f23, opacity: 0.11 })
  );
  shadow.position.z = -0.17;
  shadow.receiveShadow = true;
  scene.add(shadow);
  const body = new THREE.Group();
  scene.add(body);
  const layers = [];
  function sheet(kind, texture, z, scale = 1) {
    const geo = new THREE.PlaneGeometry(2 * HALF_W * scale, 2 * HALF_H * scale, 48, 30);
    const material = new THREE.MeshLambertMaterial({
      side: THREE.DoubleSide,
      alphaTest: 0.4,
      map: texture,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    body.add(mesh);
    const attr = geo.getAttribute('position');
    layers.push({ kind, mesh, z, attr, rest: attr.array.slice() });
    return mesh;
  }
  sheet('back', lining(), 0);
  const letter = sheet('note', null, 0.027, 0.925);
  sheet('front', pocket(), 0.056);
  sheet('flap', flap(), 0.088);
  const seal = waxSeal();
  body.add(seal.root);
  const flutter = songbird(body);
  const corners = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ];
  const gems = corners.map(() => {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.067, 0),
      new THREE.MeshStandardMaterial({ color: '#c58e3f', roughness: 0.36, metalness: 0.28 })
    );
    body.add(gem);
    return gem;
  });
  const canvas = renderer.domElement;
  canvas.className = 'folds';
  canvas.setAttribute('aria-hidden', 'true');
  let size = 0;
  function resize() {
    const width = Math.max(1, canvas.clientWidth);
    const ratio = Math.min(2.65, devicePixelRatio, 2048 / width);
    if (width * ratio === size) return;
    size = width * ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, canvas.clientHeight, false);
  }
  function configure(song) {
    letter.material.map?.dispose();
    letter.material.map = insert(song);
    letter.material.needsUpdate = true;
    seal.wax.color.set(song.finish === 'oat' ? '#9d4926' : FINISHES[song.finish].body).multiplyScalar(0.65);
    seal.wax.emissive.set(0);
  }
  function draw(folds, elapsed, flight, mask, hover) {
    resize();
    const angle = 3.165 * ease((elapsed - 0.03) / 0.84);
    const hinge = 0.088 - 0.105 * ease((elapsed - 0.52) / 0.31);
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const slide = ease((elapsed - 0.67) / 0.82);
    const put = (p, x, y, z, kind) => {
      if (kind === 'flap') {
        const dy = HALF_H - y;
        p.set(x, HALF_H - dy * cos + z * sin, hinge + dy * sin + z * cos);
      } else if (kind === 'note') {
        const q = clamp((y + slide * 3.15 - HALF_H) / 2.4, 0, 1.15);
        p.set(x, y + slide * 3.15, z + q * q * 0.82);
      } else p.set(x, y, z);
      for (const fold of folds) curlPoint(p, fold);
    };
    for (const { kind, mesh, z, attr, rest } of layers) {
      for (let i = 0; i < attr.count; i++) {
        put(point, rest[i * 3], rest[i * 3 + 1], kind === 'flap' ? 0 : z, kind);
        attr.setXYZ(i, point.x, point.y, point.z);
      }
      attr.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
    put(seal.root.position, 0, -0.044, 0, 'flap');
    seal.root.rotation.x = -angle;
    seal.root.scale.setScalar(1 + hover * 0.047);
    seal.wax.emissive.setRGB(0.065 * hover, 0.021 * hover, 0.004 * hover);
    for (let i = 0; i < 4; i++) {
      const gem = gems[i];
      const [x, y] = corners[i];
      put(gem.position, x * 3.04, y * 1.82, 0.102, 'front');
      const active = Boolean(mask & (1 << i));
      const pulse = flight >= 0 && flight < 3.35 ? 0.5 + 0.5 * Math.sin(flight * 8 - i * 1.55) : 0;
      gem.rotation.set(0.38, 0.75, Math.PI / 4 + pulse);
      gem.scale.setScalar(active ? 1.44 + pulse : 0.68);
      gem.material.emissive.setRGB(active ? 0.96 : 0, active ? 0.45 : 0, active ? 0.07 : 0);
    }
    flutter(flight);
    body.position.y = -slide * 0.91;
    body.rotation.z = slide * 0.055;
    renderer.render(scene, camera);
  }
  return { canvas, configure, draw };
}

function locationOnSheet(host, e) {
  const box = host.getBoundingClientRect();
  const dx = e.clientX - box.left - box.width / 2,
    dy = e.clientY - box.top - box.height / 2;
  const transform = getComputedStyle(host).transform;
  const p =
    transform === 'none'
      ? { x: dx, y: dy }
      : new DOMPoint(dx, dy).matrixTransform(new DOMMatrix(transform).inverse());
  return [(2 * HALF_W * p.x) / host.offsetWidth, (-2 * HALF_H * p.y) / host.offsetHeight];
}

export function mountEnvelope(host, song, callbacks) {
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let sculpted = false;
  if (!reduce && !document.body.classList.contains('flat')) {
    try {
      studio ??= paperStudio();
      studio.configure(song);
      sculpted = true;
    } catch {
      /* Keep the four musical corners even without WebGL. */
    }
  }
  const wrap = host.closest('#wrap');
  const status = document.createElement('span');
  status.className = 'corner-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  host.append(status);
  const zh = document.documentElement.lang.startsWith('zh');
  let studs = [];
  if (sculpted) {
    host.append(studio.canvas);
    host.classList.add('sculpted');
    wrap.classList.add('paper-letter');
  } else {
    // Reduced motion and canvas-only devices keep both the ear training
    // and the hidden paper bird. No automatic flight or oscillation.
    host.classList.add('embossed');
    wrap.classList.add('quiet-letter');
    host.insertAdjacentHTML(
      'beforeend',
      '<span class="studs" aria-hidden="true"><b></b><b></b><b></b><b></b></span>' +
        '<svg class="folded-bird" aria-hidden="true" viewBox="0 0 100 72">' +
        '<path fill="#bf7c23" d="M3 21 44 37 62 65 29 49Z"/>' +
        '<path fill="#eab14d" d="M16 4 67 32 53 47 36 38Z"/>' +
        '<path fill="#9d5b17" d="M16 4 53 47 62 65 36 38Z"/>' +
        '<path fill="#ffd37a" d="M31 44 73 37 62 65 50 54Z"/>' +
        '<path fill="#c68d2f" d="M55 46 80 13 88 18 62 65Z"/>' +
        '<path fill="#95601c" d="M80 13 92 15 98 27Z"/>' +
        '<path fill="#e8a935" d="M38 44 78 3 66 37Z"/></svg>'
    );
    studs = Array.from(host.querySelectorAll('.studs b'));
  }
  const controller = new AbortController();
  const bind = (node, type, fn) => node.addEventListener(type, fn, { signal: controller.signal });
  let folds = [],
    mask = 0,
    birdAt = Infinity,
    openedAt = Infinity,
    prev = now(),
    hover = 0,
    target = 0,
    dirty = true;
  const active = new Map();
  const mark = (i) => {
    if (i < 0 || (Number.isFinite(birdAt) && now() - birdAt < 3.78)) return;
    mask |= 1 << i;
    host.dataset.corners = mask;
    studs[i]?.classList.add('lit');
    const count = mask.toString(2).split('1').length - 1;
    status.textContent =
      mask === 15
        ? zh
          ? '四角齐鸣，纸鹤出现了。'
          : 'All four corners played. A paper crane appears.'
        : zh
          ? '已找到 ' + count + ' 个信角，共 4 个。'
          : count + ' of 4 musical corners found.';
    if (mask === 15) {
      birdAt = now();
      wrap.classList.add('sky');
      callbacks.surprise();
    }
  };
  function press(x, y, id) {
    if (openedAt !== Infinity) return;
    const fold = bendAt(x, y);
    if (sculpted) {
      if (folds.length >= 8) folds.shift();
      folds.push(fold);
      if (id !== undefined) active.set(id, fold);
      else letGo(fold);
    }
    callbacks.touch(fold.side, clamp(0.5 + x / 6.4, 0, 1));
    mark(fold.side);
    dirty = true;
  }
  bind(host, 'pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.stamp-button') || openedAt !== Infinity) return;
    const [x, y] = locationOnSheet(host, e);
    host.setPointerCapture(e.pointerId);
    press(x, y, e.pointerId);
  });
  bind(host, 'pointermove', (e) => {
    const fold = active.get(e.pointerId);
    if (fold) pullBend(fold, ...locationOnSheet(host, e));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    bind(host, type, (e) => {
      const fold = active.get(e.pointerId);
      if (fold) letGo(fold);
      active.delete(e.pointerId);
    });
  const seal = host.querySelector('.stamp-button');
  bind(seal, 'pointerenter', () => {
    target = 1;
  });
  bind(seal, 'pointerleave', () => {
    target = 0;
  });
  bind(seal, 'keydown', (e) => {
    if (['1', '2', '3', '4'].includes(e.key) && !e.repeat) {
      const i = Number(e.key) - 1;
      press([1, 2].includes(i) ? 3.07 : -3.07, i < 2 ? 1.85 : -1.85);
    }
  });
  bind(window, 'resize', () => {
    dirty = true;
  });
  function draw(time) {
    const dt = clamp(time - prev, 0, 0.085);
    prev = time;
    let flight = time - birdAt;
    if (flight > 3.78) {
      birdAt = Infinity;
      flight = -Infinity;
      mask = 0;
      host.dataset.corners = 0;
      wrap.classList.remove('sky');
      dirty = true;
      for (const stud of studs) stud.classList.remove('lit');
      status.textContent = '';
    }
    if (!sculpted) return;
    const elapsed = time - openedAt;
    if (!dirty && !folds.length && flight < 0 && elapsed < 0 && Math.abs(hover - target) < 0.002) return;
    hover += (target - hover) * (1 - Math.exp(-dt * 15));
    for (const fold of folds) advanceBend(fold, dt);
    folds = folds.filter((f) => f.held || Math.abs(f.angle) > 0.001 || Math.abs(f.velocity) > 0.015);
    studio.draw(folds, elapsed, flight, mask, hover);
    dirty = false;
  }
  draw(prev);
  return {
    draw,
    openingTime: reduce ? 0 : sculpted ? 1600 : 940,
    open() {
      for (const fold of folds) letGo(fold);
      target = 0;
      openedAt = now();
    },
    dispose() {
      controller.abort();
      if (sculpted) studio.canvas.remove();
      wrap.classList.remove('paper-letter', 'quiet-letter', 'sky');
    },
  };
}
