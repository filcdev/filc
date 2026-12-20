import { Blocks, type LucideIcon } from 'lucide-react';
import { createElement } from 'react';

/** A module's admin-card identity; names and descriptions live in its locale fragment. */
export type ModulePresentation = {
  icon: LucideIcon;
  nameKey: string;
  descriptionKey: string;
};

let presentations: Readonly<Record<string, ModulePresentation>> = {};

/**
 * Install the generated module presentations. The app calls this once from
 * its generated registry before rendering, so module UI can resolve any
 * module's icon without importing another module.
 */
export function configureModulePresentations(
  next: Readonly<Record<string, ModulePresentation>>
): void {
  presentations = next;
}

export const getModulePresentation = (
  id: string
): ModulePresentation | undefined => presentations[id];

export const getModuleIcon = (id: string): LucideIcon =>
  presentations[id]?.icon ?? Blocks;

export function ModuleIcon({
  className,
  id,
}: {
  className?: string;
  id: string;
}) {
  return createElement(getModuleIcon(id), { 'aria-hidden': true, className });
}
