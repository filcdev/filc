import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { filcRoute } from '@filcdev/kernel/contracts/route';
import { oc } from '@orpc/contract';

import {
  moduleListResponseSchema,
  moduleStateSchema,
  updateModuleSchema,
} from './schemas';

/** Admin runtime state and toggles for every registered module. */
export const modulesContract = oc.errors(apiErrors).router({
  list: oc
    .route(
      filcRoute({
        auth: true,
        description: 'List every registered module and its runtime state',
        method: 'GET',
        operationId: 'getModules',
        path: '/modules',
        tags: ['Modules'],
      })
    )
    .output(moduleListResponseSchema),
  update: oc
    .route(
      filcRoute({
        auth: true,
        description:
          'Enable or disable a module; enabling requires its dependencies to be enabled',
        method: 'PATCH',
        operationId: 'patchModulesById',
        path: '/modules/{id}',
        tags: ['Modules'],
      })
    )
    .input(updateModuleSchema)
    .output(moduleStateSchema),
});
