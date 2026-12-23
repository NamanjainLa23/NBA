import * as THREE from 'three';
import { perimeter, pointAt, sample } from './layout.js';

export const std = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

/** Sweep a (d, y) profile all the way round the oval. */
export function sweep(profile, material, segments = 240) {
  const pos = [], uv = [], index = [];
  for (let p = 0; p < profile.length - 1; p++) {
    const base = pos.length / 3;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      for (const [j, [d, y]] of [profile[p], profile[p + 1]].entries()) {
        const q = sample(i === segments ? 0 : t, d);
        pos.push(q.x, y, q.z);
        uv.push(t, j);
      }
    }
    for (let i = 0; i < segments; i++) {
      const a = base + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  material.side = THREE.DoubleSide;
  return new THREE.Mesh(g, material);
}

/** Many copies of one box/cylinder; items are [position, rotationY, scale?]. */
export function instances(geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const o = new THREE.Object3D();
  items.forEach(([p, ry = 0, s], i) => {
    o.position.set(...p);
    o.rotation.set(0, ry, 0);
    o.scale.set(...(s ?? [1, 1, 1]));
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  return mesh;
}

/** Evenly spaced spots round the oval at offset d, facing the court. */
export function ring(count, d, phase = 0) {
  const step = perimeter(d) / count;
  return Array.from({ length: count }, (_, i) => {
    const p = pointAt((i + phase) * step, d);
    return { ...p, yaw: Math.atan2(-p.nx, -p.nz), step };
  });
}

/** Thin struts between pairs of points, as one InstancedMesh. */
export function struts(pairs, radius, material) {
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(radius, radius, 1, 5), material, pairs.length);
  const o = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  pairs.forEach(([a, b], i) => {
    dir.subVectors(b, a);
    o.position.addVectors(a, b).multiplyScalar(0.5);
    o.scale.set(1, dir.length(), 1);
    o.quaternion.setFromUnitVectors(up, dir.normalize());
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  return mesh;
}

export function canvasTexture(width, height, draw) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  draw(c.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
