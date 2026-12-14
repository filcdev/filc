import { permissions } from '@filcdev/api/permissions';
import { useSession } from '@filcdev/auth/client';
import { Badge } from '@filcdev/ui/components/badge';
import { Button } from '@filcdev/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Skeleton } from '@filcdev/ui/components/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from '@filcdev/ui/components/table';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import dayjs from 'dayjs';
import {
  Calendar,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CopyPlus,
  FileCode2,
  FilePlus2,
  FileSpreadsheet,
  ListChecks,
  Pen,
  RefreshCw,
  Trash,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { KretaNameReportDialog } from '@/components/admin/kreta-name-report-dialog';
import { TableHeaderRow } from '@/components/admin/table-header-row';
import { TimetableDraftDialog } from '@/components/admin/timetable-draft-dialog';
import { TimetableEditDialog } from '@/components/admin/timetable-edit-dialog';
import { IconButton } from '@/components/timetable/icon-button';
import { PermissionGuard } from '@/components/util/permission-guard';
import {
  type TimetableRow,
  useCreateTimetableDraft,
  useDeletePreview,
  useDeleteTimetable,
  useExportAscTimetable,
  useExportKretaTimetable,
  usePublishTimetable,
  useTimetables,
} from '@/hooks/timetables-admin';
import { useHasPermission } from '@/hooks/use-has-permission';
import { type api, orpc, prefetch } from '@/utils/orpc';

export const Route = createFileRoute('/_private/admin/timetable/manage')({
  component: () => (
    <PermissionGuard permission={permissions.timetableEdit}>
      <TimetableManagePage />
    </PermissionGuard>
  ),
  loader: ({ context }) =>
    Promise.all([
      prefetch(
        context.queryClient,
        orpc.timetable.timetables.list.queryOptions()
      ),
      prefetch(
        context.queryClient,
        orpc.timetable.timetables.latestValid.queryOptions()
      ),
    ]),
});

type TimetableStatus = 'current' | 'past' | 'upcoming';

function getTimetableStatus(item: TimetableRow): TimetableStatus {
  const today = new Date().toISOString().slice(0, 10);
  const from = item.validFrom ?? null;
  const to = item.validTo ?? null;

  if (from && from > today) {
    return 'upcoming';
  }
  if (to && to < today) {
    return 'past';
  }
  return 'current';
}

const lifecycleBadgeVariant: Record<
  TimetableRow['status'],
  'default' | 'secondary' | 'outline'
> = {
  archived: 'secondary',
  draft: 'outline',
  published: 'default',
};

function DeletePreviewContent({
  isLoading,
  data,
}: {
  isLoading: boolean;
  data: Record<string, unknown> | null;
}) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="space-y-2 py-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    );
  }

  if (!data) {
    return (
      <p className="text-destructive py-2 text-sm">
        {t('timetable.deleteError')}
      </p>
    );
  }

  const totals = data.totals as Record<string, number> | undefined;
  const isCurrent = data.isCurrentTimetable as boolean;
  if (!totals) {
    return (
      <p className="text-destructive py-2 text-sm">
        {t('timetable.deleteError')}
      </p>
    );
  }

  const items: Array<{ key: string; count: number }> = [
    { count: totals.lessonsDeleted ?? 0, key: 'lessonsDeleted' },
    { count: totals.substitutionsDeleted ?? 0, key: 'substitutionsDeleted' },
    { count: totals.movedLessonsDeleted ?? 0, key: 'movedLessonsDeleted' },
    { count: totals.orphanedCohorts ?? 0, key: 'orphanedCohorts' },
    { count: totals.survivingCohorts ?? 0, key: 'survivingCohorts' },
    { count: totals.danglingUsersCleaned ?? 0, key: 'danglingUsersCleaned' },
  ];

  return (
    <div className="space-y-3 py-2">
      {isCurrent && (
        <p className="text-destructive text-sm font-semibold">
          {t('timetable.deletePreview.currentTimetableWarning')}
        </p>
      )}
      <div className="space-y-1 text-sm">
        {items
          .filter((item) => item.count > 0)
          .map((item) => (
            <p key={item.key}>
              {t(`timetable.deletePreview.${item.key}`, { count: item.count })}
            </p>
          ))}
        {items.every((item) => item.count === 0) && (
          <p>{t('timetable.deletePreview.noImpact')}</p>
        )}
      </div>
    </div>
  );
}

