import {
  deleteUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
  type WriteBatch,
} from 'firebase/firestore';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RAW_SAMPLES,
  SAMPLE_RECIPES_ADDED_BY_VERSION,
  SAMPLE_RECIPE_IMAGE_BY_ID,
  SEED_RECIPES,
  buildSeedCalorieLogs,
  buildSeedCustomItems,
  buildSeedMealSlots,
} from '../data/seedRecipes';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  APP_LANGUAGES,
  DEFAULT_DAILY_CALORIE_GOAL,
  DEFAULT_LANGUAGE,
  DEFAULT_THEME,
  SCHEMA_LIMITS,
  THEME_MODES,
  type AppLanguage,
  type CalorieLog,
  type CalorieLogInput,
  type CustomGroceryItem,
  type GroceryCategory,
  type MealSlot,
  type MealType,
  type Recipe,
  type ThemeMode,
} from '../types/planner';
import { createId, getTodayDateString, getWeekKey } from '../utils/calendar';
import { clampCalorieGoal } from '../utils/calories';
import type { ValidatedBackup } from '../utils/exportData';
import { clampServings } from '../utils/scaling';

// Preserved key name for backward compatibility with existing saved guest sessions
const LOCAL_STORAGE_KEY = 'larder_planner_v1';
const THEME_STORAGE_KEY = 'nourish_theme_v1';
const LANG_STORAGE_KEY = 'nourish_language_v1';

const VALID_LANG_SET = new Set<string>(APP_LANGUAGES.map((l) => l.code));
const VALID_THEME_SET = new Set<string>(THEME_MODES);

function isThemeMode(val: unknown): val is ThemeMode {
  return typeof val === 'string' && VALID_THEME_SET.has(val);
}

function isAppLanguage(val: unknown): val is AppLanguage {
  return typeof val === 'string' && VALID_LANG_SET.has(val);
}

function readStoredTheme(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(raw)) return raw;
  } catch {
    // ignore
  }
  return DEFAULT_THEME;
}

function readStoredLanguage(): AppLanguage {
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isAppLanguage(raw)) return raw;
  } catch {
    // ignore
  }
  return DEFAULT_LANGUAGE;
}

async function commitChunkedBatches(
  ops: Array<(batch: WriteBatch) => void>,
  chunkSize = 300,
): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const slice = ops.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const apply of slice) {
      apply(batch);
    }
    await batch.commit();
  }
}

interface LocalSnapshot {
  seededVersion?: number;
  recipes: Recipe[];
  mealSlots: MealSlot[];
  checkedByWeek: Record<string, string[]>;
  customItems: CustomGroceryItem[];
  calorieLogs: CalorieLog[];
  dailyCalorieGoal: number;
  theme?: ThemeMode;
  language?: AppLanguage;
}

export interface LocalBackupCounts {
  recipes: number;
  mealSlots: number;
  customItems: number;
  checkedWeeks: number;
  calorieLogs: number;
  total: number;
}

function readRawLocalBackupCounts(): LocalBackupCounts {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return { recipes: 0, mealSlots: 0, customItems: 0, checkedWeeks: 0, calorieLogs: 0, total: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<LocalSnapshot>;
    const recipes = Array.isArray(parsed.recipes) ? parsed.recipes.length : 0;
    const mealSlots = Array.isArray(parsed.mealSlots) ? parsed.mealSlots.length : 0;
    const customItems = Array.isArray(parsed.customItems) ? parsed.customItems.length : 0;
    const checkedWeeks =
      parsed.checkedByWeek && typeof parsed.checkedByWeek === 'object'
        ? Object.values(parsed.checkedByWeek).filter((v) => Array.isArray(v) && v.length > 0).length
        : 0;
    const calorieLogs = Array.isArray(parsed.calorieLogs) ? parsed.calorieLogs.length : 0;
    return {
      recipes,
      mealSlots,
      customItems,
      checkedWeeks,
      calorieLogs,
      total: recipes + mealSlots + customItems + checkedWeeks + calorieLogs,
    };
  } catch {
    return { recipes: 0, mealSlots: 0, customItems: 0, checkedWeeks: 0, calorieLogs: 0, total: 0 };
  }
}

function loadLocalSnapshot(todayStr: string): LocalSnapshot {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalSnapshot>;
      if (Array.isArray(parsed.recipes) && Array.isArray(parsed.mealSlots)) {
        const prevVersion = typeof parsed.seededVersion === 'number' ? parsed.seededVersion : 1;
        let nextRecipes = parsed.recipes;
        if (prevVersion < RAW_SAMPLES.version) {
          const upgradedExisting = parsed.recipes.map((r) => {
            if (r.imageKey === 'typographic') {
              const nextKey = SAMPLE_RECIPE_IMAGE_BY_ID.get(r.id);
              if (nextKey && nextKey !== 'typographic') {
                return { ...r, imageKey: nextKey };
              }
            }
            return r;
          });
          const existingIds = new Set(upgradedExisting.map((r) => r.id));
          const addedIds = new Set<string>();
          for (const [verStr, ids] of Object.entries(SAMPLE_RECIPES_ADDED_BY_VERSION)) {
            if (Number(verStr) > prevVersion && Number(verStr) <= RAW_SAMPLES.version) {
              for (const id of ids) addedIds.add(id);
            }
          }
          const toAppend = SEED_RECIPES.filter((r) => addedIds.has(r.id) && !existingIds.has(r.id));
          nextRecipes = toAppend.length > 0 ? [...upgradedExisting, ...toAppend] : upgradedExisting;
        }
        return {
          seededVersion: RAW_SAMPLES.version,
          recipes: nextRecipes,
          mealSlots: parsed.mealSlots,
          checkedByWeek:
            parsed.checkedByWeek && typeof parsed.checkedByWeek === 'object'
              ? parsed.checkedByWeek
              : {},
          customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
          calorieLogs: Array.isArray(parsed.calorieLogs) ? parsed.calorieLogs : [],
          dailyCalorieGoal:
            typeof parsed.dailyCalorieGoal === 'number'
              ? clampCalorieGoal(parsed.dailyCalorieGoal)
              : DEFAULT_DAILY_CALORIE_GOAL,
        };
      }
    }
  } catch {
    // ignore corrupt storage and fall back to starter set
  }

  return {
    seededVersion: RAW_SAMPLES.version,
    recipes: SEED_RECIPES,
    mealSlots: buildSeedMealSlots(todayStr),
    checkedByWeek: {},
    customItems: buildSeedCustomItems(todayStr),
    calorieLogs: buildSeedCalorieLogs(todayStr),
    dailyCalorieGoal: DEFAULT_DAILY_CALORIE_GOAL,
  };
}

function saveLocalSnapshot(data: LocalSnapshot): void {
  try {
    window.localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({ ...data, seededVersion: RAW_SAMPLES.version }),
    );
  } catch {
    // ignore quota errors in private browsing
  }
}

export interface WriteMissingResult {
  addedRecipes: number;
  addedMeals: number;
  addedExtras: number;
  addedLogs: number;
  addedCheckedWeeks: number;
  updatedImages: number;
  failed?: boolean;
}

