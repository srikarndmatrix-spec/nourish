import {
  GROCERY_CATEGORIES,
  type CompiledGroceryItem,
  type CustomGroceryItem,
  type GroceryCategory,
  type GroceryCategoryGroup,
  type GrocerySource,
  type MealSlot,
  type Recipe,
} from '../types/planner';
import { formatShortDay } from './calendar';
import { formatQuantityWithUnit, scaleAmount } from './scaling';

type UnitFamily = 'mass_metric' | 'mass_imperial' | 'vol_metric' | 'vol_us' | 'exact';

interface NormalizedUnit {
  family: UnitFamily;
  baseAmount: number;
  canonicalUnit: string;
}

const UNIT_ALIASES: Record<string, string> = {
  gram: 'g',
  grams: 'g',
  g: 'g',
  kilogram: 'kg',
  kilograms: 'kg',
  kg: 'kg',
  ounce: 'oz',
  ounces: 'oz',
  oz: 'oz',
  pound: 'lb',
  pounds: 'lb',
  lbs: 'lb',
  lb: 'lb',
  milliliter: 'ml',
  milliliters: 'ml',
  ml: 'ml',
  liter: 'l',
  liters: 'l',
  litre: 'l',
  litres: 'l',
  l: 'l',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  tsp: 'tsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  tbsp: 'tbsp',
  cup: 'cup',
  cups: 'cup',
  clove: 'clove',
  cloves: 'clove',
  slice: 'slice',
  slices: 'slice',
  bunch: 'bunch',
  bunches: 'bunch',
  can: 'can',
  cans: 'can',
  sprig: 'sprig',
  sprigs: 'sprig',
  pinch: 'pinch',
  pinches: 'pinch',
  piece: 'piece',
  pieces: 'piece',
};

const IRREGULAR_SINGULARS: Record<string, string> = {
  tomatoes: 'tomato',
  potatoes: 'potato',
  berries: 'berry',
  blueberries: 'blueberry',
  blackberries: 'blackberry',
  strawberries: 'strawberry',
  cherries: 'cherry',
  leaves: 'leaf',
  halves: 'half',
  loaves: 'loaf',
  shallots: 'shallot',
  scallions: 'scallion',
  eggs: 'egg',
  lemons: 'lemon',
  limes: 'lime',
  onions: 'onion',
  carrots: 'carrot',
  cucumbers: 'cucumber',
  peppers: 'pepper',
  almonds: 'almond',
  chickpeas: 'chickpeas',
  lentils: 'lentils',
  oats: 'oats',
  olives: 'olive',
};

const PRESERVE_PLURAL = new Set([
  'oats',
  'lentils',
  'chickpeas',
  'beans',
  'peas',
  'greens',
  'noodles',
  'seeds',
  'flakes',
  'crackers',
  'herbs',
  'hummus',
  'couscous',
  'asparagus',
  'citrus',
  'molasses',
  'swiss',
  'chives',
  'capers',
]);

export function canonicalizeUnit(unit: string): string {
  const cleaned = unit.trim().toLowerCase();
  return UNIT_ALIASES[cleaned] ?? cleaned;
}

export function normalizeIngredientName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

  if (!cleaned) return '';
  if (PRESERVE_PLURAL.has(cleaned)) return cleaned;
  if (IRREGULAR_SINGULARS[cleaned]) return IRREGULAR_SINGULARS[cleaned];

  const words = cleaned.split(' ');
  const last = words[words.length - 1];
  if (PRESERVE_PLURAL.has(last)) return cleaned;
  if (IRREGULAR_SINGULARS[last]) {
    words[words.length - 1] = IRREGULAR_SINGULARS[last];
    return words.join(' ');
  }
  if (last.length > 3 && last.endsWith('es') && !last.endsWith('ses') && /(ch|sh|x|z|o)es$/.test(last)) {
    words[words.length - 1] = last.slice(0, -2);
    return words.join(' ');
  }
  if (last.length > 3 && last.endsWith('s') && !last.endsWith('ss') && !last.endsWith('us') && !last.endsWith('is')) {
    words[words.length - 1] = last.slice(0, -1);
    return words.join(' ');
  }
  return cleaned;
}

function toNormalizedUnit(amount: number, unit: string): NormalizedUnit {
  const canon = canonicalizeUnit(unit);
  switch (canon) {
    case 'g':
      return { family: 'mass_metric', baseAmount: amount, canonicalUnit: 'g' };
    case 'kg':
      return { family: 'mass_metric', baseAmount: amount * 1000, canonicalUnit: 'g' };
    case 'oz':
      return { family: 'mass_imperial', baseAmount: amount, canonicalUnit: 'oz' };
    case 'lb':
      return { family: 'mass_imperial', baseAmount: amount * 16, canonicalUnit: 'oz' };
    case 'ml':
      return { family: 'vol_metric', baseAmount: amount, canonicalUnit: 'ml' };
    case 'l':
      return { family: 'vol_metric', baseAmount: amount * 1000, canonicalUnit: 'ml' };
    case 'tsp':
      return { family: 'vol_us', baseAmount: amount, canonicalUnit: 'tsp' };
    case 'tbsp':
      return { family: 'vol_us', baseAmount: amount * 3, canonicalUnit: 'tsp' };
    case 'cup':
      return { family: 'vol_us', baseAmount: amount * 48, canonicalUnit: 'tsp' };
    default:
      return { family: 'exact', baseAmount: amount, canonicalUnit: canon };
  }
}

