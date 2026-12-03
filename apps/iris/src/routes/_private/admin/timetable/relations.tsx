import { permissions } from '@filcdev/api/permissions';
import { useSession } from '@filcdev/auth/client';
import { CONSTRAINT_KINDS, type ConstraintKind } from '@filcdev/timetable';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@filcdev/ui/components/alert';
import { Button } from '@filcdev/ui/components/button';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { Skeleton } from '@filcdev/ui/components/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@filcdev/ui/components/tooltip';
import { createFileRoute } from '@tanstack/react-router';
import { Plus, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DeleteConfirmDialog } from '@/components/admin/delete-confirm-dialog';
import { ConstraintDialog } from '@/components/timetable/relations/dialog';
import { RelationsTable } from '@/components/timetable/relations/list';
import { PermissionGuard } from '@/components/util/permission-guard';
import {
  type ConstraintItem,
  type ConstraintScopeType,
  useConstraintReference,
  useConstraints,
  useDeleteConstraint,
  useUpdateConstraint,
} from '@/hooks/timetable-relations';
import { useHasPermission } from '@/hooks/use-has-permission';
import { orpc, prefetch } from '@/utils/orpc';

export const Route = createFileRoute('/_private/admin/timetable/relations')({
  validateSearch: (search: Record<string, unknown>) => ({
    // `id` targets one row; the list only filters by kind today.
    id: typeof search.id === 'string' ? search.id : undefined,
    kind: CONSTRAINT_KINDS.includes(search.kind as ConstraintKind)
      ? (search.kind as ConstraintKind)
      : undefined,
  }),
  component: () => (
    <PermissionGuard permission={permissions.timetableEdit}>
      <RelationsPage />
    </PermissionGuard>
  ),
  loader: ({ context }) =>
    prefetch(
      context.queryClient,
      orpc.timetable.constraints.list.queryOptions({ input: {} })
    ),
});

type EnabledFilter = 'all' | 'enabled' | 'disabled';

