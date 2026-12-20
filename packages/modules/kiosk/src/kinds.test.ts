import { afterEach, beforeEach, expect, test } from 'bun:test';

import {
  applyModuleStateChanges,
  configureModules,
  resetModuleRuntime,
} from '@filcdev/kernel/module';
import z from 'zod';

import { parseKioskConfig, registerKioskKind } from './kinds';

const manifests = [
  { dependsOn: [], id: 'kiosk', required: false, routeKeys: ['kiosk'] },
  { dependsOn: [], id: 'extra', required: false, routeKeys: [] },
] as const;

beforeEach(() => {
  resetModuleRuntime();
  configureModules(manifests);
});

afterEach(() => {
  resetModuleRuntime();
});

test('tv kind is built in and validates its config', async () => {
  const parsed = (await parseKioskConfig('tv', { departures: [] })) as Record<
    string,
    unknown
  >;
  expect(parsed.departures).toEqual([]);
  expect(parsed.highlightedNews).toBe(true);
});

test('rejects unknown kinds and invalid configs', async () => {
  await expect(parseKioskConfig('unknown', {})).rejects.toThrow(
    /Unsupported kiosk kind/
  );
  await expect(parseKioskConfig('tv', {})).rejects.toThrow(
    /Invalid tv kiosk config/
  );
});

test('a registered optional kind is rejected while its module is disabled', async () => {
  registerKioskKind({
    kind: 'extra',
    moduleId: 'extra',
    schema: z.object({ value: z.string().default('ok') }),
  });

  expect(await parseKioskConfig('extra', {})).toEqual({ value: 'ok' });

  applyModuleStateChanges([{ enabled: false, moduleId: 'extra' }]);
  await expect(parseKioskConfig('extra', {})).rejects.toMatchObject({
    code: 'MODULE_DISABLED',
    data: { moduleId: 'extra' },
  });

  // TV stays available while another kind's module is disabled.
  expect(await parseKioskConfig('tv', { departures: [] })).toBeTruthy();
});
