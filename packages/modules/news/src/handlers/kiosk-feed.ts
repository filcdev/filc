import { db } from '@filcdev/kernel/db';
import {
  moduleDisabled,
  notFound,
  serviceUnavailable,
} from '@filcdev/kernel/http';
import { isModuleEnabledFresh } from '@filcdev/kernel/module';
import {
  getObjectFile,
  isObjectStorageConfigured,
} from '@filcdev/kernel/storage';
import { and, asc, eq, isNotNull, sql } from 'drizzle-orm';

import { newsBase } from '../base';
import {
  announcement,
  announcementCohortMtm,
  announcementKioskMtm,
} from '../server/schema';
import {
  activeAnnouncementConditions,
  flattenAnnouncementContent,
} from '../utils/announcements';

export const listNews = newsBase.kioskFeed.list.handler(async () => {
  if (!(await isModuleEnabledFresh('news'))) {
    throw moduleDisabled('news');
  }

  const now = new Date();

  const announcements = await db
    .select({
      body: announcement.content,
      highlighted: announcement.highlighted,
      id: announcement.id,
      imageUpdatedAt: announcement.imageUpdatedAt,
      title: announcement.title,
      validFrom: announcement.validFrom,
      validUntil: announcement.validUntil,
    })
    .from(announcement)
    .where(
      and(
        isNotNull(announcement.title),
        sql`NOT EXISTS (
            SELECT 1 FROM ${announcementCohortMtm}
            WHERE ${announcementCohortMtm.announcementId} = ${announcement.id}
          )`,
        ...activeAnnouncementConditions(now)
      )
    )
    .orderBy(asc(announcement.validUntil))
    .limit(10);

  // Which boxes each takeover is meant for; a box with no rows for an item
  // shows it too, so an untargeted announcement stays on every screen.
  const itemIds = announcements.map((item) => item.id);
  const kioskMappings =
    itemIds.length > 0
      ? await db
          .select()
          .from(announcementKioskMtm)
          .where(sql`${announcementKioskMtm.announcementId} IN ${itemIds}`)
      : [];

  // The takeover shows the same items as the marquee, so the feed carries
  // what it takes to render them full screen: the flattened text and a
  // version token for the image URL. Order stays `validUntil asc`.
  // `title` is nullable in the table but the query above only matches titled
  // announcements; the filter makes that visible to the type system.
  const titled = announcements.filter(
    (item): item is (typeof announcements)[number] & { title: string } =>
      item.title !== null
  );

  const items = titled.map((item) => ({
    body: flattenAnnouncementContent(item.body),
    highlighted: item.highlighted,
    id: item.id,
    imageVersion: item.imageUpdatedAt?.toISOString() ?? null,
    kioskIds: kioskMappings
      .filter((m) => m.announcementId === item.id)
      .map((m) => m.kioskId),
    title: item.title,
    validFrom: item.validFrom,
    validUntil: item.validUntil,
  }));

  return { items, total: items.length };
});

export const newsImage = newsBase.kioskFeed.image.handler(
  async ({ context, input }) => {
    if (!(await isModuleEnabledFresh('news'))) {
      throw moduleDisabled('news');
    }

    const { id } = input;

    const [item] = await db
      .select({
        imageContentType: announcement.imageContentType,
        imageKey: announcement.imageKey,
      })
      .from(announcement)
      .where(eq(announcement.id, id));

    if (!(item?.imageKey && item.imageContentType)) {
      throw notFound('Image not found');
    }

    if (!isObjectStorageConfigured()) {
      throw serviceUnavailable('Object storage is not configured');
    }

    // Streamed through Chronos rather than redirecting to a presigned URL: the
    // kiosk only ever has to reach the API, and the object store need not be
    // exposed to the boxes. The kiosk appends `?v=<imageVersion>` to the URL,
    // which is what makes a replacement visible despite the long max-age.
    context.resHeaders?.set('Cache-Control', 'public, max-age=86400');

    return new File(
      [await getObjectFile(item.imageKey).arrayBuffer()],
      item.imageKey.split('/').pop() ?? id,
      { type: item.imageContentType }
    );
  }
);
