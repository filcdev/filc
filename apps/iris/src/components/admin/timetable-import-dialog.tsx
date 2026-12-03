import type {
  ImportFormat,
  ImportKind,
} from '@filcdev/api/domains/timetable/base-import';
import { Button } from '@filcdev/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Field, FieldLabel } from '@filcdev/ui/components/field';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { Textarea } from '@filcdev/ui/components/textarea';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { orpc } from '@/utils/orpc';

type TimetableImportDialogProps = {
  initialPaste?: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

function formatForFile(file: File): ImportFormat {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx') || file.type.includes('spreadsheetml')) {
    return 'xlsx';
  }
  if (name.endsWith('.tsv') || file.type.includes('tab-separated')) {
    return 'tsv';
  }
  return 'csv';
}

export function TimetableImportDialog({
  initialPaste = '',
  onOpenChange,
  open,
}: TimetableImportDialogProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<ImportKind>('subjects');
  const [pasteText, setPasteText] = useState(initialPaste);
  const [fileName, setFileName] = useState<string | null>(null);

  const preview = useMutation(
    orpc.timetable.import.preview.mutationOptions({
      onError: (error) =>
        toast.error(error.message || t('timetable.baseImport.previewError')),
    })
  );

  const commit = useMutation(
    orpc.timetable.import.commit.mutationOptions({
      onError: (error) =>
        toast.error(error.message || t('timetable.baseImport.commitError')),
      onSuccess: (result) => {
        toast.success(
          t('timetable.baseImport.commitSuccess', {
            created: result.created,
            skipped: result.skipped,
            updated: result.updated,
          })
        );
        for (const key of [
          orpc.timetable.curriculum.grid.key(),
          orpc.timetable.teachers.getAll.key(),
          orpc.timetable.teachers.list.key(),
          orpc.timetable.classrooms.getAll.key(),
        ]) {
          queryClient.invalidateQueries({ queryKey: key });
        }
        onOpenChange(false);
      },
    })
  );

  const kindItems = [
    { label: t('timetable.baseImport.kindSubjects'), value: 'subjects' },
    { label: t('timetable.baseImport.kindClasses'), value: 'classes' },
    { label: t('timetable.baseImport.kindTeachers'), value: 'teachers' },
    { label: t('timetable.baseImport.kindRooms'), value: 'rooms' },
  ];

  const previewFile = (file: File) => {
    setFileName(file.name);
    preview.mutate({ data: file, format: formatForFile(file), kind });
  };

  const previewPaste = () => {
    const text = pasteText.trim();
    if (!text) {
      return;
    }
    setFileName(null);
    preview.mutate({
      data: new File([text], 'paste.tsv', {
        type: 'text/tab-separated-values',
      }),
      format: 'tsv',
      kind,
    });
  };

  const summary = preview.data?.summary;
  const problemRows = (preview.data?.rows ?? []).filter((row) => row.error);
  const validRows = summary ? summary.new + summary.existing : 0;

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('timetable.baseImport.title')}</DialogTitle>
          <DialogDescription>
            {t('timetable.baseImport.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field>
            <FieldLabel>{t('timetable.baseImport.kind')}</FieldLabel>
            <Select
              items={kindItems}
              onValueChange={(value) => {
                if (value) {
                  setKind(value as ImportKind);
                  preview.reset();
                }
              }}
              value={kind}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
            </Select>
          </Field>

          <Field>
            <FieldLabel>{t('timetable.baseImport.pasteLabel')}</FieldLabel>
            <Textarea
              onChange={(event) => setPasteText(event.target.value)}
              placeholder={t('timetable.baseImport.pastePlaceholder')}
              value={pasteText}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                disabled={!pasteText.trim() || preview.isPending}
                onClick={previewPaste}
                size="sm"
                type="button"
                variant="outline"
              >
                {t('timetable.baseImport.preview')}
              </Button>
              <input
                accept=".tsv,.csv,.xlsx"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) {
                    previewFile(file);
                  }
                  event.target.value = '';
                }}
                ref={fileInput}
                type="file"
              />
              <Button
                onClick={() => fileInput.current?.click()}
                size="sm"
                type="button"
                variant="outline"
              >
                {t('timetable.baseImport.chooseFile')}
              </Button>
              {fileName ? (
                <span className="text-muted-foreground truncate text-xs">
                  {fileName}
                </span>
              ) : null}
            </div>
          </Field>

          {summary ? (
            <div className="space-y-3">
              <h3 className="text-sm font-medium">
                {t('timetable.baseImport.previewTitle')}
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    ['new', summary.new],
                    ['existing', summary.existing],
                    ['conflict', summary.conflict],
                    ['invalid', summary.invalid],
                  ] as const
                ).map(([key, count]) => (
                  <div className="rounded-lg border p-3" key={key}>
                    <div className="text-muted-foreground text-xs">
                      {t(`timetable.baseImport.${key}`)}
                    </div>
                    <div className="text-xl font-semibold tabular-nums">
                      {count}
                    </div>
                  </div>
                ))}
              </div>

              {problemRows.length > 0 ? (
                <div className="space-y-1">
                  <h4 className="text-sm font-medium">
                    {t('timetable.baseImport.errorsTitle')}
                  </h4>
                  <ul className="text-destructive max-h-32 space-y-1 overflow-y-auto text-xs">
                    {problemRows.slice(0, 20).map((row) => (
                      <li key={row.index}>{row.error}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {preview.data && preview.data.rows.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {t('timetable.baseImport.noRows')}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            onClick={() => onOpenChange(false)}
            type="button"
            variant="outline"
          >
            {t('common.cancel')}
          </Button>
          <Button
            disabled={!preview.data || validRows === 0 || commit.isPending}
            onClick={() => {
              if (preview.data) {
                commit.mutate({ kind, rows: preview.data.rows });
              }
            }}
            type="button"
          >
            {t('timetable.baseImport.commit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
