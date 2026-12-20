import { recordActivity } from '@filcdev/kernel/audit';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { user } from '@filcdev/kernel/database/schema/authentication';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { badRequest, notFound } from '@filcdev/kernel/http';
import { diffActivity } from '@filcdev/kernel/values';
import {
  cancelPendingNotification,
  dispatchPendingNotification,
} from '@filcdev/module-notifications/public';
import { ORPCError } from '@orpc/server';
import { and, count, eq, sql } from 'drizzle-orm';

import { newsBase } from '../base';
import type { BlogUpdateInput } from '../schemas';
import { blogPost } from '../server/schema';
import { ensureUniqueSlug, generateSlug } from '../utils/schemas';

const authorSelect = {
  id: user.id,
  image: user.image,
  name: user.name,
};

const checkSlugExists = async (slug: string, excludeId?: string) => {
  const conditions = [eq(blogPost.slug, slug)];
  if (excludeId) {
    conditions.push(sql`${blogPost.id} != ${excludeId}`);
  }
  const [existing] = await db
    .select({ id: blogPost.id })
    .from(blogPost)
    .where(and(...conditions));
  return !!existing;
};

export const listPublishedBlogs = newsBase.blogs.list.handler(
  async ({ input }) => {
    const { limit, offset } = input;

    const where = eq(blogPost.status, 'published');

    const [items, totalResult] = await Promise.all([
      db
        .select({
          author: authorSelect,
          authorId: blogPost.authorId,
          content: blogPost.content,
          createdAt: blogPost.createdAt,
          id: blogPost.id,
          publishedAt: blogPost.publishedAt,
          slug: blogPost.slug,
          status: blogPost.status,
          title: blogPost.title,
          updatedAt: blogPost.updatedAt,
        })
        .from(blogPost)
        .leftJoin(user, eq(blogPost.authorId, user.id))
        .where(where)
        .orderBy(sql`${blogPost.publishedAt} DESC NULLS LAST`)
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(blogPost).where(where),
    ]);

    return { items, total: totalResult[0]?.count ?? 0 };
  }
);

export const getBlogBySlug = newsBase.blogs.get.handler(async ({ input }) => {
  const { slug } = input;

  const [item] = await db
    .select({
      author: authorSelect,
      authorId: blogPost.authorId,
      content: blogPost.content,
      createdAt: blogPost.createdAt,
      id: blogPost.id,
      publishedAt: blogPost.publishedAt,
      slug: blogPost.slug,
      status: blogPost.status,
      title: blogPost.title,
      updatedAt: blogPost.updatedAt,
    })
    .from(blogPost)
    .leftJoin(user, eq(blogPost.authorId, user.id))
    .where(and(eq(blogPost.slug, slug), eq(blogPost.status, 'published')));

  if (!item) {
    throw notFound('Blog post not found');
  }

  return item;
});

export const listDrafts = newsBase.blogs.drafts
  .use(requireAuthorization(permissions.newsBlogsManage))
  .handler(async ({ input }) => {
    const { limit, offset } = input;

    const [items, totalResult] = await Promise.all([
      db
        .select({
          author: authorSelect,
          authorId: blogPost.authorId,
          content: blogPost.content,
          createdAt: blogPost.createdAt,
          id: blogPost.id,
          publishedAt: blogPost.publishedAt,
          slug: blogPost.slug,
          status: blogPost.status,
          title: blogPost.title,
          updatedAt: blogPost.updatedAt,
        })
        .from(blogPost)
        .leftJoin(user, eq(blogPost.authorId, user.id))
        .orderBy(sql`${blogPost.publishedAt} DESC NULLS LAST`)
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(blogPost),
    ]);

    return { items, total: totalResult[0]?.count ?? 0 };
  });

export const getBlogById = newsBase.blogs.getById
  .use(requireAuthorization(permissions.newsBlogsManage))
  .handler(async ({ input }) => {
    const { id } = input;

    const [item] = await db
      .select({
        author: authorSelect,
        authorId: blogPost.authorId,
        content: blogPost.content,
        createdAt: blogPost.createdAt,
        id: blogPost.id,
        publishedAt: blogPost.publishedAt,
        slug: blogPost.slug,
        status: blogPost.status,
        title: blogPost.title,
        updatedAt: blogPost.updatedAt,
      })
      .from(blogPost)
      .leftJoin(user, eq(blogPost.authorId, user.id))
      .where(eq(blogPost.id, id));

    if (!item) {
      throw notFound('Blog post not found');
    }

    return item;
  });

