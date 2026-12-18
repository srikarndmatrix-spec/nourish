import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Check,
  Cloud,
  CloudUpload,
  Copy,
  Database,
  Download,
  Globe,
  Info,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Sun,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { SEED_RECIPES } from '../data/seedRecipes';
import type { LocalBackupCounts, WriteMissingResult } from '../hooks/usePlannerStore';
import { getMealTypeLabel, useI18n, type TranslationKey } from '../i18n/translations';
import {
  APP_LANGUAGES,
  IMPORTED_IMAGE_RECORDS,
  SCHEMA_LIMITS,
  type AppLanguage,
  type CalorieLog,
  type CustomGroceryItem,
  type MealSlot,
  type Recipe,
  type ThemeMode,
} from '../types/planner';
import {
  formatFullDay,
  formatWeekRange,
  getMonthDays,
  getWeekDays,
  getWeekStart,
} from '../utils/calendar';
import {
  formatCaloriesReportText,
  formatKcal,
  summarizeDayCalories,
  summarizeMonthCalories,
  summarizeWeekCalories,
} from '../utils/calories';
import {
  buildAccountBackupJson,
  buildRecipesExportJson,
  exportCalorieLogsToCsv,
  filterCalorieLogsByRange,
  parseAndValidateBackupJson,
  triggerFileDownload,
  type ExportRange,
  type ValidatedBackup,
} from '../utils/exportData';
import { computeAccountInsights } from '../utils/insights';
import { validateDailyCalorieGoal } from '../utils/validation';

export type SettingsSection = 'account' | 'theme' | 'language' | 'export' | 'insights' | 'about';

type DeleteTarget = 'logs' | 'meals' | 'grocery' | 'recipes' | 'all' | 'account';

