import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Lock,
  Search,
  Star,
  Zap,
} from 'lucide-react';
import {
  LEVEL_TIERS,
  TOTAL_LEVELS,
  getTodayDateString,
} from '../game/levelGenerator';
import type { DifficultyTier, PlayerProgress } from '../types/game';

interface LevelsViewProps {
  progress: PlayerProgress;
  isSignedIn: boolean;
  guestMaxLevel: number;
  onRequireSignIn: () => void;
  onSelectLevel: (levelNum: number) => void;
  onSelectDaily: () => void;
}

const PAGE_SIZE = 48;

export const LevelsView: React.FC<LevelsViewProps> = ({
  progress,
  isSignedIn,
  guestMaxLevel,
  onRequireSignIn,
  onSelectLevel,
  onSelectDaily,
}) => {
  const initialTier = useMemo<DifficultyTier>(() => {
    const match = LEVEL_TIERS.find(
      (t) =>
        progress.highestLevel >= t.startLevel &&
        progress.highestLevel <= t.endLevel
    );
    return match?.id ?? 'Starter';
  }, []);
  const [selectedTier, setSelectedTier] = useState<DifficultyTier>(initialTier);
  const [page, setPage] = useState(() => {
    const match = LEVEL_TIERS.find((t) => t.id === initialTier) ?? LEVEL_TIERS[0];
    return Math.max(
      0,
      Math.floor((progress.highestLevel - match.startLevel) / PAGE_SIZE)
    );
  });
  const [jumpInput, setJumpInput] = useState('');
  const [lockNotice, setLockNotice] = useState<string | null>(null);

  const tierInfo = useMemo(
    () => LEVEL_TIERS.find((t) => t.id === selectedTier) ?? LEVEL_TIERS[2],
    [selectedTier]
  );

  const totalInTier = tierInfo.endLevel - tierInfo.startLevel + 1;
  const totalPages = Math.ceil(totalInTier / PAGE_SIZE);
  const pageStart = tierInfo.startLevel + page * PAGE_SIZE;
  const pageEnd = Math.min(tierInfo.endLevel, pageStart + PAGE_SIZE - 1);

  const levelNumbers = useMemo(() => {
    const arr: number[] = [];
    for (let i = pageStart; i <= pageEnd; i++) arr.push(i);
    return arr;
  }, [pageStart, pageEnd]);

  const todayStr = getTodayDateString();
  const dailyDone = progress.completedDailyDates.includes(todayStr);

  const showLockNotice = (targetLevel: number) => {
    setLockNotice(
      `Level ${targetLevel.toLocaleString()} is locked. Complete Level ${progress.highestLevel.toLocaleString()} first to unlock the next level.`
    );
    window.setTimeout(() => setLockNotice(null), 3200);
  };

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(jumpInput, 10);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(1, Math.min(TOTAL_LEVELS, num));
    if (clamped > progress.highestLevel) {
      showLockNotice(clamped);
      return;
    }
    if (!isSignedIn && clamped > guestMaxLevel) {
      onRequireSignIn();
      return;
    }
    setLockNotice(null);
    onSelectLevel(clamped);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 pb-28 md:pb-10 space-y-6">
      {/* Header + Jump search */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-white">
            Level Explorer
          </h1>
          <p className="mt-1 text-sm text-slate-400 tabular-nums">
            {isSignedIn
              ? `100,000 levels · Unlocked: 1 – ${progress.highestLevel.toLocaleString()} of ${TOTAL_LEVELS.toLocaleString()}`
              : `Guest access: Levels 1 – ${guestMaxLevel} · Sign in to unlock 21 – ${TOTAL_LEVELS.toLocaleString()}`}
          </p>
        </div>

        <form onSubmit={handleJump} className="flex items-center gap-2 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="number"
              min={1}
              max={progress.highestLevel}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder={`1 – ${progress.highestLevel.toLocaleString()}`}
              className="w-40 min-h-[42px] pl-9 pr-3 rounded-xl bg-[#171b24] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 tabular-nums"
            />
          </div>
          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
          >
            Go
          </button>
        </form>
      </div>

      {lockNotice && (
        <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 px-4 py-3 text-sm text-amber-200 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>{lockNotice}</span>
        </div>
      )}

      {/* Daily Challenge banner */}
      <button
        type="button"
        onClick={onSelectDaily}
        className="w-full flex items-center justify-between gap-4 rounded-2xl bg-[#171b24] hover:bg-[#1e2330] border border-white/10 p-4 text-left transition cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-fuchsia-600 flex items-center justify-center shrink-0">
            <CalendarDays className="w-6 h-6 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-bold font-display text-white">
              Daily Puzzle · {todayStr}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              6×6 Classic grid with bonus walls
            </div>
          </div>
        </div>
        <div className="shrink-0 text-sm font-semibold whitespace-nowrap">
          {dailyDone ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              Solved
            </span>
          ) : (
            <span className="text-indigo-300">Play now →</span>
          )}
        </div>
      </button>

      {/* Tier segmented tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {LEVEL_TIERS.map((tier) => {
          const active = tier.id === selectedTier;
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => {
                setSelectedTier(tier.id);
                setPage(0);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                active
                  ? 'bg-indigo-500 text-white'
                  : 'bg-[#171b24] text-slate-300 hover:bg-[#1f2533] border border-white/[0.06]'
              }`}
            >
              {tier.label} · {tier.gridLabel}
            </button>
          );
        })}
      </div>

      {/* Tier range summary & pagination */}
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="tabular-nums">
          Showing levels {pageStart.toLocaleString()} – {pageEnd.toLocaleString()} of {tierInfo.rangeLabel}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-[#171b24] border border-white/10 disabled:opacity-35 hover:bg-white/10 cursor-pointer"
            aria-label="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono tabular-nums text-slate-300 min-w-[68px] text-center">
            {page + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-[#171b24] border border-white/10 disabled:opacity-35 hover:bg-white/10 cursor-pointer"
            aria-label="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Level grid — strictly sequential unlocking */}
      <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2.5">
        {levelNumbers.map((num) => {
          const rec = progress.completedLevels[String(num)];
          const isCompleted = Boolean(rec) || num < progress.highestLevel;
          const isGuestLocked = !isSignedIn && num > guestMaxLevel;
          const isProgressLocked = num > progress.highestLevel;
          const isLocked = isProgressLocked || isGuestLocked;
          const isBoss = num > 1 && num % 10 === 0;
          const isHard = num > 1 && !isBoss && num % 5 === 0;
          const isNext = num === progress.highestLevel && !isCompleted && !isGuestLocked;
          return (
            <button
              key={num}
              type="button"
              onClick={() => {
                if (isProgressLocked) {
                  showLockNotice(num);
                  return;
                }
                if (isGuestLocked) {
                  onRequireSignIn();
                  return;
                }
                setLockNotice(null);
                onSelectLevel(num);
              }}
              aria-disabled={isProgressLocked}
              title={
                isProgressLocked
                  ? `Locked · Complete Level ${progress.highestLevel.toLocaleString()} first`
                  : isGuestLocked
                  ? 'Sign in with Google or Phone to unlock Levels 21+'
                  : isBoss
                  ? `Boss Level ${num.toLocaleString()}`
                  : isHard
                  ? `Hard Challenge ${num.toLocaleString()}`
                  : `Play Level ${num.toLocaleString()}`
              }
              className={`relative min-h-[62px] rounded-xl flex flex-col items-center justify-center gap-1 transition border ${
                isLocked
                  ? 'bg-[#12151c] border-white/[0.04] text-slate-600 cursor-pointer opacity-75 hover:opacity-100'
                  : isNext
                  ? 'bg-indigo-500/20 border-indigo-400 text-white active:scale-95 cursor-pointer'
                  : isBoss
                  ? 'bg-[#1e1b18] border-amber-500/35 text-amber-100 hover:bg-[#27221d] active:scale-95 cursor-pointer'
                  : isHard
                  ? 'bg-[#1e1820] border-rose-500/30 text-rose-100 hover:bg-[#261e29] active:scale-95 cursor-pointer'
                  : isCompleted
                  ? 'bg-[#1c2331] border-emerald-500/30 text-white hover:bg-[#232c3d] active:scale-95 cursor-pointer'
                  : 'bg-[#171b24] border-white/[0.06] text-slate-200 hover:bg-[#202634] active:scale-95 cursor-pointer'
              }`}
            >
              {isBoss && !isLocked && (
                <Crown className="w-3 h-3 text-amber-400 absolute top-1.5 right-1.5" />
              )}
              {isHard && !isLocked && (
                <Zap className="w-3 h-3 text-rose-400 absolute top-1.5 right-1.5" />
              )}
              <span className="font-mono text-xs sm:text-sm font-bold tabular-nums">
                {num.toLocaleString()}
              </span>
              <div className="flex items-center justify-center gap-0.5 h-3">
                {isLocked ? (
                  <Lock className="w-3 h-3 text-slate-500" />
                ) : rec ? (
                  [1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`w-2.5 h-2.5 ${
                        s <= rec.stars
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-600'
                      }`}
                    />
                  ))
                ) : isCompleted ? (
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                ) : (
                  <span className="text-[10px] font-medium text-indigo-300">
                    Next
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
