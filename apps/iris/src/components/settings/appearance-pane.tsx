import {
  ThemeAppearanceSection,
  useThemeAppearance,
} from '@filcdev/module-theme/ui/appearance-section';
import {
  TimetableAppearanceSection,
  useTimetableAppearance,
} from '@filcdev/module-timetable/ui/appearance-section';
import { Button } from '@filcdev/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@filcdev/ui/components/card';
import { Skeleton } from '@filcdev/ui/components/skeleton';
import { Spinner } from '@filcdev/ui/components/spinner';
import { useTranslation } from 'react-i18next';

/**
 * How the app and the timetable look: composes the theme-owned controls with
 * the timetable-owned view controls behind one Save button.
 *
 * Each module's controls preview immediately (theme/scheme and the timetable
 * view store), and the dialog Save writes both preference payloads.
 */
export function AppearancePane({
  active,
  onClose,
}: {
  active: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const theme = useThemeAppearance(active);
  const timetable = useTimetableAppearance(active);
  const isSaving = theme.isSaving || timetable.isSaving;

  const handleSave = async () => {
    try {
      await Promise.all([theme.save(), timetable.save()]);
      theme.applySavedTheme();
      onClose();
    } catch {
      // The mutation hooks already report the failure.
    }
  };

  if (theme.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t('preferences.appearance')}</CardTitle>
          <CardDescription>
            {t('preferences.appearanceDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ThemeAppearanceSection state={theme} />
          <TimetableAppearanceSection state={timetable} />
        </CardContent>
      </Card>

      <Button
        className="w-full"
        disabled={isSaving}
        onClick={() => {
          void handleSave();
        }}
      >
        {isSaving && <Spinner className="mr-2 h-4 w-4" />}
        {t('common.save')}
      </Button>
    </div>
  );
}
