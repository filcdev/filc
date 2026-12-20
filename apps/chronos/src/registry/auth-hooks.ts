import { registerAuthHook } from '@filcdev/kernel/auth-hooks';
import { isInlineImage, withStoredImage } from '@filcdev/kernel/auth/avatars';
import { env } from '@filcdev/kernel/env';
import { ensureUserPreferences } from '@filcdev/kernel/preferences-store';

/**
 * App-level auth lifecycle hooks (core preferences row, admin role, avatar
 * ingestion). Module-owned auth hooks are registered from generated runtime
 * descriptors in `registry/extensions.ts`, before these run. The app
 * entrypoint calls this before auth handles requests.
 */
export function registerModuleAuthHooks(): void {
  registerAuthHook('user.create.after', async (user) => {
    if (!user.id) {
      return;
    }
    // Every user owns a core preferences row from the start; module payload
    // rows are created lazily (or on first update) through the preferences
    // store, which merges the module defaults on read.
    await ensureUserPreferences(user.id);
  });

  registerAuthHook('user.create.before', async (user) => ({
    data: {
      ...(await withStoredImage(user, 'user.create')),
      roles: user.email === env.adminEmail ? ['user', 'admin'] : ['user'],
    },
  }));

  // A sign-in can refresh the user row from the provider profile, which
  // carries the same inline image; import that write too so an existing
  // account is repaired instead of re-poisoned.
  registerAuthHook('user.update.before', async (user) =>
    isInlineImage(user.image)
      ? { data: await withStoredImage(user, 'user.update') }
      : undefined
  );
}
