// Geometry of the oval bowl. All units are metres; the court's long axis is X.
//
// A point in the bowl is (t, d): t picks a spot on the inner oval, d walks
// outward from it along the normal. Rows are therefore exact parallel curves
// and aisles are straight lines.

export const BASE = { a: 22, b: 15.5, n: 3.2 };

export const TIERS = [
  { name: 'Lower', code: 100, sections: 24, rows: 16, d0: 0, depth: 0.85, y0: 1.0, rise: 0.42 },
  { name: 'Club', code: 200, sections: 28, rows: 9, d0: 16, depth: 0.85, y0: 8.4, rise: 0.52 },
  { name: 'Upper', code: 300, sections: 32, rows: 14, d0: 26, depth: 0.82, y0: 18.2, rise: 0.62 },
];

export const SUITES = { d0: 25, d1: 29.4, floor: 14.0, ceil: 17.3, count: 44 };
export const WALL = { d: 39, height: 31 };
export const ROOF_PEAK = 42;
export const AISLE_WIDTH = 1.15;
export const SEAT_PITCH = 0.54;

const N = 2048;
const table = buildTable();

function buildTable() {
  const { a, b, n } = BASE;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * Math.PI * 2;
    const c = Math.cos(u), s = Math.sin(u);
    const x = a * Math.sign(c) * Math.abs(c) ** (2 / n);
    const z = b * Math.sign(s) * Math.abs(s) ** (2 / n);
    // outward normal from the gradient of |x/a|^n + |z/b|^n
    let nx = (Math.sign(x) * Math.abs(x / a) ** (n - 1)) / a;
    let nz = (Math.sign(z) * Math.abs(z / b) ** (n - 1)) / b;
    const len = Math.hypot(nx, nz);
    pts.push({ x, z, nx: nx / len, nz: nz / len, s: 0, turn: 0 });
  }
  for (let i = 1; i <= N; i++) {
    const p = pts[i], q = pts[i - 1];
    p.s = q.s + Math.hypot(p.x - q.x, p.z - q.z);
    let da = Math.atan2(p.nz, p.nx) - Math.atan2(q.nz, q.nx);
    if (da < -Math.PI) da += Math.PI * 2;
    if (da > Math.PI) da -= Math.PI * 2;
    p.turn = q.turn + da;
  }
  return pts;
}

/** Length of the oval offset by d, from t=0 to sample i. */
const arcAt = (i, d) => table[i].s + d * table[i].turn;

export const perimeter = (d) => arcAt(N, d);

/** Point and outward normal at arc length s on the oval offset by d. */
export function pointAt(s, d) {
  const total = perimeter(d);
  s = ((s % total) + total) % total;
  let lo = 0, hi = N;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arcAt(mid, d) <= s) lo = mid; else hi = mid;
  }
  const f = (s - arcAt(lo, d)) / (arcAt(hi, d) - arcAt(lo, d) || 1);
  return sample((lo + f) / N, d);
}

/** Point at parameter t (0..1) and offset d. */
export function sample(t, d) {
  const k = (((t % 1) + 1) % 1) * N;
  const i = Math.floor(k), f = k - i;
  const p = table[i], q = table[Math.min(i + 1, N)];
  let nx = p.nx + (q.nx - p.nx) * f, nz = p.nz + (q.nz - p.nz) * f;
  const len = Math.hypot(nx, nz);
  nx /= len; nz /= len;
  return { x: p.x + (q.x - p.x) * f + nx * d, z: p.z + (q.z - p.z) * f + nz * d, nx, nz };
}

/** Parameter t of arc length s at offset d. */
export function paramAt(s, d) {
  const total = perimeter(d);
  s = ((s % total) + total) % total;
  let i = 0;
  while (i < N - 1 && arcAt(i + 1, d) <= s) i++;
  return (i + (s - arcAt(i, d)) / (arcAt(i + 1, d) - arcAt(i, d))) / N;
}

/** Aisle parameters of a tier, evenly spaced around its middle row. */
export function aisleParams(tier) {
  const mid = tier.d0 + (tier.rows * tier.depth) / 2;
  const step = perimeter(mid) / tier.sections;
  return Array.from({ length: tier.sections }, (_, k) => paramAt((k + 0.5) * step, mid));
}

export const arcOfParam = (t, d) => {
  const k = t * N, i = Math.floor(k);
  return arcAt(i, d) + (arcAt(i + 1, d) - arcAt(i, d)) * (k - i);
};
