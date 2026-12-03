import type { TimetableModel } from '../model';
import type { Constraint, Group, Id, Placement, TimeOff } from '../types';
import { masksOverlap, maskWeeks, type WeekMask } from '../weeks';
import type { ConstraintContext, Run, ViolationDraft } from './types';

export const WEEK_TOKENS: readonly WeekMask[] = ['10', '01'];

export function draft(
  code: string,
  params: Record<string, string | number>,
  placementIds: readonly Id[],
  requirementId: Id | null = null
): ViolationDraft {
  return {
    code,
    params,
    placementIds: [...new Set(placementIds)].sort(),
    requirementId,
  };
}

export function teacherName(teacher: {
  firstName: string;
  lastName: string;
}): string {
  return `${teacher.firstName} ${teacher.lastName}`.trim();
}

export function resolveSubjectId(
  model: TimetableModel,
  card: Placement
): Id | null {
  if (card.subjectId) {
    return card.subjectId;
  }
  if (!card.requirementId) {
    return null;
  }
  return model.requirements.get(card.requirementId)?.subjectId ?? null;
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) {
    list.push(value);
  } else {
    map.set(key, [value]);
  }
}

export function cohortIdsOfCard(
  ctx: ConstraintContext,
  card: Placement
): Set<Id> {
  const ids = new Set<Id>(card.cohortIds);
  for (const groupId of card.groupIds) {
    const group = ctx.model.groups.get(groupId);
    if (group) {
      ids.add(group.cohortId);
    }
  }
  return ids;
}

function groupsOf(
  model: TimetableModel,
  card: Pick<Placement, 'groupIds'>,
  cohortId: Id
): Group[] {
  const groups: Group[] = [];
  for (const groupId of card.groupIds) {
    const group = model.groups.get(groupId);
    if (group && group.cohortId === cohortId) {
      groups.push(group);
    }
  }
  return groups;
}

/** Two cards in the same cohort clash unless they are in disjoint divisions. */
export function studentsOverlap(
  model: TimetableModel,
  a: Pick<Placement, 'groupIds'>,
  b: Pick<Placement, 'groupIds'>,
  cohortId: Id
): boolean {
  const ga = groupsOf(model, a, cohortId);
  const gb = groupsOf(model, b, cohortId);
  if (ga.length === 0 || gb.length === 0) {
    return true;
  }
  const idsA = new Set(ga.map((group) => group.id));
  if (gb.some((group) => idsA.has(group.id))) {
    return true;
  }
  if (ga.some((group) => group.entireClass)) {
    return true;
  }
  if (gb.some((group) => group.entireClass)) {
    return true;
  }
  // aSc exports often omit student membership (`studentcount` 0). Without it we
  // cannot prove two distinct groups share a student, and the school schedules
  // separate divisions in parallel, so only the same group is a clash.
  if (
    ga.every((group) => group.studentCount === 0) &&
    gb.every((group) => group.studentCount === 0)
  ) {
    return false;
  }
  const divisionsA = new Set(
    ga.map((group) => group.divisionId).filter((id): id is Id => id !== null)
  );
  const divisionsB = new Set(
    gb.map((group) => group.divisionId).filter((id): id is Id => id !== null)
  );
  if (divisionsA.size === 0 || divisionsB.size === 0) {
    return true;
  }
  for (const divisionId of divisionsA) {
    if (divisionsB.has(divisionId)) {
      return false;
    }
  }
  return true;
}

function periodsToRuns(periods: readonly number[]): number[][] {
  const sorted = [...new Set(periods)].sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const period of sorted) {
    const current = runs[runs.length - 1];
    if (current && period === (current.at(-1) ?? 0) + 1) {
      current.push(period);
    } else {
      runs.push([period]);
    }
  }
  return runs;
}

export function buildContext(model: TimetableModel): ConstraintContext {
  const cardsByRequirement = new Map<Id, Placement[]>();
  const cardsByCohort = new Map<Id, Placement[]>();
  const cardsByTeacher = new Map<Id, Placement[]>();
  const cardsByRoom = new Map<Id, Placement[]>();
  const cardsBySubject = new Map<Id, Placement[]>();

  const dayNameById = new Map(model.days.map((day) => [day.id, day.name]));
  const periodNumberById = new Map(
    model.periods.map((period) => [period.id, period.period])
  );
  const dayIndexById = new Map(model.days.map((day, index) => [day.id, index]));

  const context = {
    model,
    longBreakMinutes: model.longBreakMinutes,
    cards: model.placements,
    cardsByRequirement,
    cardsByCohort,
    cardsByTeacher,
    cardsByRoom,
    cardsBySubject,
    runsByRequirement: new Map<Id, Run[]>(),
    timeOffBySlot: new Map<string, TimeOff[]>(),
    weekOf(card: Placement): WeekMask {
      const mask = model.weekMask.get(card.weekDefinitionId);
      if (mask === undefined) {
        throw new Error(
          `weekOf: unknown week definition "${card.weekDefinitionId}"`
        );
      }
      return mask;
    },
    dayIndexOf(dayId: Id): number {
      const index = dayIndexById.get(dayId);
      if (index === undefined) {
        throw new Error(`unknown day "${dayId}"`);
      }
      return index;
    },
    periodNumberOf(periodId: Id): number {
      const number = periodNumberById.get(periodId);
      if (number === undefined) {
        throw new Error(`unknown period "${periodId}"`);
      }
      return number;
    },
    dayNameOf(dayId: Id): string {
      return dayNameById.get(dayId) ?? dayId;
    },
    subjectIdOf(card: Placement): Id | null {
      return resolveSubjectId(model, card);
    },
  } satisfies ConstraintContext;

  for (const card of model.placements) {
    if (card.requirementId) {
      push(cardsByRequirement, card.requirementId, card);
    }
    for (const cohortId of cohortIdsOfCard(context, card)) {
      push(cardsByCohort, cohortId, card);
    }
    for (const teacherId of card.teacherIds) {
      push(cardsByTeacher, teacherId, card);
    }
    for (const classroomId of card.classroomIds) {
      push(cardsByRoom, classroomId, card);
    }
    const subjectId = resolveSubjectId(model, card);
    if (subjectId) {
      push(cardsBySubject, subjectId, card);
    }
  }

  for (const [requirementId, cards] of cardsByRequirement) {
    const byDayWeek = new Map<string, number[]>();
    for (const card of cards) {
      const period = context.periodNumberOf(card.periodId);
      for (const week of maskWeeks(context.weekOf(card))) {
        const key = `${card.dayDefinitionId}|${week}`;
        const periods = byDayWeek.get(key);
        if (periods) {
          periods.push(period);
        } else {
          byDayWeek.set(key, [period]);
        }
      }
    }
    const runs: Run[] = [];
    for (const [key, periods] of byDayWeek) {
      const [dayDefinitionId, week] = key.split('|') as [Id, WeekMask];
      for (const run of periodsToRuns(periods)) {
        runs.push({
          requirementId,
          dayDefinitionId,
          week,
          periods: run,
        });
      }
    }
    context.runsByRequirement.set(requirementId, runs);
  }

  for (const cell of model.timeOff) {
    const key = `${cell.scope}|${cell.scopeId}|${cell.dayDefinitionId}|${cell.periodId}`;
    const cells = context.timeOffBySlot.get(key);
    if (cells) {
      cells.push(cell);
    } else {
      context.timeOffBySlot.set(key, [cell]);
    }
  }

  return context;
}

