import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  addDays,
  addMonths,
  formatMonthYear,
  formatWeekRange,
  getDaysInMonth,
  getMonthDays,
  getMonthKey,
  getMonthStart,
  getWeekDays,
  getWeekKey,
  getWeekStart,
} from './calendar';
import {
  compileGroceryList,
  formatGroceryListText,
  groupGroceryItems,
  normalizeIngredientName,
} from './grocery';
import {
  clampServings,
  formatQuantityWithUnit,
  parseAmountInput,
  scaleAmount,
} from './scaling';
import {
  clampCalorieGoal,
  estimateRecipeCaloriesPerServing,
  formatCaloriesReportText,
  getCalorieStatus,
  summarizeDayCalories,
  summarizeMonthCalories,
  summarizeWeekCalories,
} from './calories';
import {
  validateCalorieLogInput,
  validateCustomGroceryInput,
  validateDailyCalorieGoal,
  validateRecipeInput,
} from './validation';
import {
  RAW_SAMPLES,
  SAMPLE_RECIPES_ADDED_BY_VERSION,
  SEED_RECIPES,
  buildSeedCalorieLogs,
  buildSeedCustomItems,
  buildSeedMealSlots,
} from '../data/seedRecipes';
import {
  CURATED_IMAGE_KEYS,
  GROCERY_CATEGORIES,
  IMPORTED_IMAGE_RECORDS,
  MEAL_TYPES,
  RECIPE_IMAGES,
  SCHEMA_LIMITS,
  type CalorieLog,
  type MealSlot,
  type Recipe,
} from '../types/planner';

test('scaleAmount and formatQuantityWithUnit scale accurately with kitchen fractions', () => {
  assert.equal(scaleAmount(200, 2, 4), 400);
  assert.equal(scaleAmount(1.5, 2, 1), 0.75);
  assert.equal(formatQuantityWithUnit(400, 'g'), '400 g');
  assert.equal(formatQuantityWithUnit(0.75, 'tbsp'), '¾ tbsp');
  assert.equal(formatQuantityWithUnit(1.25, 'cup'), '1 ¼ cups');
  assert.equal(formatQuantityWithUnit(1, 'clove'), '1 clove');
  assert.equal(formatQuantityWithUnit(3, 'clove'), '3 cloves');
  assert.equal(formatQuantityWithUnit(1, 'to taste'), 'to taste');
});

test('parseAmountInput handles integers, decimals, fractions, and mixed numbers', () => {
  assert.equal(parseAmountInput('2'), 2);
  assert.equal(parseAmountInput('1.5'), 1.5);
  assert.equal(parseAmountInput('3/4'), 0.75);
  assert.equal(parseAmountInput('1 1/2'), 1.5);
  assert.ok(Number.isNaN(parseAmountInput('1/0')));
  assert.ok(Number.isNaN(parseAmountInput('abc')));
});

test('clampServings enforces 1..24 bounds', () => {
  assert.equal(clampServings(0), 1);
  assert.equal(clampServings(-5), 1);
  assert.equal(clampServings(30), 24);
  assert.equal(clampServings(6.4), 6);
});

test('normalizeIngredientName reconciles plurals while preserving inherently plural ingredients', () => {
  assert.equal(normalizeIngredientName('Lemons'), 'lemon');
  assert.equal(normalizeIngredientName('Cherry Tomatoes'), 'cherry tomato');
  assert.equal(normalizeIngredientName('  garlic  '), 'garlic');
  assert.equal(normalizeIngredientName('Rolled Oats'), 'rolled oats');
  assert.equal(normalizeIngredientName('Red Lentils'), 'red lentils');
});

