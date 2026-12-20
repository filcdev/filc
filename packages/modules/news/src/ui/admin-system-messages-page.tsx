import { DeleteConfirmDialog } from '@filcdev/iris-runtime/components/delete-confirm-dialog';
import { PermissionGuard } from '@filcdev/iris-runtime/components/permission-guard';
import { QueryBoundary } from '@filcdev/iris-runtime/components/query-boundary';
import { SortIcon } from '@filcdev/iris-runtime/components/sort-icon';
import { TableToolbar } from '@filcdev/iris-runtime/components/table-toolbar';
import { formatLocalizedDate } from '@filcdev/iris-runtime/date-locale';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { useHasPermission } from '@filcdev/iris-runtime/permissions';
import { useSortable } from '@filcdev/iris-runtime/use-sortable';
import { useSession } from '@filcdev/kernel/auth/client';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Button } from '@filcdev/ui/components/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@filcdev/ui/components/table';
import { Pen, Trash } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import {
  type SystemMessageItem,
  useAdminSystemMessages,
  useCohorts,
  useDeleteSystemMessage,
} from './hooks';
import { NewsItemDialog } from './news-item-dialog';

export function AdminSystemMessagesPage() {
  return (
    <PermissionGuard permission={permissions.systemMessagesManage}>
      <SystemMessagesPage />
    </PermissionGuard>
  );
}

