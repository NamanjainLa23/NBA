// The building: tiers, aisles, skyboxes, facade, roof, scoreboard and lights.
import * as THREE from 'three';
import {
  TIERS, SUITES, WALL, ROOF_PEAK, AISLE_WIDTH, aisleParams, sample,
} from './layout.js';
import { weather } from './look.js';
import { std, sweep, instances, ring, struts, canvasTexture } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function tiers(group, solids) {
  const concrete = weather(std(0x8d8a84, { roughness: 0.92 }), 0.32);
  const fascia = weather(std(0x45443f, { roughness: 0.85 }), 0.22);

  TIERS.forEach((tier) => {
    const profile = [];
    for (let r = 0; r < tier.rows; r++) {
      const d = tier.d0 + r * tier.depth, y = tier.y0 + r * tier.rise;
      profile.push([d, y], [d + tier.depth, y]);
    }
    const stepped = sweep(profile, concrete);
    solids.push(stepped);
    group.add(stepped);
  });

  // front walls, concourses and undersides
  const [low, club, up] = TIERS;
  const end = (t) => [t.d0 + t.rows * t.depth, t.y0 + (t.rows - 1) * t.rise];
  for (const profile of [
    [[low.d0, 0], [low.d0, low.y0]],
    [end(low), [end(low)[0], 7.7], [club.d0, 7.7], [club.d0, club.y0]],
    [end(club), [SUITES.d0, end(club)[1]], [SUITES.d0, SUITES.floor]],
    [[up.d0, SUITES.ceil + 0.1], [up.d0, up.y0]],
    [end(up), [WALL.d - 0.3, end(up)[1]]],
  ]) {
    const m = sweep(profile, fascia);
    solids.push(m);
    group.add(m);
  }

  // glass balustrade with a steel rail at the front of each tier
  for (const t of TIERS) {
    group.add(sweep([[t.d0, t.y0], [t.d0, t.y0 + 0.75]], new THREE.MeshStandardMaterial({
      color: 0x9fd4ff, transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false,
    })));
    group.add(sweep([[t.d0 - 0.04, t.y0 + 0.75], [t.d0 + 0.06, t.y0 + 0.8]], std(0xc8ccd4, { metalness: 0.7, roughness: 0.3 })));
  }
}

function aisles(group) {
  const steps = [], nosings = [], rails = [];
  for (const tier of TIERS) {
    for (const t of aisleParams(tier)) {
      for (let r = 0; r < tier.rows; r++) {
        // two half steps per seating row
        for (let h = 0; h < 2; h++) {
          const d = tier.d0 + (r + 0.25 + h * 0.5) * tier.depth;
          const y = tier.y0 + r * tier.rise + (h * tier.rise) / 2;
          const p = sample(t, d);
          const yaw = Math.atan2(p.nx, p.nz);
          const rise = tier.rise / 2;
          steps.push([[p.x, y - rise / 2 + 0.03, p.z], yaw, [AISLE_WIDTH - 0.1, rise, tier.depth / 2]]);
          const n = sample(t, d - tier.depth / 4 + 0.04);
          nosings.push([[n.x, y + 0.045, n.z], yaw, [AISLE_WIDTH - 0.1, 0.02, 0.07]]);
        }
      }
      // centre handrail
      const at = (r) => {
        const p = sample(t, tier.d0 + r * tier.depth);
        return V(p.x, tier.y0 + r * tier.rise + 0.85, p.z);
      };
      for (let r = 1; r + 2 < tier.rows; r += 4) {
        const a = at(r), b = at(r + 2);
        rails.push([a, b], [a, a.clone().setY(a.y - 0.85)], [b, b.clone().setY(b.y - 0.85)]);
      }
    }
  }
  const unit = new THREE.BoxGeometry(1, 1, 1);
  group.add(instances(unit, weather(std(0xa29e96, { roughness: 0.9 }), 0.35, 1.7), steps));
  group.add(instances(unit, std(0xf2c53d, { emissive: 0x4a3600 }), nosings));
  group.add(struts(rails, 0.03, std(0xd5d9e0, { metalness: 0.6, roughness: 0.3 })));
}

