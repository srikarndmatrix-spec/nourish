import { MEAL_TYPES, type CalorieLog, type MealSlot, type MealType, type Recipe } from '../types/planner';
import { addDays } from './calendar';

export interface MealTypeBreakdown {
  mealType: MealType;
  total: number;
  count: number;
  percent: number;
}

export interface TopLoggedFood {
  name: string;
  count: number;
  totalCalories: number;
  avgCalories: number;
}

export interface DayExtreme {
  date: string;
  total: number;
}

export interface AccountInsights {
  totalLoggedCalories: number;
  totalEntries: number;
  loggedDays: number;
  averagePerLoggedDay: number;
  daysWithinGoal: number;
  daysOverGoal: number;
  goalAdherencePercent: number;
  currentStreakDays: number;
  longestStreakDays: number;
  highestDay: DayExtreme | null;
  lowestDay: DayExtreme | null;
  byMealType: MealTypeBreakdown[];
  topFoods: TopLoggedFood[];
  recipeStats: {
    total: number;
    favorites: number;
    highProtein: number;
    indian: number;
    byMealType: Record<MealType, number>;
  };
  plannedMealsThisWeek: number;
  totalPlannedMeals: number;
}

const HIGH_PROTEIN_PATTERN = /high[- ]protein/i;
const INDIAN_PATTERN =
  /\b(indian|punjabi|gujarati|maharashtrian|bengali|kerala|hyderabadi|rajasthani|andhra|karnataka|tamil|mumbai|goan|kashmiri|bihari|sindhi|awadhi|chettinad|udupi|malabar|kolhapuri|lucknowi|konkani|assamese|odia|masala|paneer|dal|daal|biryani|dosa|idli|sambar|chaat|paratha|roti|chapati|naan|poha|upma|khichdi|tikka|tandoori|korma|vindaloo|samosa|pakora|vada|kachori|dhokla|khandvi|dabeli|puri|chole|rajma|lobia|halwa|lassi|pulao|sabzi|bhindi|aloo|gobi|baingan|palak|chilla|besan|uttapam|rasam|pongal|avial|appam|puttu|thepla|pav bhaji|kadhi|kofta|bhurji|soya keema|makhana|sattu|punugulu|bajji|kothimbir|kabab|kebab|nihari|rogan josh|butter chicken|kathi|litti|chokha|undhiyu|misal|curd rice|lemon rice|tamarind rice|bisi bele|pesarattu|moong)\b/i;

export function computeAccountInsights(
  logs: CalorieLog[],
  recipes: Recipe[],
  mealSlots: MealSlot[],
  dailyGoal: number,
  todayStr: string,
  weekKey: string,
): AccountInsights {
  const safeGoal = Math.max(1, Math.round(dailyGoal));
  const totalsByDate = new Map<string, number>();
  const mealTotals: Record<MealType, number> = {
    breakfast: 0,
    lunch: 0,
    dinner: 0,
    snack: 0,
  };
  const mealCounts: Record<MealType, number> = {
    breakfast: 0,
    lunch: 0,
    dinner: 0,
    snack: 0,
  };
  const foodMap = new Map<string, { displayName: string; count: number; totalCalories: number }>();

  let totalLoggedCalories = 0;

  for (const entry of logs) {
    const kcal = Math.max(0, Math.round(entry.calories));
    totalLoggedCalories += kcal;
    totalsByDate.set(entry.date, (totalsByDate.get(entry.date) ?? 0) + kcal);
    mealTotals[entry.mealType] = (mealTotals[entry.mealType] ?? 0) + kcal;
    mealCounts[entry.mealType] = (mealCounts[entry.mealType] ?? 0) + 1;

    const cleanName = entry.name.trim();
    if (cleanName) {
      const key = cleanName.toLowerCase();
      const existing = foodMap.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalCalories += kcal;
      } else {
        foodMap.set(key, { displayName: cleanName, count: 1, totalCalories: kcal });
      }
    }
  }

  const sortedDates = Array.from(totalsByDate.entries())
    .filter(([, total]) => total > 0)
    .sort(([a], [b]) => a.localeCompare(b));

  const loggedDays = sortedDates.length;
  let daysWithinGoal = 0;
  let daysOverGoal = 0;
  let highestDay: DayExtreme | null = null;
  let lowestDay: DayExtreme | null = null;

  for (const [date, total] of sortedDates) {
    if (total <= safeGoal) {
      daysWithinGoal += 1;
    } else {
      daysOverGoal += 1;
    }
    if (!highestDay || total > highestDay.total) {
      highestDay = { date, total };
    }
    if (!lowestDay || total < lowestDay.total) {
      lowestDay = { date, total };
    }
  }

  // Longest consecutive-day streak
  let longestStreakDays = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const [date] of sortedDates) {
    if (prevDate && addDays(prevDate, 1) === date) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreakDays) longestStreakDays = run;
    prevDate = date;
  }

  // Current streak ending today or yesterday
  const loggedDateSet = new Set(sortedDates.map(([d]) => d));
  let currentStreakDays = 0;
  let cursor = loggedDateSet.has(todayStr)
    ? todayStr
    : loggedDateSet.has(addDays(todayStr, -1))
      ? addDays(todayStr, -1)
      : null;
  while (cursor && loggedDateSet.has(cursor)) {
    currentStreakDays += 1;
    cursor = addDays(cursor, -1);
  }

  const byMealType: MealTypeBreakdown[] = MEAL_TYPES.map((m) => {
    const total = mealTotals[m.value];
    return {
      mealType: m.value,
      total,
      count: mealCounts[m.value],
      percent: totalLoggedCalories > 0 ? Math.round((total / totalLoggedCalories) * 100) : 0,
    };
  });

  const topFoods: TopLoggedFood[] = Array.from(foodMap.values())
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (b.totalCalories !== a.totalCalories) return b.totalCalories - a.totalCalories;
      return a.displayName.localeCompare(b.displayName);
    })
    .slice(0, 5)
    .map((item) => ({
      name: item.displayName,
      count: item.count,
      totalCalories: item.totalCalories,
      avgCalories: Math.round(item.totalCalories / item.count),
    }));

  const recipeByMealType: Record<MealType, number> = {
    breakfast: 0,
    lunch: 0,
    dinner: 0,
    snack: 0,
  };
  let favorites = 0;
  let highProtein = 0;
  let indian = 0;

  for (const r of recipes) {
    if (r.isFavorite) favorites += 1;
    const text = `${r.title} ${r.description}`;
    if (HIGH_PROTEIN_PATTERN.test(text)) highProtein += 1;
    if (INDIAN_PATTERN.test(text)) indian += 1;
    if (r.mealType in recipeByMealType) {
      recipeByMealType[r.mealType] += 1;
    }
  }

  const plannedMealsThisWeek = mealSlots.filter((s) => s.weekKey === weekKey).length;

  return {
    totalLoggedCalories,
    totalEntries: logs.length,
    loggedDays,
    averagePerLoggedDay: loggedDays > 0 ? Math.round(totalLoggedCalories / loggedDays) : 0,
    daysWithinGoal,
    daysOverGoal,
    goalAdherencePercent: loggedDays > 0 ? Math.round((daysWithinGoal / loggedDays) * 100) : 0,
    currentStreakDays,
    longestStreakDays,
    highestDay,
    lowestDay,
    byMealType,
    topFoods,
    recipeStats: {
      total: recipes.length,
      favorites,
      highProtein,
      indian,
      byMealType: recipeByMealType,
    },
    plannedMealsThisWeek,
    totalPlannedMeals: mealSlots.length,
  };
}