test('compileGroceryList scales, merges compatible units, converts up, and preserves incompatible units', () => {
  const r1: Recipe = {
    id: 'r1',
    title: 'Pasta',
    description: '',
    mealType: 'dinner',
    baseServings: 2,
    prepMinutes: 5,
    cookMinutes: 15,
    imageKey: 'typographic',
    isFavorite: false,
    ingredients: [
      { id: 'i1', name: 'olive oil', amount: 2, unit: 'tbsp', category: 'Spices & Oils' },
      { id: 'i2', name: 'garlic', amount: 2, unit: 'clove', category: 'Produce' },
      { id: 'i3', name: 'baby spinach', amount: 1, unit: 'bunch', category: 'Produce' },
      { id: 'i4', name: 'flour', amount: 600, unit: 'g', category: 'Pantry' },
    ],
    steps: ['Cook.'],
  };

  const r2: Recipe = {
    id: 'r2',
    title: 'Salad',
    description: '',
    mealType: 'lunch',
    baseServings: 2,
    prepMinutes: 5,
    cookMinutes: 0,
    imageKey: 'typographic',
    isFavorite: false,
    ingredients: [
      { id: 'j1', name: 'Olive Oil', amount: 2, unit: 'tbsp', category: 'Spices & Oils' },
      { id: 'j2', name: 'garlic', amount: 3, unit: 'clove', category: 'Produce' },
      { id: 'j3', name: 'baby spinach', amount: 150, unit: 'g', category: 'Produce' },
      { id: 'j4', name: 'flour', amount: 500, unit: 'g', category: 'Pantry' },
    ],
    steps: ['Toss.'],
  };

  const slots: MealSlot[] = [
    { id: 's1', weekKey: '2026-W51', date: '2026-12-14', mealType: 'dinner', recipeId: 'r1', servings: 4 },
    { id: 's2', weekKey: '2026-W51', date: '2026-12-15', mealType: 'lunch', recipeId: 'r2', servings: 2 },
  ];

  const byId = new Map<string, Recipe>([
    ['r1', r1],
    ['r2', r2],
  ]);

  const compiled = compileGroceryList(slots, byId);

  // Garlic: (2 * 2) + 3 = 7 cloves
  const garlic = compiled.find((item) => item.name.toLowerCase() === 'garlic');
  assert.ok(garlic);
  assert.equal(garlic.formattedQuantity, '7 cloves');
  assert.equal(garlic.sources.length, 2);

  // Olive oil: (2 tbsp * 2) + 2 tbsp = 6 tbsp = 18 tsp = 3/8 cup
  const oil = compiled.find((item) => item.name.toLowerCase() === 'olive oil');
  assert.ok(oil);
  assert.equal(oil.unit, 'cup');
  assert.equal(oil.formattedQuantity, '⅜ cup');

  // Flour: (600 * 2) + 500 = 1700 g = 1.7 kg
  const flour = compiled.find((item) => item.name.toLowerCase() === 'flour');
  assert.ok(flour);
  assert.equal(flour.formattedQuantity, '1.7 kg');

  // Baby spinach: bunch vs g stay separate so no data is lost
  const spinachItems = compiled.filter((item) => item.name.toLowerCase() === 'baby spinach');
  assert.equal(spinachItems.length, 2);
});

test('groupGroceryItems filters checked and remaining items and exports readable text', () => {
  const compiled = compileGroceryList([], new Map());
  assert.equal(compiled.length, 0);

  const custom = [
    {
      id: 'c1',
      weekKey: '2026-W51',
      name: 'Sparkling water',
      quantity: '1 case',
      category: 'Other' as const,
      checked: false,
    },
    {
      id: 'c2',
      weekKey: '2026-W51',
      name: 'Coffee beans',
      quantity: '1 bag',
      category: 'Pantry' as const,
      checked: true,
    },
  ];

  const remaining = groupGroceryItems([], custom, new Set(), 'remaining');
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].category, 'Other');

  const text = formatGroceryListText('Dec 14 – 20, 2026', remaining, new Set());
  assert.match(text, /\[ \] Sparkling water — 1 case/);
});

test('calendar helpers compute ISO Monday week starts and ranges without drift', () => {
  // 2026-12-17 is a Thursday
  assert.equal(getWeekStart('2026-12-17'), '2026-12-14');
  assert.equal(getWeekKey('2026-12-17'), '2026-W51');
  assert.equal(addDays('2026-12-14', 6), '2026-12-20');
  assert.equal(formatWeekRange('2026-12-17'), 'December 14 – 20, 2026');

  // Cross-year boundary: 2026-12-28 (Mon) to 2027-01-03 (Sun)
  assert.equal(formatWeekRange('2026-12-30'), 'Dec 28, 2026 – Jan 3, 2027');

  const days = getWeekDays('2026-12-17', '2026-12-17');
  assert.equal(days.length, 7);
  assert.equal(days[0].weekdayShort, 'Mon');
  assert.equal(days[3].isToday, true);
});