function skyboxes(group, solids) {
  const { d0, d1, floor, ceil, count } = SUITES;
  const slab = std(0x1d2029);
  group.add(sweep([[d0, floor], [d1, floor]], std(0x3a2e28)));
  const back = sweep([[d1, floor], [d1, ceil]], std(0x8a6a48, { emissive: 0x6b4a22, emissiveIntensity: 0.7 }));
  solids.push(back);
  group.add(back);
  group.add(sweep([[d0 - 0.1, ceil], [d1, ceil]], slab));
  group.add(sweep([[d0 - 0.1, ceil - 0.25], [d0 - 0.1, ceil + 0.1]], slab));

  // glazing
  group.add(sweep([[d0, floor], [d0, ceil - 0.25]], new THREE.MeshStandardMaterial({
    color: 0x9ed8ff, transparent: true, opacity: 0.14, roughness: 0.02, metalness: 0.4, depthWrite: false,
  }), 320));
  group.add(sweep([[d0 - 0.03, floor + 0.7], [d0 - 0.03, floor + 0.75]], std(0xd0d4dc, { metalness: 0.8, roughness: 0.25 })));

  const unit = new THREE.BoxGeometry(1, 1, 1);
  const dividers = ring(count, (d0 + d1) / 2).map((p) => [[p.x, (floor + ceil) / 2, p.z], p.yaw, [0.14, ceil - floor, d1 - d0]]);
  group.add(instances(unit, std(0x2a2d37), dividers));
  const mullions = ring(count * 3, d0).map((p) => [[p.x, (floor + ceil) / 2, p.z], p.yaw, [0.06, ceil - floor, 0.06]]);
  group.add(instances(unit, std(0xaab0bc, { metalness: 0.7, roughness: 0.3 }), mullions));
  const lamps = ring(count, d0 + 2.4, 0.5).map((p) => [[p.x, ceil - 0.06, p.z], p.yaw, [1.8, 0.05, 0.5]]);
  group.add(instances(unit, new THREE.MeshBasicMaterial({ color: 0xffe2b0 }), lamps));
}