export interface PlannerStore {
  user: User | null;
  authReady: boolean;
  cloudLoading: boolean;
  authBusy: boolean;
  dataActionBusy: boolean;
  needsStarterPrompt: boolean;
  syncError: string | null;
  clearSyncError: () => void;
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
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  importStarterToCloud: () => Promise<WriteMissingResult>;
  syncLocalDataToAccount: () => Promise<WriteMissingResult>;
  importBackupData: (backup: ValidatedBackup) => Promise<WriteMissingResult>;
  loadSampleData: (anchorDateStr: string) => Promise<WriteMissingResult>;
  dismissStarterPrompt: () => Promise<void>;
  updateTheme: (theme: ThemeMode) => Promise<void>;
  updateLanguage: (language: AppLanguage) => Promise<void>;
  updateDisplayName: (name: string) => Promise<{ ok: boolean; error?: string }>;
  deleteAllCalorieLogs: () => Promise<{ deleted: number; failed?: boolean }>;
  deleteAllMealSlots: () => Promise<{ deleted: number; failed?: boolean }>;
  deleteAllGroceryData: () => Promise<{ deleted: number; failed?: boolean }>;
  deleteAllRecipes: () => Promise<{ deleted: number; failed?: boolean }>;
  deleteAllUserData: () => Promise<{ deleted: number; failed?: boolean }>;
  deleteUserAccount: () => Promise<{ ok: boolean; requiresRecentLogin?: boolean; error?: string }>;
  saveRecipe: (
    data: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<Recipe>;
  deleteRecipe: (recipeId: string) => Promise<void>;
  toggleFavorite: (recipeId: string) => Promise<void>;
  scheduleMeal: (
    date: string,
    mealType: MealType,
    recipeId: string,
    servings: number,
  ) => Promise<void>;
  moveMealSlot: (slotId: string, date: string, mealType: MealType) => Promise<void>;
  updateSlotServings: (slotId: string, servings: number) => Promise<void>;
  removeMealSlot: (slotId: string) => Promise<void>;
  clearWeekSlots: (weekKey: string) => Promise<void>;
  toggleGroceryChecked: (weekKey: string, itemKey: string) => Promise<void>;
  uncheckAllGrocery: (weekKey: string) => Promise<void>;
  addCustomGroceryItem: (
    weekKey: string,
    name: string,
    quantity: string,
    category: GroceryCategory,
  ) => Promise<void>;
  toggleCustomGroceryItem: (itemId: string) => Promise<void>;
  removeCustomGroceryItem: (itemId: string) => Promise<void>;
  clearCheckedCustomItems: (weekKey: string) => Promise<void>;
  addCalorieLog: (input: CalorieLogInput) => Promise<void>;
  updateCalorieLog: (logId: string, input: CalorieLogInput) => Promise<void>;
  deleteCalorieLog: (logId: string) => Promise<void>;
  updateDailyCalorieGoal: (goal: number) => Promise<void>;
}

function formatUserFacingError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.toLowerCase().includes('quota')) {
    return 'Cloud database daily free-tier limit reached. Please try again after midnight Pacific.';
  }
  if (msg.toLowerCase().includes('permission')) {
    return 'Permission denied while syncing your plan. Please sign in again with a verified Google account.';
  }
  return 'Could not save that change to the cloud. Please try again.';
}

