import { CalendarPlus, Heart, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  MEAL_TYPES,
  MEAL_TYPE_LABELS,
  type MealType,
  type Recipe,
} from '../types/planner';
import { useI18n } from '../i18n/translations';
import { RecipeCover } from './RecipeCover';

interface RecipesViewProps {
  recipes: Recipe[];
  favoritesOnly: boolean;
  cloudLoading: boolean;
  onOpenRecipe: (recipeId: string) => void;
  onToggleFavorite: (recipeId: string) => void;
  onScheduleRecipe: (recipe: Recipe) => void;
  onNewRecipe: () => void;
  onBrowseAll: () => void;
  onOpenSampleData: () => void;
  accountFooter: React.ReactNode;
}

export function RecipesView({
  recipes,
  favoritesOnly,
  cloudLoading,
  onOpenRecipe,
  onToggleFavorite,
  onScheduleRecipe,
  onNewRecipe,
  onBrowseAll,
  onOpenSampleData,
  accountFooter,
}: RecipesViewProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [mealFilter, setMealFilter] = useState<'all' | MealType>('all');
  const [highProteinOnly, setHighProteinOnly] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes.filter((r) => {
      if (favoritesOnly && !r.isFavorite) return false;
      if (mealFilter !== 'all' && r.mealType !== mealFilter) return false;
      if (highProteinOnly && !/high[- ]protein/i.test(`${r.title} ${r.description}`)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [recipes, favoritesOnly, mealFilter, highProteinOnly, query]);

  const hasFilters = query.trim().length > 0 || mealFilter !== 'all' || highProteinOnly;

  return (
    <section aria-label={favoritesOnly ? 'Favorite recipes' : 'Recipe collection'}>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 mb-6 border-b border-line">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-ink">
            {favoritesOnly ? t('recipes.favoritesTitle') : t('recipes.title')}
          </h1>
          <p className="text-sm text-ink-muted mt-1 tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'recipe' : 'recipes'}
            {favoritesOnly ? ' saved to favorites' : ' ready to scale and schedule'}
            {!favoritesOnly && (
              <>
                <span aria-hidden="true"> · </span>
                <button
                  type="button"
                  onClick={onOpenSampleData}
                  className="text-accent-ink font-semibold hover:underline underline-offset-4"
                >
                  View sample data
                </button>
              </>
            )}
          </p>
        </div>
        <div className="w-full md:w-auto md:min-w-[240px]">{accountFooter}</div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6">
        <div className="relative w-full md:max-w-sm">
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by dish, cuisine, diet, or ingredient…"
            aria-label="Search recipes"
            className="w-full pl-9 pr-3 py-2 text-sm bg-surface border border-line rounded-md text-ink placeholder:text-ink-muted focus:border-accent-ink focus:outline-none transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHighProteinOnly((prev) => !prev)}
            aria-pressed={highProteinOnly}
            className={`px-3 py-2 text-xs font-semibold rounded-md border whitespace-nowrap shrink-0 transition-colors ${
              highProteinOnly
                ? 'bg-accent-soft text-accent-ink border-accent-ink/40'
                : 'bg-surface-muted text-ink-muted border-transparent hover:text-ink'
            }`}
          >
            High protein
          </button>

          <div
            role="group"
            aria-label="Filter by meal type"
            className="inline-flex items-center gap-1 p-1 bg-surface-muted rounded-md overflow-x-auto max-w-full"
          >
            <button
              type="button"
              onClick={() => setMealFilter('all')}
              aria-pressed={mealFilter === 'all'}
              className={`px-3 py-1.5 text-xs font-semibold rounded-sm whitespace-nowrap transition-colors ${
                mealFilter === 'all'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              All
            </button>
            {MEAL_TYPES.map((mt) => (
              <button
                key={mt.value}
                type="button"
                onClick={() => setMealFilter(mt.value)}
                aria-pressed={mealFilter === mt.value}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm whitespace-nowrap transition-colors ${
                  mealFilter === mt.value
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {mt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {cloudLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true">
          {[0, 1, 2].map((n) => (
            <div key={n} className="bg-surface border border-line rounded-lg overflow-hidden">
              <div className="aspect-[4/3] bg-surface-muted animate-pulse" />
              <div className="p-5 space-y-2">
                <div className="h-5 w-2/3 bg-surface-muted rounded-xs animate-pulse" />
                <div className="h-4 w-1/2 bg-surface-muted rounded-xs animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-surface border border-line rounded-lg py-16 px-6 text-center max-w-lg mx-auto my-8">
          <h2 className="font-display text-xl font-medium text-ink mb-2">
            {hasFilters
              ? 'No matching recipes'
              : favoritesOnly
                ? 'No favorite recipes yet'
                : 'Your recipe book is empty'}
          </h2>
          <p className="text-sm text-ink-muted leading-relaxed mb-6">
            {hasFilters
              ? 'Try clearing your search term or selecting a different meal type.'
              : favoritesOnly
                ? 'Save the dishes you cook most often so they stay easy to grab while planning your week.'
                : 'Add your first recipe with ingredients and serving counts to start building your weekly plan.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setMealFilter('all');
                setHighProteinOnly(false);
              }}
              className="px-4 py-2 text-sm font-semibold text-ink bg-surface-muted hover:bg-line rounded-md transition-colors"
            >
              Clear filters
            </button>
          ) : favoritesOnly ? (
            <button
              type="button"
              onClick={onBrowseAll}
              className="px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors"
            >
              Browse all recipes
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onNewRecipe}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add first recipe</span>
              </button>
              <button
                type="button"
                onClick={onOpenSampleData}
                className="px-4 py-2 text-sm font-semibold text-ink bg-surface-muted hover:bg-line rounded-md transition-colors"
              >
                Load sample data
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((recipe) => {
            const totalMin = recipe.prepMinutes + recipe.cookMinutes;
            return (
              <article
                key={recipe.id}
                className="group bg-surface border border-line hover:border-line-strong rounded-lg overflow-hidden flex flex-col transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenRecipe(recipe.id)}
                  className="aspect-[4/3] w-full overflow-hidden bg-surface-muted text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                  aria-label={`Open ${recipe.title}`}
                >
                  <RecipeCover
                    imageKey={recipe.imageKey}
                    title={recipe.title}
                    mealType={recipe.mealType}
                    className="group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </button>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenRecipe(recipe.id)}
                      className="text-left focus-visible:outline-2 rounded-xs"
                    >
                      <h2 className="font-display text-xl font-medium text-ink group-hover:text-accent-ink leading-snug transition-colors">
                        {recipe.title}
                      </h2>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(recipe.id)}
                      aria-pressed={recipe.isFavorite}
                      aria-label={
                        recipe.isFavorite
                          ? `Remove ${recipe.title} from favorites`
                          : `Save ${recipe.title} to favorites`
                      }
                      className={`p-1.5 rounded-md transition-colors shrink-0 ${
                        recipe.isFavorite
                          ? 'text-accent-ink bg-accent-soft'
                          : 'text-ink-muted hover:text-ink hover:bg-surface-muted'
                      }`}
                    >
                      <Heart
                        className="w-4 h-4"
                        fill={recipe.isFavorite ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>

                  <p className="text-xs text-ink-muted mt-1.5 tabular-nums flex flex-wrap items-center gap-x-1">
                    <span>{MEAL_TYPE_LABELS[recipe.mealType]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{totalMin} min</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {recipe.baseServings} {recipe.baseServings === 1 ? 'serving' : 'servings'}
                    </span>
                    {(() => {
                      const match = recipe.description.match(/~\d+\s*g protein/i);
                      if (!match) return null;
                      return (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-accent-ink font-medium">{match[0]}</span>
                        </>
                      );
                    })()}
                    <span aria-hidden="true">·</span>
                    <span>{recipe.ingredients.length} ingredients</span>
                  </p>

                  {recipe.description && (
                    <p className="text-sm text-ink-secondary leading-relaxed mt-3 line-clamp-2 flex-1">
                      {recipe.description}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-4 mt-4 border-t border-surface-muted">
                    <button
                      type="button"
                      onClick={() => onOpenRecipe(recipe.id)}
                      className="text-xs font-semibold text-ink hover:text-accent-ink transition-colors py-1"
                    >
                      View &amp; scale
                    </button>
                    <button
                      type="button"
                      onClick={() => onScheduleRecipe(recipe)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-accent-ink bg-accent-soft hover:bg-accent-soft-hover rounded-md transition-colors whitespace-nowrap"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add to week</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
          </div>
          {!favoritesOnly && (
            <p className="text-xs text-ink-muted mt-8 pt-4 border-t border-line">
              Additional dish photographs imported from Wikimedia Commons under open Creative Commons and public domain licenses.
            </p>
          )}
        </>
      )}
    </section>
  );
}
