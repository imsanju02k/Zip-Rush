import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Crown,
  Flame,
  Lightbulb,
  RotateCcw,
  Share2,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  auth,
  createSharedChallenge,
  deleteCloudUserData,
  fetchLeaderboard,
  fetchSharedChallenge,
  isVerifiedAuthUser,
  loadCloudUserProfile,
  signOutUser,
  syncUserAndLeaderboard,
  testConnection,
} from './lib/firebase';
import {
  TOTAL_LEVELS,
  getDailyLevel,
  getLevelByNumber,
  getTodayDateString,
  getYesterdayDateString,
} from './game/levelGenerator';
import { soundEngine, triggerHaptic } from './game/audio';
import {
  clearLocalProgress,
  loadLocalProgress,
  saveLocalProgress,
} from './game/storage';
import { RIBBON_THEMES, getThemeById } from './game/themes';
import { buildChallengeUrl, formatTimeMs } from './game/shareCard';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AppHeader } from './components/AppHeader';
import { ZipBoard } from './components/ZipBoard';
import { VictoryModal } from './components/VictoryModal';
import { LevelsView } from './components/LevelsView';
import { LeaderboardView } from './components/LeaderboardView';
import { ComplianceView } from './components/ComplianceView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SignInModal } from './components/SignInModal';
import type {
  AppTab,
  GridCoord,
  LeaderboardEntry,
  PlayerProgress,
  RibbonTheme,
  VictorySummary,
  ZipLevel,
} from './types/game';

interface ChallengeTarget {
  levelNumber: number;
  bestTimeMs: number;
  creatorName: string;
}

const GUEST_MAX_LEVEL = 20;

const WIN_LABELS = [
  'Crisp Solve',
  'Smooth Flow',
  'Brilliant!',
  'Unstoppable!',
  'Zip Master!',
];

