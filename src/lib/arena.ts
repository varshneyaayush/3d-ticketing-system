// Procedural, deterministic arena layout. This is the single source of truth
// for seat geometry. The server seeds the DB from it and both the 3D scene and
// the 2D map render from it, so seat IDs are identical everywhere.

export type Tier = "floor" | "lower" | "premium" | "upper";

export type SectionDef = {
  code: string;
  name: string;
  category: string;
  tier: Tier;
  color: string;
  // ring sections
  a0?: number;
  from?: number; // degrees
  to?: number;
  // floor sections
  rect?: { x: number; z: number; cols: number; rows: number; colGap: number; rowGap: number };
  rows: number;
};

export type TierDef = { d0: number; rowStep: number; y0: number; rise: number; rows: number };

export const ARENA = {
  a0: 30, // inner ellipse semi-axis (x)
  b0: 42, // inner ellipse semi-axis (z)
  stageZ: -37.5,
  tiers: {
    lower: { d0: 1.6, rowStep: 0.95, y0: 0.7, rise: 0.55, rows: 10 },
    premium: { d0: 13.2, rowStep: 1.0, y0: 8.2, rise: 0.62, rows: 6 },
    upper: { d0: 22.5, rowStep: 0.95, y0: 15.6, rise: 0.82, rows: 9 },
  } as Record<string, TierDef>,
};

export const SECTIONS: SectionDef[] = [
  {
    code: "VIP", name: "VIP Floor", category: "VIP Floor", tier: "floor", color: "#ff2bd6", rows: 6,
    rect: { x: 0, z: -30.2, cols: 28, rows: 6, colGap: 0.92, rowGap: 1.1 },
  },
  {
    code: "FRT", name: "Front Floor", category: "Front Floor", tier: "floor", color: "#c026d3", rows: 10,
    rect: { x: 0, z: -22.6, cols: 34, rows: 10, colGap: 0.92, rowGap: 1.1 },
  },
  {
    code: "GA", name: "General Admission", category: "General Admission", tier: "floor", color: "#7c3aed", rows: 22,
    rect: { x: 0, z: -10.4, cols: 40, rows: 22, colGap: 0.92, rowGap: 1.1 },
  },
  { code: "LBW", name: "Lower Bowl West", category: "Lower Bowl", tier: "lower", color: "#fb7185", rows: 10, from: 138, to: 232 },
  { code: "LBS", name: "Lower Bowl South", category: "Lower Bowl", tier: "lower", color: "#fb7185", rows: 10, from: 52, to: 128 },
  { code: "LBE", name: "Lower Bowl East", category: "Lower Bowl", tier: "lower", color: "#fb7185", rows: 10, from: -52, to: 42 },
  { code: "PRW", name: "Premium Seating West", category: "Premium Seating", tier: "premium", color: "#f59e0b", rows: 6, from: 134, to: 228 },
  { code: "PRS", name: "Premium Seating South", category: "Premium Seating", tier: "premium", color: "#f59e0b", rows: 6, from: 52, to: 128 },
  { code: "PRE", name: "Premium Seating East", category: "Premium Seating", tier: "premium", color: "#f59e0b", rows: 6, from: -48, to: 46 },
  { code: "UBW", name: "Upper Bowl West", category: "Upper Bowl", tier: "upper", color: "#38bdf8", rows: 9, from: 134, to: 238 },
  { code: "UBS", name: "Upper Bowl South", category: "Upper Bowl", tier: "upper", color: "#38bdf8", rows: 9, from: 50, to: 130 },
  { code: "UBE", name: "Upper Bowl East", category: "Upper Bowl", tier: "upper", color: "#38bdf8", rows: 9, from: -58, to: 46 },
];

export type SeatGeo = {
  i: number;
  code: string;
  sec: string;
  secIdx: number;
  row: string;
  rowIndex: number;
  num: number;
  x: number;
  y: number;
  z: number;
  ry: number;
};

export type SectionInfo = SectionDef & {
  first: number; // first seat index
  count: number;
  center: [number, number, number];
  size: number;
  outward: [number, number]; // unit vector from arena center toward section
};

const rad = (d: number) => (d * Math.PI) / 180;
export const rowLetter = (r: number) => (r < 26 ? String.fromCharCode(65 + r) : "A" + String.fromCharCode(65 + r - 26));

