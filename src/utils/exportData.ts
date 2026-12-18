import {
  GROCERY_CATEGORIES,
  MEAL_TYPES,
  SCHEMA_LIMITS,
  type CalorieLog,
  type CustomGroceryItem,
  type GroceryCategory,
  type MealSlot,
  type MealType,
  type Recipe,
} from '../types/planner';
import { createId, getMonthKey, getWeekKey } from './calendar';
import { clampCalorieGoal, sortCalorieLogs } from './calories';
import { clampServings } from './scaling';
import {
  validateCalorieLogInput,
  validateCustomGroceryInput,
  validateRecipeInput,
} from './validation';

export type ExportRange = 'all' | 'month' | 'week';

export interface AccountBackupPayload {
  dailyCalorieGoal: number;
  recipes: Recipe[];
  mealSlots: MealSlot[];
  checkedByWeek: Record<string, string[]>;
  customItems: CustomGroceryItem[];
  calorieLogs: CalorieLog[];
}

export interface ValidatedBackup {
  recipes: Recipe[];
  mealSlots: MealSlot[];
  checkedByWeek: Record<string, string[]>;
  customItems: CustomGroceryItem[];
  calorieLogs: CalorieLog[];
  dailyCalorieGoal?: number;
  skippedCount: number;
}

const FORMULA_PREFIX = /^[=+\-@\t\r]/;
const VALID_MEAL_TYPES = new Set<string>(MEAL_TYPES.map((m) => m.value));
const VALID_CATEGORIES = new Set<string>(GROCERY_CATEGORIES);

