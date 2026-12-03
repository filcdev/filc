/**
 * Local UI probe: signs in with an existing session and loads every timetable
 * admin route, failing on console errors, page errors and 4xx/5xx responses.
 *
 *   cd apps/e2e
 *   SESSION_TOKEN=$(docker exec filc-local-postgres psql -U postgres -d filc \
 *     -tAc "select token from session limit 1") \
 *   TIMETABLE_ID=<draft id> bun run local-probe.ts
 *
 * Prints one JSON object per route; exit code 1 when any route has an event.
 */
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';

import { chromium } from '@playwright/test';

const base = process.env.PROBE_BASE ?? 'http://localhost:3000';
const env = readFileSync(new URL('../chronos/.env', import.meta.url), 'utf8');
const secret = env
  .split('\n')
  .find((line) => line.startsWith('CHRONOS_AUTH_SECRET='))
  .slice('CHRONOS_AUTH_SECRET='.length)
  .trim()
  .replace(/^"|"$/g, '');

const token = process.env.SESSION_TOKEN;
if (!token) {
  throw new Error('SESSION_TOKEN is required');
}
const value = `${token}.${createHmac('sha256', secret).update(token, 'utf8').digest('base64')}`;

const routes = [
  ['dashboard', '/'],
  ['manage', '/admin/timetable/manage'],
  ['lessons', '/admin/timetable/lessons'],
  ...(process.env.TIMETABLE_ID
    ? [['editor', `/admin/timetable/editor/${process.env.TIMETABLE_ID}`]]
    : []),
  ['relations', '/admin/timetable/relations'],
  ['timeoff', '/admin/timetable/time-off'],
  ['settings', '/admin/timetable/settings'],
  ['substitutions', '/admin/timetable/substitutions'],
];

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
await context.addCookies([
  {
    domain: new URL(base).hostname,
    httpOnly: true,
    name: 'filc.session_token',
    path: '/',
    sameSite: 'Lax',
    value,
  },
]);
const page = await context.newPage();
let events = [];
page.on('console', (m) => {
  if (m.type() === 'error') {
    events.push({ kind: 'console', text: m.text().slice(0, 400) });
  }
});
page.on('pageerror', (e) => {
  events.push({ kind: 'pageerror', text: e.message.slice(0, 400) });
});
page.on('response', async (r) => {
  if (r.status() >= 400) {
    let body = '';
    try {
      body = (await r.text()).slice(0, 200);
    } catch {
      // ignore
    }
    events.push({ kind: 'http', status: r.status(), url: r.url(), body });
  }
});

let failed = false;
for (const [name, path] of routes) {
  events = [];
  await page.goto(`${base}${path}`, {
    waitUntil: 'networkidle',
    timeout: 30000,
  });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `/tmp/opencode/tt-${name}.png` });
  const unlabeled = await page
    .locator('button[aria-label=""], button:not([aria-label])')
    .evaluateAll((nodes) =>
      nodes
        .filter((node) => {
          const label =
            node.getAttribute('aria-label') ||
            node.getAttribute('title') ||
            node.textContent?.trim();
          return !label && node.querySelector('svg');
        })
        .map((node) => node.outerHTML.slice(0, 160))
    );
  const result = { name, url: page.url(), events, unlabeled };
  if (events.length > 0 || unlabeled.length > 0) {
    failed = true;
  }
  process.stdout.write(`${JSON.stringify(result)}\n`);
}
await browser.close();
process.exit(failed ? 1 : 0);
