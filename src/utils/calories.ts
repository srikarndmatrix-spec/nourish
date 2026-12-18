import {
  MEAL_TYPE_LABELS,
  SCHEMA_LIMITS,
  type CalorieLog,
  type GroceryCategory,
  type MealType,
  type Recipe,
} from '../types/planner';
import {
  formatFullDay,
  formatMonthYear,
  getMonthKey,
  getMonthStart,
  type WeekDay,
} from './calendar';

const MEAL_ORDER: Record<MealType, number> = {
  breakfast: 0,
  lunch: 1,
  dinner: 2,
  snack: 3,
};

export interface CalorieBalanceStatus {
  consumed: number;
  target: number;
  difference: number; // positive = remaining, negative = over
  percent: number; // 0..100+
  clampedPercent: number; // 0..100
  tone: 'neutral' | 'on-track' | 'slightly-over' | 'over';
  label: string;
}

export interface DayCalorieSummary {
  date: string;
  total: number;
  entryCount: number;
  byMealType: Record<MealType, number>;
  entries: CalorieLog[];
  status: CalorieBalanceStatus;
}

export interface WeekCalorieDayBucket {
  day: WeekDay;
  total: number;
  entryCount: number;
  entries: CalorieLog[];
}

export interface WeekCalorieSummary {
  total: number;
  target: number;
  entryCount: number;
  loggedDays: number;
  averagePerLoggedDay: number;
  averagePerDay: number;
  days: WeekCalorieDayBucket[];
  highestDayTotal: number;
  chartMax: number;
  status: CalorieBalanceStatus;
}

export interface MonthCalorieSummary {
  monthKey: string;
  monthStart: string;
  monthLabel: string;
  daysInMonth: number;
  total: number;
  target: number;
  entryCount: number;
  loggedDays: number;
  averagePerLoggedDay: number;
  averagePerDay: number;
  days: WeekCalorieDayBucket[];
  highestDayTotal: number;
  chartMax: number;
  status: CalorieBalanceStatus;
}

export function clampCalorieGoal(value: number): number {
  if (!Number.isFinite(value)) return 2000;
  return Math.max(
    SCHEMA_LIMITS.CALORIE_GOAL_MIN,
    Math.min(SCHEMA_LIMITS.CALORIE_GOAL_MAX, Math.round(value)),
  );
}

export function formatKcal(value: number): string {
  return `${Math.round(value).toLocaleString('en-US')} kcal`;
}

export function getCalorieStatus(
  consumed: number,
  target: number,
  periodLabel: string,
): CalorieBalanceStatus {
  const safeTarget = Math.max(1, Math.round(target));
  const safeConsumed = Math.max(0, Math.round(consumed));
  const difference = safeTarget - safeConsumed;
  const percent = Math.round((safeConsumed / safeTarget) * 100);
  const clampedPercent = Math.min(100, Math.max(0, percent));

  if (safeConsumed === 0) {
    return {
      consumed: safeConsumed,
      target: safeTarget,
      difference,
      percent: 0,
      clampedPercent: 0,
      tone: 'neutral',
      label: `${safeTarget.toLocaleString('en-US')} kcal remaining`,
    };
  }

  if (difference >= 0) {
    return {
      consumed: safeConsumed,
      target: safeTarget,
      difference,
      percent,
      clampedPercent,
      tone: 'on-track',
      label:
        difference === 0
          ? `Reached ${periodLabel} goal`
          : `${difference.toLocaleString('en-US')} kcal remaining`,
    };
  }

  const overBy = Math.abs(difference);
  const overRatio = overBy / safeTarget;
  return {
    consumed: safeConsumed,
    target: safeTarget,
    difference,
    percent,
    clampedPercent: 100,
    tone: overRatio > 0.15 ? 'over' : 'slightly-over',
    label: `${overBy.toLocaleString('en-US')} kcal over ${periodLabel} goal`,
  };
}

export function sortCalorieLogs(logs: CalorieLog[]): CalorieLog[] {
  return [...logs].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const mealDiff = MEAL_ORDER[a.mealType] - MEAL_ORDER[b.mealType];
    if (mealDiff !== 0) return mealDiff;
    const createdA = a.createdAt ?? '';
    const createdB = b.createdAt ?? '';
    if (createdA && createdB && createdA !== createdB) {
      return createdA.localeCompare(createdB);
    }
    return a.name.localeCompare(b.name);
  });
}

export function summarizeDayCalories(
  logs: CalorieLog[],
  date: string,
  dailyGoal: number,
): DayCalorieSummary {
  const byMealType: Record<MealType, number> = {
    breakfast: 0,
    lunch: 0,
    dinner: 0,
    snack: 0,
  };
  const entries = sortCalorieLogs(logs.filter((entry) => entry.date === date));
  let total = 0;
  for (const entry of entries) {
    const kcal = Math.max(0, Math.round(entry.calories));
    total += kcal;
    byMealType[entry.mealType] += kcal;
  }

  return {
    date,
    total,
    entryCount: entries.length,
    byMealType,
    entries,
    status: getCalorieStatus(total, dailyGoal, 'daily'),
  };
}

