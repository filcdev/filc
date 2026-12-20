import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { filcRoute } from '@filcdev/kernel/contracts/route';
import { oc } from '@orpc/contract';
import z from 'zod';

import {
  adminApiKeyIdParamsSchema,
  adminApiKeyListResponseSchema,
  adminApiKeySchema,
  listAdminApiKeysQuerySchema,
  updateAdminApiKeySchema,
} from './schemas';

/**
 * The admin view over every user's API keys.
 *
 * better-auth's own api-key endpoints are session-scoped, so they can only ever
 * answer for the caller's own keys. An admin screen needs all of them, which is
 * why this is a Chronos procedure rather than a call to the better-auth client
 * plugin. It is a top-level router key because that segment is the RPC path
 * (`/api/rpc/adminApiKeys/...`).
 */
export const adminApiKeysContract = oc.errors(apiErrors).router({
  delete: oc
    .route(
      filcRoute({
        auth: true,
        description: "Revoke any user's API key",
        method: 'DELETE',
        operationId: 'deleteAdminApiKeysByKeyId',
        path: '/admin/api-keys/{keyId}',
        tags: ['API keys'],
      })
    )
    .input(adminApiKeyIdParamsSchema)
    .output(z.object({ id: z.uuid() })),
  list: oc
    .route(
      filcRoute({
        auth: true,
        description: "List every user's API keys",
        method: 'GET',
        operationId: 'getAdminApiKeys',
        path: '/admin/api-keys',
        tags: ['API keys'],
      })
    )
    .input(listAdminApiKeysQuerySchema)
    .output(adminApiKeyListResponseSchema),
  update: oc
    .route(
      filcRoute({
        auth: true,
        description: "Enable or disable any user's API key",
        method: 'PATCH',
        operationId: 'patchAdminApiKeysByKeyId',
        path: '/admin/api-keys/{keyId}',
        tags: ['API keys'],
      })
    )
    .input(updateAdminApiKeySchema)
    .output(adminApiKeySchema),
});
