import {
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Minus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  MEAL_TYPES,
  MEAL_TYPE_LABELS,
  SCHEMA_LIMITS,
  type MealSlot,
  type MealType,
  type Recipe,
} from '../types/planner';
import { formatWeekRange, type WeekDay } from '../utils/calendar';
import { RecipeCover } from './RecipeCover';

const DND_MIME = 'application/x-larder-drag';

interface DragPayload {
  kind: 'recipe' | 'slot';
  id: string;
}

interface WeekPlannerViewProps {
  weekStart: string;
  weekDays: WeekDay[];
  recipes: Recipe[];
  recipesById: Map<string, Recipe>;
  weekSlots: MealSlot[];
  compiledGroceryCount: number;
  cloudLoading: boolean;
  onShiftWeek: (deltaWeeks: number) => void;
  onJumpToday: () => void;
  onOpenRecipe: (recipeId: string, contextSlot?: MealSlot) => void;
  onScheduleMeal: (date: string, mealType: MealType, recipeId: string, servings: number) => void;
  onMoveSlot: (slotId: string, date: string, mealType: MealType) => void;
  onUpdateSlotServings: (slotId: string, servings: number) => void;
  onRemoveSlot: (slotId: string) => void;
  onClearWeek: () => void;
  onOpenSlotPicker: (date: string, mealType: MealType) => void;
  onOpenRecipeScheduler: (recipe: Recipe) => void;
  onOpenGroceryList: () => void;
  onOpenSampleData: () => void;
  accountFooter: React.ReactNode;
}

