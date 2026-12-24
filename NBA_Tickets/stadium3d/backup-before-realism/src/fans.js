// The crowd: three InstancedMeshes (tops, skin, trousers + hair), one fan per occupied seat.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SHIRTS = [0xfdb927, 0xfdb927, 0xfdb927, 0x552583, 0x552583, 0xf1f1ee, 0xf1f1ee, 0x1d1f24, 0x1d1f24, 0x7b7f87, 0x2e4a78, 0x8c2f39, 0x2f6b4f];
const SKINS = [0xf1c9a5, 0xe0ac84, 0xc68a62, 0x9c6644, 0x70462f, 0x4f3124];
const DARKS = [0x17181c, 0x2a2019, 0x4a3020, 0x23304a, 0x3b5170, 0x55504a, 0x8a6a40];

function parts() {
  const at = (g, x, y, z) => (g.index ? g.toNonIndexed() : g).translate(x, y, z);
  const box = (w, h, d, x, y, z) => at(new THREE.BoxGeometry(w, h, d), x, y, z);
  const torso = new THREE.CylinderGeometry(0.18, 0.14, 0.52, 7).scale(1, 1, 0.68);
  const shirt = [at(torso, 0, 0.8, -0.08)];
  const skin = [at(new THREE.IcosahedronGeometry(0.115, 1), 0, 1.2, -0.07)];
  const dark = [at(new THREE.SphereGeometry(0.125, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(-0.35), 0, 1.215, -0.08)];
  for (const s of [-1, 1]) {
    shirt.push(box(0.085, 0.3, 0.1, s * 0.205, 0.85, -0.08));
    skin.push(box(0.065, 0.065, 0.28, s * 0.19, 0.69, 0.06));
    dark.push(box(0.13, 0.13, 0.4, s * 0.095, 0.55, 0.08), box(0.11, 0.5, 0.11, s * 0.095, 0.27, 0.27));
  }
  return [shirt, skin, dark].map((list) => mergeGeometries(list));
}

export function createFans(seats) {
  const time = { value: 0 }, excite = { value: 0 };
  // idle sway, plus jumping to their feet when the home side scores
  const material = () => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { time, excite });
      shader.vertexShader = 'uniform float time; uniform float excite;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float phase = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
        if (position.y > 0.6) {
          transformed.x += sin(time * 1.3 + phase) * 0.018;
          transformed.y += excite * (0.22 + 0.1 * abs(sin(time * 9.0 + phase))) * step(1.6, phase);
        }`);
    };
    m.customProgramCacheKey = () => 'fan';
    return m;
  };

  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  // benches and the scorer's table are filled by the game, not the crowd
  const seatOf = [];
  seats.forEach((s, i) => {
    if (s.tier !== 'Bench' && s.tier !== 'Official' && rnd() < 0.95) seatOf.push(i);
  });
  const fanOf = new Map(seatOf.map((seat, fan) => [seat, fan]));

  const palettes = [SHIRTS, SKINS, DARKS];
  const meshes = parts().map((geometry) => new THREE.InstancedMesh(geometry, material(), seatOf.length));
  const o = new THREE.Object3D(), color = new THREE.Color();
  const matrices = seatOf.map((seat, fan) => {
    const s = seats[seat];
    o.position.set(s.x, s.y, s.z);
    o.rotation.set(0, s.yaw + (rnd() - 0.5) * 0.3, 0);
    o.scale.setScalar(0.92 + rnd() * 0.14);
    o.updateMatrix();
    meshes.forEach((m, k) => {
      m.setMatrixAt(fan, o.matrix);
      m.setColorAt(fan, color.set(pick(palettes[k])));
    });
    return o.matrix.clone();
  });
  meshes.forEach((m) => { m.computeBoundingSphere(); m.receiveShadow = true; });

  const group = new THREE.Group();
  group.add(...meshes);
  const gone = new THREE.Matrix4().makeScale(0, 0, 0);
  const hidden = new Set();
  return {
    group,
    meshes,
    count: seatOf.length,
    seatOf,
    /** Empty one seat (or pass null to refill all). */
    vacate(seat) {
      const set = (fan, matrix) => meshes.forEach((m) => { m.setMatrixAt(fan, matrix); m.instanceMatrix.needsUpdate = true; });
      hidden.forEach((fan) => set(fan, matrices[fan]));
      hidden.clear();
      const fan = fanOf.get(seat);
      if (fan !== undefined) { set(fan, gone); hidden.add(fan); }
    },
    update(t, cheer) { time.value = t; excite.value = cheer; },
  };
}
