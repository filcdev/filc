import { getLogger } from '@logtape/logtape';

/**
 * The minimal user/session shapes auth lifecycle hooks see. Modules receive
 * these instead of importing the app's better-auth instance, so auth config
 * can stay free of module table knowledge.
 */
export type AuthHookUser = {
  id?: string;
  email?: string | null;
  image?: string | null;
  name?: string | null;
  roles?: string[];
};

export type AuthHookSession = {
  userId: string;
};

export type AuthBeforeHookResult =
  { data?: Record<string, unknown> } | undefined | void;

export type AuthHookHandlers = {
  'session.create.after': (session: AuthHookSession) => Promise<void> | void;
  'user.create.after': (user: AuthHookUser) => Promise<void> | void;
  'user.create.before': (
    user: AuthHookUser
  ) => Promise<AuthBeforeHookResult> | AuthBeforeHookResult;
  'user.update.before': (
    user: AuthHookUser
  ) => Promise<AuthBeforeHookResult> | AuthBeforeHookResult;
};

export type AuthHookEvent = keyof AuthHookHandlers;

const logger = getLogger(['chronos', 'auth', 'hooks']);

const hooks: { [K in AuthHookEvent]: AuthHookHandlers[K][] } = {
  'session.create.after': [],
  'user.create.after': [],
  'user.create.before': [],
  'user.update.before': [],
};

export function registerAuthHook<K extends AuthHookEvent>(
  event: K,
  handler: AuthHookHandlers[K]
): () => void {
  hooks[event].push(handler);
  return () => {
    const index = hooks[event].indexOf(handler);
    if (index >= 0) {
      hooks[event].splice(index, 1);
    }
  };
}

/** Test/setup cleanup for the process-wide auth hook registry. */
export function resetAuthHooks(): void {
  for (const event of Object.keys(hooks) as AuthHookEvent[]) {
    hooks[event].length = 0;
  }
}

const hookSubject = (
  event: AuthHookEvent,
  payload: AuthHookSession | AuthHookUser
) => ({
  email: 'email' in payload ? (payload.email ?? null) : null,
  event,
  userId: 'userId' in payload ? payload.userId : payload.id,
});

/**
 * Run registered after-hooks in registration order. A failing hook is logged
 * and isolated so it cannot break sign-in or block other modules' hooks.
 */
export async function runAuthAfterHooks<
  K extends 'session.create.after' | 'user.create.after',
>(event: K, payload: Parameters<AuthHookHandlers[K]>[0]): Promise<void> {
  for (const handler of hooks[event].slice()) {
    try {
      await (handler as (value: typeof payload) => Promise<void> | void)(
        payload
      );
    } catch (error) {
      logger.error('Auth after-hook failed', {
        ...hookSubject(event, payload),
        error,
      });
    }
  }
}

/**
 * Run before-hooks in registration order, merging their returned `data` over
 * the user record each next hook sees. A hook failure is logged and skipped.
 */
export async function runAuthBeforeHooks<
  K extends 'user.create.before' | 'user.update.before',
>(
  event: K,
  user: AuthHookUser
): Promise<{ data: Record<string, unknown> } | undefined> {
  let data: Record<string, unknown> | undefined;

  for (const handler of hooks[event].slice()) {
    try {
      const current = data ? { ...user, ...data } : user;
      const result = await handler(current);
      if (result && typeof result === 'object' && result.data) {
        data = Object.assign(data ?? {}, result.data);
      }
    } catch (error) {
      logger.error('Auth before-hook failed', {
        ...hookSubject(event, user),
        error,
      });
    }
  }

  return data ? { data } : undefined;
}
