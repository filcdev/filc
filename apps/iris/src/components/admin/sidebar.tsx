import { hasPermission } from '@filcdev/iris-runtime/permissions';
import { useSession } from '@filcdev/kernel/auth/client';
import { activityLogNavItem } from '@filcdev/module-activity-log/ui/nav';
import { apiKeysNavItem } from '@filcdev/module-api-keys/ui/nav';
import { bugReportNavItem } from '@filcdev/module-bug-report/ui/nav';
import { dashboardNavItem } from '@filcdev/module-dashboard/ui/nav';
import { doorlockAdminNav } from '@filcdev/module-doorlock/ui/nav';
import { kioskNavItem } from '@filcdev/module-kiosk/ui/nav';
import { useModuleNavFilter } from '@filcdev/module-modules/ui/hooks';
import { modulesNavItem } from '@filcdev/module-modules/ui/nav';
import { navigatorAdminNav } from '@filcdev/module-navigator/ui/nav';
import { newsAdminNav } from '@filcdev/module-news/ui/nav';
import { notificationsDevNavItem } from '@filcdev/module-notifications/ui/nav';
import { rolesNavItem } from '@filcdev/module-roles/ui/nav';
import { themeNavItem } from '@filcdev/module-theme/ui/nav';
import { timetableAdminNav } from '@filcdev/module-timetable/ui/nav';
import { usersNavItem } from '@filcdev/module-users/ui/nav';
import { wifiAdminNav } from '@filcdev/module-wifi/ui/nav';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@filcdev/ui/components/sidebar';
import { cn } from '@filcdev/ui/lib/utils';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronDown, GraduationCap, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

type MenuIcon = LucideIcon;

type MenuItem = {
  title: string;
  url: string;
  icon: MenuIcon;
  permission?: string;
  moduleId?: string;
};

type MenuCategory = {
  id: string;
  label: string;
  items: MenuItem[];
  moduleId?: string;
};

type ModuleNavSection = {
  id: string;
  labelKey: string;
  moduleId?: string;
  items: readonly {
    icon: MenuIcon;
    permission?: string;
    titleKey: string;
    url: string;
  }[];
};

/**
 * The sidebar menu tree. Module-owned entries declare their module and are
 * hidden while that module is disabled; the dev tools only appear in
 * development. It lives in a hook because the tree is data, not markup.
 */
function useAdminMenuCategories(): MenuCategory[] {
  const { t } = useTranslation();
  const isModuleVisible = useModuleNavFilter();

  return useMemo(() => {
    const section = (nav: ModuleNavSection): MenuCategory => ({
      id: nav.id,
      items: nav.items.map((item) => ({
        icon: item.icon,
        moduleId: nav.moduleId,
        permission: item.permission,
        title: t(item.titleKey),
        url: item.url,
      })),
      label: t(nav.labelKey),
      moduleId: nav.moduleId,
    });

    const categories: MenuCategory[] = [
      {
        id: 'overview',
        items: [
          {
            icon: dashboardNavItem.icon,
            moduleId: dashboardNavItem.moduleId,
            title: t(dashboardNavItem.titleKey),
            url: dashboardNavItem.url,
          },
        ],
        label: t('dashboard.overview'),
        moduleId: 'dashboard',
      },
      section(timetableAdminNav),
      section(newsAdminNav),
      section(doorlockAdminNav),
      {
        id: 'management',
        items: [
          {
            icon: usersNavItem.icon,
            moduleId: usersNavItem.moduleId,
            permission: usersNavItem.permission,
            title: t(usersNavItem.titleKey),
            url: usersNavItem.url,
          },
          {
            icon: rolesNavItem.icon,
            moduleId: rolesNavItem.moduleId,
            permission: rolesNavItem.permission,
            title: t(rolesNavItem.titleKey),
            url: rolesNavItem.url,
          },
          {
            icon: apiKeysNavItem.icon,
            moduleId: apiKeysNavItem.moduleId,
            permission: apiKeysNavItem.permission,
            title: t(apiKeysNavItem.titleKey),
            url: apiKeysNavItem.url,
          },
          {
            icon: bugReportNavItem.icon,
            moduleId: bugReportNavItem.moduleId,
            permission: bugReportNavItem.permission,
            title: t(bugReportNavItem.titleKey),
            url: bugReportNavItem.url,
          },
          {
            icon: activityLogNavItem.icon,
            moduleId: activityLogNavItem.moduleId,
            permission: activityLogNavItem.permission,
            title: t(activityLogNavItem.titleKey),
            url: activityLogNavItem.url,
          },
          {
            icon: modulesNavItem.icon,
            moduleId: modulesNavItem.moduleId,
            permission: modulesNavItem.permission,
            title: t(modulesNavItem.titleKey),
            url: modulesNavItem.url,
          },
        ],
        label: t('admin.management'),
      },
      {
        id: 'appearance',
        items: [
          {
            icon: themeNavItem.icon,
            moduleId: themeNavItem.moduleId,
            permission: themeNavItem.permission,
            title: t(themeNavItem.titleKey),
            url: themeNavItem.url,
          },
        ],
        label: t('admin.appearance'),
        moduleId: themeNavItem.moduleId,
      },
      section(navigatorAdminNav),
      {
        id: 'kiosks',
        items: [
          {
            icon: kioskNavItem.icon,
            moduleId: kioskNavItem.moduleId,
            permission: kioskNavItem.permission,
            title: t(kioskNavItem.titleKey),
            url: kioskNavItem.url,
          },
        ],
        label: t('admin.kiosks'),
        moduleId: kioskNavItem.moduleId,
      },
      section(wifiAdminNav),
      ...(import.meta.env.MODE === 'development'
        ? [
            {
              id: 'developer',
              items: [
                {
                  icon: notificationsDevNavItem.icon,
                  moduleId: notificationsDevNavItem.moduleId,
                  permission: notificationsDevNavItem.permission,
                  title: t(notificationsDevNavItem.titleKey),
                  url: notificationsDevNavItem.url,
                },
              ],
              label: t('admin.developer'),
              moduleId: notificationsDevNavItem.moduleId,
            },
          ]
        : []),
    ];

    return categories
      .filter((category) => isModuleVisible(category.moduleId))
      .map((category) => ({
        ...category,
        items: category.items.filter((item) => isModuleVisible(item.moduleId)),
      }))
      .filter((category) => category.items.length > 0);
  }, [t, isModuleVisible]);
}

