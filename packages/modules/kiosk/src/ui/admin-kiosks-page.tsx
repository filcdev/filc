import {
  EntityTable,
  type EntityTableColumn,
} from '@filcdev/iris-runtime/components/entity-table';
import { PageHeader } from '@filcdev/iris-runtime/components/page-header';
import { PermissionGuard } from '@filcdev/iris-runtime/components/permission-guard';
import { QueryBoundary } from '@filcdev/iris-runtime/components/query-boundary';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Badge } from '@filcdev/ui/components/badge';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type KioskRow, useDeleteKiosk, useKiosks } from './hooks';
import { KioskDialog } from './kiosk-dialog';
import { ensureBuiltInKioskKinds, getKioskKindUi } from './kiosk-kinds';

dayjs.extend(relativeTime);
ensureBuiltInKioskKinds();

export function AdminKiosksPage() {
  return (
    <PermissionGuard permission={permissions.kiosksManage}>
      <KiosksPage />
    </PermissionGuard>
  );
}

function KiosksPage() {
  const { t } = useTranslation();
  const kiosks = useKiosks();
  const deleteKiosk = useDeleteKiosk();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingKiosk, setEditingKiosk] = useState<KioskRow | null>(null);

  const columns: EntityTableColumn<KioskRow>[] = [
    {
      header: t('kiosk.fields.name'),
      key: 'name',
      render: (kiosk) => kiosk.name,
    },
    {
      header: t('kiosk.fields.kind'),
      key: 'kind',
      render: (kiosk) => {
        const definition = getKioskKindUi(kiosk.kind);
        return (
          <Badge variant="outline">
            {definition ? t(definition.labelKey) : kiosk.kind}
          </Badge>
        );
      },
    },
    {
      className: 'font-mono text-xs',
      header: t('kiosk.fields.machineId'),
      key: 'machineId',
      render: (kiosk) => kiosk.machineId,
    },
    {
      header: t('kiosk.fields.lastSeen'),
      key: 'lastSeen',
      render: (kiosk) =>
        kiosk.lastSeenAt ? dayjs(kiosk.lastSeenAt).fromNow() : t('kiosk.never'),
    },
    {
      header: t('kiosk.fields.enabled'),
      key: 'enabled',
      render: (kiosk) => (kiosk.enabled ? t('common.yes') : t('common.no')),
    },
  ];

  const startCreate = () => {
    setEditingKiosk(null);
    setDialogOpen(true);
  };

  const startEdit = (kiosk: KioskRow) => {
    setEditingKiosk(kiosk);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        addLabel={t('kiosk.create')}
        description={t('kiosk.description')}
        onAdd={startCreate}
        onRefresh={() => kiosks.refetch()}
        title={t('kiosk.title')}
      />

      <QueryBoundary data={kiosks.data} query={kiosks}>
        {(rows) => (
          <EntityTable
            columns={columns}
            deleteConfirmDescription={(kiosk) =>
              t('kiosk.deleteConfirmDescription', { name: kiosk.name })
            }
            deleteConfirmTitle={t('kiosk.deleteConfirmTitle')}
            getRowId={(kiosk) => kiosk.id}
            getRowLabel={(kiosk) => kiosk.name}
            onDelete={(kiosk) => deleteKiosk.mutate({ id: kiosk.id })}
            onEdit={startEdit}
            rows={rows}
          />
        )}
      </QueryBoundary>

      <KioskDialog
        key={`${dialogOpen ? 'open' : 'closed'}:${editingKiosk?.id ?? 'new'}`}
        kiosk={editingKiosk}
        onOpenChange={setDialogOpen}
        open={dialogOpen}
      />
    </div>
  );
}
