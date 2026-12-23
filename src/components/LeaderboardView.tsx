import React, { useCallback, useEffect, useState } from 'react';
import {
  Flame,
  LogIn,
  RefreshCw,
  Share2,
  Star,
  Trophy,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  fetchLeaderboard,
  fetchSharedChallenge,
} from '../lib/firebase';
import { formatTimeMs } from '../game/shareCard';
import type {
  LeaderboardEntry,
  PlayerProgress,
  SharedChallenge,
} from '../types/game';

interface LeaderboardViewProps {
  user: User | null;
  progress: PlayerProgress;
  isOnline: boolean;
  onSignIn: () => void;
  onUpdateDisplayName: (name: string) => void;
  onLaunchChallenge: (levelNumber: number, targetTimeMs: number, creatorName: string) => void;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  user,
  progress,
  isOnline,
  onSignIn,
  onUpdateDisplayName,
  onLaunchChallenge,
}) => {
  const [metric, setMetric] = useState<'totalScore' | 'highestLevel' | 'bestStreak'>('totalScore');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(progress.displayName);
  const [challengeCode, setChallengeCode] = useState('');
  const [foundChallenge, setFoundChallenge] = useState<SharedChallenge | null>(null);
  const [challengeStatus, setChallengeStatus] = useState<string | null>(null);

  useEffect(() => {
    setEditingName(progress.displayName);
  }, [progress.displayName]);

  const loadBoard = useCallback(async () => {
    if (!isOnline) {
      setErrorText('You are offline. Reconnect to load live global rankings.');
      return;
    }
    setLoading(true);
    setErrorText(null);
    try {
      const list = await fetchLeaderboard(metric, 30);
      setEntries(list);
    } catch {
      setErrorText('Could not reach global rankings right now. Try refreshing.');
    } finally {
      setLoading(false);
    }
  }, [metric, isOnline]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = editingName.trim().slice(0, 32);
    if (!cleaned) return;
    onUpdateDisplayName(cleaned);
  };

  const handleLookupChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = challengeCode.trim();
    if (!raw) return;
    let id = raw;
    try {
      if (raw.includes('challenge=')) {
        const parsed = new URL(raw);
        id = parsed.searchParams.get('challenge') ?? raw;
      }
    } catch {
      // treat as raw code
    }
    setChallengeStatus('Looking up challenge...');
    setFoundChallenge(null);
    try {
      const res = await fetchSharedChallenge(id);
      if (!res) {
        setChallengeStatus('No challenge found with that code.');
      } else {
        setFoundChallenge(res);
        setChallengeStatus(null);
      }
    } catch {
      setChallengeStatus('Could not load challenge while offline.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 pb-28 md:pb-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-white">
            Global Leaderboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Compete worldwide on score, highest level reached, and winning streak.
          </p>
        </div>

        <button
          type="button"
          onClick={loadBoard}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#171b24] hover:bg-[#202634] border border-white/10 text-sm font-medium text-slate-200 transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Player card + sign-in / name edit */}
      <div className="rounded-2xl bg-[#171b24] border border-white/10 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-display font-bold text-lg shrink-0"
            style={{ backgroundColor: progress.avatarColor }}
          >
            {progress.displayName.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-white truncate">
              {progress.displayName}
            </div>
            <div className="text-xs text-slate-400 tabular-nums">
              {progress.totalScore.toLocaleString()} pts · Level {progress.highestLevel.toLocaleString()} · {progress.totalStars.toLocaleString()} stars
            </div>
          </div>
        </div>

        {user ? (
          <form onSubmit={handleSaveName} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={32}
              value={editingName}
              onChange={(e) => setEditingName(e.target.value)}
              placeholder="Display name"
              className="min-h-[40px] w-40 px-3 rounded-xl bg-[#0f1219] border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Save name
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in to rank globally</span>
          </button>
        )}
      </div>

      {/* Friend challenge code lookup */}
      <div className="rounded-2xl bg-[#171b24] border border-white/10 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Share2 className="w-4 h-4 text-fuchsia-400" />
          <span>Challenge a Friend</span>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Paste a friend&apos;s challenge link or code to race their exact level and time.
        </p>
        <form onSubmit={handleLookupChallenge} className="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={challengeCode}
            onChange={(e) => setChallengeCode(e.target.value)}
            placeholder="Paste challenge link or code (e.g. ch_...)"
            className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#0f1219] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
          />
          <button
            type="submit"
            className="min-h-[42px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Find Challenge
          </button>
        </form>
        {challengeStatus && (
          <div className="mt-2.5 text-xs text-slate-400">{challengeStatus}</div>
        )}
        {foundChallenge && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[#1f2533] border border-indigo-400/25 p-3.5">
            <div className="text-sm">
              <div className="font-semibold text-white">
                {foundChallenge.creatorName}&apos;s{' '}
                {foundChallenge.levelNumber === 0
                  ? 'Daily Puzzle'
                  : `Level ${foundChallenge.levelNumber.toLocaleString()}`}
              </div>
              <div className="text-xs text-slate-400 tabular-nums mt-0.5">
                Target to beat: {formatTimeMs(foundChallenge.bestTimeMs)} · {foundChallenge.stars}/3 stars
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onLaunchChallenge(
                  foundChallenge.levelNumber,
                  foundChallenge.bestTimeMs,
                  foundChallenge.creatorName
                )
              }
              className="min-h-[40px] px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Race now
            </button>
          </div>
        )}
      </div>

      {/* Ranking filter tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#171b24] border border-white/10 w-fit">
        {(
          [
            ['totalScore', 'Total Score'],
            ['highestLevel', 'Highest Level'],
            ['bestStreak', 'Best Streak'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setMetric(key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              metric === key
                ? 'bg-indigo-500 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Leaderboard list */}
      <div className="rounded-2xl bg-[#171b24] border border-white/10 overflow-hidden">
        {errorText && (
          <div className="p-6 text-center text-sm text-amber-300">
            {errorText}
          </div>
        )}
        {!errorText && loading && entries.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-400">
            Loading global rankings...
          </div>
        )}
        {!errorText && !loading && entries.length === 0 && (
          <div className="p-10 text-center space-y-2">
            <Trophy className="w-8 h-8 text-slate-500 mx-auto" />
            <div className="text-sm font-semibold text-white">
              Be the first on the global board
            </div>
            <div className="text-xs text-slate-400">
              Sign in with Google and clear a level to lock in your #1 spot.
            </div>
          </div>
        )}
        {!errorText && entries.length > 0 && (
          <div className="divide-y divide-white/[0.06]">
            {entries.map((entry, idx) => {
              const rank = idx + 1;
              const isMe = user?.uid === entry.uid;
              return (
                <div
                  key={entry.uid}
                  className={`flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 ${
                    isMe ? 'bg-indigo-500/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`w-7 text-center font-mono text-sm font-bold tabular-nums shrink-0 ${
                        rank === 1
                          ? 'text-amber-400'
                          : rank === 2
                          ? 'text-slate-200'
                          : rank === 3
                          ? 'text-orange-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {rank}
                    </span>
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm font-bold shrink-0"
                      style={{ backgroundColor: entry.avatarColor }}
                    >
                      {entry.displayName ? (
                        entry.displayName.slice(0, 1).toUpperCase()
                      ) : (
                        <UserIcon className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {entry.displayName} {isMe ? '(You)' : ''}
                      </div>
                      <div className="text-xs text-slate-400 tabular-nums flex items-center gap-2">
                        <span>Lvl {entry.highestLevel.toLocaleString()}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {entry.totalStars.toLocaleString()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5">
                          <Flame className="w-3 h-3 text-amber-400" />
                          {entry.bestStreak}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="font-mono text-sm font-bold text-white tabular-nums shrink-0">
                    {metric === 'totalScore'
                      ? `${entry.totalScore.toLocaleString()} pts`
                      : metric === 'highestLevel'
                      ? `Lvl ${entry.highestLevel.toLocaleString()}`
                      : `${entry.bestStreak} streak`}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
