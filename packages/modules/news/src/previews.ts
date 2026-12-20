import { db } from '@filcdev/kernel/db';
import { registerNotificationPreview } from '@filcdev/module-notifications/public';
import { eq } from 'drizzle-orm';

import {
  buildAnnouncementContent,
  buildBlogPostContent,
  buildSystemMessageContent,
} from './notifications';
import { announcement, blogPost, systemMessage } from './server/schema';
import { resolveTitle } from './utils/shared';

/** Register the news module's records with the notifications preview endpoint. */
export function registerNewsNotificationPreviews(): void {
  registerNotificationPreview(
    'announcement',
    {
      notFoundMessage: 'Announcement not found',
      resolve: async (entityId, locale) => {
        const [row] = await db
          .select()
          .from(announcement)
          .where(eq(announcement.id, entityId))
          .limit(1);
        if (!row) {
          return null;
        }
        return buildAnnouncementContent(
          { title: resolveTitle(row.title) },
          locale
        );
      },
    },
    'news'
  );

  registerNotificationPreview(
    'system_message',
    {
      notFoundMessage: 'System message not found',
      resolve: async (entityId, locale) => {
        const [row] = await db
          .select()
          .from(systemMessage)
          .where(eq(systemMessage.id, entityId))
          .limit(1);
        if (!row) {
          return null;
        }
        return buildSystemMessageContent({ title: row.title }, locale);
      },
    },
    'news'
  );

  registerNotificationPreview(
    'blog_post',
    {
      notFoundMessage: 'Blog post not found',
      resolve: async (entityId, locale) => {
        const [row] = await db
          .select()
          .from(blogPost)
          .where(eq(blogPost.id, entityId))
          .limit(1);
        if (!row) {
          return null;
        }
        return buildBlogPostContent(
          { slug: row.slug, title: row.title },
          locale
        );
      },
    },
    'news'
  );
}
