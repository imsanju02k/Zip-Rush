import React, { useState } from 'react';
import {
  CheckCircle2,
  Trash2,
  Volume2,
  Vibrate,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import type { PlayerProgress } from '../types/game';

interface ComplianceViewProps {
  progress: PlayerProgress;
  onToggleSound: () => void;
  onToggleHaptics: () => void;
  onResetLocal: () => void;
}

export const ComplianceView: React.FC<ComplianceViewProps> = ({
  progress,
  onToggleSound,
  onToggleHaptics,
  onResetLocal,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleReset = () => {
    onResetLocal();
    setConfirmReset(false);
    setStatusMessage('Local device progress has been reset.');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 pb-28 md:pb-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold font-display text-white">
          Settings & Privacy
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage sound, haptics, offline installation, and how Zip Rush handles your data.
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Install & Preferences */}
      <section className="rounded-2xl bg-[#171b24] border border-white/10 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold font-display text-white">
            Device Preferences
          </h2>
          <PWAInstallButton compact />
        </div>

        <div className="divide-y divide-white/[0.06]">
          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Volume2 className="w-5 h-5 text-slate-300" />
              <div>
                <div className="text-sm font-medium text-white">Sound Effects</div>
                <div className="text-xs text-slate-400">
                  Rising chimes on dot connections and victory fanfare
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleSound}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer transition ${
                progress.soundEnabled
                  ? 'bg-indigo-500 text-white'
                  : 'bg-white/10 text-slate-300'
              }`}
            >
              {progress.soundEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Vibrate className="w-5 h-5 text-slate-300" />
              <div>
                <div className="text-sm font-medium text-white">Haptic Feedback</div>
                <div className="text-xs text-slate-400">
                  Subtle mobile vibrations when connecting dots or hitting walls
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleHaptics}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer transition ${
                progress.hapticsEnabled
                  ? 'bg-indigo-500 text-white'
                  : 'bg-white/10 text-slate-300'
              }`}
            >
              {progress.hapticsEnabled ? 'On' : 'Off'}
            </button>
          </div>
        </div>
      </section>

      {/* Privacy Policy */}
      <section className="rounded-2xl bg-[#171b24] border border-white/10 p-5 space-y-3 text-sm text-slate-300 leading-relaxed">
        <h2 className="text-lg font-bold font-display text-white">
          Privacy Policy
        </h2>
        <p>
          <strong>No Sign-In Required:</strong> Zip Rush requires no account, login, email address, or phone number. You can play all 100,000 levels immediately with sequential progression.
        </p>
        <p>
          <strong>Local Device Storage:</strong> Your current level, unlocked progress, stars, daily streak (counted once per day), display nickname, ribbon style, and sound/haptic preferences are stored locally in your browser on this device.
        </p>
        <p>
          <strong>Offline Ready:</strong> Puzzles are generated locally on your device so you can play anytime, even offline.
        </p>
        <p>
          <strong>Challenge Links & Rankings:</strong> The Rank tab displays read-only public scores and lets you open shared challenge links. Sharing a level link only includes the level number.
        </p>
        <p>
          <strong>Ads & Purchases:</strong> Zip Rush is completely ad-free with no in-app purchases, coins, rewards, or tracking cookies.
        </p>
        <p>
          <strong>Controls & Accessibility:</strong> Play with smooth finger swipe on phones and tablets, mouse hold-and-drag on desktop, or keyboard arrows/WASD (Z to undo, R to reset, H for hint).
        </p>
        <p>
          <strong>Age Suitability:</strong> Contains no chat, gambling, or user-generated media. Suitable for all ages (Everyone / 4+).
        </p>
      </section>

      {/* Local Data Controls */}
      <section className="rounded-2xl bg-[#171b24] border border-rose-500/25 p-5 space-y-3">
        <div className="flex items-center gap-2 text-rose-300">
          <Trash2 className="w-5 h-5" />
          <h2 className="text-lg font-bold font-display">Data Controls</h2>
        </div>
        <p className="text-xs text-slate-400">
          Resetting clears your saved level progress, stars, daily streak, and preferences on this device.
        </p>

        <div className="flex flex-wrap gap-3">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[42px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm text-slate-200 font-medium cursor-pointer"
            >
              Reset Local Progress
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold cursor-pointer"
              >
                Confirm Local Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[42px] px-3 rounded-xl bg-white/10 text-slate-200 text-sm cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
