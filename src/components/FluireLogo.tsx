import React from 'react';
import defaultFluireLogo from '../assets/fluire-logo.png';

export interface FluireLogoProps {
  customLogoDataUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  subtitle?: string;
}

const SIZE_CONFIG = {
  sm: {
    box: 'h-11 w-11',
    title: 'text-xl',
    subtitle: 'text-[9px]',
  },
  md: {
    box: 'h-14 w-14',
    title: 'text-2xl',
    subtitle: 'text-[10px]',
  },
  lg: {
    box: 'h-24 w-24',
    title: 'text-[34px]',
    subtitle: 'text-[11px]',
  },
} as const;

export const FluireLogo: React.FC<FluireLogoProps> = ({
  customLogoDataUrl = null,
  size = 'md',
  showSubtitle = true,
  subtitle = 'PAPELARIA PERSONALIZADA',
}) => {
  const cfg = SIZE_CONFIG[size];
  const logoSrc = customLogoDataUrl ?? defaultFluireLogo;

  return (
    <div className="inline-flex items-center gap-3">
      <img
        src={logoSrc}
        alt="Logo Fluire"
        className={`${cfg.box} shrink-0 object-contain`}
      />

      <div className="leading-none">
        <span
          className={`font-display block font-bold tracking-tight text-[#3a2e2b] ${cfg.title}`}
        >
          Fluire<span className="text-[#b86b77]">Store</span>
        </span>
        {showSubtitle && (
          <span
            className={`mt-1 block font-semibold tracking-[0.18em] text-[#7e9a8b] ${cfg.subtitle}`}
          >
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
};
