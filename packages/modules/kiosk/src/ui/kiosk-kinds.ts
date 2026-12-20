import type { ComponentType } from 'react';

import { tvKioskKindUiDefinition } from './kiosk-kind-tv';
export type KioskKindParseResult =
  { data: unknown; success: true } | { success: false };

/**
 * One kind's admin editor contribution. The kiosk module owns the registry
 * and the base dialog; feature modules (navigator) register their own fields
 * and config parser through the app composition, so kiosk never imports them.
 */
export type KioskKindUiDefinition = {
  ConfigFields: ComponentType<{
    config: unknown;
    onChange: (config: unknown) => void;
  }>;
  emptyConfig: unknown;
  kind: string;
  labelKey: string;
  /** Owning module; kinds without one are always available. */
  moduleId?: string;
  parseConfig: (config: unknown) => KioskKindParseResult;
};

export type KioskModuleState = { enabled: boolean; id: string };

/**
 * Whether a kind's owning module is enabled. Until module state loads (or if
 * it is unavailable) kinds stay available, matching module-owned navigation.
 */
export const isKioskKindAvailable = (
  definition: Pick<KioskKindUiDefinition, 'moduleId'>,
  states: readonly KioskModuleState[] | undefined
): boolean =>
  !definition.moduleId ||
  !states ||
  states.some((state) => state.id === definition.moduleId && state.enabled);

const definitions = new Map<string, KioskKindUiDefinition>();

export const registerKioskKindUi = (
  definition: KioskKindUiDefinition
): void => {
  definitions.set(definition.kind, definition);
};

export const getKioskKindUi = (
  kind: string
): KioskKindUiDefinition | undefined => definitions.get(kind);

export const listKioskKindUi = (): KioskKindUiDefinition[] => [
  ...definitions.values(),
];

/** The TV kind ships with the kiosk module itself. */
export const ensureBuiltInKioskKinds = (): void => {
  if (!definitions.has('tv')) {
    registerKioskKindUi(tvKioskKindUiDefinition);
  }
};
