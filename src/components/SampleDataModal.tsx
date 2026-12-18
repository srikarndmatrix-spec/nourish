import { Check, Copy, Database, Download, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { buildResolvedSampleDataset } from '../data/seedRecipes';

interface SampleDataModalProps {
  weekStart: string;
  isSignedIn: boolean;
  onClose: () => void;
  onLoadSamples: () => Promise<{
    addedRecipes: number;
    addedMeals: number;
    addedExtras: number;
    addedLogs?: number;
    updatedImages?: number;
    failed?: boolean;
  }>;
}

export function SampleDataModal({
  weekStart,
  isSignedIn,
  onClose,
  onLoadSamples,
}: SampleDataModalProps) {
  const [section, setSection] = useState<'all' | 'recipes' | 'mealSlots' | 'customGroceryItems'>('all');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; isError?: boolean } | null>(
    null,
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const dataset = useMemo(() => buildResolvedSampleDataset(weekStart), [weekStart]);

  const displayedJson = useMemo(() => {
    const slice =
      section === 'all'
        ? dataset
        : section === 'recipes'
          ? dataset.recipes
          : section === 'mealSlots'
            ? dataset.mealSlots
            : dataset.customGroceryItems;
    return JSON.stringify(slice, null, 2);
  }, [dataset, section]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayedJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([JSON.stringify(dataset, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nourish-sample-data-${dataset.weekKey}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleLoad = async () => {
    setLoading(true);
    setStatusMessage(null);
    try {
      const res = await onLoadSamples();
      if (res.failed) {
        setStatusMessage({
          text: 'Could not save sample data to Firebase. Please check your connection and try again.',
          isError: true,
        });
        return;
      }
      const updatedImgs = res.updatedImages ?? 0;
      const addedLogs = res.addedLogs ?? 0;
      const total = res.addedRecipes + res.addedMeals + res.addedExtras + addedLogs + updatedImgs;
      if (total === 0) {
        setStatusMessage({
          text: 'All sample recipes, photos, meals, extras, and calorie logs are already up to date.',
        });
      } else {
        const parts = [
          `${res.addedRecipes} ${res.addedRecipes === 1 ? 'recipe' : 'recipes'}`,
          `${res.addedMeals} ${res.addedMeals === 1 ? 'meal' : 'meals'}`,
          `${res.addedExtras} extra ${res.addedExtras === 1 ? 'item' : 'items'}`,
        ];
        if (addedLogs > 0) {
          parts.push(`${addedLogs} calorie ${addedLogs === 1 ? 'log' : 'logs'}`);
        }
        const summary =
          updatedImgs > 0
            ? `Added ${parts.join(', ')}, and updated ${updatedImgs} recipe ${updatedImgs === 1 ? 'photo' : 'photos'}.`
            : `Added ${parts.join(', ')}.`;
        setStatusMessage({ text: summary });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sample-data-title"
    >
      <div
        className="fixed inset-0 bg-black/45 dark:bg-black/65 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-3xl max-h-[88vh] bg-surface border border-line rounded-lg flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-line flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 id="sample-data-title" className="font-display text-2xl font-medium text-ink">
              Sample Data
            </h2>
            <p className="text-xs text-ink-muted mt-1 tabular-nums">
              {dataset.recipes.length} recipes
              <span aria-hidden="true"> · </span>
              {dataset.mealSlots.length} scheduled meals ({dataset.weekKey})
              <span aria-hidden="true"> · </span>
              {dataset.customGroceryItems.length} extra grocery items
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sample data dialog"
            className="p-2 text-ink-secondary hover:text-ink hover:bg-surface-muted rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-line bg-canvas flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div
            role="group"
            aria-label="Filter raw JSON section"
            className="inline-flex items-center gap-1 p-1 bg-surface-track rounded-md overflow-x-auto max-w-full"
          >
            {[
              { id: 'all', label: 'All JSON' },
              { id: 'recipes', label: 'Recipes' },
              { id: 'mealSlots', label: 'Meal Slots' },
              { id: 'customGroceryItems', label: 'Extras' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id as typeof section)}
                aria-pressed={section === tab.id}
                className={`px-3 py-1 text-xs font-semibold rounded-sm whitespace-nowrap transition-colors ${
                  section === tab.id
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line rounded-md transition-colors whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-accent-ink" aria-hidden="true" />
                  <span className="text-accent-ink">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy JSON</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-ink bg-surface border border-line rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-canvas p-6">
          <pre
            data-testid="sample-data-json"
            className="font-mono text-xs leading-relaxed text-ink bg-surface border border-line rounded-md p-4 overflow-x-auto select-all"
          >
            {displayedJson}
          </pre>
        </div>

        <div className="px-6 py-4 border-t border-line bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-ink-secondary">
            {statusMessage ? (
              <span
                role="status"
                className={`font-semibold ${statusMessage.isError ? 'text-danger-ink' : 'text-accent-ink'}`}
              >
                {statusMessage.text}
              </span>
            ) : (
              <span>
                {isSignedIn
                  ? 'Loads missing sample records into your synced Firebase account without overwriting existing meals.'
                  : 'Loads missing sample records into your browser without overwriting existing meals.'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0 justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-sm font-semibold text-ink-secondary hover:text-ink rounded-md"
            >
              Close
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleLoad()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              <span>{loading ? 'Loading…' : isSignedIn ? 'Load into Firebase' : 'Load samples'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
