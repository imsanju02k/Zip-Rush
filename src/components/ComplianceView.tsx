import React, { useState } from 'react';
import {
  CheckCircle2,
  Trash2,
  Volume2,
  Vibrate,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { PWAInstallButton } from './PWAInstallButton';
import type { PlayerProgress } from '../types/game';

interface ComplianceViewProps {
  user: User | null;
  progress: PlayerProgress;
  onToggleSound: () => void;
  onToggleHaptics: () => void;
  onResetLocal: () => void;
  onDeleteCloudData: () => Promise<void>;
}

export const ComplianceView: React.FC<ComplianceViewProps> = ({
  user,
  progress,
  onToggleSound,
  onToggleHaptics,
  onResetLocal,
  onDeleteCloudData,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteCloud, setConfirmDeleteCloud] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleDeleteCloud = async () => {
    await onDeleteCloudData();
    setConfirmDeleteCloud(false);
    setStatusMessage('Cloud profile and leaderboard entry permanently deleted.');
  };

  const handleReset = () => {
    onResetLocal();
    setConfirmReset(false);
    setStatusMessage('Local device progress has been reset.');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 pb-28 md:pb-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold font-display text-white">
          Settings, Privacy & Store Readiness
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage audio, privacy consent, account deletion, and Google Play / App Store compliance documentation.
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

      {/* Data Safety & Privacy Policy */}
      <section className="rounded-2xl bg-[#171b24] border border-white/10 p-5 space-y-3 text-sm text-slate-300 leading-relaxed">
        <h2 className="text-lg font-bold font-display text-white">
          Privacy Policy & Data Safety
        </h2>
        <p>
          <strong>Data Collected:</strong> Guest play stores progress strictly on your device. If you sign in with Google, Zip Rush stores your chosen display name, avatar color, score, highest level, star count, streak, and theme preferences in Firebase Firestore.
        </p>
        <p>
          <strong>Public Leaderboard Visibility:</strong> Only your display name, avatar color, total score, highest level, star count, and best streak are visible on the public leaderboard. Email addresses and private account details are never exposed to other players.
        </p>
        <p>
          <strong>Ads & Purchases:</strong> Zip Rush currently ships ad-free with no in-app purchases, coins, or rewarded video popups.
        </p>
        <p>
          <strong>Terms & Age Suitability:</strong> Zip Rush contains zero gambling, user chat, or unmoderated user media. Suitable for general puzzle audiences (Everyone / 4+).
        </p>
      </section>

      {/* Native Store Release Checklist */}
      <section className="rounded-2xl bg-[#171b24] border border-white/10 p-5 space-y-3">
        <h2 className="text-lg font-bold font-display text-white">
          Play Store & App Store Launch Checklist
        </h2>
        <ul className="space-y-2 text-sm text-slate-300">
          <li>1. Export this repo to GitHub and wrap with Capacitor or Android Trusted Web Activity (Bubblewrap) for APK/AAB and Xcode IPA builds.</li>
          <li>2. Host this Privacy Policy and account deletion page on a public HTTPS URL for Play Console and App Store Connect.</li>
          <li>3. If you decide to add ads later, Google Play does not add them automatically—you would integrate an SDK such as Google AdMob and declare it in your store Data Safety form.</li>
          <li>4. Review and audit the included Firestore security rules before wide public rollout.</li>
        </ul>
      </section>

      {/* Data Deletion Controls (mandatory for Google Play & App Store!) */}
      <section className="rounded-2xl bg-[#171b24] border border-rose-500/25 p-5 space-y-4">
        <div className="flex items-center gap-2 text-rose-300">
          <Trash2 className="w-5 h-5" />
          <h2 className="text-lg font-bold font-display">Account & Data Controls</h2>
        </div>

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

          {user && !confirmDeleteCloud && (
            <button
              type="button"
              onClick={() => setConfirmDeleteCloud(true)}
              className="min-h-[42px] px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-sm text-rose-200 font-medium cursor-pointer"
            >
              Delete Cloud Account Data
            </button>
          )}
          {user && confirmDeleteCloud && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDeleteCloud}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold cursor-pointer"
              >
                Permanently Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteCloud(false)}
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