/** All cards in a week token, including every-week cards. */
export function cardsInWeek(
  ctx: ConstraintContext,
  cards: readonly Placement[],
  week: WeekMask
): Placement[] {
  return cards.filter((card) => masksOverlap(ctx.weekOf(card), week));
}

export function cardsOnDay(
  cards: readonly Placement[],
  dayDefinitionId: Id
): Placement[] {
  return cards.filter((card) => card.dayDefinitionId === dayDefinitionId);
}

export function periodNumbersOf(
  ctx: ConstraintContext,
  cards: readonly Placement[]
): number[] {
  return [
    ...new Set(cards.map((card) => ctx.periodNumberOf(card.periodId))),
  ].sort((a, b) => a - b);
}

export function runsOf(periods: readonly number[]): number[][] {
  return periodsToRuns(periods);
}

export function holesOf(
  periods: readonly number[],
  _ctx: ConstraintContext
): number[] {
  const sorted = [...periods].sort((a, b) => a - b);
  const holes: number[] = [];
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1];
    const current = sorted[index];
    if (previous === undefined || current === undefined) {
      continue;
    }
    for (let period = previous + 1; period < current; period += 1) {
      holes.push(period);
    }
  }
  return holes;
}

export function weekTokensFor(
  ctx: ConstraintContext,
  row: Constraint
): readonly WeekMask[] {
  if (!row.weekDefinitionId) {
    return WEEK_TOKENS;
  }
  const mask = ctx.model.weekMask.get(row.weekDefinitionId);
  return mask ? maskWeeks(mask) : WEEK_TOKENS;
}

export function timeOffState(
  ctx: ConstraintContext,
  scope: TimeOff['scope'],
  scopeId: Id,
  dayDefinitionId: Id,
  periodId: Id,
  mask: WeekMask
): 'forbidden' | 'maybe' | null {
  const cells = ctx.timeOffBySlot.get(
    `${scope}|${scopeId}|${dayDefinitionId}|${periodId}`
  );
  if (!cells) {
    return null;
  }
  let found: 'forbidden' | 'maybe' | null = null;
  for (const cell of cells) {
    const cellMask = ctx.model.weekMask.get(cell.weekDefinitionId);
    if (!cellMask || !masksOverlap(cellMask, mask)) {
      continue;
    }
    if (cell.state === 'forbidden') {
      return 'forbidden';
    }
    found = 'maybe';
  }
  return found;
}

export function cardsOfGroup(
  ctx: ConstraintContext,
  cohortId: Id,
  groupId: Id
): Placement[] {
  return (ctx.cardsByCohort.get(cohortId) ?? []).filter(
    (card) => card.groupIds.length === 0 || card.groupIds.includes(groupId)
  );
}

export function maxGapsAllowed(
  ctx: ConstraintContext,
  cohortId: Id
): number | null {
  let allowed: number | null = null;
  for (const row of ctx.model.constraints) {
    if (!row.enabled || row.kind !== 'class.maxGapsPerDay') {
      continue;
    }
    if (!row.scopeIds.includes(cohortId)) {
      continue;
    }
    const max = Number(row.params.max);
    if (!Number.isFinite(max)) {
      continue;
    }
    allowed = allowed === null ? max : Math.max(allowed, max);
  }
  return allowed;
}

export function subjectNameOf(
  ctx: ConstraintContext,
  subjectId: Id | null
): string {
  if (!subjectId) {
    return '';
  }
  return ctx.model.subjects.get(subjectId)?.name ?? subjectId;
}

export function cohortIdsForParams(
  _ctx: ConstraintContext,
  params: Readonly<Record<string, unknown>>
): Id[] | null {
  const raw = params.cohortIds;
  if (!Array.isArray(raw)) {
    return null;
  }
  return raw.filter((id): id is string => typeof id === 'string');
}

export function cardsInCohort(
  ctx: ConstraintContext,
  cards: readonly Placement[],
  cohortId: Id
): Placement[] {
  return cards.filter((card) => cohortIdsOfCard(ctx, card).has(cohortId));
}
