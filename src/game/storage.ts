import { AVATAR_COLORS } from './themes';
import type { PlayerProgress } from '../types/game';

const STORAGE_KEY = 'zip_rush_progress_v1';

export function createDefaultProgress(): PlayerProgress {
  const randomColor =
    AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  return {
    displayName: 'Player',
    avatarColor: randomColor,
    currentLevel: 1,
    highestLevel: 1,
    totalScore: 0,
    totalStars: 0,
    coins: 150,
    hints: 3,
    streakCount: 0,
    bestStreak: 0,
    adFreeUnlocked: false,
    selectedTheme: 'aurora',
    unlockedThemes: ['aurora'],
    completedLevels: {},
    completedDailyDates: [],
    soundEnabled: true,
    hapticsEnabled: true,
    personalizedAdsConsent: false,
    privacyAcceptedAt: null,
    lastStreakDate: null,
    chestProgress: 0,
    chestsOpened: 0,
  };
}

export function loadLocalProgress(): PlayerProgress {
  if (typeof window === 'undefined') return createDefaultProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const defaults = createDefaultProgress();
    return {
      ...defaults,
      ...parsed,
      unlockedThemes: Array.isArray(parsed.unlockedThemes)
        ? Array.from(new Set(['aurora', ...parsed.unlockedThemes]))
        : defaults.unlockedThemes,
      completedLevels:
        parsed.completedLevels && typeof parsed.completedLevels === 'object'
          ? parsed.completedLevels
          : {},
      completedDailyDates: Array.isArray(parsed.completedDailyDates)
        ? parsed.completedDailyDates
        : [],
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveLocalProgress(progress: PlayerProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function clearLocalProgress(): PlayerProgress {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return createDefaultProgress();
}
