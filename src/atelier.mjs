import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function painted(w, h, paint) {
  const surface = document.createElement('canvas');
  surface.width = w;
  surface.height = h;
  paint(surface.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(surface);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// A small, purpose-built HDR studio. Alternating white diffusers, a warm
// horizon and dark flags outline the curvature of the brass mechanism.
export function studioMap(renderer) {
  const width = 768,
    height = 384;
  const data = new Uint16Array(width * height * 4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < height; y++) {
    const v = y / height;
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const strip = (lo, hi, bottom, top, feather = 0.012) => {
        const d = Math.min(u - lo, hi - u, v - bottom, top - v);
        return Math.max(0, Math.min(1, 0.5 + d / feather));
      };
      const floor = v < 0.48;
      let light = floor ? 0.28 : 0.16 + (v - 0.48) * 0.55;
      light += 0.48 * Math.exp(-200 * (v - 0.53) ** 2);
      light *= 1 - 0.94 * strip(0.26, 0.73, 0.23, 0.49, 0.034);
      light *= 1 - 0.89 * strip(0.61, 0.83, 0.46, 0.68);
      light += 3.2 * strip(0.025, 0.25, 0.45, 0.8);
      light += 3.8 * strip(0.43, 0.7, 0.732, 0.8);
      light += 2.2 * strip(0.61, 0.68, 0.49, 0.625);
      light += 4.8 * strip(0.77, 0.95, 0.64, 0.77);
      light += 2.1 * strip(0.82, 0.84, 0.46, 0.615);
      light += 2.6 * strip(0.32, 0.36, 0.45, 0.69);
      light += 1.4 * strip(0.025, 0.98, 0.87, 0.99, 0.03);
      light *= 1 - 0.92 * strip(0.49, 0.72, 0.65, 0.718, 0.022);
      light *= 1 - 0.92 * strip(0.24, 0.67, 0.51, 0.576, 0.019);
      const j = (y * width + x) * 4;
      data[j] = half(light * (floor ? 1.09 : 1.0));
      data[j + 1] = half(light * (floor ? 0.91 : 0.985));
      data[j + 2] = half(light * (floor ? 0.76 : 0.96));
      data[j + 3] = half(1);
    }
  }
  const hdr = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  hdr.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const result = pmrem.fromEquirectangular(hdr);
  pmrem.dispose();
  hdr.dispose();
  return result.texture;
}

export function brushed(seed = 7, axial = false) {
  const rand = randomStream(seed);
  return painted(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, 0, w, h);
    if (axial) {
      ctx.translate(512, 0);
      ctx.rotate(Math.PI / 2);
    }
    for (let i = 0; i < 4900; i++) {
      const a = rand();
      ctx.fillStyle = a < 0.6 ? 'rgba(45,38,32,0.037)' : 'rgba(255,255,255,0.16)';
      ctx.fillRect(rand() * w - 100, rand() * h, 10 + rand() * 260, 0.25 + rand() * 0.82);
    }
  });
}

export function standard(color, metalness = 0, roughness = 0.45, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
}

