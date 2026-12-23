import type { RibbonTheme, VictorySummary } from '../types/game';

export function formatTimeMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const tenths = Math.floor((ms % 1000) / 100);
  if (mins > 0) {
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }
  return `${secs}.${tenths}s`;
}

export async function generateShareCardBlob(
  summary: VictorySummary,
  theme: RibbonTheme,
  displayName: string
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Obsidian background
  ctx.fillStyle = '#0F1218';
  ctx.fillRect(0, 0, 1080, 1080);

  // Subtle ambient glow
  const glow = ctx.createRadialGradient(540, 420, 60, 540, 420, 540);
  glow.addColorStop(0, theme.glow);
  glow.addColorStop(1, 'rgba(15, 18, 24, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 1080);

  // Inner card border
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(72, 72, 936, 936, 48);
  ctx.fillStyle = '#171B24';
  ctx.fill();
  ctx.stroke();

  // Decorative zip ribbon
  const ribbonGrad = ctx.createLinearGradient(240, 260, 840, 390);
  ribbonGrad.addColorStop(0, theme.stops[0]);
  ribbonGrad.addColorStop(0.35, theme.stops[1]);
  ribbonGrad.addColorStop(0.7, theme.stops[2]);
  ribbonGrad.addColorStop(1, theme.stops[3]);

  ctx.strokeStyle = ribbonGrad;
  ctx.lineWidth = 44;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(220, 290);
  ctx.lineTo(420, 290);
  ctx.lineTo(420, 390);
  ctx.lineTo(660, 390);
  ctx.lineTo(660, 290);
  ctx.lineTo(860, 290);
  ctx.stroke();

  // White dots along ribbon
  const dots = [
    [220, 290, '1'],
    [420, 390, '2'],
    [660, 290, '3'],
    [860, 290, '4'],
  ] as const;
  dots.forEach(([x, y, label]) => {
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 1);
  });

  // Brand + title
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 32px sans-serif';
  ctx.fillText('ZIP RUSH', 540, 178);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 74px sans-serif';
  const heading = summary.isDaily
    ? 'Daily Puzzle Solved'
    : `Level ${summary.levelId.toLocaleString()}`;
  ctx.fillText(heading, 540, 520);

  // Stars row
  ctx.font = 'bold 72px sans-serif';
  const starsText = Array.from({ length: 3 }, (_, i) =>
    i < summary.stars ? '★' : '☆'
  ).join(' ');
  ctx.fillStyle = '#FACC15';
  ctx.fillText(starsText, 540, 622);

  // Metrics
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText(formatTimeMs(summary.timeMs), 310, 760);
  ctx.fillText(`+${summary.scoreEarned}`, 540, 760);
  ctx.fillText(`${summary.streakAfter}`, 770, 760);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 26px sans-serif';
  ctx.fillText('TIME', 310, 815);
  ctx.fillText('POINTS', 540, 815);
  ctx.fillText('STREAK', 770, 815);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 28px sans-serif';
  ctx.fillText(`Solved by ${displayName} · Can you beat my time?`, 540, 920);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export function buildChallengeUrl(levelId: number, challengeId?: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin + window.location.pathname);
  if (challengeId) {
    url.searchParams.set('challenge', challengeId);
  } else if (levelId === 0) {
    url.searchParams.set('mode', 'daily');
  } else {
    url.searchParams.set('level', String(levelId));
  }
  return url.toString();
}
