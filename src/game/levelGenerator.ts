import type {
  DifficultyTier,
  GridCoord,
  WallSegment,
  Waypoint,
  ZipLevel,
} from '../types/game';

export const TOTAL_LEVELS = 100000;

export const LEVEL_TIERS: {
  id: DifficultyTier;
  label: string;
  rangeLabel: string;
  startLevel: number;
  endLevel: number;
  gridLabel: string;
}[] = [
  {
    id: 'Starter',
    label: 'Starter',
    rangeLabel: '1 – 100',
    startLevel: 1,
    endLevel: 100,
    gridLabel: '4×4 – 5×5',
  },
  {
    id: 'Flow',
    label: 'Flow',
    rangeLabel: '101 – 1,000',
    startLevel: 101,
    endLevel: 1000,
    gridLabel: '5×5 – 6×6',
  },
  {
    id: 'Classic',
    label: 'Classic',
    rangeLabel: '1,001 – 10,000',
    startLevel: 1001,
    endLevel: 10000,
    gridLabel: '6×6',
  },
  {
    id: 'Walls',
    label: 'Walls',
    rangeLabel: '10,001 – 30,000',
    startLevel: 10001,
    endLevel: 30000,
    gridLabel: '6×6 + Walls',
  },
  {
    id: 'Expert',
    label: 'Expert',
    rangeLabel: '30,001 – 65,000',
    startLevel: 30001,
    endLevel: 65000,
    gridLabel: '7×7',
  },
  {
    id: 'Master',
    label: 'Master',
    rangeLabel: '65,001 – 100,000',
    startLevel: 65001,
    endLevel: 100000,
    gridLabel: '8×8',
  },
];

// Fast deterministic PRNG (Mulberry32)
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const DIRS: GridCoord[] = [
  { r: -1, c: 0 },
  { r: 1, c: 0 },
  { r: 0, c: -1 },
  { r: 0, c: 1 },
];

/**
 * Generates a guaranteed valid Hamiltonian path on an R×C grid using
 * Backbite Markov chain moves starting from a snake path. Every move
 * strictly preserves simplicity and full grid coverage.
 */
function generateHamiltonianPath(
  rows: number,
  cols: number,
  rng: () => number,
  iterations: number
): GridCoord[] {
  const path: GridCoord[] = [];
  for (let r = 0; r < rows; r++) {
    if (r % 2 === 0) {
      for (let c = 0; c < cols; c++) path.push({ r, c });
    } else {
      for (let c = cols - 1; c >= 0; c--) path.push({ r, c });
    }
  }

  const total = rows * cols;
  const posIndex = new Int16Array(total);
  const rebuildIndex = () => {
    for (let i = 0; i < total; i++) {
      posIndex[path[i].r * cols + path[i].c] = i;
    }
  };
  rebuildIndex();

  const reverseSegment = (start: number, end: number) => {
    let i = start;
    let j = end;
    while (i < j) {
      const tmp = path[i];
      path[i] = path[j];
      path[j] = tmp;
      posIndex[path[i].r * cols + path[i].c] = i;
      posIndex[path[j].r * cols + path[j].c] = j;
      i++;
      j--;
    }
  };

  for (let step = 0; step < iterations; step++) {
    const useStart = rng() < 0.5;
    const endIdx = useStart ? 0 : total - 1;
    const endCell = path[endIdx];

    // Pick random in-bounds orthogonal neighbor not already adjacent along path
    const candidates: number[] = [];
    for (const d of DIRS) {
      const nr = endCell.r + d.r;
      const nc = endCell.c + d.c;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        const idx = posIndex[nr * cols + nc];
        if (useStart && idx > 1) candidates.push(idx);
        if (!useStart && idx < total - 2) candidates.push(idx);
      }
    }

    if (candidates.length === 0) continue;
    const chosenIdx = candidates[Math.floor(rng() * candidates.length)];

    if (useStart) {
      // Reverse [0 .. chosenIdx - 1]
      reverseSegment(0, chosenIdx - 1);
    } else {
      // Reverse [chosenIdx + 1 .. total - 1]
      reverseSegment(chosenIdx + 1, total - 1);
    }
  }

  // Random orientation transforms so levels feel visually fresh
  const flipH = rng() < 0.5;
  const flipV = rng() < 0.5;
  const reverseDir = rng() < 0.5;
  const transformed = path.map(({ r, c }) => ({
    r: flipV ? rows - 1 - r : r,
    c: flipH ? cols - 1 - c : c,
  }));
  if (reverseDir) transformed.reverse();
  return transformed;
}

