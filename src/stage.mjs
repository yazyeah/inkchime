import * as THREE from 'three';
import { studioMap, ground, contactLighting } from './atelier.mjs';
import { instrument } from './instrument.mjs';
import { clamp, CRANK_RATIO } from './score.mjs';

const TAU = Math.PI * 2;
const rad = (degrees) => (degrees * Math.PI) / 180;
const studio = { azimuth: rad(29), elevation: rad(32), zoom: 1.095, x: 0.18, y: 1.31, z: 0 };
const viewpoints = {
  studio,
  night: { azimuth: rad(22), elevation: rad(24), zoom: 1.23, x: 0.25, y: 1.48, z: 0 },
  overhead: { azimuth: 0, elevation: rad(85), zoom: 1.06, x: 0.25, y: 1.45, z: 0 },
  detail: { azimuth: rad(-17), elevation: rad(43), zoom: 1.65, x: -0.24, y: 2.11, z: 0 },
  gears: { azimuth: rad(65), elevation: rad(23), zoom: 1.68, x: 2.19, y: 1.97, z: -0.05 },
  exploded: { azimuth: rad(23), elevation: rad(24), zoom: 0.89, x: 0.76, y: 2.0, z: 0 },
};

export function createStage(canvas, callbacks) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.environment = studioMap(renderer);
  scene.environmentIntensity = 0.81;
  const camera = new THREE.OrthographicCamera(-5, 5, 4, -4, 0.1, 86);
  const key = new THREE.DirectionalLight(0xfff2dc, 2.23);
  key.position.set(-4.7, 8.5, -3.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.25, far: 25 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00021;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xf5f7ff, 1.16);
  rim.position.set(3, 4, 5.7);
  scene.add(rim);
  ground(scene);
  const model = instrument(scene);
  contactLighting(model.root);
  const labels = [...document.querySelectorAll('#labels span')];
  const scratch = new THREE.Vector3();
  function trackLabels() {
    // Attach the callouts to each assembly through the same camera used for
    // the model. Keep titles within the glass even during a close orbit.
    const anchors = [model.drum, model.wheel, model.rack];
    for (let i = 0; i < labels.length; i++) {
      const node = labels[i];
      if (i === 2) scratch.set(-0.5, 1.53, 1.77);
      else scratch.set(i === 0 ? -0.84 : 0, i === 0 ? 0.8 : 0.64, 0);
      scratch.applyMatrix4(anchors[i].matrixWorld).project(camera);
      const dx = i === 1 ? width * 0.062 : 0;
      const dy = (i === 2 ? 1 : -1) * Math.max(20, height * 0.067);
      const x = ((1 + scratch.x) * width) / 2;
      const y = ((1 - scratch.y) * height) / 2;
      const lx = clamp(x + dx, 58, width - 58),
        ly = clamp(y + dy, Math.max(29, height * 0.052), height - 47);
      node.style.transform = 'translate(' + lx + 'px,' + ly + 'px) translate(-50%,-50%)';
      node.style.setProperty('--track-distance', Math.hypot(y - ly, x - lx) + 'px');
      node.style.setProperty('--track-angle', Math.atan2(y - ly, x - lx) + 'rad');
      node.hidden = x < 0 || x > width || y < 0 || y > height;
    }
  }

  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const state = { ...studio, split: 0 };
  let target = { ...state };
  let prev = performance.now() / 1000;
  let dirty = true;
  let width = 0,
    height = 0;
  let drag = null;
  let ratio = Math.min(window.devicePixelRatio || 1, 2.75);
  let frames = 0,
    slow = 0,
    activeUntil = 0,
    night = false,
    wasPlaying = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight);
    if (w === width && h === height) return;
    width = w;
    height = h;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    dirty = true;
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  function aim(delta) {
    let changed = false;
    const ease = reduced.matches ? 1 : 1 - Math.exp(-delta * (drag ? 46 : 8.7));
    for (const key in state) {
      const gap = target[key] - state[key];
      if (Math.abs(gap) > 0.00007) {
        state[key] += gap * ease;
        changed = true;
      } else state[key] = target[key];
    }
    if (!changed && !dirty) return false;
    model.separate(state.split);
    const { x, y, z, azimuth, elevation, zoom } = state;
    const aspect = width / height;
    const half = Math.max(4.98 / aspect, 3.75) / zoom;
    Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
    camera.position.set(
      x + 17 * Math.sin(azimuth) * Math.cos(elevation),
      y + 17 * Math.sin(elevation),
      z + 17 * Math.cos(azimuth) * Math.cos(elevation)
    );
    camera.lookAt(x, y, z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return true;
  }
  function view(name) {
    night = name === 'night';
    key.color.set(night ? 0xffcb9d : 0xfff2dc);
    rim.color.set(night ? 0x88bcff : 0xf5f7ff);
    rim.intensity = night ? 1.54 : 1.16;
    scene.environmentIntensity = night ? 0.56 : 0.81;
    target = { ...viewpoints[name], split: name === 'exploded' ? 1 : 0 };
    dirty = true;
  }
  function zoom(factor) {
    target.zoom = clamp(factor * target.zoom, 0.77, 2.22);
    dirty = true;
  }
  function hit(e) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2
    );
    ray.setFromCamera(pointer, camera);
    for (const part of ['handle', 'drum', 'logo']) {
      if (ray.intersectObject(model[part], true).length) return part;
    }
    return 'studio';
  }
  function crankAngle() {
    const point = new THREE.Vector3();
    const ok = ray.ray.intersectPlane(
      new THREE.Plane(new THREE.Vector3(1, 0, 0), -model.handle.position.x - 0.57),
      point
    );
    if (!ok || Math.abs(ray.ray.direction.x) < 0.16) return null;
    return Math.atan2(-(point.y - model.handle.position.y), point.z - model.handle.position.z);
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (drag || e.button !== 0) return;
    const part = hit(e);
    drag = { part, x: e.clientX, y: e.clientY, id: e.pointerId, angle: crankAngle(), distance: 0 };
    canvas.setPointerCapture(e.pointerId);
    canvas.dataset.drag = part;
    if (part === 'handle' || part === 'drum') callbacks.start();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse') {
        const over = hit(e);
        if (canvas.dataset.over !== over) canvas.dataset.over = over;
      }
      return;
    }
    if (e.pointerId !== drag.id) return;
    const { x, y, part } = drag;
    const dx = e.clientX - x,
      dy = e.clientY - y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.distance += Math.hypot(dx, dy);
    if (part === 'studio' || part === 'logo') {
      target.azimuth = clamp(target.azimuth - dx * 0.009, -1.49, 1.49);
      target.elevation = clamp(target.elevation + dy * 0.009, 0.11, 1.51);
      dirty = true;
    } else if (part === 'handle') {
      hit(e);
      const angle = crankAngle();
      let diff = -dy * 0.026;
      if (angle !== null && drag.angle !== null) {
        diff = angle - drag.angle;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      }
      callbacks.turn(clamp(diff, -0.84, 0.84) / TAU / CRANK_RATIO);
      drag.angle = angle;
    } else {
      callbacks.turn(clamp((-dy / Math.min(width, height)) * 1.1, -0.08, 0.08));
    }
  });
  function release(e) {
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.part === 'handle' || drag.part === 'drum') callbacks.stop();
    if (drag.part === 'logo' && drag.distance < 7 && e.type === 'pointerup') callbacks.stars();
    delete canvas.dataset.drag;
    drag = null;
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(event, release);
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0017));
    },
    { passive: false }
  );
  let interrupted = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    interrupted = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    interrupted = false;
    scene.environment = studioMap(renderer);
    dirty = true;
  });

  return {
    view,
    zoom,
    select(pin) {
      model.select(pin);
      dirty = true;
    },
    setSong(song, pins) {
      model.configure(song, pins);
      dirty = true;
    },
    pluck(tine, time) {
      model.pluck(tine, time);
      activeUntil = time + 0.84;
      dirty = true;
    },
    draw(phase, now, period, playing) {
      if (interrupted) return;
      const dt = clamp(now - prev, 0.001, 0.09);
      prev = now;
      if (wasPlaying && !playing) activeUntil = now + 0.82;
      wasPlaying = playing;
      const moving = aim(dt);
      if (!playing && !moving && !dirty && now > activeUntil && phase === this.last) return;
      model.turn(phase, now, period, playing);
      renderer.render(scene, camera);
      if (state.split > 0.01 && moving) trackLabels();
      this.last = phase;
      dirty = false;
      // Sustained slow frames trigger cheaper shading on small devices.
      if (playing && !document.hidden && ++frames > 24) {
        slow += dt > 0.027 ? 1 : 0;
        if (frames === 90) {
          if (slow > 22 && ratio > 0.85) {
            ratio = Math.max(0.82, ratio * 0.8);
            renderer.setPixelRatio(ratio);
          }
          frames = 0;
          slow = 0;
        }
      }
    },
  };
}
