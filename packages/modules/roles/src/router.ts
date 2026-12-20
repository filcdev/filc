import { recordActivity } from '@filcdev/kernel/audit';
import { rbac } from '@filcdev/kernel/authorization';
import type { ChronosContext } from '@filcdev/kernel/context';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { isUniqueViolation } from '@filcdev/kernel/database/postgres';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { badRequest, conflict, notFound } from '@filcdev/kernel/http';
import { implement } from '@orpc/server';

import { rolesContract } from './contract';

const base = implement(rolesContract).$context<ChronosContext>();

export const listPermissions = base.permissions
  .use(requireAuthorization(permissions.rolesRead))
  .handler(() => {
    const allPermissions = rbac.getAllPermissions();

    return { items: allPermissions, total: allPermissions.length };
  });

export const listRoles = base.list
  .use(requireAuthorization(permissions.rolesRead))
  .handler(() => {
    const allRoles = rbac.getAllRoles();

    const roles = Object.entries(allRoles).map(([name, def]) => ({
      can: def.can,
      name,
    }));

    return { items: roles, total: roles.length };
  });

export const createRole = base.create
  .use(requireAuthorization(permissions.rolesManage))
  .handler(async ({ context, input }) => {
    const { name, permissions: rolePermissions } = input;

    const existingRoles = rbac.getAllRoles();
    if (name in existingRoles) {
      throw conflict(`Role "${name}" already exists`);
    }

    try {
      await rbac.createRole(name, rolePermissions);
    } catch (error) {
      // Postgres unique-violation from a concurrent create. Bun puts the
      // SQLSTATE on `errno` — its `code` is its own string, so comparing that
      // to a SQLSTATE never matched and the race answered 500.
      if (isUniqueViolation(error)) {
        throw conflict(`Role "${name}" already exists`);
      }
      throw error;
    }

    await recordActivity(context, {
      action: 'create',
      entityId: name,
      entityType: 'role',
      metadata: { can: rolePermissions },
    });

    return { can: rolePermissions, name };
  });

export const updateRole = base.update
  .use(requireAuthorization(permissions.rolesManage))
  .handler(async ({ context, input }) => {
    const { name: roleName, permissions: rolePermissions } = input;
    if (!roleName) {
      throw badRequest('Role name is required');
    }

    const existingRoles = rbac.getAllRoles();
    if (!(roleName in existingRoles)) {
      throw notFound(`Role "${roleName}" not found`);
    }

    const before = existingRoles[roleName]?.can ?? [];
    const changed =
      JSON.stringify([...before].sort()) !==
      JSON.stringify([...rolePermissions].sort());

    await rbac.setPermissions(roleName, rolePermissions);

    if (changed) {
      await recordActivity(context, {
        action: 'update',
        entityId: roleName,
        entityType: 'role',
        metadata: { after: { can: rolePermissions }, before: { can: before } },
      });
    }

    return { can: rolePermissions, name: roleName };
  });

export const deleteRole = base.delete
  .use(requireAuthorization(permissions.rolesManage))
  .handler(async ({ context, input }) => {
    const { name: roleName } = input;

    const existingRoles = rbac.getAllRoles();
    if (!(roleName in existingRoles)) {
      throw notFound(`Role "${roleName}" not found`);
    }

    await rbac.deleteRole(roleName);

    await recordActivity(context, {
      action: 'delete',
      entityId: roleName,
      entityType: 'role',
    });

    return { ok: true as const };
  });

export const rolesRouter = {
  create: createRole,
  delete: deleteRole,
  list: listRoles,
  permissions: listPermissions,
  update: updateRole,
};
