import type {
  GenerationProgress,
  GenerationResult,
  GeneratorOptions,
  TimetableModel,
} from '@filcdev/timetable';

import type { GeneratorResponse } from './generator-protocol';

/**
 * Run the generator on a worker. The engine is synchronous and CPU-bound, so
 * running it inline freezes the whole server — no polling and no cancel until
 * it finishes. Cancelling sets a shared flag the engine polls at every
 * generation boundary, so the worker can still answer with the best result so
 * far. A worker that never answers is terminated and the run resolves null.
 */
export function runGenerator(
  model: TimetableModel,
  options: Omit<GeneratorOptions, 'now' | 'signal' | 'onProgress'>,
  signal: AbortSignal,
  onProgress?: (progress: GenerationProgress) => void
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
    const cancelBuffer =
      typeof SharedArrayBuffer === 'undefined'
        ? undefined
        : new SharedArrayBuffer(4);
    const cancelFlag = cancelBuffer ? new Int32Array(cancelBuffer) : null;
    let settled = false;
    let fallback: ReturnType<typeof setTimeout> | null = null;

    const settle = () => {
      if (settled) {
        return false;
      }
      settled = true;
      signal.removeEventListener('abort', onAbort);
      if (fallback) {
        clearTimeout(fallback);
      }
      worker.terminate();
      return true;
    };
    const onAbort = () => {
      if (!cancelFlag) {
        if (settle()) {
          resolve(null);
        }
        return;
      }
      Atomics.store(cancelFlag, 0, 1);
      fallback = setTimeout(() => {
        if (settle()) {
          resolve(null);
        }
      }, 30_000);
    };

    signal.addEventListener('abort', onAbort, { once: true });
    worker.onmessage = (event: MessageEvent<GeneratorResponse>) => {
      if ('progress' in event.data) {
        onProgress?.(event.data.progress);
        return;
      }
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

    worker.postMessage({ cancelBuffer, model, options });
  });
}