export function summarizeWeekCalories(
  logs: CalorieLog[],
  weekDays: WeekDay[],
  dailyGoal: number,
): WeekCalorieSummary {
  const byDate = new Map<string, CalorieLog[]>();
  for (const day of weekDays) {
    byDate.set(day.date, []);
  }

  for (const entry of logs) {
    const bucket = byDate.get(entry.date);
    if (bucket) {
      bucket.push(entry);
    }
  }

  let total = 0;
  let entryCount = 0;
  let loggedDays = 0;
  let highestDayTotal = 0;

  const days: WeekCalorieDayBucket[] = weekDays.map((day) => {
    const entries = sortCalorieLogs(byDate.get(day.date) ?? []);
    const dayTotal = entries.reduce((sum, item) => sum + Math.max(0, Math.round(item.calories)), 0);
    total += dayTotal;
    entryCount += entries.length;
    if (dayTotal > 0) loggedDays += 1;
    if (dayTotal > highestDayTotal) highestDayTotal = dayTotal;
    return {
      day,
      total: dayTotal,
      entryCount: entries.length,
      entries,
    };
  });

  const weeklyTarget = dailyGoal * 7;
  const rawMax = Math.max(dailyGoal * 1.15, highestDayTotal * 1.12, 1000);
  const chartMax = Math.ceil(rawMax / 250) * 250;

  return {
    total,
    target: weeklyTarget,
    entryCount,
    loggedDays,
    averagePerLoggedDay: loggedDays > 0 ? Math.round(total / loggedDays) : 0,
    averagePerDay: Math.round(total / 7),
    days,
    highestDayTotal,
    chartMax,
    status: getCalorieStatus(total, weeklyTarget, 'weekly'),
  };
}

export function summarizeMonthCalories(
  logs: CalorieLog[],
  monthDays: WeekDay[],
  dailyGoal: number,
): MonthCalorieSummary {
  const byDate = new Map<string, CalorieLog[]>();
  for (const day of monthDays) {
    byDate.set(day.date, []);
  }

  for (const entry of logs) {
    const bucket = byDate.get(entry.date);
    if (bucket) {
      bucket.push(entry);
    }
  }

  let total = 0;
  let entryCount = 0;
  let loggedDays = 0;
  let highestDayTotal = 0;

  const days: WeekCalorieDayBucket[] = monthDays.map((day) => {
    const entries = sortCalorieLogs(byDate.get(day.date) ?? []);
    const dayTotal = entries.reduce((sum, item) => sum + Math.max(0, Math.round(item.calories)), 0);
    total += dayTotal;
    entryCount += entries.length;
    if (dayTotal > 0) loggedDays += 1;
    if (dayTotal > highestDayTotal) highestDayTotal = dayTotal;
    return {
      day,
      total: dayTotal,
      entryCount: entries.length,
      entries,
    };
  });

  const anchor = monthDays[0]?.date ?? '2026-01-01';
  const daysInMonth = Math.max(1, monthDays.length);
  const monthlyTarget = dailyGoal * daysInMonth;
  const rawMax = Math.max(dailyGoal * 1.15, highestDayTotal * 1.12, 1000);
  const chartMax = Math.ceil(rawMax / 250) * 250;

  return {
    monthKey: getMonthKey(anchor),
    monthStart: getMonthStart(anchor),
    monthLabel: formatMonthYear(anchor),
    daysInMonth,
    total,
    target: monthlyTarget,
    entryCount,
    loggedDays,
    averagePerLoggedDay: loggedDays > 0 ? Math.round(total / loggedDays) : 0,
    averagePerDay: Math.round(total / daysInMonth),
    days,
    highestDayTotal,
    chartMax,
    status: getCalorieStatus(total, monthlyTarget, 'monthly'),
  };
}

// Conservative kcal per 100g/100ml baseline by grocery category for quick recipe estimates.
const CATEGORY_KCAL_PER_100G: Record<GroceryCategory, number> = {
  Produce: 45,
  'Meat & Seafood': 185,
  'Dairy & Eggs': 170,
  'Grains & Bakery': 330,
  Pantry: 220,
  'Spices & Oils': 480,
  Frozen: 120,
  Other: 120,
};