function getActiveDailyStreak(streakCount: number, lastStreakDate: string | null): number {
  if (!lastStreakDate || streakCount <= 0) return 0;
  const today = getTodayDateString();
  const yesterday = getYesterdayDateString();
  return lastStreakDate === today || lastStreakDate === yesterday ? streakCount : 0;
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<AppTab>('play');
  const [progress, setProgress] = useState<PlayerProgress>(() =>
    loadLocalProgress()
  );
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signInModal, setSignInModal] = useState<{ reason: 'gate20' | 'manual' } | null>(null);
  const signInModalRef = useRef(signInModal);
  signInModalRef.current = signInModal;
  const pendingAdvanceRef = useRef<number | null>(null);
  const autoSignInTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (autoSignInTimerRef.current !== null) {
        window.clearTimeout(autoSignInTimerRef.current);
      }
    };
  }, []);

  const [isDailyMode, setIsDailyMode] = useState(false);
  const [levelNum, setLevelNum] = useState<number>(() => {
    const saved = loadLocalProgress();
    const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, saved.highestLevel));
    return Math.max(1, Math.min(maxUnlocked, saved.currentLevel));
  });
  const [challengeTarget, setChallengeTarget] = useState<ChallengeTarget | null>(
    null
  );

  const activeLevel: ZipLevel = useMemo(
    () => (isDailyMode ? getDailyLevel() : getLevelByNumber(levelNum)),
    [isDailyMode, levelNum]
  );

  const activeTheme: RibbonTheme = useMemo(
    () => getThemeById(progress.selectedTheme),
    [progress.selectedTheme]
  );

  const startCoord = useMemo<GridCoord>(() => {
    const first = activeLevel.waypoints[0];
    return { r: first.r, c: first.c };
  }, [activeLevel]);

  const [path, setPath] = useState<GridCoord[]>([startCoord]);
  const [hintSegment, setHintSegment] = useState<GridCoord[] | null>(null);
  const [howToOpen, setHowToOpen] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const timerStartRef = useRef<number>(0);

  const [victory, setVictory] = useState<VictorySummary | null>(null);
  const [topPlayers, setTopPlayers] = useState<LeaderboardEntry[]>([]);
  const [quickToast, setQuickToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setQuickToast(msg);
    window.setTimeout(() => setQuickToast(null), 2600);
  }, []);

  // Persist local progress immediately
  useEffect(() => {
    saveLocalProgress(progress);
    soundEngine.setEnabled(progress.soundEnabled);
  }, [progress]);

  // Reset board whenever level changes
  useEffect(() => {
    const first = activeLevel.waypoints[0];
    setPath([{ r: first.r, c: first.c }]);
    setHintSegment(null);
    setElapsedMs(0);
    setTimerRunning(false);
    setVictory(null);
  }, [activeLevel]);

  // Precision stopwatch running only after first move
  useEffect(() => {
    if (!timerRunning || victory) return;
    timerStartRef.current = performance.now() - elapsedMs;
    const id = window.setInterval(() => {
      setElapsedMs(Math.floor(performance.now() - timerStartRef.current));
    }, 100);
    return () => window.clearInterval(id);
  }, [timerRunning, victory]);

  // Startup Firebase connectivity check + Auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const cloud = await loadCloudUserProfile(nextUser.uid);
          const localSnap = progressRef.current;
          const fallbackName =
            nextUser.displayName?.slice(0, 32) ||
            (localSnap.displayName !== 'Player'
              ? localSnap.displayName
              : nextUser.phoneNumber
              ? `Player ${nextUser.phoneNumber.slice(-4)}`
              : 'Player');

          if (cloud) {
            const mergedCurrent = Math.max(
              1,
              Math.min(TOTAL_LEVELS, Math.max(localSnap.currentLevel, cloud.currentLevel ?? 1))
            );
            const mergedHighest = Math.max(
              mergedCurrent,
              Math.min(TOTAL_LEVELS, Math.max(localSnap.highestLevel, cloud.highestLevel ?? 1))
            );
            const merged: PlayerProgress = {
              ...localSnap,
              displayName: cloud.displayName || fallbackName,
              avatarColor: cloud.avatarColor ?? localSnap.avatarColor,
              currentLevel: mergedCurrent,
              highestLevel: mergedHighest,
              totalScore: Math.max(localSnap.totalScore, cloud.totalScore ?? 0),
              totalStars: Math.max(localSnap.totalStars, cloud.totalStars ?? 0),
              streakCount: Math.max(localSnap.streakCount, cloud.streakCount ?? 0),
              bestStreak: Math.max(localSnap.bestStreak, cloud.bestStreak ?? 0),
              selectedTheme: cloud.selectedTheme ?? localSnap.selectedTheme,
            };
            setProgress(merged);

            const pendingTarget = pendingAdvanceRef.current;
            pendingAdvanceRef.current = null;
            if (pendingTarget && pendingTarget <= mergedHighest) {
              setIsDailyMode(false);
              setLevelNum(pendingTarget);
              setActiveTab('play');
              showToast(`Unlocked! Continuing from Level ${pendingTarget.toLocaleString()}.`);
            } else if ((cloud.highestLevel ?? 1) > localSnap.highestLevel || (cloud.currentLevel ?? 1) > localSnap.currentLevel) {
              const resumeLevel = Math.max(1, Math.min(mergedHighest, mergedCurrent));
              setIsDailyMode(false);
              setLevelNum(resumeLevel);
              showToast(`Welcome back! Continuing from Level ${resumeLevel.toLocaleString()}.`);
            } else if (
              signInModalRef.current?.reason === 'gate20' &&
              mergedHighest > GUEST_MAX_LEVEL
            ) {
              setIsDailyMode(false);
              setLevelNum(GUEST_MAX_LEVEL + 1);
              setActiveTab('play');
            }

            const localAhead =
              localSnap.highestLevel > (cloud.highestLevel ?? 1) ||
              localSnap.totalScore > (cloud.totalScore ?? 0) ||
              localSnap.currentLevel > (cloud.currentLevel ?? 1);
            if (localAhead && isVerifiedAuthUser(nextUser)) {
              syncUserAndLeaderboard(nextUser.uid, merged).catch(() => {});
            }
          } else {
            const next: PlayerProgress = {
              ...localSnap,
              displayName: fallbackName,
            };
            setProgress(next);
            if (isVerifiedAuthUser(nextUser)) {
              syncUserAndLeaderboard(nextUser.uid, next).catch(() => {});
            }
            const pendingTarget = pendingAdvanceRef.current;
            pendingAdvanceRef.current = null;
            if (pendingTarget && pendingTarget <= next.highestLevel) {
              setIsDailyMode(false);
              setLevelNum(pendingTarget);
              setActiveTab('play');
              showToast(`Signed in! Continuing from Level ${pendingTarget.toLocaleString()}.`);
            }
          }
        } catch (err) {
          console.warn('Cloud profile sync skipped:', err);
        }
      }
    });
    return () => unsub();
  }, [showToast]);

  // Load URL parameters (?level=, ?mode=daily, ?challenge=) with strict sequential unlock guard
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const chId = params.get('challenge');
    const mode = params.get('mode');
    const lvl = params.get('level');
    if (chId) {
      fetchSharedChallenge(chId)
        .then((ch) => {
          if (!ch) return;
          if (ch.levelNumber > 0 && ch.levelNumber > progressRef.current.highestLevel) {
            showToast(
              `Level ${ch.levelNumber.toLocaleString()} is locked. Complete Level ${progressRef.current.highestLevel.toLocaleString()} first.`
            );
            return;
          }
          if (ch.levelNumber > GUEST_MAX_LEVEL && !auth.currentUser) {
            pendingAdvanceRef.current = ch.levelNumber;
            setSignInModal({ reason: 'gate20' });
            return;
          }
          setChallengeTarget({
            levelNumber: ch.levelNumber,
            bestTimeMs: ch.bestTimeMs,
            creatorName: ch.creatorName,
          });
          if (ch.levelNumber === 0) {
            setIsDailyMode(true);
          } else {
            setIsDailyMode(false);
            setLevelNum(ch.levelNumber);
          }
          setActiveTab('play');
        })
        .catch(() => {});
    } else if (mode === 'daily') {
      setIsDailyMode(true);
      setActiveTab('play');
    } else if (lvl) {
      const parsed = parseInt(lvl, 10);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= TOTAL_LEVELS) {
        if (parsed > progressRef.current.highestLevel) {
          showToast(
            `Level ${parsed.toLocaleString()} is locked. Complete Level ${progressRef.current.highestLevel.toLocaleString()} first.`
          );
        } else if (parsed > GUEST_MAX_LEVEL && !auth.currentUser) {
          pendingAdvanceRef.current = parsed;
          setSignInModal({ reason: 'gate20' });
        } else {
          setIsDailyMode(false);
          setLevelNum(parsed);
          setActiveTab('play');
        }
      }
    }
  }, [showToast]);

  // Fetch compact Top 5 snapshot for desktop side rail
  useEffect(() => {
    if (!authReady || !isOnline) return;
    fetchLeaderboard('totalScore', 5)
      .then((list) => setTopPlayers(list))
      .catch(() => {});
  }, [authReady, isOnline, victory?.levelId]);

  const queueCloudSync = useCallback((nextProgress: PlayerProgress) => {
    const current = auth.currentUser;
    if (!current || !isVerifiedAuthUser(current)) return;
    syncUserAndLeaderboard(current.uid, nextProgress).catch(() => {});
  }, []);

  const handleFirstMove = useCallback(() => {
    if (!timerRunning) setTimerRunning(true);
  }, [timerRunning]);

  const handleUndo = useCallback(() => {
    setPath((prev) => {
      if (prev.length <= 1) return prev;
      if (progress.soundEnabled) soundEngine.playUndo();
      triggerHaptic(progress.hapticsEnabled, 6);
      return prev.slice(0, -1);
    });
    setHintSegment(null);
  }, [progress.soundEnabled, progress.hapticsEnabled]);

  const handleReset = useCallback(() => {
    const first = activeLevel.waypoints[0];
    setPath([{ r: first.r, c: first.c }]);
    setHintSegment(null);
    setElapsedMs(0);
    setTimerRunning(false);
    if (progress.soundEnabled) soundEngine.playUndo();
    triggerHaptic(progress.hapticsEnabled, 10);
  }, [activeLevel, progress.soundEnabled, progress.hapticsEnabled]);

  const handleSolve = useCallback(() => {
    setTimerRunning(false);
    const finalMs = Math.max(600, Math.floor(performance.now() - timerStartRef.current));
    const finalSec = finalMs / 1000;
    const par = activeLevel.parSeconds;

    let stars = 1;
    if (finalSec <= par * 1.15) stars = 3;
    else if (finalSec <= par * 2.1) stars = 2;

    const prev = progressRef.current;
    const today = getTodayDateString();
    const yesterday = getYesterdayDateString();

    let nextStreak = prev.streakCount;
    let streakIncreasedToday = false;
    if (prev.lastStreakDate === today) {
      nextStreak = Math.max(1, prev.streakCount);
    } else if (prev.lastStreakDate === yesterday) {
      nextStreak = Math.max(1, prev.streakCount) + 1;
      streakIncreasedToday = true;
    } else {
      nextStreak = 1;
      streakIncreasedToday = true;
    }

    const challengeBonus = activeLevel.isBoss ? 250 : activeLevel.isHard ? 100 : 0;
    const comboBonus = Math.min(10, nextStreak) * 40;
    const timeBonus = Math.max(0, Math.round((par * 2.2 - finalSec) * 12));
    const scoreEarned = 200 + stars * 150 + timeBonus + comboBonus + challengeBonus;

    const lvlKey = String(activeLevel.id);
    const existingRec = !activeLevel.isDaily
      ? prev.completedLevels[lvlKey]
      : undefined;
    const isNewBest = !existingRec || finalMs < existingRec.bestTimeMs;
    const starsDelta = !activeLevel.isDaily
      ? Math.max(0, stars - (existingRec?.stars ?? 0))
      : stars;

    const nextProgress: PlayerProgress = {
      ...prev,
      currentLevel: activeLevel.isDaily
        ? prev.currentLevel
        : Math.min(TOTAL_LEVELS, activeLevel.id + 1),
      highestLevel: activeLevel.isDaily
        ? prev.highestLevel
        : Math.max(prev.highestLevel, Math.min(TOTAL_LEVELS, activeLevel.id + 1)),
      totalScore: prev.totalScore + scoreEarned,
      totalStars: prev.totalStars + starsDelta,
      streakCount: nextStreak,
      bestStreak: Math.max(prev.bestStreak, nextStreak),
      lastStreakDate: today,
      completedLevels: activeLevel.isDaily
        ? prev.completedLevels
        : {
            ...prev.completedLevels,
            [lvlKey]: {
              stars: Math.max(existingRec?.stars ?? 0, stars),
              bestTimeMs: existingRec
                ? Math.min(existingRec.bestTimeMs, finalMs)
                : finalMs,
              completedAt: Date.now(),
            },
          },
      completedDailyDates:
        activeLevel.isDaily && activeLevel.dailyDate
          ? Array.from(new Set([...prev.completedDailyDates, activeLevel.dailyDate]))
          : prev.completedDailyDates,
    };

    setProgress(nextProgress);
    queueCloudSync(nextProgress);

    if (prev.soundEnabled) soundEngine.playVictory();
    triggerHaptic(prev.hapticsEnabled, [18, 25, 18, 30, 40]);

    const label =
      challengeTarget && finalMs < challengeTarget.bestTimeMs
        ? `You beat ${challengeTarget.creatorName}!`
        : activeLevel.isBoss
        ? 'Boss Defeated!'
        : activeLevel.isHard
        ? 'Hard Challenge Cleared!'
        : streakIncreasedToday && nextStreak >= 2
        ? `${nextStreak}-Day Streak!`
        : WIN_LABELS[Math.min(WIN_LABELS.length - 1, nextStreak - 1)] ??
          'Brilliant!';

    setElapsedMs(finalMs);
    setVictory({
      levelId: activeLevel.id,
      isDaily: Boolean(activeLevel.isDaily),
      timeMs: finalMs,
      parSeconds: par,
      stars,
      scoreEarned,
      comboBonus,
      streakAfter: nextStreak,
      isNewBest,
      label,
    });

    if (!activeLevel.isDaily && activeLevel.id === GUEST_MAX_LEVEL && !auth.currentUser) {
      pendingAdvanceRef.current = GUEST_MAX_LEVEL + 1;
      if (autoSignInTimerRef.current !== null) {
        window.clearTimeout(autoSignInTimerRef.current);
      }
      autoSignInTimerRef.current = window.setTimeout(() => {
        autoSignInTimerRef.current = null;
        if (!auth.currentUser) {
          setSignInModal({ reason: 'gate20' });
        }
      }, 750);
    }
  }, [activeLevel, challengeTarget, queueCloudSync]);

  const handleUseHint = useCallback(() => {
    if (victory) return;
    const sol = activeLevel.solution;
    let matchLen = 0;
    while (
      matchLen < path.length &&
      matchLen < sol.length &&
      path[matchLen].r === sol[matchLen].r &&
      path[matchLen].c === sol[matchLen].c
    ) {
      matchLen++;
    }

    const rewindIndex = Math.max(1, matchLen);
    if (matchLen < path.length) {
      const rewound = sol.slice(0, rewindIndex);
      setPath(rewound);
      setHintSegment(sol.slice(rewindIndex - 1, Math.min(sol.length, rewindIndex + 5)));
      showToast('Rewound to valid path — follow the gold trail.');
    } else {
      const head = path[path.length - 1];
      const hintAlreadyShowing =
        hintSegment &&
        hintSegment.length >= 2 &&
        head &&
        hintSegment[0].r === head.r &&
        hintSegment[0].c === head.c;

      if (hintAlreadyShowing && matchLen < sol.length) {
        if (!timerRunning) {
          timerStartRef.current = performance.now() - elapsedMs;
          setTimerRunning(true);
        }
        const stepEnd = Math.min(sol.length, matchLen + 2);
        const nextPath = sol.slice(0, stepEnd);
        setPath(nextPath);
        if (stepEnd >= sol.length) {
          setHintSegment(null);
          handleSolve();
          return;
        }
        setHintSegment(sol.slice(stepEnd - 1, Math.min(sol.length, stepEnd + 5)));
        showToast('Moved forward — tap Hint again or follow the gold trail.');
      } else {
        setHintSegment(sol.slice(rewindIndex - 1, Math.min(sol.length, rewindIndex + 5)));
        showToast('Follow the gold guide — tap Hint again to auto-step.');
      }
    }

    if (progress.soundEnabled) soundEngine.playHint();
    triggerHaptic(progress.hapticsEnabled, [10, 16, 10]);
  }, [
    victory,
    progress.soundEnabled,
    progress.hapticsEnabled,
    activeLevel.solution,
    path,
    hintSegment,
    timerRunning,
    elapsedMs,
    handleSolve,
    showToast,
  ]);

  // Keyboard shortcuts for Undo (Z), Reset (R), Hint (H)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (activeTab !== 'play' || victory) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'z') handleUndo();
      else if (k === 'r') handleReset();
      else if (k === 'h') handleUseHint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, victory, handleUndo, handleReset, handleUseHint]);

  const handleShareChallenge = useCallback(async (): Promise<string> => {
    const targetLevel = victory?.isDaily ? 0 : victory?.levelId ?? activeLevel.id;
    const timeToShare = victory?.timeMs ?? Math.max(1000, elapsedMs);
    const starsToShare = victory?.stars ?? 3;
    if (isVerifiedAuthUser(auth.currentUser) && auth.currentUser?.uid && isOnline) {
      try {
        const id = await createSharedChallenge(
          auth.currentUser.uid,
          progress.displayName,
          targetLevel,
          timeToShare,
          starsToShare
        );
        return buildChallengeUrl(targetLevel, id);
      } catch {
        // fall through to direct level URL
      }
    }
    return buildChallengeUrl(targetLevel);
  }, [victory, activeLevel.id, elapsedMs, isOnline, progress.displayName]);

  const handleOpenSignIn = useCallback((reason: 'gate20' | 'manual' = 'manual') => {
    setSignInModal({ reason });
  }, []);

  const handleSelectTheme = useCallback(
    (theme: RibbonTheme) => {
      setProgress((prev) => {
        const next: PlayerProgress = {
          ...prev,
          selectedTheme: theme.id,
          unlockedThemes: Array.from(new Set([...prev.unlockedThemes, theme.id])),
        };
        queueCloudSync(next);
        return next;
      });
    },
    [queueCloudSync]
  );

  const todayStr = getTodayDateString();
  const dailyDone = progress.completedDailyDates.includes(todayStr);
  const activeDailyStreak = getActiveDailyStreak(
    progress.streakCount,
    progress.lastStreakDate
  );

  return (
    <div className="min-h-screen bg-[#0d0f15] text-[#f3f5f9] flex flex-col">
      <AppHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        onSignIn={() => handleOpenSignIn('manual')}
        onSignOut={() => signOutUser().then(() => showToast('Signed out.'))}
      />

      {/* Offline indicator */}
      {!isOnline && (
        <div className="bg-amber-500/15 border-b border-amber-400/25 px-4 py-1.5 text-center text-xs font-medium text-amber-200 flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline Mode · All 100,000 puzzles remain playable</span>
        </div>
      )}

      {/* Subtle transient feedback toast */}
      {quickToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 rounded-xl bg-[#1f2533] border border-white/15 px-4 py-2 text-xs font-medium text-white shadow-xl pointer-events-none whitespace-nowrap">
          {quickToast}
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'play' && (
          <div className="max-w-6xl mx-auto px-4 py-5 pb-24 md:py-7 md:pb-12 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-7 items-start">
            {/* FOCAL GAME COLUMN */}
            <section className="flex flex-col items-center w-full">
              {/* Compact inline HUD above board */}
              <div className="w-full max-w-[460px] flex items-end justify-between gap-4 mb-3.5">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight truncate">
                      {activeLevel.isDaily
                        ? 'Daily Puzzle'
                        : `Level ${activeLevel.id.toLocaleString()}`}
                    </h1>
                    {!activeLevel.isDaily && activeLevel.isBoss && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 whitespace-nowrap">
                        <Crown className="w-3.5 h-3.5" />
                        Boss
                      </span>
                    )}
                    {!activeLevel.isDaily && activeLevel.isHard && !activeLevel.isBoss && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-300 whitespace-nowrap">
                        <Zap className="w-3.5 h-3.5" />
                        Hard
                      </span>
                    )}
                    <span className="text-xs text-slate-400 whitespace-nowrap">
                      {activeLevel.tier} · {activeLevel.rows}×{activeLevel.cols}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400 tabular-nums flex items-center gap-2">
                    <span>{path.length} / {activeLevel.totalCells} cells</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatTimeMs(elapsedMs)}</span>
                    {activeLevel.walls.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{activeLevel.walls.length} walls</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Compact daily streak + mute */}
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className="inline-flex items-center gap-1 text-xs font-mono font-bold tabular-nums text-amber-300"
                    title={
                      progress.lastStreakDate === todayStr
                        ? `Daily streak: ${activeDailyStreak} (counted today)`
                        : 'Solve one level today to build your daily streak'
                    }
                  >
                    <Flame className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {activeDailyStreak}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setProgress((p) => ({ ...p, soundEnabled: !p.soundEnabled }))
                    }
                    className="min-w-[38px] min-h-[38px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-slate-300 cursor-pointer"
                    aria-label={progress.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                  >
                    {progress.soundEnabled ? (
                      <Volume2 className="w-4 h-4" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Friend challenge race banner */}
              {challengeTarget &&
                ((challengeTarget.levelNumber === 0 && isDailyMode) ||
                  challengeTarget.levelNumber === activeLevel.id) && (
                  <div className="w-full max-w-[460px] mb-3 rounded-xl bg-indigo-500/15 border border-indigo-400/30 px-3.5 py-2 flex items-center justify-between text-xs">
                    <span className="text-indigo-200 font-medium">
                      Beat {challengeTarget.creatorName}&apos;s time of{' '}
                      <strong className="font-mono">
                        {formatTimeMs(challengeTarget.bestTimeMs)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setChallengeTarget(null)}
                      className="text-slate-300 hover:text-white cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

              {/* SIGNATURE ZIP BOARD */}
              <ZipBoard
                level={activeLevel}
                path={path}
                onPathChange={setPath}
                theme={activeTheme}
                hintSegment={hintSegment}
                onClearHint={() => setHintSegment(null)}
                onFirstMove={handleFirstMove}
                onSolve={handleSolve}
                soundEnabled={progress.soundEnabled}
                hapticsEnabled={progress.hapticsEnabled}
                disabled={Boolean(victory)}
              />

              {/* Undo / Hint / Reset action row */}
              <div className="w-full max-w-[460px] mt-4 grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={path.length <= 1}
                  className="min-h-[44px] rounded-full bg-[#242833] hover:bg-[#2d3240] disabled:opacity-40 text-slate-200 text-sm font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Undo2 className="w-4 h-4" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={handleUseHint}
                  className="min-h-[44px] rounded-full bg-[#242833] hover:bg-[#2d3240] text-amber-200 text-sm font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Lightbulb className="w-4 h-4 text-amber-300" />
                  <span>Hint</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={path.length <= 1}
                  className="min-h-[44px] rounded-full bg-[#242833] hover:bg-[#2d3240] disabled:opacity-40 text-slate-200 text-sm font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset</span>
                </button>
              </div>

              {/* How to play collapsible panel */}
              <div className="w-full max-w-[460px] mt-4 rounded-2xl bg-[#161922] border border-white/[0.06] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setHowToOpen((v) => !v)}
                  className="w-full px-5 py-3.5 flex items-center justify-between text-sm font-semibold text-white cursor-pointer"
                >
                  <span>How to play</span>
                  {howToOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>
                {howToOpen && (
                  <div className="px-5 pb-5 pt-1 grid grid-cols-2 gap-4 text-center">
                    <div className="flex flex-col items-center gap-2.5">
                      <div className="h-12 flex items-center justify-center">
                        <div className="relative flex items-center">
                          <div
                            className="h-7 w-24 rounded-full"
                            style={{
                              background: `linear-gradient(90deg, ${activeTheme.stops[0]}, ${activeTheme.stops[3]})`,
                            }}
                          />
                          <div className="absolute inset-0 flex items-center justify-between px-1">
                            {[1, 2, 3].map((n) => (
                              <span
                                key={n}
                                className="w-6 h-6 rounded-full bg-slate-100 text-slate-900 font-display font-bold text-xs flex items-center justify-center"
                              >
                                {n}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <p className="text-xs font-medium text-slate-200 leading-snug">
                        Connect the dots in order
                      </p>
                    </div>
                    <div className="flex flex-col items-center gap-2.5">
                      <div className="h-12 flex items-center justify-center">
                        <svg viewBox="0 0 48 48" className="w-12 h-12">
                          <rect
                            x="3"
                            y="3"
                            width="42"
                            height="42"
                            rx="9"
                            fill="#20242f"
                            stroke="rgba(255,255,255,0.22)"
                            strokeWidth="2"
                          />
                          <path
                            d="M12 10 V36 Q12 39 15 39 H20 Q23 39 23 36 V12 Q23 9 26 9 H33 Q36 9 36 12 V38"
                            fill="none"
                            stroke={activeTheme.stops[2]}
                            strokeWidth="6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                      <p className="text-xs font-medium text-slate-200 leading-snug">
                        Fill every cell on the board
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* SIDE RAIL (Desktop right column / Mobile clean stack below board) */}
            <aside className="space-y-4">
              {/* Progress summary */}
              <div className="rounded-2xl bg-[#161922] border border-white/[0.06] p-4 grid grid-cols-3 divide-x divide-white/[0.06] text-center">
                <div>
                  <div className="font-mono text-base font-bold text-white tabular-nums">
                    {progress.highestLevel.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Unlocked</div>
                </div>
                <div>
                  <div className="font-mono text-base font-bold text-amber-300 tabular-nums">
                    {progress.totalStars.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Stars</div>
                </div>
                <div>
                  <div className="font-mono text-base font-bold text-emerald-300 tabular-nums">
                    {progress.bestStreak}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Best Streak</div>
                </div>
              </div>

              {/* Daily Challenge Quick Toggle */}
              <button
                type="button"
                onClick={() => {
                  setIsDailyMode((d) => !d);
                  setChallengeTarget(null);
                }}
                className="w-full rounded-2xl bg-[#161922] hover:bg-[#1c212d] border border-white/[0.06] p-4 text-left flex items-center gap-3 transition cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-fuchsia-600 flex items-center justify-center shrink-0">
                  <CalendarDays className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {isDailyMode ? 'Return to Levels' : 'Daily 6×6 Puzzle'}
                  </div>
                  <div className="text-xs text-slate-400">
                    {dailyDone ? 'Solved today · Replay' : 'Fresh puzzle with walls'}
                  </div>
                </div>
              </button>

              {/* Ribbon Theme Picker (all free, instant switch) */}
              <div className="rounded-2xl bg-[#161922] border border-white/[0.06] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Ribbon Style</span>
                  <span className="text-slate-400">{activeTheme.name}</span>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {RIBBON_THEMES.map((t) => {
                    const selected = progress.selectedTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        title={t.name}
                        onClick={() => handleSelectTheme(t)}
                        className={`h-8 rounded-lg transition cursor-pointer ${
                          selected
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-[#161922]'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${t.stops[0]}, ${t.stops[3]})`,
                        }}
                        aria-label={t.name}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Share Challenge */}
              <button
                type="button"
                onClick={async () => {
                  const url = await handleShareChallenge();
                  if (navigator.share) {
                    await navigator
                      .share({ title: 'Zip Rush', url })
                      .catch(() => {});
                  } else if (navigator.clipboard) {
                    await navigator.clipboard.writeText(url);
                    showToast('Challenge link copied.');
                  }
                }}
                className="w-full min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Level Challenge</span>
              </button>

              {/* Top 5 Snapshot */}
              <div className="rounded-2xl bg-[#161922] border border-white/[0.06] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white inline-flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    Global Top 5
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('rank')}
                    className="text-indigo-300 hover:text-indigo-200 cursor-pointer"
                  >
                    See all
                  </button>
                </div>
                {topPlayers.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    Sign in and clear a level to claim the #1 global score.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {topPlayers.map((p, idx) => (
                      <div
                        key={p.uid}
                        className="flex items-center justify-between text-xs gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-4 font-mono font-bold text-slate-500">
                            {idx + 1}
                          </span>
                          <span className="text-slate-200 truncate">
                            {p.displayName}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-slate-300 tabular-nums shrink-0">
                          {p.totalScore.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* PWA Install Trigger */}
              <PWAInstallButton />
            </aside>
          </div>
        )}

        {activeTab === 'levels' && (
          <LevelsView
            progress={progress}
            isSignedIn={Boolean(user)}
            guestMaxLevel={GUEST_MAX_LEVEL}
            onRequireSignIn={() => handleOpenSignIn('gate20')}
            onSelectLevel={(n) => {
              if (n > progress.highestLevel) {
                showToast(
                  `Level ${n.toLocaleString()} is locked. Complete Level ${progress.highestLevel.toLocaleString()} first.`
                );
                return;
              }
              if (n > GUEST_MAX_LEVEL && !user) {
                pendingAdvanceRef.current = n;
                handleOpenSignIn('gate20');
                return;
              }
              setIsDailyMode(false);
              setLevelNum(n);
              setChallengeTarget(null);
              setActiveTab('play');
            }}
            onSelectDaily={() => {
              setIsDailyMode(true);
              setChallengeTarget(null);
              setActiveTab('play');
            }}
          />
        )}

        {activeTab === 'rank' && (
          <LeaderboardView
            user={user}
            progress={progress}
            isOnline={isOnline}
            onSignIn={() => handleOpenSignIn('manual')}
            onUpdateDisplayName={(name) => {
              setProgress((prev) => {
                const next = { ...prev, displayName: name };
                queueCloudSync(next);
                return next;
              });
              showToast('Display name saved.');
            }}
            onLaunchChallenge={(lvl, targetTimeMs, creatorName) => {
              if (lvl > 0 && lvl > progress.highestLevel) {
                showToast(
                  `Level ${lvl.toLocaleString()} is locked. Complete Level ${progress.highestLevel.toLocaleString()} first to race this challenge.`
                );
                return;
              }
              if (lvl > GUEST_MAX_LEVEL && !user) {
                pendingAdvanceRef.current = lvl;
                handleOpenSignIn('gate20');
                return;
              }
              setChallengeTarget({
                levelNumber: lvl,
                bestTimeMs: targetTimeMs,
                creatorName,
              });
              if (lvl === 0) setIsDailyMode(true);
              else {
                setIsDailyMode(false);
                setLevelNum(lvl);
              }
              setActiveTab('play');
            }}
          />
        )}

        {activeTab === 'privacy' && (
          <ComplianceView
            user={user}
            progress={progress}
            onToggleSound={() =>
              setProgress((p) => ({ ...p, soundEnabled: !p.soundEnabled }))
            }
            onToggleHaptics={() =>
              setProgress((p) => ({ ...p, hapticsEnabled: !p.hapticsEnabled }))
            }
            onResetLocal={() => {
              const fresh = clearLocalProgress();
              setProgress(fresh);
              setIsDailyMode(false);
              setLevelNum(1);
            }}
            onDeleteCloudData={async () => {
              if (!user) return;
              await deleteCloudUserData(user.uid);
              const fresh = clearLocalProgress();
              setProgress(fresh);
              await signOutUser();
            }}
          />
        )}
      </main>

      {/* Non-blocking Privacy Notice */}
      {progress.privacyAcceptedAt === null && activeTab === 'play' && (
        <div className="hidden md:flex fixed bottom-4 left-4 right-4 max-w-2xl mx-auto z-30 items-center justify-between gap-4 rounded-2xl bg-[#181c26]/95 backdrop-blur-md border border-white/10 px-4 py-3 shadow-2xl">
          <p className="text-xs text-slate-300">
            Zip Rush saves progress locally and uses optional Google sign-in for global rankings.{' '}
            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className="underline text-indigo-300 hover:text-indigo-200 cursor-pointer"
            >
              Privacy policy
            </button>
          </p>
          <button
            type="button"
            onClick={() =>
              setProgress((p) => {
                const next = { ...p, privacyAcceptedAt: Date.now() };
                queueCloudSync(next);
                return next;
              })
            }
            className="min-h-[36px] px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Accept
          </button>
        </div>
      )}

      {/* Victory Celebration Modal */}
      {victory && (
        <VictoryModal
          summary={victory}
          theme={activeTheme}
          displayName={progress.displayName}
          onNextLevel={() => {
            const nextId = victory.levelId + 1;
            setVictory(null);
            if (victory.isDaily) {
              setIsDailyMode(false);
              setActiveTab('levels');
            } else if (!user && victory.levelId >= GUEST_MAX_LEVEL) {
              pendingAdvanceRef.current = GUEST_MAX_LEVEL + 1;
              handleOpenSignIn('gate20');
            } else {
              setLevelNum(Math.min(TOTAL_LEVELS, nextId));
            }
          }}
          onReplay={() => {
            setVictory(null);
            handleReset();
          }}
          onShareChallenge={handleShareChallenge}
          onClose={() => setVictory(null)}
        />
      )}

      {/* Sign-In Modal (Google + Phone Number OTP) */}
      {signInModal && (
        <SignInModal
          reason={signInModal.reason}
          onSuccess={(signed) => {
            setSignInModal(null);
            showToast(
              `Signed in as ${signed.displayName ?? signed.phoneNumber ?? 'Player'}.`
            );
          }}
          onClose={() => setSignInModal(null)}
        />
      )}
    </div>
  );
}
