import { useTranslation } from '@filcdev/iris-runtime/i18n';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { useEffect, useRef, useState } from 'react';

import {
  useTimetableSettings,
  useUpdateTimetableSettings,
} from './hooks/timetable-settings';

/** Timetable-owned half of the General pane: how split classes are shown. */
export function useTimetableGeneral(active: boolean) {
  const settingsQuery = useTimetableSettings(active);
  const [timetableGroupDisplay, setTimetableGroupDisplayState] = useState<
    'highlight' | 'hide'
  >('highlight');
  // The group display is only written by the Save button, so it is local until
  // then: a background refetch must not overwrite an unsaved choice.
  const groupDisplayDirty = useRef(false);

  useEffect(() => {
    const settings = settingsQuery.data;
    if (!settings) {
      return;
    }
    if (!groupDisplayDirty.current) {
      setTimetableGroupDisplayState(
        settings.timetableGroupDisplay === 'hide' ? 'hide' : 'highlight'
      );
    }
  }, [settingsQuery.data]);

  const saveSettings = useUpdateTimetableSettings();

  const save = async () => {
    await saveSettings.mutateAsync({ timetableGroupDisplay });
    groupDisplayDirty.current = false;
  };

  const setTimetableGroupDisplay = (value: 'highlight' | 'hide') => {
    groupDisplayDirty.current = true;
    setTimetableGroupDisplayState(value);
  };

  return {
    isError: settingsQuery.isError,
    isLoading: settingsQuery.isLoading,
    isSaving: saveSettings.isPending,
    save,
    setTimetableGroupDisplay,
    timetableGroupDisplay,
  };
}

export type TimetableGeneralState = ReturnType<typeof useTimetableGeneral>;

export function TimetableGroupDisplaySection({
  state,
}: {
  state: TimetableGeneralState;
}) {
  const { t } = useTranslation();
  const { setTimetableGroupDisplay, timetableGroupDisplay } = state;

  return (
    <div className="flex items-center justify-between gap-4">
      <span>{t('preferences.groupDisplay')}</span>
      <Select
        items={[
          { label: t('preferences.groupDisplayHighlight'), value: 'highlight' },
          { label: t('preferences.groupDisplayHide'), value: 'hide' },
        ]}
        onValueChange={(next) =>
          setTimetableGroupDisplay(next as 'highlight' | 'hide')
        }
        value={timetableGroupDisplay}
      >
        <SelectTrigger
          aria-label={t('preferences.groupDisplay')}
          className="w-40"
        >
          <SelectValue />
        </SelectTrigger>
      </Select>
    </div>
  );
}
