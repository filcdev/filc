import { PermissionGuard } from '@filcdev/iris-runtime/components/permission-guard';
import { QueryBoundary } from '@filcdev/iris-runtime/components/query-boundary';
import { StatCard } from '@filcdev/iris-runtime/components/stat-card';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Button } from '@filcdev/ui/components/button';
import { Input } from '@filcdev/ui/components/input';
import { useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import { CalendarClock, CircleCheck, KeyRound, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { AdminApiKeysTable } from './api-keys-table';
import { ADMIN_API_KEYS_PAGE_SIZE, useAdminApiKeys } from './hooks';

/** Keys expiring within this window count as "expiring soon". */
const EXPIRING_SOON_DAYS = 30;

type AdminApiKeysSearch = { ownerId?: string; page: number; search: string };

type SearchNavigate = (options: {
  search: (prev: AdminApiKeysSearch) => AdminApiKeysSearch;
  to: string;
}) => Promise<void> | void;

function parseSearch(value: unknown) {
  const raw = (value ?? {}) as {
    ownerId?: unknown;
    page?: unknown;
    search?: unknown;
  };
  return {
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : undefined,
    page: typeof raw.page === 'number' ? raw.page : 1,
    search: typeof raw.search === 'string' ? raw.search : '',
  };
}

export function AdminApiKeysPage() {
  return (
    <PermissionGuard permission={permissions.usersManage}>
      <AdminApiKeysContent />
    </PermissionGuard>
  );
}

function AdminApiKeysContent() {
  const { t } = useTranslation();
  const rawSearch: unknown = useSearch({ strict: false });
  const { page, ownerId, search } = parseSearch(rawSearch);
  const location = useLocation();
  const navigate = useNavigate() as unknown as SearchNavigate;
  const [inputValue, setInputValue] = useState(search);

  useEffect(() => {
    setInputValue(search);
  }, [search]);

  useEffect(() => {
    if (inputValue === search) {
      return;
    }
    const timer = setTimeout(() => {
      void navigate({
        search: (prev) => ({ ...prev, page: 1, search: inputValue }),
        to: location.pathname,
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [inputValue, search, navigate, location.pathname]);

  const apiKeysQuery = useAdminApiKeys({
    limit: ADMIN_API_KEYS_PAGE_SIZE,
    offset: (page - 1) * ADMIN_API_KEYS_PAGE_SIZE,
    ownerId,
    search,
  });

  const total = apiKeysQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_API_KEYS_PAGE_SIZE));

  // The cards describe the loaded page; `total` is the only whole-set count the
  // endpoint returns.
  const stats = useMemo(() => {
    const rows = apiKeysQuery.data?.items ?? [];
    const soonThreshold = Date.now() + EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000;
    return {
      enabled: rows.filter((apiKey) => apiKey.enabled).length,
      expiringSoon: rows.filter((apiKey) => {
        if (apiKey.expiresAt === null || apiKey.expiresAt === undefined) {
          return false;
        }
        const expiresAt = new Date(apiKey.expiresAt).getTime();
        return (
          !Number.isNaN(expiresAt) &&
          expiresAt > Date.now() &&
          expiresAt <= soonThreshold
        );
      }).length,
    };
  }, [apiKeysQuery.data]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {t('adminApiKeys.title')}
        </h1>
        <p className="text-muted-foreground">{t('adminApiKeys.description')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Input
          className="max-w-sm"
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={t('adminApiKeys.searchPlaceholder')}
          type="text"
          value={inputValue}
        />
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => apiKeysQuery.refetch()} variant="outline">
            <RefreshCw className="h-4 w-4" />
            {t('adminApiKeys.refresh')}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          icon={<KeyRound className="text-primary" />}
          label={t('adminApiKeys.totalKeys')}
          value={total}
        />
        <StatCard
          icon={<CircleCheck className="text-primary" />}
          label={t('adminApiKeys.enabledOnPage')}
          value={stats.enabled}
        />
        <StatCard
          icon={<CalendarClock className="text-primary" />}
          label={t('adminApiKeys.expiringSoonOnPage')}
          value={stats.expiringSoon}
        />
      </div>

      <QueryBoundary data={apiKeysQuery.data} query={apiKeysQuery}>
        {(data) => (
          <div className="space-y-4">
            <AdminApiKeysTable apiKeys={data.items} ownerId={ownerId} />
            <div className="flex items-center justify-between">
              <div className="text-muted-foreground text-sm">
                {t('adminApiKeys.currentPage')} {page} / {totalPages}
              </div>
              <div className="space-x-2">
                <Button
                  disabled={page <= 1}
                  onClick={() =>
                    void navigate({
                      search: (prev) => ({ ...prev, page: page - 1 }),
                      to: location.pathname,
                    })
                  }
                  size="sm"
                  variant="outline"
                >
                  {t('common.previous')}
                </Button>
                <Button
                  disabled={page >= totalPages}
                  onClick={() =>
                    void navigate({
                      search: (prev) => ({ ...prev, page: page + 1 }),
                      to: location.pathname,
                    })
                  }
                  size="sm"
                  variant="outline"
                >
                  {t('common.next')}
                </Button>
              </div>
            </div>
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}