function ribbons(group, animated) {
  const tex = canvasTexture(2048, 64, (g, w, h) => {
    g.fillStyle = '#0b1f6b';
    g.fillRect(0, 0, w, h);
    g.font = 'bold 40px Arial';
    g.textBaseline = 'middle';
    ['HARBOR CITY ARENA', 'DEFENSE!', 'GAME NIGHT', 'MAKE SOME NOISE'].forEach((text, i) => {
      g.fillStyle = i % 2 ? '#c4202f' : '#1b4fb5';
      g.fillRect(i * 512, 6, 512, h - 12);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.fillText(text, i * 512 + 256, h / 2);
    });
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const [, club, up] = TIERS;
  group.add(sweep([[club.d0 - 0.08, 7.75], [club.d0 - 0.08, 8.35]], mat));
  group.add(sweep([[up.d0 - 0.08, up.y0 - 0.65], [up.d0 - 0.08, up.y0 - 0.05]], mat));
  animated.push((t) => { tex.offset.x = (t * 0.02) % 1; });
}

function drawScore(g, w, { score, quarter, clock }) {
  g.fillStyle = '#071233';
  g.fillRect(0, 0, w, 640);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#552583';
  g.fillRect(40, 60, 340, 300);
  g.fillStyle = '#1d6b45';
  g.fillRect(644, 60, 340, 300);
  g.fillStyle = '#fff';
  g.font = 'bold 180px Arial';
  g.fillText(score[0], 210, 220);
  g.fillText(score[1], 814, 220);
  g.font = 'bold 60px Arial';
  g.fillText('LAKERS', 210, 420);
  g.fillText('VISITORS', 814, 420);
  g.fillStyle = '#ffd23f';
  g.font = 'bold 100px Arial';
  const s = Math.ceil(clock);
  g.fillText(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, 512, 200);
  g.font = 'bold 54px Arial';
  g.fillText(['1ST', '2ND', '3RD', '4TH'][quarter - 1] + ' QTR', 512, 310);
  g.fillText('HARBOR CITY ARENA', 512, 550);
}

function scoreboard(group) {
  const board = new THREE.Group();
  let last = '';
  const screen = canvasTexture(1024, 640, (g, w) => drawScore(g, w, { score: [102, 98], quarter: 4, clock: 288 }));
  const show = (state) => {
    const key = `${state.score}/${state.quarter}/${Math.ceil(state.clock)}`;
    if (key === last) return;
    last = key;
    drawScore(screen.image.getContext('2d'), 1024, state);
    screen.needsUpdate = true;
  };
  const lit = new THREE.MeshBasicMaterial({ map: screen });
  const dark = std(0x0d0f14, { metalness: 0.5 });
  board.add(new THREE.Mesh(new THREE.BoxGeometry(8, 5, 8), [lit, lit, dark, dark, lit, lit]));
  for (const [w, y, h, c] of [[8.6, -3, 0.7, 0x1b4fb5], [6.4, 3.2, 1.1, 0xc4202f]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshBasicMaterial({ color: c }));
    m.position.y = y;
    board.add(m);
  }
  const cables = [];
  for (const x of [-3, 3]) for (const z of [-3, 3]) cables.push([V(x, 3.6, z), V(x, ROOF_PEAK - 20, z)]);
  board.add(struts(cables, 0.05, dark));
  board.position.y = 20;
  group.add(board);
  return show;
}

/** Dome from the top of the wall to the peak. k = 1 at the eave, 0 at the apex. */
function roofPoint(t, k, drop = 0) {
  const p = sample(t, WALL.d);
  return V(p.x * k, WALL.height + (ROOF_PEAK - WALL.height) * (1 - k * k) - drop, p.z * k);
}

function roofShell(material, lift) {
  const R = 16, S = 160, pos = [], index = [];
  for (let r = 0; r <= R; r++) {
    for (let i = 0; i <= S; i++) {
      const p = roofPoint(i === S ? 0 : i / S, r / R, -lift);
      pos.push(p.x, p.y, p.z);
    }
  }
  for (let r = 0; r < R; r++) {
    for (let i = 0; i < S; i++) {
      const a = r * (S + 1) + i, b = a + S + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

function roof() {
  const group = new THREE.Group();
  group.name = 'roof';
  // ceiling seen from inside, metal skin seen from outside
  group.add(roofShell(std(0x0c0e14, { side: THREE.DoubleSide }), 0));
  group.add(roofShell(std(0xc3cad3, { metalness: 0.55, roughness: 0.42, side: THREE.DoubleSide }), 0.35));

  // triangulated steel space frame
  const rings = [1, 0.82, 0.64, 0.46, 0.29, 0.13], n = 32, members = [];
  const node = (r, i) => roofPoint(((i + (r % 2) / 2) / n) % 1, rings[r], 1.4);
  for (let r = 0; r < rings.length; r++) {
    for (let i = 0; i < n; i++) {
      members.push([node(r, i), node(r, i + 1)]);
      if (r + 1 < rings.length) {
        members.push([node(r, i), node(r + 1, i)], [node(r, i), node(r + 1, i + (r % 2 ? 1 : -1))]);
      }
    }
  }
  group.add(struts(members, 0.11, std(0x7b828f, { metalness: 0.6, roughness: 0.45 })));

  // light banks
  const lamps = [];
  for (const [k, count] of [[0.6, 40], [0.36, 24]]) {
    for (let i = 0; i < count; i++) {
      const p = roofPoint(i / count, k, 1.9);
      lamps.push([[p.x, p.y, p.z], 0, [1.1, 0.25, 0.6]]);
    }
  }
  group.add(instances(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xf4fbff }), lamps));

  // championship banners and roof-top equipment
  const banner = canvasTexture(128, 256, (g, w, h) => {
    g.fillStyle = '#eef0f4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b4fb5';
    g.fillRect(0, 0, w, 40);
    g.fillStyle = '#c4202f';
    g.textAlign = 'center';
    g.font = 'bold 70px Arial';
    g.fillText('★', w / 2, 120);
    g.font = 'bold 22px Arial';
    g.fillText('CHAMPIONS', w / 2, 190);
  });
  const bannerMat = new THREE.MeshBasicMaterial({ map: banner, side: THREE.DoubleSide, color: 0xbbbbbb });
  for (const i of [-4, -3, -2, -1, 1, 2, 3, 4]) {
    for (const z of [-26, 26]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 3.6), bannerMat);
      m.position.set(i * 3.2, 29, z);
      group.add(m);
    }
  }
  const units = [];
  for (let i = 0; i < 10; i++) {
    const p = roofPoint(i / 10 + 0.03, 0.55, -1);
    units.push([[p.x, p.y, p.z], i, [4, 1.6, 3]]);
  }
  group.add(instances(new THREE.BoxGeometry(1, 1, 1), std(0x8d949e), units));
  return group;
}

function facade(group, solids) {
  const { d, height } = WALL;
  const inner = sweep([[d - 0.3, 0], [d - 0.3, height]], std(0x171a22));
  solids.push(inner);
  group.add(inner);

  const glass = () => std(0x6fa8cc, { metalness: 0.7, roughness: 0.15, emissive: 0x0d2233 });
  const stone = () => weather(std(0x938c80), 0.18, 0.5);
  for (const m of [
    sweep([[d + 0.3, 0], [d + 0.3, 9]], glass()),
    sweep([[d + 0.3, 9], [d + 0.3, 24]], stone()),
    sweep([[d + 0.3, 24], [d + 0.3, 29]], glass()),
    sweep([[d + 0.3, 29], [d + 0.3, height]], stone()),
    sweep([[d - 0.3, height], [d + 1.6, height], [d + 1.6, height + 0.8], [d, height + 0.8]], std(0x39404c)),
    sweep([[d + 0.3, 9], [d + 3.5, 8.6], [d + 3.5, 9.2], [d + 0.3, 9.8]], std(0x9b1c28)), // canopy
  ]) {
    solids.push(m);
    group.add(m);
  }
  const unit = new THREE.BoxGeometry(1, 1, 1);
  group.add(instances(unit, std(0xa9a398), ring(72, d + 0.7).map((p) => [[p.x, height / 2, p.z], p.yaw, [0.9, height, 0.9]])));
  group.add(instances(unit, std(0x2c3340), ring(216, d + 0.35).map((p) => [[p.x, 4.5, p.z], p.yaw, [0.12, 9, 0.12]])));

  // entrance signs on all four sides
  const tex = canvasTexture(1024, 160, (g, w, h) => {
    g.fillStyle = '#0b1f6b';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 86px Arial';
    g.fillText('HARBOR CITY ARENA', w / 2, h / 2 + 4);
  });
  const sign = new THREE.MeshBasicMaterial({ map: tex });
  for (const t of [0, 0.25, 0.5, 0.75]) {
    const p = sample(t, d + 1.5);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(24, 3.75), sign);
    m.position.set(p.x, 18, p.z);
    m.rotation.y = Math.atan2(p.nx, p.nz);
    group.add(m);
  }
}

export function createArena() {
  const group = new THREE.Group();
  const solids = []; // surfaces that block seat picking
  const animated = [];
  tiers(group, solids);
  aisles(group);
  skyboxes(group, solids);
  ribbons(group, animated);
  const showScore = scoreboard(group);
  facade(group, solids);
  const roofGroup = roof();
  group.add(roofGroup);
  return { group, roof: roofGroup, solids, animated, showScore };
}
