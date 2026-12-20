import {
  TimetableGroupDisplaySection,
  useTimetableGeneral,
} from '@filcdev/module-timetable/ui/general-section';
import {
  UsersGeneralSection,
  useUsersGeneral,
} from '@filcdev/module-users/ui/general-section';
import { Alert, AlertTitle } from '@filcdev/ui/components/alert';
import { Button } from '@filcdev/ui/components/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@filcdev/ui/components/card';
import { Skeleton } from '@filcdev/ui/components/skeleton';
import { Spinner } from '@filcdev/ui/components/spinner';
import { useTranslation } from 'react-i18next';

/**
 * General preferences: composes the users-owned account controls with the
 * timetable-owned split-class display, keeping one dialog-wide Save button.
 *
 * `active` is the dialog's open state: the settings queries are session-scoped,
 * so they stay disabled while the dialog is closed.
 */
export function GeneralPane({
  active,
  onClose,
}: {
  active: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const users = useUsersGeneral(active);
  const timetable = useTimetableGeneral(active);

  const handleSave = async () => {
    try {
      await timetable.save();
      const cohortSaved = await users.saveCohort();
      if (!cohortSaved) {
        return;
      }
      onClose();
    } catch {
      // The settings mutation hook already reports the failure.
    }
  };

  if (users.isLoading || timetable.isLoading) {
    return (
      <div className="space-y-4">
        {[0, 1, 2].map((i) => (
          <Skeleton className="h-32 w-full" key={i} />
        ))}
      </div>
    );
  }

  if (users.isError || timetable.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{t('preferences.loadError')}</AlertTitle>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t('preferences.general')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <UsersGeneralSection state={users} />
          <TimetableGroupDisplaySection state={timetable} />
        </CardContent>
      </Card>

      <Button
        className="w-full"
        disabled={timetable.isSaving}
        onClick={() => {
          void handleSave();
        }}
      >
        {timetable.isSaving && <Spinner className="mr-2 h-4 w-4" />}
        {t('common.save')}
      </Button>
    </div>
  );
}
