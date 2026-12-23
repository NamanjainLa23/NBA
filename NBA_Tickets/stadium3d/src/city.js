// An ordinary downtown around the arena: streets, blocks, trees, lamps, traffic.
import * as THREE from 'three';
import { sample, WALL } from './layout.js';
import { weather } from './look.js';
import { std, instances, canvasTexture, sweep } from './util.js';

const BLOCK = 62, ROAD = 14, REACH = 8; // blocks each side of the centre

export function createCity() {
  const group = new THREE.Group();
  const animated = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const flat = (w, h, color, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), weather(std(color), 0.25, 0.6));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    group.add(m);
    return m;
  };

  const size = BLOCK * (REACH * 2 + 1);
  flat(size + 500, size + 500, 0x3b3f45, -0.3); // asphalt

  // the arena takes the middle 3x3 blocks
  const plaza = BLOCK * 3 - ROAD;
  const sidewalks = [], lawns = [], trees = [], lamps = [], lines = [];
  const buildings = [[], [], []];
  const tint = [];
  for (let i = -REACH; i <= REACH; i++) {
    for (let j = -REACH; j <= REACH; j++) {
      if (Math.abs(i) <= 1 && Math.abs(j) <= 1) continue;
      const cx = i * BLOCK, cz = j * BLOCK;
      sidewalks.push([[cx, -0.15, cz], 0, [BLOCK - ROAD, 0.3, BLOCK - ROAD]]);
      const park = rnd() < 0.12;
      if (park) {
        lawns.push([[cx, 0.02, cz], 0, [BLOCK - ROAD - 6, 0.1, BLOCK - ROAD - 6]]);
        for (let k = 0; k < 26; k++) trees.push([cx + (rnd() - 0.5) * 38, cz + (rnd() - 0.5) * 38]);
        continue;
      }
      const downtown = Math.max(0, 1 - Math.hypot(i, j) / REACH);
      for (const [ox, oz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const w = 13 + rnd() * 6, dp = 13 + rnd() * 6;
        const h = 9 + rnd() * 18 + (rnd() < 0.3 ? rnd() * 75 * downtown : 0);
        const style = Math.floor(rnd() * 3);
        buildings[style].push([[cx + ox * 11, h / 2, cz + oz * 11], 0, [w, h, dp]]);
      }
      for (const k of [-16, 0, 16]) trees.push([cx + k, cz + (BLOCK - ROAD) / 2 - 1.5]);
      lamps.push([cx - 22, cz - 22], [cx + 22, cz + 22]);
    }
  }
  sidewalks.push([[0, -0.2, 0], 0, [plaza, 0.3, plaza]]);

  // lane markings
  const edge = BLOCK * (REACH + 0.5);
  for (let i = -REACH; i <= REACH + 1; i++) {
    const at = (i - 0.5) * BLOCK;
    for (let s = -edge; s < edge; s += 7) {
      if (Math.abs(at) < BLOCK * 1.5 && Math.abs(s) < BLOCK * 1.5) continue;
      lines.push([[at, -0.28, s], 0, [0.25, 0.02, 3]], [[s, -0.28, at], 0, [3, 0.02, 0.25]]);
    }
  }

  // window facades: one texture per building style
  const facade = (wall, glass) => canvasTexture(64, 128, (g, w, h) => {
    g.fillStyle = wall;
    g.fillRect(0, 0, w, h);
    for (let y = 4; y < h - 4; y += 10) {
      for (let x = 4; x < w - 4; x += 10) {
        g.fillStyle = rnd() < 0.12 ? '#ffe9a8' : glass;
        g.fillRect(x, y, 6, 7);
      }
    }
  });
  const styles = [['#b7a089', '#4a6175'], ['#9aa3ad', '#2f4a66'], ['#8e5a48', '#3d4b57']];
  const roofMat = weather(std(0x6a6d73), 0.35);
  buildings.forEach((items, s) => {
    const side = std(0xffffff, { map: facade(...styles[s]), roughness: 0.35, metalness: 0.25 });
    group.add(instances(unit, [side, side, roofMat, roofMat, side, side], items));
    for (const [[x, y, z], , [w, h, d]] of items) tint.push([[x + w * 0.15, y * 2 + 0.6, z - d * 0.1], 0, [w * 0.3, 1.2, d * 0.3]]);
  });
  group.add(instances(unit, roofMat, tint)); // roof plant
  group.add(instances(unit, weather(std(0x9d998f), 0.25), sidewalks));
  group.add(instances(unit, weather(std(0x47662f), 0.45, 2), lawns));
  group.add(instances(unit, new THREE.MeshBasicMaterial({ color: 0xe8d36a }), lines));

  // plaza planting round the arena
  for (let k = 0; k < 56; k++) {
    const p = sample((k + 0.5) / 56, WALL.d + 12);
    if (Math.abs(p.x) > 16 && Math.abs(p.z) > 16) trees.push([p.x, p.z]);
  }
  group.add(sweep([[WALL.d + 0.4, 0.04], [WALL.d + 8, 0.04]], weather(std(0xb8b1a3), 0.22)));

  group.add(instances(new THREE.CylinderGeometry(0.25, 0.35, 2.4, 6), std(0x5b4030), trees.map(([x, z]) => [[x, 1.2, z]])));
  group.add(instances(new THREE.IcosahedronGeometry(1.9, 1), weather(std(0x3c5c2a, { roughness: 1 }), 0.8, 3),
    trees.map(([x, z]) => [[x, 3.6, z], rnd() * 6, [1, 0.9 + rnd() * 0.5, 1]])));
  group.add(instances(new THREE.CylinderGeometry(0.1, 0.14, 6, 6), std(0x2b2f36), lamps.map(([x, z]) => [[x, 3, z]])));
  group.add(instances(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffefc0 }), lamps.map(([x, z]) => [[x, 6.2, z]])));

  // traffic
  const cars = Array.from({ length: 220 }, () => {
    const alongX = rnd() < 0.5;
    const dir = rnd() < 0.5 ? 1 : -1;
    let road;
    do road = Math.floor(rnd() * (REACH * 2 + 2)) - REACH; while (road === 0 || road === 1);
    return { alongX, dir, lane: (road - 0.5) * BLOCK + dir * 3.2 * (alongX ? 1 : -1), at: rnd() * edge * 2, speed: 6 + rnd() * 7 };
  });
  const palette = [0xd63b3b, 0xf2f2f2, 0x2d5fb8, 0x1f1f24, 0xf0b429, 0x8a9099].map((c) => new THREE.Color(c));
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(4.4, 0.9, 2), std(0xffffff, { metalness: 0.4, roughness: 0.4 }), cars.length);
  const cab = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.75, 1.85), std(0x202a36, { metalness: 0.6, roughness: 0.2 }), cars.length);
  cars.forEach((c, i) => body.setColorAt(i, palette[i % palette.length]));
  body.frustumCulled = cab.frustumCulled = false;
  const o = new THREE.Object3D();
  const drive = (t) => {
    cars.forEach((c, i) => {
      const s = ((((c.at + c.dir * c.speed * t) % (edge * 2)) + edge * 2) % (edge * 2)) - edge;
      o.position.set(c.alongX ? s : c.lane, 0.4, c.alongX ? c.lane : s);
      o.rotation.y = c.alongX ? 0 : Math.PI / 2;
      o.updateMatrix();
      body.setMatrixAt(i, o.matrix);
      o.position.y = 1.2;
      o.updateMatrix();
      cab.setMatrixAt(i, o.matrix);
    });
    body.instanceMatrix.needsUpdate = cab.instanceMatrix.needsUpdate = true;
  };
  drive(0);
  animated.push(drive);
  group.add(body, cab);
  return { group, animated };
}
