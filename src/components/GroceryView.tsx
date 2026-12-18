import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  GROCERY_CATEGORIES,
  MEAL_TYPE_LABELS,
  type CompiledGroceryItem,
  type CustomGroceryItem,
  type GroceryCategory,
} from '../types/planner';
import { formatWeekRange } from '../utils/calendar';
import { formatGroceryListText, groupGroceryItems } from '../utils/grocery';
import { useI18n } from '../i18n/translations';
import { validateCustomGroceryInput } from '../utils/validation';

interface GroceryViewProps {
  weekStart: string;
  weekKey: string;
  compiledItems: CompiledGroceryItem[];
  customItems: CustomGroceryItem[];
  checkedKeys: Set<string>;
  scheduledMealCount: number;
  onShiftWeek: (deltaWeeks: number) => void;
  onJumpToday: () => void;
  onToggleCompiled: (itemKey: string) => void;
  onToggleCustom: (itemId: string) => void;
  onRemoveCustom: (itemId: string) => void;
  onAddCustom: (name: string, quantity: string, category: GroceryCategory) => void;
  onUncheckAll: () => void;
  onClearCheckedCustom: () => void;
  onGoToPlanner: () => void;
  accountFooter: React.ReactNode;
}

export function GroceryView({
  weekStart,
  compiledItems,
  customItems,
  checkedKeys,
  scheduledMealCount,
  onShiftWeek,
  onJumpToday,
  onToggleCompiled,
  onToggleCustom,
  onRemoveCustom,
  onAddCustom,
  onUncheckAll,
  onClearCheckedCustom,
  onGoToPlanner,
  accountFooter,
}: GroceryViewProps) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<'all' | 'remaining' | 'checked'>('all');
  const [showSources, setShowSources] = useState(true);
  const [copied, setCopied] = useState(false);

  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('');
  const [itemCategory, setItemCategory] = useState<GroceryCategory>('Other');
  const [formError, setFormError] = useState<string | null>(null);

  const weekLabel = formatWeekRange(weekStart);

  const totalCount = compiledItems.length + customItems.length;
  const checkedCompiledCount = compiledItems.filter((i) => checkedKeys.has(i.key)).length;
  const checkedCustomCount = customItems.filter((c) => c.checked).length;
  const checkedTotal = checkedCompiledCount + checkedCustomCount;
  const remainingTotal = totalCount - checkedTotal;
  const progressPct = totalCount > 0 ? Math.round((checkedTotal / totalCount) * 100) : 0;

  const groups = useMemo(
    () => groupGroceryItems(compiledItems, customItems, checkedKeys, filter),
    [compiledItems, customItems, checkedKeys, filter],
  );

  const allGroups = useMemo(
    () => groupGroceryItems(compiledItems, customItems, checkedKeys, 'all'),
    [compiledItems, customItems, checkedKeys],
  );

  const handleAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = validateCustomGroceryInput(itemName, itemQty);
    if (!res.valid || !res.name) {
      setFormError(res.error ?? 'Enter an item name.');
      return;
    }
    setFormError(null);
    onAddCustom(res.name, res.quantity ?? '', itemCategory);
    setItemName('');
    setItemQty('');
  };

  const handleCopyList = async () => {
    const text = formatGroceryListText(weekLabel, allGroups, checkedKeys);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section aria-label="Grocery checklist" className="max-w-5xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 mb-6 border-b border-line">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-ink">
            {t('grocery.title')}
          </h1>
          <p className="text-sm text-ink-muted mt-1 tabular-nums">
            {weekLabel}
            <span aria-hidden="true"> · </span>
            Compiled from {scheduledMealCount} planned {scheduledMealCount === 1 ? 'meal' : 'meals'}
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2 print:hidden">
          <div className="inline-flex items-center bg-surface border border-line rounded-md self-start sm:self-auto">
            <button
              type="button"
              onClick={() => onShiftWeek(-1)}
              aria-label="Previous week grocery list"
              className="p-2 text-ink-secondary hover:text-ink hover:bg-surface-muted rounded-l-md transition-colors min-h-[38px]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onJumpToday}
              className="px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-muted border-x border-line transition-colors whitespace-nowrap min-h-[38px]"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => onShiftWeek(1)}
              aria-label="Next week grocery list"
              className="p-2 text-ink-secondary hover:text-ink hover:bg-surface-muted rounded-r-md transition-colors min-h-[38px]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="w-full sm:w-auto sm:min-w-[220px]">{accountFooter}</div>
        </div>
      </div>

      {/* Add Extra Item Form */}
      <form
        onSubmit={handleAddSubmit}
        noValidate
        className="bg-surface border border-line rounded-lg p-4 mb-6 print:hidden"
      >
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_140px_170px_auto] gap-3 items-end">
          <div>
            <label htmlFor="custom-item-name" className="block text-xs font-semibold text-ink-secondary mb-1">
              Add extra item
            </label>
            <input
              id="custom-item-name"
              type="text"
              value={itemName}
              onChange={(e) => {
                setItemName(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g. Sparkling water, coffee beans"
              maxLength={100}
              className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-muted focus:bg-surface focus:border-accent-ink focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="custom-item-qty" className="block text-xs font-semibold text-ink-secondary mb-1">
              Quantity
            </label>
            <input
              id="custom-item-qty"
              type="text"
              value={itemQty}
              onChange={(e) => setItemQty(e.target.value)}
              placeholder="Optional"
              maxLength={40}
              className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-muted focus:bg-surface focus:border-accent-ink focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="custom-item-category" className="block text-xs font-semibold text-ink-secondary mb-1">
              Aisle
            </label>
            <select
              id="custom-item-category"
              value={itemCategory}
              onChange={(e) => setItemCategory(e.target.value as GroceryCategory)}
              className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md text-ink focus:bg-surface focus:border-accent-ink focus:outline-none min-h-[38px]"
            >
              {GROCERY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap min-h-[38px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
        {formError && (
          <p role="alert" className="text-xs text-danger-ink mt-2">
            {formError}
          </p>
        )}
      </form>

      {totalCount === 0 ? (
        <div className="bg-surface border border-line rounded-lg py-16 px-6 text-center max-w-lg mx-auto my-8">
          <h2 className="font-display text-xl font-medium text-ink mb-2">
            Nothing on the list yet
          </h2>
          <p className="text-sm text-ink-muted leading-relaxed mb-6">
            Schedule meals onto this week&apos;s calendar and Nourish will combine every scaled ingredient by grocery aisle automatically.
          </p>
          <button
            type="button"
            onClick={onGoToPlanner}
            className="px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors"
          >
            Go to Week Plan
          </button>
        </div>
      ) : (
        <>
          {/* Progress + Controls */}
          <div className="mb-6 space-y-3 print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1.5 flex-1 max-w-md">
                <div className="flex items-baseline justify-between text-xs tabular-nums">
                  <span className="font-semibold text-ink" data-testid="grocery-progress-text">
                    {checkedTotal} of {totalCount} checked
                  </span>
                  <span className="text-ink-muted">
                    {remainingTotal} remaining · {progressPct}%
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={checkedTotal}
                  aria-valuemin={0}
                  aria-valuemax={totalCount}
                  aria-label="Grocery shopping progress"
                  className="h-1.5 w-full bg-line rounded-full overflow-hidden"
                >
                  <div
                    className="h-full bg-accent transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center flex-wrap gap-2">
                <div
                  role="group"
                  aria-label="Filter checklist items"
                  className="inline-flex items-center gap-1 p-1 bg-surface-muted rounded-md"
                >
                  {(['all', 'remaining', 'checked'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilter(tab)}
                      aria-pressed={filter === tab}
                      className={`px-3 py-1 text-xs font-semibold rounded-sm capitalize transition-colors ${
                        filter === tab
                          ? 'bg-surface text-ink shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowSources((v) => !v)}
                  aria-pressed={showSources}
                  className="px-3 py-2 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line rounded-md transition-colors whitespace-nowrap"
                >
                  {showSources ? 'Hide recipes' : 'Show recipes'}
                </button>

                <button
                  type="button"
                  onClick={handleCopyList}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line rounded-md transition-colors whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-accent-ink" aria-hidden="true" />
                      <span className="text-accent-ink">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line rounded-md transition-colors whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            {checkedTotal > 0 && (
              <div className="flex items-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={onUncheckAll}
                  className="inline-flex items-center gap-1 font-semibold text-ink-muted hover:text-ink transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Uncheck all</span>
                </button>
                {checkedCustomCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearCheckedCustom}
                    className="inline-flex items-center gap-1 font-semibold text-ink-muted hover:text-danger-ink transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove checked extras</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {groups.length === 0 ? (
            <div className="bg-surface border border-line rounded-lg py-12 px-6 text-center">
              <p className="text-sm text-ink-muted">
                {filter === 'remaining'
                  ? 'Everything on your list is checked off.'
                  : 'No items have been checked off yet.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              {groups.map((group) => {
                const count = group.items.length + group.customItems.length;
                return (
                  <div
                    key={group.category}
                    data-testid={`grocery-category-${group.category}`}
                    className="bg-surface border border-line rounded-lg overflow-hidden break-inside-avoid"
                  >
                    <div className="px-5 py-3.5 border-b border-line bg-canvas flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-lg font-medium text-ink">
                        {group.category}
                      </h2>
                      <span className="text-xs text-ink-muted tabular-nums">
                        {count} {count === 1 ? 'item' : 'items'}
                      </span>
                    </div>

                    <ul className="divide-y divide-surface-muted">
                      {group.items.map((item) => {
                        const isChecked = checkedKeys.has(item.key);
                        const inputId = `groc-${encodeURIComponent(item.key)}`;
                        return (
                          <li
                            key={item.key}
                            className="px-5 py-3 hover:bg-canvas/60 transition-colors"
                          >
                            <div className="flex items-start gap-3">
                              <input
                                id={inputId}
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => onToggleCompiled(item.key)}
                                className="mt-0.5 w-4 h-4 rounded-xs border-line-strong text-accent-ink accent-[#1F5A42] cursor-pointer shrink-0"
                              />
                              <label
                                htmlFor={inputId}
                                className="flex-1 min-w-0 cursor-pointer select-none"
                              >
                                <div className="flex items-baseline justify-between gap-3">
                                  <span
                                    className={`text-sm leading-snug ${
                                      isChecked
                                        ? 'line-through text-ink-muted'
                                        : 'text-ink font-normal'
                                    }`}
                                  >
                                    {item.name}
                                  </span>
                                  <span
                                    className={`font-mono text-xs tabular-nums shrink-0 ${
                                      isChecked ? 'line-through text-ink-muted' : 'text-ink-secondary font-medium'
                                    }`}
                                  >
                                    {item.formattedQuantity}
                                  </span>
                                </div>
                                {showSources && (
                                  <p className="text-[11px] text-ink-muted mt-1 leading-snug">
                                    {item.sources
                                      .map(
                                        (s) =>
                                          `${s.dayLabel} ${MEAL_TYPE_LABELS[s.mealType]} · ${s.recipeTitle} (${s.formattedAmount})`,
                                      )
                                      .join('  /  ')}
                                  </p>
                                )}
                              </label>
                            </div>
                          </li>
                        );
                      })}

                      {group.customItems.map((custom) => {
                        const inputId = `custom-${custom.id}`;
                        return (
                          <li
                            key={custom.id}
                            className="px-5 py-3 hover:bg-canvas/60 transition-colors"
                          >
                            <div className="flex items-start gap-3">
                              <input
                                id={inputId}
                                type="checkbox"
                                checked={custom.checked}
                                onChange={() => onToggleCustom(custom.id)}
                                className="mt-0.5 w-4 h-4 rounded-xs border-line-strong text-accent-ink accent-[#1F5A42] cursor-pointer shrink-0"
                              />
                              <label
                                htmlFor={inputId}
                                className="flex-1 min-w-0 cursor-pointer select-none"
                              >
                                <div className="flex items-baseline justify-between gap-3">
                                  <span
                                    className={`text-sm leading-snug ${
                                      custom.checked ? 'line-through text-ink-muted' : 'text-ink'
                                    }`}
                                  >
                                    {custom.name}
                                  </span>
                                  {custom.quantity && (
                                    <span
                                      className={`font-mono text-xs tabular-nums shrink-0 ${
                                        custom.checked
                                          ? 'line-through text-ink-muted'
                                          : 'text-ink-secondary font-medium'
                                      }`}
                                    >
                                      {custom.quantity}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-ink-muted mt-0.5">Added manually</p>
                              </label>
                              <button
                                type="button"
                                onClick={() => onRemoveCustom(custom.id)}
                                aria-label={`Remove ${custom.name}`}
                                className="p-1 text-ink-muted hover:text-danger-ink transition-colors shrink-0 print:hidden"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
