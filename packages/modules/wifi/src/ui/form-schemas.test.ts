import { expect, test } from 'bun:test';

import { wifiDeviceFormSchema, wifiUserFormValidator } from './form-schemas';
import {
  defaultWifiFilterState,
  type WifiFilterState,
} from './wifi-filter-state';

test('wifi form schemas validate create and edit account rules', () => {
  expect(
    wifiUserFormValidator(false).safeParse({
      banned: false,
      comment: '',
      password: 'short',
      speedProfileId: null,
      username: 'user',
    }).success
  ).toBe(false);

  expect(
    wifiUserFormValidator(true).safeParse({
      banned: false,
      comment: '',
      password: '',
      speedProfileId: null,
      username: 'user',
    }).success
  ).toBe(true);

  expect(
    wifiDeviceFormSchema.safeParse({
      adminNotes: '',
      banned: false,
      macAddress: 'AA:BB:CC:DD:EE:FF',
      nickname: '',
      wifiUserId: null,
    }).success
  ).toBe(true);
  expect(
    wifiDeviceFormSchema.safeParse({
      adminNotes: '',
      banned: false,
      macAddress: 'not-a-mac',
      nickname: '',
      wifiUserId: null,
    }).success
  ).toBe(false);
});

test('wifi filter defaults are all inactive', () => {
  const filters: WifiFilterState = defaultWifiFilterState;
  expect(filters.activeOnly).toBe(false);
  expect(filters.bannedOnly).toBe(false);
  expect(filters.inactiveOnly).toBe(false);
  expect(filters.manualOnly).toBe(false);
  expect(filters.sharedMacsOnly).toBe(false);
  expect(filters.minDevices).toBe(0);
  expect(filters.speedProfileId).toBeNull();
});