const CLOSED_SECTIONS_KEY = 'filc.admin-sidebar.closed';

function readClosedSections(): Set<string> {
  if (typeof window === 'undefined') {
    return new Set();
  }
  try {
    const stored = window.localStorage.getItem(CLOSED_SECTIONS_KEY);
    if (!stored) {
      return new Set();
    }
    const parsed: unknown = JSON.parse(stored);
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : []
    );
  } catch {
    return new Set();
  }
}

export function AdminSidebar() {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();
  const userPermissions = session?.user?.permissions;
  const categories = useAdminMenuCategories();
  const [closedSections, setClosedSections] =
    useState<Set<string>>(readClosedSections);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    window.localStorage.setItem(
      CLOSED_SECTIONS_KEY,
      JSON.stringify([...closedSections])
    );
  }, [closedSections]);

  const toggleSection = (id: string) => {
    setClosedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleNavigate = (url: string) => {
    void navigate({ to: url });
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const visibleCategories = useMemo(
    () =>
      categories
        .map((category) => {
          const visibleItems = category.items.filter(
            (item) =>
              !item.permission ||
              hasPermission(item.permission, userPermissions)
          );
          return { ...category, items: visibleItems };
        })
        .filter((category) => category.items.length > 0),
    [categories, userPermissions]
  );

  return (
    <Sidebar>
      <SidebarHeader className="border-border border-b p-4">
        <Link className="flex items-center gap-3" to="/">
          <div className="bg-primary flex h-8 w-8 items-center justify-center rounded-lg">
            <GraduationCap className="text-primary-foreground h-5 w-5" />
          </div>
          <span className="text-foreground text-xl font-semibold">filc</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {visibleCategories.map((category) => {
          const isClosed = closedSections.has(category.id);
          const isOpen = !isClosed;
          const contentId = `admin-sidebar-${category.id}`;
          return (
            <SidebarGroup key={category.id}>
              <SidebarGroupLabel
                render={
                  <button
                    aria-controls={contentId}
                    aria-expanded={isOpen}
                    className="hover:bg-sidebar-accent/50 hover:text-sidebar-foreground w-full cursor-pointer justify-between text-left"
                    onClick={() => toggleSection(category.id)}
                    type="button"
                  >
                    <span>{category.label}</span>
                    <ChevronDown
                      className={cn(
                        'transition-transform duration-200',
                        isClosed && '-rotate-90'
                      )}
                    />
                  </button>
                }
              />
              <div
                className={cn(
                  'grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
                  isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                )}
              >
                <div
                  aria-hidden={!isOpen}
                  className="overflow-hidden"
                  inert={!isOpen}
                >
                  <SidebarGroupContent id={contentId}>
                    <SidebarMenu>
                      {category.items.map((item) => (
                        <SidebarMenuItem key={item.url}>
                          <SidebarMenuButton
                            className="flex items-center gap-2"
                            onClick={() => handleNavigate(item.url)}
                          >
                            <item.icon />
                            <span>{item.title}</span>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      ))}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </div>
              </div>
            </SidebarGroup>
          );
        })}
      </SidebarContent>
      <SidebarFooter className="border-border border-t p-4">
        <div className="text-muted-foreground text-sm">
          {session?.user?.name}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