function fromNormalizedUnit(
  family: UnitFamily,
  baseAmount: number,
  canonicalUnit: string,
): { amount: number; unit: string } {
  switch (family) {
    case 'mass_metric':
      if (baseAmount >= 1000) {
        return { amount: baseAmount / 1000, unit: 'kg' };
      }
      return { amount: baseAmount, unit: 'g' };
    case 'mass_imperial':
      if (baseAmount >= 16) {
        return { amount: baseAmount / 16, unit: 'lb' };
      }
      return { amount: baseAmount, unit: 'oz' };
    case 'vol_metric':
      if (baseAmount >= 1000) {
        return { amount: baseAmount / 1000, unit: 'l' };
      }
      return { amount: baseAmount, unit: 'ml' };
    case 'vol_us':
      if (baseAmount >= 12) {
        return { amount: baseAmount / 48, unit: 'cup' };
      }
      if (baseAmount >= 3) {
        return { amount: baseAmount / 3, unit: 'tbsp' };
      }
      return { amount: baseAmount, unit: 'tsp' };
    default:
      return { amount: baseAmount, unit: canonicalUnit };
  }
}

function formatDisplayName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

interface Accumulator {
  key: string;
  displayName: string;
  category: GroceryCategory;
  family: UnitFamily;
  canonicalUnit: string;
  baseAmount: number;
  sources: GrocerySource[];
}

export function compileGroceryList(
  slots: MealSlot[],
  recipesById: Map<string, Recipe>,
): CompiledGroceryItem[] {
  const map = new Map<string, Accumulator>();

  const sortedSlots = [...slots].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.mealType.localeCompare(b.mealType);
  });

  for (const slot of sortedSlots) {
    const recipe = recipesById.get(slot.recipeId);
    if (!recipe) continue;

    const dayLabel = formatShortDay(slot.date);

    for (const ing of recipe.ingredients) {
      const scaled = scaleAmount(ing.amount, recipe.baseServings, slot.servings);
      if (scaled <= 0 && canonicalizeUnit(ing.unit) !== 'to taste') continue;

      const normName = normalizeIngredientName(ing.name);
      if (!normName) continue;

      const normUnit = toNormalizedUnit(scaled, ing.unit);
      const unitBucket =
        normUnit.family === 'exact' ? `exact:${normUnit.canonicalUnit}` : normUnit.family;
      const key = `${ing.category}::${normName}::${unitBucket}`;

      const source: GrocerySource = {
        recipeTitle: recipe.title,
        dayLabel,
        mealType: slot.mealType,
        servings: slot.servings,
        formattedAmount: formatQuantityWithUnit(scaled, ing.unit),
      };

      const existing = map.get(key);
      if (existing) {
        if (normUnit.canonicalUnit !== 'to taste') {
          existing.baseAmount += normUnit.baseAmount;
        }
        existing.sources.push(source);
      } else {
        map.set(key, {
          key,
          displayName: formatDisplayName(ing.name),
          category: ing.category,
          family: normUnit.family,
          canonicalUnit: normUnit.canonicalUnit,
          baseAmount: normUnit.canonicalUnit === 'to taste' ? 0 : normUnit.baseAmount,
          sources: [source],
        });
      }
    }
  }

  const compiled: CompiledGroceryItem[] = [];
  for (const acc of map.values()) {
    const converted = fromNormalizedUnit(acc.family, acc.baseAmount, acc.canonicalUnit);
    compiled.push({
      key: acc.key,
      name: acc.displayName,
      amount: converted.amount,
      unit: converted.unit,
      formattedQuantity:
        acc.canonicalUnit === 'to taste'
          ? 'to taste'
          : formatQuantityWithUnit(converted.amount, converted.unit),
      category: acc.category,
      sources: acc.sources,
    });
  }

  compiled.sort((a, b) => {
    const catDiff =
      GROCERY_CATEGORIES.indexOf(a.category) - GROCERY_CATEGORIES.indexOf(b.category);
    if (catDiff !== 0) return catDiff;
    return a.name.localeCompare(b.name);
  });

  return compiled;
}

export function groupGroceryItems(
  compiled: CompiledGroceryItem[],
  customItems: CustomGroceryItem[],
  checkedKeys: Set<string>,
  filter: 'all' | 'remaining' | 'checked',
): GroceryCategoryGroup[] {
  const groups: GroceryCategoryGroup[] = [];

  for (const category of GROCERY_CATEGORIES) {
    const catCompiled = compiled.filter((item) => {
      if (item.category !== category) return false;
      const isChecked = checkedKeys.has(item.key);
      if (filter === 'remaining') return !isChecked;
      if (filter === 'checked') return isChecked;
      return true;
    });

    const catCustom = customItems
      .filter((item) => {
        if (item.category !== category) return false;
        if (filter === 'remaining') return !item.checked;
        if (filter === 'checked') return item.checked;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    if (catCompiled.length > 0 || catCustom.length > 0) {
      groups.push({
        category,
        items: catCompiled,
        customItems: catCustom,
      });
    }
  }

  return groups;
}

export function formatGroceryListText(
  weekLabel: string,
  groups: GroceryCategoryGroup[],
  checkedKeys: Set<string>,
): string {
  const lines: string[] = [`Nourish Grocery List — ${weekLabel}`, ''];

  for (const group of groups) {
    lines.push(group.category);
    for (const item of group.items) {
      const mark = checkedKeys.has(item.key) ? '[x]' : '[ ]';
      const qty = item.formattedQuantity ? ` — ${item.formattedQuantity}` : '';
      lines.push(`  ${mark} ${item.name}${qty}`);
    }
    for (const custom of group.customItems) {
      const mark = custom.checked ? '[x]' : '[ ]';
      const qty = custom.quantity.trim() ? ` — ${custom.quantity.trim()}` : '';
      lines.push(`  ${mark} ${custom.name}${qty}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}
