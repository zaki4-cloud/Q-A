import { ThemeId } from '../types';

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  description: string;
  gradientClass: string;
  patternSvgUrl: string;
  glowColorA: string;
  glowColorB: string;
  cardBgClass: string;
  headerBgClass: string;
  accentBadgeClass: string;
  bpm: number;
  scaleFreqs: number[];
  bassFreqs: number[];
}

const makePatternDataUri = (svgContent: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(svgContent)}")`;

export const THEMES: Record<ThemeId, ThemeConfig> = {
  middle_east: {
    id: 'middle_east',
    name: 'מסע במזרח התיכון',
    description: 'חולות זהב, פנסים מנצנצים ואווירת אגדות קסומה',
    gradientClass: 'bg-gradient-to-br from-[#2b1055] via-[#753a88] to-[#c97b36]',
    patternSvgUrl: makePatternDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80">
        <g fill="none" stroke="#fde68a" stroke-opacity="0.14" stroke-width="1.2">
          <polygon points="40,5 50,30 75,40 50,50 40,75 30,50 5,40 30,30"/>
          <circle cx="40" cy="40" r="14"/>
          <circle cx="0" cy="0" r="8"/><circle cx="80" cy="0" r="8"/>
          <circle cx="0" cy="80" r="8"/><circle cx="80" cy="80" r="8"/>
        </g>
      </svg>`
    ),
    glowColorA: 'rgba(251, 191, 36, 0.28)',
    glowColorB: 'rgba(244, 114, 182, 0.22)',
    cardBgClass: 'bg-white/95 text-slate-900 border-amber-300/80 shadow-2xl',
    headerBgClass: 'bg-slate-950/55 border-amber-400/30 text-amber-50',
    accentBadgeClass: 'bg-amber-400 text-slate-950',
    bpm: 112,
    scaleFreqs: [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 554.37, 587.33],
    bassFreqs: [146.83, 146.83, 196.0, 155.56],
  },
  cyber: {
    id: 'cyber',
    name: 'פיענוח קודי צופן בסייבר',
    description: 'מטריקס ניאון, מעגלים דיגיטליים ואנרגיית הייטק',
    gradientClass: 'bg-gradient-to-br from-[#020617] via-[#0f172a] to-[#064e3b]',
    patternSvgUrl: makePatternDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
        <g fill="none" stroke="#34d399" stroke-opacity="0.16" stroke-width="1">
          <path d="M0 16 H20 L28 24 H64 M16 0 V28 L24 36 V64"/>
          <circle cx="28" cy="24" r="3" fill="#34d399" fill-opacity="0.2"/>
          <rect x="44" y="40" width="8" height="8" rx="1"/>
        </g>
      </svg>`
    ),
    glowColorA: 'rgba(16, 185, 129, 0.26)',
    glowColorB: 'rgba(34, 211, 238, 0.24)',
    cardBgClass: 'bg-slate-900/95 text-slate-50 border-emerald-400/50 shadow-[0_0_30px_rgba(16,185,129,0.2)]',
    headerBgClass: 'bg-black/65 border-emerald-400/30 text-emerald-100',
    accentBadgeClass: 'bg-emerald-400 text-slate-950',
    bpm: 124,
    scaleFreqs: [261.63, 311.13, 349.23, 392.0, 466.16, 523.25, 622.25],
    bassFreqs: [130.81, 155.56, 174.61, 196.0],
  },
  detective: {
    id: 'detective',
    name: 'אתגר בלשי',
    description: 'רמזים מסתוריים, זכוכית מגדלת ואווירת חקירה לילית',
    gradientClass: 'bg-gradient-to-br from-[#18181b] via-[#27272a] to-[#451a03]',
    patternSvgUrl: makePatternDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">
        <g fill="none" stroke="#fbbf24" stroke-opacity="0.11" stroke-width="1.2">
          <circle cx="24" cy="24" r="10"/>
          <line x1="31" y1="31" x2="40" y2="40"/>
          <path d="M52 14 C58 14, 62 18, 62 24 M54 18 C58 18, 58 22, 58 24"/>
          <rect x="10" y="50" width="14" height="10" rx="2"/>
        </g>
      </svg>`
    ),
    glowColorA: 'rgba(245, 158, 11, 0.22)',
    glowColorB: 'rgba(148, 163, 184, 0.16)',
    cardBgClass: 'bg-stone-50/95 text-stone-900 border-amber-500/70 shadow-2xl',
    headerBgClass: 'bg-zinc-950/75 border-amber-500/30 text-amber-100',
    accentBadgeClass: 'bg-amber-500 text-zinc-950',
    bpm: 104,
    scaleFreqs: [220.0, 246.94, 261.63, 293.66, 329.63, 369.99, 392.0, 440.0],
    bassFreqs: [110.0, 146.83, 130.81, 164.81],
  },
  classic: {
    id: 'classic',
    name: 'קלאסי צבעוני',
    description: 'חגיגה של צבעים, קצב מהיר ואנרגיית תחרות שמחה',
    gradientClass: 'bg-gradient-to-br from-[#312e81] via-[#6d28d9] to-[#db2777]',
    patternSvgUrl: makePatternDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="70" height="70" viewBox="0 0 70 70">
        <g fill="#ffffff" fill-opacity="0.09">
          <circle cx="15" cy="15" r="5"/>
          <polygon points="50,10 58,24 42,24"/>
          <rect x="14" y="45" width="10" height="10" rx="2" transform="rotate(20 19 50)"/>
          <circle cx="54" cy="52" r="4"/>
        </g>
      </svg>`
    ),
    glowColorA: 'rgba(244, 114, 182, 0.3)',
    glowColorB: 'rgba(56, 189, 248, 0.25)',
    cardBgClass: 'bg-white/95 text-slate-900 border-white/60 shadow-2xl',
    headerBgClass: 'bg-indigo-950/60 border-white/20 text-white',
    accentBadgeClass: 'bg-yellow-400 text-slate-950',
    bpm: 120,
    scaleFreqs: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
    bassFreqs: [130.81, 110.0, 87.31, 98.0],
  },
};

export const KAHOOT_OPTION_COLORS = [
  { bg: 'bg-rose-600 hover:bg-rose-500 border-rose-800', text: 'text-white', shape: '▲' },
  { bg: 'bg-blue-600 hover:bg-blue-500 border-blue-800', text: 'text-white', shape: '◆' },
  { bg: 'bg-amber-500 hover:bg-amber-400 border-amber-700', text: 'text-slate-950', shape: '●' },
  { bg: 'bg-emerald-600 hover:bg-emerald-500 border-emerald-800', text: 'text-white', shape: '■' },
  { bg: 'bg-purple-600 hover:bg-purple-500 border-purple-800', text: 'text-white', shape: '★' },
];
