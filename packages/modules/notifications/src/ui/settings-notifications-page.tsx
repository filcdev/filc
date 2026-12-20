import { useSearch } from '@tanstack/react-router';
import { useEffect } from 'react';

import { useTranslation } from './i18n';
import { NotificationsPane } from './notifications-pane';

export function NotificationsSettingsPage() {
  const { t } = useTranslation();
  const rawSearch: unknown = useSearch({ strict: false });
  const search = rawSearch as { channel?: 'email' };
  const channel = search.channel;

  // Same title pattern as every other page; the suffix lives in the string
  // rather than a `PageTitles` key because this page has no locale entry for
  // one yet.
  useEffect(() => {
    document.title = `${t('preferences.notifications')} | Filc`;
  }, [t]);

  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 p-6">
      <h1 className="text-2xl font-bold">{t('preferences.notifications')}</h1>
      <NotificationsPane active highlightChannel={channel} />
    </main>
  );
}
