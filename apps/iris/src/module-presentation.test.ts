import { describe, expect, test } from 'bun:test';

import { mergeModuleLocales } from '@filcdev/iris-runtime/locales';

import { moduleLocales } from './generated/module-locales';
import { modulePresentations } from './generated/module-presentations';

const rootUrl = new URL('../../../', import.meta.url);
const rootPath = decodeURIComponent(rootUrl.pathname);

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
    expect(ids.length).toBeGreaterThan(0);
    expect(Object.keys(modulePresentations).sort()).toEqual([...ids].sort());

    for (const id of ids) {
      const presentation =
        modulePresentations[id as keyof typeof modulePresentations];
      expect(presentation).toBeTruthy();
      expect(presentation.icon).toBeTruthy();
      for (const lng of ['en', 'hu'] as const) {
        const name = localeAt(merged[lng], presentation.nameKey);
        const description = localeAt(merged[lng], presentation.descriptionKey);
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