function getWallKey(r1: number, c1: number, r2: number, c2: number): string {
  if (r1 < r2 || (r1 === r2 && c1 < c2)) {
    return `${r1},${c1}-${r2},${c2}`;
  }
  return `${r2},${c2}-${r1},${c1}`;
}

export function hasWallBetween(
  wallsSet: Set<string>,
  r1: number,
  c1: number,
  r2: number,
  c2: number
): boolean {
  return wallsSet.has(getWallKey(r1, c1, r2, c2));
}

export function buildWallSet(walls: WallSegment[]): Set<string> {
  const s = new Set<string>();
  for (const w of walls) {
    s.add(getWallKey(w.r1, w.c1, w.r2, w.c2));
  }
  return s;
}

function placeWaypoints(
  path: GridCoord[],
  count: number,
  rng: () => number
): Waypoint[] {
  const n = path.length;
  const safeCount = Math.max(3, Math.min(count, n - 1));
  const indices = new Set<number>([0, n - 1]);
  const innerCount = safeCount - 2;

  if (innerCount > 0) {
    const step = (n - 1) / (innerCount + 1);
    for (let k = 1; k <= innerCount; k++) {
      const base = Math.round(k * step);
      const jitter = Math.floor(rng() * 3) - 1;
      let idx = Math.max(1, Math.min(n - 2, base + jitter));
      while (indices.has(idx) && idx < n - 2) idx++;
      while (indices.has(idx) && idx > 1) idx--;
      indices.add(idx);
    }
  }

  const sorted = Array.from(indices).sort((a, b) => a - b);
  return sorted.map((pathIdx, i) => ({
    num: i + 1,
    r: path[pathIdx].r,
    c: path[pathIdx].c,
  }));
}

function generateSafeWalls(
  rows: number,
  cols: number,
  path: GridCoord[],
  targetWalls: number,
  rng: () => number
): WallSegment[] {
  if (targetWalls <= 0) return [];
  const usedEdges = new Set<string>();
  for (let i = 0; i < path.length - 1; i++) {
    usedEdges.add(getWallKey(path[i].r, path[i].c, path[i + 1].r, path[i + 1].c));
  }

  const candidates: WallSegment[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r + 1 < rows && !usedEdges.has(getWallKey(r, c, r + 1, c))) {
        candidates.push({ r1: r, c1: c, r2: r + 1, c2: c });
      }
      if (c + 1 < cols && !usedEdges.has(getWallKey(r, c, r, c + 1))) {
        candidates.push({ r1: r, c1: c, r2: r, c2: c + 1 });
      }
    }
  }

  // Fisher-Yates shuffle
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  return candidates.slice(0, Math.min(targetWalls, candidates.length));
}

