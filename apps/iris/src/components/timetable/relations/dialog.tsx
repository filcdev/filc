import {
  CONSTRAINT_KINDS,
  type ConstraintKind,
  validateParamsByKind,
} from '@filcdev/timetable';
import { PARAM_RULES } from '@filcdev/timetable/constraints/kinds';
import { Button } from '@filcdev/ui/components/button';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Input } from '@filcdev/ui/components/input';
import { Label } from '@filcdev/ui/components/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { useForm, useStore } from '@tanstack/react-form';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  type ConstraintItem,
  type ConstraintReference,
  type ConstraintScopeType,
  useCreateConstraint,
  useUpdateConstraint,
} from '@/hooks/timetable-relations';

import { scopeOptions } from './helpers';
import { MultiSelect, ParamFields } from './params-fields';

type RelationDialogProps = {
  item?: ConstraintItem | null;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  reference: ConstraintReference;
};

type RelationFormValues = {
  enabled: boolean;
  kind: ConstraintKind;
  note: string;
  params: Record<string, unknown>;
  scopeIds: string[];
  scopeType: ConstraintScopeType;
  strict: boolean;
};

export function allowedScopeTypes(kind: ConstraintKind): ConstraintScopeType[] {
  if (kind === 'teacher.minFreePerPeriod') {
    return ['school'];
  }
  const prefix = kind.slice(0, kind.indexOf('.'));
  switch (prefix) {
    case 'teacher':
      return ['teacher'];
    case 'class':
      return ['class'];
    case 'subject':
      return ['subject'];
    case 'room':
      return ['room'];
    case 'building':
      return ['class', 'teacher'];
    case 'lesson':
      return ['lesson'];
    default:
      return [];
  }
}

/** Keep only the kind's declared params, dropping blank optional fields. */
export function collectParams(
  kind: ConstraintKind,
  raw: Record<string, unknown>
): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  for (const [name, rule] of Object.entries(PARAM_RULES[kind])) {
    const value = raw[name];
    if (value === undefined) {
      if (!rule.optional) {
        params[name] = undefined;
      }
      continue;
    }
    if (rule.optional && Array.isArray(value) && value.length === 0) {
      continue;
    }
    params[name] = value;
  }
  return params;
}

export function ConstraintDialog({
  item,
  onOpenChange,
  open,
  reference,
}: RelationDialogProps) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);

  const createConstraint = useCreateConstraint({
    onSaved: () => onOpenChange(false),
  });
  const updateConstraint = useUpdateConstraint({
    onSaved: () => onOpenChange(false),
  });

  const defaultKind = item?.kind ?? 'teacher.maxPerDay';

  const form = useForm({
    defaultValues: {
      enabled: item?.enabled ?? true,
      kind: defaultKind,
      note: item?.note ?? '',
      params: item?.params ?? {},
      scopeIds: item?.scopeIds ?? [],
      scopeType: item?.scopeType ?? allowedScopeTypes(defaultKind)[0],
      strict: item?.strict ?? true,
    } satisfies RelationFormValues,
    onSubmit: ({ value }) => {
      setError(null);
      const params = collectParams(value.kind, value.params);
      const issue = validateParamsByKind(value.kind, params);
      if (issue) {
        setError(issue);
        return;
      }
      if (value.scopeType !== 'school' && value.scopeIds.length === 0) {
        setError(t('timetable.relations.scopeRequired'));
        return;
      }

      const payload = {
        enabled: value.enabled,
        kind: value.kind,
        note: value.note.trim() === '' ? null : value.note.trim(),
        params,
        scopeIds: value.scopeType === 'school' ? [] : value.scopeIds,
        scopeType: value.scopeType,
        strict: value.strict,
        weekDefinitionId: item?.weekDefinitionId ?? null,
      };

      if (item) {
        updateConstraint.mutate({ id: item.id, ...payload });
      } else {
        createConstraint.mutate(payload);
      }
    },
  });

  const kind = useStore(form.store, (state) => state.values.kind);
  const scopeType = useStore(form.store, (state) => state.values.scopeType);

  const scopes = allowedScopeTypes(kind);
  const scopeChoices = scopes.map((value) => ({
    label: t(`timetable.relations.scopes.${value}`),
    value,
  }));

  const pending = createConstraint.isPending || updateConstraint.isPending;

  const changeKind = (next: ConstraintKind) => {
    form.setFieldValue('kind', next);
    form.setFieldValue('scopeType', allowedScopeTypes(next)[0]);
    form.setFieldValue('scopeIds', []);
    form.setFieldValue('params', {});
    setError(null);
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {item
              ? t('timetable.relations.editTitle')
              : t('timetable.relations.createTitle')}
          </DialogTitle>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name="kind">
            {(field) => (
              <div className="space-y-1">
                <Label>{t('timetable.relations.kind')}</Label>
                <Select
                  items={CONSTRAINT_KINDS.map((value) => ({
                    label: t(`timetable.relations.kinds.${value}`),
                    value,
                  }))}
                  onValueChange={(value) =>
                    changeKind((value ?? 'teacher.maxPerDay') as ConstraintKind)
                  }
                  value={field.state.value}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </Select>
              </div>
            )}
          </form.Field>

          {scopeChoices.length > 1 && (
            <div className="space-y-1">
              <Label>{t('timetable.relations.scopeType')}</Label>
              <Select
                items={scopeChoices}
                onValueChange={(value) => {
                  const next = (value ??
                    scopeChoices[0].value) as ConstraintScopeType;
                  form.setFieldValue('scopeType', next);
                  form.setFieldValue('scopeIds', []);
                }}
                value={scopeType}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
              </Select>
            </div>
          )}

          {scopeType === 'school' ? (
            <p className="text-muted-foreground text-sm">
              {t('timetable.relations.schoolWide')}
            </p>
          ) : (
            <form.Field name="scopeIds">
              {(field) => (
                <div className="space-y-1">
                  <Label>{t('timetable.relations.scope')}</Label>
                  <MultiSelect
                    emptyMessage={t('timetable.relations.noOptions')}
                    onChange={field.handleChange}
                    options={scopeOptions(scopeType, reference)}
                    value={field.state.value}
                  />
                </div>
              )}
            </form.Field>
          )}

          <form.Field name="params">
            {(field) => (
              <ParamFields
                kind={kind}
                onChange={field.handleChange}
                reference={reference}
                value={field.state.value}
              />
            )}
          </form.Field>

          <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
            <form.Field name="strict">
              {(field) => (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={field.state.value}
                    onCheckedChange={(checked) =>
                      field.handleChange(checked === true)
                    }
                  />
                  {t('timetable.relations.strict')}
                </label>
              )}
            </form.Field>
            <form.Field name="enabled">
              {(field) => (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={field.state.value}
                    onCheckedChange={(checked) =>
                      field.handleChange(checked === true)
                    }
                  />
                  {t('timetable.relations.enabled')}
                </label>
              )}
            </form.Field>
          </div>

          <form.Field name="note">
            {(field) => (
              <div className="space-y-1">
                <Label>{t('timetable.relations.note')}</Label>
                <Input
                  onChange={(event) => field.handleChange(event.target.value)}
                  value={field.state.value}
                />
              </div>
            )}
          </form.Field>

          {error && <p className="text-destructive text-sm">{error}</p>}

          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {t('common.cancel')}
            </Button>
            <Button disabled={pending} type="submit">
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
