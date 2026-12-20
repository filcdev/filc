import { expect, test } from '@playwright/test';

import { chronosUrl } from '../../test-env';

test('health reports database readiness', async ({ request }) => {
  const response = await request.get(`${chronosUrl}/api/health`);

  expect(response.ok()).toBeTruthy();
  await expect(response.json()).resolves.toEqual({
    database: 'up',
    status: 'ok',
  });
});

test('ping diagnostics answer from the merged health module', async ({
  request,
}) => {
  const ping = await request.get(`${chronosUrl}/api/ping`);
  expect(ping.ok()).toBeTruthy();
  await expect(ping.json()).resolves.toEqual({ message: 'pong' });

  const time = await request.get(`${chronosUrl}/api/ping/time`);
  expect(time.ok()).toBeTruthy();
  const timeBody = (await time.json()) as Record<string, unknown>;
  expect(timeBody).toMatchObject({
    date: expect.any(String),
    iso: expect.any(String),
    offsetMinutes: expect.any(Number),
    timeZone: 'Europe/Budapest',
    unixMs: expect.any(Number),
  });

  const uptime = await request.get(`${chronosUrl}/api/ping/uptime`);
  expect(uptime.ok()).toBeTruthy();
  await expect(uptime.json()).resolves.toMatchObject({
    pretty: expect.any(String),
    uptime_ms: expect.any(Number),
  });
});
