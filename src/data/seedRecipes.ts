import highProteinVeg from './high-protein-veg-recipes.json';
import indianNorth from './indian-recipes-north.json';
import indianSnacks from './indian-recipes-snacks.json';
import indianSouth from './indian-recipes-south.json';
import indianStreetClassics from './indian-recipes-street-classics.json';
import indianWestEast from './indian-recipes-west-east.json';
import rawSamples from './samples.json';
import {
  CURATED_IMAGE_KEYS,
  IMPORTED_IMAGE_RECORDS,
  type CalorieLog,
  type CustomGroceryItem,
  type GroceryCategory,
  type MealSlot,
  type MealType,
  type Recipe,
} from '../types/planner';
import { addDays, getMonthKey, getMonthStart, getWeekKey, getWeekStart } from '../utils/calendar';

export interface SampleMealPlanEntry {
  dayOffset: number;
  dayName: string;
  mealType: MealType;
  recipeId: string;
  servings: number;
}

export interface SampleCustomGroceryEntry {
  id: string;
  name: string;
  quantity: string;
  category: GroceryCategory;
  checked: boolean;
}

export interface RawSampleDataset {
  version: number;
  description: string;
  recipes: Recipe[];
  mealPlan: SampleMealPlanEntry[];
  customGroceryItems: SampleCustomGroceryEntry[];
}

const baseSamples = rawSamples as RawSampleDataset;

const V3_INDIAN_RECIPES: Recipe[] = [
  ...(indianNorth as Recipe[]),
  ...(indianSouth as Recipe[]),
  ...(indianWestEast as Recipe[]),
  ...(indianStreetClassics as Recipe[]),
];

const V4_HIGH_PROTEIN_RECIPES: Recipe[] = highProteinVeg as Recipe[];

const V5_INDIAN_SNACKS: Recipe[] = indianSnacks as Recipe[];

const IMPORTED_IMAGE_BY_RECIPE_ID = new Map<string, string>(
  IMPORTED_IMAGE_RECORDS.map((entry) => [entry.recipeId, entry.key]),
);

const combinedRecipes: Recipe[] = [
  ...baseSamples.recipes,
  ...V3_INDIAN_RECIPES,
  ...V4_HIGH_PROTEIN_RECIPES,
  ...V5_INDIAN_SNACKS,
].map((recipe) => {
  if (recipe.imageKey === 'typographic') {
    const importedKey = IMPORTED_IMAGE_BY_RECIPE_ID.get(recipe.id);
    if (importedKey) {
      return { ...recipe, imageKey: importedKey };
    }
  }
  return recipe;
});

const curatedRecipes = combinedRecipes.filter((r) => CURATED_IMAGE_KEYS.has(r.imageKey));
const importedPhotoRecipes = combinedRecipes.filter(
  (r) => r.imageKey !== 'typographic' && !CURATED_IMAGE_KEYS.has(r.imageKey),
);
const typographicRecipes = combinedRecipes.filter((r) => r.imageKey === 'typographic');

export const SEED_RECIPES: Recipe[] = [
  ...curatedRecipes,
  ...importedPhotoRecipes,
  ...typographicRecipes,
];

export const SAMPLE_RECIPE_IMAGE_BY_ID = new Map<string, string>(
  SEED_RECIPES.map((r) => [r.id, r.imageKey]),
);

export const RAW_SAMPLES: RawSampleDataset = {
  ...baseSamples,
  recipes: SEED_RECIPES,
};

export const SAMPLE_RECIPES_ADDED_BY_VERSION: Record<number, string[]> = {
  2: [
    'seed_masala_poha',
    'seed_chana_masala',
    'seed_palak_paneer',
    'seed_chicken_tikka_masala',
    'seed_vegetable_biryani',
    'seed_chickpea_chaat',
  ],
  3: V3_INDIAN_RECIPES.map((r) => r.id),
  4: V4_HIGH_PROTEIN_RECIPES.map((r) => r.id),
  5: V5_INDIAN_SNACKS.map((r) => r.id),
};

export function buildSeedMealSlots(anchorDateStr: string): MealSlot[] {
  const monday = getWeekStart(anchorDateStr);
  const weekKey = getWeekKey(monday);

  return RAW_SAMPLES.mealPlan.map((entry, idx) => ({
    id: `seed_slot_${weekKey}_${idx}`,
    weekKey,
    date: addDays(monday, entry.dayOffset),
    mealType: entry.mealType,
    recipeId: entry.recipeId,
    servings: entry.servings,
  }));
}

