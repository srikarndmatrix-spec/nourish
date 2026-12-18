import { Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  COMMON_UNITS,
  GROCERY_CATEGORIES,
  MEAL_TYPES,
  RECIPE_IMAGES,
  SCHEMA_LIMITS,
  type GroceryCategory,
  type MealType,
  type Recipe,
  type RecipeFormInput,
  type ValidationErrors,
} from '../types/planner';
import { createId } from '../utils/calendar';
import { validateRecipeInput } from '../utils/validation';

interface RecipeFormModalProps {
  initialRecipe?: Recipe | null;
  onClose: () => void;
  onSave: (
    data: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void> | void;
}

function makeEmptyIngredient() {
  return {
    id: createId('ing'),
    name: '',
    amount: '',
    unit: 'g',
    category: 'Produce' as GroceryCategory,
  };
}

function recipeToForm(recipe?: Recipe | null): RecipeFormInput {
  if (!recipe) {
    return {
      title: '',
      description: '',
      mealType: 'dinner',
      baseServings: 2,
      prepMinutes: 10,
      cookMinutes: 20,
      imageKey: 'salmon-herb',
      isFavorite: false,
      ingredients: [makeEmptyIngredient(), makeEmptyIngredient()],
      steps: [''],
    };
  }
  return {
    title: recipe.title,
    description: recipe.description,
    mealType: recipe.mealType,
    baseServings: recipe.baseServings,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    imageKey: recipe.imageKey,
    isFavorite: recipe.isFavorite,
    ingredients: recipe.ingredients.map((i) => ({
      id: i.id,
      name: i.name,
      amount: String(i.amount),
      unit: i.unit,
      category: i.category,
    })),
    steps: recipe.steps.length > 0 ? [...recipe.steps] : [''],
  };
}

export function RecipeFormModal({
  initialRecipe,
  onClose,
  onSave,
}: RecipeFormModalProps) {
  const [form, setForm] = useState<RecipeFormInput>(() => recipeToForm(initialRecipe));
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const result = validateRecipeInput(form);
    if (!result.valid || !result.sanitized) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSave(result.sanitized, initialRecipe?.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const updateIngredient = (
    id: string,
    patch: Partial<RecipeFormInput['ingredients'][number]>,
  ) => {
    setForm((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((row) =>
        row.id === id ? { ...row, ...patch } : row,
      ),
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recipe-form-title"
    >
      <div
        className="fixed inset-0 bg-black/45 dark:bg-black/65 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] bg-surface border border-line rounded-lg flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4 shrink-0">
          <h2 id="recipe-form-title" className="font-display text-2xl font-medium text-ink">
            {initialRecipe ? 'Edit Recipe' : 'New Recipe'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close recipe form"
            className="p-2 text-ink-secondary hover:text-ink hover:bg-surface-muted rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form id="recipe-editor-form" onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="space-y-4">
            <div>
              <label htmlFor="rec-title" className="block text-xs font-semibold text-ink-secondary mb-1">
                Recipe title
              </label>
              <input
                id="rec-title"
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Miso Ginger Soba"
                maxLength={SCHEMA_LIMITS.TITLE_MAX}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-md text-ink focus:border-accent-ink focus:outline-none"
              />
              {errors.title && (
                <p role="alert" className="text-xs text-danger-ink mt-1">
                  {errors.title}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="rec-desc" className="block text-xs font-semibold text-ink-secondary mb-1">
                Short description
              </label>
              <textarea
                id="rec-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Optional note on flavor, texture, or prep tips."
                maxLength={SCHEMA_LIMITS.DESCRIPTION_MAX}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-md text-ink focus:border-accent-ink focus:outline-none resize-none"
              />
              {errors.description && (
                <p role="alert" className="text-xs text-danger-ink mt-1">
                  {errors.description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="rec-meal" className="block text-xs font-semibold text-ink-secondary mb-1">
                  Meal
                </label>
                <select
                  id="rec-meal"
                  value={form.mealType}
                  onChange={(e) => setForm({ ...form, mealType: e.target.value as MealType })}
                  className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-md text-ink focus:border-accent-ink focus:outline-none min-h-[38px]"
                >
                  {MEAL_TYPES.map((mt) => (
                    <option key={mt.value} value={mt.value}>
                      {mt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="rec-servings" className="block text-xs font-semibold text-ink-secondary mb-1">
                  Servings
                </label>
                <input
                  id="rec-servings"
                  type="number"
                  min={SCHEMA_LIMITS.SERVINGS_MIN}
                  max={SCHEMA_LIMITS.SERVINGS_MAX}
                  value={form.baseServings}
                  onChange={(e) =>
                    setForm({ ...form, baseServings: Number.parseInt(e.target.value, 10) || 0 })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-surface border border-line rounded-md text-ink focus:border-accent-ink focus:outline-none"
                />
                {errors.baseServings && (
                  <p role="alert" className="text-xs text-danger-ink mt-1">
                    {errors.baseServings}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="rec-prep" className="block text-xs font-semibold text-ink-secondary mb-1">
                  Prep (min)
                </label>
                <input
                  id="rec-prep"
                  type="number"
                  min={0}
                  max={SCHEMA_LIMITS.MINUTES_MAX}
                  value={form.prepMinutes}
                  onChange={(e) =>
                    setForm({ ...form, prepMinutes: Number.parseInt(e.target.value, 10) || 0 })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-surface border border-line rounded-md text-ink focus:border-accent-ink focus:outline-none"
                />
                {errors.prepMinutes && (
                  <p role="alert" className="text-xs text-danger-ink mt-1">
                    {errors.prepMinutes}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="rec-cook" className="block text-xs font-semibold text-ink-secondary mb-1">
                  Cook (min)
                </label>
                <input
                  id="rec-cook"
                  type="number"
                  min={0}
                  max={SCHEMA_LIMITS.MINUTES_MAX}
                  value={form.cookMinutes}
                  onChange={(e) =>
                    setForm({ ...form, cookMinutes: Number.parseInt(e.target.value, 10) || 0 })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-surface border border-line rounded-md text-ink focus:border-accent-ink focus:outline-none"
                />
                {errors.cookMinutes && (
                  <p role="alert" className="text-xs text-danger-ink mt-1">
                    {errors.cookMinutes}
                  </p>
                )}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.isFavorite}
                onChange={(e) => setForm({ ...form, isFavorite: e.target.checked })}
                className="w-4 h-4 rounded-xs accent-[#1F5A42]"
              />
              <span>Save as favorite</span>
            </label>
          </div>

          {/* Cover Image Selector */}
          <fieldset>
            <legend className="text-xs font-semibold text-ink-secondary mb-2">
              Cover photo
              <span aria-hidden="true"> · </span>
              <span className="font-normal text-ink-muted">
                {RECIPE_IMAGES.find((o) => o.key === form.imageKey)?.label ?? 'Minimal Card'}
              </span>
            </legend>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 max-h-48 overflow-y-auto pr-1">
              {RECIPE_IMAGES.map((opt) => {
                const selected = form.imageKey === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setForm({ ...form, imageKey: opt.key })}
                    aria-pressed={selected}
                    aria-label={opt.label}
                    title={opt.label}
                    className={`aspect-[4/3] rounded-md overflow-hidden border-2 transition-colors ${
                      selected ? 'border-accent-ink' : 'border-line hover:border-line-strong'
                    }`}
                  >
                    {opt.src ? (
                      <img
                        src={opt.src}
                        alt={opt.label}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="w-full h-full bg-surface-muted flex items-center justify-center font-display text-sm text-ink">
                        Aa
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Ingredients */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-sans text-xs font-semibold text-ink-secondary">
                Ingredients (for {form.baseServings || 0} servings)
              </h3>
              <button
                type="button"
                disabled={form.ingredients.length >= SCHEMA_LIMITS.INGREDIENT_MAX_COUNT}
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    ingredients: [...prev.ingredients, makeEmptyIngredient()],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent-ink hover:underline disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add ingredient</span>
              </button>
            </div>

            <div className="space-y-2">
              {form.ingredients.map((row, idx) => (
                <div key={row.id} className="space-y-1">
                  <div className="grid grid-cols-[76px_96px_minmax(0,1fr)_auto] sm:grid-cols-[80px_100px_minmax(0,1fr)_148px_auto] gap-2 items-center">
                    <input
                      type="text"
                      value={row.amount}
                      onChange={(e) => updateIngredient(row.id, { amount: e.target.value })}
                      placeholder="Qty"
                      aria-label={`Ingredient ${idx + 1} amount`}
                      className="px-2.5 py-2 text-xs font-mono bg-canvas border border-line rounded-md text-ink focus:bg-surface focus:border-accent-ink focus:outline-none"
                    />
                    <select
                      value={row.unit}
                      onChange={(e) => updateIngredient(row.id, { unit: e.target.value })}
                      aria-label={`Ingredient ${idx + 1} unit`}
                      className="px-2 py-2 text-xs bg-canvas border border-line rounded-md text-ink focus:bg-surface focus:border-accent-ink focus:outline-none min-h-[34px]"
                    >
                      {COMMON_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={row.name}
                      onChange={(e) => updateIngredient(row.id, { name: e.target.value })}
                      placeholder="Ingredient name"
                      aria-label={`Ingredient ${idx + 1} name`}
                      maxLength={SCHEMA_LIMITS.INGREDIENT_NAME_MAX}
                      className="px-2.5 py-2 text-xs bg-canvas border border-line rounded-md text-ink focus:bg-surface focus:border-accent-ink focus:outline-none"
                    />
                    <select
                      value={row.category}
                      onChange={(e) =>
                        updateIngredient(row.id, { category: e.target.value as GroceryCategory })
                      }
                      aria-label={`Ingredient ${idx + 1} aisle`}
                      className="col-span-3 sm:col-span-1 px-2 py-2 text-xs bg-canvas border border-line rounded-md text-ink focus:bg-surface focus:border-accent-ink focus:outline-none min-h-[34px]"
                    >
                      {GROCERY_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          ingredients:
                            prev.ingredients.length > 1
                              ? prev.ingredients.filter((r) => r.id !== row.id)
                              : [makeEmptyIngredient()],
                        }))
                      }
                      aria-label={`Remove ingredient ${idx + 1}`}
                      className="row-start-1 col-start-4 sm:row-auto sm:col-auto p-1.5 text-ink-muted hover:text-danger-ink transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {errors.ingredientRows?.[row.id] && (
                    <p role="alert" className="text-xs text-danger-ink">
                      {errors.ingredientRows[row.id]}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {errors.ingredients && (
              <p role="alert" className="text-xs text-danger-ink">
                {errors.ingredients}
              </p>
            )}
          </div>

          {/* Steps */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-sans text-xs font-semibold text-ink-secondary">Preparation steps</h3>
              <button
                type="button"
                disabled={form.steps.length >= SCHEMA_LIMITS.STEP_MAX_COUNT}
                onClick={() => setForm((prev) => ({ ...prev, steps: [...prev.steps, ''] }))}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent-ink hover:underline disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add step</span>
              </button>
            </div>

            <div className="space-y-2">
              {form.steps.map((step, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="font-mono text-xs text-ink-muted pt-2 w-5 shrink-0 tabular-nums">
                    {idx + 1}.
                  </span>
                  <textarea
                    rows={2}
                    value={step}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        steps: prev.steps.map((s, i) => (i === idx ? e.target.value : s)),
                      }))
                    }
                    placeholder={`Describe step ${idx + 1}…`}
                    aria-label={`Preparation step ${idx + 1}`}
                    maxLength={SCHEMA_LIMITS.STEP_MAX_LENGTH}
                    className="flex-1 px-3 py-2 text-xs bg-canvas border border-line rounded-md text-ink focus:bg-surface focus:border-accent-ink focus:outline-none resize-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        steps:
                          prev.steps.length > 1
                            ? prev.steps.filter((_, i) => i !== idx)
                            : [''],
                      }))
                    }
                    aria-label={`Remove step ${idx + 1}`}
                    className="p-1.5 text-ink-muted hover:text-danger-ink mt-1 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {errors.steps && (
              <p role="alert" className="text-xs text-danger-ink">
                {errors.steps}
              </p>
            )}
          </div>
        </form>

        <div className="px-6 py-4 border-t border-line bg-canvas flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-ink-secondary hover:text-ink rounded-md transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="recipe-editor-form"
            disabled={saving}
            className="px-5 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving…' : initialRecipe ? 'Save changes' : 'Save recipe'}
          </button>
        </div>
      </div>
    </div>
  );
}
