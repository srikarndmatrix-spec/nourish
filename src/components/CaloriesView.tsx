import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useI18n } from '../i18n/translations';
import {
  MEAL_TYPES,
  MEAL_TYPE_LABELS,
  SCHEMA_LIMITS,
  type CalorieLog,
  type CalorieLogInput,
  type MealSlot,
  type MealType,
  type Recipe,
} from '../types/planner';
import {
  addDays,
  addMonths,
  formatFullDay,
  formatShortMonth,
  formatWeekRange,
  getDaysInMonth,
  getMonthDays,
  getMonthStart,
  parseDateString,
  type WeekDay,
} from '../utils/calendar';
import {
  estimateRecipeCaloriesPerServing,
  formatCaloriesReportText,
  formatKcal,
  summarizeDayCalories,
  summarizeMonthCalories,
  summarizeWeekCalories,
  type CalorieBalanceStatus,
} from '../utils/calories';
import {
  validateCalorieLogInput,
  validateDailyCalorieGoal,
  type CalorieLogValidationErrors,
} from '../utils/validation';

interface CaloriesViewProps {
  weekStart: string;
  weekDays: WeekDay[];
  todayStr: string;
  recipes: Recipe[];
  recipesById: Map<string, Recipe>;
  weekSlots: MealSlot[];
  calorieLogs: CalorieLog[];
  dailyCalorieGoal: number;
  cloudLoading: boolean;
  onShiftWeek: (deltaWeeks: number) => void;
  onJumpToday: () => void;
  onSelectWeekForDate: (dateStr: string) => void;
  onAddLog: (input: CalorieLogInput) => void;
  onUpdateLog: (logId: string, input: CalorieLogInput) => void;
  onDeleteLog: (logId: string) => void;
  onUpdateGoal: (goal: number) => void;
  accountFooter: React.ReactNode;
}

function getToneTextClass(tone: CalorieBalanceStatus['tone']): string {
  if (tone === 'on-track') return 'text-accent-ink';
  if (tone === 'slightly-over') return 'text-warning-ink';
  if (tone === 'over') return 'text-danger-ink';
  return 'text-ink-muted';
}

function getToneBarClass(tone: CalorieBalanceStatus['tone']): string {
  if (tone === 'on-track') return 'bg-accent';
  if (tone === 'slightly-over') return 'bg-warning';
  if (tone === 'over') return 'bg-danger';
  return 'bg-line-strong';
}

