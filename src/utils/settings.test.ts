import assert from 'node:assert/strict';
import test from 'node:test';
import { TRANSLATIONS, translate, type TranslationKey } from '../i18n/translations';
import { APP_LANGUAGES, type CalorieLog, type MealSlot, type Recipe } from '../types/planner';
import {
  buildAccountBackupJson,
  escapeCsvCell,
  exportCalorieLogsToCsv,
  filterCalorieLogsByRange,
  parseAndValidateBackupJson,
} from './exportData';
import { computeAccountInsights } from './insights';

const sampleRecipe: Recipe = {
  id: 'rec_test_1',
  title: 'Paneer Bhurji',
  description: 'High-protein Indian scrambled paneer.',
  mealType: 'breakfast',
  baseServings: 2,
  prepMinutes: 10,
  cookMinutes: 15,
  imageKey: 'paneer-bhurji',
  isFavorite: true,
  ingredients: [
    { id: 'ing_1', name: 'Paneer', amount: 200, unit: 'g', category: 'Dairy & Eggs' },
  ],
  steps: ['Crumble paneer and cook with spices.'],
};

const sampleLogs: CalorieLog[] = [
  {
    id: 'cal_1',
    weekKey: '2026-W51',
    date: '2026-12-16',
    mealType: 'breakfast',
    name: 'Masala Poha',
    calories: 350,
    portion: '1 plate',
    notes: 'Light, with peanuts',
    recipeId: 'seed_masala_poha',
  },
  {
    id: 'cal_2',
    weekKey: '2026-W51',
    date: '2026-12-16',
    mealType: 'lunch',
    name: '=SUM(A1:A2)',
    calories: 650,
    portion: '1 bowl',
    notes: 'Quoted "note"',
    recipeId: '',
  },
  {
    id: 'cal_3',
    weekKey: '2026-W51',
    date: '2026-12-17',
    mealType: 'breakfast',
    name: 'masala poha',
    calories: 400,
    portion: '1 plate',
    notes: '',
    recipeId: 'seed_masala_poha',
  },
  {
    id: 'cal_4',
    weekKey: '2026-W51',
    date: '2026-12-17',
    mealType: 'dinner',
    name: 'Paneer Bhurji',
    calories: 1800,
    portion: 'Large',
    notes: '',
    recipeId: 'rec_test_1',
  },
  {
    id: 'cal_5',
    weekKey: '2026-W49',
    date: '2026-12-02',
    mealType: 'snack',
    name: 'Roasted Makhana',
    calories: 200,
    portion: '1 cup',
    notes: '',
    recipeId: '',
  },
  {
    id: 'cal_6',
    weekKey: '2026-W47',
    date: '2026-11-20',
    mealType: 'dinner',
    name: 'Dal Tadka',
    calories: 500,
    portion: '1 bowl',
    notes: '',
    recipeId: '',
  },
];

test('escapeCsvCell handles quoting and formula-injection prefixes while keeping numbers raw', () => {
  assert.equal(escapeCsvCell(420), '420');
  assert.equal(escapeCsvCell(-10), '-10');
  assert.equal(escapeCsvCell('plain'), 'plain');
  assert.equal(escapeCsvCell('a, b'), '"a, b"');
  assert.equal(escapeCsvCell('say "hi"'), '"say ""hi"""');
  assert.equal(escapeCsvCell('=SUM(1,2)'), '"\'=SUM(1,2)"');
  assert.equal(escapeCsvCell('+CMD()'), "'+CMD()");
});

test('exportCalorieLogsToCsv produces sorted RFC 4180 CSV with expected headers', () => {
  const csv = exportCalorieLogsToCsv(sampleLogs.slice(0, 2));
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], 'date,weekKey,mealType,name,calories,portion,notes,recipeId');
  assert.match(lines[1], /2026-12-16,2026-W51,breakfast,Masala Poha,350,1 plate,"Light, with peanuts"/);
  assert.match(lines[2], /2026-12-16,2026-W51,lunch,'=SUM\(A1:A2\),650,1 bowl,"Quoted ""note"""/);
});

test('filterCalorieLogsByRange filters all, month, and week accurately', () => {
  assert.equal(filterCalorieLogsByRange(sampleLogs, 'all', '2026-12-17').length, 6);
  assert.equal(filterCalorieLogsByRange(sampleLogs, 'month', '2026-12-17').length, 5);
  assert.equal(filterCalorieLogsByRange(sampleLogs, 'week', '2026-12-17').length, 4);
});

