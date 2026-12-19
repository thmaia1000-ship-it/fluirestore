import React from 'react';

export interface FluireLogoProps {
  customLogoDataUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  subtitle?: string;
}

const SIZE_CONFIG = {
  sm: {
    box: 'h-10 w-10',
    imgMax: 'max-h-10 max-w-10',
    title: 'text-xl',
    subtitle: 'text-[9px]',
  },
  md: {
    box: 'h-12 w-12',
    imgMax: 'max-h-12 max-w-12',
    title: 'text-2xl',
    subtitle: 'text-[10px]',
  },
  lg: {
    box: 'h-16 w-16',
    imgMax: 'max-h-16 max-w-16',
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

  return (
    <div className="inline-flex items-center gap-3">
      {customLogoDataUrl ? (
        <div
          className={`flex ${cfg.box} shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#eed8d4] bg-white p-1 shadow-2xs`}
        >
          <img
            src={customLogoDataUrl}
            alt="Logo FluireStore"
            className={`${cfg.imgMax} h-full w-full object-contain`}
          />
        </div>
      ) : (
        <svg
          viewBox="0 0 64 64"
          className={`${cfg.box} shrink-0`}
          aria-hidden="true"
        >
          <rect
            x="2"
            y="2"
            width="60"
            height="60"
            rx="18"
            fill="#fbf0ee"
            stroke="#e8cfc9"
            strokeWidth="2"
          />
          <circle
            cx="32"
            cy="32"
            r="22"
            fill="none"
            stroke="#b86b77"
            strokeWidth="1.2"
            strokeDasharray="2 2.5"
          />
          {/* Subtle botanical accent */}
          <path
            d="M44 17c3.5.5 6 3 5.5 6.5-3.5-.5-6-3-5.5-6.5Z"
            fill="#7e9a8b"
            opacity="0.85"
          />
          <path
            d="M14 45c2.8-1 5.5.2 6.5 3-2.8 1-5.5-.2-6.5-3Z"
            fill="#7e9a8b"
            opacity="0.7"
          />
          <text
            x="32"
            y="41"
            textAnchor="middle"
            fill="#b86b77"
            style={{
              fontFamily: "'Cormorant Garamond', Georgia, serif",
              fontSize: '30px',
              fontWeight: 700,
            }}
          >
            F
          </text>
        </svg>
      )}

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
