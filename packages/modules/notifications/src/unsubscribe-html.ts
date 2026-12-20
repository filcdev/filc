import { timingSafeEqual } from 'node:crypto';

import { recordAuditEvent } from '@filcdev/kernel/audit';
import { isModuleEnabled, refreshModuleState } from '@filcdev/kernel/module';
import {
  getStoredUserModulePreferences,
  updateUserModulePreferences,
} from '@filcdev/kernel/preferences-store';
import { getLogger } from '@logtape/logtape';

import { channelDefaultsForUser } from './channel-defaults';
import { generateUnsubscribeToken } from './providers/smtp';
import { unsubscribeSchema } from './schemas';
import {
  applyPreferencesPatch,
  completePreferences,
  type NotificationPreferences,
} from './types';

const logger = getLogger(['chronos', 'notifications', 'unsubscribe']);

/**
 * `GET|POST /api/notifications/unsubscribe`: the two HTML pages the
 * unsubscribe link in an email lands on. Deliberately outside the oRPC
 * contract — the browser posts an HTML form and renders the result, and the
 * page is the whole response. `src/index.ts` dispatches the path here before
 * the RPC/OpenAPI handlers.
 */

/** HTML-escape a string for interpolation into markup (e.g. reflected tokens). */
const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });

export async function handleUnsubscribe(
  request: Request,
  requestId: string,
  clientIp: string | null = null
): Promise<Response> {
  await refreshModuleState();
  if (!isModuleEnabled('notifications')) {
    logger.info('Rejected unsubscribe request: notifications module disabled', {
      requestId,
    });
    return new Response('Notifications are disabled.', {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      status: 403,
    });
  }

  const userAgent = request.headers.get('user-agent');
  const params =
    request.method === 'POST'
      ? new URLSearchParams(await request.text())
      : new URL(request.url).searchParams;

  const parsed = unsubscribeSchema.safeParse(Object.fromEntries(params));

  const invalidTokenHtml = `<!DOCTYPE html>
<html lang="hu">
<head><meta charset="utf-8"><title>Hiba - Filc</title></head>
<body><h1>Érvénytelen leiratkozási token</h1><p>A token érvénytelen vagy lejárt.</p></body>
</html>`;

  if (!parsed.success) {
    // A token of the wrong length never reaches the comparison below: the
    // schema rejects it first. Log the rejection here so the malformed case
    // leaves the same trace as a well-formed token that does not verify.
    logger.warning('Rejected malformed unsubscribe request', {
      method: request.method,
      requestId,
    });
    if (request.method === 'POST') {
      await recordAuditEvent({
        action: 'unsubscribe',
        actorType: 'user',
        entityType: 'notificationPreferences',
        ipAddress: clientIp,
        metadata: { reason: 'malformed' },
        outcome: 'failure',
        requestId,
        source: 'notifications.unsubscribe',
        userAgent,
      });
    }
    return new Response(invalidTokenHtml, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
      status: 400,
    });
  }

  const { token, userId } = parsed.data;

  if (request.method !== 'POST') {
    const html = `<!DOCTYPE html>
<html lang="hu">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Leiratkozás - Filc</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #f5f5f5; }
    .card { background: white; padding: 40px; border-radius: 12px; box-shadow: 0 2px 12px rgba(0,0,0,0.1); max-width: 400px; width: 100%; text-align: center; }
    h1 { margin: 0 0 16px; font-size: 24px; }
    p { color: #666; margin: 0 0 24px; }
    button { background: #d93025; color: white; border: none; padding: 12px 24px; border-radius: 8px; font-size: 16px; cursor: pointer; }
    button:hover { background: #c62828; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Leiratkozás az e-mailekről</h1>
    <p>Szeretnéd lemondani az e-mail értesítéseket a Filc rendszertől? A rendszerüzeneteket ezután is megkapod.</p>
    <form method="POST" action="/api/notifications/unsubscribe">
      <input type="hidden" name="userId" value="${escapeHtml(userId)}">
      <input type="hidden" name="token" value="${escapeHtml(token)}">
      <button type="submit">Leiratkozás</button>
    </form>
  </div>
</body>
</html>`;

    return new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  const expected = generateUnsubscribeToken(userId);
  const given = Buffer.from(token);
  const wanted = Buffer.from(expected);
  // Length first: `timingSafeEqual` throws on a length mismatch, and the
  // schema already pins the token to 64 hex characters.
  const tokenValid =
    given.length === wanted.length && timingSafeEqual(given, wanted);
  if (!tokenValid) {
    logger.warning('Rejected unsubscribe token for user {userId}', {
      requestId,
      userId,
    });
    if (request.method === 'POST') {
      await recordAuditEvent({
        action: 'unsubscribe',
        actorId: userId,
        actorType: 'user',
        entityId: userId,
        entityType: 'notificationPreferences',
        ipAddress: clientIp,
        metadata: { reason: 'invalid_token' },
        outcome: 'denied',
        requestId,
        source: 'notifications.unsubscribe',
        userAgent,
      });
    }
    return new Response(invalidTokenHtml, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
      status: 400,
    });
  }

  // Unsubscribing turns email off only: the per-type flags are the user's
  // other choices and stay as they are. The patch is applied over the
  // *resolved* row, so the value written is the one the row already reads as:
  // a legacy `channelsEnabled: false` row resolves to `emailEnabled: false`
  // and a row that never named the flag resolves to the role default, and
  // `applyPreferencesPatch` raises `channelsEnabled` back to the current shape
  // only after that resolution. A legacy "everything off" row therefore stays
  // off instead of the link silently switching it back on.
  const existing = await getStoredUserModulePreferences(
    userId,
    'notifications'
  );

  const defaults = await channelDefaultsForUser(userId);
  const notificationPreferences = applyPreferencesPatch(
    completePreferences(
      existing?.notificationPreferences as
        Partial<NotificationPreferences> | undefined,
      defaults
    ),
    { emailEnabled: false },
    defaults
  );

  await updateUserModulePreferences(userId, 'notifications', {
    notificationPreferences,
  });

  await recordAuditEvent({
    action: 'unsubscribe',
    actorId: userId,
    actorType: 'user',
    entityId: userId,
    entityType: 'notificationPreferences',
    ipAddress: clientIp,
    metadata: { emailEnabled: false },
    outcome: 'success',
    requestId,
    source: 'notifications.unsubscribe',
    userAgent,
  });

  logger.info('User {userId} unsubscribed from notification email', {
    requestId,
    userId,
  });

  const html = `<!DOCTYPE html>
<html lang="hu">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sikeres leiratkozás - Filc</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #f5f5f5; }
    .card { background: white; padding: 40px; border-radius: 12px; box-shadow: 0 2px 12px rgba(0,0,0,0.1); max-width: 400px; width: 100%; text-align: center; }
    h1 { margin: 0 0 16px; font-size: 24px; color: #2e7d32; }
    p { color: #666; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Sikeres leiratkozás</h1>
    <p>Innentől nem fogsz e-mail értesítéseket kapni a Filc rendszertől. A rendszerüzeneteket továbbra is megkapod.</p>
  </div>
</body>
</html>`;

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
