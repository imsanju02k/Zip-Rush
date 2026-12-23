import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  Flame,
  Share2,
  Star,
  X,
} from 'lucide-react';
import { formatTimeMs, generateShareCardBlob } from '../game/shareCard';
import type { RibbonTheme, VictorySummary } from '../types/game';

interface VictoryModalProps {
  summary: VictorySummary;
  theme: RibbonTheme;
  displayName: string;
  onNextLevel: () => void;
  onReplay: () => void;
  onShareChallenge: () => Promise<string>;
  onClose: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  summary,
  theme,
  displayName,
  onNextLevel,
  onReplay,
  onShareChallenge,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'saving'>('idle');

  // Lightweight compositor confetti celebration
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = (canvas.width = window.innerWidth);
    const height = (canvas.height = window.innerHeight);
    const colors = [...theme.stops, '#FACC15', '#F8FAFC'];
    const particles = Array.from({ length: 84 }).map((_, i) => ({
      x: width / 2 + (Math.random() - 0.5) * 140,
      y: height * 0.36,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 12 - 4,
      size: 6 + Math.random() * 7,
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.25,
      color: colors[i % colors.length],
      life: 1,
      shape: i % 3 === 0 ? 'circle' : 'rect',
    }));

    let rafId = 0;
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      let alive = 0;
      for (const p of particles) {
        if (p.life <= 0) continue;
        alive++;
        p.vy += 0.28;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vr;
        p.life -= 0.011;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        }
        ctx.restore();
      }
      if (alive > 0) rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [theme.stops]);

  const handleShare = async () => {
    setShareStatus('saving');
    try {
      const url = await onShareChallenge();
      const shareText = summary.isDaily
        ? `I solved today's Zip Rush daily puzzle in ${formatTimeMs(summary.timeMs)} (${summary.stars}/3 stars). Beat my time: ${url}`
        : `I cleared Zip Rush Level ${summary.levelId.toLocaleString()} in ${formatTimeMs(summary.timeMs)} (${summary.stars}/3 stars). Beat my time: ${url}`;

      if (navigator.share) {
        await navigator.share({
          title: 'Zip Rush Challenge',
          text: shareText,
          url,
        });
        setShareStatus('copied');
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        setShareStatus('copied');
      }
      window.setTimeout(() => setShareStatus('idle'), 2400);
    } catch {
      setShareStatus('idle');
    }
  };

  const handleDownloadCard = async () => {
    const blob = await generateShareCardBlob(summary, theme, displayName);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = summary.isDaily
      ? 'zip-rush-daily.png'
      : `zip-rush-level-${summary.levelId}.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/72 backdrop-blur-sm">
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 w-full h-full"
      />
      <div className="relative w-full max-w-sm rounded-3xl bg-[#161a23] border border-white/10 p-6 shadow-2xl animate-victory-pulse">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
          aria-label="Close results"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center">
          <div className="text-xs font-medium text-slate-400">
            {summary.isDaily
              ? 'Daily Puzzle Complete'
              : `Level ${summary.levelId.toLocaleString()} Complete`}
          </div>
          <h2 className="mt-1 text-3xl font-bold font-display text-white">
            {summary.label}
          </h2>

          {/* Animated 3-Star rating */}
          <div className="mt-4 flex items-center justify-center gap-3">
            {[1, 2, 3].map((idx) => {
              const earned = idx <= summary.stars;
              return (
                <div
                  key={idx}
                  className={earned ? 'animate-star-bounce' : 'opacity-25'}
                  style={{ animationDelay: `${idx * 110}ms` }}
                >
                  <Star
                    className={`w-11 h-11 ${
                      earned
                        ? 'fill-amber-400 text-amber-300 drop-shadow-[0_0_12px_rgba(250,204,21,0.5)]'
                        : 'text-slate-600'
                    }`}
                  />
                </div>
              );
            })}
          </div>

          {/* Core result stats — clean unboxed tabular metrics */}
          <div className="mt-6 grid grid-cols-3 divide-x divide-white/[0.08] py-3 rounded-2xl bg-[#1d222e]">
            <div>
              <div className="font-mono text-lg font-bold text-white tabular-nums">
                {formatTimeMs(summary.timeMs)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Time</div>
            </div>
            <div>
              <div className="font-mono text-lg font-bold text-emerald-300 tabular-nums">
                +{summary.scoreEarned}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Points</div>
            </div>
            <div>
              <div className="font-mono text-lg font-bold text-amber-300 tabular-nums flex items-center justify-center gap-1">
                <Flame className="w-4 h-4 fill-amber-400 text-amber-400" />
                {summary.streakAfter}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Streak</div>
            </div>
          </div>

          {/* Primary action */}
          <button
            type="button"
            onClick={onNextLevel}
            className="mt-5 w-full min-h-[48px] rounded-xl font-semibold text-base text-white flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.98] cursor-pointer"
            style={{
              background: `linear-gradient(90deg, ${theme.stops[0]}, ${theme.stops[2]}, ${theme.stops[3]})`,
            }}
          >
            <span>{summary.isDaily ? 'Back to Levels' : 'Next Level'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>

          {/* Secondary actions */}
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onReplay}
              className="min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 text-xs font-medium transition cursor-pointer"
            >
              Replay
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              {shareStatus === 'copied' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Challenge</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadCard}
              className="min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Card</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
