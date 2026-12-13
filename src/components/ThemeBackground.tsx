import React from 'react';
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
