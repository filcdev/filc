import type {
  MiddlewareOptions,
  MiddlewareResult,
  ORPCErrorConstructorMap,
} from '@orpc/server';

import type { AuthSession, AuthUser } from './auth';
import { rbac, userHasPermission } from './authorization';
import type { ChronosContext } from './context';
import type { apiErrors } from './contracts/errors';

type ErrorMap = typeof apiErrors;
type GuardOutput = {
  session: AuthSession['session'];
  user: AuthUser;
};
type Guard = <TOutput>(
  options: MiddlewareOptions<
    ChronosContext,
    TOutput,
    ORPCErrorConstructorMap<ErrorMap>,
    Record<never, never>
  >
) =>
  | MiddlewareResult<GuardOutput, TOutput>
  | Promise<MiddlewareResult<GuardOutput, TOutput>>;

/**
 * Guard for endpoints that only need a caller. Narrows the context so handler
 * bodies can read `context.session`/`context.user` without re-checking.
 */
export const requireAuthentication: Guard = ({ context, errors, next }) => {
  if (!context.session) {
    throw errors.UNAUTHORIZED({ message: 'Unauthorized' });
  }

  return next({
    context: { session: context.session, user: context.user as AuthUser },
  });
};

/** Guard for endpoints gated on a permission string from `@filcdev/kernel/contracts/permissions`. */
export const requireAuthorization = (permission: string): Guard => {
  rbac.registerPermission(permission);
  return async ({ context, errors, next }) => {
    if (!context.session) {
      throw errors.UNAUTHORIZED({ message: 'Unauthorized' });
    }

    if (!(await userHasPermission(context.session.userId, permission))) {
      throw errors.FORBIDDEN({ message: 'Forbidden' });
    }

    return next({
      context: { session: context.session, user: context.user as AuthUser },
    });
  };
};
