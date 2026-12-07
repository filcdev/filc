import { apply } from './generation/apply';
import { cancel, get, list, result, start, test } from './generation/lifecycle';

/** Generation runs: start, poll, cancel and apply. */
export const generationRouter = {
  generation: {
    apply,
    cancel,
    get,
    list,
    result,
    start,
    test,
  },
};
