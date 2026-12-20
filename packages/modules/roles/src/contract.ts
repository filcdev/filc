import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { filcRoute } from '@filcdev/kernel/contracts/route';
import { oc } from '@orpc/contract';
import z from 'zod';

import {
  createRoleSchema,
  permissionsListResponseSchema,
  roleNameParamsSchema,
  rolesListResponseSchema,
  roleWithCapabilitiesSchema,
  updateRoleInputSchema,
} from './schemas';

export const rolesContract = oc.errors(apiErrors).router({
  create: oc
    .route(
      filcRoute({
        auth: true,
        description: 'Create a new role',
        method: 'POST',
        operationId: 'postRoles',
        path: '/roles',
        successStatus: 201,
        tags: ['Roles'],
      })
    )
    .input(createRoleSchema)
    .output(roleWithCapabilitiesSchema),
  delete: oc
    .route(
      filcRoute({
        auth: true,
        description: 'Delete a role',
        method: 'DELETE',
        operationId: 'deleteRolesByName',
        path: '/roles/{name}',
        tags: ['Roles'],
      })
    )
    .input(roleNameParamsSchema)
    .output(z.object({ ok: z.literal(true) })),
  list: oc
    .route(
      filcRoute({
        auth: true,
        description: 'List all roles with their permissions',
        method: 'GET',
        operationId: 'getRoles',
        path: '/roles',
        tags: ['Roles'],
      })
    )
    .output(rolesListResponseSchema),
  permissions: oc
    .route(
      filcRoute({
        auth: true,
        description: 'List all known permissions registered by the application',
        method: 'GET',
        operationId: 'getRolesPermissions',
        path: '/roles/permissions',
        tags: ['Roles'],
      })
    )
    .output(permissionsListResponseSchema),
  update: oc
    .route(
      filcRoute({
        auth: true,
        description: 'Update permissions for a role',
        method: 'PATCH',
        operationId: 'patchRolesByName',
        path: '/roles/{name}',
        tags: ['Roles'],
      })
    )
    .input(updateRoleInputSchema)
    .output(roleWithCapabilitiesSchema),
});
