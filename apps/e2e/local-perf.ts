/**
 * Local editor timing probe: measures load (first painted card), card
 * selection and a keyboard move against the running dev server. Prints a JSON
 * line and exits 1 when a budget is missed (load 1500 ms on the dev server,
 * selection 50 ms).
 *
 *   cd apps/e2e
 *   SESSION_TOKEN=$(docker exec filc-local-postgres psql -U postgres -d filc \
 *     -tAc "select token from session limit 1") \
 *   TIMETABLE_ID=<draft id> bun run local-perf.ts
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
const timetableId = process.env.TIMETABLE_ID;
if (!token || !timetableId) {
  throw new Error('SESSION_TOKEN and TIMETABLE_ID are required');
}
const value = `${token}.${createHmac('sha256', secret).update(token, 'utf8').digest('base64')}`;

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

// Time to the first painted card: what the user waits for. `networkidle`
// adds a fixed 500 ms and counts Vite's dev-only module stream as load.
const started = Date.now();
await page.goto(`${base}/admin/timetable/editor/${timetableId}`, {
  waitUntil: 'domcontentloaded',
});
await page.waitForSelector('[data-editor-grid] [data-placement-id]', {
  state: 'visible',
  timeout: 15000,
});
const loadMs = Date.now() - started;

const longTasks = await page.evaluate(() =>
  (performance.getEntriesByType('longtask') as PerformanceEntry[]).map((e) =>
    Math.round(e.duration)
  )
);

const clickMs = await page.evaluate(async () => {
  const el = document.querySelector('[data-placement-id]');
  if (!el) {
    return -1;
  }
  const start = performance.now();
  for (const type of ['pointerdown', 'pointerup', 'click']) {
    el.dispatchEvent(new MouseEvent(type, { bubbles: true }));
  }
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  );
  return Math.round(performance.now() - start);
});

const moveStarted = Date.now();
await page.keyboard.press('Shift+ArrowRight');
await page.waitForTimeout(60);
const moveMs = Date.now() - moveStarted;

const result = { loadMs, clickMs, moveMs, longTasks: longTasks.slice(0, 10) };
process.stdout.write(`${JSON.stringify(result)}\n`);
await browser.close();

const failed = loadMs > 1500 || clickMs < 0 || clickMs > 50;
process.exit(failed ? 1 : 0);
