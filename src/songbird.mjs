import * as THREE from 'three';
import { group, solid } from './atelier.mjs';
import { clamp } from './score.mjs';

const TAU = 2 * Math.PI;

// Origami crane. Each triangle is a face of the folded sheet. The two
// leading creases are the hinge axes and the long tips lag the wing roots.
export function songbird(scene) {
  const bird = group(scene);
  const paper = ['#fff7df', '#f9dca1', '#d66736', '#a23921', '#ecaf59', '#fffaf1'].map(
    (color) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })
  );
  function facet(parent, color, ...vertices) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
    geometry.computeVertexNormals();
    return solid(parent, geometry, paper[color], 0, 0, 0);
  }
  const chest = [0.29, 0.04, 0],
    back = [-0.18, 0.13, 0],
    belly = [-0.06, -0.22, 0];
  const head = [0.58, 0.52, 0],
    neck = [0.49, 0.38, 0],
    beak = [0.86, 0.33, 0];
  const wings = [];
  for (const dir of [-1, 1]) {
    const side = [-0.05, 0, dir * 0.12];
    facet(bird, dir > 0 ? 4 : 1, chest, belly, side);
    facet(bird, 0, chest, side, back);
    facet(bird, 1, back, side, [-0.98, 0.4, 0.035 * dir]);
    facet(bird, 4, side, belly, [-0.98, 0.4, 0.035 * dir]);
    facet(bird, 0, chest, head, side);
    facet(bird, 1, neck, head, [0.625, 0.5, 0.042 * dir]);
    facet(bird, 2, neck, beak, [0.625, 0.5, 0.042 * dir]);
    const wing = group(bird, -0.07, 0.07, 0.07 * dir);
    const a = [0.285, -0.03, 0],
      b = [-0.18, -0.04, 0],
      c = [-0.38, 0.12, 0.51 * dir],
      d = [0.13, 0.03, 0.57 * dir];
    facet(wing, 0, a, b, c);
    facet(wing, 1, a, d, c);
    const tip = group(wing, 0, 0, 0.53 * dir);
    const edge = [-0.49, 0.17, 0.69 * dir];
    facet(tip, 5, [-0.38, 0.12, -0.02 * dir], [0.13, 0.03, 0.04 * dir], edge);
    facet(tip, 4, [-0.38, 0.12, -0.02 * dir], [-0.51, -0.012, 0.45 * dir], edge);
    wings.push({ dir, wing, tip });
  }
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.89, -1.71, 0.48),
    new THREE.Vector3(-3.36, -0.52, 1.06),
    new THREE.Vector3(-2.33, 1.52, 1.37),
    new THREE.Vector3(-0.55, 2.05, 1.55),
    new THREE.Vector3(0.93, 1.12, 1.33),
    new THREE.Vector3(2.74, 0.9, 1.65),
    new THREE.Vector3(4.98, 2.46, 1.6),
  ]);
  const sparks = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ color: '#dea136' }),
    44
  );
  sparks.frustumCulled = false;
  scene.add(sparks);
  const cursor = new THREE.Object3D();
  const at = new THREE.Vector3(),
    vel = new THREE.Vector3();
  bird.visible = sparks.visible = false;
  return (elapsed) => {
    const t = elapsed / 3.35;
    bird.visible = sparks.visible = t >= 0 && t < 1.12;
    if (!bird.visible) return;
    const progress = clamp(t, 0, 1);
    path.getPointAt(progress, at);
    path.getTangentAt(progress, vel);
    const beat = elapsed * TAU * 2.29;
    const gain = Math.min(1, progress * 7, (1 - progress) * 8);
    bird.position.copy(at);
    bird.position.y += Math.sin(beat - 0.87) * 0.084;
    bird.rotation.set(
      0.48 + 0.13 * Math.sin(t * TAU * 1.3),
      -0.26 * vel.y,
      Math.atan2(vel.y, vel.x) * 0.61 + 0.078 * Math.cos(beat),
      'ZXY'
    );
    bird.scale.setScalar(gain * 0.85);
    for (const { dir, wing, tip } of wings) {
      wing.rotation.x = -dir * (0.28 + 0.96 * Math.cos(beat));
      tip.rotation.x = -dir * (0.5 * Math.cos(beat - 0.78) - 0.13);
    }
    for (let i = 0; i < sparks.count; i++) {
      const k = i / (sparks.count - 1);
      const age = (t - k) / 0.26;
      path.getPointAt(k, cursor.position);
      cursor.position.y += 0.057 * Math.sin(i * 1.9) - age * age * 0.16;
      cursor.rotation.z = elapsed * 1.68 + i * 2;
      const size = age >= 0 && age <= 1 ? Math.sin(Math.PI * age) * (0.019 + 0.012 * (i % 4)) : 0;
      cursor.scale.set(size * 0.66, size * 1.34, size);
      cursor.updateMatrix();
      sparks.setMatrixAt(i, cursor.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
  };
}
