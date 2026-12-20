import { QueryBoundary } from '@filcdev/iris-runtime/components/query-boundary';
import { StatCard } from '@filcdev/iris-runtime/components/stat-card';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { Button } from '@filcdev/ui/components/button';
import { Input } from '@filcdev/ui/components/input';
import { RefreshCw, Shield, ShieldCheck, ShieldOff } from 'lucide-react';
import { useState } from 'react';

import { useRoles } from './hooks';
import { RoleDialog } from './role-dialog';
import { RolesTable } from './roles-table';

export function AdminRolesPage() {
  const { t } = useTranslation();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [search, setSearch] = useState('');

  const rolesQuery = useRoles();

  const allRoles = rolesQuery.data?.items ?? [];

  const term = search.trim().toLowerCase();
  const filteredRoles = term
    ? allRoles.filter((role) => role.name.toLowerCase().includes(term))
    : allRoles;

  const stats = {
    emptyRoles: allRoles.filter((r) => r.can.length === 0).length,
    totalPermissions: allRoles.reduce((sum, r) => sum + r.can.length, 0),
    totalRoles: allRoles.length,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {t('roles.title')}
        </h1>
        <p className="text-muted-foreground">{t('roles.description')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Input
          className="max-w-sm"
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('roles.searchPlaceholder')}
          value={search}
        />
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => rolesQuery.refetch()} variant="outline">
            <RefreshCw className="h-4 w-4" />
            {t('roles.refresh')}
          </Button>
          <Button onClick={() => setIsCreateDialogOpen(true)}>
            {t('roles.createRole')}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          icon={<Shield className="text-primary" />}
          label={t('roles.totalRoles')}
          value={stats.totalRoles}
        />
        <StatCard
          icon={<ShieldCheck className="text-primary" />}
          label={t('roles.totalPermissions')}
          value={stats.totalPermissions}
        />
        <StatCard
          icon={<ShieldOff className="text-primary" />}
          label={t('roles.emptyRoles')}
          value={stats.emptyRoles}
        />
      </div>

      <QueryBoundary data={rolesQuery.data} query={rolesQuery}>
        {() => <RolesTable roles={filteredRoles} />}
      </QueryBoundary>

      <RoleDialog
        editingRole={null}
        key={isCreateDialogOpen ? 'open:new' : 'closed:new'}
        onOpenChange={setIsCreateDialogOpen}
        open={isCreateDialogOpen}
      />
    </div>
  );
}
