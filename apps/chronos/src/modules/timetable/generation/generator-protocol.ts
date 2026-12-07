import type {
  GenerationProgress,
  GenerationResult,
  GeneratorOptions,
  TimetableModel,
} from '@filcdev/timetable';

/** The model and options are plain data; cancellation goes through the buffer. */
export type GeneratorRequest = {
  model: TimetableModel;
  options: Omit<GeneratorOptions, 'now' | 'signal' | 'onProgress'>;
  /** Shared flag the engine polls at every generation boundary. */
  cancelBuffer?: SharedArrayBuffer;
};

export type GeneratorResponse =
  | { result: GenerationResult }
  | { error: string }
  | { progress: GenerationProgress };