interface SettingsViewProps {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  dataActionBusy: boolean;
  displayName: string;
  theme: ThemeMode;
  language: AppLanguage;
  localBackupCounts: LocalBackupCounts;
  recipes: Recipe[];
  mealSlots: MealSlot[];
  checkedByWeek: Record<string, string[]>;
  customItems: CustomGroceryItem[];
  calorieLogs: CalorieLog[];
  dailyCalorieGoal: number;
  todayStr: string;
  weekKey: string;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncLocalToAccount: () => Promise<WriteMissingResult>;
  onImportBackup: (backup: ValidatedBackup) => Promise<WriteMissingResult>;
  onUpdateTheme: (theme: ThemeMode) => void;
  onUpdateLanguage: (language: AppLanguage) => void;
  onUpdateDisplayName: (name: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateDailyGoal: (goal: number) => void;
  onDeleteLogs: () => Promise<{ deleted: number; failed?: boolean }>;
  onDeleteMeals: () => Promise<{ deleted: number; failed?: boolean }>;
  onDeleteGrocery: () => Promise<{ deleted: number; failed?: boolean }>;
  onDeleteRecipes: () => Promise<{ deleted: number; failed?: boolean }>;
  onDeleteAllData: () => Promise<{ deleted: number; failed?: boolean }>;
  onDeleteAccount: () => Promise<{ ok: boolean; requiresRecentLogin?: boolean; error?: string }>;
  onOpenSampleData: () => void;
  onBackToPlanner: () => void;
  onOpenCalories: () => void;
}

const SECTIONS: Array<{ id: SettingsSection; labelKey: TranslationKey; icon: typeof UserIcon }> = [
  { id: 'account', labelKey: 'settings.tab.account', icon: UserIcon },
  { id: 'theme', labelKey: 'settings.tab.theme', icon: Palette },
  { id: 'language', labelKey: 'settings.tab.language', icon: Globe },
  { id: 'export', labelKey: 'settings.tab.export', icon: Download },
  { id: 'insights', labelKey: 'settings.tab.insights', icon: BarChart3 },
  { id: 'about', labelKey: 'settings.tab.about', icon: Info },
];

function formatAccountDate(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function SettingsView({
  user,
  authReady,
  authBusy,
  dataActionBusy,
  displayName,
  theme,
  language,
  localBackupCounts,
  recipes,
  mealSlots,
  checkedByWeek,
  customItems,
  calorieLogs,
  dailyCalorieGoal,
  todayStr,
  weekKey,
  onSignIn,
  onSignOut,
  onSyncLocalToAccount,
  onImportBackup,
  onUpdateTheme,
  onUpdateLanguage,
  onUpdateDisplayName,
  onUpdateDailyGoal,
  onDeleteLogs,
  onDeleteMeals,
  onDeleteGrocery,
  onDeleteRecipes,
  onDeleteAllData,
  onDeleteAccount,
  onOpenSampleData,
  onBackToPlanner,
  onOpenCalories,
}: SettingsViewProps) {
  const { t } = useI18n();
  const [section, setSection] = useState<SettingsSection>('account');

  // Account profile edits
  const [nameDraft, setNameDraft] = useState(displayName);
  const [lastSyncedName, setLastSyncedName] = useState(displayName);
  if (displayName !== lastSyncedName) {
    setLastSyncedName(displayName);
    setNameDraft(displayName);
  }
  const [nameStatus, setNameStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [savingName, setSavingName] = useState(false);

  const [goalDraft, setGoalDraft] = useState(String(dailyCalorieGoal));
  const [lastSyncedGoal, setLastSyncedGoal] = useState(dailyCalorieGoal);
  if (dailyCalorieGoal !== lastSyncedGoal) {
    setLastSyncedGoal(dailyCalorieGoal);
    setGoalDraft(String(dailyCalorieGoal));
  }
  const [goalStatus, setGoalStatus] = useState<{ text: string; isError?: boolean } | null>(null);

  // Sync & delete banners
  const [syncStatus, setSyncStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<DeleteTarget | null>(null);
  const [deleteTyped, setDeleteTyped] = useState('');
  const [deleteStatus, setDeleteStatus] = useState<{ text: string; isError?: boolean } | null>(null);

  // Export & import state
  const [exportRange, setExportRange] = useState<ExportRange>('all');
  const [csvCopied, setCsvCopied] = useState(false);
  const [importStatus, setImportStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [avatarFailed, setAvatarFailed] = useState(false);

  const checkedWeeksCount = useMemo(
    () => Object.values(checkedByWeek).filter((v) => v.length > 0).length,
    [checkedByWeek],
  );

  const filteredExportLogs = useMemo(
    () => filterCalorieLogsByRange(calorieLogs, exportRange, todayStr),
    [calorieLogs, exportRange, todayStr],
  );

  const insights = useMemo(
    () => computeAccountInsights(calorieLogs, recipes, mealSlots, dailyCalorieGoal, todayStr, weekKey),
    [calorieLogs, recipes, mealSlots, dailyCalorieGoal, todayStr, weekKey],
  );

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    setNameStatus(null);
    const res = await onUpdateDisplayName(nameDraft);
    setSavingName(false);
    if (res.ok) {
      setNameStatus({ text: t('settings.account.displayNameSaved') });
    } else {
      setNameStatus({ text: res.error ?? 'Error', isError: true });
    }
  };

  const handleSaveGoal = (e: FormEvent) => {
    e.preventDefault();
    const res = validateDailyCalorieGoal(goalDraft);
    if (!res.valid || !res.value) {
      setGoalStatus({ text: res.error ?? 'Invalid goal.', isError: true });
      return;
    }
    onUpdateDailyGoal(res.value);
    setGoalStatus({ text: t('settings.account.dailyGoalSaved') });
  };

  const handleSyncLocal = async () => {
    setSyncStatus(null);
    const res = await onSyncLocalToAccount();
    if (res.failed) {
      setSyncStatus({ text: t('settings.account.syncFailed'), isError: true });
      return;
    }
    const addedTotal =
      res.addedRecipes +
      res.addedMeals +
      res.addedExtras +
      res.addedLogs +
      res.addedCheckedWeeks +
      res.updatedImages;
    if (addedTotal === 0) {
      setSyncStatus({ text: t('settings.account.syncUpToDate') });
    } else {
      setSyncStatus({
        text: t('settings.account.syncDone', {
          recipes: res.addedRecipes,
          meals: res.addedMeals,
          extras: res.addedExtras,
          logs: res.addedLogs,
        }),
      });
    }
  };

  const handleExecuteDelete = async (target: DeleteTarget) => {
    setDeleteStatus(null);
    if (target === 'account') {
      if (deleteTyped.trim().toUpperCase() !== 'DELETE') return;
      const res = await onDeleteAccount();
      setConfirmTarget(null);
      setDeleteTyped('');
      if (res.ok) {
        setDeleteStatus({ text: t('settings.account.deletedAll') });
      } else if (res.requiresRecentLogin) {
        setDeleteStatus({ text: t('settings.account.reauthRequired'), isError: true });
      } else {
        setDeleteStatus({ text: res.error ?? t('settings.account.deleteFailed'), isError: true });
      }
      return;
    }

    let result: { deleted: number; failed?: boolean };
    let label = '';
    if (target === 'logs') {
      result = await onDeleteLogs();
      label = result.deleted === 1 ? 'calorie log' : 'calorie logs';
    } else if (target === 'meals') {
      result = await onDeleteMeals();
      label = result.deleted === 1 ? 'scheduled meal' : 'scheduled meals';
    } else if (target === 'grocery') {
      result = await onDeleteGrocery();
      label = result.deleted === 1 ? 'grocery record' : 'grocery records';
    } else if (target === 'recipes') {
      result = await onDeleteRecipes();
      label = result.deleted === 1 ? 'recipe' : 'recipes';
    } else {
      result = await onDeleteAllData();
      setConfirmTarget(null);
      if (result.failed) {
        setDeleteStatus({ text: t('settings.account.deleteFailed'), isError: true });
      } else {
        setDeleteStatus({ text: t('settings.account.deletedAll') });
      }
      return;
    }

    setConfirmTarget(null);
    if (result.failed) {
      setDeleteStatus({ text: t('settings.account.deleteFailed'), isError: true });
    } else if (result.deleted === 0) {
      setDeleteStatus({ text: t('settings.account.nothingToDelete') });
    } else {
      setDeleteStatus({ text: t('settings.account.deletedResult', { count: result.deleted, label }) });
    }
  };

  const handleDownloadCsv = () => {
    const csv = exportCalorieLogsToCsv(filteredExportLogs);
    triggerFileDownload(csv, `nourish-calorie-logs-${exportRange}-${todayStr}.csv`, 'text/csv;charset=utf-8');
  };

  const handleCopyCsv = async () => {
    try {
      await navigator.clipboard.writeText(exportCalorieLogsToCsv(filteredExportLogs));
      setCsvCopied(true);
      window.setTimeout(() => setCsvCopied(false), 2000);
    } catch {
      setCsvCopied(false);
    }
  };

  const handleDownloadTxt = () => {
    const currentWeekStart = getWeekStart(todayStr);
    const weekDays = getWeekDays(currentWeekStart, todayStr);
    const monthDays = getMonthDays(todayStr, todayStr);
    const daySummary = summarizeDayCalories(calorieLogs, todayStr, dailyCalorieGoal);
    const weekSummary = summarizeWeekCalories(calorieLogs, weekDays, dailyCalorieGoal);
    const monthSummary = summarizeMonthCalories(calorieLogs, monthDays, dailyCalorieGoal);
    const text = formatCaloriesReportText(
      formatWeekRange(currentWeekStart),
      daySummary,
      weekSummary,
      dailyCalorieGoal,
      monthSummary,
    );
    triggerFileDownload(text, `nourish-calorie-report-${todayStr}.txt`, 'text/plain;charset=utf-8');
  };

  const handleDownloadBackup = () => {
    const json = buildAccountBackupJson({
      dailyCalorieGoal,
      recipes,
      mealSlots,
      checkedByWeek,
      customItems,
      calorieLogs,
    });
    triggerFileDownload(json, `nourish-backup-${todayStr}.json`, 'application/json');
  };

  const handleDownloadRecipes = () => {
    const json = buildRecipesExportJson(recipes);
    triggerFileDownload(json, `nourish-recipes-${todayStr}.json`, 'application/json');
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportStatus(null);
    setImporting(true);
    try {
      const raw = await file.text();
      const parsed = parseAndValidateBackupJson(raw);
      if (!parsed.valid) {
        setImportStatus({ text: parsed.error, isError: true });
        return;
      }
      const res = await onImportBackup(parsed.data);
      if (res.failed) {
        setImportStatus({ text: t('settings.export.importFailed'), isError: true });
        return;
      }
      const total =
        res.addedRecipes + res.addedMeals + res.addedExtras + res.addedLogs + res.addedCheckedWeeks;
      if (total === 0) {
        setImportStatus({ text: t('settings.export.importNothingNew') });
      } else {
        const suffix =
          parsed.data.skippedCount > 0 ? ` (${parsed.data.skippedCount} invalid skipped)` : '';
        setImportStatus({
          text: `${t('settings.export.importSuccess', {
            recipes: res.addedRecipes,
            meals: res.addedMeals,
            extras: res.addedExtras,
            logs: res.addedLogs,
          })}${suffix}`,
        });
      }
    } catch {
      setImportStatus({ text: t('settings.export.importFailed'), isError: true });
    } finally {
      setImporting(false);
    }
  };

  const userInitial = (displayName || user?.displayName || user?.email || 'N')
    .trim()
    .charAt(0)
    .toUpperCase();

  const deleteRows: Array<{
    id: Exclude<DeleteTarget, 'account'>;
    title: string;
    desc: string;
    btn: string;
    count: number;
    testId: string;
  }> = [
    {
      id: 'logs',
      title: t('settings.account.deleteLogsTitle'),
      desc: t('settings.account.deleteLogsDesc'),
      btn: t('settings.account.deleteLogsBtn'),
      count: calorieLogs.length,
      testId: 'delete-logs-btn',
    },
    {
      id: 'meals',
      title: t('settings.account.deleteMealsTitle'),
      desc: t('settings.account.deleteMealsDesc'),
      btn: t('settings.account.deleteMealsBtn'),
      count: mealSlots.length,
      testId: 'delete-meals-btn',
    },
    {
      id: 'grocery',
      title: t('settings.account.deleteGroceryTitle'),
      desc: t('settings.account.deleteGroceryDesc'),
      btn: t('settings.account.deleteGroceryBtn'),
      count: customItems.length + checkedWeeksCount,
      testId: 'delete-grocery-btn',
    },
    {
      id: 'recipes',
      title: t('settings.account.deleteRecipesTitle'),
      desc: t('settings.account.deleteRecipesDesc'),
      btn: t('settings.account.deleteRecipesBtn'),
      count: recipes.length,
      testId: 'delete-recipes-btn',
    },
    {
      id: 'all',
      title: t('settings.account.deleteAllTitle'),
      desc: t('settings.account.deleteAllDesc'),
      btn: t('settings.account.deleteAllBtn'),
      count: recipes.length + mealSlots.length + customItems.length + checkedWeeksCount + calorieLogs.length,
      testId: 'delete-all-btn',
    },
  ];

  const dayUnit = (n: number) =>
    n === 1 ? t('settings.insights.daySingular') : t('settings.insights.dayPlural');

  return (
    <section aria-label={t('settings.title')} className="max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 mb-6 border-b border-line">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-ink">
            {t('settings.title')}
          </h1>
          <p className="text-sm text-ink-muted mt-1">{t('settings.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={onBackToPlanner}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-secondary hover:text-ink transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{t('common.backToPlanner')}</span>
        </button>
      </div>

      {/* Mobile horizontal tab strip */}
      <nav
        aria-label={t('settings.navLabel')}
        className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-3 mb-6 border-b border-line"
      >
        {SECTIONS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`settings-tab-mobile-${item.id}`}
              onClick={() => setSection(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors min-h-[38px] ${
                active
                  ? 'bg-accent-soft text-accent-ink border border-accent-line'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-muted border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t(item.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-[224px_minmax(0,1fr)] gap-8 items-start">
        {/* Desktop side rail */}
        <nav
          aria-label={t('settings.navLabel')}
          className="hidden lg:flex flex-col gap-1 sticky top-24"
        >
          {SECTIONS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`settings-tab-${item.id}`}
                onClick={() => setSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-md text-left transition-colors ${
                  active
                    ? 'bg-accent-soft text-accent-ink font-semibold'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-muted font-normal'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t(item.labelKey)}</span>
              </button>
            );
          })}
        </nav>

        {/* Active panel */}
        <div className="min-w-0">
          {section === 'account' && (
            <div className="bg-surface border border-line rounded-lg divide-y divide-line">
              <div className="p-6">
                <h2 className="font-display text-xl font-medium text-ink">
                  {t('settings.account.title')}
                </h2>
                <p className="text-sm text-ink-muted mt-1">{t('settings.account.subtitle')}</p>

                {!authReady ? (
                  <p className="text-sm text-ink-muted mt-5">{t('account.loading')}</p>
                ) : !user ? (
                  <div className="mt-5 p-4 bg-canvas border border-line rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {t('settings.account.guestHeading')}
                      </p>
                      <p className="text-xs text-ink-muted mt-1 leading-relaxed max-w-xl">
                        {t('settings.account.guestBody')}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={onSignIn}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <Cloud className="w-4 h-4" aria-hidden="true" />
                      <span>{authBusy ? t('account.signingIn') : t('settings.account.signInGoogle')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-5 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        {user.photoURL && !avatarFailed ? (
                          <img
                            src={user.photoURL}
                            alt=""
                            referrerPolicy="no-referrer"
                            onError={() => setAvatarFailed(true)}
                            className="w-12 h-12 rounded-full object-cover border border-line shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-accent-soft border border-accent-line text-accent-ink font-display text-lg font-semibold flex items-center justify-center shrink-0">
                            {userInitial}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink truncate">
                            {displayName || user.displayName || t('account.signedIn')}
                          </p>
                          <p className="text-xs text-ink-muted truncate">{user.email}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={authBusy || dataActionBusy}
                        onClick={onSignOut}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface-muted hover:bg-surface-track rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t('account.signOut')}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-line">
                      <div>
                        <p className="text-xs text-ink-muted">{t('settings.account.emailLabel')}</p>
                        <p className="text-sm text-ink mt-0.5 truncate">{user.email || '—'}</p>
                        <p className="text-[11px] text-ink-muted mt-0.5">
                          {t('settings.account.emailNote')}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-xs text-ink-muted">{t('settings.account.memberSince')}</p>
                          <p className="text-sm text-ink mt-0.5 tabular-nums">
                            {formatAccountDate(user.metadata.creationTime)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-ink-muted">{t('settings.account.lastSignIn')}</p>
                          <p className="text-sm text-ink mt-0.5 tabular-nums">
                            {formatAccountDate(user.metadata.lastSignInTime)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <form onSubmit={(e) => void handleSaveName(e)} className="pt-4 border-t border-line">
                      <label htmlFor="settings-display-name" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                        {t('settings.account.displayNameLabel')}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2 max-w-md">
                        <input
                          id="settings-display-name"
                          type="text"
                          value={nameDraft}
                          maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                          onChange={(e) => {
                            setNameDraft(e.target.value);
                            setNameStatus(null);
                          }}
                          placeholder={t('settings.account.displayNamePlaceholder')}
                          className="flex-1 px-3 py-2 text-sm bg-surface border border-line rounded-md text-ink placeholder:text-ink-muted focus:border-accent-ink focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={savingName || nameDraft.trim() === displayName}
                          className="px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                        >
                          {t('common.save')}
                        </button>
                      </div>
                      {nameStatus && (
                        <p
                          role="status"
                          className={`text-xs mt-1.5 font-semibold ${
                            nameStatus.isError ? 'text-danger-ink' : 'text-accent-ink'
                          }`}
                        >
                          {nameStatus.text}
                        </p>
                      )}
                    </form>
                  </div>
                )}

                {/* Daily calorie goal works both signed-in and signed-out */}
                <form onSubmit={handleSaveGoal} className="mt-5 pt-5 border-t border-line">
                  <label htmlFor="settings-daily-goal" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                    {t('settings.account.dailyGoalLabel')}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2 max-w-xs">
                    <input
                      id="settings-daily-goal"
                      type="number"
                      min={SCHEMA_LIMITS.CALORIE_GOAL_MIN}
                      max={SCHEMA_LIMITS.CALORIE_GOAL_MAX}
                      step={50}
                      value={goalDraft}
                      onChange={(e) => {
                        setGoalDraft(e.target.value);
                        setGoalStatus(null);
                      }}
                      className="flex-1 px-3 py-2 text-sm bg-surface border border-line rounded-md text-ink tabular-nums focus:border-accent-ink focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={Number(goalDraft) === dailyCalorieGoal}
                      className="px-4 py-2 text-sm font-semibold text-ink-secondary hover:text-ink bg-surface-muted hover:bg-surface-track rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      {t('common.save')}
                    </button>
                  </div>
                  {goalStatus && (
                    <p
                      role="status"
                      className={`text-xs mt-1.5 font-semibold ${
                        goalStatus.isError ? 'text-danger-ink' : 'text-accent-ink'
                      }`}
                    >
                      {goalStatus.text}
                    </p>
                  )}
                </form>
              </div>

              {/* Saved data counts */}
              <div className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">
                      {t('settings.account.storageHeading')}
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {user
                        ? t('settings.account.storageCloudDesc')
                        : t('settings.account.storageLocalDesc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenSampleData}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-ink hover:text-accent-ink-hover hover:underline underline-offset-4 self-start sm:self-auto whitespace-nowrap"
                  >
                    <Database className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('settings.account.loadSamplesButton')}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-line border border-line rounded-md overflow-hidden">
                  {[
                    { label: t('settings.account.statRecipes'), value: recipes.length, testId: 'settings-count-recipes' },
                    { label: t('settings.account.statMeals'), value: mealSlots.length, testId: 'settings-count-meals' },
                    { label: t('settings.account.statGrocery'), value: customItems.length, testId: 'settings-count-grocery' },
                    { label: t('settings.account.statLogs'), value: calorieLogs.length, testId: 'settings-count-logs' },
                  ].map((stat) => (
                    <div key={stat.testId} className="p-3.5 bg-canvas">
                      <p className="text-xs text-ink-muted">{stat.label}</p>
                      <p
                        data-testid={stat.testId}
                        className="font-display text-2xl font-medium text-ink tabular-nums mt-0.5"
                      >
                        {stat.value.toLocaleString('en-US')}
                      </p>
                    </div>
                  ))}
                </div>

                {user && (
                  <div className="mt-4 pt-4 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {t('settings.account.syncHeading')}
                      </p>
                      <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                        {t('settings.account.syncBody')}
                        {localBackupCounts.total > 0 && (
                          <span className="text-ink-secondary font-semibold tabular-nums">
                            {' '}
                            ({localBackupCounts.recipes} recipes, {localBackupCounts.mealSlots} meals,{' '}
                            {localBackupCounts.calorieLogs} logs in this browser)
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={dataActionBusy}
                      onClick={() => void handleSyncLocal()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-accent-ink bg-accent-soft hover:bg-accent-soft-hover border border-accent-line rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {dataActionBusy ? t('account.syncing') : t('settings.account.syncButton')}
                      </span>
                    </button>
                  </div>
                )}

                {syncStatus && (
                  <p
                    role="status"
                    className={`text-xs font-semibold mt-3 ${
                      syncStatus.isError ? 'text-danger-ink' : 'text-accent-ink'
                    }`}
                  >
                    {syncStatus.text}
                  </p>
                )}
              </div>

              {/* Delete data section */}
              <div className="p-6">
                <div className="flex items-start gap-2 mb-1">
                  <AlertTriangle className="w-4 h-4 text-danger-ink shrink-0 mt-0.5" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-ink">
                    {t('settings.account.deleteHeading')}
                  </h3>
                </div>
                <p className="text-xs text-ink-muted mb-4">{t('settings.account.deleteSubtitle')}</p>

                {deleteStatus && (
                  <div
                    role="status"
                    data-testid="delete-status-message"
                    className={`mb-4 px-3.5 py-2.5 rounded-md border text-xs font-semibold ${
                      deleteStatus.isError
                        ? 'bg-danger-soft border-danger-line text-danger-ink'
                        : 'bg-accent-soft border-accent-line text-accent-ink'
                    }`}
                  >
                    {deleteStatus.text}
                  </div>
                )}

                <div className="divide-y divide-line border border-line rounded-md">
                  {deleteRows.map((row) => {
                    const isConfirming = confirmTarget === row.id;
                    const isDestructiveAll = row.id === 'all';
                    return (
                      <div
                        key={row.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">
                            {row.title}{' '}
                            <span className="text-xs font-normal text-ink-muted tabular-nums">
                              ({row.count})
                            </span>
                          </p>
                          <p className="text-xs text-ink-muted mt-0.5">{row.desc}</p>
                        </div>

                        {isConfirming ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={dataActionBusy}
                              data-testid={`${row.testId}-confirm`}
                              onClick={() => void handleExecuteDelete(row.id)}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-danger hover:bg-danger-hover rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                            >
                              {dataActionBusy
                                ? t('settings.account.deleting')
                                : t('settings.account.confirmDelete')}
                            </button>
                            <button
                              type="button"
                              disabled={dataActionBusy}
                              onClick={() => setConfirmTarget(null)}
                              className="px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface-muted rounded-md transition-colors whitespace-nowrap"
                            >
                              {t('common.cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={dataActionBusy || row.count === 0}
                            data-testid={row.testId}
                            onClick={() => {
                              setDeleteStatus(null);
                              setConfirmTarget(row.id);
                              setDeleteTyped('');
                            }}
                            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                              isDestructiveAll
                                ? 'text-danger-ink bg-danger-soft hover:bg-danger-soft-hover border-danger-line'
                                : 'text-danger-ink bg-surface hover:bg-danger-soft border-line hover:border-danger-line'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{row.btn}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {user && (
                    <div className="p-4 flex flex-col gap-3 bg-danger-soft/40">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-danger-ink">
                            {t('settings.account.deleteAccountTitle')}
                          </p>
                          <p className="text-xs text-ink-muted mt-0.5">
                            {t('settings.account.deleteAccountDesc')}
                          </p>
                        </div>
                        {confirmTarget !== 'account' && (
                          <button
                            type="button"
                            disabled={dataActionBusy}
                            data-testid="delete-account-btn"
                            onClick={() => {
                              setDeleteStatus(null);
                              setConfirmTarget('account');
                              setDeleteTyped('');
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-danger hover:bg-danger-hover rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{t('settings.account.deleteAccountBtn')}</span>
                          </button>
                        )}
                      </div>
                      {confirmTarget === 'account' && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={deleteTyped}
                            onChange={(e) => setDeleteTyped(e.target.value)}
                            placeholder="DELETE"
                            aria-label={t('settings.account.typeDeletePrompt')}
                            className="px-3 py-1.5 text-xs bg-surface border border-danger-line rounded-md text-ink font-mono w-full sm:w-40 focus:outline-none focus:border-danger"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={dataActionBusy || deleteTyped.trim().toUpperCase() !== 'DELETE'}
                              onClick={() => void handleExecuteDelete('account')}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-danger hover:bg-danger-hover rounded-md transition-colors disabled:opacity-40 whitespace-nowrap"
                            >
                              {dataActionBusy
                                ? t('settings.account.deleting')
                                : t('settings.account.confirmDelete')}
                            </button>
                            <button
                              type="button"
                              disabled={dataActionBusy}
                              onClick={() => {
                                setConfirmTarget(null);
                                setDeleteTyped('');
                              }}
                              className="px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line rounded-md whitespace-nowrap"
                            >
                              {t('common.cancel')}
                            </button>
                          </div>
                          <span className="text-[11px] text-ink-muted">
                            {t('settings.account.typeDeletePrompt')}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {section === 'theme' && (
            <div className="bg-surface border border-line rounded-lg p-6">
              <h2 className="font-display text-xl font-medium text-ink">
                {t('settings.theme.title')}
              </h2>
              <p className="text-sm text-ink-muted mt-1">{t('settings.theme.subtitle')}</p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
                {(
                  [
                    {
                      id: 'light',
                      label: t('settings.theme.light'),
                      desc: t('settings.theme.lightDesc'),
                      icon: Sun,
                    },
                    {
                      id: 'dark',
                      label: t('settings.theme.dark'),
                      desc: t('settings.theme.darkDesc'),
                      icon: Moon,
                    },
                    {
                      id: 'system',
                      label: t('settings.theme.system'),
                      desc: t('settings.theme.systemDesc'),
                      icon: Monitor,
                    },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`theme-option-${opt.id}`}
                      aria-pressed={active}
                      onClick={() => onUpdateTheme(opt.id)}
                      className={`text-left p-4 rounded-lg border transition-colors flex flex-col gap-3 ${
                        active
                          ? 'border-accent-ink bg-accent-soft/50'
                          : 'border-line bg-surface hover:border-line-strong'
                      }`}
                    >
                      {/* Miniature palette preview */}
                      <div
                        aria-hidden="true"
                        className="h-20 rounded-md border border-line overflow-hidden grid grid-cols-2"
                      >
                        {opt.id !== 'dark' && (
                          <div
                            className={`bg-[#F7F8F7] p-2 flex flex-col gap-1.5 ${
                              opt.id === 'light' ? 'col-span-2' : ''
                            }`}
                          >
                            <div className="h-2 w-10 rounded-xs bg-[#141816]/80" />
                            <div className="flex-1 rounded-xs bg-white border border-[#E2E5E2] p-1.5 flex flex-col justify-between">
                              <div className="h-1.5 w-3/4 rounded-xs bg-[#434B47]/40" />
                              <div className="h-2 w-8 rounded-xs bg-[#1F5A42]" />
                            </div>
                          </div>
                        )}
                        {opt.id !== 'light' && (
                          <div
                            className={`bg-[#101412] p-2 flex flex-col gap-1.5 ${
                              opt.id === 'dark' ? 'col-span-2' : 'border-l border-[#2A332D]'
                            }`}
                          >
                            <div className="h-2 w-10 rounded-xs bg-[#EEF2EF]/85" />
                            <div className="flex-1 rounded-xs bg-[#171C19] border border-[#2A332D] p-1.5 flex flex-col justify-between">
                              <div className="h-1.5 w-3/4 rounded-xs bg-[#9AA69E]/45" />
                              <div className="h-2 w-8 rounded-xs bg-[#246A4D]" />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                          <Icon className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
                          <span>{opt.label}</span>
                        </span>
                        {active && (
                          <Check className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-xs text-ink-muted leading-relaxed">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'language' && (
            <div className="bg-surface border border-line rounded-lg p-6">
              <h2 className="font-display text-xl font-medium text-ink">
                {t('settings.language.title')}
              </h2>
              <p className="text-sm text-ink-muted mt-1">{t('settings.language.subtitle')}</p>

              <div className="mt-5 divide-y divide-line border border-line rounded-md overflow-hidden">
                {APP_LANGUAGES.map((lang) => {
                  const active = language === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      data-testid={`lang-option-${lang.code}`}
                      aria-pressed={active}
                      onClick={() => onUpdateLanguage(lang.code)}
                      className={`w-full px-4 py-3.5 flex items-center justify-between gap-4 text-left transition-colors ${
                        active ? 'bg-accent-soft/60' : 'bg-surface hover:bg-surface-muted'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-ink">{lang.nativeLabel}</p>
                        <p className="text-xs text-ink-muted">{lang.label}</p>
                      </div>
                      {active && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-ink">
                          <Check className="w-4 h-4" aria-hidden="true" />
                          <span>{t('settings.language.active')}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-ink-muted mt-4 leading-relaxed">
                {t('settings.language.note')}
              </p>
            </div>
          )}

          {section === 'export' && (
            <div className="bg-surface border border-line rounded-lg divide-y divide-line">
              <div className="p-6">
                <h2 className="font-display text-xl font-medium text-ink">
                  {t('settings.export.title')}
                </h2>
                <p className="text-sm text-ink-muted mt-1">{t('settings.export.subtitle')}</p>
              </div>

              {/* CSV calorie logs */}
              <div className="p-6 flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">
                      {t('settings.export.csvTitle')}
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">{t('settings.export.csvDesc')}</p>
                    <p className="text-xs text-ink-secondary mt-1.5 tabular-nums">
                      {t('settings.export.entriesCount', { count: filteredExportLogs.length })}
                    </p>
                  </div>
                  <div
                    role="group"
                    aria-label="Export date range"
                    className="inline-flex items-center gap-1 p-1 bg-surface-track rounded-md self-start shrink-0"
                  >
                    {(
                      [
                        { id: 'all', label: t('settings.export.rangeAll') },
                        { id: 'month', label: t('settings.export.rangeMonth') },
                        { id: 'week', label: t('settings.export.rangeWeek') },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={exportRange === opt.id}
                        onClick={() => setExportRange(opt.id)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap transition-colors ${
                          exportRange === opt.id
                            ? 'bg-surface text-ink shadow-xs'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="export-csv-btn"
                    onClick={handleDownloadCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('settings.export.downloadCsv')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyCsv()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line hover:bg-surface-muted rounded-md transition-colors whitespace-nowrap"
                  >
                    {csvCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-accent-ink" aria-hidden="true" />
                        <span className="text-accent-ink">{t('common.copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t('settings.export.copyCsv')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* TXT summary */}
              <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-ink">{t('settings.export.txtTitle')}</h3>
                  <p className="text-xs text-ink-muted mt-0.5">{t('settings.export.txtDesc')}</p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line hover:bg-surface-muted rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('settings.export.downloadTxt')}</span>
                </button>
              </div>

              {/* Full backup JSON */}
              <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    {t('settings.export.backupTitle')}
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5">{t('settings.export.backupDesc')}</p>
                  <p className="text-xs text-ink-secondary mt-1 tabular-nums">
                    {recipes.length} recipes · {mealSlots.length} meals · {customItems.length} extras ·{' '}
                    {calorieLogs.length} logs
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="export-backup-btn"
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line hover:bg-surface-muted rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('settings.export.downloadBackup')}</span>
                </button>
              </div>

              {/* Recipes only JSON */}
              <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    {t('settings.export.recipesTitle')}
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {t('settings.export.recipesDesc', { count: recipes.length })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadRecipes}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line hover:bg-surface-muted rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('settings.export.downloadRecipes')}</span>
                </button>
              </div>

              {/* Upload JSON backup */}
              <div className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">
                      {t('settings.export.importTitle')}
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {user
                        ? t('settings.export.importDescCloud')
                        : t('settings.export.importDescLocal')}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      data-testid="import-backup-input"
                      onChange={(e) => void handleImportFile(e)}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={importing || dataActionBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-accent-ink bg-accent-soft hover:bg-accent-soft-hover border border-accent-line rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {importing || dataActionBusy
                          ? t('settings.export.importing')
                          : t('settings.export.importButton')}
                      </span>
                    </button>
                  </div>
                </div>
                {importStatus && (
                  <p
                    role="status"
                    data-testid="import-status-message"
                    className={`mt-3 text-xs font-semibold ${
                      importStatus.isError ? 'text-danger-ink' : 'text-accent-ink'
                    }`}
                  >
                    {importStatus.text}
                  </p>
                )}
              </div>
            </div>
          )}

          {section === 'insights' && (
            <div className="bg-surface border border-line rounded-lg divide-y divide-line">
              <div className="p-6">
                <h2 className="font-display text-xl font-medium text-ink">
                  {t('settings.insights.title')}
                </h2>
                <p className="text-sm text-ink-muted mt-1">{t('settings.insights.subtitle')}</p>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-line border border-line rounded-md overflow-hidden mt-5">
                  <div className="p-4 bg-canvas">
                    <p className="text-xs text-ink-muted">{t('settings.insights.avgDaily')}</p>
                    <p
                      data-testid="insights-avg-daily"
                      className="font-display text-2xl font-medium text-ink tabular-nums mt-1"
                    >
                      {insights.loggedDays > 0
                        ? formatKcal(insights.averagePerLoggedDay)
                        : '—'}
                    </p>
                    <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                      {t('settings.insights.avgDailySub', {
                        days: insights.loggedDays,
                        unit: dayUnit(insights.loggedDays),
                      })}
                    </p>
                  </div>
                  <div className="p-4 bg-canvas">
                    <p className="text-xs text-ink-muted">{t('settings.insights.goalAdherence')}</p>
                    <p className="font-display text-2xl font-medium text-ink tabular-nums mt-1">
                      {insights.loggedDays > 0 ? `${insights.goalAdherencePercent}%` : '—'}
                    </p>
                    <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                      {t('settings.insights.goalAdherenceSub', {
                        within: insights.daysWithinGoal,
                        total: insights.loggedDays,
                        goal: dailyCalorieGoal.toLocaleString('en-US'),
                      })}
                    </p>
                  </div>
                  <div className="p-4 bg-canvas">
                    <p className="text-xs text-ink-muted">{t('settings.insights.streak')}</p>
                    <p className="font-display text-2xl font-medium text-ink tabular-nums mt-1">
                      {insights.currentStreakDays} {dayUnit(insights.currentStreakDays)}
                    </p>
                    <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                      {t('settings.insights.streakSub', {
                        best: insights.longestStreakDays,
                        unit: dayUnit(insights.longestStreakDays),
                      })}
                    </p>
                  </div>
                  <div className="p-4 bg-canvas">
                    <p className="text-xs text-ink-muted">{t('settings.insights.totalEntries')}</p>
                    <p className="font-display text-2xl font-medium text-ink tabular-nums mt-1">
                      {insights.totalEntries.toLocaleString('en-US')}
                    </p>
                    <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                      {t('settings.insights.totalEntriesSub', {
                        kcal: formatKcal(insights.totalLoggedCalories),
                      })}
                    </p>
                  </div>
                </div>
              </div>

              {insights.totalEntries === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm text-ink-muted">{t('settings.insights.byMealEmpty')}</p>
                  <button
                    type="button"
                    onClick={onOpenCalories}
                    className="mt-4 inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors"
                  >
                    {t('settings.insights.emptyCta')}
                  </button>
                </div>
              ) : (
                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div>
                    <h3 className="text-sm font-semibold text-ink mb-4">
                      {t('settings.insights.byMealTitle')}
                    </h3>
                    <div className="space-y-3.5">
                      {insights.byMealType.map((row) => (
                        <div key={row.mealType}>
                          <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                            <span className="font-semibold text-ink">
                              {getMealTypeLabel(row.mealType, t)}{' '}
                              <span className="font-normal text-ink-muted tabular-nums">
                                ({row.count})
                              </span>
                            </span>
                            <span className="text-ink-secondary tabular-nums">
                              {formatKcal(row.total)} · {row.percent}%
                            </span>
                          </div>
                          <div className="h-2 rounded-xs bg-surface-muted overflow-hidden">
                            <div
                              className="h-full bg-accent rounded-xs transition-all"
                              style={{ width: `${Math.max(row.total > 0 ? 2 : 0, row.percent)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {insights.highestDay && insights.lowestDay && (
                      <div className="mt-6 pt-5 border-t border-line grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-ink-muted">
                            {t('settings.insights.highestDay')}
                          </p>
                          <p className="text-sm font-semibold text-ink tabular-nums mt-0.5">
                            {formatKcal(insights.highestDay.total)}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {formatFullDay(insights.highestDay.date)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-ink-muted">
                            {t('settings.insights.lowestDay')}
                          </p>
                          <p className="text-sm font-semibold text-ink tabular-nums mt-0.5">
                            {formatKcal(insights.lowestDay.total)}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {formatFullDay(insights.lowestDay.date)}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-ink mb-4">
                      {t('settings.insights.topFoodsTitle')}
                    </h3>
                    <ol className="divide-y divide-line border-t border-b border-line">
                      {insights.topFoods.map((food) => (
                        <li
                          key={food.name}
                          className="py-2.5 flex items-baseline justify-between gap-3 text-sm"
                        >
                          <span className="text-ink truncate">{food.name}</span>
                          <span className="text-xs text-ink-muted tabular-nums whitespace-nowrap shrink-0">
                            <span className="font-semibold text-ink-secondary">
                              {t('settings.insights.timesLogged', { count: food.count })}
                            </span>{' '}
                            · {t('settings.insights.avgShort', { kcal: formatKcal(food.avgCalories) })}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}

              {/* Library summary */}
              <div className="p-6">
                <h3 className="text-sm font-semibold text-ink mb-4">
                  {t('settings.insights.libraryTitle')}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {[
                    { label: t('settings.insights.libTotal'), value: insights.recipeStats.total },
                    { label: t('settings.insights.libFavorites'), value: insights.recipeStats.favorites },
                    { label: t('settings.insights.libHighProtein'), value: insights.recipeStats.highProtein },
                    { label: t('settings.insights.libIndian'), value: insights.recipeStats.indian },
                    { label: t('settings.insights.libThisWeek'), value: insights.plannedMealsThisWeek },
                    { label: t('settings.insights.libTotalPlanned'), value: insights.totalPlannedMeals },
                  ].map((item) => (
                    <div key={item.label} className="border-t border-line pt-2.5">
                      <p className="text-xs text-ink-muted">{item.label}</p>
                      <p className="font-display text-xl font-medium text-ink tabular-nums mt-0.5">
                        {item.value.toLocaleString('en-US')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'about' && (
            <div className="bg-surface border border-line rounded-lg divide-y divide-line">
              <div className="p-6">
                <p className="font-display text-2xl font-semibold tracking-tight text-ink">
                  Nourish
                </p>
                <p className="text-sm text-ink-muted mt-1 max-w-2xl">
                  {t('settings.about.subtitle')}
                </p>
              </div>

              <div className="p-6 space-y-5 text-sm leading-relaxed text-ink-secondary">
                <div>
                  <h3 className="text-sm font-semibold text-ink mb-1">
                    {t('settings.about.overviewHeading')}
                  </h3>
                  <p>{t('settings.about.overviewBody')}</p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-ink mb-1">
                    {t('settings.about.datasetHeading')}
                  </h3>
                  <p>{t('settings.about.datasetBody', { count: SEED_RECIPES.length })}</p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-ink mb-1">
                    {t('settings.about.privacyHeading')}
                  </h3>
                  <p>{t('settings.about.privacyBody')}</p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-ink mb-1">
                    {t('settings.about.attributionHeading')}
                  </h3>
                  <p>
                    {t('settings.about.attributionBody', {
                      importedCount: IMPORTED_IMAGE_RECORDS.length,
                    })}
                  </p>
                </div>
              </div>

              <div className="p-6">
                <button
                  type="button"
                  onClick={onOpenSampleData}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line hover:bg-surface-muted rounded-md transition-colors"
                >
                  <Database className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('settings.about.openSamples')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
