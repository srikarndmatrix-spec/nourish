import { useState } from 'react';
import { MEAL_TYPE_LABELS, getRecipeImageSrc, type MealType } from '../types/planner';

interface RecipeCoverProps {
  imageKey: string;
  title: string;
  mealType: MealType;
  className?: string;
  compact?: boolean;
}

const SURFACE_TONES = [
  {
    bg: 'bg-[#EEF1EC] dark:bg-[#1E2621]',
    fg: 'text-[#25362D] dark:text-[#D1DDD5]',
    rule: 'border-[#1F5A42]/10 dark:border-[#64C293]/15',
  },
  {
    bg: 'bg-[#E9EFEA] dark:bg-[#1B2520]',
    fg: 'text-[#1E4032] dark:text-[#C8DCD1]',
    rule: 'border-[#1F5A42]/12 dark:border-[#64C293]/20',
  },
  {
    bg: 'bg-[#EDF0EE] dark:bg-[#202623]',
    fg: 'text-[#2C3530] dark:text-[#D4DCD7]',
    rule: 'border-[#141816]/8 dark:border-white/10',
  },
  {
    bg: 'bg-[#E6ECE9] dark:bg-[#19231F]',
    fg: 'text-[#1A352A] dark:text-[#C2D8CC]',
    rule: 'border-[#1F5A42]/12 dark:border-[#64C293]/20',
  },
] as const;

function hashTitle(value: string): number {
  const normalized = value.trim().toLowerCase();
  let hash = 5381;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = ((hash << 5) + hash + normalized.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function CoverMotif({
  variant,
  stroke,
  className,
}: {
  variant: number;
  stroke: string;
  className: string;
}) {
  if (variant === 1) {
    return (
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true" className={className}>
        <path
          d="M60 18V102M18 60H102M30.3 30.3L89.7 89.7M89.7 30.3L30.3 89.7"
          stroke={stroke}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="60" cy="60" r="10" stroke={stroke} strokeWidth="2.8" />
        <circle cx="60" cy="24" r="3" fill={stroke} />
        <circle cx="60" cy="96" r="3" fill={stroke} />
        <circle cx="24" cy="60" r="3" fill={stroke} />
        <circle cx="96" cy="60" r="3" fill={stroke} />
      </svg>
    );
  }

  if (variant === 2) {
    return (
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true" className={className}>
        <path
          d="M22 60H98C98 81 81 96 60 96C39 96 22 81 22 60Z"
          stroke={stroke}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M44 102H76" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
        <path
          d="M46 44C46 38 50 35 48 28M60 44C60 36 64 33 62 24M74 44C74 38 78 35 76 28"
          stroke={stroke}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 120 120" fill="none" aria-hidden="true" className={className}>
      <path
        d="M60 100V24M60 72C42 70 30 56 32 38C50 38 60 50 60 72ZM60 58C78 56 90 42 88 24C70 24 60 36 60 58Z"
        stroke={stroke}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RecipeCover({
  imageKey,
  title,
  mealType,
  className = '',
  compact = false,
}: RecipeCoverProps) {
  const [failed, setFailed] = useState(false);
  const src = getRecipeImageSrc(imageKey);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={title}
        draggable={false}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover select-none ${className}`}
      />
    );
  }

  const hash = hashTitle(title);
  const tone = SURFACE_TONES[hash % SURFACE_TONES.length];
  const motifVariant = Math.floor(hash / 7) % 3;
  const monogram = title.trim().charAt(0).toUpperCase() || 'L';

  return (
    <div
      className={`w-full h-full ${tone.bg} ${tone.fg} flex flex-col items-center justify-center relative overflow-hidden select-none ${className}`}
      aria-label={title}
    >
      {!compact && (
        <div
          aria-hidden="true"
          className={`absolute inset-3 border ${tone.rule} rounded-sm pointer-events-none`}
        />
      )}
      <CoverMotif
        variant={motifVariant}
        stroke="currentColor"
        className={compact ? 'w-5 h-5 opacity-45' : 'w-11 h-11 opacity-25 mb-3'}
      />
      {!compact && (
        <div className="text-center px-6 relative">
          <span className="font-display text-3xl font-medium block leading-none tracking-tight mb-1.5">
            {monogram}
          </span>
          <span className="text-xs text-ink-secondary">{MEAL_TYPE_LABELS[mealType]}</span>
        </div>
      )}
    </div>
  );
}
