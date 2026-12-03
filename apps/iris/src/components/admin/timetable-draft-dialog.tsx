import { Button } from '@filcdev/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Field, FieldError, FieldLabel } from '@filcdev/ui/components/field';
import { Input } from '@filcdev/ui/components/input';
import { useForm } from '@tanstack/react-form';
import { useNavigate } from '@tanstack/react-router';
import { Save } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  type TimetableRow,
  useDuplicateTimetable,
} from '@/hooks/timetables-admin';

import type { BaseDialogProps } from './admin.types';

type TimetableDraftDialogProps = BaseDialogProps & {
  item?: TimetableRow | null;
};

/** Ask for a name, then duplicate the timetable as a draft and open it. */
export function TimetableDraftDialog({
  item,
  onOpenChange,
  open,
}: TimetableDraftDialogProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const duplicateMutation = useDuplicateTimetable({
    onSaved: (created) => {
      onOpenChange(false);
      navigate({
        params: { timetableId: created.id },
        to: '/admin/timetable/editor/$timetableId',
      });
    },
  });

  const form = useForm({
    defaultValues: {
      name: item ? t('timetable.duplicateName', { name: item.name }) : '',
    },
    onSubmit: async ({ value }) => {
      if (!item) {
        return;
      }
      await duplicateMutation.mutateAsync({
        id: item.id,
        name: value.name.trim(),
      });
    },
    validators: {
      onSubmit: ({ value }) =>
        value.name.trim() ? undefined : t('timetable.duplicateNameRequired'),
    },
  });

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('timetable.duplicateTitle')}</DialogTitle>
          <DialogDescription>
            {t('timetable.duplicateDescription')}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
        >
          <form.Field name="name">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>
                  {t('timetable.nameLabel')}
                </FieldLabel>
                <Input
                  autoComplete="off"
                  id={field.name}
                  onChange={(e) => field.handleChange(e.target.value)}
                  value={field.state.value}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <DialogFooter>
            <Button
              disabled={duplicateMutation.isPending}
              type="submit"
              variant="outline"
            >
              <Save className="mr-2 h-4 w-4" />
              {t('timetable.duplicate')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
