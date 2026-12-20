import { afterEach, describe, expect, it } from 'bun:test';

import {
  applyModulePreferencePatch,
  applyPreferencePatch,
  completeModulePreferences,
  completeUserPreferences,
  getPreferenceModule,
  registerPreferenceModule,
  registerPreferenceModules,
  resetPreferenceModules,
} from './preferences';

afterEach(() => {
  resetPreferenceModules();
});

describe('kernel preference registry', () => {
  it('applies module defaults and parsers on read, scoped per module', () => {
    registerPreferenceModules([
      {
        defaults: {
          colorScheme: 'default',
          siteThemeEnabled: true,
          theme: 'system',
        },
        moduleId: 'theme',
        parse: (stored) => ({
          ...stored,
          colorScheme: stored.colorScheme === 'nord' ? 'nord' : 'default',
        }),
      },
      {
        defaults: { languageMode: 'class' },
        moduleId: 'other',
      },
    ]);

    const completed = completeUserPreferences({
      language: 'en',
      userId: 'user-1',
    });

    expect(completed.language).toBe('en');
    expect(completed.colorScheme).toBe('default');
    expect(completed.siteThemeEnabled).toBe(true);
    expect(completed.theme).toBe('system');
    expect(completed.languageMode).toBe('class');
  });

  it('completes a single module payload without pulling in sibling modules', () => {
    registerPreferenceModules([
      {
        defaults: { colorScheme: 'default', siteThemeEnabled: true },
        moduleId: 'theme',
        parse: (stored) => ({
          ...stored,
          colorScheme: stored.colorScheme === 'nord' ? 'nord' : 'default',
        }),
      },
      { defaults: { timetableView: 'class' }, moduleId: 'timetable' },
    ]);

    expect(
      completeModulePreferences('theme', { colorScheme: 'bogus' })
    ).toEqual({
      colorScheme: 'default',
      siteThemeEnabled: true,
    });
    expect(completeModulePreferences('timetable', undefined)).toEqual({
      timetableView: 'class',
    });
  });

  it('rejects unknown modules on complete and patch helpers', () => {
    registerPreferenceModule({
      defaults: { theme: 'system' },
      moduleId: 'theme',
    });

    expect(() => completeModulePreferences('missing', {})).toThrow(
      /not registered/
    );
    expect(() =>
      applyModulePreferencePatch('missing', {}, { theme: 'dark' })
    ).toThrow(/not registered/);
    expect(getPreferenceModule('missing')).toBeUndefined();
  });

  it('validates, merges and parses module-scoped updates', () => {
    registerPreferenceModules([
      {
        defaults: { notificationPreferences: {} },
        merge: (stored, incoming) => ({
          notificationPreferences: {
            ...(stored.notificationPreferences as Record<string, boolean>),
            ...(incoming.notificationPreferences as Record<string, boolean>),
          },
        }),
        moduleId: 'notifications',
        parse: (stored) => ({
          notificationPreferences: {
            blogPost: false,
            ...(stored.notificationPreferences as object),
          },
        }),
        validate: (incoming) => {
          const value = incoming.notificationPreferences;
          if (typeof value !== 'object' || value === null) {
            throw new Error('Expected an object');
          }
          return incoming;
        },
      },
      { defaults: { otherValue: 1 }, moduleId: 'other' },
    ]);

    const patch = applyPreferencePatch(
      {
        language: 'hu',
        notificationPreferences: { announcement: true, blogPost: false },
      },
      { language: 'en', notificationPreferences: { blogPost: true } }
    );

    expect(patch).toEqual({
      language: 'en',
      notificationPreferences: {
        announcement: true,
        blogPost: true,
      },
    });

    expect(() =>
      applyPreferencePatch({}, { notificationPreferences: 'bad' })
    ).toThrow(/Expected an object/);
  });

  it('rejects unregistered fields and read-only modules', () => {
    registerPreferenceModules([
      {
        defaults: { theme: 'system' },
        moduleId: 'theme',
        updatable: false,
      },
    ]);

    expect(() => applyPreferencePatch({}, { theme: 'dark' })).toThrow(
      /read-only/
    );
    expect(() =>
      applyModulePreferencePatch('theme', {}, { theme: 'dark' })
    ).toThrow(/read-only/);
    expect(() => applyPreferencePatch({}, { colorScheme: 'nord' })).toThrow(
      /not registered/
    );
    expect(() =>
      applyModulePreferencePatch('theme', {}, { colorScheme: 'nord' })
    ).toThrow(/not registered/);
    expect(() => applyPreferencePatch({}, { language: 42 })).toThrow(
      /language string/
    );
  });

  it('lets modules register and unregister their payload, and replaces re-registrations', () => {
    const unregister = registerPreferenceModule({
      defaults: { timetableView: 'class' },
      moduleId: 'timetable',
      validate: (incoming) => ({
        timetableView: String(incoming.timetableView).trim(),
      }),
    });

    expect(completeUserPreferences({}).timetableView).toBe('class');
    expect(applyPreferencePatch({}, { timetableView: ' teacher ' })).toEqual({
      timetableView: 'teacher',
    });

    unregister();
    expect(completeUserPreferences({}).timetableView).toBeUndefined();
    expect(() => applyPreferencePatch({}, { timetableView: 'class' })).toThrow(
      /not registered/
    );

    registerPreferenceModule({
      defaults: { theme: 'system' },
      moduleId: 'theme',
    });
    registerPreferenceModule({
      defaults: { theme: 'default' },
      moduleId: 'theme',
    });
    expect(completeUserPreferences({}).theme).toBe('default');
  });

  it('rejects two modules claiming the same flat preference key', () => {
    registerPreferenceModule({
      defaults: { theme: 'system' },
      moduleId: 'theme',
    });

    expect(() =>
      registerPreferenceModule({
        defaults: { theme: 'dark' },
        moduleId: 'other',
      })
    ).toThrow(/already owned/);
  });
});