function estimateIngredientGrams(amount: number, unit: string, name: string): number {
  const u = unit.trim().toLowerCase();
  const n = name.toLowerCase();
  if (u === 'to taste' || u === 'pinch' || u === 'sprig') return 0;
  if (u === 'g' || u === 'ml') return amount;
  if (u === 'kg' || u === 'l') return amount * 1000;
  if (u === 'oz') return amount * 28.35;
  if (u === 'lb') return amount * 453.6;
  if (u === 'tsp') return amount * 4.5;
  if (u === 'tbsp') return amount * 14;
  if (u === 'cup' || u === 'cups') {
    if (/\b(puffed rice|murmura|popcorn|makhana)\b/.test(n)) {
      return amount * 22;
    }
    if (/\b(spinach|greens|kale|cilantro|coriander|parsley|lettuce|mint|fenugreek|methi|sev|boondi)\b/.test(n)) {
      return amount * 40;
    }
    if (/\b(oil|ghee|butter|cream)\b/.test(n)) return amount * 210;
    if (/\b(broth|stock|water|milk|curd|yogurt|dahi|buttermilk|chaas)\b/.test(n)) return amount * 240;
    return amount * 155;
  }
  if (u === 'clove' || u === 'cloves') return amount * 4;
  if (u === 'slice' || u === 'slices') return amount * 30;
  if (u === 'can' || u === 'cans') return amount * 240;
  if (u === 'bunch' || u === 'bunches') return amount * 60;
  if (/\b(sage|basil|leaf|leaves|cardamom pods?|cloves?)\b/.test(n)) return amount * 1.5;
  if (/\b(puri shells?|golgappas?|papdis?|crackers?)\b/.test(n)) return amount * 8;
  if (/\b(chutney)\b/.test(n)) return amount * 15;
  if (/\beggs?\b/.test(n)) return amount * 50;
  if (/\b(onions?|potatoes|potato|tomatoes|tomato|apples?|bananas?|mangoes|mango|sweet potatoes|sweet potato)\b/.test(n)) return amount * 120;
  if (/\b(chilis?|chillis?|chillies|limes?|lemons?|cardamom|bay|cinnamon|star anise|pods?|scallions?|spring onions?)\b/.test(n)) return amount * 10;
  if (/\b(roti|chapati|naan|paratha|bread|bun|pav|tortilla|dosa|idli)\b/.test(n)) return amount * 65;
  if (/\b(squash|cauliflower|cabbage)\b/.test(n)) return amount * 400;
  return amount * 85;
}

function estimateKcalPer100g(name: string, category: GroceryCategory): number {
  const n = name.toLowerCase();
  if (/\b(water|salt|ice|baking soda|baking powder|curry leaves|bay leaf|bay leaves|tea leaves|chai)\b/.test(n)) {
    return 0;
  }
  if (/\b(oil|ghee)\b/.test(n)) {
    return 880;
  }
  if (/\bbutter\b/.test(n) && !/\bbuttermilk\b/.test(n)) return 717;
  if (/\bbuttermilk\b/.test(n)) return 40;
  if (/\bcoconut (milk|cream)\b/.test(n)) return 180;
  if (/\bcoconut\b/.test(n)) return 300;
  if (/\b(cream|malai|mayo|mayonnaise)\b/.test(n)) return 260;
  if (/\b(butternut|squash|pumpkin)\b/.test(n)) return 45;
  if (/\b(cashews?|almonds?|peanuts?|walnuts?|pistachios?|hemp|chia|flax|sesame|seeds?|nuts?)\b/.test(n)) {
    return /\b(cumin|mustard|fennel|fenugreek|coriander|carom|ajwain|nigella|poppy)\b/.test(n)
      ? 350
      : 560;
  }
  if (/\b(sugar|jaggery|honey|maple|syrup)\b/.test(n)) return 360;
  if (/\b(paneer|cheese|cheddar|mozzarella|parmesan)\b/.test(n)) return 275;
  if (/\b(soya|soy|tvp|edamame)\b/.test(n)) {
    return /\bedamame\b/.test(n) ? 125 : /\bsauce\b/.test(n) ? 55 : 340;
  }
  if (/\btempeh\b/.test(n)) return 195;
  if (/\btofu\b/.test(n)) return 95;
  if (/\b(black[- ]eyed peas?|sattu|besan|chickpea flour|gram flour|lentils?|dal|chana|rajma|lobia|moong|urad|toor|masoor|beans?|chickpeas?)\b/.test(n)) {
    return /\b(canned|cooked|boiled|sprout|sprouted)\b/.test(n) ? 125 : 335;
  }
  if (/\b(rice|oats|quinoa|farro|flour|atta|pasta|rigatoni|noodles?|poha|semolina|rava|sooji|vermicelli|bread|roti|naan|paratha|makhana|puri|pav|bhatura|bhaturas|crackers?|sabudana|tapioca|papdi|papdis|idli batter|dosa batter)\b/.test(n)) {
    return /\b(cooked|boiled|batter)\b/.test(n) ? 130 : /\b(puri|bhatura|papdi|papdis)\b/.test(n) ? 380 : 350;
  }
  if (/\bsev\b/.test(n)) return 520;
  if (/\bchutney\b/.test(n)) return 110;
  if (/\b(sweet corn|corn kernels?)\b/.test(n)) return 90;
  if (/\bpomegranate\b/.test(n)) return 83;
  if (/\b(yogurt|curd|dahi|milk|labneh)\b/.test(n)) return 75;
  if (/\b(salmon|mutton|lamb|beef|pork)\b/.test(n)) return 215;
  if (/\b(chicken|fish|prawns?|shrimp|eggs?)\b/.test(n)) return 155;
  if (/\b(potato|potatoes|sweet potato)\b/.test(n)) return 82;
  if (/\b(turmeric|cumin|garam masala|chili powder|paprika|coriander powder|cardamom|pepper|clove|cinnamon|spice|masala|ginger|garlic|nutmeg|saffron)\b/.test(n)) {
    return 180;
  }
  if (/\b(broth|stock|vinegar|lemon|lime|tamarind|tomato|tomatoes|onion|onions|spinach|palak|broccoli|broccolini|cauliflower|cabbage|carrot|carrots|capsicum|cucumber|okra|bhindi|eggplant|brinjal|mushroom|mushrooms|peas|berry|berries|blueberries|cilantro|mint|sage|basil|methi)\b/.test(n)) {
    return 38;
  }
  return CATEGORY_KCAL_PER_100G[category];
}

