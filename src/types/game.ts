export type AppTab = 'play' | 'levels' | 'rank' | 'privacy';

export type DifficultyTier =
  | 'Starter'
  | 'Flow'
  | 'Classic'
  | 'Walls'
  | 'Expert'
  | 'Master';

export interface GridCoord {
  r: number;
  c: number;
}

export interface Waypoint {
  num: number;
  r: number;
  c: number;
}

export interface WallSegment {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

export interface ZipLevel {
  id: number;
  isDaily?: boolean;
  dailyDate?: string;
  isHard?: boolean;
  isBoss?: boolean;
  rows: number;
  cols: number;
  totalCells: number;
  waypoints: Waypoint[];
  walls: WallSegment[];
  solution: GridCoord[];
  tier: DifficultyTier;
  parSeconds: number;
  baseRewardCoins: number;
}

export interface RibbonTheme {
  id: string;
  name: string;
  description: string;
  costCoins: number;
  stops: [string, string, string, string];
  glow: string;
  dotRing: string;
  accentText: string;
}

export interface LevelCompletionRecord {
  stars: number;
  bestTimeMs: number;
  completedAt: number;
}

export interface PlayerProgress {
  displayName: string;
  avatarColor: string;
  currentLevel: number;
  highestLevel: number;
  totalScore: number;
  totalStars: number;
  coins: number;
  hints: number;
  streakCount: number;
  bestStreak: number;
  adFreeUnlocked: boolean;
  selectedTheme: string;
  unlockedThemes: string[];
  completedLevels: Record<string, LevelCompletionRecord>;
  completedDailyDates: string[];
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  personalizedAdsConsent: boolean;
  privacyAcceptedAt: number | null;
  lastStreakDate: string | null;
  chestProgress: number;
  chestsOpened: number;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  avatarColor: string;
  totalScore: number;
  highestLevel: number;
  totalStars: number;
  bestStreak: number;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
}

export interface SharedChallenge {
  id?: string;
  creatorUid: string;
  creatorName: string;
  levelNumber: number;
  bestTimeMs: number;
  stars: number;
  createdAt?: { seconds: number; nanoseconds: number } | null;
}

export interface VictorySummary {
  levelId: number;
  isDaily: boolean;
  timeMs: number;
  parSeconds: number;
  stars: number;
  scoreEarned: number;
  comboBonus: number;
  streakAfter: number;
  isNewBest: boolean;
  label: string;
}

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  xPct: number;
  yPct: number;
  color: string;
}
