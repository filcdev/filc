import type { ChronosContext } from '@filcdev/kernel/context';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { db } from '@filcdev/kernel/db';
import {
  requireAuthentication,
  requireAuthorization,
} from '@filcdev/kernel/guards';
import { notFound } from '@filcdev/kernel/http';
import { implement, ORPCError } from '@orpc/server';
import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  lte,
  or,
  type SQL,
} from 'drizzle-orm';

import { bugReportContract } from './contract';
import { bugReport } from './server/schema';

const base = implement(bugReportContract).$context<ChronosContext>();

export const createBugReport = base.create
  .use(requireAuthentication)
  .handler(async ({ context, input }) => {
    const { description, metadata, page, subject } = input;
    const user = context.user;

    const [inserted] = await db
      .insert(bugReport)
      .values({
        description,
        metadata,
        page,
        reporterEmail: user?.email ?? null,
        reporterId: user?.id ?? null,
        subject,
      })
      .returning({ id: bugReport.id });

    if (!inserted) {
      throw new ORPCError('INTERNAL', {
        message: 'Failed to store bug report',
      });
    }

    return { id: inserted.id };
  });

export const listBugReports = base.list
  .use(requireAuthorization(permissions.bugReportsRead))
  .handler(async ({ input }) => {
    const { dateFrom, dateTo, limit, page, search, status } = input;

    const conditions: (SQL | undefined)[] = [];

    if (status) {
      conditions.push(eq(bugReport.status, status));
    }
    if (dateFrom) {
      conditions.push(gte(bugReport.createdAt, new Date(dateFrom)));
    }
    if (dateTo) {
      conditions.push(lte(bugReport.createdAt, new Date(dateTo)));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(bugReport.subject, pattern),
          ilike(bugReport.description, pattern),
          ilike(bugReport.reporterEmail, pattern)
        )
      );
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (page - 1) * limit;

    const [reports, totalResult] = await Promise.all([
      db
        .select()
        .from(bugReport)
        .where(where)
        .orderBy(desc(bugReport.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(bugReport).where(where),
    ]);

    return { items: reports, total: totalResult[0]?.count ?? 0 };
  });

export const updateBugReportStatus = base.updateStatus
  .use(requireAuthorization(permissions.bugReportsWrite))
  .handler(async ({ input }) => {
    const { id, status } = input;

    const [existing] = await db
      .select()
      .from(bugReport)
      .where(eq(bugReport.id, id));

    if (!existing) {
      throw notFound('Bug report not found');
    }

    const [updated] = await db
      .update(bugReport)
      .set({ status })
      .where(eq(bugReport.id, id))
      .returning();

    if (!updated) {
      throw notFound('Bug report not found');
    }

    return updated;
  });

export const deleteBugReport = base.delete
  .use(requireAuthorization(permissions.bugReportsWrite))
  .handler(async ({ input }) => {
    const { id } = input;

    const [deleted] = await db
      .delete(bugReport)
      .where(eq(bugReport.id, id))
      .returning({ id: bugReport.id });

    if (!deleted) {
      throw notFound('Bug report not found');
    }

    return { id: deleted.id };
  });

export const bugReportRouter = {
  create: createBugReport,
  delete: deleteBugReport,
  list: listBugReports,
  updateStatus: updateBugReportStatus,
};
