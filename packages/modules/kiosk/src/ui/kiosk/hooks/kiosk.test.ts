import { expect, test } from 'bun:test';

import { moduleDisabledId, resolveKioskStatus } from './kiosk';

const enabledHeartbeat = {
  enabled: true as const,
  kiosk: {
    config: {},
    id: 'k1',
    kind: 'navigator',
    name: 'Hall',
  },
  registered: true as const,
};

test('moduleDisabledId only accepts MODULE_DISABLED errors', () => {
  expect(
    moduleDisabledId({
      code: 'MODULE_DISABLED',
      data: { moduleId: 'navigator' },
    })
  ).toBe('navigator');
  expect(moduleDisabledId({ code: 'INTERNAL' })).toBeUndefined();
  expect(moduleDisabledId(null)).toBeUndefined();
});

test('disabled-module errors beat stale enabled data and clear on success', () => {
  const error = { code: 'MODULE_DISABLED', data: { moduleId: 'navigator' } };

  expect(
    resolveKioskStatus({
      data: enabledHeartbeat,
      error,
      isError: true,
    })
  ).toEqual({ moduleId: 'navigator', state: 'module-disabled' });

  expect(
    resolveKioskStatus({
      data: enabledHeartbeat,
      error: undefined,
      isError: false,
    })
  ).toMatchObject({ state: 'enabled' });
});

test('other heartbeat failures report unavailable without data, keep stale data otherwise', () => {
  expect(
    resolveKioskStatus({
      data: undefined,
      error: new Error('down'),
      isError: true,
    })
  ).toEqual({ state: 'unavailable' });
  expect(
    resolveKioskStatus({
      data: enabledHeartbeat,
      error: new Error('down'),
      isError: true,
    })
  ).toMatchObject({ state: 'enabled' });
});