export function CaloriesView({
  weekStart,
  weekDays,
  todayStr,
  recipes,
  recipesById,
  weekSlots,
  calorieLogs,
  dailyCalorieGoal,
  cloudLoading,
  onShiftWeek,
  onJumpToday,
  onSelectWeekForDate,
  onAddLog,
  onUpdateLog,
  onDeleteLog,
  onUpdateGoal,
  accountFooter,
}: CaloriesViewProps) {
  const { t } = useI18n();
  const defaultDayInWeek = useMemo(() => {
    const todayMatch = weekDays.find((d) => d.date === todayStr);
    return todayMatch ? todayMatch.date : weekDays[0]?.date ?? todayStr;
  }, [weekDays, todayStr]);

  const [selectedDate, setSelectedDate] = useState<string>(defaultDayInWeek);
  const [chartScope, setChartScope] = useState<'weekly' | 'monthly'>('weekly');
  const [logScope, setLogScope] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [hoveredMonthDate, setHoveredMonthDate] = useState<string | null>(null);
  const [mealFilter, setMealFilter] = useState<'all' | MealType>('all');
  const [copied, setCopied] = useState(false);

  // Inline daily calorie goal editor
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(dailyCalorieGoal));
  const [goalError, setGoalError] = useState<string | null>(null);

  // Add / edit entry form
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [entryDate, setEntryDate] = useState<string>(defaultDayInWeek);
  const [portion, setPortion] = useState('');
  const [notes, setNotes] = useState('');
  const [recipeId, setRecipeId] = useState('');
  const [selectedRecipePick, setSelectedRecipePick] = useState('');
  const [errors, setErrors] = useState<CalorieLogValidationErrors>({});

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const pendingDateRef = useRef<string | null>(null);

  const selectDateAcrossPeriods = (dateStr: string) => {
    pendingDateRef.current = dateStr;
    setSelectedDate(dateStr);
    if (!weekDays.some((d) => d.date === dateStr)) {
      onSelectWeekForDate(dateStr);
    }
  };

  // Keep selectedDate inside the visible week when navigating weeks externally
  useEffect(() => {
    const inWeek = weekDays.some((d) => d.date === selectedDate);
    if (pendingDateRef.current) {
      if (weekDays.some((d) => d.date === pendingDateRef.current)) {
        pendingDateRef.current = null;
      }
      return;
    }
    if (!inWeek) {
      setSelectedDate(defaultDayInWeek);
    }
  }, [weekDays, selectedDate, defaultDayInWeek]);

  // Keep form date aligned with selected day unless currently editing an existing row
  useEffect(() => {
    if (!editingLogId) {
      setEntryDate(selectedDate);
    }
  }, [selectedDate, editingLogId]);

  useEffect(() => {
    if (!editingGoal) {
      setGoalDraft(String(dailyCalorieGoal));
    }
  }, [dailyCalorieGoal, editingGoal]);

  const weekLabel = formatWeekRange(weekStart);
  const selectedDayInfo = weekDays.find((d) => d.date === selectedDate);
  const selectedDayShort = selectedDayInfo
    ? `${selectedDayInfo.weekdayShort}, ${selectedDayInfo.monthShort} ${selectedDayInfo.dayNumber}`
    : formatFullDay(selectedDate);
  const selectedDayHeading = selectedDayInfo?.isToday
    ? `Today, ${selectedDayInfo.monthShort} ${selectedDayInfo.dayNumber}`
    : selectedDayInfo
      ? `${selectedDayInfo.weekdayLong}, ${selectedDayInfo.monthShort} ${selectedDayInfo.dayNumber}`
      : formatFullDay(selectedDate);

  const daySummary = useMemo(
    () => summarizeDayCalories(calorieLogs, selectedDate, dailyCalorieGoal),
    [calorieLogs, selectedDate, dailyCalorieGoal],
  );

  const weekSummary = useMemo(
    () => summarizeWeekCalories(calorieLogs, weekDays, dailyCalorieGoal),
    [calorieLogs, weekDays, dailyCalorieGoal],
  );

  const monthStart = useMemo(() => getMonthStart(selectedDate), [selectedDate]);
  const monthShort = useMemo(() => formatShortMonth(selectedDate), [selectedDate]);
  const monthDays = useMemo(() => getMonthDays(monthStart, todayStr), [monthStart, todayStr]);
  const monthSummary = useMemo(
    () => summarizeMonthCalories(calorieLogs, monthDays, dailyCalorieGoal),
    [calorieLogs, monthDays, dailyCalorieGoal],
  );

  const sortedRecipesWithKcal = useMemo(() => {
    return [...recipes]
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((recipe) => ({
        recipe,
        estimatedKcal: estimateRecipeCaloriesPerServing(recipe),
      }));
  }, [recipes]);

  const plannedForDay = useMemo(() => {
    const order: Record<MealType, number> = {
      breakfast: 0,
      lunch: 1,
      dinner: 2,
      snack: 3,
    };
    return weekSlots
      .filter((slot) => slot.date === selectedDate)
      .sort((a, b) => order[a.mealType] - order[b.mealType])
      .map((slot) => {
        const recipe = recipesById.get(slot.recipeId);
        if (!recipe) return null;
        const alreadyLogged = daySummary.entries.some(
          (e) => e.recipeId === recipe.id && e.mealType === slot.mealType,
        );
        return {
          slot,
          recipe,
          estimatedKcal: estimateRecipeCaloriesPerServing(recipe),
          alreadyLogged,
        };
      })
      .filter(
        (
          item,
        ): item is {
          slot: MealSlot;
          recipe: Recipe;
          estimatedKcal: number;
          alreadyLogged: boolean;
        } => item !== null,
      );
  }, [weekSlots, selectedDate, recipesById, daySummary.entries]);

  const filteredDayEntries = useMemo(() => {
    if (mealFilter === 'all') return daySummary.entries;
    return daySummary.entries.filter((e) => e.mealType === mealFilter);
  }, [daySummary.entries, mealFilter]);

  const filteredWeekBuckets = useMemo(() => {
    return weekSummary.days
      .map((bucket) => {
        const entries =
          mealFilter === 'all'
            ? bucket.entries
            : bucket.entries.filter((e) => e.mealType === mealFilter);
        const total = entries.reduce((sum, e) => sum + e.calories, 0);
        return { ...bucket, entries, total };
      })
      .filter((bucket) => bucket.entries.length > 0);
  }, [weekSummary.days, mealFilter]);

  const filteredMonthBuckets = useMemo(() => {
    return monthSummary.days
      .map((bucket) => {
        const entries =
          mealFilter === 'all'
            ? bucket.entries
            : bucket.entries.filter((e) => e.mealType === mealFilter);
        const total = entries.reduce((sum, e) => sum + e.calories, 0);
        return { ...bucket, entries, total };
      })
      .filter((bucket) => bucket.entries.length > 0);
  }, [monthSummary.days, mealFilter]);

  const activeMonthBucket = useMemo(() => {
    const targetDate = hoveredMonthDate ?? selectedDate;
    return monthSummary.days.find((b) => b.day.date === targetDate) ?? monthSummary.days[0];
  }, [monthSummary.days, hoveredMonthDate, selectedDate]);

  const resetForm = (keepDate = selectedDate) => {
    setEditingLogId(null);
    setName('');
    setCalories('');
    setPortion('');
    setNotes('');
    setRecipeId('');
    setSelectedRecipePick('');
    setEntryDate(keepDate);
    setErrors({});
  };

  const handleRecipePick = (pickedId: string) => {
    setSelectedRecipePick(pickedId);
    if (!pickedId) return;
    const match = sortedRecipesWithKcal.find((item) => item.recipe.id === pickedId);
    if (!match) return;
    setName(match.recipe.title);
    setCalories(String(match.estimatedKcal));
    setMealType(match.recipe.mealType);
    setPortion('1 serving');
    setRecipeId(match.recipe.id);
    setErrors({});
  };

  const handleQuickLogPlanned = (slot: MealSlot, recipe: Recipe, estimatedKcal: number) => {
    onAddLog({
      date: slot.date,
      mealType: slot.mealType,
      name: recipe.title,
      calories: estimatedKcal,
      portion: '1 serving',
      notes: '',
      recipeId: recipe.id,
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const result = validateCalorieLogInput({
      name,
      calories,
      date: entryDate,
      mealType,
      portion,
      notes,
      recipeId,
    });
    if (!result.valid || !result.sanitized) {
      setErrors(result.errors);
      return;
    }

    const payload = result.sanitized;
    if (editingLogId) {
      onUpdateLog(editingLogId, payload);
    } else {
      onAddLog(payload);
    }

    selectDateAcrossPeriods(payload.date);
    resetForm(payload.date);
  };

  const handleStartEdit = (entry: CalorieLog) => {
    setEditingLogId(entry.id);
    setName(entry.name);
    setCalories(String(entry.calories));
    setMealType(entry.mealType);
    setEntryDate(entry.date);
    setPortion(entry.portion);
    setNotes(entry.notes);
    setRecipeId(entry.recipeId);
    setSelectedRecipePick(entry.recipeId || '');
    setErrors({});
    nameInputRef.current?.focus();
    nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleGoalSubmit = (e: FormEvent) => {
    e.preventDefault();
    const check = validateDailyCalorieGoal(goalDraft);
    if (!check.valid || check.value === undefined) {
      setGoalError(check.error ?? 'Enter a valid calorie goal.');
      return;
    }
    setGoalError(null);
    onUpdateGoal(check.value);
    setEditingGoal(false);
  };

  const handleShiftMonth = (deltaMonths: number) => {
    const currentDay = parseDateString(selectedDate).getUTCDate();
    const nextMonthStart = addMonths(selectedDate, deltaMonths);
    const clampedDay = Math.min(currentDay, getDaysInMonth(nextMonthStart));
    const nextDate = addDays(nextMonthStart, clampedDay - 1);
    setHoveredMonthDate(null);
    selectDateAcrossPeriods(nextDate);
  };

  const handleSelectDay = (dateStr: string) => {
    selectDateAcrossPeriods(dateStr);
    setLogScope('daily');
  };

  const handleCopyReport = async () => {
    const text = formatCaloriesReportText(
      weekLabel,
      daySummary,
      weekSummary,
      dailyCalorieGoal,
      monthSummary,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const goalLinePct = Math.min(96, Math.max(8, (dailyCalorieGoal / weekSummary.chartMax) * 100));
  const monthGoalLinePct = Math.min(
    96,
    Math.max(8, (dailyCalorieGoal / monthSummary.chartMax) * 100),
  );

  return (
    <section aria-label="Calorie tracker" className="max-w-6xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 mb-6 border-b border-line">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-ink">
            {t('calories.title')}
          </h1>
          <p className="text-sm text-ink-muted mt-1 tabular-nums">
            {chartScope === 'monthly' ? monthSummary.monthLabel : weekLabel}
            <span aria-hidden="true"> · </span>
            {t('calories.subtitle')}
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2 print:hidden">
          <div className="inline-flex items-center bg-surface border border-line rounded-md self-start sm:self-auto">
            <button
              type="button"
              onClick={() => (chartScope === 'monthly' ? handleShiftMonth(-1) : onShiftWeek(-1))}
              aria-label={
                chartScope === 'monthly' ? 'Previous month calories' : 'Previous week calories'
              }
              className="p-2 text-ink-secondary hover:text-ink hover:bg-surface-muted rounded-l-md transition-colors min-h-[38px]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setHoveredMonthDate(null);
                pendingDateRef.current = todayStr;
                onJumpToday();
                setSelectedDate(todayStr);
              }}
              className="px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-muted border-x border-line transition-colors whitespace-nowrap min-h-[38px]"
            >
              {chartScope === 'monthly' ? 'This month' : 'This week'}
            </button>
            <button
              type="button"
              onClick={() => (chartScope === 'monthly' ? handleShiftMonth(1) : onShiftWeek(1))}
              aria-label={chartScope === 'monthly' ? 'Next month calories' : 'Next week calories'}
              className="p-2 text-ink-secondary hover:text-ink hover:bg-surface-muted rounded-r-md transition-colors min-h-[38px]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="w-full sm:w-auto sm:min-w-[220px]">{accountFooter}</div>
        </div>
      </div>

      {/* Daily, Weekly & Monthly Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch mb-6">
        {/* Daily Summary */}
        <article
          aria-label="Daily calorie summary"
          data-testid="daily-calorie-card"
          className="bg-surface border border-line rounded-lg p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-start justify-between gap-2 min-h-[28px]">
              <h2 className="font-display text-lg font-medium text-ink leading-snug min-w-0">
                Daily
                <span className="text-ink-muted font-sans text-sm font-normal">
                  {' '}
                  · {selectedDayShort}
                </span>
              </h2>

              {!editingGoal ? (
                <button
                  type="button"
                  onClick={() => {
                    setGoalDraft(String(dailyCalorieGoal));
                    setGoalError(null);
                    setEditingGoal(true);
                  }}
                  aria-label="Edit daily calorie goal"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-ink-secondary hover:text-ink whitespace-nowrap shrink-0 py-0.5 tabular-nums transition-colors"
                >
                  <span>Goal: {formatKcal(dailyCalorieGoal)}</span>
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                </button>
              ) : (
                <form onSubmit={handleGoalSubmit} noValidate className="flex items-center gap-1 shrink-0">
                  <label htmlFor="daily-calorie-goal-input" className="sr-only">
                    Daily calorie goal in kcal
                  </label>
                  <input
                    id="daily-calorie-goal-input"
                    type="number"
                    min={SCHEMA_LIMITS.CALORIE_GOAL_MIN}
                    max={SCHEMA_LIMITS.CALORIE_GOAL_MAX}
                    step={50}
                    value={goalDraft}
                    onChange={(e) => {
                      setGoalDraft(e.target.value);
                      if (goalError) setGoalError(null);
                    }}
                    className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-canvas border border-line-strong rounded-sm text-ink focus:bg-surface focus:border-accent-ink focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Save daily calorie goal"
                    className="p-1.5 text-white bg-accent hover:bg-accent-hover rounded-sm transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel editing daily calorie goal"
                    onClick={() => {
                      setEditingGoal(false);
                      setGoalError(null);
                    }}
                    className="p-1.5 text-ink-muted hover:text-ink hover:bg-surface-muted rounded-sm transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </form>
              )}
            </div>

            {goalError && (
              <p role="alert" className="text-xs text-danger-ink mt-1.5">
                {goalError}
              </p>
            )}

            <p className="mt-3 font-display text-3xl font-medium tracking-tight text-ink tabular-nums leading-none">
              <span data-testid="daily-calorie-total">
                {daySummary.total.toLocaleString('en-US')}
              </span>
              <span className="font-sans text-xs font-normal tracking-normal text-ink-muted ml-1.5">
                kcal consumed
              </span>
            </p>

            <div className="mt-3 flex items-baseline justify-between gap-2 text-xs tabular-nums">
              <span
                data-testid="daily-calorie-status"
                className={`font-semibold ${getToneTextClass(daySummary.status.tone)}`}
              >
                {daySummary.status.label}
              </span>
              <span className="font-mono text-[11px] text-ink-muted shrink-0">
                {daySummary.status.percent}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuenow={daySummary.total}
              aria-valuemin={0}
              aria-valuemax={dailyCalorieGoal}
              aria-label={`Daily calories for ${selectedDayShort}`}
              className="h-1.5 w-full bg-line rounded-full overflow-hidden mt-1.5"
            >
              <div
                className={`h-full transition-all duration-200 ${getToneBarClass(daySummary.status.tone)}`}
                style={{ width: `${daySummary.status.clampedPercent}%` }}
              />
            </div>
          </div>

          <p className="text-xs text-ink-muted mt-4 pt-3 border-t border-surface-muted tabular-nums leading-relaxed">
            Breakfast {daySummary.byMealType.breakfast.toLocaleString('en-US')}
            <span aria-hidden="true"> · </span>
            Lunch {daySummary.byMealType.lunch.toLocaleString('en-US')}
            <span aria-hidden="true"> · </span>
            Dinner {daySummary.byMealType.dinner.toLocaleString('en-US')}
            <span aria-hidden="true"> · </span>
            Snack {daySummary.byMealType.snack.toLocaleString('en-US')}
            <span aria-hidden="true"> · </span>
            {daySummary.entryCount} {daySummary.entryCount === 1 ? 'entry' : 'entries'}
          </p>
        </article>

        {/* Weekly Summary */}
        <article
          aria-label="Weekly calorie summary"
          data-testid="weekly-calorie-card"
          className="bg-surface border border-line rounded-lg p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-start justify-between gap-2 min-h-[28px]">
              <h2 className="font-display text-lg font-medium text-ink leading-snug">
                Weekly
                <span className="text-ink-muted font-sans text-sm font-normal"> · 7 days</span>
              </h2>
              <span
                data-testid="weekly-calorie-target"
                className="text-xs font-semibold text-ink-secondary whitespace-nowrap shrink-0 py-0.5 tabular-nums"
              >
                Target: {formatKcal(weekSummary.target)}
              </span>
            </div>

            <p className="mt-3 font-display text-3xl font-medium tracking-tight text-ink tabular-nums leading-none">
              <span data-testid="weekly-calorie-total">
                {weekSummary.total.toLocaleString('en-US')}
              </span>
              <span className="font-sans text-xs font-normal tracking-normal text-ink-muted ml-1.5">
                kcal consumed
              </span>
            </p>

            <div className="mt-3 flex items-baseline justify-between gap-2 text-xs tabular-nums">
              <span
                data-testid="weekly-calorie-status"
                className={`font-semibold ${getToneTextClass(weekSummary.status.tone)}`}
              >
                {weekSummary.status.label}
              </span>
              <span className="font-mono text-[11px] text-ink-muted shrink-0">
                {weekSummary.status.percent}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuenow={weekSummary.total}
              aria-valuemin={0}
              aria-valuemax={weekSummary.target}
              aria-label={`Weekly calories for ${weekLabel}`}
              className="h-1.5 w-full bg-line rounded-full overflow-hidden mt-1.5"
            >
              <div
                className={`h-full transition-all duration-200 ${getToneBarClass(weekSummary.status.tone)}`}
                style={{ width: `${weekSummary.status.clampedPercent}%` }}
              />
            </div>
          </div>

          <p className="text-xs text-ink-muted mt-4 pt-3 border-t border-surface-muted tabular-nums leading-relaxed">
            {weekSummary.loggedDays > 0 ? (
              <>
                Avg {formatKcal(weekSummary.averagePerLoggedDay)} / day
                <span aria-hidden="true"> · </span>
                {weekSummary.loggedDays} of 7 days
                <span aria-hidden="true"> · </span>
                {weekSummary.entryCount} {weekSummary.entryCount === 1 ? 'entry' : 'entries'}
              </>
            ) : (
              'No meals logged for this week yet'
            )}
          </p>
        </article>

        {/* Monthly Summary */}
        <article
          aria-label="Monthly calorie summary"
          data-testid="monthly-calorie-card"
          className="bg-surface border border-line rounded-lg p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-start justify-between gap-2 min-h-[28px]">
              <h2 className="font-display text-lg font-medium text-ink leading-snug">
                Monthly
                <span className="text-ink-muted font-sans text-sm font-normal">
                  {' '}
                  · {monthShort} ({monthSummary.daysInMonth}d)
                </span>
              </h2>
              <span
                data-testid="monthly-calorie-target"
                className="text-xs font-semibold text-ink-secondary whitespace-nowrap shrink-0 py-0.5 tabular-nums"
              >
                Target: {formatKcal(monthSummary.target)}
              </span>
            </div>

            <p className="mt-3 font-display text-3xl font-medium tracking-tight text-ink tabular-nums leading-none">
              <span data-testid="monthly-calorie-total">
                {monthSummary.total.toLocaleString('en-US')}
              </span>
              <span className="font-sans text-xs font-normal tracking-normal text-ink-muted ml-1.5">
                kcal consumed
              </span>
            </p>

            <div className="mt-3 flex items-baseline justify-between gap-2 text-xs tabular-nums">
              <span
                data-testid="monthly-calorie-status"
                className={`font-semibold ${getToneTextClass(monthSummary.status.tone)}`}
              >
                {monthSummary.status.label}
              </span>
              <span className="font-mono text-[11px] text-ink-muted shrink-0">
                {monthSummary.status.percent}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuenow={monthSummary.total}
              aria-valuemin={0}
              aria-valuemax={monthSummary.target}
              aria-label={`Monthly calories for ${monthSummary.monthLabel}`}
              className="h-1.5 w-full bg-line rounded-full overflow-hidden mt-1.5"
            >
              <div
                className={`h-full transition-all duration-200 ${getToneBarClass(monthSummary.status.tone)}`}
                style={{ width: `${monthSummary.status.clampedPercent}%` }}
              />
            </div>
          </div>

          <p className="text-xs text-ink-muted mt-4 pt-3 border-t border-surface-muted tabular-nums leading-relaxed">
            {monthSummary.loggedDays > 0 ? (
              <>
                Avg {formatKcal(monthSummary.averagePerLoggedDay)} / day
                <span aria-hidden="true"> · </span>
                {monthSummary.loggedDays} of {monthSummary.daysInMonth} days
                <span aria-hidden="true"> · </span>
                {monthSummary.entryCount} {monthSummary.entryCount === 1 ? 'entry' : 'entries'}
              </>
            ) : (
              `No meals logged in ${monthShort} yet`
            )}
          </p>
        </article>
      </div>

      {/* Interactive Weekly / Monthly Breakdown Chart */}
      <div className="bg-surface border border-line rounded-lg p-5 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-lg font-medium text-ink">
              {chartScope === 'weekly'
                ? 'Weekly Breakdown'
                : `Monthly Breakdown · ${monthSummary.monthLabel}`}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
              Dashed line shows {formatKcal(dailyCalorieGoal)} daily goal · Select a day to inspect
            </p>
          </div>

          <div
            role="group"
            aria-label="Choose weekly or monthly chart view"
            className="inline-flex items-center gap-1 p-1 bg-surface-track rounded-md self-start sm:self-auto"
          >
            {(['weekly', 'monthly'] as const).map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => {
                  setChartScope(scope);
                  setHoveredMonthDate(null);
                }}
                aria-pressed={chartScope === scope}
                className={`px-3 py-1 text-xs font-semibold rounded-sm capitalize transition-colors whitespace-nowrap ${
                  chartScope === scope
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {scope}
              </button>
            ))}
          </div>
        </div>

        {chartScope === 'weekly' ? (
          <div className="pt-6">
            <div className="relative h-36 grid grid-cols-7 gap-2 sm:gap-4">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[#9AA69F] dark:border-[#5D6B62]"
                style={{ bottom: `${goalLinePct}%` }}
              />

              {weekSummary.days.map((bucket) => {
                const isSelected = bucket.day.date === selectedDate;
                const isOver = bucket.total > dailyCalorieGoal;
                const isHighOver = bucket.total > dailyCalorieGoal * 1.15;
                const heightPct =
                  bucket.total > 0
                    ? Math.max(4, Math.min(100, (bucket.total / weekSummary.chartMax) * 100))
                    : 0;

                let barColor = 'bg-[#B9CEC3] dark:bg-[#2F5241] group-hover:bg-[#8FB09F] dark:group-hover:bg-[#3E6B55]';
                if (bucket.total === 0) {
                  barColor = 'bg-line';
                } else if (isHighOver) {
                  barColor = isSelected ? 'bg-danger' : 'bg-[#DCA5A5] dark:bg-[#7A353B] group-hover:bg-danger';
                } else if (isOver) {
                  barColor = isSelected ? 'bg-warning' : 'bg-[#D6B78D] dark:bg-[#7A5928] group-hover:bg-warning';
                } else if (isSelected) {
                  barColor = 'bg-accent';
                }

                return (
                  <button
                    key={bucket.day.date}
                    type="button"
                    onClick={() => handleSelectDay(bucket.day.date)}
                    aria-label={`Select ${bucket.day.weekdayLong}, ${bucket.day.monthShort} ${bucket.day.dayNumber}: ${bucket.total.toLocaleString('en-US')} kcal`}
                    className="group relative z-10 h-full w-full flex justify-center focus-visible:outline-2 focus-visible:outline-offset-2 rounded-t-sm"
                  >
                    <span
                      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 bg-surface px-1 rounded-xs font-mono text-[11px] leading-tight tabular-nums whitespace-nowrap ${
                        isSelected ? 'font-semibold text-ink' : 'text-ink-muted'
                      }`}
                      style={{ bottom: bucket.total > 0 ? `calc(${heightPct}% + 4px)` : '6px' }}
                    >
                      {bucket.total > 0 ? bucket.total.toLocaleString('en-US') : '—'}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`absolute bottom-0 w-full max-w-[48px] rounded-t-sm transition-colors ${barColor}`}
                      style={{ height: bucket.total > 0 ? `${heightPct}%` : '2px' }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Clickable Day Selector Labels aligned under the 7 columns */}
            <div className="grid grid-cols-7 gap-2 sm:gap-4 mt-2 pt-2 border-t border-line">
              {weekSummary.days.map((bucket) => {
                const isSelected = bucket.day.date === selectedDate;
                return (
                  <button
                    key={bucket.day.date}
                    type="button"
                    onClick={() => handleSelectDay(bucket.day.date)}
                    aria-pressed={isSelected}
                    aria-label={`${bucket.day.weekdayLong}, ${bucket.day.monthShort} ${bucket.day.dayNumber}: ${bucket.total.toLocaleString('en-US')} kcal consumed`}
                    className={`flex flex-col items-center py-1.5 px-1 rounded-md transition-colors min-h-[44px] justify-center focus-visible:outline-2 focus-visible:outline-offset-1 ${
                      isSelected
                        ? 'bg-accent-soft text-ink'
                        : 'text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    <span className={`text-xs ${isSelected ? 'font-semibold text-ink' : ''}`}>
                      {bucket.day.weekdayShort}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                      {bucket.day.dayNumber}
                    </span>
                    {bucket.day.isToday && (
                      <span className="text-[10px] font-semibold text-accent-ink leading-tight">
                        Today
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="pt-2" data-testid="monthly-breakdown-chart">
            {activeMonthBucket && (
              <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums mb-3 min-h-[20px]">
                <span className="text-ink-secondary font-medium">
                  {activeMonthBucket.day.weekdayShort}, {activeMonthBucket.day.monthShort}{' '}
                  {activeMonthBucket.day.dayNumber}
                  {activeMonthBucket.day.isToday && (
                    <span className="text-accent-ink font-semibold"> · Today</span>
                  )}
                </span>
                <span className="font-mono font-medium text-ink">
                  {activeMonthBucket.total > 0
                    ? `${formatKcal(activeMonthBucket.total)} (${activeMonthBucket.entryCount} ${activeMonthBucket.entryCount === 1 ? 'entry' : 'entries'})`
                    : 'No entries logged'}
                </span>
              </div>
            )}

            <div className="relative h-36 flex items-end gap-[3px] sm:gap-1.5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[#9AA69F] dark:border-[#5D6B62]"
                style={{ bottom: `${monthGoalLinePct}%` }}
              />

              {monthSummary.days.map((bucket) => {
                const isSelected = bucket.day.date === selectedDate;
                const isOver = bucket.total > dailyCalorieGoal;
                const isHighOver = bucket.total > dailyCalorieGoal * 1.15;
                const heightPct =
                  bucket.total > 0
                    ? Math.max(4, Math.min(100, (bucket.total / monthSummary.chartMax) * 100))
                    : 0;

                let barColor = 'bg-[#B9CEC3] dark:bg-[#2F5241] group-hover:bg-[#8FB09F] dark:group-hover:bg-[#3E6B55]';
                if (bucket.total === 0) {
                  barColor = isSelected
                    ? 'bg-[#8FB09F] dark:bg-[#3E6B55]'
                    : 'bg-line group-hover:bg-line-strong';
                } else if (isHighOver) {
                  barColor = isSelected ? 'bg-danger' : 'bg-[#DCA5A5] dark:bg-[#7A353B] group-hover:bg-danger';
                } else if (isOver) {
                  barColor = isSelected ? 'bg-warning' : 'bg-[#D6B78D] dark:bg-[#7A5928] group-hover:bg-warning';
                } else if (isSelected) {
                  barColor = 'bg-accent';
                }

                return (
                  <button
                    key={bucket.day.date}
                    type="button"
                    title={`${bucket.day.monthShort} ${bucket.day.dayNumber}: ${bucket.total > 0 ? formatKcal(bucket.total) : 'No entries'}`}
                    onMouseEnter={() => setHoveredMonthDate(bucket.day.date)}
                    onMouseLeave={() => setHoveredMonthDate(null)}
                    onFocus={() => setHoveredMonthDate(bucket.day.date)}
                    onBlur={() => setHoveredMonthDate(null)}
                    onClick={() => handleSelectDay(bucket.day.date)}
                    aria-pressed={isSelected}
                    aria-label={`Select ${bucket.day.weekdayLong}, ${bucket.day.monthShort} ${bucket.day.dayNumber}: ${bucket.total.toLocaleString('en-US')} kcal`}
                    className="group relative z-10 flex-1 h-full flex justify-center focus-visible:outline-2 focus-visible:outline-offset-1 rounded-t-xs"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute bottom-0 w-full max-w-[20px] rounded-t-[2px] transition-colors ${barColor}`}
                      style={{ height: bucket.total > 0 ? `${heightPct}%` : '2px' }}
                    />
                  </button>
                );
              })}
            </div>

            <div
              aria-hidden="true"
              className="flex gap-[3px] sm:gap-1.5 mt-2 pt-2 border-t border-line"
            >
              {monthSummary.days.map((bucket) => {
                const d = bucket.day.dayNumber;
                const isSelected = bucket.day.date === selectedDate;
                const isLast = d === monthSummary.daysInMonth;
                const showTick =
                  d === 1 || (d % 5 === 0 && monthSummary.daysInMonth - d >= 2) || isLast;
                return (
                  <div
                    key={bucket.day.date}
                    className="flex-1 flex flex-col items-center min-w-0"
                  >
                    <span
                      className={`h-0.5 w-full max-w-[14px] rounded-full mb-1 ${
                        isSelected
                          ? 'bg-accent'
                          : bucket.day.isToday
                            ? 'bg-[#8FB09F] dark:bg-[#3E6B55]'
                            : 'bg-transparent'
                      }`}
                    />
                    <span className="font-mono text-[10px] sm:text-[11px] leading-none tabular-nums text-ink-muted">
                      {showTick ? d : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Log Consumption Form */}
      <div className="bg-surface border border-line rounded-lg p-5 mb-6 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-lg font-medium text-ink">
              {editingLogId ? 'Edit logged entry' : 'Note what you consumed'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Enter any food, drink, or pick a saved recipe to estimate calories per serving.
            </p>
          </div>

          {!editingLogId && sortedRecipesWithKcal.length > 0 && (
            <div className="sm:w-64 shrink-0">
              <label htmlFor="calorie-recipe-pick" className="sr-only">
                Fill from saved recipe
              </label>
              <select
                id="calorie-recipe-pick"
                value={selectedRecipePick}
                onChange={(e) => handleRecipePick(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-canvas border border-line rounded-md text-ink focus:bg-surface focus:border-accent-ink focus:outline-none min-h-[38px]"
              >
                <option value="">Fill from recipe…</option>
                {sortedRecipesWithKcal.map(({ recipe, estimatedKcal }) => (
                  <option key={recipe.id} value={recipe.id}>
                    {recipe.title} (~{estimatedKcal} kcal)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_140px_140px_155px] gap-3 items-start">
            <div>
              <label htmlFor="calorie-name" className="block text-xs font-semibold text-ink-secondary mb-1">
                Food or meal
              </label>
              <input
                ref={nameInputRef}
                id="calorie-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="e.g. Masala paneer bhurji & 2 rotis"
                maxLength={SCHEMA_LIMITS.CALORIE_NAME_MAX}
                aria-invalid={Boolean(errors.name)}
                className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-muted focus:bg-surface focus:border-accent-ink focus:outline-none"
              />
              {errors.name && (
                <p role="alert" className="text-xs text-danger-ink mt-1">
                  {errors.name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="calorie-amount" className="block text-xs font-semibold text-ink-secondary mb-1">
                Calories (kcal)
              </label>
              <input
                id="calorie-amount"
                type="number"
                inputMode="numeric"
                min={SCHEMA_LIMITS.CALORIES_MIN}
                max={SCHEMA_LIMITS.CALORIES_MAX}
                value={calories}
                onChange={(e) => {
                  setCalories(e.target.value);
                  if (errors.calories) setErrors((prev) => ({ ...prev, calories: undefined }));
                }}
                placeholder="450"
                aria-invalid={Boolean(errors.calories)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-line rounded-md text-ink placeholder:text-ink-muted focus:bg-surface focus:border-accent-ink focus:outline-none"
              />
              {errors.calories && (
                <p role="alert" className="text-xs text-danger-ink mt-1">
                  {errors.calories}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="calorie-meal-type" className="block text-xs font-semibold text-ink-secondary mb-1">
                Meal
              </label>
              <select
                id="calorie-meal-type"
                value={mealType}
                onChange={(e) => setMealType(e.target.value as MealType)}
                className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md text-ink focus:bg-surface focus:border-accent-ink focus:outline-none min-h-[38px]"
              >
                {MEAL_TYPES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="calorie-date" className="block text-xs font-semibold text-ink-secondary mb-1">
                Date
              </label>
              <input
                id="calorie-date"
                type="date"
                value={entryDate}
                onChange={(e) => {
                  setEntryDate(e.target.value);
                  if (errors.date) setErrors((prev) => ({ ...prev, date: undefined }));
                }}
                aria-invalid={Boolean(errors.date)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-line rounded-md text-ink focus:bg-surface focus:border-accent-ink focus:outline-none min-h-[38px]"
              />
              {errors.date && (
                <p role="alert" className="text-xs text-danger-ink mt-1">
                  {errors.date}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)_auto] gap-3 items-end">
            <div>
              <label htmlFor="calorie-portion" className="block text-xs font-semibold text-ink-secondary mb-1">
                Portion
              </label>
              <input
                id="calorie-portion"
                type="text"
                value={portion}
                onChange={(e) => setPortion(e.target.value)}
                placeholder="Optional (e.g. 1 bowl)"
                maxLength={SCHEMA_LIMITS.CALORIE_PORTION_MAX}
                className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-muted focus:bg-surface focus:border-accent-ink focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="calorie-notes" className="block text-xs font-semibold text-ink-secondary mb-1">
                Notes
              </label>
              <input
                id="calorie-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional (e.g. extra curd, no sugar)"
                maxLength={SCHEMA_LIMITS.CALORIE_NOTES_MAX}
                className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-muted focus:bg-surface focus:border-accent-ink focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 justify-end">
              {editingLogId && (
                <button
                  type="button"
                  onClick={() => resetForm(selectedDate)}
                  className="px-3.5 py-2 text-sm font-semibold text-ink-secondary hover:text-ink hover:bg-surface-muted rounded-md transition-colors whitespace-nowrap min-h-[38px]"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap min-h-[38px] w-full sm:w-auto"
              >
                {editingLogId ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>Save changes</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Log calories</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Quick-log from meals planned on the selected day (separated by hairline, no nested cards) */}
        {!editingLogId && plannedForDay.length > 0 && (
          <div className="mt-5 pt-4 border-t border-line">
            <h3 className="font-sans text-xs font-semibold text-ink-secondary mb-2.5">
              Planned for {selectedDayShort}
            </h3>
            <ul className="divide-y divide-surface-muted">
              {plannedForDay.map(({ slot, recipe, estimatedKcal, alreadyLogged }) => (
                <li
                  key={slot.id}
                  className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="text-sm text-ink font-normal">{recipe.title}</span>
                    <span className="text-xs text-ink-muted ml-2 tabular-nums">
                      {MEAL_TYPE_LABELS[slot.mealType]}
                      <span aria-hidden="true"> · </span>
                      est. ~{estimatedKcal.toLocaleString('en-US')} kcal / serving
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 self-start sm:self-auto">
                    {alreadyLogged && (
                      <span className="text-xs font-semibold text-accent-ink">Logged</span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleQuickLogPlanned(slot, recipe, estimatedKcal)}
                      className="text-xs font-semibold text-accent-ink hover:text-accent-ink-hover underline-offset-4 hover:underline whitespace-nowrap py-1"
                    >
                      {alreadyLogged ? 'Log 1 more' : 'Log 1 serving'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Daily / Weekly / Monthly Consumption Log */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-line bg-canvas flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg font-medium text-ink">
            {logScope === 'daily'
              ? `Daily Log · ${selectedDayHeading}`
              : logScope === 'weekly'
                ? `Weekly Log · ${weekLabel}`
                : `Monthly Log · ${monthSummary.monthLabel}`}
          </h2>

          <div className="flex items-center flex-wrap gap-2 print:hidden">
            <div
              role="group"
              aria-label="Choose daily, weekly, or monthly log view"
              className="inline-flex items-center gap-1 p-1 bg-surface-track rounded-md"
            >
              {(['daily', 'weekly', 'monthly'] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setLogScope(scope)}
                  aria-pressed={logScope === scope}
                  className={`px-3 py-1 text-xs font-semibold rounded-sm capitalize transition-colors whitespace-nowrap ${
                    logScope === scope
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {scope}
                </button>
              ))}
            </div>

            <label htmlFor="calorie-meal-filter" className="sr-only">
              Filter log by meal type
            </label>
            <select
              id="calorie-meal-filter"
              value={mealFilter}
              onChange={(e) => setMealFilter(e.target.value as 'all' | MealType)}
              className="px-2.5 py-1.5 text-xs font-semibold text-ink-secondary bg-surface border border-line rounded-md focus:border-accent-ink focus:outline-none min-h-[34px]"
            >
              <option value="all">All meals</option>
              {MEAL_TYPES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleCopyReport()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line rounded-md transition-colors whitespace-nowrap min-h-[34px]"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-accent-ink" aria-hidden="true" />
                  <span className="text-accent-ink">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy summary</span>
                </>
              )}
            </button>
          </div>
        </div>

        {cloudLoading ? (
          <div className="p-5 space-y-3" aria-busy="true">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-11 rounded-md bg-surface-muted animate-pulse" />
            ))}
          </div>
        ) : logScope === 'daily' ? (
          filteredDayEntries.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm text-ink-muted mb-4">
                {mealFilter === 'all'
                  ? `No calories logged for ${selectedDayShort} yet.`
                  : `No ${MEAL_TYPE_LABELS[mealFilter].toLowerCase()} entries logged for ${selectedDayShort}.`}
              </p>
              {mealFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setMealFilter('all')}
                  className="text-xs font-semibold text-accent-ink hover:text-accent-ink-hover underline underline-offset-4"
                >
                  Show all meals
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => nameInputRef.current?.focus()}
                  className="px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors"
                >
                  Log first entry
                </button>
              )}
            </div>
          ) : (
            <>
              <ul className="divide-y divide-surface-muted" data-testid="daily-calorie-list">
                {filteredDayEntries.map((entry) => (
                  <CalorieEntryRow
                    key={entry.id}
                    entry={entry}
                    isEditing={editingLogId === entry.id}
                    onEdit={handleStartEdit}
                    onDelete={onDeleteLog}
                  />
                ))}
              </ul>
              <div className="px-5 py-3 bg-canvas border-t border-line flex items-baseline justify-between gap-3 text-sm tabular-nums">
                <span className="font-semibold text-ink">
                  Total consumed · {selectedDayShort}
                </span>
                <span className="font-mono font-medium text-ink">
                  {formatKcal(filteredDayEntries.reduce((sum, e) => sum + e.calories, 0))}
                </span>
              </div>
            </>
          )
        ) : logScope === 'weekly' ? (
          filteredWeekBuckets.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm text-ink-muted mb-4">
                {mealFilter === 'all'
                  ? 'No calories logged during this week yet.'
                  : `No ${MEAL_TYPE_LABELS[mealFilter].toLowerCase()} entries logged during this week.`}
              </p>
              {mealFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setMealFilter('all')}
                  className="text-xs font-semibold text-accent-ink hover:text-accent-ink-hover underline underline-offset-4"
                >
                  Show all meals
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => nameInputRef.current?.focus()}
                  className="px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors"
                >
                  Log first entry
                </button>
              )}
            </div>
          ) : (
            <>
              <div data-testid="weekly-calorie-list">
                {filteredWeekBuckets.map((bucket) => (
                  <div key={bucket.day.date} className="border-b border-line last:border-b-0">
                    <div className="px-5 py-2 bg-canvas/70 border-b border-surface-muted flex items-baseline justify-between gap-3 text-xs tabular-nums">
                      <button
                        type="button"
                        onClick={() => handleSelectDay(bucket.day.date)}
                        className="font-semibold text-ink hover:text-accent-ink transition-colors"
                      >
                        {bucket.day.weekdayLong}, {bucket.day.monthShort} {bucket.day.dayNumber}
                        {bucket.day.isToday ? ' (Today)' : ''}
                      </button>
                      <span className="font-mono text-ink-secondary font-medium">
                        {formatKcal(bucket.total)}
                      </span>
                    </div>
                    <ul className="divide-y divide-surface-muted">
                      {bucket.entries.map((entry) => (
                        <CalorieEntryRow
                          key={entry.id}
                          entry={entry}
                          isEditing={editingLogId === entry.id}
                          onEdit={handleStartEdit}
                          onDelete={onDeleteLog}
                        />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="px-5 py-3 bg-canvas border-t border-line flex items-baseline justify-between gap-3 text-sm tabular-nums">
                <span className="font-semibold text-ink">Weekly total · {weekLabel}</span>
                <span className="font-mono font-medium text-ink">
                  {formatKcal(filteredWeekBuckets.reduce((sum, b) => sum + b.total, 0))}
                </span>
              </div>
            </>
          )
        ) : filteredMonthBuckets.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm text-ink-muted mb-4">
              {mealFilter === 'all'
                ? `No calories logged in ${monthSummary.monthLabel} yet.`
                : `No ${MEAL_TYPE_LABELS[mealFilter].toLowerCase()} entries logged in ${monthSummary.monthLabel}.`}
            </p>
            {mealFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => setMealFilter('all')}
                className="text-xs font-semibold text-accent-ink hover:text-accent-ink-hover underline underline-offset-4"
              >
                Show all meals
              </button>
            ) : (
              <button
                type="button"
                onClick={() => nameInputRef.current?.focus()}
                className="px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors"
              >
                Log first entry
              </button>
            )}
          </div>
        ) : (
          <>
            <div data-testid="monthly-calorie-list">
              {filteredMonthBuckets.map((bucket) => (
                <div key={bucket.day.date} className="border-b border-line last:border-b-0">
                  <div className="px-5 py-2 bg-canvas/70 border-b border-surface-muted flex items-baseline justify-between gap-3 text-xs tabular-nums">
                    <button
                      type="button"
                      onClick={() => handleSelectDay(bucket.day.date)}
                      className="font-semibold text-ink hover:text-accent-ink transition-colors"
                    >
                      {bucket.day.weekdayLong}, {bucket.day.monthShort} {bucket.day.dayNumber}
                      {bucket.day.isToday ? ' (Today)' : ''}
                    </button>
                    <span className="font-mono text-ink-secondary font-medium">
                      {formatKcal(bucket.total)}
                    </span>
                  </div>
                  <ul className="divide-y divide-surface-muted">
                    {bucket.entries.map((entry) => (
                      <CalorieEntryRow
                        key={entry.id}
                        entry={entry}
                        isEditing={editingLogId === entry.id}
                        onEdit={handleStartEdit}
                        onDelete={onDeleteLog}
                      />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="px-5 py-3 bg-canvas border-t border-line flex items-baseline justify-between gap-3 text-sm tabular-nums">
              <span className="font-semibold text-ink">
                Monthly total · {monthSummary.monthLabel}
              </span>
              <span className="font-mono font-medium text-ink">
                {formatKcal(filteredMonthBuckets.reduce((sum, b) => sum + b.total, 0))}
              </span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

interface CalorieEntryRowProps {
  entry: CalorieLog;
  isEditing: boolean;
  onEdit: (entry: CalorieLog) => void;
  onDelete: (logId: string) => void;
}

function CalorieEntryRow({ entry, isEditing, onEdit, onDelete }: CalorieEntryRowProps) {
  const metadataParts = [
    MEAL_TYPE_LABELS[entry.mealType],
    entry.portion || null,
    entry.notes || null,
  ].filter(Boolean);

  return (
    <li
      className={`px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
        isEditing ? 'bg-accent-soft/60' : 'hover:bg-canvas/60'
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm text-ink font-normal leading-snug truncate">{entry.name}</p>
        <p className="text-xs text-ink-muted mt-0.5 leading-snug truncate">
          {metadataParts.join(' · ')}
        </p>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <span className="font-mono text-sm font-medium text-ink tabular-nums whitespace-nowrap">
          {formatKcal(entry.calories)}
        </span>
        <div className="flex items-center gap-0.5 print:hidden">
          <button
            type="button"
            onClick={() => onEdit(entry)}
            aria-label={`Edit ${entry.name}`}
            className="p-1.5 text-ink-muted hover:text-ink hover:bg-surface-muted rounded-sm transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(entry.id)}
            aria-label={`Delete ${entry.name}`}
            className="p-1.5 text-ink-muted hover:text-danger-ink hover:bg-danger-soft rounded-sm transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}
