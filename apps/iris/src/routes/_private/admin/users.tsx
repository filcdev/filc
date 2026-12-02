import { Button } from '@filcdev/ui/components/button';
import { Input } from '@filcdev/ui/components/input';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { BookOpen, RefreshCw, UserCheck, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { StatCard } from '@/components/admin/stat-card';
import { UsersTable } from '@/components/admin/users-table';
import { QueryBoundary } from '@/components/util/query-boundary';
import {
  useCohorts,
  useRoles,
  USERS_PAGE_SIZE,
  useUsers,
} from '@/hooks/admin-users';
import { orpc, prefetch } from '@/utils/orpc';

const searchSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  role: z.string().default(''),
  search: z.string().default(''),
});

export const Route = createFileRoute('/_private/admin/users')({
  component: AdminUsersPage,
  // The params come off the location rather than `loaderDeps`; either is valid
  // now that `validateSearch` comes first (see the route-property order note
  // in AGENTS.md), and this predates that change.
  validateSearch: searchSchema,
  loader: ({ context, location }) => {
    const params = new URLSearchParams(location.searchStr);
    const page = Number(params.get('page')) || 1;
    return Promise.all([
      prefetch(
        context.queryClient,
        orpc.users.list.queryOptions({
          input: {
            limit: USERS_PAGE_SIZE,
            offset: (page - 1) * USERS_PAGE_SIZE,
            role: params.get('role') || undefined,
            search: params.get('search') ?? '',
          },
        })
      ),
      prefetch(context.queryClient, orpc.cohort.cohort.queryOptions()),
    ]);
  },
});

function AdminUsersPage() {
  const { t } = useTranslation();
  const { page, role, search } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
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
      navigate({
        search: (prev) => ({ ...prev, page: 1, search: inputValue }),
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [inputValue, search, navigate]);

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
            navigate({
              search: (prev) => ({ ...prev, page: 1, role: value ?? '' }),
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
              navigate({ search: (prev) => ({ ...prev, page: newPage }) })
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
