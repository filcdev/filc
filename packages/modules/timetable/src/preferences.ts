import {
  type PreferenceModuleDefinition,
  registerPreferenceModule,
} from '@filcdev/kernel/preferences';

const requireString = (value: unknown) => {
  if (typeof value !== 'string') {
    throw new Error('Expected a string preference value');
  }
  return value;
};

const requireBoolean = (value: unknown) => {
  if (typeof value !== 'boolean') {
    throw new Error('Expected a boolean preference value');
  }
  return value;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Timetable owns the view, class-colour, group-display and highlight fields. */
export const timetablePreferences: PreferenceModuleDefinition = {
  defaults: {
    timetableClassColors: {},
    timetableGroupDisplay: 'highlight',
    timetableNowHighlight: true,
    timetableView: 'class',
  },
  moduleId: 'timetable',
  parse: (stored) => ({
    timetableClassColors: isRecord(stored.timetableClassColors)
      ? stored.timetableClassColors
      : {},
    timetableGroupDisplay:
      stored.timetableGroupDisplay === 'hide' ? 'hide' : 'highlight',
    timetableNowHighlight:
      typeof stored.timetableNowHighlight === 'boolean'
        ? stored.timetableNowHighlight
        : true,
    timetableView:
      typeof stored.timetableView === 'string' ? stored.timetableView : 'class',
  }),
  validate: (incoming) => {
    const values: Record<string, unknown> = {};
    if ('timetableView' in incoming) {
      values.timetableView = requireString(incoming.timetableView);
    }
    if ('timetableClassColors' in incoming) {
      if (!isRecord(incoming.timetableClassColors)) {
        throw new Error('Expected a class-colour map');
      }
      values.timetableClassColors = incoming.timetableClassColors;
    }
    if ('timetableGroupDisplay' in incoming) {
      if (
        incoming.timetableGroupDisplay !== 'highlight' &&
        incoming.timetableGroupDisplay !== 'hide'
      ) {
        throw new Error('Expected "highlight" or "hide"');
      }
      values.timetableGroupDisplay = incoming.timetableGroupDisplay;
    }
    if ('timetableNowHighlight' in incoming) {
      values.timetableNowHighlight = requireBoolean(
        incoming.timetableNowHighlight
      );
    }
    return values;
  },
};

/** Register the timetable preference payload definition. */
export function registerTimetablePreferences(): void {
  registerPreferenceModule(timetablePreferences);
}
