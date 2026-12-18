import type { Ingredient } from '../types/planner';
import { SCHEMA_LIMITS } from '../types/planner';

const UNICODE_FRACTIONS: Array<{ value: number; glyph: string }> = [
  { value: 1 / 8, glyph: '⅛' },
  { value: 1 / 4, glyph: '¼' },
  { value: 1 / 3, glyph: '⅓' },
  { value: 3 / 8, glyph: '⅜' },
  { value: 1 / 2, glyph: '½' },
  { value: 5 / 8, glyph: '⅝' },
  { value: 2 / 3, glyph: '⅔' },
  { value: 3 / 4, glyph: '¾' },
  { value: 7 / 8, glyph: '⅞' },
];

const DECIMAL_UNITS = new Set(['g', 'kg', 'ml', 'l', 'oz', 'lb']);

export function clampServings(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(
    SCHEMA_LIMITS.SERVINGS_MAX,
    Math.max(SCHEMA_LIMITS.SERVINGS_MIN, Math.round(value)),
  );
}

export function scaleAmount(
  amount: number,
  baseServings: number,
  targetServings: number,
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const safeBase = baseServings > 0 ? baseServings : 1;
  const safeTarget = targetServings > 0 ? targetServings : 1;
  return (amount * safeTarget) / safeBase;
}

export function formatAmountNumber(amount: number, unit: string): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  const normalizedUnit = unit.trim().toLowerCase();

  if (normalizedUnit === 'to taste') {
    return '';
  }

  if (DECIMAL_UNITS.has(normalizedUnit)) {
    if (normalizedUnit === 'g' || normalizedUnit === 'ml') {
      if (amount >= 10) return String(Math.round(amount));
      return stripTrailingZeros(amount.toFixed(1));
    }
    return stripTrailingZeros(amount.toFixed(2));
  }

  // Kitchen-friendly fraction formatting for cups, tbsp, tsp, countable items
  const whole = Math.floor(amount + 1e-6);
  const remainder = amount - whole;

  if (remainder < 0.05) {
    return String(whole);
  }

  if (remainder > 0.94) {
    return String(whole + 1);
  }

  let bestGlyph: string | null = null;
  let bestDiff = 0.045;
  for (const frac of UNICODE_FRACTIONS) {
    const diff = Math.abs(remainder - frac.value);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestGlyph = frac.glyph;
    }
  }
  if (bestGlyph) {
    return whole > 0 ? `${whole} ${bestGlyph}` : bestGlyph;
  }

  return stripTrailingZeros(amount.toFixed(2));
}

function stripTrailingZeros(formatted: string): string {
  return formatted.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
}

export function pluralizeUnit(unit: string, amount: number): string {
  const clean = unit.trim();
  const lower = clean.toLowerCase();
  if (!clean || lower === 'to taste') return clean;
  if (amount <= 1.02) return clean;

  const pluralMap: Record<string, string> = {
    cup: 'cups',
    clove: 'cloves',
    slice: 'slices',
    bunch: 'bunches',
    can: 'cans',
    sprig: 'sprigs',
    pinch: 'pinches',
    piece: 'pieces',
  };

  return pluralMap[lower] ?? clean;
}

export function formatQuantityWithUnit(amount: number, unit: string): string {
  const cleanUnit = unit.trim();
  if (cleanUnit.toLowerCase() === 'to taste') {
    return 'to taste';
  }
  const numStr = formatAmountNumber(amount, cleanUnit);
  const unitStr = pluralizeUnit(cleanUnit, amount);
  return unitStr ? `${numStr} ${unitStr}` : numStr;
}

export function parseAmountInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return Number.NaN;

  // Support mixed numbers like "1 1/2"
  const mixedMatch = trimmed.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixedMatch) {
    const whole = Number(mixedMatch[1]);
    const num = Number(mixedMatch[2]);
    const den = Number(mixedMatch[3]);
    if (den === 0) return Number.NaN;
    return whole + num / den;
  }

  // Support simple fractions like "3/4"
  const fracMatch = trimmed.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (den === 0) return Number.NaN;
    return num / den;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export interface ScaledIngredient extends Ingredient {
  scaledAmount: number;
  formattedQuantity: string;
}

export function scaleIngredients(
  ingredients: Ingredient[],
  baseServings: number,
  targetServings: number,
): ScaledIngredient[] {
  return ingredients.map((item) => {
    const scaled = scaleAmount(item.amount, baseServings, targetServings);
    return {
      ...item,
      scaledAmount: scaled,
      formattedQuantity: formatQuantityWithUnit(scaled, item.unit),
    };
  });
}
