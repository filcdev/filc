import { afterAll, beforeAll, describe, expect, it } from 'bun:test';

import {
  applyModulePreferencePatch,
  applyPreferencePatch,
  completeModulePreferences,
  completeUserPreferences,
  getPreferenceModule,
  resetPreferenceModules,
} from '@filcdev/kernel/preferences';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
} from '@filcdev/module-notifications/public';

import { registerModulePreferences } from './preferences';

beforeAll(() => {
  resetPreferenceModules();
  registerModulePreferences();
});

afterAll(() => {
  resetPreferenceModules();
});

describe('module preference registrations', () => {
  it('fills missing defaults for every module-owned field', () => {
    const completed = completeUserPreferences({ userId: 'user-1' });

    expect(completed.language).toBe('hu');
    expect(completed.colorScheme).toBe('default');
    expect(completed.theme).toBe('system');
    expect(completed.siteThemeAcknowledged).toBeNull();
    expect(completed.siteThemeEnabled).toBe(true);
    expect(completed.timetableView).toBe('class');
    expect(completed.timetableClassColors).toEqual({});
    expect(completed.timetableGroupDisplay).toBe('highlight');
    expect(completed.timetableNowHighlight).toBe(true);
    expect(completed.notificationPreferences).toEqual(
      DEFAULT_NOTIFICATION_PREFERENCES
    );
  });

  it('falls back on malformed stored values', () => {
    const completed = completeUserPreferences({
      colorScheme: 'not-a-scheme',
      timetableClassColors: 'broken',
      timetableGroupDisplay: 'sideways',
      timetableView: 42,
    }) as Record<string, unknown>;

    expect(completed.colorScheme).toBe('default');
    expect(completed.timetableClassColors).toEqual({});
    expect(completed.timetableGroupDisplay).toBe('highlight');
    expect(completed.timetableView).toBe('class');
  });

  it('merges notification preference patches over the stored row', () => {
    const patch = applyPreferencePatch(
      {
        notificationPreferences: {
          channelsEnabled: false,
          substitution: false,
        },
      },
      { notificationPreferences: { blogPost: true } }
    );

    const preferences =
      patch.notificationPreferences as NotificationPreferences;
    expect(preferences.blogPost).toBe(true);
    expect(preferences.substitution).toBe(false);
    // The legacy off switch still wins over the defaults.
    expect(preferences.emailEnabled).toBe(false);
    expect(preferences.channelsEnabled).toBe(true);
  });

  it('validates updates through each module field definition', () => {
    expect(() =>
      applyPreferencePatch({}, { colorScheme: 'not-a-scheme' })
    ).toThrow();
    expect(() =>
      applyPreferencePatch({}, { timetableGroupDisplay: 'sideways' })
    ).toThrow();
    expect(() =>
      applyPreferencePatch({}, { notificationPreferences: { blogPost: 'yes' } })
    ).toThrow();
  });

  it('accepts valid updates across theme, timetable and notifications', () => {
    expect(
      applyPreferencePatch(
        {},
        {
          colorScheme: 'nord',
          language: 'en',
          notificationPreferences: { announcementEmail: true },
          siteThemeAcknowledged: 'halloween',
          siteThemeEnabled: false,
          theme: 'dark',
          timetableClassColors: { math: 3 },
          timetableGroupDisplay: 'hide',
          timetableNowHighlight: false,
          timetableView: 'teacher',
        }
      )
    ).toMatchObject({
      colorScheme: 'nord',
      language: 'en',
      siteThemeAcknowledged: 'halloween',
      siteThemeEnabled: false,
      theme: 'dark',
      timetableClassColors: { math: 3 },
      timetableGroupDisplay: 'hide',
      timetableNowHighlight: false,
      timetableView: 'teacher',
    });
  });

  it('registers payloads under their module ids', () => {
    expect(getPreferenceModule('theme')?.defaults).toMatchObject({
      colorScheme: 'default',
      theme: 'system',
    });
    expect(getPreferenceModule('timetable')?.defaults).toMatchObject({
      timetableGroupDisplay: 'highlight',
      timetableView: 'class',
    });
    expect(completeModulePreferences('theme', undefined)).toEqual({
      colorScheme: 'default',
      siteThemeAcknowledged: null,
      siteThemeEnabled: true,
      theme: 'system',
    });
    expect(
      applyModulePreferencePatch('timetable', undefined, {
        timetableNowHighlight: false,
      })
    ).toEqual({
      timetableClassColors: {},
      timetableGroupDisplay: 'highlight',
      timetableNowHighlight: false,
      timetableView: 'class',
    });
  });

  it('rejects unknown modules and unknown module keys', () => {
    expect(getPreferenceModule('missing')).toBeUndefined();
    expect(() => completeModulePreferences('missing', {})).toThrow(
      /not registered/
    );
    expect(() =>
      applyModulePreferencePatch('theme', {}, { timetableView: 'class' })
    ).toThrow(/not registered/);
  });
});