test('buildAccountBackupJson and parseAndValidateBackupJson round-trip valid data and reject bad input', () => {
  const slot: MealSlot = {
    id: 'slot_1',
    weekKey: '2026-W51',
    date: '2026-12-17',
    mealType: 'breakfast',
    recipeId: 'rec_test_1',
    servings: 2,
  };
  const json = buildAccountBackupJson({
    dailyCalorieGoal: 2200,
    recipes: [sampleRecipe],
    mealSlots: [slot],
    checkedByWeek: { '2026-W51': ['paneer::g'] },
    customItems: [],
    calorieLogs: sampleLogs.slice(0, 1),
  });
  const parsed = parseAndValidateBackupJson(json);
  assert.equal(parsed.valid, true);
  if (parsed.valid) {
    assert.equal(parsed.data.dailyCalorieGoal, 2200);
    assert.equal(parsed.data.recipes.length, 1);
    assert.equal(parsed.data.mealSlots.length, 1);
    assert.deepEqual(parsed.data.checkedByWeek['2026-W51'], ['paneer::g']);
    assert.equal(parsed.data.calorieLogs.length, 1);
    assert.equal(parsed.data.skippedCount, 0);
  }

  assert.equal(parseAndValidateBackupJson('').valid, false);
  assert.equal(parseAndValidateBackupJson('{not-json').valid, false);
  assert.equal(parseAndValidateBackupJson('[]').valid, false);
  assert.equal(parseAndValidateBackupJson('{"foo":"bar"}').valid, false);

  const partial = parseAndValidateBackupJson(
    JSON.stringify({
      recipes: [{ title: '' }, sampleRecipe],
      calorieLogs: [{ name: 'Bad', calories: 0, date: '2026-12-17', mealType: 'lunch' }],
    }),
  );
  assert.equal(partial.valid, true);
  if (partial.valid) {
    assert.equal(partial.data.recipes.length, 1);
    assert.equal(partial.data.calorieLogs.length, 0);
    assert.equal(partial.data.skippedCount, 2);
  }
});

test('computeAccountInsights calculates averages, streaks, adherence, top foods, and library stats', () => {
  const slots: MealSlot[] = [
    { id: 's1', weekKey: '2026-W51', date: '2026-12-17', mealType: 'breakfast', recipeId: 'rec_test_1', servings: 2 },
    { id: 's2', weekKey: '2026-W52', date: '2026-12-21', mealType: 'breakfast', recipeId: 'rec_test_1', servings: 2 },
  ];
  const res = computeAccountInsights(sampleLogs, [sampleRecipe], slots, 2000, '2026-12-17', '2026-W51');
  // 4 logged days: 11-20 (500), 12-02 (200), 12-16 (1000), 12-17 (2200) -> total 3900
  assert.equal(res.totalEntries, 6);
  assert.equal(res.loggedDays, 4);
  assert.equal(res.totalLoggedCalories, 3900);
  assert.equal(res.averagePerLoggedDay, 975);
  assert.equal(res.daysWithinGoal, 3);
  assert.equal(res.daysOverGoal, 1);
  assert.equal(res.goalAdherencePercent, 75);
  assert.equal(res.currentStreakDays, 2);
  assert.equal(res.longestStreakDays, 2);
  assert.deepEqual(res.highestDay, { date: '2026-12-17', total: 2200 });
  assert.deepEqual(res.lowestDay, { date: '2026-12-02', total: 200 });
  assert.equal(res.topFoods[0].name, 'Masala Poha');
  assert.equal(res.topFoods[0].count, 2);
  assert.equal(res.topFoods[0].avgCalories, 375);
  assert.equal(res.recipeStats.total, 1);
  assert.equal(res.recipeStats.favorites, 1);
  assert.equal(res.recipeStats.highProtein, 1);
  assert.equal(res.recipeStats.indian, 1);
  assert.equal(res.plannedMealsThisWeek, 1);
  assert.equal(res.totalPlannedMeals, 2);
});

test('computeAccountInsights handles empty logs cleanly', () => {
  const res = computeAccountInsights([], [], [], 2000, '2026-12-17', '2026-W51');
  assert.equal(res.loggedDays, 0);
  assert.equal(res.averagePerLoggedDay, 0);
  assert.equal(res.goalAdherencePercent, 0);
  assert.equal(res.currentStreakDays, 0);
  assert.equal(res.highestDay, null);
  assert.equal(res.lowestDay, null);
  assert.deepEqual(res.topFoods, []);
});

test('translations cover all supported languages for core navigation and settings keys', () => {
  const coreKeys: TranslationKey[] = [
    'nav.planner',
    'nav.recipes',
    'nav.favorites',
    'nav.grocery',
    'nav.calories',
    'nav.settings',
    'settings.title',
    'settings.tab.account',
    'settings.tab.theme',
    'settings.tab.language',
    'settings.tab.export',
    'settings.tab.insights',
    'settings.tab.about',
  ];
  for (const lang of APP_LANGUAGES) {
    assert.ok(TRANSLATIONS[lang.code], `Missing dict for ${lang.code}`);
    for (const key of coreKeys) {
      const value = translate(lang.code, key);
      assert.ok(typeof value === 'string' && value.trim().length > 0, `Empty ${lang.code}.${key}`);
      if (lang.code !== 'en' && key === 'settings.title') {
        assert.notEqual(value, translate('en', key), `${lang.code} should translate settings.title`);
      }
    }
  }
  assert.equal(translate('en', 'settings.insights.timesLogged', { count: 4 }), '4×');
});