export function escapeCsvCell(value: string | number): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  let text = value;
  if (FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function filterCalorieLogsByRange(
  logs: CalorieLog[],
  range: ExportRange,
  todayStr: string,
): CalorieLog[] {
  if (range === 'all') return logs;
  if (range === 'week') {
    const targetWeek = getWeekKey(todayStr);
    return logs.filter((entry) => getWeekKey(entry.date) === targetWeek);
  }
  const targetMonth = getMonthKey(todayStr);
  return logs.filter((entry) => getMonthKey(entry.date) === targetMonth);
}

export function exportCalorieLogsToCsv(logs: CalorieLog[]): string {
  const header = ['date', 'weekKey', 'mealType', 'name', 'calories', 'portion', 'notes', 'recipeId'];
  const sorted = sortCalorieLogs(logs);
  const rows = [header.join(',')];
  for (const entry of sorted) {
    rows.push(
      [
        escapeCsvCell(entry.date),
        escapeCsvCell(entry.weekKey || getWeekKey(entry.date)),
        escapeCsvCell(entry.mealType),
        escapeCsvCell(entry.name),
        escapeCsvCell(Math.max(0, Math.round(entry.calories))),
        escapeCsvCell(entry.portion),
        escapeCsvCell(entry.notes),
        escapeCsvCell(entry.recipeId),
      ].join(','),
    );
  }
  return rows.join('\r\n');
}

export function buildAccountBackupJson(data: AccountBackupPayload): string {
  return JSON.stringify(
    {
      app: 'Nourish',
      version: 1,
      exportedAt: new Date().toISOString(),
      dailyCalorieGoal: clampCalorieGoal(data.dailyCalorieGoal),
      recipes: data.recipes.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
      mealSlots: data.mealSlots.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
      checkedByWeek: data.checkedByWeek,
      customItems: data.customItems.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
      calorieLogs: data.calorieLogs.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    },
    null,
    2,
  );
}

export function buildRecipesExportJson(recipes: Recipe[]): string {
  return JSON.stringify(
    {
      app: 'Nourish',
      version: 1,
      exportedAt: new Date().toISOString(),
      recipes: recipes.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    },
    null,
    2,
  );
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asSafeId(value: unknown, prefix: string): string {
  if (typeof value === 'string' && SCHEMA_LIMITS.ID_PATTERN.test(value)) {
    return value;
  }
  return createId(prefix);
}

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_RECIPES = 500;
const MAX_IMPORT_SLOTS = 500;
const MAX_IMPORT_EXTRAS = 500;
const MAX_IMPORT_LOGS = 2000;

export function parseAndValidateBackupJson(
  raw: string,
): { valid: true; data: ValidatedBackup } | { valid: false; error: string } {
  if (!raw || !raw.trim()) {
    return { valid: false, error: 'The selected file is empty.' };
  }
  if (raw.length > MAX_IMPORT_BYTES) {
    return { valid: false, error: 'Backup file is too large (maximum 5 MB).' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { valid: false, error: 'Could not read JSON. Please choose a valid Nourish backup file.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      error: 'Unsupported backup format. Expected a Nourish JSON object containing recipes, mealSlots, customItems, or calorieLogs.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  const hasAnySection =
    Array.isArray(obj.recipes) ||
    Array.isArray(obj.mealSlots) ||
    Array.isArray(obj.customItems) ||
    Array.isArray(obj.customGroceryItems) ||
    Array.isArray(obj.calorieLogs) ||
    (obj.checkedByWeek && typeof obj.checkedByWeek === 'object' && !Array.isArray(obj.checkedByWeek));

  if (!hasAnySection) {
    return {
      valid: false,
      error: 'No recognizable planner sections (recipes, mealSlots, customItems, calorieLogs) were found.',
    };
  }

  let skippedCount = 0;
  const recipes: Recipe[] = [];
  if (Array.isArray(obj.recipes)) {
    for (const item of obj.recipes.slice(0, MAX_IMPORT_RECIPES)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        skippedCount += 1;
        continue;
      }
      const r = item as Record<string, unknown>;
      const rawMealType = asString(r.mealType, 'dinner');
      const mealType: MealType = VALID_MEAL_TYPES.has(rawMealType)
        ? (rawMealType as MealType)
        : 'dinner';
      const rawIngredients = Array.isArray(r.ingredients) ? r.ingredients : [];
      const rawSteps = Array.isArray(r.steps) ? r.steps.map((s) => asString(s)) : [];
      const checked = validateRecipeInput({
        title: asString(r.title).slice(0, SCHEMA_LIMITS.TITLE_MAX),
        description: asString(r.description).slice(0, SCHEMA_LIMITS.DESCRIPTION_MAX),
        mealType,
        baseServings: clampServings(Number(r.baseServings ?? 2)),
        prepMinutes: Math.max(
          SCHEMA_LIMITS.MINUTES_MIN,
          Math.min(SCHEMA_LIMITS.MINUTES_MAX, Math.round(Number(r.prepMinutes ?? 0) || 0)),
        ),
        cookMinutes: Math.max(
          SCHEMA_LIMITS.MINUTES_MIN,
          Math.min(SCHEMA_LIMITS.MINUTES_MAX, Math.round(Number(r.cookMinutes ?? 0) || 0)),
        ),
        imageKey: asString(r.imageKey, 'typographic'),
        isFavorite: Boolean(r.isFavorite),
        ingredients: rawIngredients
          .slice(0, SCHEMA_LIMITS.INGREDIENT_MAX_COUNT)
          .map((ing) => {
            const row = (ing && typeof ing === 'object' ? ing : {}) as Record<string, unknown>;
            const rawCat = asString(row.category, 'Other');
            return {
              id: asSafeId(row.id, 'ing'),
              name: asString(row.name).slice(0, SCHEMA_LIMITS.INGREDIENT_NAME_MAX),
              amount:
                typeof row.amount === 'number' || typeof row.amount === 'string'
                  ? String(row.amount)
                  : '',
              unit: asString(row.unit, 'piece').slice(0, SCHEMA_LIMITS.INGREDIENT_UNIT_MAX),
              category: VALID_CATEGORIES.has(rawCat) ? (rawCat as GroceryCategory) : 'Other',
            };
          }),
        steps: rawSteps.slice(0, SCHEMA_LIMITS.STEP_MAX_COUNT),
      });
      if (checked.valid && checked.sanitized) {
        recipes.push({
          ...checked.sanitized,
          id: asSafeId(r.id, 'rec'),
        });
      } else {
        skippedCount += 1;
      }
    }
  }

  const mealSlots: MealSlot[] = [];
  if (Array.isArray(obj.mealSlots)) {
    for (const item of obj.mealSlots.slice(0, MAX_IMPORT_SLOTS)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        skippedCount += 1;
        continue;
      }
      const s = item as Record<string, unknown>;
      const date = asString(s.date).trim();
      const rawMealType = asString(s.mealType);
      const recipeId = asString(s.recipeId).trim();
      if (
        !SCHEMA_LIMITS.DATE_PATTERN.test(date) ||
        !VALID_MEAL_TYPES.has(rawMealType) ||
        !SCHEMA_LIMITS.ID_PATTERN.test(recipeId)
      ) {
        skippedCount += 1;
        continue;
      }
      mealSlots.push({
        id: asSafeId(s.id, 'slot'),
        weekKey: getWeekKey(date),
        date,
        mealType: rawMealType as MealType,
        recipeId,
        servings: clampServings(Number(s.servings ?? 2)),
      });
    }
  }

  const customItems: CustomGroceryItem[] = [];
  const rawExtras = Array.isArray(obj.customItems)
    ? obj.customItems
    : Array.isArray(obj.customGroceryItems)
      ? obj.customGroceryItems
      : [];
  for (const item of rawExtras.slice(0, MAX_IMPORT_EXTRAS)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      skippedCount += 1;
      continue;
    }
    const c = item as Record<string, unknown>;
    const weekKey = asString(c.weekKey).trim();
    const rawCat = asString(c.category, 'Other');
    const checked = validateCustomGroceryInput(asString(c.name), asString(c.quantity));
    if (!SCHEMA_LIMITS.WEEK_KEY_PATTERN.test(weekKey) || !checked.valid || !checked.name) {
      skippedCount += 1;
      continue;
    }
    customItems.push({
      id: asSafeId(c.id, 'itm'),
      weekKey,
      name: checked.name,
      quantity: checked.quantity ?? '',
      category: VALID_CATEGORIES.has(rawCat) ? (rawCat as GroceryCategory) : 'Other',
      checked: Boolean(c.checked),
    });
  }

  const checkedByWeek: Record<string, string[]> = {};
  if (obj.checkedByWeek && typeof obj.checkedByWeek === 'object' && !Array.isArray(obj.checkedByWeek)) {
    for (const [wk, val] of Object.entries(obj.checkedByWeek as Record<string, unknown>)) {
      if (!SCHEMA_LIMITS.WEEK_KEY_PATTERN.test(wk) || !Array.isArray(val)) continue;
      const keys = Array.from(
        new Set(
          val
            .filter((k): k is string => typeof k === 'string' && k.length > 0 && k.length <= 160),
        ),
      ).slice(0, SCHEMA_LIMITS.CHECKED_KEYS_MAX);
      if (keys.length > 0) {
        checkedByWeek[wk] = keys;
      }
    }
  }

  const calorieLogs: CalorieLog[] = [];
  if (Array.isArray(obj.calorieLogs)) {
    for (const item of obj.calorieLogs.slice(0, MAX_IMPORT_LOGS)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        skippedCount += 1;
        continue;
      }
      const l = item as Record<string, unknown>;
      const checked = validateCalorieLogInput({
        name: asString(l.name),
        calories: typeof l.calories === 'number' || typeof l.calories === 'string' ? l.calories : '',
        date: asString(l.date),
        mealType: asString(l.mealType),
        portion: asString(l.portion),
        notes: asString(l.notes),
        recipeId: asString(l.recipeId),
      });
      if (!checked.valid || !checked.sanitized) {
        skippedCount += 1;
        continue;
      }
      calorieLogs.push({
        id: asSafeId(l.id, 'cal'),
        weekKey: getWeekKey(checked.sanitized.date),
        date: checked.sanitized.date,
        mealType: checked.sanitized.mealType,
        name: checked.sanitized.name,
        calories: checked.sanitized.calories,
        portion: checked.sanitized.portion,
        notes: checked.sanitized.notes,
        recipeId: checked.sanitized.recipeId ?? '',
      });
    }
  }

  const dailyCalorieGoal =
    typeof obj.dailyCalorieGoal === 'number' && Number.isFinite(obj.dailyCalorieGoal)
      ? clampCalorieGoal(obj.dailyCalorieGoal)
      : undefined;

  return {
    valid: true,
    data: {
      recipes,
      mealSlots,
      checkedByWeek,
      customItems,
      calorieLogs,
      dailyCalorieGoal,
      skippedCount,
    },
  };
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
