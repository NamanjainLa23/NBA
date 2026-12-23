// The one InstancedMesh that draws every seat.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildSeatMap } from './seatmap.js';

function chairGeometry() {
  const box = (w, h, d, x, y, z, tilt = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateX(tilt);
    g.translate(x, y, z);
    return g;
  };
  return mergeGeometries([
    box(0.44, 0.07, 0.42, 0, 0.45, 0.0), // pan
    box(0.44, 0.5, 0.06, 0, 0.75, -0.23, -0.1), // back
    box(0.05, 0.05, 0.4, -0.245, 0.62, -0.02), // arms
    box(0.05, 0.05, 0.4, 0.245, 0.62, -0.02),
    box(0.08, 0.43, 0.08, 0, 0.215, -0.1), // pedestal
  ]);
}

export function createSeats() {
  const seats = buildSeatMap();
  const mesh = new THREE.InstancedMesh(
    chairGeometry(),
    new THREE.MeshPhysicalMaterial({ roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.18, envMapIntensity: 1.3 }),
    seats.length,
  );
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  seats.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.set(s.color));
  });
  mesh.name = 'seats';
  mesh.userData.seats = seats; // seats[instanceId] -> { tier, section, row, number, ... }
  mesh.computeBoundingSphere();

  const byId = new Map(seats.map((s, i) => [s.id, i]));
  return {
    mesh,
    seats,
    find: (section, row, number) => byId.get(`${section}-${row}-${number}`),
    highlight(i, hex) {
      mesh.setColorAt(i, color.set(hex ?? seats[i].color));
      mesh.instanceColor.needsUpdate = true;
    },
  };
}
