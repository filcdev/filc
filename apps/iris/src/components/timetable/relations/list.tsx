import { Badge } from '@filcdev/ui/components/badge';
import { Button } from '@filcdev/ui/components/button';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@filcdev/ui/components/table';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@filcdev/ui/components/tooltip';
import { Plus } from 'lucide-react';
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
  onCreate?: () => void;
  onDelete: (row: ConstraintItem) => void;
  onEdit: (row: ConstraintItem) => void;
  onToggle: (
    row: ConstraintItem,
    patch: { enabled?: boolean; strict?: boolean }
  ) => void;
  reference: ConstraintReference;
  rows: ConstraintItem[];
};

function ToggleTooltip({
  checked,
  disabled,
  hint,
  label,
  onCheckedChange,
}: {
  checked: boolean;
  disabled: boolean;
  hint: string;
  label: string;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Checkbox
            aria-label={label}
            checked={checked}
            disabled={disabled}
            onCheckedChange={(next) => onCheckedChange(next === true)}
          />
        }
      />
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}

export function RelationsTable({
  canWrite,
  isDeleting,
  onCreate,
  onDelete,
  onEdit,
  onToggle,
  reference,
  rows,
}: RelationsTableProps) {
  const { t } = useTranslation();

  if (rows.length === 0) {
    return (
      <div className="border-border flex flex-col items-center gap-2 border-y px-4 py-10 text-center">
        <p className="text-sm font-medium">
          {t('timetable.relations.emptyTitle')}
        </p>
        <p className="text-muted-foreground max-w-sm text-xs">
          {t('timetable.relations.emptyDescription')}
        </p>
        {canWrite && onCreate ? (
          <Button
            className="mt-1 h-8 rounded-none"
            onClick={onCreate}
            size="sm"
          >
            <Plus className="h-4 w-4" />
            {t('timetable.relations.create')}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="border-border max-h-[70vh] overflow-auto border-y">
      <Table className="[&_thead]:bg-muted/60 w-full min-w-4xl [&_td]:px-2 [&_td]:py-1.5 [&_td]:text-xs [&_th]:h-9 [&_th]:px-2 [&_th]:text-[11px] [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10">
        <TableHeader>
          <TableRow>
            <TableHead>{t('timetable.relations.kind')}</TableHead>
            <TableHead>{t('timetable.relations.scope')}</TableHead>
            <TableHead>{t('timetable.relations.paramsTitle')}</TableHead>
            <TableHead>{t('timetable.relations.type')}</TableHead>
            <TableHead>{t('timetable.relations.strict')}</TableHead>
            <TableHead>{t('timetable.relations.enabled')}</TableHead>
            {canWrite && (
              <TableHead className="text-end">
                {t('timetable.relations.actions')}
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const names = scopeNames(row, reference);
            const params = describeParams(row, reference, t);
            return (
              <TableRow key={row.id}>
                <TableCell className="font-medium">
                  {t(`timetable.relations.kinds.${row.kind}`)}
                </TableCell>
                <TableCell>
                  <div className="text-muted-foreground text-xs">
                    {t(`timetable.relations.scopes.${row.scopeType}`)}
                  </div>
                  <div className="max-w-56 truncate text-sm">
                    {names.length > 0
                      ? names.join(', ')
                      : t('timetable.relations.school')}
                  </div>
                </TableCell>
                <TableCell
                  className="text-muted-foreground max-w-md text-sm"
                  title={params || undefined}
                >
                  {params || '—'}
                </TableCell>
                <TableCell>
                  <Badge variant={row.strict ? 'destructive' : 'secondary'}>
                    {row.strict
                      ? t('timetable.relations.hard')
                      : t('timetable.relations.soft')}
                  </Badge>
                </TableCell>
                <TableCell>
                  <ToggleTooltip
                    checked={row.strict}
                    disabled={!canWrite}
                    hint={t('timetable.relations.strictHint')}
                    label={t('timetable.relations.strict')}
                    onCheckedChange={(checked) =>
                      onToggle(row, { strict: checked })
                    }
                  />
                </TableCell>
                <TableCell>
                  <ToggleTooltip
                    checked={row.enabled}
                    disabled={!canWrite}
                    hint={t('timetable.relations.enabledHint')}
                    label={t('timetable.relations.enabled')}
                    onCheckedChange={(checked) =>
                      onToggle(row, { enabled: checked })
                    }
                  />
                </TableCell>
                {canWrite && (
                  <TableCell>
                    <div className="flex justify-end">
                      <RowActions
                        deleteLabel={t('timetable.relations.delete')}
                        editLabel={t('timetable.relations.edit')}
                        isDeleting={isDeleting}
                        onDelete={() => onDelete(row)}
                        onEdit={() => onEdit(row)}
                      />
                    </div>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
