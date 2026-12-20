import { defineEnvFragment, envBoolean, moduleEnv } from '@filcdev/kernel/env';
import z from 'zod';

/**
 * Notifications-owned environment fragment: test-endpoint gate, push
 * credentials and the mail transports (SMTP and Microsoft Graph). Entra
 * sign-in credentials stay core and are used as the mail fallback.
 */
export const notificationsEnvFragment = defineEnvFragment({
  // Gates the three test-notification endpoints (`notifications.test`,
  // `sendTest`, `previewTest`). They can inject a notification of any type into
  // another user's inbox and send mail to an arbitrary address, so they are off
  // unless explicitly requested.
  CHRONOS_ENABLE_TEST_NOTIFICATIONS: envBoolean.default(false),
  CHRONOS_FCM_CREDENTIALS: z.string().optional(),
  CHRONOS_FCM_PROJECT_ID: z.string().optional(),
  // The mailbox Graph sends as; defaults to CHRONOS_SMTP_FROM_EMAIL.
  CHRONOS_GRAPH_MAILBOX: z.email().optional(),
  // A dedicated Entra app for mail, used by both transports: SMTP XOAUTH2
  // ("Office 365 Exchange Online", application permission SMTP.SendAsApp) and
  // Graph (Mail.Send). Unset, each field falls back to the sign-in app's
  // CHRONOS_ENTRA_* value, so one registration keeps working.
  CHRONOS_MAIL_ENTRA_CLIENT_ID: z.string().optional(),
  CHRONOS_MAIL_ENTRA_CLIENT_SECRET: z.string().optional(),
  CHRONOS_MAIL_ENTRA_TENANT_ID: z.string().optional(),
  // Which transport delivers notification email: "smtp" (Mailpit in
  // development) or "graph" (Microsoft Graph app-only Mail.Send).
  CHRONOS_MAIL_TRANSPORT: z.enum(['smtp', 'graph']).default('smtp'),
  CHRONOS_SMTP_AUTH: z.enum(['basic', 'oauth2']).default('basic'),
  CHRONOS_SMTP_FROM_EMAIL: z.string().optional(),
  CHRONOS_SMTP_FROM_NAME: z.string().optional(),
  CHRONOS_SMTP_HOST: z.string().optional(),
  CHRONOS_SMTP_PASS: z.string().optional(),
  CHRONOS_SMTP_PORT: z.coerce.number().default(587),
  CHRONOS_SMTP_SECURE: envBoolean.default(false),
  CHRONOS_SMTP_USER: z.string().optional(),
});

export const notificationsEnv = moduleEnv(notificationsEnvFragment);
