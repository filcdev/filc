import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';

export type IrisNavItem = {
  icon: LucideIcon;
  moduleId: string;
  permission?: string;
  titleKey: string;
  url: string;
};

export type IrisAdminNavItem = IrisNavItem & {
  order: number;
};

export type IrisAdminNavSection = {
  devOnly?: boolean;
  id: string;
  items: readonly IrisAdminNavItem[];
  labelKey: string;
  moduleId?: string;
  order: number;
};

export type IrisNavbarItem = IrisNavItem & {
  order: number;
};

export type IrisNavbarAction = {
  id: string;
  load: () => Promise<{ default: ComponentType }>;
  order: number;
  signedInOnly?: boolean;
};

/** The navigation a module contributes to the Iris shell. */
export type IrisModuleNav = {
  adminSections?: readonly IrisAdminNavSection[];
  navbarActions?: readonly IrisNavbarAction[];
  navbarItems?: readonly IrisNavbarItem[];
};

export type IrisMergedModuleNav = {
  adminSections: IrisAdminNavSection[];
  navbarActions: IrisNavbarAction[];
  navbarItems: IrisNavbarItem[];
};

const byOrderThen = <T extends { order: number; id?: string; url?: string }>(
  first: T,
  second: T
): number =>
  first.order - second.order ||
  (first.id ?? first.url ?? '').localeCompare(second.id ?? second.url ?? '');

/**
 * Merge per-module nav contributions. Sections with the same id are shared
 * groups (for example `management`): their items are concatenated, then
 * sorted by each item's explicit order.
 */
export function mergeModuleNavs(
  navs: readonly IrisModuleNav[]
): IrisMergedModuleNav {
  const sections = new Map<
    string,
    {
      devOnly?: boolean;
      id: string;
      items: IrisAdminNavItem[];
      labelKey: string;
      moduleId?: string;
      order: number;
    }
  >();

  for (const nav of navs) {
    for (const section of nav.adminSections ?? []) {
      const existing = sections.get(section.id);
      if (existing) {
        existing.items.push(...section.items);
      } else {
        sections.set(section.id, {
          devOnly: section.devOnly,
          id: section.id,
          items: [...section.items],
          labelKey: section.labelKey,
          moduleId: section.moduleId,
          order: section.order,
        });
      }
    }
  }

  return {
    adminSections: [...sections.values()]
      .map((section) => ({
        ...section,
        items: section.items.slice().sort(byOrderThen),
      }))
      .sort(byOrderThen),
    navbarActions: navs
      .flatMap((nav) => nav.navbarActions ?? [])
      .slice()
      .sort(byOrderThen),
    navbarItems: navs
      .flatMap((nav) => nav.navbarItems ?? [])
      .slice()
      .sort(byOrderThen),
  };
}