function getLevelConfig(levelNumber: number): {
  size: number;
  waypoints: number;
  walls: number;
  tier: DifficultyTier;
  parSeconds: number;
  baseRewardCoins: number;
  mixSteps: number;
  isHard: boolean;
  isBoss: boolean;
} {
  const isBoss = levelNumber > 1 && levelNumber % 10 === 0;
  const isHard = !isBoss && levelNumber > 1 && levelNumber % 5 === 0;

  let base: {
    size: number;
    waypoints: number;
    walls: number;
    tier: DifficultyTier;
    parSeconds: number;
    baseRewardCoins: number;
    mixSteps: number;
  };

  if (levelNumber <= 100) {
    base = {
      size: levelNumber <= 20 ? 4 : 5,
      waypoints: levelNumber <= 20 ? 5 : 6,
      walls: 0,
      tier: 'Starter',
      parSeconds: levelNumber <= 20 ? 20 : 30,
      baseRewardCoins: 25,
      mixSteps: 95 + (levelNumber % 45),
    };
  } else if (levelNumber <= 1000) {
    base = {
      size: levelNumber <= 400 ? 5 : 6,
      waypoints: levelNumber <= 400 ? 6 : 8,
      walls: levelNumber > 600 ? 2 : 0,
      tier: 'Flow',
      parSeconds: 36,
      baseRewardCoins: 35,
      mixSteps: 150 + (levelNumber % 60),
    };
  } else if (levelNumber <= 10000) {
    base = {
      size: 6,
      waypoints: Math.max(7, 9 - Math.floor((levelNumber % 900) / 300)),
      walls: levelNumber > 4000 ? 2 : 0,
      tier: 'Classic',
      parSeconds: 48,
      baseRewardCoins: 45,
      mixSteps: 210 + (levelNumber % 80),
    };
  } else if (levelNumber <= 30000) {
    base = {
      size: 6,
      waypoints: 8 + (levelNumber % 3),
      walls: 3 + (levelNumber % 4),
      tier: 'Walls',
      parSeconds: 58,
      baseRewardCoins: 55,
      mixSteps: 240 + (levelNumber % 80),
    };
  } else if (levelNumber <= 65000) {
    base = {
      size: 7,
      waypoints: 9 + (levelNumber % 4),
      walls: levelNumber > 45000 ? 4 + (levelNumber % 4) : 2 + (levelNumber % 3),
      tier: 'Expert',
      parSeconds: 82,
      baseRewardCoins: 70,
      mixSteps: 320 + (levelNumber % 90),
    };
  } else {
    base = {
      size: 8,
      waypoints: 10 + (levelNumber % 5),
      walls: 5 + (levelNumber % 6),
      tier: 'Master',
      parSeconds: 115,
      baseRewardCoins: 95,
      mixSteps: 420 + (levelNumber % 100),
    };
  }

  // Inject exciting Hard / Boss spikes in between regular levels!
  if (isBoss) {
    return {
      ...base,
      size: Math.min(8, base.size + 1),
      waypoints: Math.max(6, base.waypoints - 1),
      walls: Math.min(10, base.walls + 3),
      parSeconds: base.parSeconds + 26,
      mixSteps: base.mixSteps + 120,
      isHard: true,
      isBoss: true,
    };
  }
  if (isHard) {
    return {
      ...base,
      size: Math.min(8, base.size + (levelNumber <= 100 ? 1 : 0)),
      waypoints: Math.max(5, base.waypoints - 1),
      walls: Math.min(9, base.walls + 2),
      parSeconds: base.parSeconds + 14,
      mixSteps: base.mixSteps + 70,
      isHard: true,
      isBoss: false,
    };
  }

  return { ...base, isHard: false, isBoss: false };
}

// Handcrafted iconic Level 1 matching the exact spirit of the reference screenshot (6x6 style but fast 4x4 onboarding, plus Classic Daily is 6x6!)
const CLASSIC_REFERENCE_SOLUTION: GridCoord[] = [
  // Starts at (4,1)=1, goes straight up to (2,1)=2, left to (2,0), down to (3,0)=3, down to (5,0), right to (5,3),
  // up to (3,3), right to (3,4)=4, down to (5,4), right to (5,5), up to (4,5)=5, up to (2,5)=6, left to (2,3),
  // up to (1,3)=7, right to (1,4)=8, right to (1,5), up to (0,5), left to (0,0), down to (1,0)=9, right to (1,2), down to (4,2)=10
  { r: 4, c: 1 }, { r: 3, c: 1 }, { r: 2, c: 1 },
  { r: 2, c: 0 }, { r: 3, c: 0 }, { r: 4, c: 0 }, { r: 5, c: 0 },
  { r: 5, c: 1 }, { r: 5, c: 2 }, { r: 5, c: 3 },
  { r: 4, c: 3 }, { r: 3, c: 3 }, { r: 3, c: 4 },
  { r: 4, c: 4 }, { r: 5, c: 4 }, { r: 5, c: 5 },
  { r: 4, c: 5 }, { r: 3, c: 5 }, { r: 2, c: 5 },
  { r: 2, c: 4 }, { r: 2, c: 3 }, { r: 1, c: 3 },
  { r: 1, c: 4 }, { r: 1, c: 5 }, { r: 0, c: 5 },
  { r: 0, c: 4 }, { r: 0, c: 3 }, { r: 0, c: 2 }, { r: 0, c: 1 }, { r: 0, c: 0 },
  { r: 1, c: 0 }, { r: 1, c: 1 }, { r: 1, c: 2 },
  { r: 2, c: 2 }, { r: 3, c: 2 }, { r: 4, c: 2 },
];