type PublishViolation = Awaited<
  ReturnType<typeof api.timetable.placements.validate>
>['violations'][number];

/** Codes whose own translation exists; anything else is a configured kind. */
const INHERENT_VIOLATION_CODES = new Set([
  'block.broken',
  'clash.cohort',
  'clash.room',
  'clash.teacher',
  'overplaced',
  'pin.unsatisfied',
  'room.unsuitable',
  'timeOff.forbidden',
  'unplaced',
]);

function violationMessage(
  t: ReturnType<typeof useTranslation>['t'],
  violation: PublishViolation
) {
  if (INHERENT_VIOLATION_CODES.has(violation.code)) {
    return t(`timetable.violation.${violation.code}`, violation.params);
  }
  return t('timetable.violation.constraint', { code: violation.code });
}

function StrictViolationList({
  t,
  violations,
}: {
  t: ReturnType<typeof useTranslation>['t'];
  violations: PublishViolation[];
}) {
  if (violations.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t('timetable.publishConflictEmpty')}
      </p>
    );
  }

  return (
    <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
      {violations.map((violation) => (
        <li
          className="flex gap-2"
          key={`${violation.code}:${violation.placementIds.join(',')}:${JSON.stringify(violation.params)}`}
        >
          <span aria-hidden className="text-destructive">
            •
          </span>
          <span>{violationMessage(t, violation)}</span>
        </li>
      ))}
    </ul>
  );
}

