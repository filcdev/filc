import type { BaseDialogProps } from '@filcdev/iris-runtime/admin-types';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { Badge } from '@filcdev/ui/components/badge';
import { Button } from '@filcdev/ui/components/button';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Field, FieldLabel } from '@filcdev/ui/components/field';
import { Input } from '@filcdev/ui/components/input';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { useForm, useStore } from '@tanstack/react-form';
import { useId } from 'react';

import { useCohorts, type User, useRoles, useUpdateUser } from './hooks';

type UserDialogProps = BaseDialogProps & {
  user: User;
};

export function UserDialog({ user, open, onOpenChange }: UserDialogProps) {
  const { t } = useTranslation();
  const nameId = useId();
  const emailId = useId();

  const rolesQuery = useRoles();
  const cohortsQuery = useCohorts();

  const cohortItems = (cohortsQuery.data ?? []).map((c) => ({
    label: c.name,
    value: c.id,
  }));

  const availableRoles = rolesQuery.data?.items ?? [];

  const updateUser = useUpdateUser({ onSaved: () => onOpenChange(false) });

  const form = useForm({
    defaultValues: {
      cohortId: user.cohortId ?? null,
      nickname: user.nickname ?? '',
      roles: user.roles,
    },
    onSubmit: ({ value }) => {
      updateUser.mutate({ id: user.id, ...value });
    },
  });

  const selectedRoles = useStore(form.store, (state) => state.values.roles);
  const selectedRoleSet = new Set(selectedRoles);

  const toggleRole = (roleName: string, checked: boolean) => {
    const current = form.getFieldValue('roles');
    if (checked) {
      form.setFieldValue(
        'roles',
        current.includes(roleName) ? current : [...current, roleName]
      );
    } else {
      form.setFieldValue(
        'roles',
        current.filter((r) => r !== roleName)
      );
    }
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('users.editTitle')}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
        >
          <Field>
            <FieldLabel htmlFor={nameId}>{t('account.name')}</FieldLabel>
            <Input disabled id={nameId} value={user.name} />
          </Field>
          <Field>
            <FieldLabel htmlFor={emailId}>{t('account.email')}</FieldLabel>
            <Input disabled id={emailId} value={user.email} />
          </Field>
          <form.Field name="nickname">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>
                  {t('account.nickname')}
                </FieldLabel>
                <Input
                  id={field.name}
                  onChange={(e) => field.handleChange(e.target.value)}
                  value={field.state.value}
                />
              </Field>
            )}
          </form.Field>
          <form.Field name="cohortId">
            {(field) => (
              <Field>
                <FieldLabel>{t('preferences.cohort')}</FieldLabel>
                <Select
                  items={cohortItems}
                  onValueChange={(value) => field.handleChange(value ?? null)}
                  value={field.state.value ?? ''}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        cohortItems.length > 0
                          ? t('cohort.selectPlaceholder')
                          : t('cohort.noneFound')
                      }
                    />
                  </SelectTrigger>
                </Select>
              </Field>
            )}
          </form.Field>
          <Field>
            <FieldLabel>{t('users.roles')}</FieldLabel>
            <div className="flex flex-wrap gap-1.5 pb-2">
              {selectedRoles.map((role: string) => (
                <Badge key={role} variant="default">
                  {role}
                </Badge>
              ))}
              {selectedRoles.length === 0 && (
                <span className="text-muted-foreground text-sm">
                  {t('users.noRoles')}
                </span>
              )}
            </div>
            {rolesQuery.isLoading ? (
              <p className="text-muted-foreground text-sm">
                {t('common.loading')}
              </p>
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border p-3">
                {availableRoles.map((role) => (
                  <label
                    className="flex items-center gap-2 text-sm"
                    htmlFor={`role-${role.name}`}
                    key={role.name}
                  >
                    <Checkbox
                      checked={selectedRoleSet.has(role.name)}
                      id={`role-${role.name}`}
                      onCheckedChange={(checked) =>
                        toggleRole(role.name, Boolean(checked))
                      }
                    />
                    {role.name}
                  </label>
                ))}
                {availableRoles.length === 0 && (
                  <p className="text-muted-foreground text-sm">
                    {t('users.noRoles')}
                  </p>
                )}
              </div>
            )}
          </Field>
          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {t('common.cancel')}
            </Button>
            <Button disabled={!form.state.canSubmit} type="submit">
              {t('users.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