function SystemMessagesPage() {
  const { i18n, t } = useTranslation();
  const { data: session } = useSession();
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<SystemMessageItem | null>(
    null
  );
  const itemToDelete = useRef<SystemMessageItem | null>(null);

  const hasManagePermission = useHasPermission(
    permissions.systemMessagesManage,
    session?.user?.permissions
  );

  const systemMessagesQuery = useAdminSystemMessages(hasManagePermission);
  const { data: cohortsData } = useCohorts(hasManagePermission);

  const deleteMutation = useDeleteSystemMessage({
    onSaved: () => {
      setDeleteDialogOpen(false);
      itemToDelete.current = null;
    },
  });

  // The search filter stays here; only the ordering is delegated.
  const filtered = useMemo(() => {
    const list = systemMessagesQuery.data ?? [];
    const term = search.trim().toLowerCase();

    if (!term) {
      return list;
    }

    return list.filter((message) => {
      const titleMatches = message.title.toLowerCase().includes(term);
      const cohortsMatch = message.cohortIds.some((id) =>
        cohortsData?.some(
          (c) => c?.id === id && c?.name.toLowerCase().includes(term)
        )
      );
      return titleMatches || cohortsMatch;
    });
  }, [systemMessagesQuery.data, search, cohortsData]);

  const {
    column: sortColumn,
    direction: sortDirection,
    rows: filteredSystemMessages,
    toggle: handleSort,
  } = useSortable(filtered, { getValue: getSortValue });

  const handleDelete = (message: SystemMessageItem) => {
    if (!hasManagePermission) {
      return;
    }
    itemToDelete.current = message;
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (itemToDelete.current) {
      void deleteMutation.mutateAsync({ id: itemToDelete.current.id });
    }
  };

  const hasError = systemMessagesQuery.isError;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {t('systemMessages.title')}
        </h1>
        <p className="text-muted-foreground">
          {t('systemMessages.description')}
        </p>
      </div>

      <TableToolbar
        canCreate={hasManagePermission}
        createLabel={t('systemMessages.create')}
        onCreate={() => {
          setSelectedItem(null);
          setDialogOpen(true);
        }}
        onRefresh={() => systemMessagesQuery.refetch()}
        onSearchChange={setSearch}
        refreshLabel={t('systemMessages.refresh')}
        search={search}
        searchPlaceholder={t('search')}
      />

      <QueryBoundary
        data={systemMessagesQuery.data}
        query={systemMessagesQuery}
      >
        {() => (
          <div className="w-full overflow-x-auto rounded-md border">
            <Table className="w-full min-w-3xl">
              <TableHeader>
                <TableRow>
                  <TableHead
                    className="hover:bg-muted/50 w-[30%] cursor-pointer select-none"
                    onClick={() => handleSort('title')}
                  >
                    <div className="flex items-center gap-2">
                      {t('systemMessages.title')}
                      <SortIcon
                        column="title"
                        currentColumn={sortColumn}
                        direction={sortDirection}
                      />
                    </div>
                  </TableHead>
                  <TableHead
                    className="hover:bg-muted/50 w-[15%] cursor-pointer select-none"
                    onClick={() => handleSort('validFrom')}
                  >
                    <div className="flex items-center gap-2">
                      {t('systemMessages.validFrom')}
                      <SortIcon
                        column="validFrom"
                        currentColumn={sortColumn}
                        direction={sortDirection}
                      />
                    </div>
                  </TableHead>
                  <TableHead
                    className="hover:bg-muted/50 w-[15%] cursor-pointer select-none"
                    onClick={() => handleSort('validUntil')}
                  >
                    <div className="flex items-center gap-2">
                      {t('systemMessages.validUntil')}
                      <SortIcon
                        column="validUntil"
                        currentColumn={sortColumn}
                        direction={sortDirection}
                      />
                    </div>
                  </TableHead>
                  <TableHead
                    className="hover:bg-muted/50 w-[20%] cursor-pointer select-none"
                    onClick={() => handleSort('cohorts')}
                  >
                    <div className="flex items-center gap-2">
                      {t('systemMessages.cohorts')}
                      <SortIcon
                        column="cohorts"
                        currentColumn={sortColumn}
                        direction={sortDirection}
                      />
                    </div>
                  </TableHead>
                  {hasManagePermission && (
                    <TableHead className="w-[20%]">
                      {t('systemMessages.actions')}
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSystemMessages.map((message) => (
                  <TableRow key={message.id}>
                    <TableCell className="font-medium">
                      {message.title}
                    </TableCell>
                    <TableCell>
                      {formatLocalizedDate(message.validFrom, i18n.language)}
                    </TableCell>
                    <TableCell>
                      {formatLocalizedDate(message.validUntil, i18n.language)}
                    </TableCell>
                    <TableCell>
                      {message.cohortIds.length > 0
                        ? cohortsData
                            ?.filter((c) =>
                              message.cohortIds.includes(c?.id || '')
                            )
                            .map((c) => c?.name)
                            .join(', ')
                        : t('systemMessages.noCohorts')}
                    </TableCell>
                    {hasManagePermission && (
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            aria-label={t('systemMessages.edit')}
                            onClick={() => {
                              setSelectedItem(message);
                              setDialogOpen(true);
                            }}
                            size="icon"
                            variant="outline"
                          >
                            <Pen className="h-4 w-4" />
                          </Button>
                          <Button
                            aria-label={t('systemMessages.deleteConfirm')}
                            disabled={deleteMutation.isPending}
                            onClick={() => handleDelete(message)}
                            size="icon"
                            variant="destructive"
                          >
                            <Trash className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
                {!(filteredSystemMessages.length || hasError) && (
                  <TableRow>
                    <TableCell
                      className="text-muted-foreground"
                      colSpan={hasManagePermission ? 5 : 4}
                    >
                      {t('systemMessages.noSystemMessages')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </QueryBoundary>

      {hasManagePermission && (
        <>
          <NewsItemDialog
            item={selectedItem}
            // Remounting re-seeds the form's defaultValues, replacing the
            // reset-on-open effect that used to live in the dialog.
            key={`${dialogOpen ? 'open' : 'closed'}:${selectedItem?.id ?? 'new'}`}
            mode="system-messages"
            onOpenChange={(open) => {
              setDialogOpen(open);
              if (!open) {
                setSelectedItem(null);
              }
            }}
            open={dialogOpen}
          />
          <DeleteConfirmDialog
            description={t('systemMessages.deleteDescription')}
            onCancel={() => setDeleteDialogOpen(false)}
            onConfirm={confirmDelete}
            onOpenChange={(open) => {
              setDeleteDialogOpen(open);
              if (!open) {
                itemToDelete.current = null;
              }
            }}
            open={deleteDialogOpen}
            pending={deleteMutation.isPending}
            title={t('systemMessages.deleteConfirm')}
          />
        </>
      )}
    </div>
  );
}

function getSortValue(
  item: SystemMessageItem,
  sortColumn: 'title' | 'validFrom' | 'validUntil' | 'cohorts'
): string | number {
  switch (sortColumn) {
    case 'title':
      return item.title;
    case 'validFrom':
      return new Date(item.validFrom).getTime();
    case 'validUntil':
      return new Date(item.validUntil).getTime();
    case 'cohorts':
      return item.cohortIds.length;
    default:
      return '';
  }
}