export function usePlannerStore(): PlannerStore {
  const todayRef = useRef<string>(getTodayDateString());
  const initialLocal = useRef<LocalSnapshot | null>(null);
  if (!initialLocal.current) {
    initialLocal.current = loadLocalSnapshot(todayRef.current);
  }

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [dataActionBusy, setDataActionBusy] = useState(false);
  const [needsStarterPrompt, setNeedsStarterPrompt] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string>('');
  const [theme, setTheme] = useState<ThemeMode>(() => readStoredTheme());
  const [language, setLanguage] = useState<AppLanguage>(() => readStoredLanguage());
  const [localBackupCounts, setLocalBackupCounts] = useState<LocalBackupCounts>(() =>
    readRawLocalBackupCounts(),
  );

  const [recipes, setRecipes] = useState<Recipe[]>(initialLocal.current.recipes);
  const [mealSlots, setMealSlots] = useState<MealSlot[]>(initialLocal.current.mealSlots);
  const [checkedByWeek, setCheckedByWeek] = useState<Record<string, string[]>>(
    initialLocal.current.checkedByWeek,
  );
  const [customItems, setCustomItems] = useState<CustomGroceryItem[]>(
    initialLocal.current.customItems,
  );
  const [calorieLogs, setCalorieLogs] = useState<CalorieLog[]>(initialLocal.current.calorieLogs);
  const [dailyCalorieGoal, setDailyCalorieGoal] = useState<number>(
    initialLocal.current.dailyCalorieGoal,
  );

  const themeRef = useRef<ThemeMode>(theme);
  const languageRef = useRef<AppLanguage>(language);
  const dailyGoalRef = useRef<number>(dailyCalorieGoal);
  themeRef.current = theme;
  languageRef.current = language;
  dailyGoalRef.current = dailyCalorieGoal;

  // Track which groceryWeeks documents currently exist in Firestore so we pick setDoc vs updateDoc accurately
  const existingGroceryDocsRef = useRef<Set<string>>(new Set());

  // Apply .dark class to <html> and persist fast boot key
  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
    const root = document.documentElement;
    const apply = (isDark: boolean) => {
      root.classList.toggle('dark', isDark);
    };
    if (theme === 'dark') {
      apply(true);
      return;
    }
    if (theme === 'light') {
      apply(false);
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    apply(media.matches);
    const onChange = (e: MediaQueryListEvent) => apply(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);

  // Apply <html lang> and persist fast boot key
  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // ignore
    }
  }, [language]);

  // Persist guest changes locally when signed out
  useEffect(() => {
    if (!authReady || user) return;
    saveLocalSnapshot({
      recipes,
      mealSlots,
      checkedByWeek,
      customItems,
      calorieLogs,
      dailyCalorieGoal,
      theme,
      language,
    });
    setLocalBackupCounts(readRawLocalBackupCounts());
  }, [
    authReady,
    user,
    recipes,
    mealSlots,
    checkedByWeek,
    customItems,
    calorieLogs,
    dailyCalorieGoal,
    theme,
    language,
  ]);

  // Boot connection check & auth subscription
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setLocalBackupCounts(readRawLocalBackupCounts());
      if (!nextUser) {
        const local = loadLocalSnapshot(todayRef.current);
        setRecipes(local.recipes);
        setMealSlots(local.mealSlots);
        setCheckedByWeek(local.checkedByWeek);
        setCustomItems(local.customItems);
        setCalorieLogs(local.calorieLogs);
        setDailyCalorieGoal(local.dailyCalorieGoal);
        setDisplayName('');
        setNeedsStarterPrompt(false);
        setCloudLoading(false);
        existingGroceryDocsRef.current.clear();
      }
    });
    return unsub;
  }, []);

  // Subscribe to Firestore collections once authenticated
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) return;

    let cancelled = false;
    const unsubs: Unsubscribe[] = [];
    setCloudLoading(true);
    setSyncError(null);

    const reportSnapshotError = (err: unknown, path: string) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        if (!cancelled) {
          setSyncError(formatUserFacingError(wrapped));
          setCloudLoading(false);
        }
      }
    };

    async function bootstrapAndListen(activeUid: string) {
      const profilePath = `users/${activeUid}`;
      try {
        const profileRef = doc(db, 'users', activeUid);
        const profileSnap = await getDoc(profileRef);
        if (!profileSnap.exists()) {
          const initialName = (auth.currentUser?.displayName ?? '')
            .trim()
            .slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
          const initialGoal = clampCalorieGoal(dailyGoalRef.current);
          const initialTheme = themeRef.current;
          const initialLang = languageRef.current;
          await setDoc(profileRef, {
            ownerId: activeUid,
            displayName: initialName,
            seeded: false,
            dailyCalorieGoal: initialGoal,
            theme: initialTheme,
            language: initialLang,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!cancelled) {
            setDisplayName(initialName);
            setNeedsStarterPrompt(true);
            setDailyCalorieGoal(initialGoal);
          }
        } else {
          const data = profileSnap.data();
          if (!cancelled) {
            setDisplayName(
              typeof data.displayName === 'string'
                ? data.displayName
                : (auth.currentUser?.displayName ?? '').trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
            );
            setNeedsStarterPrompt(data.seeded !== true);
            setDailyCalorieGoal(
              typeof data.dailyCalorieGoal === 'number'
                ? clampCalorieGoal(data.dailyCalorieGoal)
                : DEFAULT_DAILY_CALORIE_GOAL,
            );
            if (isThemeMode(data.theme)) {
              setTheme(data.theme);
            }
            if (isAppLanguage(data.language)) {
              setLanguage(data.language);
            }
          }
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, profilePath);
        } catch (wrapped) {
          if (!cancelled) {
            setSyncError(formatUserFacingError(wrapped));
            setCloudLoading(false);
          }
          return;
        }
      }

      if (cancelled) return;

      let loadedCount = 0;
      const markLoaded = () => {
        loadedCount += 1;
        if (loadedCount >= 2 && !cancelled) {
          setCloudLoading(false);
        }
      };

      const recipesPath = `users/${activeUid}/recipes`;
      const recipesQ = query(
        collection(db, recipesPath),
        where('ownerId', '==', activeUid),
        limit(500),
      );
      unsubs.push(
        onSnapshot(
          recipesQ,
          (snap) => {
            if (cancelled) return;
            const list: Recipe[] = snap.docs.map((d) => {
              const raw = d.data();
              return {
                id: d.id,
                title: String(raw.title ?? ''),
                description: String(raw.description ?? ''),
                mealType: raw.mealType as MealType,
                baseServings: Number(raw.baseServings ?? 2),
                prepMinutes: Number(raw.prepMinutes ?? 0),
                cookMinutes: Number(raw.cookMinutes ?? 0),
                imageKey: String(raw.imageKey ?? 'typographic'),
                isFavorite: Boolean(raw.isFavorite),
                ingredients: Array.isArray(raw.ingredients) ? raw.ingredients : [],
                steps: Array.isArray(raw.steps) ? raw.steps : [],
              };
            });
            list.sort((a, b) => a.title.localeCompare(b.title));
            setRecipes(list);
            markLoaded();
          },
          (err) => reportSnapshotError(err, recipesPath),
        ),
      );

      const slotsPath = `users/${activeUid}/mealSlots`;
      const slotsQ = query(
        collection(db, slotsPath),
        where('ownerId', '==', activeUid),
        limit(500),
      );
      unsubs.push(
        onSnapshot(
          slotsQ,
          (snap) => {
            if (cancelled) return;
            const list: MealSlot[] = snap.docs.map((d) => {
              const raw = d.data();
              return {
                id: d.id,
                weekKey: String(raw.weekKey ?? ''),
                date: String(raw.date ?? ''),
                mealType: raw.mealType as MealType,
                recipeId: String(raw.recipeId ?? ''),
                servings: Number(raw.servings ?? 2),
              };
            });
            setMealSlots(list);
            markLoaded();
          },
          (err) => reportSnapshotError(err, slotsPath),
        ),
      );

      const groceryPath = `users/${activeUid}/groceryWeeks`;
      const groceryQ = query(
        collection(db, groceryPath),
        where('ownerId', '==', activeUid),
        limit(104),
      );
      unsubs.push(
        onSnapshot(
          groceryQ,
          (snap) => {
            if (cancelled) return;
            const next: Record<string, string[]> = {};
            const ids = new Set<string>();
            for (const d of snap.docs) {
              ids.add(d.id);
              const raw = d.data();
              next[d.id] = Array.isArray(raw.checkedKeys)
                ? raw.checkedKeys.map(String)
                : [];
            }
            existingGroceryDocsRef.current = ids;
            setCheckedByWeek(next);
          },
          (err) => reportSnapshotError(err, groceryPath),
        ),
      );

      const customPath = `users/${activeUid}/customItems`;
      const customQ = query(
        collection(db, customPath),
        where('ownerId', '==', activeUid),
        limit(500),
      );
      unsubs.push(
        onSnapshot(
          customQ,
          (snap) => {
            if (cancelled) return;
            const list: CustomGroceryItem[] = snap.docs.map((d) => {
              const raw = d.data();
              return {
                id: d.id,
                weekKey: String(raw.weekKey ?? ''),
                name: String(raw.name ?? ''),
                quantity: String(raw.quantity ?? ''),
                category: raw.category as GroceryCategory,
                checked: Boolean(raw.checked),
              };
            });
            setCustomItems(list);
          },
          (err) => reportSnapshotError(err, customPath),
        ),
      );

      const caloriePath = `users/${activeUid}/calorieLogs`;
      const calorieQ = query(
        collection(db, caloriePath),
        where('ownerId', '==', activeUid),
        limit(1000),
      );
      unsubs.push(
        onSnapshot(
          calorieQ,
          (snap) => {
            if (cancelled) return;
            const list: CalorieLog[] = snap.docs.map((d) => {
              const raw = d.data();
              const createdAtIso =
                raw.createdAt && typeof raw.createdAt.toDate === 'function'
                  ? raw.createdAt.toDate().toISOString()
                  : undefined;
              return {
                id: d.id,
                weekKey: String(raw.weekKey ?? ''),
                date: String(raw.date ?? ''),
                mealType: raw.mealType as MealType,
                name: String(raw.name ?? ''),
                calories: Math.max(0, Math.round(Number(raw.calories ?? 0))),
                portion: String(raw.portion ?? ''),
                notes: String(raw.notes ?? ''),
                recipeId: String(raw.recipeId ?? ''),
                createdAt: createdAtIso,
              };
            });
            setCalorieLogs(list);
          },
          (err) => reportSnapshotError(err, caloriePath),
        ),
      );
    }

    void bootstrapAndListen(uid);

    return () => {
      cancelled = true;
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, uid]);

  const runWrite = useCallback(
    async <T,>(
      op: OperationType,
      path: string,
      fn: () => Promise<T>,
    ): Promise<T | undefined> => {
      try {
        return await fn();
      } catch (err) {
        try {
          handleFirestoreError(err, op, path);
        } catch (wrapped) {
          setSyncError(formatUserFacingError(wrapped));
        }
        return undefined;
      }
    },
    [],
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setSyncError('Google sign-in could not be completed. Please try again.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setSyncError(null);
    try {
      await signOut(auth);
    } catch {
      setSyncError('Could not sign out right now. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const writeMissingRecords = useCallback(
    async (
      candidateRecipes: Recipe[],
      candidateSlots: MealSlot[],
      candidateExtras: CustomGroceryItem[],
      markSeeded: boolean,
      candidateCheckedByWeek: Record<string, string[]> = {},
      candidateCalorieLogs: CalorieLog[] = [],
    ): Promise<WriteMissingResult> => {
      const existingRecipeIds = new Set(recipes.map((r) => r.id));
      const newRecipes = candidateRecipes.filter(
        (r) =>
          SCHEMA_LIMITS.ID_PATTERN.test(r.id) &&
          !existingRecipeIds.has(r.id) &&
          r.title.trim().length > 0 &&
          r.ingredients.length > 0 &&
          r.steps.length > 0,
      );

      const candidateImageById = new Map<string, string>(
        candidateRecipes.map((r) => [r.id, r.imageKey]),
      );
      const imageUpgrades = recipes
        .map((r) => {
          if (r.imageKey !== 'typographic') return null;
          const nextKey = candidateImageById.get(r.id);
          if (!nextKey || nextKey === 'typographic' || !SCHEMA_LIMITS.IMAGE_KEY_PATTERN.test(nextKey)) {
            return null;
          }
          return { id: r.id, imageKey: nextKey };
        })
        .filter((u): u is { id: string; imageKey: string } => u !== null);

      const availableRecipeIds = new Set<string>([
        ...existingRecipeIds,
        ...newRecipes.map((r) => r.id),
      ]);
      const existingSlotIds = new Set(mealSlots.map((s) => s.id));
      const occupiedSlots = new Set(mealSlots.map((s) => `${s.date}::${s.mealType}`));
      const newSlots: MealSlot[] = [];
      for (const s of candidateSlots) {
        const key = `${s.date}::${s.mealType}`;
        if (
          SCHEMA_LIMITS.ID_PATTERN.test(s.id) &&
          SCHEMA_LIMITS.WEEK_KEY_PATTERN.test(s.weekKey) &&
          SCHEMA_LIMITS.DATE_PATTERN.test(s.date) &&
          availableRecipeIds.has(s.recipeId) &&
          !existingSlotIds.has(s.id) &&
          !occupiedSlots.has(key)
        ) {
          newSlots.push(s);
          existingSlotIds.add(s.id);
          occupiedSlots.add(key);
        }
      }

      const existingCustomIds = new Set(customItems.map((c) => c.id));
      const newExtras = candidateExtras.filter(
        (c) =>
          SCHEMA_LIMITS.ID_PATTERN.test(c.id) &&
          SCHEMA_LIMITS.WEEK_KEY_PATTERN.test(c.weekKey) &&
          !existingCustomIds.has(c.id) &&
          c.name.trim().length > 0,
      );

      const mergedCheckedUpdates: Array<{ weekKey: string; keys: string[]; exists: boolean }> = [];
      for (const [wk, incomingKeys] of Object.entries(candidateCheckedByWeek)) {
        if (!SCHEMA_LIMITS.WEEK_KEY_PATTERN.test(wk) || !Array.isArray(incomingKeys)) continue;
        const cleanIncoming = incomingKeys.filter(
          (k) => typeof k === 'string' && k.length > 0 && k.length <= 160,
        );
        if (cleanIncoming.length === 0) continue;
        const currentKeys = checkedByWeek[wk] ?? [];
        const currentSet = new Set(currentKeys);
        const hasNew = cleanIncoming.some((k) => !currentSet.has(k));
        if (!hasNew) continue;
        const merged = Array.from(new Set([...currentKeys, ...cleanIncoming])).slice(
          0,
          SCHEMA_LIMITS.CHECKED_KEYS_MAX,
        );
        mergedCheckedUpdates.push({
          weekKey: wk,
          keys: merged,
          exists: existingGroceryDocsRef.current.has(wk),
        });
      }

      const existingLogIds = new Set(calorieLogs.map((l) => l.id));
      const newLogs: CalorieLog[] = [];
      for (const l of candidateCalorieLogs) {
        const cleanName = (l.name ?? '').trim().slice(0, SCHEMA_LIMITS.CALORIE_NAME_MAX);
        const cleanCalories = Math.max(
          SCHEMA_LIMITS.CALORIES_MIN,
          Math.min(SCHEMA_LIMITS.CALORIES_MAX, Math.round(Number(l.calories) || 0)),
        );
        if (
          SCHEMA_LIMITS.ID_PATTERN.test(l.id) &&
          !existingLogIds.has(l.id) &&
          SCHEMA_LIMITS.DATE_PATTERN.test(l.date) &&
          cleanName.length > 0 &&
          Number.isFinite(cleanCalories) &&
          cleanCalories >= SCHEMA_LIMITS.CALORIES_MIN
        ) {
          const safeWeek = SCHEMA_LIMITS.WEEK_KEY_PATTERN.test(l.weekKey)
            ? l.weekKey
            : getWeekKey(l.date);
          newLogs.push({
            id: l.id,
            weekKey: safeWeek,
            date: l.date,
            mealType: l.mealType,
            name: cleanName,
            calories: cleanCalories,
            portion: (l.portion ?? '').trim().slice(0, SCHEMA_LIMITS.CALORIE_PORTION_MAX),
            notes: (l.notes ?? '').trim().slice(0, SCHEMA_LIMITS.CALORIE_NOTES_MAX),
            recipeId: l.recipeId && SCHEMA_LIMITS.ID_PATTERN.test(l.recipeId) ? l.recipeId : '',
          });
          existingLogIds.add(l.id);
        }
      }

      if (!uid) {
        if (newRecipes.length > 0 || imageUpgrades.length > 0) {
          const upgradeMap = new Map(imageUpgrades.map((u) => [u.id, u.imageKey]));
          setRecipes((prev) => [
            ...prev.map((r) => (upgradeMap.has(r.id) ? { ...r, imageKey: upgradeMap.get(r.id)! } : r)),
            ...newRecipes,
          ]);
        }
        if (newSlots.length > 0) {
          setMealSlots((prev) => [...prev, ...newSlots]);
        }
        if (newExtras.length > 0) {
          setCustomItems((prev) => [...prev, ...newExtras]);
        }
        if (mergedCheckedUpdates.length > 0) {
          setCheckedByWeek((prev) => {
            const next = { ...prev };
            for (const entry of mergedCheckedUpdates) {
              next[entry.weekKey] = entry.keys;
            }
            return next;
          });
        }
        if (newLogs.length > 0) {
          setCalorieLogs((prev) => [...prev, ...newLogs]);
        }
        return {
          addedRecipes: newRecipes.length,
          addedMeals: newSlots.length,
          addedExtras: newExtras.length,
          addedLogs: newLogs.length,
          addedCheckedWeeks: mergedCheckedUpdates.length,
          updatedImages: imageUpgrades.length,
        };
      }

      const shouldUpdateSeeded = markSeeded && needsStarterPrompt;
      if (
        newRecipes.length === 0 &&
        imageUpgrades.length === 0 &&
        newSlots.length === 0 &&
        newExtras.length === 0 &&
        mergedCheckedUpdates.length === 0 &&
        newLogs.length === 0 &&
        !shouldUpdateSeeded
      ) {
        return {
          addedRecipes: 0,
          addedMeals: 0,
          addedExtras: 0,
          addedLogs: 0,
          addedCheckedWeeks: 0,
          updatedImages: 0,
        };
      }

      setDataActionBusy(true);
      try {
        // Phase 1: commit recipes before mealSlots because firestore.rules checks hasRecipe via existsAfter
        const recipeOps: Array<(batch: WriteBatch) => void> = [];
        for (const r of newRecipes) {
          const cleanSteps = r.steps
            .slice(0, SCHEMA_LIMITS.STEP_MAX_COUNT)
            .map((step) => step.trim().slice(0, SCHEMA_LIMITS.STEP_MAX_LENGTH))
            .filter((step) => step.length > 0);
          if (cleanSteps.length === 0) continue;
          recipeOps.push((batch) => {
            batch.set(doc(db, 'users', uid, 'recipes', r.id), {
              ownerId: uid,
              title: r.title.trim().slice(0, SCHEMA_LIMITS.TITLE_MAX),
              description: r.description.trim().slice(0, SCHEMA_LIMITS.DESCRIPTION_MAX),
              mealType: r.mealType,
              baseServings: clampServings(r.baseServings),
              prepMinutes: Math.max(
                SCHEMA_LIMITS.MINUTES_MIN,
                Math.min(SCHEMA_LIMITS.MINUTES_MAX, Math.round(r.prepMinutes)),
              ),
              cookMinutes: Math.max(
                SCHEMA_LIMITS.MINUTES_MIN,
                Math.min(SCHEMA_LIMITS.MINUTES_MAX, Math.round(r.cookMinutes)),
              ),
              imageKey: SCHEMA_LIMITS.IMAGE_KEY_PATTERN.test(r.imageKey)
                ? r.imageKey
                : 'typographic',
              isFavorite: Boolean(r.isFavorite),
              ingredients: r.ingredients.slice(0, SCHEMA_LIMITS.INGREDIENT_MAX_COUNT).map((ing) => ({
                id: SCHEMA_LIMITS.ID_PATTERN.test(ing.id) ? ing.id : createId('ing'),
                name: ing.name.trim().slice(0, SCHEMA_LIMITS.INGREDIENT_NAME_MAX),
                amount: Math.max(
                  0.001,
                  Math.min(SCHEMA_LIMITS.INGREDIENT_MAX_AMOUNT, Number(ing.amount) || 1),
                ),
                unit: ing.unit.trim().slice(0, SCHEMA_LIMITS.INGREDIENT_UNIT_MAX),
                category: ing.category,
              })),
              steps: cleanSteps,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        }
        for (const u of imageUpgrades) {
          recipeOps.push((batch) => {
            batch.update(doc(db, 'users', uid, 'recipes', u.id), {
              imageKey: u.imageKey,
              updatedAt: serverTimestamp(),
            });
          });
        }

        // Phase 2: mealSlots, customItems, groceryWeeks, calorieLogs, and seeded sentinel
        const secondaryOps: Array<(batch: WriteBatch) => void> = [];
        for (const s of newSlots) {
          secondaryOps.push((batch) => {
            batch.set(doc(db, 'users', uid, 'mealSlots', s.id), {
              ownerId: uid,
              weekKey: s.weekKey,
              date: s.date,
              mealType: s.mealType,
              recipeId: s.recipeId,
              servings: clampServings(s.servings),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        }
        for (const c of newExtras) {
          secondaryOps.push((batch) => {
            batch.set(doc(db, 'users', uid, 'customItems', c.id), {
              ownerId: uid,
              weekKey: c.weekKey,
              name: c.name.trim().slice(0, SCHEMA_LIMITS.INGREDIENT_NAME_MAX),
              quantity: c.quantity.trim().slice(0, SCHEMA_LIMITS.CUSTOM_QTY_MAX),
              category: c.category,
              checked: Boolean(c.checked),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        }
        for (const entry of mergedCheckedUpdates) {
          if (entry.exists) {
            secondaryOps.push((batch) => {
              batch.update(doc(db, 'users', uid, 'groceryWeeks', entry.weekKey), {
                checkedKeys: entry.keys,
                updatedAt: serverTimestamp(),
              });
            });
          } else {
            secondaryOps.push((batch) => {
              batch.set(doc(db, 'users', uid, 'groceryWeeks', entry.weekKey), {
                ownerId: uid,
                weekKey: entry.weekKey,
                checkedKeys: entry.keys,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            });
          }
        }
        for (const l of newLogs) {
          secondaryOps.push((batch) => {
            batch.set(doc(db, 'users', uid, 'calorieLogs', l.id), {
              ownerId: uid,
              weekKey: l.weekKey,
              date: l.date,
              mealType: l.mealType,
              name: l.name,
              calories: l.calories,
              portion: l.portion,
              notes: l.notes,
              recipeId: l.recipeId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        }
        if (shouldUpdateSeeded) {
          secondaryOps.push((batch) => {
            batch.update(doc(db, 'users', uid), {
              seeded: true,
              updatedAt: serverTimestamp(),
            });
          });
        }

        const committed = await runWrite(OperationType.WRITE, `users/${uid}`, async () => {
          if (recipeOps.length > 0) {
            await commitChunkedBatches(recipeOps, 250);
          }
          if (secondaryOps.length > 0) {
            await commitChunkedBatches(secondaryOps, 250);
          }
          for (const entry of mergedCheckedUpdates) {
            existingGroceryDocsRef.current.add(entry.weekKey);
          }
          if (shouldUpdateSeeded) {
            setNeedsStarterPrompt(false);
          }
          return true;
        });

        if (!committed) {
          return {
            addedRecipes: 0,
            addedMeals: 0,
            addedExtras: 0,
            addedLogs: 0,
            addedCheckedWeeks: 0,
            updatedImages: 0,
            failed: true,
          };
        }

        return {
          addedRecipes: newRecipes.length,
          addedMeals: newSlots.length,
          addedExtras: newExtras.length,
          addedLogs: newLogs.length,
          addedCheckedWeeks: mergedCheckedUpdates.length,
          updatedImages: imageUpgrades.length,
        };
      } finally {
        setDataActionBusy(false);
      }
    },
    [uid, recipes, mealSlots, customItems, checkedByWeek, calorieLogs, needsStarterPrompt, runWrite],
  );

  const loadSampleData = useCallback(
    async (anchorDateStr: string) => {
      return writeMissingRecords(
        SEED_RECIPES,
        buildSeedMealSlots(anchorDateStr),
        buildSeedCustomItems(anchorDateStr),
        true,
        {},
        buildSeedCalorieLogs(anchorDateStr),
      );
    },
    [writeMissingRecords],
  );

  const syncLocalDataToAccount = useCallback(async (): Promise<WriteMissingResult> => {
    const empty: WriteMissingResult = {
      addedRecipes: 0,
      addedMeals: 0,
      addedExtras: 0,
      addedLogs: 0,
      addedCheckedWeeks: 0,
      updatedImages: 0,
    };
    if (!uid) return empty;
    const rawExists = (() => {
      try {
        return Boolean(window.localStorage.getItem(LOCAL_STORAGE_KEY));
      } catch {
        return false;
      }
    })();
    if (!rawExists) return empty;
    const local = loadLocalSnapshot(todayRef.current);
    const hasLocal =
      local.recipes.length > 0 ||
      local.mealSlots.length > 0 ||
      local.customItems.length > 0 ||
      local.calorieLogs.length > 0 ||
      Object.values(local.checkedByWeek).some((arr) => arr.length > 0);
    if (!hasLocal) return empty;
    const res = await writeMissingRecords(
      local.recipes.slice(0, 500),
      local.mealSlots.slice(0, 500),
      local.customItems.slice(0, 500),
      true,
      local.checkedByWeek,
      local.calorieLogs.slice(0, 1000),
    );
    if (!res.failed) {
      const nextGoal = clampCalorieGoal(local.dailyCalorieGoal);
      const nextTheme = isThemeMode(local.theme) ? local.theme : themeRef.current;
      const nextLang = isAppLanguage(local.language) ? local.language : languageRef.current;
      if (
        nextGoal !== dailyGoalRef.current ||
        nextTheme !== themeRef.current ||
        nextLang !== languageRef.current
      ) {
        await runWrite(OperationType.UPDATE, `users/${uid}`, async () => {
          await updateDoc(doc(db, 'users', uid), {
            dailyCalorieGoal: nextGoal,
            theme: nextTheme,
            language: nextLang,
            updatedAt: serverTimestamp(),
          });
          setDailyCalorieGoal(nextGoal);
          setTheme(nextTheme);
          setLanguage(nextLang);
        });
      }
      setLocalBackupCounts(readRawLocalBackupCounts());
    }
    return res;
  }, [uid, writeMissingRecords, runWrite]);

  const importStarterToCloud = useCallback(async (): Promise<WriteMissingResult> => {
    const counts = readRawLocalBackupCounts();
    if (counts.total === 0) {
      return loadSampleData(todayRef.current);
    }
    return syncLocalDataToAccount();
  }, [loadSampleData, syncLocalDataToAccount]);

  const importBackupData = useCallback(
    async (backup: ValidatedBackup): Promise<WriteMissingResult> => {
      const res = await writeMissingRecords(
        backup.recipes,
        backup.mealSlots,
        backup.customItems,
        needsStarterPrompt,
        backup.checkedByWeek,
        backup.calorieLogs,
      );
      if (!res.failed && typeof backup.dailyCalorieGoal === 'number') {
        const safeGoal = clampCalorieGoal(backup.dailyCalorieGoal);
        setDailyCalorieGoal(safeGoal);
        if (uid) {
          await runWrite(OperationType.UPDATE, `users/${uid}`, async () => {
            await updateDoc(doc(db, 'users', uid), {
              dailyCalorieGoal: safeGoal,
              updatedAt: serverTimestamp(),
            });
          });
        }
      }
      return res;
    },
    [uid, needsStarterPrompt, writeMissingRecords, runWrite],
  );

  const dismissStarterPrompt = useCallback(async () => {
    if (!uid) return;
    await runWrite(OperationType.UPDATE, `users/${uid}`, async () => {
      await updateDoc(doc(db, 'users', uid), {
        seeded: true,
        updatedAt: serverTimestamp(),
      });
      setNeedsStarterPrompt(false);
    });
  }, [uid, runWrite]);

  const saveRecipe = useCallback(
    async (
      data: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string,
    ): Promise<Recipe> => {
      const id = existingId && SCHEMA_LIMITS.ID_PATTERN.test(existingId)
        ? existingId
        : createId('rec');
      const recipe: Recipe = { ...data, id };

      if (!uid) {
        setRecipes((prev) => {
          const exists = prev.some((r) => r.id === id);
          const next = exists ? prev.map((r) => (r.id === id ? recipe : r)) : [recipe, ...prev];
          return next;
        });
        return recipe;
      }

      const path = `users/${uid}/recipes/${id}`;
      if (existingId) {
        await runWrite(OperationType.UPDATE, path, async () => {
          await updateDoc(doc(db, path), {
            title: data.title,
            description: data.description,
            mealType: data.mealType,
            baseServings: data.baseServings,
            prepMinutes: data.prepMinutes,
            cookMinutes: data.cookMinutes,
            imageKey: data.imageKey,
            isFavorite: data.isFavorite,
            ingredients: data.ingredients,
            steps: data.steps,
            updatedAt: serverTimestamp(),
          });
        });
      } else {
        await runWrite(OperationType.CREATE, path, async () => {
          await setDoc(doc(db, path), {
            ownerId: uid,
            ...data,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      }
      return recipe;
    },
    [uid, runWrite],
  );

  const deleteRecipe = useCallback(
    async (recipeId: string) => {
      const relatedSlots = mealSlots.filter((s) => s.recipeId === recipeId);
      if (!uid) {
        setRecipes((prev) => prev.filter((r) => r.id !== recipeId));
        setMealSlots((prev) => prev.filter((s) => s.recipeId !== recipeId));
        return;
      }

      const path = `users/${uid}/recipes/${recipeId}`;
      await runWrite(OperationType.DELETE, path, async () => {
        const batch = writeBatch(db);
        batch.delete(doc(db, path));
        for (const s of relatedSlots) {
          batch.delete(doc(db, 'users', uid, 'mealSlots', s.id));
        }
        await batch.commit();
      });
    },
    [uid, mealSlots, runWrite],
  );

  const toggleFavorite = useCallback(
    async (recipeId: string) => {
      const target = recipes.find((r) => r.id === recipeId);
      if (!target) return;
      const nextFav = !target.isFavorite;

      if (!uid) {
        setRecipes((prev) =>
          prev.map((r) => (r.id === recipeId ? { ...r, isFavorite: nextFav } : r)),
        );
        return;
      }

      const path = `users/${uid}/recipes/${recipeId}`;
      await runWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, path), {
          isFavorite: nextFav,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, recipes, runWrite],
  );

  const scheduleMeal = useCallback(
    async (date: string, mealType: MealType, recipeId: string, servings: number) => {
      const safeServings = clampServings(servings);
      const weekKey = getWeekKey(date);
      const existing = mealSlots.find(
        (s) => s.date === date && s.mealType === mealType,
      );

      if (!uid) {
        if (existing) {
          setMealSlots((prev) =>
            prev.map((s) =>
              s.id === existing.id ? { ...s, recipeId, servings: safeServings } : s,
            ),
          );
        } else {
          setMealSlots((prev) => [
            ...prev,
            {
              id: createId('slot'),
              weekKey,
              date,
              mealType,
              recipeId,
              servings: safeServings,
            },
          ]);
        }
        return;
      }

      if (existing) {
        const path = `users/${uid}/mealSlots/${existing.id}`;
        await runWrite(OperationType.UPDATE, path, async () => {
          await updateDoc(doc(db, path), {
            recipeId,
            servings: safeServings,
            updatedAt: serverTimestamp(),
          });
        });
      } else {
        const id = createId('slot');
        const path = `users/${uid}/mealSlots/${id}`;
        await runWrite(OperationType.CREATE, path, async () => {
          await setDoc(doc(db, path), {
            ownerId: uid,
            weekKey,
            date,
            mealType,
            recipeId,
            servings: safeServings,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      }
    },
    [uid, mealSlots, runWrite],
  );

  const moveMealSlot = useCallback(
    async (slotId: string, date: string, mealType: MealType) => {
      const source = mealSlots.find((s) => s.id === slotId);
      if (!source) return;
      if (source.date === date && source.mealType === mealType) return;

      const weekKey = getWeekKey(date);
      const occupant = mealSlots.find(
        (s) => s.date === date && s.mealType === mealType && s.id !== slotId,
      );

      if (!uid) {
        setMealSlots((prev) =>
          prev.map((s) => {
            if (s.id === slotId) {
              return { ...s, weekKey, date, mealType };
            }
            if (occupant && s.id === occupant.id) {
              return {
                ...s,
                weekKey: source.weekKey,
                date: source.date,
                mealType: source.mealType,
              };
            }
            return s;
          }),
        );
        return;
      }

      const path = `users/${uid}/mealSlots/${slotId}`;
      await runWrite(OperationType.UPDATE, path, async () => {
        const batch = writeBatch(db);
        batch.update(doc(db, path), {
          weekKey,
          date,
          mealType,
          updatedAt: serverTimestamp(),
        });
        if (occupant) {
          batch.update(doc(db, 'users', uid, 'mealSlots', occupant.id), {
            weekKey: source.weekKey,
            date: source.date,
            mealType: source.mealType,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      });
    },
    [uid, mealSlots, runWrite],
  );

  const updateSlotServings = useCallback(
    async (slotId: string, servings: number) => {
      const safeServings = clampServings(servings);
      if (!uid) {
        setMealSlots((prev) =>
          prev.map((s) => (s.id === slotId ? { ...s, servings: safeServings } : s)),
        );
        return;
      }

      const path = `users/${uid}/mealSlots/${slotId}`;
      await runWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, path), {
          servings: safeServings,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runWrite],
  );

  const removeMealSlot = useCallback(
    async (slotId: string) => {
      if (!uid) {
        setMealSlots((prev) => prev.filter((s) => s.id !== slotId));
        return;
      }

      const path = `users/${uid}/mealSlots/${slotId}`;
      await runWrite(OperationType.DELETE, path, async () => {
        await deleteDoc(doc(db, path));
      });
    },
    [uid, runWrite],
  );

  const clearWeekSlots = useCallback(
    async (weekKey: string) => {
      const targets = mealSlots.filter((s) => s.weekKey === weekKey);
      if (targets.length === 0) return;

      if (!uid) {
        setMealSlots((prev) => prev.filter((s) => s.weekKey !== weekKey));
        return;
      }

      const path = `users/${uid}/mealSlots`;
      await runWrite(OperationType.DELETE, path, async () => {
        const batch = writeBatch(db);
        for (const s of targets) {
          batch.delete(doc(db, 'users', uid, 'mealSlots', s.id));
        }
        await batch.commit();
      });
    },
    [uid, mealSlots, runWrite],
  );

  const writeCheckedKeys = useCallback(
    async (weekKey: string, nextKeys: string[]) => {
      const bounded = nextKeys.slice(0, SCHEMA_LIMITS.CHECKED_KEYS_MAX);
      if (!uid) {
        setCheckedByWeek((prev) => ({ ...prev, [weekKey]: bounded }));
        return;
      }

      const path = `users/${uid}/groceryWeeks/${weekKey}`;
      const exists = existingGroceryDocsRef.current.has(weekKey);
      if (exists) {
        await runWrite(OperationType.UPDATE, path, async () => {
          await updateDoc(doc(db, path), {
            checkedKeys: bounded,
            updatedAt: serverTimestamp(),
          });
        });
      } else {
        await runWrite(OperationType.CREATE, path, async () => {
          await setDoc(doc(db, path), {
            ownerId: uid,
            weekKey,
            checkedKeys: bounded,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          existingGroceryDocsRef.current.add(weekKey);
        });
      }
    },
    [uid, runWrite],
  );

  const toggleGroceryChecked = useCallback(
    async (weekKey: string, itemKey: string) => {
      const current = new Set(checkedByWeek[weekKey] ?? []);
      if (current.has(itemKey)) {
        current.delete(itemKey);
      } else {
        current.add(itemKey);
      }
      await writeCheckedKeys(weekKey, Array.from(current));
    },
    [checkedByWeek, writeCheckedKeys],
  );

  const uncheckAllGrocery = useCallback(
    async (weekKey: string) => {
      await writeCheckedKeys(weekKey, []);
      const checkedCustom = customItems.filter((c) => c.weekKey === weekKey && c.checked);
      if (checkedCustom.length === 0) return;

      if (!uid) {
        setCustomItems((prev) =>
          prev.map((c) => (c.weekKey === weekKey ? { ...c, checked: false } : c)),
        );
        return;
      }

      await runWrite(OperationType.UPDATE, `users/${uid}/customItems`, async () => {
        const batch = writeBatch(db);
        for (const c of checkedCustom) {
          batch.update(doc(db, 'users', uid, 'customItems', c.id), {
            checked: false,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      });
    },
    [uid, customItems, writeCheckedKeys, runWrite],
  );

  const addCustomGroceryItem = useCallback(
    async (weekKey: string, name: string, quantity: string, category: GroceryCategory) => {
      const id = createId('itm');
      const item: CustomGroceryItem = {
        id,
        weekKey,
        name: name.trim().slice(0, SCHEMA_LIMITS.INGREDIENT_NAME_MAX),
        quantity: quantity.trim().slice(0, SCHEMA_LIMITS.CUSTOM_QTY_MAX),
        category,
        checked: false,
      };

      if (!uid) {
        setCustomItems((prev) => [...prev, item]);
        return;
      }

      const path = `users/${uid}/customItems/${id}`;
      await runWrite(OperationType.CREATE, path, async () => {
        await setDoc(doc(db, path), {
          ownerId: uid,
          weekKey: item.weekKey,
          name: item.name,
          quantity: item.quantity,
          category: item.category,
          checked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runWrite],
  );

  const toggleCustomGroceryItem = useCallback(
    async (itemId: string) => {
      const target = customItems.find((c) => c.id === itemId);
      if (!target) return;
      const nextChecked = !target.checked;

      if (!uid) {
        setCustomItems((prev) =>
          prev.map((c) => (c.id === itemId ? { ...c, checked: nextChecked } : c)),
        );
        return;
      }

      const path = `users/${uid}/customItems/${itemId}`;
      await runWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, path), {
          checked: nextChecked,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, customItems, runWrite],
  );

  const removeCustomGroceryItem = useCallback(
    async (itemId: string) => {
      if (!uid) {
        setCustomItems((prev) => prev.filter((c) => c.id !== itemId));
        return;
      }

      const path = `users/${uid}/customItems/${itemId}`;
      await runWrite(OperationType.DELETE, path, async () => {
        await deleteDoc(doc(db, path));
      });
    },
    [uid, runWrite],
  );

  const clearCheckedCustomItems = useCallback(
    async (weekKey: string) => {
      const targets = customItems.filter((c) => c.weekKey === weekKey && c.checked);
      if (targets.length === 0) return;

      if (!uid) {
        setCustomItems((prev) =>
          prev.filter((c) => !(c.weekKey === weekKey && c.checked)),
        );
        return;
      }

      await runWrite(OperationType.DELETE, `users/${uid}/customItems`, async () => {
        const batch = writeBatch(db);
        for (const c of targets) {
          batch.delete(doc(db, 'users', uid, 'customItems', c.id));
        }
        await batch.commit();
      });
    },
    [uid, customItems, runWrite],
  );

  const addCalorieLog = useCallback(
    async (input: CalorieLogInput) => {
      const id = createId('cal');
      const weekKey = getWeekKey(input.date);
      const entry: CalorieLog = {
        id,
        weekKey,
        date: input.date,
        mealType: input.mealType,
        name: input.name.trim().slice(0, SCHEMA_LIMITS.CALORIE_NAME_MAX),
        calories: Math.max(
          SCHEMA_LIMITS.CALORIES_MIN,
          Math.min(SCHEMA_LIMITS.CALORIES_MAX, Math.round(input.calories)),
        ),
        portion: input.portion.trim().slice(0, SCHEMA_LIMITS.CALORIE_PORTION_MAX),
        notes: input.notes.trim().slice(0, SCHEMA_LIMITS.CALORIE_NOTES_MAX),
        recipeId:
          input.recipeId && SCHEMA_LIMITS.ID_PATTERN.test(input.recipeId)
            ? input.recipeId
            : '',
        createdAt: new Date().toISOString(),
      };

      if (!uid) {
        setCalorieLogs((prev) => [...prev, entry]);
        return;
      }

      const path = `users/${uid}/calorieLogs/${id}`;
      await runWrite(OperationType.CREATE, path, async () => {
        await setDoc(doc(db, path), {
          ownerId: uid,
          weekKey: entry.weekKey,
          date: entry.date,
          mealType: entry.mealType,
          name: entry.name,
          calories: entry.calories,
          portion: entry.portion,
          notes: entry.notes,
          recipeId: entry.recipeId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runWrite],
  );

  const updateCalorieLog = useCallback(
    async (logId: string, input: CalorieLogInput) => {
      const weekKey = getWeekKey(input.date);
      const cleanName = input.name.trim().slice(0, SCHEMA_LIMITS.CALORIE_NAME_MAX);
      const cleanCalories = Math.max(
        SCHEMA_LIMITS.CALORIES_MIN,
        Math.min(SCHEMA_LIMITS.CALORIES_MAX, Math.round(input.calories)),
      );
      const cleanPortion = input.portion.trim().slice(0, SCHEMA_LIMITS.CALORIE_PORTION_MAX);
      const cleanNotes = input.notes.trim().slice(0, SCHEMA_LIMITS.CALORIE_NOTES_MAX);
      const cleanRecipeId =
        input.recipeId && SCHEMA_LIMITS.ID_PATTERN.test(input.recipeId) ? input.recipeId : '';

      if (!uid) {
        setCalorieLogs((prev) =>
          prev.map((item) =>
            item.id === logId
              ? {
                  ...item,
                  weekKey,
                  date: input.date,
                  mealType: input.mealType,
                  name: cleanName,
                  calories: cleanCalories,
                  portion: cleanPortion,
                  notes: cleanNotes,
                  recipeId: cleanRecipeId,
                }
              : item,
          ),
        );
        return;
      }

      const path = `users/${uid}/calorieLogs/${logId}`;
      await runWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, path), {
          weekKey,
          date: input.date,
          mealType: input.mealType,
          name: cleanName,
          calories: cleanCalories,
          portion: cleanPortion,
          notes: cleanNotes,
          recipeId: cleanRecipeId,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runWrite],
  );

  const deleteCalorieLog = useCallback(
    async (logId: string) => {
      if (!uid) {
        setCalorieLogs((prev) => prev.filter((item) => item.id !== logId));
        return;
      }

      const path = `users/${uid}/calorieLogs/${logId}`;
      await runWrite(OperationType.DELETE, path, async () => {
        await deleteDoc(doc(db, path));
      });
    },
    [uid, runWrite],
  );

  const updateDailyCalorieGoal = useCallback(
    async (goal: number) => {
      const safeGoal = clampCalorieGoal(goal);
      if (safeGoal === dailyGoalRef.current && uid) return;
      setDailyCalorieGoal(safeGoal);
      if (!uid) return;

      const path = `users/${uid}`;
      await runWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, path), {
          dailyCalorieGoal: safeGoal,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runWrite],
  );

  const updateTheme = useCallback(
    async (nextTheme: ThemeMode) => {
      if (!isThemeMode(nextTheme)) return;
      if (nextTheme === themeRef.current && uid) return;
      setTheme(nextTheme);
      if (!uid) return;

      const path = `users/${uid}`;
      await runWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, path), {
          theme: nextTheme,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runWrite],
  );

  const updateLanguage = useCallback(
    async (nextLanguage: AppLanguage) => {
      if (!isAppLanguage(nextLanguage)) return;
      if (nextLanguage === languageRef.current && uid) return;
      setLanguage(nextLanguage);
      if (!uid) return;

      const path = `users/${uid}`;
      await runWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, path), {
          language: nextLanguage,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runWrite],
  );

  const updateDisplayName = useCallback(
    async (rawName: string): Promise<{ ok: boolean; error?: string }> => {
      const clean = rawName.trim();
      if (clean.length > SCHEMA_LIMITS.DISPLAY_NAME_MAX) {
        return {
          ok: false,
          error: `Display name must be ${SCHEMA_LIMITS.DISPLAY_NAME_MAX} characters or fewer.`,
        };
      }
      setDisplayName(clean);
      if (!uid) return { ok: true };

      const path = `users/${uid}`;
      const saved = await runWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, path), {
          displayName: clean,
          updatedAt: serverTimestamp(),
        });
        return true;
      });
      return saved ? { ok: true } : { ok: false, error: 'Could not save display name.' };
    },
    [uid, runWrite],
  );

  const deleteCollectionDocs = useCallback(
    async (collectionName: string, activeUid: string): Promise<number> => {
      const colPath = `users/${activeUid}/${collectionName}`;
      let totalDeleted = 0;
      const maxIterations = 25;
      for (let i = 0; i < maxIterations; i += 1) {
        const snap = await getDocs(
          query(collection(db, colPath), where('ownerId', '==', activeUid), limit(300)),
        );
        if (snap.empty) break;
        const batch = writeBatch(db);
        for (const d of snap.docs) {
          batch.delete(d.ref);
        }
        await batch.commit();
        totalDeleted += snap.docs.length;
        if (snap.docs.length < 300) break;
      }
      return totalDeleted;
    },
    [],
  );

  const deleteAllCalorieLogs = useCallback(async (): Promise<{ deleted: number; failed?: boolean }> => {
    if (!uid) {
      const count = calorieLogs.length;
      setCalorieLogs([]);
      return { deleted: count };
    }
    setDataActionBusy(true);
    try {
      const deleted = await runWrite(OperationType.DELETE, `users/${uid}/calorieLogs`, () =>
        deleteCollectionDocs('calorieLogs', uid),
      );
      if (deleted === undefined) return { deleted: 0, failed: true };
      return { deleted };
    } finally {
      setDataActionBusy(false);
    }
  }, [uid, calorieLogs.length, runWrite, deleteCollectionDocs]);

  const deleteAllMealSlots = useCallback(async (): Promise<{ deleted: number; failed?: boolean }> => {
    if (!uid) {
      const count = mealSlots.length;
      setMealSlots([]);
      return { deleted: count };
    }
    setDataActionBusy(true);
    try {
      const deleted = await runWrite(OperationType.DELETE, `users/${uid}/mealSlots`, () =>
        deleteCollectionDocs('mealSlots', uid),
      );
      if (deleted === undefined) return { deleted: 0, failed: true };
      return { deleted };
    } finally {
      setDataActionBusy(false);
    }
  }, [uid, mealSlots.length, runWrite, deleteCollectionDocs]);

  const deleteAllGroceryData = useCallback(async (): Promise<{ deleted: number; failed?: boolean }> => {
    if (!uid) {
      const checkedCount = Object.values(checkedByWeek).filter((v) => v.length > 0).length;
      const count = customItems.length + checkedCount;
      setCustomItems([]);
      setCheckedByWeek({});
      return { deleted: count };
    }
    setDataActionBusy(true);
    try {
      const deleted = await runWrite(OperationType.DELETE, `users/${uid}/customItems`, async () => {
        const a = await deleteCollectionDocs('customItems', uid);
        const b = await deleteCollectionDocs('groceryWeeks', uid);
        existingGroceryDocsRef.current.clear();
        return a + b;
      });
      if (deleted === undefined) return { deleted: 0, failed: true };
      return { deleted };
    } finally {
      setDataActionBusy(false);
    }
  }, [uid, customItems.length, checkedByWeek, runWrite, deleteCollectionDocs]);

  const deleteAllRecipes = useCallback(async (): Promise<{ deleted: number; failed?: boolean }> => {
    if (!uid) {
      const count = recipes.length;
      setRecipes([]);
      setMealSlots([]);
      return { deleted: count };
    }
    setDataActionBusy(true);
    try {
      const deleted = await runWrite(OperationType.DELETE, `users/${uid}/recipes`, async () => {
        // Remove mealSlots first so no dangling references remain
        await deleteCollectionDocs('mealSlots', uid);
        return deleteCollectionDocs('recipes', uid);
      });
      if (deleted === undefined) return { deleted: 0, failed: true };
      return { deleted };
    } finally {
      setDataActionBusy(false);
    }
  }, [uid, recipes.length, runWrite, deleteCollectionDocs]);

  const deleteAllUserData = useCallback(async (): Promise<{ deleted: number; failed?: boolean }> => {
    if (!uid) {
      const total =
        recipes.length +
        mealSlots.length +
        customItems.length +
        Object.values(checkedByWeek).filter((v) => v.length > 0).length +
        calorieLogs.length;
      setRecipes([]);
      setMealSlots([]);
      setCustomItems([]);
      setCheckedByWeek({});
      setCalorieLogs([]);
      saveLocalSnapshot({
        recipes: [],
        mealSlots: [],
        checkedByWeek: {},
        customItems: [],
        calorieLogs: [],
        dailyCalorieGoal: dailyGoalRef.current,
        theme: themeRef.current,
        language: languageRef.current,
      });
      setLocalBackupCounts(readRawLocalBackupCounts());
      return { deleted: total };
    }
    setDataActionBusy(true);
    try {
      const deleted = await runWrite(OperationType.DELETE, `users/${uid}`, async () => {
        let sum = 0;
        sum += await deleteCollectionDocs('calorieLogs', uid);
        sum += await deleteCollectionDocs('mealSlots', uid);
        sum += await deleteCollectionDocs('customItems', uid);
        sum += await deleteCollectionDocs('groceryWeeks', uid);
        existingGroceryDocsRef.current.clear();
        sum += await deleteCollectionDocs('recipes', uid);
        return sum;
      });
      if (deleted === undefined) return { deleted: 0, failed: true };
      return { deleted };
    } finally {
      setDataActionBusy(false);
    }
  }, [
    uid,
    recipes.length,
    mealSlots.length,
    customItems.length,
    checkedByWeek,
    calorieLogs.length,
    runWrite,
    deleteCollectionDocs,
  ]);

  const deleteUserAccount = useCallback(async (): Promise<{
    ok: boolean;
    requiresRecentLogin?: boolean;
    error?: string;
  }> => {
    const currentUser = auth.currentUser;
    if (!uid || !currentUser) return { ok: false, error: 'Not signed in.' };
    setDataActionBusy(true);
    setSyncError(null);
    try {
      const wiped = await runWrite(OperationType.DELETE, `users/${uid}`, async () => {
        await deleteCollectionDocs('calorieLogs', uid);
        await deleteCollectionDocs('mealSlots', uid);
        await deleteCollectionDocs('customItems', uid);
        await deleteCollectionDocs('groceryWeeks', uid);
        existingGroceryDocsRef.current.clear();
        await deleteCollectionDocs('recipes', uid);
        await deleteDoc(doc(db, 'users', uid));
        return true;
      });
      if (!wiped) {
        return { ok: false, error: 'Could not delete your cloud data. Please try again.' };
      }

      // Reset local cache to an empty v-current snapshot so erased data does not reappear on sign-out
      saveLocalSnapshot({
        recipes: [],
        mealSlots: [],
        checkedByWeek: {},
        customItems: [],
        calorieLogs: [],
        dailyCalorieGoal: DEFAULT_DAILY_CALORIE_GOAL,
        theme: themeRef.current,
        language: languageRef.current,
      });
      setLocalBackupCounts(readRawLocalBackupCounts());

      try {
        await deleteUser(currentUser);
        return { ok: true };
      } catch (err) {
        const code = (err as { code?: string })?.code ?? '';
        if (code === 'auth/requires-recent-login') {
          return { ok: false, requiresRecentLogin: true };
        }
        return { ok: false, error: 'Cloud data was deleted, but account removal could not finish.' };
      }
    } finally {
      setDataActionBusy(false);
    }
  }, [uid, runWrite, deleteCollectionDocs]);

  const clearSyncError = useCallback(() => setSyncError(null), []);

  return {
    user,
    authReady,
    cloudLoading,
    authBusy,
    dataActionBusy,
    needsStarterPrompt,
    syncError,
    clearSyncError,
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
    signInWithGoogle,
    signOutUser,
    importStarterToCloud,
    syncLocalDataToAccount,
    importBackupData,
    loadSampleData,
    dismissStarterPrompt,
    updateTheme,
    updateLanguage,
    updateDisplayName,
    deleteAllCalorieLogs,
    deleteAllMealSlots,
    deleteAllGroceryData,
    deleteAllRecipes,
    deleteAllUserData,
    deleteUserAccount,
    saveRecipe,
    deleteRecipe,
    toggleFavorite,
    scheduleMeal,
    moveMealSlot,
    updateSlotServings,
    removeMealSlot,
    clearWeekSlots,
    toggleGroceryChecked,
    uncheckAllGrocery,
    addCustomGroceryItem,
    toggleCustomGroceryItem,
    removeCustomGroceryItem,
    clearCheckedCustomItems,
    addCalorieLog,
    updateCalorieLog,
    deleteCalorieLog,
    updateDailyCalorieGoal,
  };
}
