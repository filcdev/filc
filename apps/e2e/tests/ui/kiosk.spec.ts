import { type APIRequestContext, expect, test } from '@playwright/test';

const ENROLMENT = 'Ez a kijelző még nincs regisztrálva';
const MODULE_DISABLED = 'Ez a kijelző funkció le van tiltva';

async function setModuleEnabled(
  request: APIRequestContext,
  id: string,
  enabled: boolean
) {
  const response = await request.patch(`/api/modules/${id}`, {
    data: { enabled },
  });
  expect(response.ok()).toBeTruthy();
}

async function createKiosk(
  request: APIRequestContext,
  kind: 'navigator' | 'tv',
  machineId: string
) {
  const response = await request.post('/api/kiosk', {
    data: {
      config: kind === 'tv' ? { departures: [] } : {},
      kind,
      machineId,
      name: `E2E ${kind} kiosk`,
    },
  });
  expect(response.ok()).toBeTruthy();
  const row = (await response.json()) as { id: string };
  return row.id;
}

async function deleteKiosk(request: APIRequestContext, id: string) {
  const response = await request.delete(`/api/kiosk/${id}`);
  expect(response.ok()).toBeTruthy();
}

test('kiosk pages render fullscreen without Iris chrome', async ({ page }) => {
  const machine = 'e2e-unknown-machine';

  await page.goto(`/kiosk/?machine=${machine}`);
  await expect(page.getByRole('heading', { name: ENROLMENT })).toBeVisible();
  await expect(page.getByText(machine)).toBeVisible();
  await expect(page.locator('nav')).toHaveCount(0);
  await expect(page.locator('[data-slot="sidebar-content"]')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('kiosk subroutes share the guard and keep the query contract', async ({
  page,
}) => {
  const machine = 'e2e-unknown-machine';

  await page.goto(`/kiosk/tv?machine=${machine}&theme=dark&lang=en`);
  await expect(page.getByRole('heading', { name: ENROLMENT })).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('nav')).toHaveCount(0);

  await page.goto(`/kiosk/navigator?machine=${machine}`);
  await expect(page.getByRole('heading', { name: ENROLMENT })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/kiosk');
  await expect(
    page.getByRole('heading', { name: 'Hiányzó gépazonosító' })
  ).toBeVisible();
});

test.describe('disabled module kiosk behavior', () => {
  test.use({ storageState: 'playwright/.auth/admin.json' });

  test('admin kind picker disables navigator while its module is off', async ({
    page,
    request,
  }) => {
    await setModuleEnabled(request, 'navigator', false);
    try {
      await page.goto('/admin/kiosks');
      await page.getByRole('button', { name: 'New kiosk' }).click();
      await page.getByRole('combobox').click();

      const disabledOption = page.getByRole('option', {
        name: 'Navigator (module disabled)',
      });
      await expect(disabledOption).toBeVisible();
      await expect(disabledOption).toHaveAttribute('aria-disabled', 'true');
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Cancel' }).click();
    } finally {
      await setModuleEnabled(request, 'navigator', true);
    }

    await page.reload();
    await page.getByRole('button', { name: 'New kiosk' }).click();
    await page.getByRole('combobox').click();
    const enabledOption = page.getByRole('option', {
      exact: true,
      name: 'Navigator',
    });
    await expect(enabledOption).toBeVisible();
    await expect(enabledOption).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('navigator kiosk shows disabled screen, recovers, and TV keeps working', async ({
    page,
    request,
  }) => {
    const navigatorMachine = `e2e-nav-${Date.now()}`;
    const tvMachine = `e2e-tv-${Date.now()}`;
    const navigatorId = await createKiosk(
      request,
      'navigator',
      navigatorMachine
    );
    const tvId = await createKiosk(request, 'tv', tvMachine);

    try {
      await setModuleEnabled(request, 'navigator', false);

      await page.goto(`/kiosk/?machine=${navigatorMachine}&theme=dark&lang=en`);
      await expect(
        page.getByRole('heading', { name: MODULE_DISABLED })
      ).toBeVisible();
      await expect(page.getByText(navigatorMachine)).toBeVisible();
      await expect(page.locator('html')).toHaveClass(/dark/);
      await expect(page).toHaveURL(/\/kiosk(\?|$)/);
      await expect(page.locator('nav')).toHaveCount(0);

      await page.goto(
        `/kiosk/navigator?machine=${navigatorMachine}&theme=light`
      );
      await expect(
        page.getByRole('heading', { name: MODULE_DISABLED })
      ).toBeVisible();
      await expect(page).toHaveURL(/\/kiosk\/navigator\?/);

      await page.goto(`/kiosk/tv?machine=${tvMachine}`);
      await expect(
        page.getByRole('heading', { name: MODULE_DISABLED })
      ).toHaveCount(0);
      await expect(page.locator('.tv')).toBeVisible();

      await setModuleEnabled(request, 'navigator', true);
      await page.goto(`/kiosk/?machine=${navigatorMachine}&theme=dark&lang=en`);
      await expect(page).toHaveURL(
        new RegExp(`/kiosk/navigator\\?.*machine=${navigatorMachine}`)
      );
      await expect(page.locator('html')).toHaveClass(/dark/);
    } finally {
      await setModuleEnabled(request, 'navigator', true);
      await deleteKiosk(request, navigatorId);
      await deleteKiosk(request, tvId);
    }
  });
});
