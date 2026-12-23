import React from 'react';
import {
  Grid3x3,
  LogIn,
  LogOut,
  Play,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppTab } from '../types/game';

interface AppHeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'play', label: 'Play', icon: Play },
  { id: 'levels', label: 'Levels', icon: Grid3x3 },
  { id: 'rank', label: 'Rank', icon: Trophy },
  { id: 'privacy', label: 'Privacy', icon: ShieldCheck },
];

export const AppHeader: React.FC<AppHeaderProps> = ({
  activeTab,
  onSelectTab,
  user,
  onSignIn,
  onSignOut,
}) => {
  return (
    <>
      {/* Clean 3-zone desktop / compact mobile top bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#0d0f15]/92 backdrop-blur-md border-b border-white/[0.06]">
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('play')}
            className="text-lg font-bold font-display tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Zip Rush
          </button>

          {/* Zone 2: Clean single-line text nav links (desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition cursor-pointer border-b-2 ${
                    active
                      ? 'text-white border-indigo-400'
                      : 'border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-2 min-h-[36px] px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-slate-100 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 min-h-[36px] px-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile fixed bottom tab bar (thumb-zone ergonomics, compact 56px height) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0f1219]/95 backdrop-blur-md border-t border-white/[0.08] pb-safe"
        aria-label="Primary navigation"
      >
        <div className="grid grid-cols-4 h-14 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition cursor-pointer ${
                  active ? 'text-indigo-400' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