export const createBlog = newsBase.blogs.create
  .use(requireAuthorization(permissions.newsBlogsManage))
  .handler(async ({ context, input }) => {
    const body = input;
    const authorId = context.session.userId;

    const baseSlug = body.slug ?? generateSlug(body.title);
    const slug = await ensureUniqueSlug(baseSlug, (s) => checkSlugExists(s));

    const publishedAt = body.status === 'published' ? new Date() : null;

    const [row] = await db
      .insert(blogPost)
      .values({
        authorId,
        content: body.content,
        publishedAt,
        slug,
        status: body.status,
        title: body.title,
      })
      .returning();

    if (!row) {
      throw new ORPCError('INTERNAL', {
        message: 'Failed to create blog post',
      });
    }

    await recordActivity(context, {
      action: 'create',
      entityId: row.id,
      entityType: 'blog',
      metadata: { slug: row.slug, status: row.status, title: row.title },
    });

    return row;
  });

export const updateBlog = newsBase.blogs.update
  .use(requireAuthorization(permissions.newsBlogsManage))
  .handler(async ({ context, input }) => {
    const { id } = input;
    const body: BlogUpdateInput = input;

    const [existing] = await db
      .select()
      .from(blogPost)
      .where(eq(blogPost.id, id));

    if (!existing) {
      throw notFound('Blog post not found');
    }

    const updateData: Record<string, unknown> = {};
    if (body.title !== undefined) {
      updateData.title = body.title;
    }
    if (body.content !== undefined) {
      updateData.content = body.content;
    }

    if (body.slug !== undefined) {
      const slug = await ensureUniqueSlug(body.slug, (s) =>
        checkSlugExists(s, id)
      );
      updateData.slug = slug;
    }

    const [updated] = await db
      .update(blogPost)
      .set(updateData)
      .where(eq(blogPost.id, id))
      .returning();

    if (!updated) {
      throw notFound('Blog post not found');
    }

    // Only the fields this PATCH touched, judged against the pre-update row.
    const diff = diffActivity(existing, body, ['content', 'slug', 'title']);
    if (diff) {
      // ensureUniqueSlug may suffix the requested slug; record what applied.
      if (diff.after.slug !== undefined && updated.slug) {
        diff.after.slug = updated.slug;
      }
      await recordActivity(context, {
        action: 'update',
        entityId: id,
        entityType: 'blog',
        metadata: diff,
      });
    }

    return updated;
  });

export const publishBlog = newsBase.blogs.publish
  .use(requireAuthorization(permissions.newsBlogsManage))
  .handler(async ({ context, input }) => {
    const { id } = input;

    const [existing] = await db
      .select()
      .from(blogPost)
      .where(eq(blogPost.id, id));

    if (!existing) {
      throw notFound('Blog post not found');
    }

    if (existing.status === 'published') {
      throw badRequest('Blog post is already published');
    }

    const [updated] = await db
      .update(blogPost)
      .set({ publishedAt: new Date(), status: 'published' })
      .where(eq(blogPost.id, id))
      .returning();

    if (!updated) {
      throw notFound('Blog post not found');
    }

    await recordActivity(context, {
      action: 'update',
      entityId: id,
      entityType: 'blog',
      metadata: {
        after: { status: 'published' },
        before: { status: existing.status },
      },
    });

    await dispatchPendingNotification(id, 'blog_post', {
      slug: existing.slug,
      title: existing.title,
    });

    return updated;
  });

export const unpublishBlog = newsBase.blogs.unpublish
  .use(requireAuthorization(permissions.newsBlogsManage))
  .handler(async ({ context, input }) => {
    const { id } = input;

    const [existing] = await db
      .select()
      .from(blogPost)
      .where(eq(blogPost.id, id));

    if (!existing) {
      throw notFound('Blog post not found');
    }

    if (existing.status === 'draft') {
      throw badRequest('Blog post is already a draft');
    }

    const [updated] = await db
      .update(blogPost)
      .set({ publishedAt: null, status: 'draft' })
      .where(eq(blogPost.id, id))
      .returning();

    if (!updated) {
      throw notFound('Blog post not found');
    }

    await recordActivity(context, {
      action: 'update',
      entityId: id,
      entityType: 'blog',
      metadata: {
        after: { status: 'draft' },
        before: { status: existing.status },
      },
    });

    cancelPendingNotification(id, 'blog_post');

    return updated;
  });

export const deleteBlog = newsBase.blogs.delete
  .use(requireAuthorization(permissions.newsBlogsManage))
  .handler(async ({ context, input }) => {
    const { id } = input;

    const [deleted] = await db
      .delete(blogPost)
      .where(eq(blogPost.id, id))
      .returning();

    if (!deleted) {
      throw notFound('Blog post not found');
    }

    await recordActivity(context, {
      action: 'delete',
      entityId: id,
      entityType: 'blog',
    });

    return { id };
  });
