import { Lazy } from '@filcdev/iris-runtime/components/lazy';
import { useSettingsDialog } from '@filcdev/iris-runtime/components/settings-dialog-store';
import { useHasPermission } from '@filcdev/iris-runtime/permissions';
import { authClient, useSession } from '@filcdev/kernel/auth/client';
import { useModuleNavFilter } from '@filcdev/module-modules/ui/hooks';
import { newsPublicNavItem } from '@filcdev/module-news/ui/nav';
import { NotificationBell } from '@filcdev/module-notifications/ui/notification-bell';
import { timetablePublicNavItems } from '@filcdev/module-timetable/ui/nav';
import { wifiSelfNavItem } from '@filcdev/module-wifi/ui/nav';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@filcdev/ui/components/avatar';
import { Button } from '@filcdev/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@filcdev/ui/components/dropdown-menu';
import { Spinner } from '@filcdev/ui/components/spinner';
import { cn } from '@filcdev/ui/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  Cog,
  DoorOpen,
  GraduationCap,
  LogIn,
  LogOut,
  Menu,
  UserCog,
  X,
} from 'lucide-react';
import type { ElementType, ReactNode } from 'react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ADMIN_UI_PERMISSIONS } from '@/utils/admin-ui-permissions';

// The bug report dialog is a click away and costs real weight (TanStack Form,
// the date picker, its calendar). It loads on first use instead of with every
// page that renders the navbar. The settings dialog is mounted once at the app
// root instead — several components open it, and only one instance may exist.
const loadBugReportDialog = () =>
  import('@filcdev/module-bug-report/ui/bug-report-dialog').then((m) => ({
    default: m.BugReportDialog,
  }));

type NavbarProps = {
  children?: ReactNode;
  showLinks?: boolean;
  showLogo?: boolean;
};

type NavItem = {
  to: string;
  icon: ElementType;
  labelKey: string;
  adminOnly?: boolean;
  moduleId?: string;
};

const NAV_ITEMS: NavItem[] = [
  ...timetablePublicNavItems.map((item) => ({
    icon: item.icon,
    labelKey: item.titleKey,
    moduleId: item.moduleId,
    to: item.url,
  })),
  {
    icon: newsPublicNavItem.icon,
    labelKey: newsPublicNavItem.titleKey,
    moduleId: newsPublicNavItem.moduleId,
    to: newsPublicNavItem.url,
  },
  {
    icon: wifiSelfNavItem.icon,
    labelKey: wifiSelfNavItem.titleKey,
    moduleId: wifiSelfNavItem.moduleId,
    to: wifiSelfNavItem.url,
  },
  {
    adminOnly: true,
    icon: UserCog,
    labelKey: 'adminDashboard',
    moduleId: 'dashboard',
    to: '/admin',
  },
];

export function Navbar({
  children,
  showLinks = true,
  showLogo = false,
}: NavbarProps) {
  const { data } = useSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileNavId = useId();

  const canSeeAdminUi = useHasPermission(
    ADMIN_UI_PERMISSIONS,
    data?.user?.permissions
  );
  const isModuleVisible = useModuleNavFilter(Boolean(data?.user));
  const navItems = NAV_ITEMS.filter((item) => isModuleVisible(item.moduleId));

  return (
    <>
      <nav className="border-border bg-background/95 supports-backdrop-filter:bg-background/60 border-b backdrop-blur">
        <div className="flex h-16 min-w-0 items-center px-6">
          <div className="flex min-w-0 items-center gap-3">
            {children}
            {data && showLinks && (
              <MobileMenuToggle
                controls={mobileNavId}
                onToggle={() => setMobileMenuOpen((prev) => !prev)}
                open={mobileMenuOpen}
              />
            )}
            {showLogo && (
              <>
                <div className="bg-primary flex h-8 w-8 items-center justify-center rounded-lg">
                  <GraduationCap className="text-primary-foreground h-5 w-5" />
                </div>
                <span className="text-foreground truncate text-xl font-semibold">
                  filc
                </span>
              </>
            )}
          </div>

          {data && showLinks && (
            <NavLinks
              items={navItems}
              userPermissions={data.user ? data.user.permissions : []}
            />
          )}

          <div className="ml-auto flex min-w-0 items-center gap-3">
            {data && <NotificationBell />}
            {data && <Lazy load={loadBugReportDialog} />}

            <NavbarAccount />
          </div>
        </div>
      </nav>
      {data && showLinks && (
        <MobileNav
          canSeeAdminUi={canSeeAdminUi}
          id={mobileNavId}
          items={navItems}
          onClose={() => setMobileMenuOpen(false)}
          open={mobileMenuOpen}
        />
      )}
    </>
  );
}

