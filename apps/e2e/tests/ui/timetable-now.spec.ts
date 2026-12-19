import { expect, type Page, test } from '@playwright/test';

// Monday 2026-12-14 08:10 in Europe/Budapest (CET, UTC+1).
const NOW_MS = Date.UTC(2026, 11, 14, 7, 10);
const TIMETABLE_URL =
  '/?teacher=60000000-0000-4000-8000-000000000001&timetable=10000000-0000-4000-8000-000000000001&date=2026-12-14';

const mockServerTime = async (page: Page) => {
  await page.route('**/ping/time**', async (route) => {
    await route.fulfill({
      body: JSON.stringify({
        json: {
          date: '2026-12-14',
          iso: new Date(NOW_MS).toISOString(),
          offsetMinutes: 60,
          timeZone: 'Europe/Budapest',
          unixMs: NOW_MS,
        },
      }),
      contentType: 'application/json',
    });
  });
};

test('highlights today and the running lesson from the server clock', async ({
  page,
}) => {
  await mockServerTime(page);
  await page.goto(TIMETABLE_URL);

  // Default public language is Hungarian.
  await expect(page.getByText('Ma', { exact: true })).toBeVisible();
  await expect(page.getByText('Most', { exact: true })).toBeVisible();
});

test.describe('per-user highlight preference', () => {
  test.use({ storageState: 'playwright/.auth/user.json' });

  test('can be turned off and on from appearance settings', async ({
    page,
  }) => {
    await mockServerTime(page);
    await page.goto(TIMETABLE_URL);
    await expect(page.getByText('Now', { exact: true })).toBeVisible();

    const openAppearance = async () => {
      await page.getByRole('button', { name: 'ES', exact: true }).click();
      await page
        .getByRole('menuitem', { name: 'Preferences', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
    };

    await openAppearance();
    const toggle = page.getByRole('checkbox', {
      name: 'Highlight current lesson',
    });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByText('Now', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Today', { exact: true })).toHaveCount(0);

    await openAppearance();
    const restored = page.getByRole('checkbox', {
      name: 'Highlight current lesson',
    });
    await expect(restored).not.toBeChecked();
    await restored.click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Now', { exact: true })).toBeVisible();
  });
});
