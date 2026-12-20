import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { useEffect } from 'react';

import { TimetableView } from './timetable-view';

/** Public timetable page mounted at `/`. */
export function PublicTimetablePage() {
  const { t } = useTranslation();

  useEffect(() => {
    document.title = t('PageTitles.timetable');
  }, [t]);

  return <TimetableView />;
}