test('validateRecipeInput rejects empty/invalid inputs and sanitizes valid inputs', () => {
  const empty = validateRecipeInput({
    title: '   ',
    description: '',
    mealType: 'dinner',
    baseServings: 0,
    prepMinutes: -1,
    cookMinutes: 10,
    imageKey: 'salmon-herb',
    isFavorite: false,
    ingredients: [{ id: 'a', name: '', amount: '', unit: 'g', category: 'Pantry' }],
    steps: ['   '],
  });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.title);
  assert.ok(empty.errors.baseServings);
  assert.ok(empty.errors.prepMinutes);
  assert.ok(empty.errors.ingredients);
  assert.ok(empty.errors.steps);

  const good = validateRecipeInput({
    title: '  Miso Ginger Soba  ',
    description: 'Quick noodle bowl.',
    mealType: 'dinner',
    baseServings: 2,
    prepMinutes: 10,
    cookMinutes: 12,
    imageKey: 'invalid-key-falls-back',
    isFavorite: true,
    ingredients: [
      { id: 'i1', name: 'soba noodles', amount: '200', unit: 'g', category: 'Grains & Bakery' },
      { id: 'i2', name: 'white miso', amount: '1 1/2', unit: 'tbsp', category: 'Pantry' },
    ],
    steps: ['Boil noodles and whisk miso dressing.'],
  });
  assert.equal(good.valid, true);
  assert.equal(good.sanitized?.title, 'Miso Ginger Soba');
  assert.equal(good.sanitized?.imageKey, 'typographic');
  assert.equal(good.sanitized?.ingredients[1].amount, 1.5);
});

test('validateCustomGroceryInput enforces required name and length caps', () => {
  assert.equal(validateCustomGroceryInput('   ', '2').valid, false);
  assert.equal(validateCustomGroceryInput('Milk', '1 carton').valid, true);
  assert.equal(validateCustomGroceryInput('x'.repeat(101), '').valid, false);
});