export function buildSeedCustomItems(anchorDateStr: string): CustomGroceryItem[] {
  const monday = getWeekStart(anchorDateStr);
  const weekKey = getWeekKey(monday);

  return RAW_SAMPLES.customGroceryItems.map((entry) => ({
    id: `seed_item_${weekKey}_${entry.id}`,
    weekKey,
    name: entry.name,
    quantity: entry.quantity,
    category: entry.category,
    checked: entry.checked,
  }));
}

export function buildSeedCalorieLogs(anchorDateStr: string): CalorieLog[] {
  const monday = getWeekStart(anchorDateStr);
  const weekKey = getWeekKey(monday);

  const templates: Array<{
    id: string;
    dayOffset: number;
    mealType: MealType;
    name: string;
    calories: number;
    portion: string;
    notes: string;
    recipeId: string;
  }> = [
    {
      id: 'c1',
      dayOffset: 0,
      mealType: 'breakfast',
      name: 'Overnight Berry Oats',
      calories: 380,
      portion: '1 jar',
      notes: 'Topped with chia seeds',
      recipeId: 'seed_overnight_oats',
    },
    {
      id: 'c2',
      dayOffset: 0,
      mealType: 'lunch',
      name: 'Chana Masala with Jeera Rice',
      calories: 560,
      portion: '1 bowl',
      notes: '',
      recipeId: 'seed_chana_masala',
    },
    {
      id: 'c3',
      dayOffset: 0,
      mealType: 'dinner',
      name: 'Lemon Herb Seared Salmon',
      calories: 590,
      portion: '1 fillet',
      notes: 'With roasted baby potatoes',
      recipeId: 'seed_salmon_herb',
    },
    {
      id: 'c4',
      dayOffset: 1,
      mealType: 'breakfast',
      name: 'Masala Poha',
      calories: 340,
      portion: '1 plate',
      notes: 'With roasted peanuts',
      recipeId: 'seed_masala_poha',
    },
    {
      id: 'c5',
      dayOffset: 1,
      mealType: 'lunch',
      name: 'Sprouted Moong & Paneer Salad',
      calories: 410,
      portion: '1 large bowl',
      notes: '',
      recipeId: 'seed_sprouted_moong_salad',
    },
    {
      id: 'c6',
      dayOffset: 1,
      mealType: 'dinner',
      name: 'Soya Keema Matar & 2 Rotis',
      calories: 620,
      portion: '1 serving',
      notes: 'Post-workout dinner',
      recipeId: 'seed_soya_keema_matar',
    },
    {
      id: 'c7',
      dayOffset: 2,
      mealType: 'breakfast',
      name: 'Greek Yogurt Berry & Hemp Bowl',
      calories: 360,
      portion: '1 bowl',
      notes: '',
      recipeId: 'seed_greek_yogurt_bowl',
    },
    {
      id: 'c8',
      dayOffset: 2,
      mealType: 'lunch',
      name: 'Palak Paneer & Brown Rice',
      calories: 640,
      portion: '1 serving',
      notes: '',
      recipeId: 'seed_palak_paneer',
    },
    {
      id: 'c9',
      dayOffset: 2,
      mealType: 'snack',
      name: 'Masala Roasted Chana & Makhana',
      calories: 230,
      portion: '1 cup',
      notes: 'Evening tea snack',
      recipeId: 'seed_roasted_chana_makhana',
    },
    {
      id: 'c10',
      dayOffset: 2,
      mealType: 'dinner',
      name: 'Sesame Tofu & Edamame Bowl',
      calories: 540,
      portion: '1 bowl',
      notes: '',
      recipeId: 'seed_edamame_tofu_bowl',
    },
    {
      id: 'c11',
      dayOffset: 3,
      mealType: 'breakfast',
      name: 'Masala Paneer Bhurji & Toast',
      calories: 430,
      portion: '1 serving',
      notes: '2 slices whole-wheat toast',
      recipeId: 'seed_paneer_bhurji',
    },
    {
      id: 'c12',
      dayOffset: 3,
      mealType: 'lunch',
      name: 'Red Lentil Dal & Steamed Rice',
      calories: 520,
      portion: '1 bowl',
      notes: 'Side of cucumber salad',
      recipeId: 'seed_lentil_curry',
    },
    {
      id: 'c13',
      dayOffset: 3,
      mealType: 'dinner',
      name: 'Roasted Squash & Sage Rigatoni',
      calories: 540,
      portion: '1 serving',
      notes: '',
      recipeId: 'seed_roasted_squash',
    },
    {
      id: 'c14',
      dayOffset: 4,
      mealType: 'breakfast',
      name: 'Spiced Tofu Bhurji & Toast',
      calories: 390,
      portion: '1 serving',
      notes: '2 slices whole-wheat toast',
      recipeId: 'seed_tofu_bhurji',
    },
    {
      id: 'c15',
      dayOffset: 4,
      mealType: 'lunch',
      name: 'Quinoa & Black Bean Bowl',
      calories: 530,
      portion: '1 bowl',
      notes: 'With lime & cilantro',
      recipeId: 'seed_quinoa_black_bean',
    },
    {
      id: 'c16',
      dayOffset: 5,
      mealType: 'breakfast',
      name: 'Stuffed Besan Chilla',
      calories: 370,
      portion: '2 chillas',
      notes: 'With mint chutney',
      recipeId: 'seed_besan_chilla',
    },
    {
      id: 'c17',
      dayOffset: 6,
      mealType: 'breakfast',
      name: 'Idli Sambar',
      calories: 360,
      portion: '3 idlis',
      notes: '',
      recipeId: 'seed_idli_sambar',
    },
  ];

  const currentWeekLogs = templates
    .map((entry) => ({
      entry,
      date: addDays(monday, entry.dayOffset),
    }))
    .filter(({ date }) => date <= anchorDateStr)
    .map(({ entry, date }) => ({
      id: `seed_cal_${weekKey}_${entry.id}`,
      weekKey,
      date,
      mealType: entry.mealType,
      name: entry.name,
      calories: entry.calories,
      portion: entry.portion,
      notes: entry.notes,
      recipeId: entry.recipeId,
    }));

  // Representative earlier-in-month logs so Monthly totals & chart start populated
  const monthStart = getMonthStart(anchorDateStr);
  const anchorMonthKey = getMonthKey(anchorDateStr);
  const earlierTemplates: Array<{
    id: string;
    daysBeforeMonday: number;
    mealType: MealType;
    name: string;
    calories: number;
    portion: string;
    notes: string;
    recipeId: string;
  }> = [
    { id: 'm1', daysBeforeMonday: 12, mealType: 'breakfast', name: 'Masala Dosa', calories: 420, portion: '1 dosa', notes: '', recipeId: 'seed_masala_dosa' },
    { id: 'm2', daysBeforeMonday: 12, mealType: 'lunch', name: 'Rajma Chawal', calories: 610, portion: '1 bowl', notes: '', recipeId: 'seed_rajma_chawal' },
    { id: 'm3', daysBeforeMonday: 12, mealType: 'dinner', name: 'Dal Tadka & 2 Rotis', calories: 540, portion: '1 serving', notes: '', recipeId: 'seed_dal_tadka' },
    { id: 'm4', daysBeforeMonday: 11, mealType: 'breakfast', name: 'Blueberry Cardamom Oats', calories: 380, portion: '1 jar', notes: '', recipeId: 'seed_overnight_oats' },
    { id: 'm5', daysBeforeMonday: 11, mealType: 'lunch', name: 'Herb Chicken & Farro Bowl', calories: 590, portion: '1 bowl', notes: '', recipeId: 'seed_chicken_farro' },
    { id: 'm6', daysBeforeMonday: 11, mealType: 'snack', name: 'Gujarati Khandvi', calories: 220, portion: '6 rolls', notes: 'Afternoon tea', recipeId: 'seed_khandvi' },
    { id: 'm7', daysBeforeMonday: 11, mealType: 'dinner', name: 'Palak Paneer & Roti', calories: 560, portion: '1 serving', notes: '', recipeId: 'seed_palak_paneer' },
    { id: 'm8', daysBeforeMonday: 9, mealType: 'breakfast', name: 'Spiced Tomato Shakshuka', calories: 410, portion: '2 eggs', notes: '', recipeId: 'seed_shakshuka' },
    { id: 'm9', daysBeforeMonday: 9, mealType: 'lunch', name: 'Vegetable Biryani', calories: 580, portion: '1 plate', notes: 'With raita', recipeId: 'seed_vegetable_biryani' },
    { id: 'm10', daysBeforeMonday: 9, mealType: 'dinner', name: 'Moong Dal Khichdi', calories: 490, portion: '1 bowl', notes: '', recipeId: 'seed_moong_dal_khichdi' },
    { id: 'm11', daysBeforeMonday: 8, mealType: 'breakfast', name: 'Aloo Paratha & Curd', calories: 520, portion: '2 parathas', notes: '', recipeId: 'seed_aloo_paratha' },
    { id: 'm12', daysBeforeMonday: 8, mealType: 'lunch', name: 'Butter Chicken & Naan', calories: 760, portion: '1 serving', notes: 'Weekend lunch', recipeId: 'seed_butter_chicken' },
    { id: 'm13', daysBeforeMonday: 8, mealType: 'snack', name: 'Sabudana Vada', calories: 310, portion: '3 vadas', notes: 'With mint chutney', recipeId: 'seed_sabudana_vada' },
    { id: 'm14', daysBeforeMonday: 8, mealType: 'dinner', name: 'Lasooni Dal Palak & Rice', calories: 530, portion: '1 bowl', notes: '', recipeId: 'seed_dal_palak' },
    { id: 'm15', daysBeforeMonday: 6, mealType: 'breakfast', name: 'Masala Poha', calories: 340, portion: '1 plate', notes: '', recipeId: 'seed_masala_poha' },
    { id: 'm16', daysBeforeMonday: 6, mealType: 'lunch', name: 'Punjabi Lobia Masala', calories: 510, portion: '1 bowl', notes: '', recipeId: 'seed_lobia_masala' },
    { id: 'm17', daysBeforeMonday: 6, mealType: 'snack', name: 'Hara Bhara Kabab', calories: 250, portion: '3 patties', notes: '', recipeId: 'seed_hara_bhara_kabab' },
    { id: 'm18', daysBeforeMonday: 6, mealType: 'dinner', name: 'Tandoori Chicken & Salad', calories: 540, portion: '1 serving', notes: '', recipeId: 'seed_tandoori_chicken' },
    { id: 'm19', daysBeforeMonday: 5, mealType: 'breakfast', name: 'Moong Dal Chilla', calories: 350, portion: '2 chillas', notes: '', recipeId: 'seed_moong_dal_chilla' },
    { id: 'm20', daysBeforeMonday: 5, mealType: 'lunch', name: 'Spiced Soya Chunks Pulao', calories: 560, portion: '1 bowl', notes: '', recipeId: 'seed_soya_pulao' },
    { id: 'm21', daysBeforeMonday: 5, mealType: 'dinner', name: 'Kadai Paneer & 2 Rotis', calories: 610, portion: '1 serving', notes: '', recipeId: 'seed_kadai_paneer' },
    { id: 'm22', daysBeforeMonday: 3, mealType: 'breakfast', name: 'Khaman Dhokla', calories: 310, portion: '4 pieces', notes: '', recipeId: 'seed_khaman_dhokla' },
    { id: 'm23', daysBeforeMonday: 3, mealType: 'lunch', name: 'South Indian Curd Rice', calories: 470, portion: '1 bowl', notes: '', recipeId: 'seed_curd_rice' },
    { id: 'm24', daysBeforeMonday: 3, mealType: 'snack', name: 'Butter Masala Corn Chaat', calories: 210, portion: '1 cup', notes: '', recipeId: 'seed_masala_corn' },
    { id: 'm25', daysBeforeMonday: 3, mealType: 'dinner', name: 'Lemon Herb Seared Salmon', calories: 590, portion: '1 fillet', notes: '', recipeId: 'seed_salmon_herb' },
    { id: 'm26', daysBeforeMonday: 2, mealType: 'breakfast', name: 'Idli Sambar', calories: 360, portion: '3 idlis', notes: '', recipeId: 'seed_idli_sambar' },
    { id: 'm27', daysBeforeMonday: 2, mealType: 'lunch', name: 'Pav Bhaji', calories: 640, portion: '2 pavs', notes: 'Saturday treat', recipeId: 'seed_pav_bhaji' },
    { id: 'm28', daysBeforeMonday: 2, mealType: 'dinner', name: 'Dal Makhani & Jeera Rice', calories: 680, portion: '1 serving', notes: '', recipeId: 'seed_dal_makhani' },
  ];

  const earlierLogs = earlierTemplates
    .map((entry) => ({
      entry,
      date: addDays(monday, -entry.daysBeforeMonday),
    }))
    .filter(
      ({ date }) =>
        date >= monthStart &&
        getMonthKey(date) === anchorMonthKey &&
        date < monday &&
        date <= anchorDateStr,
    )
    .map(({ entry, date }) => {
      const entryWeekKey = getWeekKey(date);
      return {
        id: `seed_cal_${entryWeekKey}_${entry.id}`,
        weekKey: entryWeekKey,
        date,
        mealType: entry.mealType,
        name: entry.name,
        calories: entry.calories,
        portion: entry.portion,
        notes: entry.notes,
        recipeId: entry.recipeId,
      };
    });

  return [...earlierLogs, ...currentWeekLogs];
}

export function buildResolvedSampleDataset(anchorDateStr: string) {
  return {
    version: RAW_SAMPLES.version,
    weekKey: getWeekKey(getWeekStart(anchorDateStr)),
    description: RAW_SAMPLES.description,
    recipes: SEED_RECIPES,
    mealSlots: buildSeedMealSlots(anchorDateStr),
    customGroceryItems: buildSeedCustomItems(anchorDateStr),
  };
}