export function WeekPlannerView({
  weekStart,
  weekDays,
  recipes,
  recipesById,
  weekSlots,
  compiledGroceryCount,
  cloudLoading,
  onShiftWeek,
  onJumpToday,
  onOpenRecipe,
  onScheduleMeal,
  onMoveSlot,
  onUpdateSlotServings,
  onRemoveSlot,
  onClearWeek,
  onOpenSlotPicker,
  onOpenRecipeScheduler,
  onOpenGroceryList,
  onOpenSampleData,
  accountFooter,
}: WeekPlannerViewProps) {
  const [trayQuery, setTrayQuery] = useState('');
  const [trayFilter, setTrayFilter] = useState<'all' | 'favorites'>('all');
  const [dragOverCell, setDragOverCell] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const activeDragRef = useRef<DragPayload | null>(null);

  const defaultMobileDay =
    weekDays.find((d) => d.isToday)?.date ?? weekDays[0]?.date ?? '';
  const [mobileSelectedDate, setMobileSelectedDate] = useState(defaultMobileDay);

  const activeMobileDate = weekDays.some((d) => d.date === mobileSelectedDate)
    ? mobileSelectedDate
    : defaultMobileDay;

  const filteredTrayRecipes = useMemo(() => {
    const q = trayQuery.trim().toLowerCase();
    return recipes.filter((r) => {
      if (trayFilter === 'favorites' && !r.isFavorite) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.mealType.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [recipes, trayQuery, trayFilter]);

  const slotMap = useMemo(() => {
    const map = new Map<string, MealSlot>();
    for (const s of weekSlots) {
      map.set(`${s.date}::${s.mealType}`, s);
    }
    return map;
  }, [weekSlots]);

  const totalServings = useMemo(
    () => weekSlots.reduce((sum, s) => sum + s.servings, 0),
    [weekSlots],
  );

  const handleDragStartRecipe = (e: DragEvent, recipe: Recipe) => {
    const payload: DragPayload = { kind: 'recipe', id: recipe.id };
    e.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
    e.dataTransfer.setData('text/plain', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'all';
    activeDragRef.current = payload;
    setDraggingId(recipe.id);
  };

  const handleDragStartSlot = (e: DragEvent, slot: MealSlot) => {
    const payload: DragPayload = { kind: 'slot', id: slot.id };
    e.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
    e.dataTransfer.setData('text/plain', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'all';
    activeDragRef.current = payload;
    setDraggingId(slot.id);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverCell(null);
    activeDragRef.current = null;
  };

  const handleDragOverCell = (e: DragEvent, cellKey: string) => {
    e.preventDefault();
    if (dragOverCell !== cellKey) {
      setDragOverCell(cellKey);
    }
  };

  const handleDragLeaveCell = (e: DragEvent<HTMLDivElement>, cellKey: string) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    if (dragOverCell === cellKey) setDragOverCell(null);
  };

  const handleDropCell = (e: DragEvent, date: string, mealType: MealType) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverCell(null);
    setDraggingId(null);
    const raw = e.dataTransfer.getData(DND_MIME) || e.dataTransfer.getData('text/plain');
    let payload: DragPayload | null = activeDragRef.current;
    if (raw) {
      try {
        payload = JSON.parse(raw) as DragPayload;
      } catch {
        // fall back to activeDragRef
      }
    }
    activeDragRef.current = null;
    if (!payload) return;

    if (payload.kind === 'recipe') {
      const recipe = recipesById.get(payload.id);
      if (recipe) {
        onScheduleMeal(date, mealType, recipe.id, recipe.baseServings);
      }
    } else if (payload.kind === 'slot') {
      onMoveSlot(payload.id, date, mealType);
    }
  };

  const renderSlotCell = (day: WeekDay, mealType: MealType, isMobile = false) => {
    const cellKey = `${day.date}::${mealType}`;
    const slot = slotMap.get(cellKey);
    const recipe = slot ? recipesById.get(slot.recipeId) : undefined;
    const isOver = dragOverCell === cellKey;
    const isSnack = mealType === 'snack';

    return (
      <div
        key={cellKey}
        data-testid={`calendar-cell-${day.date}-${mealType}`}
        onDragEnter={(e) => handleDragOverCell(e, cellKey)}
        onDragOver={(e) => handleDragOverCell(e, cellKey)}
        onDragLeave={(e) => handleDragLeaveCell(e, cellKey)}
        onDrop={(e) => handleDropCell(e, day.date, mealType)}
        className={`group relative rounded-md transition-colors flex flex-col overflow-hidden ${
          isMobile
            ? 'min-h-[84px]'
            : isSnack
              ? 'min-h-[72px]'
              : 'min-h-[124px]'
        } ${
          isOver
            ? 'bg-accent-soft border border-dashed border-accent-ink'
            : slot
              ? 'bg-surface border border-line hover:border-line-strong'
              : 'bg-canvas/70 border border-dashed border-transparent hover:border-line-strong hover:bg-surface/80'
        }`}
      >
        {isOver && (
          <div className="absolute inset-0 z-20 bg-accent-soft/90 flex items-center justify-center text-xs font-semibold text-accent-ink pointer-events-none">
            {slot ? 'Swap here' : 'Drop here'}
          </div>
        )}
        {slot && recipe ? (
          <div
            data-testid={`scheduled-meal-${day.date}-${mealType}`}
            className={`relative flex-1 flex flex-col justify-between ${
              draggingId === slot.id ? 'opacity-45' : 'opacity-100'
            } ${draggingId && draggingId !== slot.id ? 'pointer-events-none' : ''}`}
          >
            <button
              type="button"
              onClick={() => onRemoveSlot(slot.id)}
              aria-label={`Remove ${recipe.title} from ${day.weekdayShort} ${MEAL_TYPE_LABELS[mealType]}`}
              className="absolute top-1 right-1 z-10 w-6 h-6 inline-flex items-center justify-center bg-surface/95 text-ink-secondary hover:text-danger-ink border border-line rounded-sm opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity shadow-xs"
            >
              <X className="w-3 h-3" />
            </button>

            {isMobile ? (
              <div className="flex items-center gap-3 p-2.5 pr-9 min-w-0">
                <div className="w-11 h-11 rounded-sm overflow-hidden shrink-0 bg-surface-muted">
                  <RecipeCover
                    imageKey={recipe.imageKey}
                    title={recipe.title}
                    mealType={recipe.mealType}
                    compact
                  />
                </div>
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => handleDragStartSlot(e, slot)}
                  onDragEnd={handleDragEnd}
                  onClick={() => onOpenRecipe(recipe.id, slot)}
                  className="text-left text-sm font-semibold text-ink hover:text-accent-ink leading-snug line-clamp-2 min-w-0 flex-1 transition-colors focus-visible:outline-2 rounded-xs"
                >
                  {recipe.title}
                </button>
              </div>
            ) : (
              <a
                href={`#recipe-${recipe.id}`}
                draggable
                onDragStart={(e) => handleDragStartSlot(e, slot)}
                onDragEnd={handleDragEnd}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenRecipe(recipe.id, slot);
                }}
                className="flex flex-col flex-1 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
              >
                <div className="h-10 w-full bg-surface-muted overflow-hidden shrink-0">
                  <RecipeCover
                    imageKey={recipe.imageKey}
                    title={recipe.title}
                    mealType={recipe.mealType}
                    compact
                  />
                </div>
                <div className="px-2 pt-1.5 pb-1 flex-1 min-w-0">
                  <span className="block text-xs font-semibold text-ink group-hover:text-accent-ink leading-snug line-clamp-2 transition-colors">
                    {recipe.title}
                  </span>
                </div>
              </a>
            )}

            <div className="flex items-center justify-between gap-1 px-2 py-1 border-t border-surface-muted bg-surface">
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {slot.servings} srv
              </span>
              <div className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onUpdateSlotServings(slot.id, slot.servings - 1)}
                  disabled={slot.servings <= SCHEMA_LIMITS.SERVINGS_MIN}
                  aria-label={`Decrease servings for ${recipe.title} on ${day.weekdayShort} ${MEAL_TYPE_LABELS[mealType]}`}
                  className="w-6 h-6 inline-flex items-center justify-center rounded-xs text-ink-secondary hover:bg-surface-muted hover:text-ink disabled:opacity-30 transition-colors"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSlotServings(slot.id, slot.servings + 1)}
                  disabled={slot.servings >= SCHEMA_LIMITS.SERVINGS_MAX}
                  aria-label={`Increase servings for ${recipe.title} on ${day.weekdayShort} ${MEAL_TYPE_LABELS[mealType]}`}
                  className="w-6 h-6 inline-flex items-center justify-center rounded-xs text-ink-secondary hover:bg-surface-muted hover:text-ink disabled:opacity-30 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onOpenSlotPicker(day.date, mealType)}
            aria-label={`Add ${MEAL_TYPE_LABELS[mealType]} on ${day.weekdayLong}, ${day.monthShort} ${day.dayNumber}`}
            className={`flex-1 w-full flex items-center justify-center gap-1 text-xs text-ink-muted opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 hover:text-accent-ink transition-opacity rounded-sm min-h-[44px] ${
              draggingId ? 'pointer-events-none' : ''
            }`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
        )}
      </div>
    );
  };

  const activeMobileDayObj = weekDays.find((d) => d.date === activeMobileDate) ?? weekDays[0];

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      {/* Left Recipe Tray */}
      <aside
        aria-label="Recipe tray"
        className="w-full lg:w-[280px] shrink-0 bg-surface border border-line rounded-lg flex flex-col lg:sticky lg:top-24 lg:max-h-[calc(100vh-7.5rem)]"
      >
        <div className="p-4 border-b border-line space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-medium text-ink">Recipes</h2>
            <span className="text-xs text-ink-muted tabular-nums">
              {filteredTrayRecipes.length} {filteredTrayRecipes.length === 1 ? 'dish' : 'dishes'}
            </span>
          </div>

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={trayQuery}
              onChange={(e) => setTrayQuery(e.target.value)}
              placeholder="Filter recipes…"
              aria-label="Filter recipe tray"
              className="w-full pl-8 pr-3 py-2 text-xs bg-canvas border border-line rounded-md text-ink placeholder:text-ink-muted focus:bg-surface focus:border-accent-ink focus:outline-none transition-colors"
            />
          </div>

          <div
            role="group"
            aria-label="Recipe tray filter"
            className="grid grid-cols-2 gap-1 p-1 bg-surface-muted rounded-md"
          >
            <button
              type="button"
              onClick={() => setTrayFilter('all')}
              aria-pressed={trayFilter === 'all'}
              className={`py-1.5 text-xs font-semibold rounded-sm transition-colors ${
                trayFilter === 'all'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setTrayFilter('favorites')}
              aria-pressed={trayFilter === 'favorites'}
              className={`py-1.5 text-xs font-semibold rounded-sm transition-colors ${
                trayFilter === 'favorites'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Favorites
            </button>
          </div>
        </div>

        <div className="p-2.5 overflow-y-auto flex-1 space-y-1.5 max-h-[260px] lg:max-h-none">
          {cloudLoading ? (
            <div className="space-y-2 p-1" aria-busy="true">
              {[0, 1, 2, 3].map((n) => (
                <div key={n} className="h-14 bg-surface-muted rounded-md animate-pulse" />
              ))}
            </div>
          ) : filteredTrayRecipes.length === 0 ? (
            <p className="text-xs text-ink-muted text-center py-6 px-3 leading-relaxed">
              {recipes.length === 0
                ? 'No recipes saved yet. Add one to begin dragging meals onto your week.'
                : 'No recipes match this filter.'}
            </p>
          ) : (
            filteredTrayRecipes.map((recipe) => {
              const totalMin = recipe.prepMinutes + recipe.cookMinutes;
              return (
                <div
                  key={recipe.id}
                  data-testid={`tray-recipe-${recipe.id}`}
                  className={`group flex items-center gap-1 pr-1.5 rounded-md border border-transparent hover:border-line hover:bg-canvas transition-colors ${
                    draggingId === recipe.id ? 'opacity-45' : ''
                  }`}
                >
                  <a
                    href={`#recipe-${recipe.id}`}
                    draggable
                    onDragStart={(e) => handleDragStartRecipe(e, recipe)}
                    onDragEnd={handleDragEnd}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenRecipe(recipe.id);
                    }}
                    className="flex items-center gap-2 p-2 min-w-0 flex-1 text-left cursor-grab active:cursor-grabbing focus-visible:outline-2 rounded-sm select-none"
                  >
                    <GripVertical
                      className="w-3.5 h-3.5 text-ink-muted/50 shrink-0 hidden lg:block"
                      aria-hidden="true"
                    />
                    <div className="w-9 h-9 rounded-sm overflow-hidden shrink-0 bg-surface-muted pointer-events-none">
                      <RecipeCover
                        imageKey={recipe.imageKey}
                        title={recipe.title}
                        mealType={recipe.mealType}
                        compact
                      />
                    </div>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-ink truncate group-hover:text-accent-ink transition-colors">
                        {recipe.title}
                      </span>
                      <span className="block text-[11px] text-ink-muted tabular-nums truncate">
                        {totalMin} min · {recipe.baseServings} srv
                      </span>
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenRecipeScheduler(recipe)}
                    aria-label={`Schedule ${recipe.title}`}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-sm text-ink-muted hover:text-accent-ink hover:bg-surface shrink-0 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-3 border-t border-line bg-canvas/60 rounded-b-lg">
          <p className="hidden lg:block text-[11px] text-ink-muted mb-2">
            Drag any recipe onto a day slot, or drag a scheduled meal to move it.
          </p>
          {accountFooter}
        </div>
      </aside>

      {/* Main 7-Day Calendar */}
      <section aria-label="Weekly meal calendar" className="flex-1 min-w-0 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 mb-4 border-b border-line">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-ink">
              {formatWeekRange(weekStart)}
            </h1>
            <p className="text-sm text-ink-muted mt-1 tabular-nums">
              {weekSlots.length} {weekSlots.length === 1 ? 'meal' : 'meals'} planned
              <span aria-hidden="true"> · </span>
              {totalServings} {totalServings === 1 ? 'serving' : 'servings'}
              <span aria-hidden="true"> · </span>
              <button
                type="button"
                onClick={onOpenGroceryList}
                className="text-accent-ink font-semibold hover:underline underline-offset-4"
              >
                {compiledGroceryCount} grocery {compiledGroceryCount === 1 ? 'item' : 'items'}
              </button>
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <div className="inline-flex items-center bg-surface border border-line rounded-md">
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  onShiftWeek(-1);
                }}
                aria-label="Previous week"
                className="p-2 text-ink-secondary hover:text-ink hover:bg-surface-muted rounded-l-md transition-colors min-h-[38px]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  onJumpToday();
                }}
                className="px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-muted border-x border-line transition-colors whitespace-nowrap min-h-[38px]"
              >
                This week
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  onShiftWeek(1);
                }}
                aria-label="Next week"
                className="p-2 text-ink-secondary hover:text-ink hover:bg-surface-muted rounded-r-md transition-colors min-h-[38px]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {weekSlots.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-ink-muted hover:text-danger-ink bg-surface border border-line hover:border-danger-line rounded-md transition-colors whitespace-nowrap min-h-[38px]"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear week</span>
              </button>
            )}

            {confirmClear && (
              <div className="inline-flex items-center gap-1.5 bg-danger-soft border border-danger-line rounded-md px-2.5 py-1.5 text-xs">
                <span className="text-danger-ink font-semibold">Clear all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearWeek();
                    setConfirmClear(false);
                  }}
                  className="px-2 py-1 font-semibold text-white bg-danger hover:bg-danger-hover rounded-xs"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1 font-semibold text-ink-secondary hover:text-ink"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile 7-Day Selector + Single Day View */}
        <div className="xl:hidden space-y-4">
          <div
            role="tablist"
            aria-label="Choose day of week"
            className="grid grid-cols-7 gap-1 bg-surface border border-line rounded-lg p-1.5"
          >
            {weekDays.map((day) => {
              const isSelected = day.date === activeMobileDate;
              const count = weekSlots.filter((s) => s.date === day.date).length;
              return (
                <button
                  key={day.date}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setMobileSelectedDate(day.date)}
                  className={`flex flex-col items-center justify-center py-2 px-1 rounded-md transition-colors min-h-[56px] ${
                    isSelected
                      ? 'bg-accent text-white'
                      : day.isToday
                        ? 'bg-accent-soft text-accent-ink'
                        : 'text-ink-secondary hover:bg-surface-muted'
                  }`}
                >
                  <span className="text-[11px]">{day.weekdayShort}</span>
                  <span className="text-sm font-semibold tabular-nums mt-0.5">
                    {day.dayNumber}
                  </span>
                  <span
                    className={`text-[10px] tabular-nums mt-0.5 ${
                      isSelected ? 'text-white/80' : 'text-ink-muted'
                    }`}
                  >
                    {count > 0 ? count : '–'}
                  </span>
                </button>
              );
            })}
          </div>

          {activeMobileDayObj && (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-medium text-ink">
                {activeMobileDayObj.weekdayLong}, {activeMobileDayObj.monthShort}{' '}
                {activeMobileDayObj.dayNumber}
                {activeMobileDayObj.isToday && (
                  <span className="font-sans text-xs font-semibold text-accent-ink ml-2">
                    Today
                  </span>
                )}
              </h2>
              {MEAL_TYPES.map((mt) => (
                <div key={mt.value} className="space-y-1.5">
                  <h3 className="font-sans text-xs font-semibold text-ink-muted">
                    {mt.label}
                  </h3>
                  {renderSlotCell(activeMobileDayObj, mt.value, true)}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Desktop 7-Column Calendar Grid */}
        <div className="hidden xl:block bg-surface border border-line rounded-lg overflow-hidden">
          <div className="grid grid-cols-[82px_repeat(7,minmax(0,1fr))] border-b border-line bg-canvas">
            <div className="p-3 border-r border-line" />
            {weekDays.map((day, idx) => (
              <div
                key={day.date}
                className={`px-3 py-3 text-left ${
                  idx < 6 ? 'border-r border-line' : ''
                } ${day.isToday ? 'bg-accent-soft/70' : ''}`}
              >
                <div className="flex items-baseline justify-between gap-1">
                  <span
                    className={`text-xs font-semibold ${
                      day.isToday ? 'text-accent-ink' : 'text-ink-muted'
                    }`}
                  >
                    {day.weekdayShort}
                  </span>
                  {day.isToday && (
                    <span className="text-[11px] font-semibold text-accent-ink">Today</span>
                  )}
                </div>
                <div className="text-lg font-display font-medium text-ink tabular-nums leading-tight mt-0.5">
                  {day.dayNumber}
                </div>
              </div>
            ))}
          </div>

          {MEAL_TYPES.map((mt, rowIdx) => (
            <div
              key={mt.value}
              className={`grid grid-cols-[82px_repeat(7,minmax(0,1fr))] ${
                rowIdx < MEAL_TYPES.length - 1 ? 'border-b border-line' : ''
              }`}
            >
              <div className="p-3 border-r border-line bg-canvas/50 flex items-start">
                <span className="text-xs font-semibold text-ink-muted pt-1">
                  {mt.label}
                </span>
              </div>
              {weekDays.map((day, colIdx) => (
                <div
                  key={`${day.date}-${mt.value}`}
                  className={`p-1 ${
                    colIdx < 6 ? 'border-r border-line' : ''
                  } ${day.isToday ? 'bg-accent-soft/30' : ''}`}
                >
                  {renderSlotCell(day, mt.value, false)}
                </div>
              ))}
            </div>
          ))}
        </div>

        {weekSlots.length === 0 && !cloudLoading && (
          <p className="text-sm text-ink-muted mt-4">
            This week is open. Drag recipes from the left tray, select any slot to start planning,{' '}
            <button
              type="button"
              onClick={onOpenSampleData}
              className="text-accent-ink font-semibold hover:underline underline-offset-4"
            >
              or load sample data
            </button>
            .
          </p>
        )}
      </section>
    </div>
  );
}