function RelationsPage() {
  const { t } = useTranslation();
  const search = Route.useSearch();
  const { data: session } = useSession();
  const canWrite = useHasPermission(
    permissions.timetableSettings,
    session?.user?.permissions
  );

  const [kind, setKind] = useState<ConstraintKind | 'all'>(
    search.kind ?? 'all'
  );
  const [scopeType, setScopeType] = useState<ConstraintScopeType | 'all'>(
    'all'
  );
  const [enabled, setEnabled] = useState<EnabledFilter>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ConstraintItem | null>(null);
  const [deleting, setDeleting] = useState<ConstraintItem | null>(null);

  const constraintsQuery = useConstraints({
    kind: kind === 'all' ? undefined : kind,
    scopeType: scopeType === 'all' ? undefined : scopeType,
  });
  const referenceQuery = useConstraintReference();
  const updateConstraint = useUpdateConstraint();
  const deleteConstraint = useDeleteConstraint({
    onSaved: () => setDeleting(null),
  });

  const rows = useMemo(() => {
    const items = constraintsQuery.data ?? [];
    if (enabled === 'all') {
      return items;
    }
    return items.filter((row) =>
      enabled === 'enabled' ? row.enabled : !row.enabled
    );
  }, [constraintsQuery.data, enabled]);

  const kindLabel = (value: ConstraintKind) =>
    t(`timetable.relations.kinds.${value}`);

  return (
    <div className="space-y-6">
      <div className="bg-card flex flex-col gap-4 rounded-lg border p-4 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">
            {t('timetable.relations.title')}
          </h1>
          <p className="text-muted-foreground max-w-xl text-sm">
            {t('timetable.relations.description')}
          </p>
        </div>

        <div className="flex flex-1 flex-wrap items-center gap-2 xl:justify-end">
          <Select
            items={[
              { label: t('timetable.relations.allKinds'), value: 'all' },
              ...CONSTRAINT_KINDS.map((value) => ({
                label: kindLabel(value),
                value,
              })),
            ]}
            onValueChange={(value) =>
              setKind((value ?? 'all') as ConstraintKind | 'all')
            }
            value={kind}
          >
            <SelectTrigger
              aria-label={t('timetable.relations.kind')}
              className="w-full sm:w-56"
            >
              <SelectValue />
            </SelectTrigger>
          </Select>

          <Select
            items={[
              { label: t('timetable.relations.allScopes'), value: 'all' },
              {
                label: t('timetable.relations.scopes.teacher'),
                value: 'teacher',
              },
              { label: t('timetable.relations.scopes.class'), value: 'class' },
              {
                label: t('timetable.relations.scopes.subject'),
                value: 'subject',
              },
              { label: t('timetable.relations.scopes.room'), value: 'room' },
              {
                label: t('timetable.relations.scopes.lesson'),
                value: 'lesson',
              },
              {
                label: t('timetable.relations.scopes.school'),
                value: 'school',
              },
            ]}
            onValueChange={(value) =>
              setScopeType((value ?? 'all') as ConstraintScopeType | 'all')
            }
            value={scopeType}
          >
            <SelectTrigger
              aria-label={t('timetable.relations.scope')}
              className="w-full sm:w-44"
            >
              <SelectValue />
            </SelectTrigger>
          </Select>

          <Select
            items={[
              { label: t('timetable.relations.allStates'), value: 'all' },
              { label: t('timetable.relations.enabled'), value: 'enabled' },
              { label: t('timetable.relations.disabled'), value: 'disabled' },
            ]}
            onValueChange={(value) =>
              setEnabled((value ?? 'all') as EnabledFilter)
            }
            value={enabled}
          >
            <SelectTrigger
              aria-label={t('timetable.relations.enabled')}
              className="w-full sm:w-40"
            >
              <SelectValue />
            </SelectTrigger>
          </Select>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label={t('timetable.relations.refresh')}
                  onClick={() => constraintsQuery.refetch()}
                  variant="outline"
                />
              }
            >
              <RefreshCw className="h-4 w-4" />
              <span className="hidden sm:inline">
                {t('timetable.relations.refresh')}
              </span>
            </TooltipTrigger>
            <TooltipContent>{t('timetable.relations.refresh')}</TooltipContent>
          </Tooltip>
          {canWrite && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label={t('timetable.relations.create')}
                    onClick={() => {
                      setEditing(null);
                      setDialogOpen(true);
                    }}
                  />
                }
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {t('timetable.relations.create')}
                </span>
              </TooltipTrigger>
              <TooltipContent>{t('timetable.relations.create')}</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      {constraintsQuery.isError && (
        <Alert variant="destructive">
          <AlertTitle>{t('timetable.relations.loadError')}</AlertTitle>
          <AlertDescription>
            {(constraintsQuery.error as Error)?.message ??
              t('timetable.relations.loadErrorMessage')}
          </AlertDescription>
        </Alert>
      )}

      {constraintsQuery.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <RelationsTable
          canWrite={canWrite}
          isDeleting={deleteConstraint.isPending}
          onCreate={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
          onDelete={setDeleting}
          onEdit={(row) => {
            setEditing(row);
            setDialogOpen(true);
          }}
          onToggle={(row, patch) =>
            // The update contract fills omitted fields with defaults, so send
            // the whole row and change only the toggled flag.
            updateConstraint.mutate({
              id: row.id,
              enabled: patch.enabled ?? row.enabled,
              kind: row.kind,
              note: row.note,
              params: row.params,
              scopeIds: row.scopeIds,
              scopeType: row.scopeType,
              strict: patch.strict ?? row.strict,
              weekDefinitionId: row.weekDefinitionId,
            })
          }
          reference={referenceQuery.data}
          rows={rows}
        />
      )}

      {canWrite && dialogOpen && (
        <ConstraintDialog
          item={editing}
          key={`${dialogOpen ? 'open' : 'closed'}:${editing?.id ?? 'new'}`}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              setEditing(null);
            }
          }}
          open={dialogOpen}
          reference={referenceQuery.data}
        />
      )}

      {canWrite && (
        <DeleteConfirmDialog
          description={t('timetable.relations.deleteDescription')}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            if (deleting) {
              deleteConstraint.mutate({ id: deleting.id });
            }
          }}
          onOpenChange={(open) => {
            if (!open) {
              setDeleting(null);
            }
          }}
          open={deleting !== null}
          pending={deleteConstraint.isPending}
          title={t('timetable.relations.deleteConfirm')}
        />
      )}
    </div>
  );
}
