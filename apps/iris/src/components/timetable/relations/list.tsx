import { Badge } from '@filcdev/ui/components/badge';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@filcdev/ui/components/table';
import { useTranslation } from 'react-i18next';

import { RowActions } from '@/components/admin/row-actions';
import type {
  ConstraintItem,
  ConstraintReference,
} from '@/hooks/timetable-relations';

import { describeParams, scopeNames } from './helpers';

type RelationsTableProps = {
  canWrite: boolean;
  isDeleting: boolean;
  onDelete: (row: ConstraintItem) => void;
  onEdit: (row: ConstraintItem) => void;
  onToggle: (
    row: ConstraintItem,
    patch: { enabled?: boolean; strict?: boolean }
  ) => void;
  reference: ConstraintReference;
  rows: ConstraintItem[];
};

export function RelationsTable({
  canWrite,
  isDeleting,
  onDelete,
  onEdit,
  onToggle,
  reference,
  rows,
}: RelationsTableProps) {
  const { t } = useTranslation();

  return (
    <div className="w-full overflow-x-auto rounded-md border">
      <Table className="w-full min-w-4xl">
        <TableHeader>
          <TableRow>
            <TableHead>{t('timetable.relations.kind')}</TableHead>
            <TableHead>{t('timetable.relations.scope')}</TableHead>
            <TableHead>{t('timetable.relations.paramsTitle')}</TableHead>
            <TableHead>{t('timetable.relations.type')}</TableHead>
            <TableHead>{t('timetable.relations.strict')}</TableHead>
            <TableHead>{t('timetable.relations.enabled')}</TableHead>
            {canWrite && (
              <TableHead>{t('timetable.relations.actions')}</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                className="text-muted-foreground py-8 text-center"
                colSpan={canWrite ? 7 : 6}
              >
                {t('timetable.relations.empty')}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => {
              const names = scopeNames(row, reference);
              return (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">
                    {t(`timetable.relations.kinds.${row.kind}`)}
                  </TableCell>
                  <TableCell>
                    {names.length > 0
                      ? names.join(', ')
                      : t('timetable.relations.school')}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-md">
                    {describeParams(row, reference, t) || '—'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={row.strict ? 'destructive' : 'secondary'}>
                      {row.strict
                        ? t('timetable.relations.hard')
                        : t('timetable.relations.soft')}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Checkbox
                      aria-label={t('timetable.relations.strict')}
                      checked={row.strict}
                      disabled={!canWrite}
                      onCheckedChange={(checked) =>
                        onToggle(row, { strict: checked === true })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Checkbox
                      aria-label={t('timetable.relations.enabled')}
                      checked={row.enabled}
                      disabled={!canWrite}
                      onCheckedChange={(checked) =>
                        onToggle(row, { enabled: checked === true })
                      }
                    />
                  </TableCell>
                  {canWrite && (
                    <TableCell>
                      <RowActions
                        deleteLabel={t('timetable.relations.delete')}
                        editLabel={t('timetable.relations.edit')}
                        isDeleting={isDeleting}
                        onDelete={() => onDelete(row)}
                        onEdit={() => onEdit(row)}
                      />
                    </TableCell>
                  )}
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
