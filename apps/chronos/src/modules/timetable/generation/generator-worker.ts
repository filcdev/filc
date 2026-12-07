import { generate } from '@filcdev/timetable';

import type { GeneratorRequest, GeneratorResponse } from './generator-protocol';

/** Runs one generation off the server's thread so polling and cancel stay alive. */
declare const self: {
  onmessage: ((event: MessageEvent<GeneratorRequest>) => void) | null;
  postMessage: (message: GeneratorResponse) => void;
};

self.onmessage = (event) => {
  const flags = event.data.cancelBuffer
    ? new Int32Array(event.data.cancelBuffer)
    : null;
  // The engine only reads `.aborted`, so a getter over the shared flag lets it
  // stop at the next generation boundary instead of being killed mid-run.
  const signal = flags
    ? ({
        get aborted() {
          return Atomics.load(flags, 0) === 1;
        },
      } as AbortSignal)
    : undefined;
  try {
    self.postMessage({
      result: generate(event.data.model, {
        ...event.data.options,
        onProgress: (progress) => self.postMessage({ progress }),
        signal,
      }),
    });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
