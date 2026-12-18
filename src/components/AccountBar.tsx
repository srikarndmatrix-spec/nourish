import type { User } from 'firebase/auth';
import { AlertCircle, Cloud, LogOut, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';

interface AccountBarProps {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  dataActionBusy?: boolean;
  needsStarterPrompt: boolean;
  syncError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onImportStarter: () => void;
  onDismissStarter: () => void;
  onClearError: () => void;
}

export function AccountBanner({
  needsStarterPrompt,
  syncError,
  dataActionBusy = false,
  onImportStarter,
  onDismissStarter,
  onClearError,
}: Pick<
  AccountBarProps,
  | 'needsStarterPrompt'
  | 'syncError'
  | 'dataActionBusy'
  | 'onImportStarter'
  | 'onDismissStarter'
  | 'onClearError'
>) {
  const { t } = useI18n();
  if (!syncError && !needsStarterPrompt) return null;

  return (
    <div className="space-y-3 mb-5 print:hidden">
      {syncError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 px-4 py-3 bg-danger-soft border border-danger-line rounded-md text-sm text-danger-ink"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{syncError}</span>
          </div>
          <button
            type="button"
            onClick={onClearError}
            aria-label={t('common.dismissError')}
            className="p-1 text-danger-ink hover:bg-danger-soft-hover rounded-sm shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {needsStarterPrompt && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-accent-soft border border-accent-line rounded-md text-sm text-ink">
          <p className="leading-snug">{t('account.emptyCloudPrompt')}</p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={dataActionBusy}
              onClick={onImportStarter}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {dataActionBusy ? t('account.syncing') : t('account.syncAllLocal')}
            </button>
            <button
              type="button"
              disabled={dataActionBusy}
              onClick={onDismissStarter}
              className="px-3 py-2 text-xs font-semibold text-ink-secondary hover:text-ink rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {t('account.startBlank')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AccountControl({
  user,
  authReady,
  authBusy,
  onSignIn,
  onSignOut,
}: Pick<AccountBarProps, 'user' | 'authReady' | 'authBusy' | 'onSignIn' | 'onSignOut'>) {
  const { t } = useI18n();

  if (!authReady) {
    return <span className="text-xs text-ink-muted">{t('account.loading')}</span>;
  }

  if (!user) {
    return (
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-ink-muted">{t('account.savedLocally')}</span>
        <button
          type="button"
          onClick={onSignIn}
          disabled={authBusy}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-ink hover:text-accent-ink-hover underline-offset-4 hover:underline whitespace-nowrap shrink-0 disabled:opacity-50 py-1.5"
        >
          <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{authBusy ? t('account.signingIn') : t('account.signInToSync')}</span>
        </button>
      </div>
    );
  }

  const label = user.displayName || user.email || t('account.signedIn');

  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-ink-secondary truncate" title={label}>
        {t('account.syncedPrefix')} · {label}
      </span>
      <button
        type="button"
        onClick={onSignOut}
        disabled={authBusy}
        className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-ink whitespace-nowrap shrink-0 disabled:opacity-50 py-1.5"
      >
        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{t('account.signOut')}</span>
      </button>
    </div>
  );
}
