import type { ModuleHost } from '@filcdev/kernel/module';
import { registerTeacherLinkResolver } from '@filcdev/module-notifications/public';

/**
 * App-level implementation of the kernel `ModuleHost` extension points.
 * Modules call these through their runtime `serverExtensions`, so a module
 * never has to import an unrelated module (for example school does not depend
 * on notifications) just to register a cross-cutting hook.
 */
export const moduleHost: ModuleHost = {
  registerTeacherLinkResolver,
};