// Approximate the solid angle blocked by nearby assemblies. Unlike a screen
// space filter this also works when the occluder is just outside the camera.
export function contactLighting(root) {
  const materials = new Set();
  root.traverse((part) => {
    if (part.isMesh && part.material.isMeshStandardMaterial) materials.add(part.material);
  });
  for (const material of materials) {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 vMachine;\n' +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\n vMachine = worldPosition.xyz;'
        );
      shader.fragmentShader =
        'varying vec3 vMachine;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 p = vMachine;
        vec3 nWorld = normalize(vec3(vec4(normal,0.) * viewMatrix));
        vec2 drum = p.yz - vec2(2.13, -.63);
        float seat = (1. - smoothstep(1.19,1.56,p.y)) * smoothstep(.87,1.13,p.y);
        float span = 1. - smoothstep(2.08,2.69,abs(p.x+.41));
        float underDrum = exp(-1.55*pow(abs(p.z+.63),2.0))*span;
        float underComb = (1.-smoothstep(.60,1.03,abs(p.z-.98)))*span;
        float pillar = length(max(abs(vec2(abs(p.x+.41)-2.29,p.z+.63))-vec2(.16,.52),0.));
        float shadow = 1. - .60*seat*underDrum;
        shadow *= 1.-.69*seat*underComb;
        shadow *= 1.-.50*seat*exp(-19.*pillar);
        shadow *= 1.-.64*seat*exp(-6.*abs(p.x-2.51))*(1.-smoothstep(.67,1.24,abs(p.z+.18)));
        shadow *= 1.-.47*span*(1.-smoothstep(1.15,1.94,p.y))*smoothstep(1.13,1.22,p.y)
                       *(1.-max(0.,nWorld.y));
        shadow *= 1.-.40*span*exp(-11.*abs(p.z-1.30))*smoothstep(1.8,2.17,p.y)*max(0.,nWorld.y);
        shadow *= 1.-.39*span*exp(-9.*abs(length(drum)-.79))*smoothstep(.72,1.0,dot(nWorld,vec3(0.,0.,1.)));
        shadow *= .72+.28*smoothstep(.09,.58,p.y);
        outgoingLight *= mix(vec3(shadow),vec3(1.),.025);
        #include <opaque_fragment>
        `
        );
    };
  }
}

export function group(parent, x = 0, y = 0, z = 0) {
  const node = new THREE.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}
export function solid(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export function box(parent, material, size, pos, radius = 0.02, segments = 2) {
  const geometry = radius
    ? new RoundedBoxGeometry(...size, segments, radius)
    : new THREE.BoxGeometry(...size);
  return solid(parent, geometry, material, ...pos);
}
export function cylinder(parent, material, r, h, pos, axis = 'y', sides = 64) {
  const geo = new THREE.CylinderGeometry(r, r, h, sides);
  if (axis === 'x') geo.rotateZ(-Math.PI / 2);
  if (axis === 'z') geo.rotateX(Math.PI / 2);
  return solid(parent, geo, material, ...pos);
}
export function ring(parent, material, r, wire, pos, axis = 'y', sides = 72) {
  const geo = new THREE.TorusGeometry(r, wire, 8, sides);
  if (axis === 'x') geo.rotateY(Math.PI / 2);
  if (axis === 'y') geo.rotateX(Math.PI / 2);
  return solid(parent, geo, material, ...pos);
}

// Large plan-view corner radii and a much smaller rolled lip, as on drawn metal.
export function slab(parent, material, size, pos, radius, lip = 0.02) {
  const [w, h, d] = size;
  const a = w / 2 - lip,
    b = d / 2 - lip;
  const r = Math.min(a, b, radius);
  const shape = new THREE.Shape();
  shape.moveTo(-a + r, -b);
  shape.lineTo(a - r, -b);
  shape.absarc(a - r, -b + r, r, -Math.PI / 2, 0);
  shape.lineTo(a, b - r);
  shape.absarc(a - r, b - r, r, 0, Math.PI / 2);
  shape.lineTo(-a + r, b);
  shape.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(-a, -b + r);
  shape.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h - 2 * lip,
    bevelEnabled: lip > 0,
    bevelThickness: lip,
    bevelSize: lip,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geo.translate(0, 0, lip - h / 2);
  geo.rotateX(-Math.PI / 2);
  return solid(parent, geo, material, ...pos);
}

// Combine rigid parts by material. A moving wheel keeps a single transform,
// even when its details include dozens of screws, ridges and spokes.
export function batch(parent) {
  parent.updateWorldMatrix(true, true);
  const inv = parent.matrixWorld.clone().invert();
  const buckets = new Map();
  parent.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh) return;
    const list = buckets.get(obj.material) ?? [];
    list.push(obj);
    buckets.set(obj.material, list);
  });
  for (const [material, list] of buckets) {
    if (list.length < 2) continue;
    const parts = list.map((obj) => {
      const m = new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld);
      const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      geo.applyMatrix4(m);
      obj.removeFromParent();
      obj.geometry.dispose();
      return geo;
    });
    const combined = mergeGeometries(parts);
    if (combined) solid(parent, combined, material, 0, 0, 0);
    parts.forEach((p) => p.dispose());
  }
}

export function stamp(parent, texture, w, h, x, y, z, axis = 'y') {
  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    roughness: 0.53,
    depthWrite: false,
  });
  const obj = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  obj.position.set(x, y, z);
  if (axis === 'y') obj.rotation.x = -Math.PI / 2;
  if (axis === 'x') obj.rotation.y = Math.PI / 2;
  obj.receiveShadow = true;
  parent.add(obj);
  return obj;
}

export function ground(scene) {
  // Broad penumbra and tight contact patch underneath the four rubber feet.
  const texture = painted(768, 640, (ctx, w, h) => {
    const layer = (x, y, a, b, blur, alpha, r = 24) => {
      ctx.filter = 'blur(' + blur + 'px)';
      ctx.fillStyle = 'rgba(55,33,17,' + alpha + ')';
      ctx.beginPath();
      ctx.roundRect(x - a / 2, y - b / 2, a, b, r);
      ctx.fill();
    };
    layer(w / 2 + 35, h / 2 + 16, 394, 271, 37, 0.25);
    layer(w / 2 + 18, h / 2 + 15, 355, 218, 18, 0.25);
    layer(w / 2, h / 2, 351, 223, 12, 0.29);
    for (const x of [-152, 152]) for (const y of [-95, 95]) layer(w / 2 + x, h / 2 + y, 34, 28, 6, 0.47);
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(12.8, 10.67),
    new THREE.MeshBasicMaterial({ transparent: true, map: texture, toneMapped: false, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.006;
  scene.add(mesh);
}