export const ringPoint = (a0: number, b0: number, d: number, theta: number): [number, number] => [
  (a0 + d) * Math.cos(theta),
  (b0 + d) * Math.sin(theta),
];

let cache: { seats: SeatGeo[]; sections: SectionInfo[]; byCode: Map<string, number> } | null = null;

export function buildArena() {
  if (cache) return cache;
  const seats: SeatGeo[] = [];
  const sections: SectionInfo[] = [];
  const { a0, b0 } = ARENA;

  SECTIONS.forEach((s, secIdx) => {
    const first = seats.length;
    if (s.rect) {
      const r = s.rect;
      for (let row = 0; row < r.rows; row++) {
        const z = r.z + row * r.rowGap;
        for (let c = 0; c < r.cols; c++) {
          const aisle = c >= r.cols / 2 ? 1.8 : 0;
          const x = r.x + (c - (r.cols - 1) / 2) * r.colGap + (aisle ? 0.9 : -0.9);
          seats.push({
            i: seats.length, code: `${s.code}-${rowLetter(row)}-${c + 1}`, sec: s.code, secIdx,
            row: rowLetter(row), rowIndex: row, num: c + 1, x, y: 0, z, ry: 0,
          });
        }
      }
    } else {
      const t = ARENA.tiers[s.tier];
      const th0 = rad(s.from!);
      const th1 = rad(s.to!);
      for (let row = 0; row < s.rows; row++) {
        const d = t.d0 + row * t.rowStep + 0.2;
        const y = t.y0 + row * t.rise;
        // sample the ellipse arc to place seats at equal arc-length spacing
        const N = 240;
        const pts: [number, number][] = [];
        const cum: number[] = [0];
        for (let k = 0; k <= N; k++) {
          const th = th0 + ((th1 - th0) * k) / N;
          pts.push(ringPoint(a0, b0, d, th));
          if (k > 0) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
        }
        const len = cum[N];
        const count = Math.max(4, Math.floor(len / 0.98));
        for (let n = 0; n < count; n++) {
          const target = ((n + 0.5) / count) * len;
          let k = 1;
          while (k < N && cum[k] < target) k++;
          const f = (target - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]);
          const th = th0 + ((th1 - th0) * (k - 1 + f)) / N;
          const [x, z] = ringPoint(a0, b0, d, th);
          // face inward (toward arena centre)
          const nx = -Math.cos(th) / (a0 + d);
          const nz = -Math.sin(th) / (b0 + d);
          const ry = Math.atan2(nx, nz);
          seats.push({
            i: seats.length, code: `${s.code}-${rowLetter(row)}-${n + 1}`, sec: s.code, secIdx,
            row: rowLetter(row), rowIndex: row, num: n + 1, x, y, z, ry,
          });
        }
      }
    }
    const mine = seats.slice(first);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, sy = 0;
    for (const m of mine) {
      minX = Math.min(minX, m.x); maxX = Math.max(maxX, m.x);
      minZ = Math.min(minZ, m.z); maxZ = Math.max(maxZ, m.z);
      sy += m.y;
    }
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const olen = Math.hypot(cx, cz + 6) || 1;
    sections.push({
      ...s, first, count: mine.length,
      center: [cx, sy / mine.length, cz],
      size: Math.max(maxX - minX, maxZ - minZ),
      outward: s.tier === "floor" ? [0, 1] : [cx / olen, (cz + 6) / olen],
    });
  });

  const byCode = new Map<string, number>();
  seats.forEach((s) => byCode.set(s.code, s.i));
  cache = { seats, sections, byCode };
  return cache;
}

export const STATUS_COLORS = {
  A: "#34d399", // available
  M: "#ff2bd6", // selected (mine)
  R: "#fb923c", // reserved
  S: "#6b7280", // sold
  U: "#2b2b33", // unavailable
} as const;

export type SeatStatusChar = keyof typeof STATUS_COLORS;

export const STATUS_LABEL: Record<string, string> = {
  A: "Available",
  M: "Selected",
  R: "Reserved",
  S: "Sold",
  U: "Unavailable",
};

// Deterministic seed price: front rows cost more within a section.
export function seatPrice(base: number, rowIndex: number, rows: number) {
  const f = rows > 1 ? (rows - 1 - rowIndex) / (rows - 1) : 0;
  return Math.round((base * (1 + 0.12 * f)) / 10) * 10;
}
