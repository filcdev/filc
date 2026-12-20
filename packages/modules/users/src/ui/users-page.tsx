import { QueryBoundary } from '@filcdev/iris-runtime/components/query-boundary';
import { StatCard } from '@filcdev/iris-runtime/components/stat-card';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { Button } from '@filcdev/ui/components/button';
import { Input } from '@filcdev/ui/components/input';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import { BookOpen, RefreshCw, UserCheck, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { useCohorts, useRoles, USERS_PAGE_SIZE, useUsers } from './hooks';
import { UsersTable } from './users-table';

function parseSearch(value: unknown) {
  const raw = (value ?? {}) as {
    page?: unknown;
    role?: unknown;
    search?: unknown;
  };
  return {
    page: typeof raw.page === 'number' ? raw.page : 1,
    role: typeof raw.role === 'string' ? raw.role : '',
    search: typeof raw.search === 'string' ? raw.search : '',
  };
}

type UsersSearch = { page: number; role: string; search: string };

type SearchNavigate = (options: {
  search: (prev: UsersSearch) => UsersSearch;
  to: string;
}) => Promise<void> | void;

export function AdminUsersPage() {
  const { t } = useTranslation();
  const rawSearch: unknown = useSearch({ strict: false });
  const { page, role, search } = parseSearch(rawSearch);
  const location = useLocation();
  const navigate = useNavigate() as unknown as SearchNavigate;
  const [inputValue, setInputValue] = useState(search);
  const limit = USERS_PAGE_SIZE;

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

  const cohortsQuery = useCohorts();
  const rolesQuery = useRoles();

  const cohortMap = useMemo(
    () => new Map((cohortsQuery.data ?? []).map((c) => [c.id, c.name])),
    [cohortsQuery.data]
  );

  const usersQuery = useUsers(page, search, role);

  const total = usersQuery.data?.total ?? 0;
  const totalPages = Math.ceil(total / limit);

  const stats = useMemo(
    () => ({ currentPage: page, total, totalPages }),
    [page, total, totalPages]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {t('users.title')}
        </h1>
        <p className="text-muted-foreground">{t('users.description')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Input
          className="max-w-sm"
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={t('users.searchPlaceholder')}
          type="text"
          value={inputValue}
        />
        <Select
          items={[
            { label: t('users.allRoles'), value: '' },
            ...(rolesQuery.data?.items ?? []).map((availableRole) => ({
              label: availableRole.name,
              value: availableRole.name,
            })),
          ]}
          onValueChange={(value) =>
            void navigate({
              search: (prev) => ({ ...prev, page: 1, role: value ?? '' }),
              to: location.pathname,
            })
          }
          value={role}
        >
          <SelectTrigger className="min-w-44">
            <SelectValue placeholder={t('users.filterByRole')} />
          </SelectTrigger>
        </Select>
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => usersQuery.refetch()} variant="outline">
            <RefreshCw className="h-4 w-4" />
            {t('users.refresh')}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          icon={<Users className="text-primary" />}
          label={t('users.totalUsers')}
          value={stats.total}
        />
        <StatCard
          icon={<UserCheck className="text-primary" />}
          label={t('users.currentPage')}
          value={stats.currentPage}
        />
        <StatCard
          icon={<BookOpen className="text-primary" />}
          label={t('users.totalPages')}
          value={stats.totalPages}
        />
      </div>

      <QueryBoundary data={usersQuery.data} query={usersQuery}>
        {(data) => (
          <UsersTable
            cohortMap={cohortMap}
            limit={limit}
            onPageChange={(newPage) =>
              void navigate({
                search: (prev) => ({ ...prev, page: newPage }),
                to: location.pathname,
              })
            }
            page={page}
            total={data.total}
            users={data.items}
          />
        )}
      </QueryBoundary>
    </div>
  );
}
