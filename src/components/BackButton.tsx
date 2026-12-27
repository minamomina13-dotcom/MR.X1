import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { t } from '../i18n/translations';
import type { LanguageCode } from '../types/game';

interface BackButtonProps {
  lang: LanguageCode;
  onClick: () => void;
  variant?: 'modal' | 'hud';
  className?: string;
}

export const BackButton: React.FC<BackButtonProps> = ({
  lang,
  onClick,
  variant = 'modal',
  className = '',
}) => {
  const Icon = lang === 'ar' ? ArrowRight : ArrowLeft;
  const label = t(lang, 'back');

  if (variant === 'hud') {
    return (
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          onClick();
        }}
        className={`h-9 px-2.5 sm:h-10 sm:px-3 flex items-center justify-center gap-1.5 rounded-xl bg-slate-950/75 border border-slate-800/80 text-slate-100 hover:bg-slate-900 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${className}`}
        aria-label={label}
        title={label}
      >
        <Icon className="w-4 h-4 text-amber-400 shrink-0" />
        <span className="hidden sm:inline">{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        soundEngine.playClick();
        onClick();
      }}
      className={`h-9 px-3 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-700 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${className}`}
      aria-label={label}
      title={label}
    >
      <Icon className="w-4 h-4 text-amber-400 shrink-0" />
      <span>{label}</span>
    </button>
  );
};
