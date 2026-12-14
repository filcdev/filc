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
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@filcdev/ui/components/field';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { Textarea } from '@filcdev/ui/components/textarea';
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

import { MultiSelect } from '../lessons/multi-select';
import { scopeOptions } from './helpers';
import { ParamFields } from './params-fields';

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
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-border shrink-0 border-b px-6 py-4">
          <DialogTitle>
            {item
              ? t('timetable.relations.editTitle')
              : t('timetable.relations.createTitle')}
          </DialogTitle>
        </DialogHeader>

        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <FieldSet className="border-border grid gap-3 border-b py-4 last:border-b-0 sm:grid-cols-2">
              <FieldLegend className="text-muted-foreground col-span-full text-[11px] font-semibold tracking-wide uppercase">
                {t('timetable.relations.sections.relation')}
              </FieldLegend>
              <form.Field name="kind">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor="relation-kind">
                      {t('timetable.relations.kind')}
                    </FieldLabel>
                    <Select
                      items={CONSTRAINT_KINDS.map((value) => ({
                        label: t(`timetable.relations.kinds.${value}`),
                        value,
                      }))}
                      onValueChange={(value) =>
                        changeKind(
                          (value ?? 'teacher.maxPerDay') as ConstraintKind
                        )
                      }
                      value={field.state.value}
                    >
                      <SelectTrigger className="h-8 w-full" id="relation-kind">
                        <SelectValue />
                      </SelectTrigger>
                    </Select>
                  </Field>
                )}
              </form.Field>
            </FieldSet>

            <FieldSet className="border-border grid gap-3 border-b py-4 last:border-b-0 sm:grid-cols-2">
              <FieldLegend className="text-muted-foreground col-span-full text-[11px] font-semibold tracking-wide uppercase">
                {t('timetable.relations.sections.scope')}
              </FieldLegend>

              {scopeChoices.length > 1 && (
                <Field>
                  <FieldLabel htmlFor="relation-scope-type">
                    {t('timetable.relations.scopeType')}
                  </FieldLabel>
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
                    <SelectTrigger
                      className="h-8 w-full"
                      id="relation-scope-type"
                    >
                      <SelectValue />
                    </SelectTrigger>
                  </Select>
                </Field>
              )}

              {scopeType === 'school' ? (
                <FieldDescription>
                  {t('timetable.relations.schoolWide')}
                </FieldDescription>
              ) : (
                <form.Field name="scopeIds">
                  {(field) => (
                    <Field>
                      <FieldLabel>
                        {t(`timetable.relations.scopes.${scopeType}`)}
                      </FieldLabel>
                      <MultiSelect
                        emptyMessage={t('timetable.relations.noOptions')}
                        onChange={field.handleChange}
                        options={scopeOptions(scopeType, reference)}
                        value={field.state.value}
                      />
                    </Field>
                  )}
                </form.Field>
              )}
            </FieldSet>

            <FieldSet className="border-border grid gap-3 border-b py-4 last:border-b-0 sm:grid-cols-2">
              <FieldLegend className="text-muted-foreground col-span-full text-[11px] font-semibold tracking-wide uppercase">
                {t('timetable.relations.sections.params')}
              </FieldLegend>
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
            </FieldSet>

            <FieldSet className="border-border grid gap-3 border-b py-4 last:border-b-0 sm:grid-cols-2">
              <FieldLegend className="text-muted-foreground col-span-full text-[11px] font-semibold tracking-wide uppercase">
                {t('timetable.relations.sections.behaviour')}
              </FieldLegend>

              <form.Field name="strict">
                {(field) => (
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldLabel htmlFor="relation-strict">
                        {t('timetable.relations.strict')}
                      </FieldLabel>
                      <FieldDescription>
                        {t('timetable.relations.strictHint')}
                      </FieldDescription>
                    </FieldContent>
                    <Checkbox
                      checked={field.state.value}
                      id="relation-strict"
                      onCheckedChange={(checked) =>
                        field.handleChange(checked === true)
                      }
                    />
                  </Field>
                )}
              </form.Field>

              <form.Field name="enabled">
                {(field) => (
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldLabel htmlFor="relation-enabled">
                        {t('timetable.relations.enabled')}
                      </FieldLabel>
                      <FieldDescription>
                        {t('timetable.relations.enabledHint')}
                      </FieldDescription>
                    </FieldContent>
                    <Checkbox
                      checked={field.state.value}
                      id="relation-enabled"
                      onCheckedChange={(checked) =>
                        field.handleChange(checked === true)
                      }
                    />
                  </Field>
                )}
              </form.Field>
            </FieldSet>

            <form.Field name="note">
              {(field) => (
                <Field className="border-border space-y-2 border-b py-4">
                  <FieldLabel htmlFor="relation-note">
                    {t('timetable.relations.note')}
                  </FieldLabel>
                  <Textarea
                    className=""
                    id="relation-note"
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder={t('timetable.relations.notePlaceholder')}
                    rows={2}
                    value={field.state.value}
                  />
                  <FieldDescription>
                    {t('timetable.relations.noteHint')}
                  </FieldDescription>
                </Field>
              )}
            </form.Field>
          </div>

          <DialogFooter className="border-border shrink-0 border-t px-6 py-3">
            {error ? (
              <p className="text-destructive mr-auto text-sm">{error}</p>
            ) : null}
            <Button
              className="h-8"
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {t('common.cancel')}
            </Button>
            <Button className="h-8" disabled={pending} type="submit">
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