function NavLinks({
  items,
  userPermissions,
}: {
  items: NavItem[];
  userPermissions?: string[];
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const canSeeAdminUi = useHasPermission(ADMIN_UI_PERMISSIONS, userPermissions);

  return (
    <div className="ml-8 hidden items-center gap-6 md:flex">
      {items
        .filter((item) => !item.adminOnly || canSeeAdminUi)
        .map((item) => (
          <Button
            className="text-muted-foreground hover:text-foreground"
            key={item.to}
            onClick={() => navigate({ to: item.to as never })}
            size="sm"
            variant="ghost"
          >
            <item.icon />
            {t(item.labelKey)}
          </Button>
        ))}
    </div>
  );
}

/**
 * The mobile menu toggle. Rendered only for signed-in users with links.
 */
function MobileMenuToggle({
  controls,
  onToggle,
  open,
}: {
  controls: string;
  onToggle: () => void;
  open: boolean;
}) {
  const { t } = useTranslation();

  return (
    <Button
      aria-controls={controls}
      aria-expanded={open}
      aria-label={
        open ? t('navigation.mobileMenuClose') : t('navigation.mobileMenuOpen')
      }
      className="flex md:hidden"
      onClick={onToggle}
      size="icon"
      variant="ghost"
    >
      {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
    </Button>
  );
}

/**
 * The account area of the navbar: a placeholder while the session loads, the
 * sign-in button when signed out, else the avatar menu. Kept out of `Navbar`
 * so the three mutually exclusive states read on their own.
 */
function NavbarAccount() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { openSettings } = useSettingsDialog();
  const { data, isPending } = useSession();

  if (isPending) {
    return (
      <Button className="h-9 w-24" disabled size="sm" variant="outline">
        <Spinner />
      </Button>
    );
  }

  if (!data?.user) {
    return (
      <Button
        className="gap-2"
        onClick={() => navigate({ to: '/auth/login' })}
        size="sm"
        variant="default"
      >
        <LogIn className="h-4 w-4" /> {t('sign_in') || 'Sign in'}
      </Button>
    );
  }

  const displayName = data.user.name;
  const displayNickname = data.user.nickname || displayName;
  const initialsSource =
    data.user.nickname ||
    data.user.displayName ||
    data.user.name ||
    data.user.email ||
    'U';
  const initials = initialsSource
    .split(/\s+/)
    .filter(Boolean)
    .map((segment) => segment[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button className="relative h-9 w-9 rounded-full" variant="ghost">
            <Avatar className="h-9 w-9">
              <AvatarImage alt="Profile" src={data.user.image ?? undefined} />
              <AvatarFallback className="bg-primary text-primary-foreground">
                {initials}
              </AvatarFallback>
            </Avatar>
          </Button>
        }
      />
      <DropdownMenuContent className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <div className="flex flex-row gap-1">
                <p className="text-sm leading-none font-medium">
                  {displayNickname}
                </p>
                <p className="text-muted-foreground text-sm leading-none font-medium">
                  {displayName === displayNickname ? null : `(${displayName})`}
                </p>
              </div>
              <p className="text-muted-foreground text-xs leading-none">
                {data.user.email}
              </p>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate({ to: '/cards' as never })}>
          <DoorOpen />
          <span>{t('doorlock.manage-cards')}</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openSettings()}>
          <Cog />
          <span>{t('preferences.title')}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive"
          onClick={async () => {
            await authClient.signOut();
            // Clear cached user-specific data (e.g. group selections) so the
            // next account can't read it.
            queryClient.clear();
          }}
        >
          <LogOut />
          <span>{t('logout')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The collapsible mobile navigation for signed-in users; the grid-rows trick
 * animates it open and closed.
 */
function MobileNav({
  canSeeAdminUi,
  id,
  items,
  onClose,
  open,
}: {
  canSeeAdminUi: boolean;
  id: string;
  items: NavItem[];
  onClose: () => void;
  open: boolean;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        'border-border bg-background/95 grid border-b backdrop-blur transition-all duration-200 ease-in-out md:hidden',
        open ? 'grid-rows-[1fr] border-b' : 'grid-rows-[0fr] border-b-0'
      )}
      id={id}
    >
      <div className="overflow-hidden">
        {open && (
          <div className="flex flex-col gap-1 px-4 py-3">
            {items
              .filter((item) => !item.adminOnly || canSeeAdminUi)
              .map((item) => (
                <Button
                  className="justify-start gap-3"
                  key={item.to}
                  onClick={() => {
                    void navigate({ to: item.to as never });
                    onClose();
                  }}
                  variant="ghost"
                >
                  <item.icon className="h-5 w-5" />
                  {t(item.labelKey)}
                </Button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
