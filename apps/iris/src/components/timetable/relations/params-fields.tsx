import type { ConstraintKind } from '@filcdev/timetable';
import { PARAM_RULES } from '@filcdev/timetable/constraints/kinds';
import { Combobox } from '@filcdev/ui/components/combobox';
import { Input } from '@filcdev/ui/components/input';
import { Label } from '@filcdev/ui/components/label';
import { useTranslation } from 'react-i18next';

import type { ConstraintReference } from '@/hooks/timetable-relations';

import { MultiSelect } from '../lessons/multi-select';
import { subjectLabel } from './helpers';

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
              <Label htmlFor={`relation-param-${name}`}>
                {label}
                {optional}
              </Label>
              <Input
                className="h-8"
                id={`relation-param-${name}`}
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
            <Label htmlFor={`relation-param-${name}`}>
              {label}
              {optional}
            </Label>
            <Input
              className="h-8"
              id={`relation-param-${name}`}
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
