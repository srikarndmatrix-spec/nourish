import { Plus, Settings } from 'lucide-react';
import { useI18n, type TranslationKey } from '../i18n/translations';
import type { AppView } from '../types/planner';

interface HeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onNewRecipe: () => void;
  uncheckedGroceryCount: number;
  userPhotoUrl?: string | null;
  userInitial?: string | null;
}

const NAV_ITEMS: Array<{ id: AppView; labelKey: TranslationKey; shortKey?: TranslationKey }> = [
  { id: 'planner', labelKey: 'nav.planner', shortKey: 'nav.plannerShort' },
  { id: 'recipes', labelKey: 'nav.recipes' },
  { id: 'favorites', labelKey: 'nav.favorites' },
  { id: 'grocery', labelKey: 'nav.grocery', shortKey: 'nav.groceryShort' },
  { id: 'calories', labelKey: 'nav.calories' },
];

export function Header({
  activeView,
  onSelectView,
  onNewRecipe,
  uncheckedGroceryCount,
}: HeaderProps) {
  const { t } = useI18n();
  const isSettings = activeView === 'settings';

  return (
    <div className="print:hidden">
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-surface/95 backdrop-blur-sm border-b border-line">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#planner"
            onClick={(e) => {
              e.preventDefault();
              onSelectView('planner');
            }}
            className="font-display text-2xl font-semibold tracking-tight text-ink whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 rounded-sm"
          >
            Nourish
          </a>

          <nav
            aria-label={t('nav.primaryLabel')}
            className="hidden md:flex items-center gap-6 lg:gap-7"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              const baseLabel = t(item.labelKey);
              const labelText =
                item.id === 'grocery' && uncheckedGroceryCount > 0
                  ? `${baseLabel} (${uncheckedGroceryCount})`
                  : baseLabel;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-5 text-sm whitespace-nowrap shrink-0 transition-colors tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 rounded-sm ${
                    isActive
                      ? 'font-semibold text-ink'
                      : 'font-normal text-ink-muted hover:text-ink'
                  }`}
                >
                  {labelText}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 bottom-0 h-0.5 bg-accent"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNewRecipe}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t('nav.newRecipe')}</span>
              <span className="sm:hidden">{t('nav.newRecipe').split(' ')[0]}</span>
            </button>

            <button
              type="button"
              data-testid="open-settings-button"
              onClick={() => onSelectView(isSettings ? 'planner' : 'settings')}
              aria-label={t('nav.settings')}
              aria-current={isSettings ? 'page' : undefined}
              title={t('nav.settings')}
              className={`inline-flex items-center justify-center w-10 h-10 rounded-md border transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${
                isSettings
                  ? 'bg-accent-soft border-accent-line text-accent-ink'
                  : 'bg-surface border-line text-ink-secondary hover:text-ink hover:bg-surface-muted'
              }`}
            >
              <Settings className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label={t('nav.primaryMobileLabel')}
        className="md:hidden bg-surface border-b border-line px-4 flex items-center justify-between gap-3 overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          const shortLabel = t(item.shortKey ?? item.labelKey);
          const labelText =
            item.id === 'grocery' && uncheckedGroceryCount > 0
              ? `${shortLabel} (${uncheckedGroceryCount})`
              : shortLabel;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-3 px-0.5 text-[13px] whitespace-nowrap shrink-0 min-h-[44px] transition-colors tabular-nums ${
                isActive
                  ? 'font-semibold text-ink'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {labelText}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 right-0 bottom-0 h-0.5 bg-accent"
                />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