export function getClassicReferenceLevel(): ZipLevel {
  return {
    id: 1,
    rows: 6,
    cols: 6,
    totalCells: 36,
    solution: CLASSIC_REFERENCE_SOLUTION,
    waypoints: [
      { num: 1, r: 4, c: 1 },
      { num: 2, r: 2, c: 1 },
      { num: 3, r: 3, c: 0 },
      { num: 4, r: 3, c: 4 },
      { num: 5, r: 4, c: 5 },
      { num: 6, r: 2, c: 5 },
      { num: 7, r: 1, c: 3 },
      { num: 8, r: 1, c: 4 },
      { num: 9, r: 1, c: 0 },
      { num: 10, r: 4, c: 2 },
    ],
    walls: [],
    tier: 'Classic',
    parSeconds: 45,
    baseRewardCoins: 50,
  };
}

const levelCache = new Map<string, ZipLevel>();

export function getLevelByNumber(rawNumber: number): ZipLevel {
  const num = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(rawNumber)));
  const cacheKey = `L:${num}`;
  const cached = levelCache.get(cacheKey);
  if (cached) return cached;

  // Showcase the crisp iconic 6x6 10-dot puzzle on Level 1 (instant visual match!),
  // then give fast 4x4/5x5 ramp-up before climbing into 6x6 -> 7x7 -> 8x8!
  if (num === 1) {
    const level = getClassicReferenceLevel();
    levelCache.set(cacheKey, level);
    return level;
  }

  const cfg = getLevelConfig(num);
  const rng = mulberry32(num * 2654435761 + 1013904223);
  const solution = generateHamiltonianPath(cfg.size, cfg.size, rng, cfg.mixSteps);
  const waypoints = placeWaypoints(solution, cfg.waypoints, rng);
  const walls = generateSafeWalls(cfg.size, cfg.size, solution, cfg.walls, rng);

  const level: ZipLevel = {
    id: num,
    rows: cfg.size,
    cols: cfg.size,
    totalCells: cfg.size * cfg.size,
    waypoints,
    walls,
    solution,
    tier: cfg.tier,
    parSeconds: cfg.parSeconds,
    baseRewardCoins: cfg.baseRewardCoins,
    isHard: cfg.isHard,
    isBoss: cfg.isBoss,
  };

  if (levelCache.size > 120) {
    const firstKey = levelCache.keys().next().value;
    if (firstKey) levelCache.delete(firstKey);
  }
  levelCache.set(cacheKey, level);
  return level;
}

export function getTodayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getYesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDailyLevel(dateStr = getTodayDateString()): ZipLevel {
  const cacheKey = `D:${dateStr}`;
  const cached = levelCache.get(cacheKey);
  if (cached) return cached;

  const seed = hashString(`zip-rush-daily:${dateStr}`);
  const rng = mulberry32(seed);
  const size = 6;
  const solution = generateHamiltonianPath(size, size, rng, 280);
  const waypoints = placeWaypoints(solution, 9 + (seed % 2), rng);
  const walls = generateSafeWalls(size, size, solution, 2 + (seed % 3), rng);

  const level: ZipLevel = {
    id: 0,
    isDaily: true,
    dailyDate: dateStr,
    rows: size,
    cols: size,
    totalCells: size * size,
    waypoints,
    walls,
    solution,
    tier: 'Classic',
    parSeconds: 50,
    baseRewardCoins: 100,
  };
  levelCache.set(cacheKey, level);
  return level;
}

export function getLevelTierForNumber(num: number): DifficultyTier {
  if (num === 1) return 'Classic';
  return getLevelConfig(Math.max(1, Math.min(TOTAL_LEVELS, num))).tier;
}