test('raw sample dataset satisfies validation and Firestore schema constraints', () => {
  const validMealTypes = new Set(MEAL_TYPES.map((m) => m.value));
  const validCategories = new Set(GROCERY_CATEGORIES);
  const validImageKeys = new Set(RECIPE_IMAGES.map((i) => i.key));

  assert.equal(RAW_SAMPLES.version, 5);
  assert.equal(SEED_RECIPES.length, 120);
  assert.equal(RAW_SAMPLES.mealPlan.length, 11);
  assert.equal(RAW_SAMPLES.customGroceryItems.length, 2);

  const seenImgKeys = new Set<string>();
  for (const img of RECIPE_IMAGES) {
    assert.match(img.key, SCHEMA_LIMITS.IMAGE_KEY_PATTERN, `invalid image key: ${img.key}`);
    assert.equal(seenImgKeys.has(img.key), false, `duplicate image key: ${img.key}`);
    seenImgKeys.add(img.key);
    if (img.src) {
      const diskPath = path.resolve(process.cwd(), img.src.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `missing image file for ${img.key}: ${diskPath}`);
      const buf = fs.readFileSync(diskPath);
      assert.ok(buf.length >= 10000, `image file unexpectedly small for ${img.key}: ${buf.length}`);
      assert.ok(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff, `invalid JPEG header for ${img.key}`);
    }
  }

  for (const rec of IMPORTED_IMAGE_RECORDS) {
    assert.ok(rec.author.length > 0, `missing author for ${rec.key}`);
    assert.match(rec.license, /cc0|public domain|cc[- ]by/i, `unexpected license for ${rec.key}: ${rec.license}`);
    assert.match(rec.sourcePage, /^https:\/\/commons\.wikimedia\.org\//, `unexpected sourcePage for ${rec.key}`);
  }

  const recipeIds = new Set<string>();
  for (const recipe of SEED_RECIPES) {
    assert.match(recipe.id, SCHEMA_LIMITS.ID_PATTERN);
    assert.equal(recipeIds.has(recipe.id), false, `duplicate recipe id: ${recipe.id}`);
    recipeIds.add(recipe.id);
    assert.ok(validMealTypes.has(recipe.mealType));
    assert.ok(validImageKeys.has(recipe.imageKey), `unknown imageKey: ${recipe.imageKey}`);

    const check = validateRecipeInput({
      title: recipe.title,
      description: recipe.description,
      mealType: recipe.mealType,
      baseServings: recipe.baseServings,
      prepMinutes: recipe.prepMinutes,
      cookMinutes: recipe.cookMinutes,
      imageKey: recipe.imageKey,
      isFavorite: recipe.isFavorite,
      ingredients: recipe.ingredients.map((ing) => ({
        ...ing,
        amount: String(ing.amount),
      })),
      steps: recipe.steps,
    });
    assert.equal(check.valid, true, `recipe ${recipe.id} failed validation: ${JSON.stringify(check.errors)}`);

    const ingIds = new Set<string>();
    for (const ing of recipe.ingredients) {
      assert.match(ing.id, SCHEMA_LIMITS.ID_PATTERN);
      assert.equal(ingIds.has(ing.id), false, `duplicate ingredient id ${ing.id} in ${recipe.id}`);
      ingIds.add(ing.id);
      assert.ok(validCategories.has(ing.category), `invalid category ${ing.category} in ${recipe.id}`);
      assert.deepEqual(Object.keys(ing).sort(), ['amount', 'category', 'id', 'name', 'unit']);
    }
  }

  for (const v2Id of SAMPLE_RECIPES_ADDED_BY_VERSION[2]) {
    assert.ok(recipeIds.has(v2Id), `missing v2 sample recipe: ${v2Id}`);
  }
  assert.equal(SAMPLE_RECIPES_ADDED_BY_VERSION[3].length, 73);
  for (const v3Id of SAMPLE_RECIPES_ADDED_BY_VERSION[3]) {
    assert.ok(recipeIds.has(v3Id), `missing v3 sample recipe: ${v3Id}`);
  }

  assert.equal(SAMPLE_RECIPES_ADDED_BY_VERSION[4].length, 18);
  const byId = new Map(SEED_RECIPES.map((r) => [r.id, r]));
  for (const v4Id of SAMPLE_RECIPES_ADDED_BY_VERSION[4]) {
    const rec = byId.get(v4Id);
    assert.ok(rec, `missing v4 high-protein veg recipe: ${v4Id}`);
    assert.match(rec.description, /high-protein/i, `missing high-protein tag on ${v4Id}`);
    assert.match(rec.description, /vegetarian/i, `missing vegetarian tag on ${v4Id}`);
    assert.match(rec.description, /~\d+ g protein/i, `missing protein estimate on ${v4Id}`);
  }

  assert.equal(SAMPLE_RECIPES_ADDED_BY_VERSION[5].length, 16);
  for (const v5Id of SAMPLE_RECIPES_ADDED_BY_VERSION[5]) {
    const rec = byId.get(v5Id);
    assert.ok(rec, `missing v5 Indian snack recipe: ${v5Id}`);
    assert.equal(rec.mealType, 'snack', `expected snack mealType on ${v5Id}`);
    assert.match(rec.description, /indian/i, `missing Indian cuisine tag on ${v5Id}`);
    assert.ok(CURATED_IMAGE_KEYS.has(rec.imageKey), `expected curated photo on ${v5Id}`);
  }
  assert.equal(SEED_RECIPES.filter((r) => r.mealType === 'snack').length, 35);

  assert.equal(CURATED_IMAGE_KEYS.size, 40);
  assert.equal(IMPORTED_IMAGE_RECORDS.length, 72);
  assert.ok(
    SEED_RECIPES.slice(0, 40).every((r) => CURATED_IMAGE_KEYS.has(r.imageKey)),
    'expected first 40 recipes to use curated editorial images',
  );
  assert.ok(
    SEED_RECIPES.slice(40, 112).every((r) => r.imageKey !== 'typographic' && !CURATED_IMAGE_KEYS.has(r.imageKey)),
    'expected next 72 recipes to use imported dish images',
  );
  assert.ok(
    SEED_RECIPES.slice(112).every((r) => r.imageKey === 'typographic'),
    'expected remaining recipes to use typographic cover',
  );

  const highProteinCount = SEED_RECIPES.filter((r) => /high[- ]protein/i.test(`${r.title} ${r.description}`)).length;
  assert.equal(highProteinCount, 18);

  const indianCount = SEED_RECIPES.filter((r) => /indian/i.test(r.description)).length;
  assert.equal(indianCount, 110, `expected 110 Indian recipes, got ${indianCount}`);

  const occupied = new Set<string>();
  const slots = buildSeedMealSlots('2026-12-17');
  assert.equal(slots.length, RAW_SAMPLES.mealPlan.length);
  RAW_SAMPLES.mealPlan.forEach((entry, idx) => {
    assert.ok(Number.isInteger(entry.dayOffset) && entry.dayOffset >= 0 && entry.dayOffset <= 6);
    assert.ok(validMealTypes.has(entry.mealType));
    assert.ok(recipeIds.has(entry.recipeId), `missing recipeId: ${entry.recipeId}`);
    assert.ok(
      Number.isInteger(entry.servings) &&
        entry.servings >= SCHEMA_LIMITS.SERVINGS_MIN &&
        entry.servings <= SCHEMA_LIMITS.SERVINGS_MAX,
    );

    const slot = slots[idx];
    assert.match(slot.id, SCHEMA_LIMITS.ID_PATTERN);
    assert.match(slot.weekKey, SCHEMA_LIMITS.WEEK_KEY_PATTERN);
    assert.match(slot.date, SCHEMA_LIMITS.DATE_PATTERN);
    const cellKey = `${slot.date}::${slot.mealType}`;
    assert.equal(occupied.has(cellKey), false, `duplicate sample slot at ${cellKey}`);
    occupied.add(cellKey);
  });

  const extras = buildSeedCustomItems('2026-12-17');
  assert.equal(extras.length, 2);
  const extraIds = new Set<string>();
  for (const item of extras) {
    assert.match(item.id, SCHEMA_LIMITS.ID_PATTERN);
    assert.equal(extraIds.has(item.id), false);
    extraIds.add(item.id);
    assert.match(item.weekKey, SCHEMA_LIMITS.WEEK_KEY_PATTERN);
    assert.ok(validCategories.has(item.category));
    assert.equal(typeof item.checked, 'boolean');
    assert.equal(validateCustomGroceryInput(item.name, item.quantity).valid, true);
  }
});

test('validateCalorieLogInput and validateDailyCalorieGoal enforce schema bounds', () => {
  const empty = validateCalorieLogInput({
    name: '  ',
    calories: '',
    date: 'not-a-date',
    mealType: 'brunch',
    portion: '',
    notes: '',
  });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.name);
  assert.ok(empty.errors.calories);
  assert.ok(empty.errors.date);
  assert.ok(empty.errors.mealType);

  assert.equal(
    validateCalorieLogInput({
      name: 'Tea',
      calories: '0',
      date: '2026-12-17',
      mealType: 'snack',
      portion: '',
      notes: '',
    }).valid,
    false,
  );
  assert.equal(
    validateCalorieLogInput({
      name: 'Feast',
      calories: '15000',
      date: '2026-12-17',
      mealType: 'dinner',
      portion: '',
      notes: '',
    }).valid,
    false,
  );

  const ok = validateCalorieLogInput({
    name: '  Greek Yogurt & Almonds ',
    calories: '340.4',
    date: '2026-12-17',
    mealType: 'snack',
    portion: '1 bowl',
    notes: 'Afternoon boost',
    recipeId: 'seed_greek_yogurt_bowl',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.sanitized?.name, 'Greek Yogurt & Almonds');
  assert.equal(ok.sanitized?.calories, 340);
  assert.equal(ok.sanitized?.recipeId, 'seed_greek_yogurt_bowl');

  assert.equal(validateDailyCalorieGoal('400').valid, false);
  assert.equal(validateDailyCalorieGoal('20000').valid, false);
  assert.equal(validateDailyCalorieGoal('2200').value, 2200);
  assert.equal(clampCalorieGoal(100), 500);
  assert.equal(clampCalorieGoal(99999), 15000);
});

test('summarizeDayCalories and summarizeWeekCalories compute accurate totals, averages, and statuses', () => {
  const weekDays = getWeekDays('2026-12-17', '2026-12-17');
  const logs: CalorieLog[] = [
    {
      id: 'l1',
      weekKey: '2026-W51',
      date: '2026-12-14',
      mealType: 'dinner',
      name: 'Salmon',
      calories: 600,
      portion: '1 fillet',
      notes: '',
      recipeId: '',
    },
    {
      id: 'l2',
      weekKey: '2026-W51',
      date: '2026-12-14',
      mealType: 'breakfast',
      name: 'Oats',
      calories: 400,
      portion: '1 bowl',
      notes: '',
      recipeId: '',
    },
    {
      id: 'l3',
      weekKey: '2026-W51',
      date: '2026-12-17',
      mealType: 'lunch',
      name: 'Dal & Rice',
      calories: 550,
      portion: '1 bowl',
      notes: '',
      recipeId: '',
    },
    {
      id: 'l4',
      weekKey: '2026-W52',
      date: '2026-12-21',
      mealType: 'lunch',
      name: 'Next week meal',
      calories: 700,
      portion: '',
      notes: '',
      recipeId: '',
    },
  ];

  const mon = summarizeDayCalories(logs, '2026-12-14', 2000);
  assert.equal(mon.total, 1000);
  assert.equal(mon.byMealType.breakfast, 400);
  assert.equal(mon.byMealType.dinner, 600);
  assert.equal(mon.entries[0].mealType, 'breakfast'); // sorted by meal order
  assert.equal(mon.status.tone, 'on-track');
  assert.equal(mon.status.label, '1,000 kcal remaining');

  const week = summarizeWeekCalories(logs, weekDays, 2000);
  assert.equal(week.total, 1550); // excludes next week entry
  assert.equal(week.target, 14000);
  assert.equal(week.loggedDays, 2);
  assert.equal(week.entryCount, 3);
  assert.equal(week.averagePerLoggedDay, 775);
  assert.equal(week.highestDayTotal, 1000);

  assert.equal(getCalorieStatus(2150, 2000, 'daily').tone, 'slightly-over');
  assert.equal(getCalorieStatus(2500, 2000, 'daily').tone, 'over');
  assert.equal(getCalorieStatus(2000, 2000, 'daily').label, 'Reached daily goal');

  const report = formatCaloriesReportText('December 14 – 20, 2026', mon, week, 2000);
  assert.match(report, /^Nourish Calorie Log/);
  assert.match(report, /1,000 \/ 2,000 kcal/);
  assert.match(report, /1,550 \/ 14,000 kcal/);
});

test('monthly calendar helpers and summarizeMonthCalories handle month boundaries accurately', () => {
  assert.equal(getMonthStart('2026-12-18'), '2026-12-01');
  assert.equal(getMonthKey('2026-12-18'), '2026-12');
  assert.equal(getDaysInMonth('2026-12-18'), 31);
  assert.equal(getDaysInMonth('2026-11-10'), 30);
  assert.equal(getDaysInMonth('2026-02-05'), 28);
  assert.equal(getDaysInMonth('2024-02-05'), 29);
  assert.equal(addMonths('2026-12-31', 1), '2027-01-01');
  assert.equal(addMonths('2026-01-31', -1), '2025-12-01');
  assert.equal(formatMonthYear('2026-12-18'), 'December 2026');

  const decDays = getMonthDays('2026-12-01', '2026-12-18');
  assert.equal(decDays.length, 31);
  assert.equal(decDays[0].date, '2026-12-01');
  assert.equal(decDays[17].isToday, true);
  assert.equal(decDays[30].date, '2026-12-31');

  const logs: CalorieLog[] = [
    { id: 'ml1', weekKey: '2026-W48', date: '2026-11-30', mealType: 'dinner', name: 'Prev month', calories: 900, portion: '', notes: '', recipeId: '' },
    { id: 'ml2', weekKey: '2026-W49', date: '2026-12-02', mealType: 'lunch', name: 'Rajma', calories: 600, portion: '', notes: '', recipeId: '' },
    { id: 'ml3', weekKey: '2026-W51', date: '2026-12-18', mealType: 'breakfast', name: 'Poha', calories: 350, portion: '', notes: '', recipeId: '' },
    { id: 'ml4', weekKey: '2026-W51', date: '2026-12-18', mealType: 'snack', name: 'Sev Puri', calories: 250, portion: '', notes: '', recipeId: '' },
    { id: 'ml5', weekKey: '2027-W01', date: '2027-01-01', mealType: 'lunch', name: 'Next month', calories: 800, portion: '', notes: '', recipeId: '' },
  ];

  const dec = summarizeMonthCalories(logs, decDays, 2000);
  assert.equal(dec.monthKey, '2026-12');
  assert.equal(dec.daysInMonth, 31);
  assert.equal(dec.target, 62000);
  assert.equal(dec.total, 1200);
  assert.equal(dec.loggedDays, 2);
  assert.equal(dec.entryCount, 3);
  assert.equal(dec.averagePerLoggedDay, 600);
  assert.equal(dec.highestDayTotal, 600);
  assert.equal(dec.status.tone, 'on-track');

  const weekDays = getWeekDays('2026-12-18', '2026-12-18');
  const day = summarizeDayCalories(logs, '2026-12-18', 2000);
  const week = summarizeWeekCalories(logs, weekDays, 2000);
  const report = formatCaloriesReportText('December 14 – 20, 2026', day, week, 2000, dec);
  assert.match(report, /Monthly \(December 2026\): 1,200 \/ 62,000 kcal/);
  assert.match(report, /2 of 31 days logged/);
});

test('buildSeedCalorieLogs clamps to anchor date and recipe calorie estimates stay realistic', () => {
  const recipeIds = new Set(SEED_RECIPES.map((r) => r.id));

  // Monday anchor keeps only Monday entries in the active week plus earlier December days
  const monLogs = buildSeedCalorieLogs('2026-12-14');
  const monWeek = monLogs.filter((l) => l.weekKey === getWeekKey('2026-12-14'));
  assert.equal(monWeek.length, 3);
  assert.ok(monWeek.every((l) => l.date === '2026-12-14'));

  // Thursday anchor includes Mon-Thu (13 entries) in the active week
  const thuLogs = buildSeedCalorieLogs('2026-12-17');
  assert.equal(thuLogs.filter((l) => l.weekKey === getWeekKey('2026-12-17')).length, 13);

  // Friday anchor includes Mon-Fri (15 entries) in the active week plus earlier same-month logs
  const friLogs = buildSeedCalorieLogs('2026-12-18');
  const friWeek = friLogs.filter((l) => l.weekKey === getWeekKey('2026-12-18'));
  const friEarlier = friLogs.filter((l) => l.date < getWeekStart('2026-12-18'));
  assert.equal(friWeek.length, 15);
  assert.ok(friEarlier.length >= 20, `expected earlier-in-month seed logs, got ${friEarlier.length}`);
  assert.ok(friEarlier.every((l) => getMonthKey(l.date) === '2026-12'));

  // First day of a month should not inject earlier-month logs or future logs
  const firstDayLogs = buildSeedCalorieLogs('2026-12-01');
  assert.ok(firstDayLogs.every((l) => l.date <= '2026-12-01'));
  assert.equal(firstDayLogs.filter((l) => l.date < getWeekStart('2026-12-01')).length, 0);

  const seen = new Set<string>();
  for (const log of friLogs) {
    assert.match(log.id, SCHEMA_LIMITS.ID_PATTERN);
    assert.equal(seen.has(log.id), false);
    seen.add(log.id);
    assert.ok(log.date <= '2026-12-18');
    assert.equal(log.weekKey, getWeekKey(log.date));
    assert.ok(recipeIds.has(log.recipeId), `seed calorie log references missing recipe ${log.recipeId}`);
    assert.equal(validateCalorieLogInput(log).valid, true);
  }

  for (const recipe of SEED_RECIPES) {
    const est = estimateRecipeCaloriesPerServing(recipe);
    assert.ok(est >= 80 && est <= 1400, `unexpected estimate ${est} for ${recipe.id}`);
    assert.equal(est % 10, 0);
  }

  const byId = new Map(SEED_RECIPES.map((r) => [r.id, r]));
  assert.ok(estimateRecipeCaloriesPerServing(byId.get('seed_roasted_squash')!) <= 750);
  assert.ok(estimateRecipeCaloriesPerServing(byId.get('seed_pani_puri')!) <= 500);
  assert.ok(estimateRecipeCaloriesPerServing(byId.get('seed_jeera_rice')!) >= 200);
  assert.ok(estimateRecipeCaloriesPerServing(byId.get('seed_lobia_masala')!) >= 220);

  for (const snackId of SAMPLE_RECIPES_ADDED_BY_VERSION[5]) {
    const est = estimateRecipeCaloriesPerServing(byId.get(snackId)!);
    assert.ok(est >= 120 && est <= 650, `unexpected snack estimate ${est} for ${snackId}`);
  }
});
