import importedImagesRaw from '../data/importedImages.json';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type GroceryCategory =
  | 'Produce'
  | 'Meat & Seafood'
  | 'Dairy & Eggs'
  | 'Grains & Bakery'
  | 'Pantry'
  | 'Spices & Oils'
  | 'Frozen'
  | 'Other';

export type AppView = 'planner' | 'recipes' | 'favorites' | 'grocery' | 'calories' | 'settings';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AppLanguage = 'en' | 'hi' | 'te' | 'es' | 'fr';

export const DEFAULT_THEME: ThemeMode = 'light';
export const DEFAULT_LANGUAGE: AppLanguage = 'en';

export const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system'] as const;

export const APP_LANGUAGES: ReadonlyArray<{
  code: AppLanguage;
  label: string;
  nativeLabel: string;
}> = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
];

export interface Ingredient {
  id: string;
  name: string;
  amount: number;
  unit: string;
  category: GroceryCategory;
}

export interface Recipe {
  id: string;
  title: string;
  description: string;
  mealType: MealType;
  baseServings: number;
  prepMinutes: number;
  cookMinutes: number;
  imageKey: string;
  isFavorite: boolean;
  ingredients: Ingredient[];
  steps: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface MealSlot {
  id: string;
  weekKey: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  recipeId: string;
  servings: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomGroceryItem {
  id: string;
  weekKey: string;
  name: string;
  quantity: string;
  category: GroceryCategory;
  checked: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CalorieLog {
  id: string;
  weekKey: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  name: string;
  calories: number;
  portion: string;
  notes: string;
  recipeId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CalorieLogInput {
  date: string;
  mealType: MealType;
  name: string;
  calories: number;
  portion: string;
  notes: string;
  recipeId?: string;
}

export const DEFAULT_DAILY_CALORIE_GOAL = 2000;

export interface GrocerySource {
  recipeTitle: string;
  dayLabel: string;
  mealType: MealType;
  servings: number;
  formattedAmount: string;
}

export interface CompiledGroceryItem {
  key: string;
  name: string;
  amount: number;
  unit: string;
  formattedQuantity: string;
  category: GroceryCategory;
  sources: GrocerySource[];
}

export interface GroceryCategoryGroup {
  category: GroceryCategory;
  items: CompiledGroceryItem[];
  customItems: CustomGroceryItem[];
}

export interface RecipeFormInput {
  title: string;
  description: string;
  mealType: MealType;
  baseServings: number;
  prepMinutes: number;
  cookMinutes: number;
  imageKey: string;
  isFavorite: boolean;
  ingredients: Array<{
    id: string;
    name: string;
    amount: string;
    unit: string;
    category: GroceryCategory;
  }>;
  steps: string[];
}

export interface ValidationErrors {
  title?: string;
  description?: string;
  baseServings?: string;
  prepMinutes?: string;
  cookMinutes?: string;
  ingredients?: string;
  ingredientRows?: Record<string, string>;
  steps?: string;
}

// Validation limits synchronized verbatim with firebase-blueprint.json & firestore.rules
export const SCHEMA_LIMITS = {
  TITLE_MAX: 100,
  DESCRIPTION_MAX: 280,
  DISPLAY_NAME_MAX: 80,
  IMAGE_KEY_MAX: 64,
  INGREDIENT_NAME_MAX: 100,
  INGREDIENT_UNIT_MAX: 24,
  INGREDIENT_MAX_COUNT: 40,
  INGREDIENT_MAX_AMOUNT: 100000,
  STEP_MAX_LENGTH: 500,
  STEP_MAX_COUNT: 30,
  SERVINGS_MIN: 1,
  SERVINGS_MAX: 24,
  MINUTES_MIN: 0,
  MINUTES_MAX: 360,
  CHECKED_KEYS_MAX: 200,
  CUSTOM_QTY_MAX: 40,
  CALORIE_NAME_MAX: 100,
  CALORIE_PORTION_MAX: 40,
  CALORIE_NOTES_MAX: 200,
  CALORIES_MIN: 1,
  CALORIES_MAX: 10000,
  CALORIE_GOAL_MIN: 500,
  CALORIE_GOAL_MAX: 15000,
  ID_PATTERN: /^[a-zA-Z0-9_-]{1,128}$/,
  OPTIONAL_ID_PATTERN: /^$|^[a-zA-Z0-9_-]{1,128}$/,
  IMAGE_KEY_PATTERN: /^[a-z0-9_-]{1,64}$/,
  WEEK_KEY_PATTERN: /^[0-9]{4}-W[0-9]{2}$/,
  DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
} as const;

export const MEAL_TYPES: Array<{ value: MealType; label: string }> = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snack' },
];

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

export const GROCERY_CATEGORIES: GroceryCategory[] = [
  'Produce',
  'Meat & Seafood',
  'Dairy & Eggs',
  'Grains & Bakery',
  'Pantry',
  'Spices & Oils',
  'Frozen',
  'Other',
];

export const COMMON_UNITS: string[] = [
  'g',
  'kg',
  'oz',
  'lb',
  'ml',
  'l',
  'tsp',
  'tbsp',
  'cup',
  'piece',
  'clove',
  'slice',
  'bunch',
  'can',
  'sprig',
  'pinch',
  'to taste',
];

export interface RecipeImageOption {
  key: string;
  label: string;
  src: string | null;
}

export const CURATED_RECIPE_IMAGES: RecipeImageOption[] = [
  {
    key: 'salmon-herb',
    label: 'Herb Salmon',
    src: '/src/assets/images/recipe_salmon_herb_1797567820029.jpg',
  },
  {
    key: 'shakshuka',
    label: 'Skillet Shakshuka',
    src: '/src/assets/images/recipe_shakshuka_bowl_1797567820869.jpg',
  },
  {
    key: 'chicken-farro',
    label: 'Chicken Farro Bowl',
    src: '/src/assets/images/recipe_chicken_farro_1797567821433.jpg',
  },
  {
    key: 'lentil-curry',
    label: 'Red Lentil Dal',
    src: '/src/assets/images/recipe_lentil_curry_1797567821927.jpg',
  },
  {
    key: 'overnight-oats',
    label: 'Berry Oats',
    src: '/src/assets/images/recipe_overnight_oats_1797567823338.jpg',
  },
  {
    key: 'roasted-squash',
    label: 'Squash Rigatoni',
    src: '/src/assets/images/recipe_roasted_squash_1797567823649.jpg',
  },
  {
    key: 'masala-poha',
    label: 'Masala Poha',
    src: '/src/assets/images/recipe_masala_poha_1797569483021.jpg',
  },
  {
    key: 'chana-masala',
    label: 'Chana Masala',
    src: '/src/assets/images/recipe_chana_masala_1797569484736.jpg',
  },
  {
    key: 'palak-paneer',
    label: 'Palak Paneer',
    src: '/src/assets/images/recipe_palak_paneer_1797569485388.jpg',
  },
  {
    key: 'chicken-tikka',
    label: 'Chicken Tikka',
    src: '/src/assets/images/recipe_chicken_tikka_1797569485898.jpg',
  },
  {
    key: 'veg-biryani',
    label: 'Vegetable Biryani',
    src: '/src/assets/images/recipe_veg_biryani_1797569486594.jpg',
  },
  {
    key: 'chickpea-chaat',
    label: 'Chickpea Chaat',
    src: '/src/assets/images/recipe_chickpea_chaat_1797569486953.jpg',
  },
  {
    key: 'butter-chicken',
    label: 'Butter Chicken',
    src: '/src/assets/images/recipe_butter_chicken_1797569736773.jpg',
  },
  {
    key: 'masala-dosa',
    label: 'Masala Dosa',
    src: '/src/assets/images/recipe_masala_dosa_1797569736341.jpg',
  },
  {
    key: 'dal-makhani',
    label: 'Dal Makhani',
    src: '/src/assets/images/recipe_dal_makhani_1797569737061.jpg',
  },
  {
    key: 'idli-sambar',
    label: 'Idli Sambar',
    src: '/src/assets/images/recipe_idli_sambar_1797569738405.jpg',
  },
  {
    key: 'samosa',
    label: 'Punjabi Samosa',
    src: '/src/assets/images/recipe_samosa_1797569738911.jpg',
  },
  {
    key: 'paneer-tikka',
    label: 'Paneer Tikka',
    src: '/src/assets/images/recipe_paneer_tikka_1797569739505.jpg',
  },
  {
    key: 'soya-keema',
    label: 'Soya Keema Matar',
    src: '/src/assets/images/recipe_soya_keema_1797571546910.jpg',
  },
  {
    key: 'paneer-bhurji',
    label: 'Paneer Bhurji',
    src: '/src/assets/images/recipe_paneer_bhurji_1797571547611.jpg',
  },
  {
    key: 'tofu-bhurji',
    label: 'Tofu Bhurji',
    src: '/src/assets/images/recipe_tofu_bhurji_1797571548874.jpg',
  },
  {
    key: 'moong-salad',
    label: 'Moong Sprout Salad',
    src: '/src/assets/images/recipe_moong_salad_1797571548065.jpg',
  },
  {
    key: 'yogurt-bowl',
    label: 'Greek Yogurt Bowl',
    src: '/src/assets/images/recipe_yogurt_bowl_1797571548966.jpg',
  },
  {
    key: 'tofu-edamame',
    label: 'Tofu Edamame Bowl',
    src: '/src/assets/images/recipe_tofu_edamame_1797571547239.jpg',
  },
  {
    key: 'sev-puri',
    label: 'Mumbai Sev Puri',
    src: '/src/assets/images/recipe_sev_puri_1797574444896.jpg',
  },
  {
    key: 'dahi-puri',
    label: 'Dahi Puri',
    src: '/src/assets/images/recipe_dahi_puri_1797574570622.jpg',
  },
  {
    key: 'papdi-chaat',
    label: 'Dahi Papdi Chaat',
    src: '/src/assets/images/recipe_papdi_chaat_1797574572972.jpg',
  },
  {
    key: 'sabudana-vada',
    label: 'Sabudana Vada',
    src: '/src/assets/images/recipe_sabudana_vada_1797574446757.jpg',
  },
  {
    key: 'kothimbir-vadi',
    label: 'Kothimbir Vadi',
    src: '/src/assets/images/recipe_kothimbir_vadi_1797574572515.jpg',
  },
  {
    key: 'hara-bhara-kabab',
    label: 'Hara Bhara Kabab',
    src: '/src/assets/images/recipe_hara_bhara_kabab_1797574447869.jpg',
  },
  {
    key: 'paneer-pakora',
    label: 'Crispy Paneer Pakora',
    src: '/src/assets/images/recipe_paneer_pakora_1797574448012.jpg',
  },
  {
    key: 'bread-pakora',
    label: 'Stuffed Bread Pakora',
    src: '/src/assets/images/recipe_bread_pakora_1797574573037.jpg',
  },
  {
    key: 'mirchi-bajji',
    label: 'Hyderabadi Mirchi Bajji',
    src: '/src/assets/images/recipe_mirchi_bajji_1797574447614.jpg',
  },
  {
    key: 'khasta-kachori',
    label: 'Moong Dal Khasta Kachori',
    src: '/src/assets/images/recipe_khasta_kachori_1797574575145.jpg',
  },
  {
    key: 'kutchi-dabeli',
    label: 'Kutchi Dabeli',
    src: '/src/assets/images/recipe_kutchi_dabeli_1797574449404.jpg',
  },
  {
    key: 'khandvi',
    label: 'Gujarati Khandvi',
    src: '/src/assets/images/recipe_khandvi_1797574575583.jpg',
  },
  {
    key: 'moong-dal-pakora',
    label: 'Moong Dal Pakora',
    src: '/src/assets/images/recipe_moong_dal_pakora_1797574666188.jpg',
  },
  {
    key: 'punugulu',
    label: 'Andhra Punugulu',
    src: '/src/assets/images/recipe_punugulu_1797574667102.jpg',
  },
  {
    key: 'maddur-vada',
    label: 'Karnataka Maddur Vada',
    src: '/src/assets/images/recipe_maddur_vada_1797574668747.jpg',
  },
  {
    key: 'masala-corn',
    label: 'Butter Masala Corn Chaat',
    src: '/src/assets/images/recipe_masala_corn_1797574669488.jpg',
  },
];

export interface ImportedImageRecord {
  recipeId: string;
  key: string;
  label: string;
  src: string;
  fileTitle: string;
  author: string;
  license: string;
  sourcePage: string;
  source: string;
  width: number;
  height: number;
  bytes: number;
}

export const IMPORTED_IMAGE_RECORDS: ImportedImageRecord[] =
  importedImagesRaw as ImportedImageRecord[];

export const IMPORTED_RECIPE_IMAGES: RecipeImageOption[] = IMPORTED_IMAGE_RECORDS.map((item) => ({
  key: item.key,
  label: item.label,
  src: item.src,
}));

export const CURATED_IMAGE_KEYS = new Set<string>(CURATED_RECIPE_IMAGES.map((img) => img.key));

export const RECIPE_IMAGES: RecipeImageOption[] = [
  ...CURATED_RECIPE_IMAGES,
  {
    key: 'typographic',
    label: 'Minimal Card',
    src: null,
  },
  ...IMPORTED_RECIPE_IMAGES,
];

const RECIPE_IMAGE_MAP = new Map<string, string | null>(
  RECIPE_IMAGES.map((img) => [img.key, img.src]),
);

export function getRecipeImageSrc(imageKey: string): string | null {
  return RECIPE_IMAGE_MAP.get(imageKey) ?? null;
}
