import { Badge } from '@filcdev/ui/components/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Skeleton } from '@filcdev/ui/components/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@filcdev/ui/components/table';
import { useTranslation } from 'react-i18next';

import { useNameReport } from '@/hooks/timetables-admin';

import type { BaseDialogProps } from './admin.types';

type KretaNameReportDialogProps = BaseDialogProps & {
  timetableId: string | null;
  timetableName: string;
};

const statusVariant: Record<
  'ambiguous' | 'match' | 'missing',
  'default' | 'outline' | 'secondary'
> = {
  ambiguous: 'secondary',
  match: 'outline',
  missing: 'default',
};

/** Read-only comparison of timetable names against the KRÉTA dictionaries. */
export function KretaNameReportDialog({
  onOpenChange,
  open,
  timetableId,
  timetableName,
}: KretaNameReportDialogProps) {
  const { t } = useTranslation();
  const reportQuery = useNameReport(open ? timetableId : null);
  const rows = reportQuery.data?.items ?? [];

  let content;
  if (reportQuery.isLoading) {
    content = (
      <div className="space-y-2 py-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    );
  } else if (reportQuery.isError) {
    content = (
      <p className="text-destructive py-2 text-sm">
        {t('timetable.nameReport.loadError')}
      </p>
    );
  } else if (rows.length === 0) {
    content = (
      <p className="text-muted-foreground py-2 text-sm">
        {t('timetable.nameReport.empty')}
      </p>
    );
  } else {
    content = (
      <div className="border-border max-h-80 overflow-auto border-y">
        <Table className="[&_td]:px-2 [&_td]:py-1.5 [&_td]:text-xs [&_th]:h-9 [&_th]:px-2 [&_th]:text-[11px]">
          <TableHeader>
            <TableRow>
              <TableHead>{t('timetable.nameReport.kind')}</TableHead>
              <TableHead>{t('timetable.nameReport.ourName')}</TableHead>
              <TableHead>{t('timetable.nameReport.status')}</TableHead>
              <TableHead>{t('timetable.nameReport.suggestion')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={`${row.kind}:${row.ourName}`}>
                <TableCell>
                  {t(`timetable.nameReport.kindLabel.${row.kind}`)}
                </TableCell>
                <TableCell className="font-medium">{row.ourName}</TableCell>
                <TableCell>
                  <Badge variant={statusVariant[row.status]}>
                    {t(`timetable.nameReport.statusLabel.${row.status}`)}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {row.status === 'missing' ? (row.suggestion ?? '—') : '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('timetable.nameReport.title')}</DialogTitle>
          <DialogDescription>
            {t('timetable.nameReport.description', { name: timetableName })}
          </DialogDescription>
        </DialogHeader>
        {content}
      </DialogContent>
    </Dialog>
  );
}