function PublishConfirmDialog({
  item,
  onConflict,
  onOpenChange,
  open,
}: {
  item: TimetableRow | null;
  onConflict: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const { t } = useTranslation();
  const publishMutation = usePublishTimetable({
    onConflict: () => {
      onOpenChange(false);
      onConflict();
    },
    onSaved: () => onOpenChange(false),
  });

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('timetable.publishConfirmTitle')}</DialogTitle>
          <DialogDescription>
            {t('timetable.publishConfirmDescription', {
              name: item?.name ?? '',
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} variant="outline">
            {t('common.cancel')}
          </Button>
          <Button
            disabled={!item || publishMutation.isPending}
            onClick={() => {
              if (item) {
                publishMutation.mutate({ id: item.id });
              }
            }}
          >
            {publishMutation.isPending
              ? t('common.loading')
              : t('timetable.publishConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PublishConflictDialog({
  item,
  onOpenChange,
  open,
}: {
  item: TimetableRow | null;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const { t } = useTranslation();
  const publishMutation = usePublishTimetable({
    onSaved: () => onOpenChange(false),
  });
  const violationsQuery = useQuery({
    ...orpc.timetable.placements.validate.queryOptions({
      input: { changes: [], timetableId: item?.id ?? '' },
    }),
    enabled: open && !!item,
  });

  const strict =
    violationsQuery.data?.violations.filter(
      (violation) => violation.severity === 'hard'
    ) ?? [];

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('timetable.publishConflictTitle')}</DialogTitle>
          <DialogDescription>
            {t('timetable.publishConflictDescription')}
          </DialogDescription>
        </DialogHeader>
        {violationsQuery.isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <StrictViolationList t={t} violations={strict} />
        )}
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} variant="outline">
            {t('common.cancel')}
          </Button>
          <Button
            disabled={!item || publishMutation.isPending}
            onClick={() => {
              if (item) {
                publishMutation.mutate({ force: true, id: item.id });
              }
            }}
            variant="destructive"
          >
            {publishMutation.isPending
              ? t('common.loading')
              : t('timetable.publishAnyway')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TimetableManagePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: session } = useSession();
  const canPublish = useHasPermission(
    permissions.timetablePublish,
    session?.user?.permissions
  );
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false);
  const [publishDialogOpen, setPublishDialogOpen] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [nameReportDialogOpen, setNameReportDialogOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<TimetableRow | null>(null);
  const [itemToDelete, setItemToDelete] = useState<TimetableRow | null>(null);
  const [itemToDuplicate, setItemToDuplicate] = useState<TimetableRow | null>(
    null
  );
  const [itemToPublish, setItemToPublish] = useState<TimetableRow | null>(null);
  const [itemForNameReport, setItemForNameReport] =
    useState<TimetableRow | null>(null);

  const timetablesQuery = useTimetables();

  const previewQuery = useDeletePreview(itemToDelete?.id);

  const deleteMutation = useDeleteTimetable({
    onSaved: () => {
      setDeleteDialogOpen(false);
      setItemToDelete(null);
    },
  });

  const createDraftMutation = useCreateTimetableDraft({
    onSaved: (created) =>
      navigate({
        params: { timetableId: created.id },
        to: '/admin/timetable/editor/$timetableId',
      }),
  });

  const exportKretaMutation = useExportKretaTimetable();
  const exportAscMutation = useExportAscTimetable();

  const formatDate = (date: string | Date | null) => {
    if (!date) {
      return t('timetable.noDate');
    }
    return dayjs(date).format('YYYY-MM-DD');
  };

  /** A draft has no published window yet; its creation date stands in. */
  const validFrom = (item: TimetableRow) =>
    formatDate(item.validFrom ?? item.createdAt);

  const data = timetablesQuery.data ?? [];

  const stats = {
    current: data.filter((item) => getTimetableStatus(item) === 'current')
      .length,
    total: data.length,
    upcoming: data.filter((item) => getTimetableStatus(item) === 'upcoming')
      .length,
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2 pb-1">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">
            {t('timetable.manage')}
          </h1>
          <p className="text-muted-foreground text-xs">
            {t('timetable.manageDescription')}
          </p>
        </div>
        <Button
          className="h-8"
          disabled={timetablesQuery.isFetching}
          onClick={() => timetablesQuery.refetch()}
          size="sm"
          variant="outline"
        >
          <RefreshCw
            className={
              timetablesQuery.isFetching ? 'h-4 w-4 animate-spin' : 'h-4 w-4'
            }
          />
          {t('timetable.refresh')}
        </Button>
      </div>

      <div className="border-border grid grid-cols-1 divide-y border-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {[
          {
            icon: <Calendar className="text-muted-foreground h-4 w-4" />,
            label: t('timetable.totalTimetables'),
            value: stats.total,
          },
          {
            icon: <CalendarCheck className="text-muted-foreground h-4 w-4" />,
            label: t('timetable.currentTimetables'),
            value: stats.current,
          },
          {
            icon: <CalendarClock className="text-muted-foreground h-4 w-4" />,
            label: t('timetable.upcomingTimetables'),
            value: stats.upcoming,
          },
        ].map((stat) => (
          <div
            className="flex items-center justify-between gap-3 px-3 py-2"
            key={stat.label}
          >
            <span className="text-muted-foreground flex items-center gap-2 text-xs">
              {stat.icon}
              {stat.label}
            </span>
            {timetablesQuery.isLoading ? (
              <Skeleton className="h-5 w-8" />
            ) : (
              <span className="text-lg font-semibold tabular-nums">
                {stat.value}
              </span>
            )}
          </div>
        ))}
      </div>

      {timetablesQuery.isLoading && (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            // oxlint-disable-next-line react/no-array-index-key -- skeleton list
            <Skeleton className="h-10 w-full" key={i} />
          ))}
        </div>
      )}
      {!timetablesQuery.isLoading && timetablesQuery.isError && (
        <div className="border-destructive/30 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 border-y px-3 py-2">
          <p className="text-destructive text-sm">
            {t('timetable.manageLoadError')}
          </p>
          <Button onClick={() => timetablesQuery.refetch()} variant="outline">
            <RefreshCw className="h-4 w-4" />
            {t('timetable.refresh')}
          </Button>
        </div>
      )}
      {!timetablesQuery.isLoading &&
        !timetablesQuery.isError &&
        data.length === 0 && (
          <div className="border-border flex flex-col items-center gap-1 border-y px-6 py-10 text-center">
            <CalendarDays
              aria-hidden
              className="text-muted-foreground mb-1 size-5"
            />
            <p className="font-medium">{t('timetable.emptyTitle')}</p>
            <p className="text-muted-foreground max-w-md text-sm">
              {t('timetable.emptyDescription')}
            </p>
          </div>
        )}
      {!timetablesQuery.isLoading &&
        !timetablesQuery.isError &&
        data.length > 0 && (
          <div className="border-border max-h-[70vh] overflow-auto border-y">
            <Table className="[&_thead]:bg-muted/60 w-full min-w-3xl [&_td]:px-2 [&_td]:py-1.5 [&_td]:text-xs [&_th]:h-9 [&_th]:px-2 [&_th]:text-[11px] [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10">
              <TableHeaderRow
                columns={[
                  { key: 'name', label: t('timetable.nameLabel') },
                  {
                    key: 'validFrom',
                    label: t('timetable.validFromLabel'),
                  },
                  { key: 'validTo', label: t('timetable.validToLabel') },
                  { key: 'status', label: t('timetable.statusLabel') },
                  { key: 'actions', label: t('substitution.actions') },
                ]}
              />
              <TableBody>
                {data.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="tabular-nums">
                      {validFrom(item)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatDate(item.validTo)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={lifecycleBadgeVariant[item.status]}>
                        {t(`timetable.lifecycle.${item.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        {item.status === 'draft' ? (
                          <IconButton
                            hint={t('timetable.openEditor')}
                            label={`${t('timetable.openEditor')}: ${item.name}`}
                            onClick={() =>
                              navigate({
                                params: { timetableId: item.id },
                                to: '/admin/timetable/editor/$timetableId',
                              })
                            }
                            className="h-8"
                            size="sm"
                            variant="outline"
                          >
                            <CalendarDays className="h-4 w-4" />
                          </IconButton>
                        ) : null}
                        {item.status === 'draft' && canPublish ? (
                          <IconButton
                            hint={t('timetable.publish')}
                            label={`${t('timetable.publish')}: ${item.name}`}
                            onClick={() => {
                              setItemToPublish(item);
                              setPublishConfirmOpen(true);
                            }}
                            className="h-8"
                            size="sm"
                            variant="outline"
                          >
                            <Upload className="h-4 w-4" />
                          </IconButton>
                        ) : null}
                        {item.status === 'published' ? (
                          <IconButton
                            disabled={createDraftMutation.isPending}
                            hint={t('timetable.newDraft')}
                            label={`${t('timetable.newDraft')}: ${item.name}`}
                            onClick={() =>
                              createDraftMutation.mutate({ id: item.id })
                            }
                            className="h-8"
                            size="sm"
                            variant="outline"
                          >
                            <FilePlus2 className="h-4 w-4" />
                          </IconButton>
                        ) : null}
                        <IconButton
                          hint={t('timetable.duplicate')}
                          label={`${t('timetable.duplicate')}: ${item.name}`}
                          onClick={() => {
                            setItemToDuplicate(item);
                            setDuplicateDialogOpen(true);
                          }}
                          className="h-8"
                          size="sm"
                          variant="outline"
                        >
                          <CopyPlus className="h-4 w-4" />
                        </IconButton>
                        <IconButton
                          disabled={exportKretaMutation.isPending}
                          hint={t('timetable.exportKreta')}
                          label={`${t('timetable.exportKreta')}: ${item.name}`}
                          onClick={() =>
                            exportKretaMutation.mutate({ id: item.id })
                          }
                          className="h-8"
                          size="sm"
                          variant="outline"
                        >
                          <FileSpreadsheet className="h-4 w-4" />
                        </IconButton>
                        <IconButton
                          disabled={exportAscMutation.isPending}
                          hint={t('timetable.exportAsc')}
                          label={`${t('timetable.exportAsc')}: ${item.name}`}
                          onClick={() =>
                            exportAscMutation.mutate({ id: item.id })
                          }
                          className="h-8"
                          size="sm"
                          variant="outline"
                        >
                          <FileCode2 className="h-4 w-4" />
                        </IconButton>
                        <IconButton
                          hint={t('timetable.nameReport.title')}
                          label={`${t('timetable.nameReport.title')}: ${item.name}`}
                          onClick={() => {
                            setItemForNameReport(item);
                            setNameReportDialogOpen(true);
                          }}
                          className="h-8"
                          size="sm"
                          variant="outline"
                        >
                          <ListChecks className="h-4 w-4" />
                        </IconButton>
                        <IconButton
                          hint={t('timetable.editTitle')}
                          label={`${t('timetable.editTitle')}: ${item.name}`}
                          onClick={() => {
                            setSelectedItem(item);
                            setEditDialogOpen(true);
                          }}
                          className="h-8"
                          size="sm"
                          variant="outline"
                        >
                          <Pen className="h-4 w-4" />
                        </IconButton>
                        <IconButton
                          className="ml-1 h-8"
                          hint={t('timetable.deleteConfirm')}
                          label={`${t('timetable.deleteConfirm')}: ${item.name}`}
                          onClick={() => {
                            setItemToDelete(item);
                            setDeleteDialogOpen(true);
                          }}
                          size="sm"
                          variant="destructive"
                        >
                          <Trash className="h-4 w-4" />
                        </IconButton>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

      <TimetableEditDialog
        item={selectedItem}
        key={`edit:${editDialogOpen ? 'open' : 'closed'}:${selectedItem?.id ?? 'new'}`}
        onOpenChange={setEditDialogOpen}
        open={editDialogOpen}
      />

      <TimetableDraftDialog
        item={itemToDuplicate}
        key={`duplicate:${duplicateDialogOpen ? 'open' : 'closed'}:${itemToDuplicate?.id ?? 'new'}`}
        onOpenChange={setDuplicateDialogOpen}
        open={duplicateDialogOpen}
      />

      <PublishConfirmDialog
        item={itemToPublish}
        key={`publish:${publishConfirmOpen ? 'open' : 'closed'}:${itemToPublish?.id ?? 'none'}`}
        onConflict={() => setPublishDialogOpen(true)}
        onOpenChange={setPublishConfirmOpen}
        open={publishConfirmOpen}
      />

      <PublishConflictDialog
        item={itemToPublish}
        onOpenChange={setPublishDialogOpen}
        open={publishDialogOpen}
      />

      <KretaNameReportDialog
        key={`name-report:${nameReportDialogOpen ? 'open' : 'closed'}:${itemForNameReport?.id ?? 'none'}`}
        onOpenChange={setNameReportDialogOpen}
        open={nameReportDialogOpen}
        timetableId={itemForNameReport?.id ?? null}
        timetableName={itemForNameReport?.name ?? ''}
      />

      <Dialog onOpenChange={setDeleteDialogOpen} open={deleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('timetable.deletePreview.title')}</DialogTitle>
            <DialogDescription>
              {t('timetable.deletePreview.description', {
                name: itemToDelete?.name ?? '',
              })}
            </DialogDescription>
          </DialogHeader>
          <DeletePreviewContent
            data={previewQuery.data as Record<string, unknown> | null}
            isLoading={previewQuery.isLoading}
          />
          <DialogFooter>
            <Button
              onClick={() => setDeleteDialogOpen(false)}
              variant="outline"
            >
              {t('common.cancel')}
            </Button>
            <Button
              disabled={
                deleteMutation.isPending ||
                (previewQuery.data?.isCurrentTimetable ?? true)
              }
              onClick={() => {
                if (itemToDelete) {
                  deleteMutation.mutate({ id: itemToDelete.id });
                }
              }}
              variant="destructive"
            >
              {deleteMutation.isPending
                ? t('common.deleting')
                : t('common.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
