import { sortCohorts } from '@filcdev/iris-runtime/cohort';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { authClient, useSession } from '@filcdev/kernel/auth/client';
import { Alert, AlertTitle } from '@filcdev/ui/components/alert';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { Skeleton } from '@filcdev/ui/components/skeleton';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useCookies } from 'react-cookie';
import { toast } from 'sonner';

import { useUpdateUsersSettings, useUsersSettings } from './hooks';
import { orpc } from './runtime';

// Sentinel value for the "no class" choice in the cohort <Select>.
// Cohort ids are UUIDs, so this cannot collide with a real id.
export const NO_CLASS_VALUE = 'no-class';

/**
 * The core account half of the General pane: the language preference (which
 * autosaves immediately) and the cohort selection (which is saved when the
 * dialog's Save button is pressed).
 */
export function useUsersGeneral(active: boolean) {
  const { i18n, t } = useTranslation();
  const queryClient = useQueryClient();
  const [, setCookie] = useCookies(['filc.language']);
  const { data: session } = useSession();
  const [language, setLanguage] = useState('hu');
  const [selectedCohortId, setSelectedCohortId] = useState<string | null>(null);

  const settingsQuery = useUsersSettings(active);

  // The language is a live preference: the select writes it right away, so its
  // save stays silent and never closes the dialog or touches other fields.
  const saveLanguage = useUpdateUsersSettings({ silent: true });

  const cohortQuery = useQuery({
    ...orpc.cohort.cohort.queryOptions(),
    enabled: active,
    select: (data) => sortCohorts(data.items),
  });

  useEffect(() => {
    const settings = settingsQuery.data;
    if (!settings) {
      return;
    }
    setLanguage(settings.language);
  }, [settingsQuery.data]);

  useEffect(() => {
    if (!active) {
      return;
    }
    setSelectedCohortId(session?.user?.cohortId ?? null);
  }, [active, session?.user?.cohortId]);

  const handleLanguageChange = (value: string | null) => {
    if (!value) {
      return;
    }

    setLanguage(value);
    i18n.changeLanguage(value).catch(() => {
      toast.error(t('preferences.languageChangeError'));
    });
    setCookie('filc.language', value, { sameSite: 'lax' });
    if (typeof document !== 'undefined') {
      document.documentElement.lang = value;
    }
    // Only the language: the timetable group display is not saved until the
    // Save button is pressed, and sending it here would persist a choice the
    // user has not committed. The returned record goes straight into the cache
    // the hook invalidates, so the follow-up refetch resolves to what the
    // server stored.
    saveLanguage.mutate(
      { language: value },
      {
        onSuccess: (settings) => {
          queryClient.setQueryData(orpc.users.settings.key(), settings);
        },
      }
    );
  };

  /** Persist the selected cohort; returns false when the save failed. */
  const saveCohort = async (): Promise<boolean> => {
    const currentCohortId = session?.user?.cohortId ?? null;
    const newCohortId =
      selectedCohortId === NO_CLASS_VALUE ? null : selectedCohortId;
    if (cohortQuery.isSuccess && newCohortId !== currentCohortId) {
      try {
        await authClient.updateUser({ cohortId: newCohortId });
      } catch {
        toast.error(t('welcome.cohortSaveFailed'));
        return false;
      }
    }
    return true;
  };

  return {
    cohortQuery,
    handleLanguageChange,
    isError: settingsQuery.isError,
    isLoading: settingsQuery.isLoading,
    language,
    saveCohort,
    selectedCohortId,
    setSelectedCohortId,
  };
}

export type UsersGeneralState = ReturnType<typeof useUsersGeneral>;

export function UsersGeneralSection({ state }: { state: UsersGeneralState }) {
  const { t } = useTranslation();
  const {
    cohortQuery,
    handleLanguageChange,
    language,
    selectedCohortId,
    setSelectedCohortId,
  } = state;

  const cohortItems = [
    { label: t('cohort.noClass'), value: NO_CLASS_VALUE },
    ...(cohortQuery.data ?? []).map((cohort) => ({
      label: cohort.name,
      value: cohort.id,
    })),
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <span>{t('preferences.language')}</span>
        <Select
          items={[
            { label: 'Magyar', value: 'hu' },
            { label: 'English', value: 'en' },
          ]}
          onValueChange={handleLanguageChange}
          value={language}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
        </Select>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <span>{t('preferences.cohort')}</span>
          {cohortQuery.isLoading ? (
            <Skeleton className="h-9 w-40" />
          ) : (
            <Select
              items={cohortItems}
              onValueChange={setSelectedCohortId}
              value={selectedCohortId ?? NO_CLASS_VALUE}
            >
              <SelectTrigger className="w-40">
                <SelectValue
                  placeholder={
                    cohortItems.length > 0
                      ? t('cohort.selectPlaceholder')
                      : t('cohort.noneFound')
                  }
                />
              </SelectTrigger>
            </Select>
          )}
        </div>
        <p className="text-muted-foreground text-sm">
          {t('preferences.cohortDescription')}
        </p>
        {cohortQuery.isError ? (
          <Alert variant="destructive">
            <AlertTitle>
              {t('cohort.errorLoading', {
                message: `${cohortQuery.error ?? ''}`,
              })}
            </AlertTitle>
          </Alert>
        ) : null}
      </div>
    </>
  );
}
