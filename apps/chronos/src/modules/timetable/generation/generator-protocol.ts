import type {
  GenerationResult,
  GeneratorOptions,
  TimetableModel,
} from '@filcdev/timetable';

/** The model and options are plain data; the abort signal stays in the parent. */
export type GeneratorRequest = {
  model: TimetableModel;
  options: Omit<GeneratorOptions, 'now' | 'signal'>;
};

export type GeneratorResponse =
  { result: GenerationResult } | { error: string };
