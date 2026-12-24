// Every chair in the building, as plain data. Index in this array = instanceId.
import {
  TIERS, SUITES, AISLE_WIDTH, SEAT_PITCH,
  aisleParams, arcOfParam, perimeter, pointAt,
} from './layout.js';

const RED = 0x9a0712;
const BLUE = 0x1438c8;
// stable pseudo-random scatter, so a seat keeps its colour between visits
const scatter = (i) => (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1 < 0.13 ? BLUE : RED;

export function buildSeatMap() {
  const seats = [];
  // yaw is chosen so the chair's front (+Z) points along (fx, fz)
  const add = (tier, section, row, number, x, y, z, fx, fz, color) =>
    seats.push({
      id: `${section}-${row}-${number}`,
      tier, section, row, number, x, y, z, yaw: Math.atan2(fx, fz),
      color: color ?? scatter(seats.length),
    });

  // ---- three bowl tiers -------------------------------------------------
  TIERS.forEach((tier) => {
    const aisles = aisleParams(tier);
    for (let row = 0; row < tier.rows; row++) {
      const d = tier.d0 + (row + 0.62) * tier.depth;
      const y = tier.y0 + row * tier.rise;
      aisles.forEach((t, k) => {
        const s0 = arcOfParam(t, d);
        let s1 = arcOfParam(aisles[(k + 1) % aisles.length], d);
        if (s1 <= s0) s1 += perimeter(d);
        const usable = s1 - s0 - AISLE_WIDTH;
        const count = Math.floor(usable / SEAT_PITCH);
        const start = s0 + AISLE_WIDTH / 2 + (usable - count * SEAT_PITCH) / 2;
        for (let i = 0; i < count; i++) {
          const p = pointAt(start + (i + 0.5) * SEAT_PITCH, d);
          add(tier.name, String(tier.code + k + 1), row + 1, i + 1, p.x, y, p.z, -p.nx, -p.nz);
        }
      });
    }
  });

  // ---- glass skyboxes: one row of six per box ---------------------------
  const sd = SUITES.d0 + 1.0;
  const bay = perimeter(sd) / SUITES.count;
  for (let k = 0; k < SUITES.count; k++) {
    for (let i = 0; i < 6; i++) {
      const p = pointAt(k * bay + bay / 2 + (i - 2.5) * 0.7, sd);
      add('Skybox', `S${k + 1}`, 1, i + 1, p.x, SUITES.floor + 0.15, p.z, -p.nx, -p.nz);
    }
  }

  // ---- courtside floor seats -------------------------------------------
  const BLACK = 0x17181d;
  const line = (section, row, from, to, pitch, place) => {
    const count = Math.floor((to - from) / pitch) + 1;
    for (let i = 0; i < count; i++) {
      const [x, z, fx, fz] = place(from + i * pitch);
      add('Courtside', section, row, i + 1, x, 0, z, fx, fz, BLACK);
    }
  };
  for (let r = 0; r < 3; r++) {
    const side = 9.1 + r * 0.95;
    const end = 16.6 + r * 0.95;
    line('CS-A', r + 1, -13.2, 13.2, 0.62, (x) => [x, side, 0, -1]);
    // far side: behind the benches and scorer's table
    line('CS-C', r + 1, -13.2, 13.2, 0.62, (x) => [x, -(side + 1.15), 0, 1]);
    for (const [sign, name] of [[1, 'CS-B'], [-1, 'CS-D']]) {
      // two blocks, leaving a gap for the basket stanchion
      line(`${name}1`, r + 1, -7.2, -1.9, 0.62, (z) => [sign * end, z, -sign, 0]);
      line(`${name}2`, r + 1, 1.9, 7.2, 0.62, (z) => [sign * end, z, -sign, 0]);
    }
  }

  // ---- team benches ----------------------------------------------------
  for (const [sign, name, color] of [[-1, 'HOME', BLUE], [1, 'AWAY', RED]]) {
    for (let i = 0; i < 12; i++) {
      add('Bench', name, 1, i + 1, sign * (5 + i * 0.66), 0, -9.0, 0, 1, color);
    }
  }

  // ---- scorer's table crew ---------------------------------------------
  for (let i = 0; i < 6; i++) add('Official', 'TABLE', 1, i + 1, -3 + i * 1.2, 0, -9.65, 0, 1, BLACK);
  return seats;
}