const MEAL_FALLBACK_KCAL: Record<MealType, number> = {
  breakfast: 340,
  lunch: 480,
  dinner: 520,
  snack: 210,
};

export function estimateRecipeCaloriesPerServing(recipe: Recipe): number {
  const servings = Math.max(1, recipe.baseServings || 1);
  let totalKcal = 0;
  for (const ing of recipe.ingredients) {
    const grams = estimateIngredientGrams(ing.amount, ing.unit, ing.name);
    if (grams <= 0) continue;
    const per100 = estimateKcalPer100g(ing.name, ing.category);
    totalKcal += (grams / 100) * per100;
  }
  if (totalKcal <= 0) {
    return MEAL_FALLBACK_KCAL[recipe.mealType];
  }
  const perServing = totalKcal / servings;
  const clamped = Math.max(80, Math.min(1400, perServing));
  return Math.round(clamped / 10) * 10;
}

export function formatCaloriesReportText(
  weekLabel: string,
  daySummary: DayCalorieSummary,
  weekSummary: WeekCalorieSummary,
  dailyGoal: number,
  monthSummary?: MonthCalorieSummary,
): string {
  const lines: string[] = [
    `Nourish Calorie Log — ${weekLabel}`,
    '',
    `Daily (${formatFullDay(daySummary.date)}): ${daySummary.total.toLocaleString('en-US')} / ${dailyGoal.toLocaleString('en-US')} kcal (${daySummary.status.label})`,
  ];

  if (daySummary.entries.length === 0) {
    lines.push('  No entries logged.');
  } else {
    for (const entry of daySummary.entries) {
      const details = [
        MEAL_TYPE_LABELS[entry.mealType],
        entry.portion || null,
        entry.notes || null,
      ]
        .filter(Boolean)
        .join(' · ');
      lines.push(`  - ${entry.name} (${details}): ${entry.calories.toLocaleString('en-US')} kcal`);
    }
  }

  lines.push('');
  lines.push(
    `Weekly (${weekLabel}): ${weekSummary.total.toLocaleString('en-US')} / ${weekSummary.target.toLocaleString('en-US')} kcal (${weekSummary.status.label})`,
  );
  if (weekSummary.loggedDays > 0) {
    lines.push(
      `  Average per logged day: ${weekSummary.averagePerLoggedDay.toLocaleString('en-US')} kcal (${weekSummary.loggedDays} of 7 days logged)`,
    );
  }
  for (const bucket of weekSummary.days) {
    lines.push(
      `  ${bucket.day.weekdayShort}, ${bucket.day.monthShort} ${bucket.day.dayNumber}: ${bucket.total > 0 ? formatKcal(bucket.total) : '—'}`,
    );
  }

  if (monthSummary) {
    lines.push('');
    lines.push(
      `Monthly (${monthSummary.monthLabel}): ${monthSummary.total.toLocaleString('en-US')} / ${monthSummary.target.toLocaleString('en-US')} kcal (${monthSummary.status.label})`,
    );
    if (monthSummary.loggedDays > 0) {
      lines.push(
        `  Average per logged day: ${monthSummary.averagePerLoggedDay.toLocaleString('en-US')} kcal (${monthSummary.loggedDays} of ${monthSummary.daysInMonth} days logged)`,
      );
    } else {
      lines.push('  No entries logged this month.');
    }
  }

  return lines.join('\n').trim();
}
