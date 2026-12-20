import { badRequest, moduleDisabled } from '@filcdev/kernel/http';
import { isModuleEnabledFresh } from '@filcdev/kernel/module';
import type { JSONType, ZodType } from 'zod';

import { tvKioskConfigSchema } from './schemas';

/**
 * One kiosk kind registered at runtime. The kiosk module owns the table,
 * heartbeat and protocol; the owning feature supplies its config schema and
 * (when optional) the module id that gates its availability. This extension
 * point is what lets navigator depend on kiosk without kiosk importing it.
 */
export type KioskKindDefinition = {
  kind: string;
  moduleId?: string;
  schema: ZodType;
};

const definitions = new Map<string, KioskKindDefinition>();

/** Register (or replace) a kiosk kind definition. */
export const registerKioskKind = (definition: KioskKindDefinition): void => {
  definitions.set(definition.kind, definition);
};

const definitionFor = (kind: string): KioskKindDefinition => {
  const definition = definitions.get(kind);
  if (!definition) {
    throw badRequest(`Unsupported kiosk kind: ${kind}`);
  }
  return definition;
};

/** Reject a kiosk kind whose owning module is disabled (or unknown). */
export const assertKioskKindAvailable = async (kind: string): Promise<void> => {
  const definition = definitionFor(kind);
  if (
    definition.moduleId &&
    !(await isModuleEnabledFresh(definition.moduleId))
  ) {
    throw moduleDisabled(definition.moduleId);
  }
};

/** Validate a config blob against the registered schema for its kind. */
export const parseKioskConfig = async (
  kind: string,
  config: unknown
): Promise<JSONType> => {
  await assertKioskKindAvailable(kind);
  const definition = definitionFor(kind);
  const result = definition.schema.safeParse(config ?? {});

  if (!result.success) {
    throw badRequest(`Invalid ${kind} kiosk config`, result.error);
  }

  return result.data as JSONType;
};

/** The TV kind ships with the kiosk module itself. */
registerKioskKind({ kind: 'tv', schema: tvKioskConfigSchema });
