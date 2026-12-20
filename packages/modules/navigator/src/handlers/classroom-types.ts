import { permissions } from '@filcdev/kernel/contracts/permissions';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { conflict, notFound } from '@filcdev/kernel/http';
import { classroomType as classroomTypeTable } from '@filcdev/module-school/public';
import { ORPCError } from '@orpc/server';
import { asc, eq } from 'drizzle-orm';

import { navigatorBase } from '../base';
import { isReferencedRowError } from '../utils/errors';

export const listClassroomTypesRoute =
  navigatorBase.classroomTypes.list.handler(async () => {
    const classroomTypes = await db
      .select()
      .from(classroomTypeTable)
      .orderBy(asc(classroomTypeTable.name));

    return { items: classroomTypes, total: classroomTypes.length };
  });

export const createClassroomTypeRoute = navigatorBase.classroomTypes.create
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const [classroomType] = await db
      .insert(classroomTypeTable)
      .values({ id: crypto.randomUUID(), ...input })
      .returning();

    if (!classroomType) {
      throw new ORPCError('INTERNAL', {
        message: 'Failed to create classroom type',
      });
    }

    return classroomType;
  });

export const updateClassroomTypeRoute = navigatorBase.classroomTypes.update
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const { id, ...payload } = input;

    // An empty patch is a legal (if pointless) request, and Drizzle refuses to
    // build an `update … set` with no values.
    const [classroomType] =
      Object.keys(payload).length > 0
        ? await db
            .update(classroomTypeTable)
            .set(payload)
            .where(eq(classroomTypeTable.id, id))
            .returning()
        : await db
            .select()
            .from(classroomTypeTable)
            .where(eq(classroomTypeTable.id, id));

    if (!classroomType) {
      throw notFound('Classroom type not found');
    }

    return classroomType;
  });

export const deleteClassroomTypeRoute = navigatorBase.classroomTypes.delete
  .use(requireAuthorization(permissions.navigatorManage))
  .handler(async ({ input }) => {
    const { id } = input;

    try {
      const [classroomType] = await db
        .delete(classroomTypeTable)
        .where(eq(classroomTypeTable.id, id))
        .returning();

      if (!classroomType) {
        throw notFound('Classroom type not found');
      }

      return { id };
    } catch (error) {
      // `classroom.type_id` restricts the delete, so the FK error is what says
      // a classroom still uses this type.
      if (isReferencedRowError(error)) {
        throw conflict(
          'Classrooms still use this type; reassign them first',
          error
        );
      }
      throw error;
    }
  });
