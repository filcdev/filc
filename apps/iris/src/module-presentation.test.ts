import { describe, expect, test } from 'bun:test';

import { mergeModuleLocales } from '@filcdev/iris-runtime/locales';
import activityLogLocales from '@filcdev/module-activity-log/locales';
import apiKeysLocales from '@filcdev/module-api-keys/locales';
import bugReportLocales from '@filcdev/module-bug-report/locales';
import dashboardLocales from '@filcdev/module-dashboard/locales';
import doorlockLocales from '@filcdev/module-doorlock/locales';
import healthLocales from '@filcdev/module-health/locales';
import kioskLocales from '@filcdev/module-kiosk/locales';
import modulesLocales from '@filcdev/module-modules/locales';
import { MODULE_ICONS } from '@filcdev/module-modules/ui/module-presentation';
import navigatorLocales from '@filcdev/module-navigator/locales';
import newsLocales from '@filcdev/module-news/locales';
import notificationsLocales from '@filcdev/module-notifications/locales';
import rolesLocales from '@filcdev/module-roles/locales';
import schoolLocales from '@filcdev/module-school/locales';
import themeLocales from '@filcdev/module-theme/locales';
import timetableLocales from '@filcdev/module-timetable/locales';
import usersLocales from '@filcdev/module-users/locales';
import wifiLocales from '@filcdev/module-wifi/locales';

const rootUrl = new URL('../../../', import.meta.url);
const rootPath = decodeURIComponent(rootUrl.pathname);

const moduleLocales = [
  activityLogLocales,
  apiKeysLocales,
  bugReportLocales,
  dashboardLocales,
  doorlockLocales,
  healthLocales,
  kioskLocales,
  modulesLocales,
  navigatorLocales,
  newsLocales,
  notificationsLocales,
  rolesLocales,
  schoolLocales,
  themeLocales,
  timetableLocales,
  usersLocales,
  wifiLocales,
];

const readJson = (relativePath: string) =>
  Bun.file(`${rootPath}${relativePath}`).json() as Promise<
    Record<string, unknown>
  >;

const leafKeys = (tree: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === 'object'
      ? leafKeys(value as Record<string, unknown>, path)
      : [path];
  });

const manifestIds = async () => {
  const paths: string[] = [];
  for (const pattern of ['packages/modules/*/src/manifest.ts']) {
    for await (const path of new Bun.Glob(pattern).scan({ cwd: rootPath })) {
      paths.push(path);
    }
  }
  return Promise.all(
    paths.map(async (path) => {
      const source = await Bun.file(`${rootPath}${path}`).text();
      const match = /\bid\s*:\s*'([^']+)'/.exec(source);
      if (!match?.[1]) {
        throw new Error(`No module id in ${path}`);
      }
      return match[1];
    })
  );
};

const localeAt = (tree: Record<string, unknown>, path: string) =>
  path
    .split('.')
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === 'object'
          ? (value as Record<string, unknown>)[key]
          : undefined,
      tree
    );

describe('module presentation metadata', () => {
  test('every manifest has an icon and en/hu name and description', async () => {
    const enBase = await readJson(
      'apps/iris/public/locales/en/translation.json'
    );
    const huBase = await readJson(
      'apps/iris/public/locales/hu/translation.json'
    );
    const merged = mergeModuleLocales(
      { en: enBase, hu: huBase },
      moduleLocales
    );
    const ids = await manifestIds();
    expect(ids.length).toBe(17);
    expect(Object.keys(MODULE_ICONS).sort()).toEqual([...ids].sort());

    for (const id of ids) {
      expect(MODULE_ICONS[id as keyof typeof MODULE_ICONS]).toBeTruthy();
      for (const lng of ['en', 'hu'] as const) {
        const name = localeAt(merged[lng], `modules.${id}.name`);
        const description = localeAt(merged[lng], `modules.${id}.description`);
        expect(typeof name).toBe('string');
        expect(String(name).trim().length).toBeGreaterThan(0);
        expect(typeof description).toBe('string');
        expect(String(description).trim().length).toBeGreaterThan(0);
      }
    }
  });

  test('every module locale fragment and Iris base locale keep en/hu parity', async () => {
    for (const fragment of moduleLocales) {
      expect(leafKeys(fragment.hu).sort()).toEqual(
        leafKeys(fragment.en).sort()
      );
    }

    const en = await readJson('apps/iris/public/locales/en/translation.json');
    const hu = await readJson('apps/iris/public/locales/hu/translation.json');
    expect(leafKeys(hu).sort()).toEqual(leafKeys(en).sort());
    const merged = mergeModuleLocales({ en, hu }, moduleLocales);

    for (const key of [
      'featureFlags.searchPlaceholder',
      'featureFlags.filterAll',
      'featureFlags.filterEnabled',
      'featureFlags.filterDisabled',
      'featureFlags.empty',
      'featureFlags.retry',
      'featureFlags.summaryEnabled',
      'featureFlags.updateErrorInline',
      'featureFlags.blockedTitle',
    ]) {
      expect(localeAt(merged.en, key)).toBeString();
      expect(localeAt(merged.hu, key)).toBeString();
    }
  });
});
