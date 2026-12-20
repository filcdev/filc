import { recordActivity } from '@filcdev/kernel/audit';
import type { ChronosContext } from '@filcdev/kernel/context';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import {
  requireAuthentication,
  requireAuthorization,
} from '@filcdev/kernel/guards';
import {
  getModuleStateFresh,
  listModuleStatesFresh,
  type ModuleStateView,
} from '@filcdev/kernel/module';
import { toggleModule } from '@filcdev/kernel/module-toggle';
import { implement } from '@orpc/server';

import { modulesContract } from './contract';

const base = implement(modulesContract).$context<ChronosContext>();

const moduleSnapshot = (state: ModuleStateView) => ({
  available: state.available,
  dependsOn: state.dependsOn,
  dependents: state.dependents,
  enabled: state.enabled,
  required: state.required,
  togglable: state.togglable,
});

const errorSummary = (error: unknown) => {
  const candidate: { code?: unknown; name?: unknown; status?: unknown } =
    error && typeof error === 'object' ? error : {};
  return {
    ...(typeof candidate.code === 'string' ? { code: candidate.code } : {}),
    name: typeof candidate.name === 'string' ? candidate.name : 'UnknownError',
    ...(typeof candidate.status === 'number'
      ? { status: candidate.status }
      : {}),
  };
};

export const listModules = base.list
  .use(requireAuthentication)
  .handler(async () => {
    const items = await listModuleStatesFresh();
    return { items, total: items.length };
  });

export const updateModule = base.update
  .use(requireAuthorization(permissions.modulesManage))
  .handler(async ({ context, input }) => {
    let before: ModuleStateView | null = null;
    try {
      before = await getModuleStateFresh(input.id);
      const { changes, state } = await toggleModule({
        enabled: input.enabled,
        id: input.id,
        updatedBy: context.user?.id ?? null,
      });

      await recordActivity(context, {
        action: 'update',
        entityId: state.id,
        entityType: 'module',
        metadata: {
          before: moduleSnapshot(before),
          after: moduleSnapshot(state),
          changes,
          moduleId: state.id,
          requestedEnabled: input.enabled,
        },
        outcome: 'success',
      });

      return state;
    } catch (error) {
      await recordActivity(context, {
        action: 'update',
        entityId: input.id,
        entityType: 'module',
        metadata: {
          before: before ? moduleSnapshot(before) : null,
          error: errorSummary(error),
          moduleId: input.id,
          requestedEnabled: input.enabled,
        },
        outcome: 'failure',
      });
      throw error;
    }
  });

export const modulesRouter = {
  list: listModules,
  update: updateModule,
};
