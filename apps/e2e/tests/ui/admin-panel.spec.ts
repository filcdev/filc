import { expect, test } from '@playwright/test';

test.use({ storageState: 'playwright/.auth/admin.json' });

test('admin panel loads for an admin session', async ({ page }) => {
  await page.goto('/admin');

  // AdminSidebar section labels; asserted as behavior, not markup.
  await expect(
    page.getByRole('button', { name: 'Manage Timetables' })
  ).toBeVisible();
  await expect(page.getByText('Communications')).toBeVisible();
});

test('modules page shows presentation metadata and filters cards', async ({
  page,
}) => {
  await page.goto('/admin/modules');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Modules' })
  ).toBeVisible();
  await expect(
    page.getByText(
      'Enable or disable optional modules at runtime. Changes take effect immediately.'
    )
  ).toBeVisible();
  await expect(
    page.getByText(
      'Deliver in-app, email and push notifications while letting users manage their preferences.'
    )
  ).toBeVisible();

  const requiredCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: 'Automatic audit trail of user and system changes' });
  await expect(
    requiredCard.getByText('Activity log', { exact: true })
  ).toBeVisible();
  await expect(
    requiredCard.getByRole('button', { name: 'Disable' })
  ).toBeDisabled();

  const search = page.getByRole('searchbox', { name: 'Search modules...' });
  await search.fill('door');
  await expect(page.getByText('Door access', { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      'Deliver in-app, email and push notifications while letting users manage their preferences.'
    )
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(
    page.getByText(
      'Deliver in-app, email and push notifications while letting users manage their preferences.'
    )
  ).toBeVisible();
});

test.describe('module toggles update navigation', () => {
  test.afterEach(async ({ request }) => {
    const response = await request.patch('/api/modules/bug-report', {
      data: { enabled: true },
    });
    expect(response.ok()).toBeTruthy();
  });

  test('hides a disabled module entry and restores it on enable', async ({
    page,
  }) => {
    await page.goto('/admin/modules');

    const sidebar = page.locator('[data-slot="sidebar-content"]');
    const bugReportsNav = sidebar.getByRole('button', {
      name: 'Bug reports',
      exact: true,
    });
    await expect(bugReportsNav).toBeVisible();

    const card = page
      .locator('[data-slot="card"]')
      .filter({ hasText: 'bug-report' });
    await card.getByRole('button', { name: 'Disable' }).click();

    await expect(bugReportsNav).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Enable' })).toBeVisible();

    await card.getByRole('button', { name: 'Enable' }).click();
    await expect(bugReportsNav).toBeVisible();
  });
});
