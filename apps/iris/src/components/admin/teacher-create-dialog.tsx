import { Button } from '@filcdev/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Field, FieldError, FieldLabel } from '@filcdev/ui/components/field';
import { Input } from '@filcdev/ui/components/input';
import { useForm } from '@tanstack/react-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { useCreateTeacher } from '@/hooks/timetable-teachers';

import type { BaseDialogProps } from './admin.types';

const createSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  short: z.string(),
});

export function TeacherCreateDialog({ onOpenChange, open }: BaseDialogProps) {
  const { t } = useTranslation();
  const createTeacher = useCreateTeacher({
    onSaved: () => onOpenChange(false),
  });

  const form = useForm({
    defaultValues: { firstName: '', lastName: '', short: '' },
    onSubmit: ({ value }) => {
      createTeacher.mutate({
        firstName: value.firstName,
        lastName: value.lastName,
        short: value.short.trim() || undefined,
      });
    },
    validators: { onSubmit: createSchema },
  });

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('teachers.createTitle')}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4 py-4"
          onSubmit={(event) => {
            event.preventDefault();
            form.handleSubmit();
          }}
        >
          <form.Field name="lastName">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>
                  {t('teachers.lastName')}
                </FieldLabel>
                <Input
                  id={field.name}
                  onChange={(e) => field.handleChange(e.target.value)}
                  value={field.state.value}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <form.Field name="firstName">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>
                  {t('teachers.firstName')}
                </FieldLabel>
                <Input
                  id={field.name}
                  onChange={(e) => field.handleChange(e.target.value)}
                  value={field.state.value}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <form.Field name="short">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>
                  {t('teachers.short')}
                </FieldLabel>
                <Input
                  id={field.name}
                  onChange={(e) => field.handleChange(e.target.value)}
                  placeholder={t('teachers.shortPlaceholder')}
                  value={field.state.value}
                />
              </Field>
            )}
          </form.Field>
          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {t('common.cancel')}
            </Button>
            <Button disabled={!form.state.canSubmit} type="submit">
              {t('teachers.create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
