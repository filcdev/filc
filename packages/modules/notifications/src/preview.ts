import { badRequest, moduleDisabled, notFound } from '@filcdev/kernel/http';
import { isModuleEnabled, refreshModuleState } from '@filcdev/kernel/module';

import type { NotificationContent, NotificationType } from './types';

/**
 * A module that owns a notification-bearing record registers how to render
 * that record for the dev preview endpoint. The notifications module itself
 * never imports the owning module, so the dependency stays one-way.
 */
export type NotificationPreviewProvider = {
  /** Message used when the record no longer exists. */
  notFoundMessage?: string;
  /** Resolve one record into the same content the live pipeline builds. */
  resolve: (
    entityId: string,
    locale: string
  ) => Promise<NotificationContent | null>;
};

type RegisteredPreview = {
  moduleId: string | undefined;
  provider: NotificationPreviewProvider;
};

const registry = new Map<NotificationType, RegisteredPreview>();

export function registerNotificationPreview(
  type: NotificationType,
  provider: NotificationPreviewProvider,
  moduleId?: string
): void {
  registry.set(type, { moduleId, provider });
}

export async function resolveNotificationPreview(
  type: NotificationType,
  entityId: string,
  locale: string
): Promise<NotificationContent> {
  const entry = registry.get(type);
  if (!entry) {
    throw badRequest('No records to preview for this notification type');
  }

  await refreshModuleState();
  if (!isModuleEnabled('notifications')) {
    throw moduleDisabled('notifications');
  }
  if (entry.moduleId && !isModuleEnabled(entry.moduleId)) {
    throw moduleDisabled(entry.moduleId);
  }

  const content = await entry.provider.resolve(entityId, locale);
  if (!content) {
    throw notFound(entry.provider.notFoundMessage ?? 'Record not found');
  }
  return content;
}
