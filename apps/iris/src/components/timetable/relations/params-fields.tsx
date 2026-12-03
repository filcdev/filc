import type { ConstraintKind } from '@filcdev/timetable';
import { PARAM_RULES } from '@filcdev/timetable/constraints/kinds';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import { Combobox } from '@filcdev/ui/components/combobox';
import { Input } from '@filcdev/ui/components/input';
import { Label } from '@filcdev/ui/components/label';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ConstraintReference } from '@/hooks/timetable-relations';

import { subjectLabel } from './helpers';

type MultiSelectProps = {
  emptyMessage: string;
  onChange: (value: string[]) => void;
  options: { label: string; value: string }[];
  value: string[];
};

/** A searchable checkbox list; the relation scopes and id arrays use it. */
export function MultiSelect({
  emptyMessage,
  onChange,
  options,
  value,
}: MultiSelectProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');

  const term = search.trim().toLowerCase();
  const filtered = term
    ? options.filter((option) => option.label.toLowerCase().includes(term))
    : options;

  const toggle = (id: string, checked: boolean) => {
    onChange(
      checked ? [...value, id] : value.filter((current) => current !== id)
    );
  };

  return (
    <div className="space-y-2">
      <Input
        className="h-8 rounded-none"
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('search')}
        value={search}
      />
      <div className="max-h-40 overflow-y-auto border p-1">
        {filtered.length === 0 ? (
          <p className="text-muted-foreground text-sm">{emptyMessage}</p>
        ) : (
          filtered.map((option) => (
            <label
              className="flex cursor-pointer items-center gap-2 py-1 text-sm"
              key={option.value}
            >
              <Checkbox
                checked={value.includes(option.value)}
                onCheckedChange={(checked) =>
                  toggle(option.value, checked === true)
                }
              />
              <span className="truncate">{option.label}</span>
            </label>
          ))
        )}
      </div>
    </div>
  );
}

type ParamFieldsProps = {
  kind: ConstraintKind;
  onChange: (value: Record<string, unknown>) => void;
  reference: ConstraintReference;
  value: Record<string, unknown>;
};

/** The params form of one kind, rendered from its shared `PARAM_RULES`. */
export function ParamFields({
  kind,
  onChange,
  reference,
  value,
}: ParamFieldsProps) {
  const { t } = useTranslation();
  const rules = PARAM_RULES[kind];

  const dayOptions = reference.days.map((day) => ({
    label: day.name,
    value: day.id,
  }));
  const cohortOptions = reference.cohorts.map((cohort) => ({
    label: cohort.name,
    value: cohort.id,
  }));

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {Object.entries(rules).map(([name, rule]) => {
        const label = t(`timetable.relations.params.${name}`);
        const optional = rule.optional
          ? ` (${t('timetable.relations.optional')})`
          : '';

        if (name === 'dayIds' || name === 'cohortIds') {
          const isDay = name === 'dayIds';
          return (
            <div className="space-y-1" key={name}>
              <Label>
                {label}
                {optional}
              </Label>
              <MultiSelect
                emptyMessage={t('timetable.relations.noOptions')}
                onChange={(next) => onChange({ ...value, [name]: next })}
                options={isDay ? dayOptions : cohortOptions}
                value={
                  Array.isArray(value[name]) ? (value[name] as string[]) : []
                }
              />
            </div>
          );
        }

        if (name === 'otherSubjectId') {
          return (
            <div className="space-y-1" key={name}>
              <Label>
                {label}
                {optional}
              </Label>
              <Combobox
                emptyMessage={t('timetable.relations.noOptions')}
                onValueChange={(next) =>
                  onChange({ ...value, [name]: next === '' ? undefined : next })
                }
                options={reference.subjects.map((subject) => ({
                  label: subjectLabel(reference, subject.id),
                  value: subject.id,
                }))}
                placeholder={t('timetable.relations.selectSubject')}
                searchPlaceholder={t('search')}
                value={
                  typeof value[name] === 'string' ? (value[name] as string) : ''
                }
              />
            </div>
          );
        }

        if (rule.type === 'string') {
          return (
            <div className="space-y-1" key={name}>
              <Label>
                {label}
                {optional}
              </Label>
              <Input
                className="h-8 rounded-none"
                onChange={(event) =>
                  onChange({
                    ...value,
                    [name]:
                      event.target.value === ''
                        ? undefined
                        : event.target.value,
                  })
                }
                value={
                  typeof value[name] === 'string' ? (value[name] as string) : ''
                }
              />
            </div>
          );
        }

        return (
          <div className="space-y-1" key={name}>
            <Label>
              {label}
              {optional}
            </Label>
            <Input
              className="h-8 rounded-none"
              max={rule.max}
              min={rule.min}
              onChange={(event) => {
                const raw = event.target.value;
                onChange({
                  ...value,
                  [name]: raw === '' ? undefined : Number(raw),
                });
              }}
              type="number"
              value={
                typeof value[name] === 'number' ? (value[name] as number) : ''
              }
            />
          </div>
        );
      })}
    </div>
  );
}
