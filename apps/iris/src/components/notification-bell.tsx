import { useSession } from '@filcdev/auth/client';
import { Badge } from '@filcdev/ui/components/badge';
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
import { Bell, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NotificationHistoryDialog } from '@/components/notification-history-dialog';
import { NotificationViewerDialog } from '@/components/notification-viewer-dialog';
import {
  type NotificationItem,
  useMarkAllNotificationsRead,
  useRecentNotifications,
  useUnreadNotificationCount,
} from '@/hooks/notifications';
import { formatLocalizedDate } from '@/utils/date-locale';

export function NotificationBell() {
  const { i18n, t } = useTranslation();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedNotification, setSelectedNotification] =
    useState<NotificationItem | null>(null);
  const { data: session } = useSession();
  const userId = session?.session.userId;

  const { data: unreadData } = useUnreadNotificationCount(userId);

  const { data: recentData } = useRecentNotifications(userId);

  const markAllAsReadMutation = useMarkAllNotificationsRead();

  const unreadCount = unreadData?.count ?? 0;
  const recent = recentData ?? [];

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t('notifications.title')}
              className="text-muted-foreground hover:text-foreground relative"
              size="sm"
              variant="ghost"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <Badge className="bg-primary text-primary-foreground absolute -top-1 -right-1 h-5 min-w-5 rounded-full p-0 text-center text-xs">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Badge>
              )}
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <div className="flex items-center justify-between">
                <span>{t('notifications.title')}</span>
                {recent.length > 0 && (
                  <Button
                    className="-my-1 h-auto px-2 py-0.5 text-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      markAllAsReadMutation.mutate(undefined);
                    }}
                    size="sm"
                    variant="ghost"
                  >
                    <MailCheck className="mr-1 h-3 w-3" />
                    {t('notifications.history.markRead')}
                  </Button>
                )}
              </div>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          {recent.length === 0 ? (
            <div className="text-muted-foreground px-2 py-4 text-center text-sm">
              {t('notifications.bell.empty')}
            </div>
          ) : (
            recent.map((notif) => (
              <DropdownMenuItem
                className="cursor-pointer"
                key={notif.id}
                onClick={() => setSelectedNotification(notif)}
              >
                <div className="flex flex-col gap-0.5">
                  <span
                    className={notif.read ? 'text-sm' : 'text-sm font-medium'}
                  >
                    {notif.title}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {formatLocalizedDate(notif.createdAt, i18n.language, {
                      dateStyle: 'short',
                      timeZone: 'Europe/Budapest',
                    })}
                  </span>
                </div>
              </DropdownMenuItem>
            ))
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-muted-foreground cursor-pointer justify-center text-sm"
            onClick={() => setHistoryOpen(true)}
          >
            {t('notifications.bell.viewAll')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NotificationHistoryDialog
        onOpenChange={setHistoryOpen}
        open={historyOpen}
      />
      <NotificationViewerDialog
        notification={selectedNotification}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedNotification(null);
          }
        }}
        open={!!selectedNotification}
      />
    </>
  );
}
