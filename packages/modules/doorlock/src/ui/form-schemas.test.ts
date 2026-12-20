import { expect, test } from 'bun:test';

import {
  createCardSchema,
  otaUpdateSchema,
  updateCardSchema,
} from './form-schemas';

test('card form schemas require a card UID only when creating', () => {
  const base = {
    authorizedDeviceIds: [],
    cardData: '   ',
    enabled: true,
    frozen: false,
    name: 'Anna',
    userId: null,
  };
  expect(createCardSchema.safeParse(base).success).toBe(false);
  expect(updateCardSchema.safeParse(base).success).toBe(true);
  expect(
    createCardSchema.safeParse({ ...base, cardData: 'A1B2' }).success
  ).toBe(true);
});

test('OTA form schema requires a non-empty URL', () => {
  expect(otaUpdateSchema.safeParse({ url: '   ' }).success).toBe(false);
  expect(
    otaUpdateSchema.safeParse({ url: 'https://example.com/fw.bin' }).success
  ).toBe(true);
});
