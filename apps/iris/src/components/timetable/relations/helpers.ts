import type {
  ConstraintItem,
  ConstraintReference,
  ConstraintScopeType,
} from '@/hooks/timetable-relations';

type Translate = (key: string) => string;

export function subjectLabel(
  reference: ConstraintReference,
  subjectId: string
): string {
  return (
    reference.subjects.find((subject) => subject.id === subjectId)?.name ??
    subjectId
  );
}

export function requirementLabel(
  requirement: ConstraintReference['requirements'][number],
  reference: ConstraintReference
): string {
  const subject = subjectLabel(reference, requirement.subjectId);
  const cohorts = requirement.cohortIds
    .map(
      (id) => reference.cohorts.find((cohort) => cohort.id === id)?.name ?? id
    )
    .join(', ');
  return cohorts ? `${subject} · ${cohorts}` : subject;
}

export function scopeOptions(
  scopeType: ConstraintScopeType,
  reference: ConstraintReference
): { label: string; value: string }[] {
  switch (scopeType) {
    case 'teacher':
      return reference.teachers.map((teacher) => ({
        label: `${teacher.lastName} ${teacher.firstName} (${teacher.short})`,
        value: teacher.id,
      }));
    case 'class':
      return reference.cohorts.map((cohort) => ({
        label: cohort.name,
        value: cohort.id,
      }));
    case 'subject':
      return reference.subjects.map((subject) => ({
        label: subject.name,
        value: subject.id,
      }));
    case 'room':
      return reference.classrooms.map((classroom) => ({
        label: classroom.name,
        value: classroom.id,
      }));
    case 'lesson':
      return reference.requirements.map((requirement) => ({
        label: requirementLabel(requirement, reference),
        value: requirement.id,
      }));
    default:
      return [];
  }
}

export function scopeNames(
  row: ConstraintItem,
  reference: ConstraintReference
): string[] {
  if (row.scopeType === 'school') {
    return [];
  }
  const options = scopeOptions(row.scopeType, reference);
  return row.scopeIds.map(
    (id) => options.find((option) => option.value === id)?.label ?? id
  );
}

function arrayValue(
  key: string,
  value: readonly unknown[],
  reference: ConstraintReference
): string {
  if (key === 'dayIds') {
    return value
      .map(
        (id) => reference.days.find((day) => day.id === id)?.name ?? String(id)
      )
      .join(', ');
  }
  if (key === 'cohortIds') {
    return value
      .map(
        (id) =>
          reference.cohorts.find((cohort) => cohort.id === id)?.name ??
          String(id)
      )
      .join(', ');
  }
  return value.map((item) => String(item)).join(', ');
}

/** A one-line, human-readable rendering of a relation's params. */
export function describeParams(
  row: ConstraintItem,
  reference: ConstraintReference,
  t: Translate
): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(row.params)) {
    if (value === null || value === undefined) {
      continue;
    }
    const label = t(`timetable.relations.params.${key}`);
    if (Array.isArray(value)) {
      if (value.length === 0) {
        continue;
      }
      parts.push(`${label}: ${arrayValue(key, value, reference)}`);
    } else if (key === 'otherSubjectId') {
      parts.push(`${label}: ${subjectLabel(reference, String(value))}`);
    } else {
      parts.push(`${label}: ${String(value)}`);
    }
  }
  if (row.weekDefinitionId) {
    const week = reference.weeks.find(
      (item) => item.id === row.weekDefinitionId
    );
    parts.push(
      `${t('timetable.relations.week')}: ${week?.name ?? row.weekDefinitionId}`
    );
  }
  return parts.join(' · ');
}
