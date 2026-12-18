import {
  GROCERY_CATEGORIES,
  MEAL_TYPES,
  RECIPE_IMAGES,
  SCHEMA_LIMITS,
  type CalorieLogInput,
  type GroceryCategory,
  type Ingredient,
  type MealType,
  type Recipe,
  type RecipeFormInput,
  type ValidationErrors,
} from '../types/planner';
import { createId } from './calendar';
import { parseAmountInput } from './scaling';

export function validateRecipeInput(input: RecipeFormInput): {
  valid: boolean;
  errors: ValidationErrors;
  sanitized?: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>;
} {
  const errors: ValidationErrors = {};
  const title = input.title.trim();
  const description = input.description.trim();

  if (!title) {
    errors.title = 'Enter a recipe title.';
  } else if (title.length > SCHEMA_LIMITS.TITLE_MAX) {
    errors.title = `Title must be ${SCHEMA_LIMITS.TITLE_MAX} characters or fewer.`;
  }

  if (description.length > SCHEMA_LIMITS.DESCRIPTION_MAX) {
    errors.description = `Description must be ${SCHEMA_LIMITS.DESCRIPTION_MAX} characters or fewer.`;
  }

  if (
    !Number.isInteger(input.baseServings) ||
    input.baseServings < SCHEMA_LIMITS.SERVINGS_MIN ||
    input.baseServings > SCHEMA_LIMITS.SERVINGS_MAX
  ) {
    errors.baseServings = `Servings must be a whole number between ${SCHEMA_LIMITS.SERVINGS_MIN} and ${SCHEMA_LIMITS.SERVINGS_MAX}.`;
  }

  if (
    !Number.isInteger(input.prepMinutes) ||
    input.prepMinutes < SCHEMA_LIMITS.MINUTES_MIN ||
    input.prepMinutes > SCHEMA_LIMITS.MINUTES_MAX
  ) {
    errors.prepMinutes = `Prep time must be between ${SCHEMA_LIMITS.MINUTES_MIN} and ${SCHEMA_LIMITS.MINUTES_MAX} minutes.`;
  }

  if (
    !Number.isInteger(input.cookMinutes) ||
    input.cookMinutes < SCHEMA_LIMITS.MINUTES_MIN ||
    input.cookMinutes > SCHEMA_LIMITS.MINUTES_MAX
  ) {
    errors.cookMinutes = `Cook time must be between ${SCHEMA_LIMITS.MINUTES_MIN} and ${SCHEMA_LIMITS.MINUTES_MAX} minutes.`;
  }

  const ingredientRows: Record<string, string> = {};
  const sanitizedIngredients: Ingredient[] = [];

  for (const row of input.ingredients) {
    const name = row.name.trim();
    const unit = row.unit.trim().slice(0, SCHEMA_LIMITS.INGREDIENT_UNIT_MAX);
    const amountRaw = row.amount.trim();

    if (!name && !amountRaw) {
      continue; // ignore completely blank trailing rows
    }

    if (!name) {
      ingredientRows[row.id] = 'Enter an ingredient name.';
      continue;
    }

    if (name.length > SCHEMA_LIMITS.INGREDIENT_NAME_MAX) {
      ingredientRows[row.id] = `Name must be ${SCHEMA_LIMITS.INGREDIENT_NAME_MAX} characters or fewer.`;
      continue;
    }

    const isToTaste = unit.toLowerCase() === 'to taste';
    const parsedAmount = isToTaste && !amountRaw ? 1 : parseAmountInput(amountRaw);
    if (
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= 0 ||
      parsedAmount > SCHEMA_LIMITS.INGREDIENT_MAX_AMOUNT
    ) {
      ingredientRows[row.id] = 'Enter a valid amount (e.g. 2, 1.5, or 3/4).';
      continue;
    }

    const category: GroceryCategory = GROCERY_CATEGORIES.includes(row.category)
      ? row.category
      : 'Other';

    const safeId = SCHEMA_LIMITS.ID_PATTERN.test(row.id) ? row.id : createId('ing');

    sanitizedIngredients.push({
      id: safeId,
      name,
      amount: Math.round(parsedAmount * 1000) / 1000,
      unit: unit || 'piece',
      category,
    });
  }

  if (Object.keys(ingredientRows).length > 0) {
    errors.ingredientRows = ingredientRows;
  }

  if (sanitizedIngredients.length === 0) {
    errors.ingredients = 'Add at least one ingredient with an amount and name.';
  } else if (sanitizedIngredients.length > SCHEMA_LIMITS.INGREDIENT_MAX_COUNT) {
    errors.ingredients = `A recipe can contain up to ${SCHEMA_LIMITS.INGREDIENT_MAX_COUNT} ingredients.`;
  }

  const sanitizedSteps = input.steps
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (sanitizedSteps.length === 0) {
    errors.steps = 'Add at least one preparation step.';
  } else if (sanitizedSteps.length > SCHEMA_LIMITS.STEP_MAX_COUNT) {
    errors.steps = `A recipe can contain up to ${SCHEMA_LIMITS.STEP_MAX_COUNT} steps.`;
  } else if (sanitizedSteps.some((s) => s.length > SCHEMA_LIMITS.STEP_MAX_LENGTH)) {
    errors.steps = `Each step must be ${SCHEMA_LIMITS.STEP_MAX_LENGTH} characters or fewer.`;
  }

  const validImageKey = RECIPE_IMAGES.some((img) => img.key === input.imageKey)
    ? input.imageKey
    : 'typographic';

  const valid = Object.keys(errors).length === 0;
  if (!valid) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      title,
      description,
      mealType: input.mealType,
      baseServings: input.baseServings,
      prepMinutes: input.prepMinutes,
      cookMinutes: input.cookMinutes,
      imageKey: validImageKey,
      isFavorite: Boolean(input.isFavorite),
      ingredients: sanitizedIngredients,
      steps: sanitizedSteps,
    },
  };
}

