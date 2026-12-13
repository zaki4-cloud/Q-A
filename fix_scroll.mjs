import fs from 'node:fs';

// 1. תיקון index.css - מעבר ל-overflow-x: clip שלא חוסם גלילה אנכית
const newCss = `@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  html,
  body {
    font-family: 'Assistant', 'Noto Naskh Arabic', 'Amiri', sans-serif;
    overscroll-behavior-y: none;
    max-width: 100%;
    min-height: 100%;
    height: auto;
    overflow-x: clip;
    overflow-y: auto;
  }
}

.tashkeel-safe {
  font-family: 'Noto Naskh Arabic', 'Amiri', 'Assistant', serif;
  line-height: 1.95 !important;
  padding-top: 0.15em;
  padding-bottom: 0.15em;
  overflow: visible !important;
  overflow-wrap: anywhere;
  word-break: break-word;
}

@keyframes animal-bounce {
  0%, 100% { transform: translateY(0) scale(1, 1); }
  45% { transform: translateY(-9px) scale(0.96, 1.05); }
  55% { transform: translateY(-9px) scale(0.96, 1.05); }
  85% { transform: translateY(1px) scale(1.04, 0.96); }
}
@keyframes animal-wiggle {
  0%, 100% { transform: rotate(0deg) scale(1); }
  25% { transform: rotate(-7deg) scale(1.03); }
  75% { transform: rotate(7deg) scale(1.03); }
}
@keyframes animal-hop {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  30% { transform: translateY(-11px) rotate(-4deg); }
  60% { transform: translateY(-3px) rotate(3deg); }
}
@keyframes animal-float {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-7px); }
}
@keyframes animal-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.08); }
}
@keyframes animal-sway {
  0%, 100% { transform: translateX(0) rotate(0deg); }
  25% { transform: translateX(-4px) rotate(-4deg); }
  75% { transform: translateX(4px) rotate(4deg); }
}
@keyframes animal-flap {
  0%, 100% { transform: translateY(0) scaleX(1); }
  50% { transform: translateY(-6px) scaleX(1.06); }
}
@keyframes animal-bob {
  0%, 100% { transform: translateY(0) scaleY(1); }
  50% { transform: translateY(3px) scaleY(0.93); }
}
@keyframes animal-blink {
  0%, 92%, 100% { transform: scaleY(1); }
  96% { transform: scaleY(0.1); }
}
@keyframes float-particle {
  0%, 100% { transform: translateY(0) translateX(0) scale(1); opacity: 0.35; }
  50% { transform: translateY(-22px) translateX(10px) scale(1.15); opacity: 0.7; }
}
@keyframes pop-score {
  0% { opacity: 0; transform: translateY(12px) scale(0.7); }
  30% { opacity: 1; transform: translateY(-8px) scale(1.15); }
  100% { opacity: 0; transform: translateY(-38px) scale(1); }
}
@keyframes level-up-burst {
  0% { opacity: 0; transform: scale(0.55) translateY(20px); }
  45% { opacity: 1; transform: scale(1.07) translateY(-4px); }
  100% { opacity: 1; transform: scale(1) translateY(0); }
}

.anim-bounce { animation: animal-bounce var(--anim-dur, 1.8s) ease-in-out infinite; }
.anim-wiggle { animation: animal-wiggle var(--anim-dur, 2s) ease-in-out infinite; }
.anim-hop { animation: animal-hop var(--anim-dur, 1.6s) ease-in-out infinite; }
.anim-float { animation: animal-float var(--anim-dur, 2.4s) ease-in-out infinite; }
.anim-pulse { animation: animal-pulse var(--anim-dur, 1.9s) ease-in-out infinite; }
.anim-sway { animation: animal-sway var(--anim-dur, 2.2s) ease-in-out infinite; }
.anim-flap { animation: animal-flap var(--anim-dur, 1.4s) ease-in-out infinite; }
.anim-bob { animation: animal-bob var(--anim-dur, 1.7s) ease-in-out infinite; }
.anim-blink { transform-box: fill-box; transform-origin: center; animation: animal-blink 3.6s ease-in-out infinite; }
.anim-particle { animation: float-particle 6s ease-in-out infinite; }
.anim-pop-score { animation: pop-score 1.3s ease-out forwards; }
.anim-level-up { animation: level-up-burst 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards; }

.mobile-fit-screen {
  height: 100dvh;
  max-height: 100dvh;
  overflow: hidden;
}
`;
fs.writeFileSync('src/index.css', newCss, 'utf8');

// 2. תיקון ThemeBackground.tsx
const newThemeBg = `import React from 'react';
import { THEMES } from '../data/themes';
import { ThemeId } from '../types';

interface ThemeBackgroundProps {
  themeId: ThemeId;
  children: React.ReactNode;
  className?: string;
}

export const ThemeBackground: React.FC<ThemeBackgroundProps> = ({
  themeId,
  children,
  className = '',
}) => {
  const theme = THEMES[themeId] || THEMES.classic;

  return (
    <div className={'relative min-h-[100dvh] w-full overflow-x-clip flex flex-col ' + theme.gradientClass}>
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-90"
        style={{ backgroundImage: theme.patternSvgUrl, backgroundRepeat: 'repeat' }}
      />
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="absolute -top-24 -right-24 w-96 h-96 rounded-full blur-3xl anim-particle"
          style={{ background: theme.glowColorA }}
        />
        <div
          className="absolute -bottom-24 -left-24 w-[28rem] h-[28rem] rounded-full blur-3xl anim-particle"
          style={{ background: theme.glowColorB, animationDelay: '2.5s' }}
        />
        <div
          className="absolute top-1/3 left-1/4 w-48 h-48 rounded-full blur-2xl anim-particle opacity-40"
          style={{ background: theme.glowColorA, animationDelay: '4s' }}
        />
      </div>
      <div className={'relative z-10 w-full flex-1 ' + className}>{children}</div>
    </div>
  );
};
`;
fs.writeFileSync('src/components/ThemeBackground.tsx', newThemeBg, 'utf8');

// 3. תיקון TeacherDashboard.tsx
let td = fs.readFileSync('src/components/TeacherDashboard.tsx', 'utf8');
td = td
  .replaceAll('overflow-x-hidden', 'overflow-x-clip')
  .replace('className="flex items-center justify-center p-4"', 'className="flex flex-col items-center p-4"')
  .replace('className="w-full max-w-md bg-white/95 rounded-3xl', 'className="my-auto w-full max-w-md bg-white/95 rounded-3xl');
fs.writeFileSync('src/components/TeacherDashboard.tsx', td, 'utf8');

// 4. תיקון StudentPortal.tsx (גלילה תקינה במסך הכניסה)
let sp = fs.readFileSync('src/components/StudentPortal.tsx', 'utf8');
sp = sp
  .replace('className="flex items-center justify-center p-3 sm:p-6"', 'className="flex flex-col items-center p-3 sm:p-6"')
  .replace('className="w-full max-w-2xl bg-white/95', 'className="my-auto w-full max-w-2xl bg-white/95');
fs.writeFileSync('src/components/StudentPortal.tsx', sp, 'utf8');

// 5. תיקון App.tsx (גלילה תקינה במסך הפתיחה הראשי)
let app = fs.readFileSync('src/App.tsx', 'utf8');
app = app
  .replace('className="flex items-center justify-center p-4"', 'className="flex flex-col items-center p-4"')
  .replace('className="w-full max-w-3xl bg-white/95', 'className="my-auto w-full max-w-3xl bg-white/95');
fs.writeFileSync('src/App.tsx', app, 'utf8');

console.log('Scroll fixed in all screens!');