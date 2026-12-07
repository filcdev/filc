import { generate } from '@filcdev/timetable';

import type { GeneratorRequest, GeneratorResponse } from './generator-protocol';

/** Runs one generation off the server's thread so polling and cancel stay alive. */
declare const self: {
  onmessage: ((event: MessageEvent<GeneratorRequest>) => void) | null;
  postMessage: (message: GeneratorResponse) => void;
};

self.onmessage = (event) => {
  try {
    self.postMessage({
      result: generate(event.data.model, event.data.options),
    });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
