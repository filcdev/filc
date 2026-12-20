import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@filcdev/ui/components/toggle-group';
import { LayoutGrid, Table2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

import {
  useTimetableSettings,
  useUpdateTimetableSettings,
} from './hooks/timetable-settings';
import {
  type TimetableView,
  useTimetableView,
} from './hooks/use-timetable-view';

/** Timetable-owned half of the Appearance pane: view and current-lesson highlight. */
export function useTimetableAppearance(active: boolean) {
  const settingsQuery = useTimetableSettings(active);
  const { setView, view } = useTimetableView(settingsQuery.data?.timetableView);
  const [timetableNowHighlight, setTimetableNowHighlight] = useState(true);

  useEffect(() => {
    if (settingsQuery.data) {
      setTimetableNowHighlight(settingsQuery.data.timetableNowHighlight);
    }
  }, [settingsQuery.data]);

  const saveSettings = useUpdateTimetableSettings();

  const save = async () => {
    await saveSettings.mutateAsync({
      timetableNowHighlight,
      timetableView: view,
    });
  };

  return {
    isError: settingsQuery.isError,
    isLoading: settingsQuery.isLoading,
    isSaving: saveSettings.isPending,
    save,
    setTimetableNowHighlight,
    setView,
    timetableNowHighlight,
    view,
  };
}

export type TimetableAppearanceState = ReturnType<
  typeof useTimetableAppearance
>;

export function TimetableAppearanceSection({
  state,
}: {
  state: TimetableAppearanceState;
}) {
  const { t } = useTranslation();
  const nowHighlightId = useId();
  const { setTimetableNowHighlight, setView, timetableNowHighlight, view } =
    state;

  return (
    <>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{t('preferences.timetableView')}</span>
          <ToggleGroup
            aria-label={t('preferences.timetableView')}
            className="w-full sm:w-auto"
            onValueChange={(value) => {
              const next = value[0] as TimetableView | undefined;
              if (next) {
                setView(next);
              }
            }}
            value={[view]}
          >
            <ToggleGroupItem value="grid">
              <LayoutGrid />
              {t('timetable.viewGrid')}
            </ToggleGroupItem>
            <ToggleGroupItem value="card">
              <Table2 />
              {t('timetable.viewCard')}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <p className="text-muted-foreground text-sm">
          {t('preferences.timetableViewDescription')}
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <label className="text-sm" htmlFor={nowHighlightId}>
            {t('preferences.timetableNowHighlight')}
          </label>
          <Checkbox
            checked={timetableNowHighlight}
            id={nowHighlightId}
            onCheckedChange={(checked) =>
              setTimetableNowHighlight(checked === true)
            }
          />
        </div>
        <p className="text-muted-foreground text-sm">
          {t('preferences.timetableNowHighlightDescription')}
        </p>
      </div>
    </>
  );
}
