import { useMemo, useState } from 'react';
import { AccountBanner, AccountControl } from './components/AccountBar';
import { CaloriesView } from './components/CaloriesView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GroceryView } from './components/GroceryView';
import { Header } from './components/Header';
import { RecipeDetailDrawer } from './components/RecipeDetailDrawer';
import { RecipeFormModal } from './components/RecipeFormModal';
import { RecipesView } from './components/RecipesView';
import { SampleDataModal } from './components/SampleDataModal';
import {
  SchedulePickerModal,
  type SchedulePickerMode,
} from './components/SchedulePickerModal';
import { SettingsView } from './components/SettingsView';
import { WeekPlannerView } from './components/WeekPlannerView';
import { usePlannerStore } from './hooks/usePlannerStore';
import { I18nProvider } from './i18n/translations';
import type { AppView, MealSlot, Recipe } from './types/planner';
import {
  addDays,
  getTodayDateString,
  getWeekDays,
  getWeekKey,
  getWeekStart,
} from './utils/calendar';
import { compileGroceryList } from './utils/grocery';

function PlannerShell() {
  const store = usePlannerStore();
  const todayStr = useMemo(() => getTodayDateString(), []);

  const [activeView, setActiveView] = useState<AppView>('planner');
  const [weekStart, setWeekStart] = useState<string>(() => getWeekStart(todayStr));
  const [drawerState, setDrawerState] = useState<{
    recipeId: string;
    slotId?: string;
  } | null>(null);
  const [formState, setFormState] = useState<{
    open: boolean;
    editing: Recipe | null;
  }>({ open: false, editing: null });
  const [schedulePicker, setSchedulePicker] = useState<SchedulePickerMode | null>(null);
  const [sampleModalOpen, setSampleModalOpen] = useState(false);

  const weekKey = useMemo(() => getWeekKey(weekStart), [weekStart]);
  const weekDays = useMemo(() => getWeekDays(weekStart, todayStr), [weekStart, todayStr]);

  const recipesById = useMemo(() => {
    const map = new Map<string, Recipe>();
    for (const r of store.recipes) {
      map.set(r.id, r);
    }
    return map;
  }, [store.recipes]);

  const weekSlots = useMemo(
    () => store.mealSlots.filter((s) => s.weekKey === weekKey),
    [store.mealSlots, weekKey],
  );

  const weekCustomItems = useMemo(
    () => store.customItems.filter((c) => c.weekKey === weekKey),
    [store.customItems, weekKey],
  );

  const compiledGrocery = useMemo(
    () => compileGroceryList(weekSlots, recipesById),
    [weekSlots, recipesById],
  );

  const checkedKeys = useMemo(
    () => new Set(store.checkedByWeek[weekKey] ?? []),
    [store.checkedByWeek, weekKey],
  );

  const uncheckedGroceryCount = useMemo(() => {
    const compiledLeft = compiledGrocery.filter((i) => !checkedKeys.has(i.key)).length;
    const customLeft = weekCustomItems.filter((c) => !c.checked).length;
    return compiledLeft + customLeft;
  }, [compiledGrocery, checkedKeys, weekCustomItems]);

  const drawerRecipe = drawerState ? recipesById.get(drawerState.recipeId) ?? null : null;
  const drawerSlot: MealSlot | undefined = drawerState?.slotId
    ? store.mealSlots.find((s) => s.id === drawerState.slotId)
    : undefined;

  const accountFooter = (
    <AccountControl
      user={store.user}
      authReady={store.authReady}
      authBusy={store.authBusy}
      onSignIn={() => void store.signInWithGoogle()}
      onSignOut={() => void store.signOutUser()}
    />
  );

  return (
    <I18nProvider language={store.language}>
      <div className="min-h-screen bg-canvas text-ink flex flex-col">
        <Header
          activeView={activeView}
          onSelectView={setActiveView}
          onNewRecipe={() => setFormState({ open: true, editing: null })}
          uncheckedGroceryCount={uncheckedGroceryCount}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <AccountBanner
            needsStarterPrompt={store.needsStarterPrompt}
            syncError={store.syncError}
            dataActionBusy={store.dataActionBusy}
            onImportStarter={() => void store.importStarterToCloud()}
            onDismissStarter={() => void store.dismissStarterPrompt()}
            onClearError={store.clearSyncError}
          />

        {activeView === 'planner' && (
          <WeekPlannerView
            weekStart={weekStart}
            weekDays={weekDays}
            recipes={store.recipes}
            recipesById={recipesById}
            weekSlots={weekSlots}
            compiledGroceryCount={compiledGrocery.length + weekCustomItems.length}
            cloudLoading={store.cloudLoading}
            onShiftWeek={(delta) => setWeekStart((prev) => addDays(prev, delta * 7))}
            onJumpToday={() => setWeekStart(getWeekStart(todayStr))}
            onOpenRecipe={(recipeId, contextSlot) =>
              setDrawerState({ recipeId, slotId: contextSlot?.id })
            }
            onScheduleMeal={(date, mealType, recipeId, servings) =>
              void store.scheduleMeal(date, mealType, recipeId, servings)
            }
            onMoveSlot={(slotId, date, mealType) =>
              void store.moveMealSlot(slotId, date, mealType)
            }
            onUpdateSlotServings={(slotId, servings) =>
              void store.updateSlotServings(slotId, servings)
            }
            onRemoveSlot={(slotId) => void store.removeMealSlot(slotId)}
            onClearWeek={() => void store.clearWeekSlots(weekKey)}
            onOpenSlotPicker={(date, mealType) =>
              setSchedulePicker({ kind: 'slot', date, mealType })
            }
            onOpenRecipeScheduler={(recipe) => setSchedulePicker({ kind: 'recipe', recipe })}
            onOpenGroceryList={() => setActiveView('grocery')}
            onOpenSampleData={() => setSampleModalOpen(true)}
            accountFooter={accountFooter}
          />
        )}

        {(activeView === 'recipes' || activeView === 'favorites') && (
          <RecipesView
            recipes={store.recipes}
            favoritesOnly={activeView === 'favorites'}
            cloudLoading={store.cloudLoading}
            onOpenRecipe={(recipeId) => setDrawerState({ recipeId })}
            onToggleFavorite={(recipeId) => void store.toggleFavorite(recipeId)}
            onScheduleRecipe={(recipe) => setSchedulePicker({ kind: 'recipe', recipe })}
            onNewRecipe={() => setFormState({ open: true, editing: null })}
            onBrowseAll={() => setActiveView('recipes')}
            onOpenSampleData={() => setSampleModalOpen(true)}
            accountFooter={accountFooter}
          />
        )}

        {activeView === 'grocery' && (
          <GroceryView
            weekStart={weekStart}
            weekKey={weekKey}
            compiledItems={compiledGrocery}
            customItems={weekCustomItems}
            checkedKeys={checkedKeys}
            scheduledMealCount={weekSlots.length}
            onShiftWeek={(delta) => setWeekStart((prev) => addDays(prev, delta * 7))}
            onJumpToday={() => setWeekStart(getWeekStart(todayStr))}
            onToggleCompiled={(key) => void store.toggleGroceryChecked(weekKey, key)}
            onToggleCustom={(id) => void store.toggleCustomGroceryItem(id)}
            onRemoveCustom={(id) => void store.removeCustomGroceryItem(id)}
            onAddCustom={(name, qty, cat) =>
              void store.addCustomGroceryItem(weekKey, name, qty, cat)
            }
            onUncheckAll={() => void store.uncheckAllGrocery(weekKey)}
            onClearCheckedCustom={() => void store.clearCheckedCustomItems(weekKey)}
            onGoToPlanner={() => setActiveView('planner')}
            accountFooter={accountFooter}
          />
        )}

        {activeView === 'calories' && (
          <CaloriesView
            weekStart={weekStart}
            weekDays={weekDays}
            todayStr={todayStr}
            recipes={store.recipes}
            recipesById={recipesById}
            weekSlots={weekSlots}
            calorieLogs={store.calorieLogs}
            dailyCalorieGoal={store.dailyCalorieGoal}
            cloudLoading={store.cloudLoading}
            onShiftWeek={(delta) => setWeekStart((prev) => addDays(prev, delta * 7))}
            onJumpToday={() => setWeekStart(getWeekStart(todayStr))}
            onSelectWeekForDate={(dateStr) => setWeekStart(getWeekStart(dateStr))}
            onAddLog={(input) => void store.addCalorieLog(input)}
            onUpdateLog={(logId, input) => void store.updateCalorieLog(logId, input)}
            onDeleteLog={(logId) => void store.deleteCalorieLog(logId)}
            onUpdateGoal={(goal) => void store.updateDailyCalorieGoal(goal)}
            accountFooter={accountFooter}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            user={store.user}
            authReady={store.authReady}
            authBusy={store.authBusy}
            dataActionBusy={store.dataActionBusy}
            displayName={store.displayName}
            theme={store.theme}
            language={store.language}
            localBackupCounts={store.localBackupCounts}
            recipes={store.recipes}
            mealSlots={store.mealSlots}
            checkedByWeek={store.checkedByWeek}
            customItems={store.customItems}
            calorieLogs={store.calorieLogs}
            dailyCalorieGoal={store.dailyCalorieGoal}
            todayStr={todayStr}
            weekKey={weekKey}
            onSignIn={() => void store.signInWithGoogle()}
            onSignOut={() => void store.signOutUser()}
            onSyncLocalToAccount={store.syncLocalDataToAccount}
            onImportBackup={store.importBackupData}
            onUpdateTheme={(next) => void store.updateTheme(next)}
            onUpdateLanguage={(next) => void store.updateLanguage(next)}
            onUpdateDisplayName={store.updateDisplayName}
            onUpdateDailyGoal={(goal) => void store.updateDailyCalorieGoal(goal)}
            onDeleteLogs={store.deleteAllCalorieLogs}
            onDeleteMeals={store.deleteAllMealSlots}
            onDeleteGrocery={store.deleteAllGroceryData}
            onDeleteRecipes={store.deleteAllRecipes}
            onDeleteAllData={store.deleteAllUserData}
            onDeleteAccount={store.deleteUserAccount}
            onOpenSampleData={() => setSampleModalOpen(true)}
            onBackToPlanner={() => setActiveView('planner')}
            onOpenCalories={() => setActiveView('calories')}
          />
        )}
      </main>

      {drawerRecipe && (
        <RecipeDetailDrawer
          recipe={drawerRecipe}
          contextSlot={drawerSlot}
          weekDays={weekDays}
          onClose={() => setDrawerState(null)}
          onToggleFavorite={(id) => void store.toggleFavorite(id)}
          onEdit={(recipe) => {
            setDrawerState(null);
            setFormState({ open: true, editing: recipe });
          }}
          onDelete={(id) => {
            setDrawerState(null);
            void store.deleteRecipe(id);
          }}
          onSchedule={(date, mealType, recipeId, servings) =>
            void store.scheduleMeal(date, mealType, recipeId, servings)
          }
          onUpdateSlotServings={(slotId, servings) =>
            void store.updateSlotServings(slotId, servings)
          }
        />
      )}

      {formState.open && (
        <RecipeFormModal
          initialRecipe={formState.editing}
          onClose={() => setFormState({ open: false, editing: null })}
          onSave={async (data, existingId) => {
            const saved = await store.saveRecipe(data, existingId);
            if (existingId) {
              setDrawerState({ recipeId: saved.id });
            }
          }}
        />
      )}

      {schedulePicker && (
        <SchedulePickerModal
          mode={schedulePicker}
          recipes={store.recipes}
          weekDays={weekDays}
          onClose={() => setSchedulePicker(null)}
          onConfirm={(date, mealType, recipeId, servings) =>
            void store.scheduleMeal(date, mealType, recipeId, servings)
          }
        />
      )}

      {sampleModalOpen && (
        <SampleDataModal
          weekStart={weekStart}
          isSignedIn={Boolean(store.user)}
          onClose={() => setSampleModalOpen(false)}
          onLoadSamples={() => store.loadSampleData(weekStart)}
        />
      )}
      </div>
    </I18nProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PlannerShell />
    </ErrorBoundary>
  );
}
