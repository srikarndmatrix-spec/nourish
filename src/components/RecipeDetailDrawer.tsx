import {
  CalendarPlus,
  Heart,
  Minus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  MEAL_TYPES,
  MEAL_TYPE_LABELS,
  SCHEMA_LIMITS,
  type MealSlot,
  type MealType,
  type Recipe,
} from '../types/planner';
import { formatFullDay, type WeekDay } from '../utils/calendar';
import { clampServings, scaleIngredients } from '../utils/scaling';
import { RecipeCover } from './RecipeCover';

interface RecipeDetailDrawerProps {
  recipe: Recipe;
  contextSlot?: MealSlot;
  weekDays: WeekDay[];
  onClose: () => void;
  onToggleFavorite: (recipeId: string) => void;
  onEdit: (recipe: Recipe) => void;
  onDelete: (recipeId: string) => void;
  onSchedule: (date: string, mealType: MealType, recipeId: string, servings: number) => void;
  onUpdateSlotServings: (slotId: string, servings: number) => void;
}

const MULTIPLIERS = [
  { label: '0.5×', factor: 0.5 },
  { label: '1×', factor: 1 },
  { label: '2×', factor: 2 },
  { label: '3×', factor: 3 },
];

export function RecipeDetailDrawer({
  recipe,
  contextSlot,
  weekDays,
  onClose,
  onToggleFavorite,
  onEdit,
  onDelete,
  onSchedule,
  onUpdateSlotServings,
}: RecipeDetailDrawerProps) {
  const [servings, setServings] = useState<number>(
    contextSlot ? contextSlot.servings : recipe.baseServings,
  );
  const [showScheduleRow, setShowScheduleRow] = useState(false);
  const [targetDate, setTargetDate] = useState(
    weekDays.find((d) => d.isToday)?.date ?? weekDays[0]?.date ?? '',
  );
  const [targetMeal, setTargetMeal] = useState<MealType>(recipe.mealType);
  const [scheduledNotice, setScheduledNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setServings(contextSlot ? contextSlot.servings : recipe.baseServings);
    setTargetMeal(recipe.mealType);
    setConfirmDelete(false);
    setScheduledNotice(null);
  }, [recipe.id, recipe.baseServings, recipe.mealType, contextSlot]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const scaledIngredients = useMemo(
    () => scaleIngredients(recipe.ingredients, recipe.baseServings, servings),
    [recipe.ingredients, recipe.baseServings, servings],
  );

  const totalMin = recipe.prepMinutes + recipe.cookMinutes;
  const isScaled = servings !== recipe.baseServings;
  const slotChanged = contextSlot && contextSlot.servings !== servings;

  const handleConfirmSchedule = () => {
    if (!targetDate) return;
    onSchedule(targetDate, targetMeal, recipe.id, servings);
    setScheduledNotice(`Added to ${formatFullDay(targetDate)} · ${MEAL_TYPE_LABELS[targetMeal]}`);
    setShowScheduleRow(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recipe-drawer-title"
    >
      <div
        className="fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl bg-surface h-full border-l border-line flex flex-col overflow-hidden shadow-xl">
        {/* Top bar */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-3 shrink-0 bg-surface">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFavorite(recipe.id)}
              aria-pressed={recipe.isFavorite}
              aria-label={recipe.isFavorite ? 'Remove from favorites' : 'Save to favorites'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                recipe.isFavorite
                  ? 'bg-accent-soft text-accent-ink'
                  : 'text-ink-secondary hover:bg-surface-muted'
              }`}
            >
              <Heart className="w-3.5 h-3.5" fill={recipe.isFavorite ? 'currentColor' : 'none'} />
              <span>{recipe.isFavorite ? 'Saved' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={() => onEdit(recipe)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-surface-muted rounded-md transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink-muted hover:text-danger-ink hover:bg-danger-soft rounded-md transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-2 py-1 bg-danger-soft rounded-md text-xs">
                <button
                  type="button"
                  onClick={() => onDelete(recipe.id)}
                  className="px-2 py-0.5 font-semibold text-white bg-danger rounded-xs"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-1.5 py-0.5 font-semibold text-ink-secondary"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close recipe details"
            className="p-2 text-ink-secondary hover:text-ink hover:bg-surface-muted rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">
          <div className="aspect-[16/10] w-full bg-surface-muted overflow-hidden">
            <RecipeCover
              imageKey={recipe.imageKey}
              title={recipe.title}
              mealType={recipe.mealType}
            />
          </div>

          <div className="p-6 space-y-7">
            <div>
              <h2
                id="recipe-drawer-title"
                className="font-display text-3xl font-medium tracking-tight text-ink"
              >
                {recipe.title}
              </h2>
              <p className="text-sm text-ink-muted mt-2 tabular-nums">
                {MEAL_TYPE_LABELS[recipe.mealType]}
                <span aria-hidden="true"> · </span>
                Prep {recipe.prepMinutes} min
                <span aria-hidden="true"> · </span>
                Cook {recipe.cookMinutes} min
                <span aria-hidden="true"> · </span>
                Total {totalMin} min
              </p>
              {recipe.description && (
                <p className="text-sm text-ink-secondary leading-relaxed mt-3">
                  {recipe.description}
                </p>
              )}
            </div>

            {/* Dynamic Serving Scaler */}
            <div className="py-4 border-y border-line space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="block text-sm font-semibold text-ink">Servings</span>
                  <span className="block text-xs text-ink-muted tabular-nums">
                    Base recipe yields {recipe.baseServings}
                    {isScaled && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          onClick={() => setServings(recipe.baseServings)}
                          className="text-accent-ink font-semibold hover:underline"
                        >
                          Reset
                        </button>
                      </>
                    )}
                  </span>
                </div>

                <div className="inline-flex items-center gap-1 bg-canvas border border-line rounded-md p-1">
                  <button
                    type="button"
                    onClick={() => setServings((s) => clampServings(s - 1))}
                    disabled={servings <= SCHEMA_LIMITS.SERVINGS_MIN}
                    aria-label="Decrease servings"
                    className="w-8 h-8 inline-flex items-center justify-center rounded-sm text-ink hover:bg-surface disabled:opacity-30 transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span
                    data-testid="drawer-servings-value"
                    className="w-10 text-center font-mono text-base font-medium text-ink tabular-nums"
                  >
                    {servings}
                  </span>
                  <button
                    type="button"
                    onClick={() => setServings((s) => clampServings(s + 1))}
                    disabled={servings >= SCHEMA_LIMITS.SERVINGS_MAX}
                    aria-label="Increase servings"
                    className="w-8 h-8 inline-flex items-center justify-center rounded-sm text-ink hover:bg-surface disabled:opacity-30 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1">
                  {MULTIPLIERS.map((m) => {
                    const target = clampServings(recipe.baseServings * m.factor);
                    const active = servings === target;
                    return (
                      <button
                        key={m.label}
                        type="button"
                        onClick={() => setServings(target)}
                        aria-label={`Scale to ${m.label} (${target} servings)`}
                        aria-pressed={active}
                        className={`px-2.5 py-1 text-xs font-mono rounded-sm border transition-colors ${
                          active
                            ? 'bg-accent text-white border-accent-ink'
                            : 'bg-surface text-ink-secondary border-line hover:border-line-strong'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                {slotChanged && contextSlot ? (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSlotServings(contextSlot.id, servings);
                      setScheduledNotice(
                        `Updated ${formatFullDay(contextSlot.date)} ${MEAL_TYPE_LABELS[contextSlot.mealType]} to ${servings} servings`,
                      );
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap"
                  >
                    Update {formatFullDay(contextSlot.date).split(',')[0]} slot
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowScheduleRow((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-accent-ink bg-accent-soft hover:bg-accent-soft-hover rounded-md transition-colors whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add to week</span>
                  </button>
                )}
              </div>

              {showScheduleRow && (
                <div className="pt-3 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                  <select
                    aria-label="Choose day to schedule"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs bg-canvas border border-line rounded-md text-ink"
                  >
                    {weekDays.map((d) => (
                      <option key={d.date} value={d.date}>
                        {d.weekdayLong}, {d.monthShort} {d.dayNumber}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Choose meal slot"
                    value={targetMeal}
                    onChange={(e) => setTargetMeal(e.target.value as MealType)}
                    className="px-3 py-2 text-xs bg-canvas border border-line rounded-md text-ink"
                  >
                    {MEAL_TYPES.map((mt) => (
                      <option key={mt.value} value={mt.value}>
                        {mt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleConfirmSchedule}
                    className="px-4 py-2 text-xs font-semibold text-white bg-accent hover:bg-accent-hover rounded-md whitespace-nowrap"
                  >
                    Schedule ({servings} srv)
                  </button>
                </div>
              )}

              {scheduledNotice && (
                <p role="status" className="text-xs font-semibold text-accent-ink">
                  {scheduledNotice}
                </p>
              )}
            </div>

            {/* Scaled Ingredients */}
            <div>
              <div className="flex items-baseline justify-between mb-3">
                <h3 className="font-display text-xl font-medium text-ink">Ingredients</h3>
                <span className="text-xs text-ink-muted tabular-nums">
                  {scaledIngredients.length} items
                </span>
              </div>
              <ul className="divide-y divide-surface-muted border-t border-b border-line">
                {scaledIngredients.map((ing) => (
                  <li
                    key={ing.id}
                    className="py-2.5 flex items-baseline justify-between gap-4 text-sm"
                  >
                    <span className="text-ink">{ing.name}</span>
                    <span
                      className={`font-mono text-xs tabular-nums shrink-0 ${
                        isScaled ? 'text-accent-ink font-medium' : 'text-ink-secondary'
                      }`}
                    >
                      {ing.formattedQuantity}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Preparation Steps */}
            <div>
              <h3 className="font-display text-xl font-medium text-ink mb-3">
                Preparation
              </h3>
              <ol className="space-y-4">
                {recipe.steps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-3.5 text-sm leading-relaxed">
                    <span className="font-mono text-xs font-medium text-ink-muted tabular-nums pt-0.5 w-5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <p className="text-ink-secondary flex-1">{step}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
