/**
 * Local editor timing probe: measures load (first painted card), card
 * selection and a keyboard move against the running dev server. Prints a JSON
 * line and exits 1 when a budget is missed (load 2000 ms on the dev server,
 * selection 50 ms, and no long task while scrolling).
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

// Scroll smoothness: the useful signal in headless (software paint) is main
// thread work, so count long tasks while scrolling; frame intervals are kept
// as information but not gated.
const scrollFrames = await page.evaluate(async () => {
  const grid = document.querySelector(
    '[data-editor-grid]'
  ) as HTMLElement | null;
  if (!grid) {
    return [] as number[];
  }
  grid.scrollTop = 0;
  await new Promise((r) => requestAnimationFrame(r));
  const frames: number[] = [];
  let longTaskCount = 0;
  const observer = new PerformanceObserver((list) => {
    longTaskCount += list.getEntries().length;
  });
  observer.observe({ entryTypes: ['longtask'] });
  let last = performance.now();
  for (let step = 0; step < 40; step += 1) {
    grid.scrollTop += 60;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        const now = performance.now();
        frames.push(Math.round(now - last));
        last = now;
        resolve();
      });
    });
  }
  observer.disconnect();
  return { frames, longTasks: longTaskCount };
});
const sorted = [...scrollFrames.frames].sort((a, b) => a - b);
const scrollP95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;
const scrollMax = sorted.at(-1) ?? 0;

const scrollLongTasks = scrollFrames.longTasks;
const result = {
  loadMs,
  clickMs,
  moveMs,
  scrollP95,
  scrollMax,
  scrollLongTasks,
  longTasks: longTasks.slice(0, 10),
};
process.stdout.write(`${JSON.stringify(result)}\n`);
await browser.close();

const failed =
  loadMs > 2000 || clickMs < 0 || clickMs > 50 || scrollLongTasks > 0;
process.exit(failed ? 1 : 0);
