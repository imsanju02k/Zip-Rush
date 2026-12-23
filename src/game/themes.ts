import type { RibbonTheme } from '../types/game';

export const RIBBON_THEMES: RibbonTheme[] = [
  {
    id: 'aurora',
    name: 'Aurora',
    description: 'Signature royal blue to vivid magenta flow.',
    costCoins: 0,
    stops: ['#0A5BFF', '#4654EE', '#8542D4', '#C63AC0'],
    glow: 'rgba(133, 66, 212, 0.45)',
    dotRing: '#60A5FA',
    accentText: 'text-indigo-400',
  },
  {
    id: 'berry',
    name: 'Berry Pop',
    description: 'Punchy coral fading into hot raspberry and plum.',
    costCoins: 250,
    stops: ['#FF6B4A', '#F43F5E', '#D946EF', '#9333EA'],
    glow: 'rgba(244, 63, 94, 0.42)',
    dotRing: '#FDA4AF',
    accentText: 'text-rose-400',
  },
  {
    id: 'citrus',
    name: 'Citrus Fizz',
    description: 'Crisp emerald through lime sparkle to tangerine.',
    costCoins: 350,
    stops: ['#10B981', '#84CC16', '#FACC15', '#F97316'],
    glow: 'rgba(132, 204, 22, 0.4)',
    dotRing: '#BEF264',
    accentText: 'text-lime-400',
  },
  {
    id: 'ocean',
    name: 'Ocean Pulse',
    description: 'Deep cobalt melting into electric sky and mint.',
    costCoins: 450,
    stops: ['#1D4ED8', '#0284C7', '#06B6D4', '#2DD4BF'],
    glow: 'rgba(6, 182, 212, 0.42)',
    dotRing: '#67E8F9',
    accentText: 'text-cyan-400',
  },
  {
    id: 'sunset',
    name: 'Sunset Glow',
    description: 'Warm amber rising through vermilion into orchid.',
    costCoins: 600,
    stops: ['#F59E0B', '#F97316', '#EC4899', '#8B5CF6'],
    glow: 'rgba(236, 72, 153, 0.42)',
    dotRing: '#FDBA74',
    accentText: 'text-amber-400',
  },
  {
    id: 'mint',
    name: 'Prism Mint',
    description: 'Teal lagoon glowing into spring jade and gold.',
    costCoins: 800,
    stops: ['#0F766E', '#14B8A6', '#34D399', '#FDE047'],
    glow: 'rgba(52, 211, 153, 0.42)',
    dotRing: '#6EE7B7',
    accentText: 'text-emerald-400',
  },
];

export const AVATAR_COLORS = [
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#F43F5E',
  '#F59E0B',
  '#10B981',
  '#06B6D4',
  '#6366F1',
];

export function getThemeById(id: string): RibbonTheme {
  return RIBBON_THEMES.find((t) => t.id === id) ?? RIBBON_THEMES[0];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function interpolateThemeColor(theme: RibbonTheme, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const stops = theme.stops;
  const scaled = clamped * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const [r1, g1, b1] = hexToRgb(stops[idx]);
  const [r2, g2, b2] = hexToRgb(stops[idx + 1]);
  const r = Math.round(r1 + (r2 - r1) * localT);
  const g = Math.round(g1 + (g2 - g1) * localT);
  const b = Math.round(b1 + (b2 - b1) * localT);
  return `rgb(${r}, ${g}, ${b})`;
}
