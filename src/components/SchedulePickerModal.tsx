import { Minus, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  MEAL_TYPES,
  MEAL_TYPE_LABELS,
  SCHEMA_LIMITS,
  type MealType,
  type Recipe,
} from '../types/planner';
import { formatFullDay, type WeekDay } from '../utils/calendar';
import { clampServings } from '../utils/scaling';
import { RecipeCover } from './RecipeCover';

export type SchedulePickerMode =
  | { kind: 'slot'; date: string; mealType: MealType }
  | { kind: 'recipe'; recipe: Recipe };

interface SchedulePickerModalProps {
  mode: SchedulePickerMode;
  recipes: Recipe[];
  weekDays: WeekDay[];
  onClose: () => void;
  onConfirm: (date: string, mealType: MealType, recipeId: string, servings: number) => void;
}

export function SchedulePickerModal({
  mode,
  recipes,
  weekDays,
  onClose,
  onConfirm,
}: SchedulePickerModalProps) {
  const initialRecipeId = mode.kind === 'recipe' ? mode.recipe.id : recipes[0]?.id ?? '';
  const initialRecipe = recipes.find((r) => r.id === initialRecipeId);

  const [selectedRecipeId, setSelectedRecipeId] = useState(initialRecipeId);
  const [selectedDate, setSelectedDate] = useState(
    mode.kind === 'slot'
      ? mode.date
      : weekDays.find((d) => d.isToday)?.date ?? weekDays[0]?.date ?? '',
  );
  const [selectedMeal, setSelectedMeal] = useState<MealType>(
    mode.kind === 'slot' ? mode.mealType : mode.recipe.mealType,
  );
  const [servings, setServings] = useState<number>(initialRecipe?.baseServings ?? 2);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSelectRecipe = (recipe: Recipe) => {
    setSelectedRecipeId(recipe.id);
    setServings(recipe.baseServings);
  };

  const canConfirm = Boolean(selectedRecipeId && selectedDate);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-picker-title"
    >
      <div
        className="fixed inset-0 bg-black/45 dark:bg-black/65 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-surface border border-line rounded-lg overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div>
            <h2 id="schedule-picker-title" className="font-display text-xl font-medium text-ink">
              {mode.kind === 'slot'
                ? `Schedule ${MEAL_TYPE_LABELS[mode.mealType]}`
                : 'Add to Week Plan'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {mode.kind === 'slot' ? formatFullDay(mode.date) : mode.recipe.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close schedule picker"
            className="p-1.5 text-ink-secondary hover:bg-surface-muted rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {mode.kind === 'slot' ? (
            recipes.length === 0 ? (
              <p className="text-sm text-ink-muted py-4 text-center">
                Add a recipe first before scheduling meals.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {recipes.map((r) => {
                  const active = r.id === selectedRecipeId;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleSelectRecipe(r)}
                      aria-pressed={active}
                      className={`w-full flex items-center gap-3 p-2 rounded-md border text-left transition-colors ${
                        active
                          ? 'bg-accent-soft border-accent-ink'
                          : 'bg-surface border-line hover:bg-canvas'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-sm overflow-hidden shrink-0 bg-surface-muted">
                        <RecipeCover
                          imageKey={r.imageKey}
                          title={r.title}
                          mealType={r.mealType}
                          compact
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-ink truncate">
                          {r.title}
                        </span>
                        <span className="block text-xs text-ink-muted tabular-nums">
                          {MEAL_TYPE_LABELS[r.mealType]} · {r.prepMinutes + r.cookMinutes} min · {r.baseServings} srv
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sched-day" className="block text-xs font-semibold text-ink-secondary mb-1">
                  Day
                </label>
                <select
                  id="sched-day"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-md text-ink min-h-[38px]"
                >
                  {weekDays.map((d) => (
                    <option key={d.date} value={d.date}>
                      {d.weekdayLong}, {d.monthShort} {d.dayNumber}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sched-meal" className="block text-xs font-semibold text-ink-secondary mb-1">
                  Meal
                </label>
                <select
                  id="sched-meal"
                  value={selectedMeal}
                  onChange={(e) => setSelectedMeal(e.target.value as MealType)}
                  className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-md text-ink min-h-[38px]"
                >
                  {MEAL_TYPES.map((mt) => (
                    <option key={mt.value} value={mt.value}>
                      {mt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-surface-muted">
            <span className="text-sm font-semibold text-ink">Servings</span>
            <div className="inline-flex items-center gap-1 bg-canvas border border-line rounded-md p-1">
              <button
                type="button"
                onClick={() => setServings((s) => clampServings(s - 1))}
                disabled={servings <= SCHEMA_LIMITS.SERVINGS_MIN}
                aria-label="Decrease scheduled servings"
                className="w-8 h-8 inline-flex items-center justify-center rounded-sm text-ink hover:bg-surface disabled:opacity-30"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-9 text-center font-mono text-sm font-medium text-ink tabular-nums">
                {servings}
              </span>
              <button
                type="button"
                onClick={() => setServings((s) => clampServings(s + 1))}
                disabled={servings >= SCHEMA_LIMITS.SERVINGS_MAX}
                aria-label="Increase scheduled servings"
                className="w-8 h-8 inline-flex items-center justify-center rounded-sm text-ink hover:bg-surface disabled:opacity-30"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-line bg-canvas flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-sm font-semibold text-ink-secondary hover:text-ink rounded-md"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => {
              onConfirm(selectedDate, selectedMeal, selectedRecipeId, servings);
              onClose();
            }}
            className="px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md disabled:opacity-40"
          >
            Add meal
          </button>
        </div>
      </div>
    </div>
  );
}
