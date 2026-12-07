import type {
  GenerationResult,
  GeneratorOptions,
  TimetableModel,
} from '@filcdev/timetable';

import type { GeneratorResponse } from './generator-protocol';

/**
 * Run the generator on a worker. The engine is synchronous and CPU-bound, so
 * running it inline freezes the whole server — no polling and no cancel until
 * it finishes. A cancelled run terminates the worker and answers null.
 */
export function runGenerator(
  model: TimetableModel,
  options: Omit<GeneratorOptions, 'now' | 'signal'>,
  signal: AbortSignal
): Promise<GenerationResult | null> {
  if (signal.aborted) {
    return Promise.resolve(null);
  }

  return new Promise((resolve, reject) => {
    // `bun run dev` runs the TS source; the build bundle is `dist/index.js`
    // with the worker emitted at its source-relative path.
    const workerPath = import.meta.url.endsWith('.ts')
      ? './generator-worker.ts'
      : './modules/timetable/generation/generator-worker.js';
    const worker = new Worker(new URL(workerPath, import.meta.url), {
      name: 'timetable-generator',
    });
    let settled = false;

    const settle = () => {
      if (settled) {
        return false;
      }
      settled = true;
      signal.removeEventListener('abort', onAbort);
      worker.terminate();
      return true;
    };
    const onAbort = () => {
      if (settle()) {
        resolve(null);
      }
    };

    signal.addEventListener('abort', onAbort, { once: true });
    worker.onmessage = (event: MessageEvent<GeneratorResponse>) => {
      if (!settle()) {
        return;
      }
      if ('error' in event.data) {
        reject(new Error(event.data.error));
      } else {
        resolve(event.data.result);
      }
    };
    worker.onerror = (event: ErrorEvent) => {
      if (settle()) {
        reject(new Error(event.message));
      }
    };

    worker.postMessage({ model, options });
  });
}