export function validateCustomGroceryInput(
  name: string,
  quantity: string,
): { valid: boolean; error?: string; name?: string; quantity?: string } {
  const cleanName = name.trim();
  const cleanQty = quantity.trim();

  if (!cleanName) {
    return { valid: false, error: 'Enter an item name.' };
  }
  if (cleanName.length > SCHEMA_LIMITS.INGREDIENT_NAME_MAX) {
    return {
      valid: false,
      error: `Item name must be ${SCHEMA_LIMITS.INGREDIENT_NAME_MAX} characters or fewer.`,
    };
  }
  if (cleanQty.length > SCHEMA_LIMITS.CUSTOM_QTY_MAX) {
    return {
      valid: false,
      error: `Quantity must be ${SCHEMA_LIMITS.CUSTOM_QTY_MAX} characters or fewer.`,
    };
  }

  return { valid: true, name: cleanName, quantity: cleanQty };
}

export interface CalorieLogValidationErrors {
  name?: string;
  calories?: string;
  date?: string;
  mealType?: string;
  portion?: string;
  notes?: string;
}

const VALID_MEAL_TYPE_SET = new Set<string>(MEAL_TYPES.map((m) => m.value));

export function validateCalorieLogInput(input: {
  name: string;
  calories: string | number;
  date: string;
  mealType: string;
  portion: string;
  notes: string;
  recipeId?: string;
}): {
  valid: boolean;
  errors: CalorieLogValidationErrors;
  sanitized?: CalorieLogInput;
} {
  const errors: CalorieLogValidationErrors = {};
  const cleanName = input.name.trim();
  const cleanPortion = input.portion.trim();
  const cleanNotes = input.notes.trim();
  const cleanDate = input.date.trim();
  const cleanRecipeId = (input.recipeId ?? '').trim();

  if (!cleanName) {
    errors.name = 'Enter what you ate or drank.';
  } else if (cleanName.length > SCHEMA_LIMITS.CALORIE_NAME_MAX) {
    errors.name = `Food name must be ${SCHEMA_LIMITS.CALORIE_NAME_MAX} characters or fewer.`;
  }

  const rawCal =
    typeof input.calories === 'number'
      ? input.calories
      : input.calories.trim() === ''
        ? Number.NaN
        : Number(input.calories.trim());
  const roundedCal = Number.isFinite(rawCal) ? Math.round(rawCal) : Number.NaN;
  if (
    !Number.isFinite(roundedCal) ||
    roundedCal < SCHEMA_LIMITS.CALORIES_MIN ||
    roundedCal > SCHEMA_LIMITS.CALORIES_MAX
  ) {
    errors.calories = `Enter calories between ${SCHEMA_LIMITS.CALORIES_MIN} and ${SCHEMA_LIMITS.CALORIES_MAX.toLocaleString()}.`;
  }

  if (!SCHEMA_LIMITS.DATE_PATTERN.test(cleanDate)) {
    errors.date = 'Choose a valid date.';
  }

  if (!VALID_MEAL_TYPE_SET.has(input.mealType)) {
    errors.mealType = 'Select a meal type.';
  }

  if (cleanPortion.length > SCHEMA_LIMITS.CALORIE_PORTION_MAX) {
    errors.portion = `Portion must be ${SCHEMA_LIMITS.CALORIE_PORTION_MAX} characters or fewer.`;
  }

  if (cleanNotes.length > SCHEMA_LIMITS.CALORIE_NOTES_MAX) {
    errors.notes = `Notes must be ${SCHEMA_LIMITS.CALORIE_NOTES_MAX} characters or fewer.`;
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      name: cleanName,
      calories: roundedCal,
      date: cleanDate,
      mealType: input.mealType as MealType,
      portion: cleanPortion,
      notes: cleanNotes,
      recipeId: SCHEMA_LIMITS.ID_PATTERN.test(cleanRecipeId) ? cleanRecipeId : '',
    },
  };
}

export function validateDailyCalorieGoal(raw: string | number): {
  valid: boolean;
  value?: number;
  error?: string;
} {
  const parsed =
    typeof raw === 'number'
      ? raw
      : raw.trim() === ''
        ? Number.NaN
        : Number(raw.trim());
  const rounded = Number.isFinite(parsed) ? Math.round(parsed) : Number.NaN;
  if (
    !Number.isFinite(rounded) ||
    rounded < SCHEMA_LIMITS.CALORIE_GOAL_MIN ||
    rounded > SCHEMA_LIMITS.CALORIE_GOAL_MAX
  ) {
    return {
      valid: false,
      error: `Enter a daily goal between ${SCHEMA_LIMITS.CALORIE_GOAL_MIN.toLocaleString()} and ${SCHEMA_LIMITS.CALORIE_GOAL_MAX.toLocaleString()} kcal.`,
    };
  }
  return { valid: true, value: rounded };
}
