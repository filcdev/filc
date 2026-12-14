import {
  buildContext,
  cohortIdsOfCard,
  studentsOverlap,
  subjectNameOf,
  teacherName,
  timeOffState,
} from './constraints/helpers';
import { CONSTRAINT_REGISTRY, weightFor } from './constraints/registry';
import type { ConstraintContext, ViolationDraft } from './constraints/types';
import { checkBlock } from './constraints/validators/class.educationBlock';
import { periodsPerWeek, type TimetableModel } from './model';
import type { Id, Placement, Requirement } from './types';
import { masksOverlap, type WeekMask } from './weeks';

export type Violation = {
  /** `clash.teacher`, `unplaced`, or a constraint kind such as `subject.maxPerDay`. */
  code: string;
  severity: 'hard' | 'soft' | 'info';
  weight: number;
  params: Record<string, string | number>;
  placementIds: readonly Id[];
  requirementId: Id | null;
  /** Set when the violation comes from a configured constraint. */
  constraintId: Id | null;
};

/** Per-code weight overrides; the defaults are in `README.md` and `constraints.md`. */
export type WeightTable = Readonly<Record<string, number>>;

export type FitnessSummary = {
  hardPenalty: number;
  softScore: number;
  /** `hardPenalty * 1_000 + softScore`. */
  fitness: number;
};

const INHERENT_WEIGHTS = {
  'clash.teacher': 1_000_000,
  'clash.cohort': 1_000_000,
  'clash.room': 1_000_000,
  'pin.unsatisfied': 1_000_000,
  'timeOff.forbidden': 500_000,
  'block.broken': 400_000,
  'room.unsuitable': 300_000,
  unplaced: 2_000_000,
  overplaced: 100_000,
  'timeOff.maybe': 50,
} as const;

function violation(
  code: string,
  severity: Violation['severity'],
  weight: number,
  params: Record<string, string | number>,
  placementIds: readonly Id[],
  requirementId: Id | null = null,
  constraintId: Id | null = null
): Violation {
  return {
    code,
    severity,
    weight,
    params,
    placementIds: [...new Set(placementIds)].sort(),
    requirementId,
    constraintId,
  };
}

function fromDraft(
  item: ViolationDraft,
  severity: Violation['severity'],
  weight: number,
  constraintId: Id | null
): Violation {
  return violation(
    item.code,
    severity,
    weight,
    item.params,
    item.placementIds,
    item.requirementId,
    constraintId
  );
}

function weekLabel(ctx: ConstraintContext, mask: WeekMask): string {
  const id = ctx.model.weekIdByMask[mask];
  const week = ctx.model.weeks.get(id);
  return week?.short || week?.name || mask;
}

/** Split one run into whole blocks taken from `blocks`; null when impossible. */
function partitionRun(
  total: number,
  blocks: readonly number[]
): number[] | null {
  const available = [...blocks].sort((a, b) => b - a);
  const used: number[] = [];
  const search = (left: number, rest: readonly number[]): boolean => {
    if (left === 0) {
      return true;
    }
    for (let index = 0; index < rest.length; index += 1) {
      const block = rest[index];
      if (
        block === undefined ||
        block > left ||
        (index > 0 && rest[index - 1] === block)
      ) {
        continue;
      }
      used.push(block);
      if (
        search(
          left - block,
          rest.filter((_, position) => position !== index)
        )
      ) {
        return true;
      }
      used.pop();
    }
    return false;
  };
  return search(total, available) ? used : null;
}

/**
 * One teacher in two cards of the same class and subject in one slot is room
 * supervision (two lab halves), not a double booking; v0 does not model it.
 */
function supervisesSameClass(
  ctx: ConstraintContext,
  a: Placement,
  b: Placement
): boolean {
  const subjectId = ctx.subjectIdOf(a);
  if (!subjectId || subjectId !== ctx.subjectIdOf(b)) {
    return false;
  }
  const cohorts = cohortIdsOfCard(ctx, b);
  for (const cohortId of cohortIdsOfCard(ctx, a)) {
    if (cohorts.has(cohortId)) {
      return true;
    }
  }
  return false;
}

function pairClashes(
  ctx: ConstraintContext,
  keyFn: (card: Placement) => readonly string[],
  code: 'clash.teacher' | 'clash.room' | 'clash.cohort',
  buildParams: (
    key: string,
    day: string,
    period: number
  ) => Record<string, string | number>
): Violation[] {
  const out: Violation[] = [];
  const slots = new Map<string, Placement[]>();
  for (const card of ctx.cards) {
    for (const key of keyFn(card)) {
      const slot = `${key}|${card.dayDefinitionId}|${card.periodId}`;
      const list = slots.get(slot);
      if (list) {
        list.push(card);
      } else {
        slots.set(slot, [card]);
      }
    }
  }
  for (const [slot, cards] of slots) {
    if (cards.length < 2) {
      continue;
    }
    const [key, dayId] = slot.split('|');
    const first = cards[0];
    if (key === undefined || dayId === undefined || first === undefined) {
      continue;
    }
    const period = ctx.periodNumberOf(first.periodId);
    for (let i = 0; i < cards.length; i += 1) {
      for (let j = i + 1; j < cards.length; j += 1) {
        const a = cards[i];
        const b = cards[j];
        if (a === undefined || b === undefined) {
          continue;
        }
        if (!masksOverlap(ctx.weekOf(a), ctx.weekOf(b))) {
          continue;
        }
        if (code === 'clash.teacher' && supervisesSameClass(ctx, a, b)) {
          continue;
        }
        if (code === 'clash.cohort' && !studentsOverlap(ctx.model, a, b, key)) {
          continue;
        }
        out.push(
          violation(
            code,
            'hard',
            INHERENT_WEIGHTS[code],
            {
              ...buildParams(key, ctx.dayNameOf(dayId), period),
              day: ctx.dayNameOf(dayId),
              period,
            },
            [a.id, b.id]
          )
        );
      }
    }
  }
  return out;
}

function inherentViolations(ctx: ConstraintContext): Violation[] {
  const out: Violation[] = [];

  for (const card of ctx.cards) {
    const seen = new Set<string>();
    const check = (
      scope: 'class' | 'teacher' | 'subject' | 'room',
      scopeId: Id | null,
      scopeName: string
    ) => {
      if (!scopeId) {
        return;
      }
      const dedupe = `${scope}|${scopeId}`;
      if (seen.has(dedupe)) {
        return;
      }
      seen.add(dedupe);
      const mask = ctx.weekOf(card);
      const state = timeOffState(
        ctx,
        scope,
        scopeId,
        card.dayDefinitionId,
        card.periodId,
        mask
      );
      if (!state) {
        return;
      }
      out.push(
        violation(
          state === 'forbidden' ? 'timeOff.forbidden' : 'timeOff.maybe',
          state === 'forbidden' ? 'hard' : 'soft',
          INHERENT_WEIGHTS[
            state === 'forbidden' ? 'timeOff.forbidden' : 'timeOff.maybe'
          ],
          {
            scope,
            scopeId,
            scopeName,
            day: ctx.dayNameOf(card.dayDefinitionId),
            period: ctx.periodNumberOf(card.periodId),
          },
          [card.id],
          card.requirementId
        )
      );
    };

    for (const cohortId of cohortIdsOfCard(ctx, card)) {
      check(
        'class',
        cohortId,
        ctx.model.cohorts.get(cohortId)?.name ?? cohortId
      );
    }
    for (const teacherId of card.teacherIds) {
      const teacher = ctx.model.teachers.get(teacherId);
      check('teacher', teacherId, teacher ? teacherName(teacher) : teacherId);
    }
    const subjectId = ctx.subjectIdOf(card);
    if (subjectId) {
      check('subject', subjectId, subjectNameOf(ctx, subjectId));
    }
    for (const classroomId of card.classroomIds) {
      check(
        'room',
        classroomId,
        ctx.model.classrooms.get(classroomId)?.name ?? classroomId
      );
    }
  }

  const requirement = (card: Placement): Requirement | null =>
    card.requirementId
      ? (ctx.model.requirements.get(card.requirementId) ?? null)
      : null;

  for (const card of ctx.cards) {
    const req = requirement(card);
    if (!req) {
      continue;
    }
    const requiresRoom =
      req.allowedClassroomIds.length > 0 ||
      req.requiredRoomTypeId !== null ||
      req.minCapacity !== null;
    const rooms = card.classroomIds;
    const emit = (reason: string, classroomId?: Id) => {
      out.push(
        violation(
          'room.unsuitable',
          'hard',
          INHERENT_WEIGHTS['room.unsuitable'],
          {
            reason,
            ...(classroomId ? { classroomId } : {}),
          },
          [card.id],
          req.id
        )
      );
    };
    if (rooms.length === 0) {
      if (requiresRoom) {
        emit('missing');
      }
      continue;
    }
    let emitted = false;
    for (const roomId of rooms) {
      if (emitted) {
        break;
      }
      const room = ctx.model.classrooms.get(roomId);
      if (!room) {
        emit('not-allowed', roomId);
        emitted = true;
        continue;
      }
      if (
        req.allowedClassroomIds.length > 0 &&
        !req.allowedClassroomIds.includes(roomId)
      ) {
        emit('not-allowed', roomId);
        emitted = true;
        continue;
      }
      if (
        req.requiredRoomTypeId !== null &&
        room.type_id !== req.requiredRoomTypeId
      ) {
        emit('wrong-type', roomId);
        emitted = true;
        continue;
      }
      if (
        req.minCapacity !== null &&
        room.capacity !== null &&
        room.capacity < req.minCapacity
      ) {
        emit('too-small', roomId);
        emitted = true;
      }
    }
  }

  for (const req of ctx.model.requirements.values()) {
    const runs = ctx.runsByRequirement.get(req.id) ?? [];
    const reqCards = ctx.cardsByRequirement.get(req.id) ?? [];
    const byWeek = new Map<string, typeof runs>();
    for (const run of runs) {
      const list = byWeek.get(run.week) ?? [];
      list.push(run);
      byWeek.set(run.week, list);
    }
    for (const weekRuns of byWeek.values()) {
      // Each block length of the week's curriculum can back only one run: a
      // [2, 1] requirement with three single cards is broken, not three 1s.
      const remaining = [...req.blockLengths];
      for (const run of weekRuns) {
        const chunks = partitionRun(run.periods.length, remaining);
        if (chunks) {
          for (const length of chunks) {
            const index = remaining.indexOf(length);
            if (index >= 0) {
              remaining.splice(index, 1);
            }
          }
          continue;
        }
        out.push(
          violation(
            'block.broken',
            'hard',
            INHERENT_WEIGHTS['block.broken'],
            {
              day: ctx.dayNameOf(run.dayDefinitionId),
              week: weekLabel(ctx, run.week),
              runLength: run.periods.length,
              firstPeriod: run.periods[0] ?? 0,
            },
            reqCards
              .filter(
                (card) =>
                  card.dayDefinitionId === run.dayDefinitionId &&
                  run.periods.includes(ctx.periodNumberOf(card.periodId))
              )
              .map((card) => card.id),
            req.id
          )
        );
      }
    }

    if (req.pinnedDayId && req.pinnedPeriodId) {
      const periodNumber = ctx.periodNumberOf(req.pinnedPeriodId);
      const pinned = (ctx.cardsByRequirement.get(req.id) ?? []).filter(
        (card) =>
          card.dayDefinitionId === req.pinnedDayId &&
          card.periodId === req.pinnedPeriodId
      );
      let unsatisfied = pinned.length === 0;
      if (!unsatisfied) {
        const days = (ctx.cardsByRequirement.get(req.id) ?? []).filter(
          (card) => card.dayDefinitionId === req.pinnedDayId
        );
        let start = periodNumber;
        while (
          days.some((card) => ctx.periodNumberOf(card.periodId) === start - 1)
        ) {
          start -= 1;
        }
        unsatisfied = start < periodNumber;
      }
      if (unsatisfied) {
        out.push(
          violation(
            'pin.unsatisfied',
            'hard',
            INHERENT_WEIGHTS['pin.unsatisfied'],
            {
              day: ctx.dayNameOf(req.pinnedDayId),
              period: periodNumber,
            },
            pinned.map((card) => card.id),
            req.id
          )
        );
      }
    }

    const placed = (ctx.cardsByRequirement.get(req.id) ?? []).length;
    const total = periodsPerWeek(req);
    const missing = total - placed;
    if (missing > 0) {
      out.push(
        violation(
          'unplaced',
          'hard',
          INHERENT_WEIGHTS.unplaced * missing,
          { missing },
          [],
          req.id
        )
      );
    } else if (missing < 0) {
      out.push(
        violation(
          'overplaced',
          'hard',
          INHERENT_WEIGHTS.overplaced * -missing,
          { extra: -missing },
          [],
          req.id
        )
      );
    }
  }

  out.push(
    ...pairClashes(
      ctx,
      (card) => card.teacherIds,
      'clash.teacher',
      (teacherId) => ({
        teacherId,
        teacherName: (() => {
          const teacher = ctx.model.teachers.get(teacherId);
          return teacher ? teacherName(teacher) : teacherId;
        })(),
      })
    ),
    ...pairClashes(
      ctx,
      (card) => card.classroomIds,
      'clash.room',
      (classroomId) => ({
        classroomId,
        classroomName:
          ctx.model.classrooms.get(classroomId)?.name ?? classroomId,
      })
    ),
    ...pairClashes(
      ctx,
      (card) => [...cohortIdsOfCard(ctx, card)],
      'clash.cohort',
      (cohortId) => ({
        cohortId,
        cohortName: ctx.model.cohorts.get(cohortId)?.name ?? cohortId,
      })
    )
  );

  return out;
}

function configuredViolations(
  ctx: ConstraintContext,
  weights?: WeightTable
): Violation[] {
  const out: Violation[] = [];
  const derivedFor = new Set<Id>();

  for (const row of ctx.model.constraints) {
    if (!row.enabled) {
      continue;
    }
    if (row.kind === 'class.educationBlock') {
      for (const cohortId of row.scopeIds) {
        derivedFor.add(cohortId);
      }
    }
    const validate = CONSTRAINT_REGISTRY[row.kind];
    if (!validate) {
      continue;
    }
    const items = validate(ctx, row);
    const severity = row.strict ? 'hard' : 'soft';
    const weight = weightFor(row.kind, row.strict, weights);
    for (const item of items) {
      out.push(fromDraft(item, severity, weight, row.id));
    }
  }

  for (const cohort of ctx.model.cohorts.values()) {
    if (derivedFor.has(cohort.id)) {
      continue;
    }
    const values = ctx.model.educationBlock.get(cohort.id);
    if (!values) {
      continue;
    }
    const items = checkBlock(ctx, cohort.id, values);
    const weight = weightFor('class.educationBlock', false, weights);
    for (const item of items) {
      out.push(fromDraft(item, 'soft', weight, null));
    }
  }

  return out;
}

function paramsKey(params: Record<string, string | number>): string {
  return Object.keys(params)
    .sort()
    .map((key) => `${key}=${String(params[key])}`)
    .join('|');
}

function dedupeAndSort(violations: readonly Violation[]): Violation[] {
  const seen = new Set<string>();
  const unique: Violation[] = [];
  for (const item of violations) {
    const key = [
      item.code,
      item.severity,
      item.placementIds.join(','),
      item.requirementId ?? '',
      item.constraintId ?? '',
      paramsKey(item.params),
    ].join('::');
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(item);
  }
  const rank = { hard: 0, soft: 1, info: 2 } as const;
  return unique.sort(
    (a, b) =>
      rank[a.severity] - rank[b.severity] ||
      a.code.localeCompare(b.code) ||
      a.placementIds.join(',').localeCompare(b.placementIds.join(',')) ||
      (a.requirementId ?? '').localeCompare(b.requirementId ?? '') ||
      (a.constraintId ?? '').localeCompare(b.constraintId ?? '')
  );
}

export function evaluate(
  model: TimetableModel,
  weights?: WeightTable
): Violation[] {
  const ctx = buildContext(model);
  return dedupeAndSort([
    ...inherentViolations(ctx),
    ...configuredViolations(ctx, weights),
  ]);
}

const DIAG_WEEKS: readonly WeekMask[] = ['10', '01'];

const maskOfWeek = (model: TimetableModel, weekDefinitionId: Id): WeekMask =>
  model.weekMask.get(weekDefinitionId) ?? '11';

const availableSlots = (
  ctx: ConstraintContext,
  scope: 'class' | 'teacher' | 'room',
  scopeId: Id,
  week: WeekMask
): number => {
  const total = ctx.model.days.length * ctx.model.periods.length;
  let blocked = 0;
  for (const day of ctx.model.days) {
    for (const period of ctx.model.periods) {
      const cells = ctx.timeOffBySlot.get(
        `${scope}|${scopeId}|${day.id}|${period.id}`
      );
      if (
        cells?.some(
          (cell) =>
            cell.state === 'forbidden' &&
            masksOverlap(maskOfWeek(ctx.model, cell.weekDefinitionId), week)
        )
      ) {
        blocked += 1;
      }
    }
  }
  return Math.max(total - blocked, 0);
};

function loadForTeacher(
  ctx: ConstraintContext,
  teacherId: Id,
  week: WeekMask
): number {
  let load = 0;
  for (const req of ctx.model.requirements.values()) {
    if (
      req.teacherIds.includes(teacherId) &&
      masksOverlap(maskOfWeek(ctx.model, req.weekDefinitionId), week)
    ) {
      load += periodsPerWeek(req);
    }
  }
  return load;
}

function loadForCohort(
  ctx: ConstraintContext,
  cohortId: Id,
  week: WeekMask
): number {
  let load = 0;
  for (const req of ctx.model.requirements.values()) {
    if (
      req.cohortIds.includes(cohortId) &&
      masksOverlap(maskOfWeek(ctx.model, req.weekDefinitionId), week)
    ) {
      load += periodsPerWeek(req);
    }
  }
  return load;
}

function loadForRoom(
  ctx: ConstraintContext,
  classroomId: Id,
  week: WeekMask
): number {
  const room = ctx.model.classrooms.get(classroomId);
  let load = 0;
  for (const req of ctx.model.requirements.values()) {
    if (!masksOverlap(maskOfWeek(ctx.model, req.weekDefinitionId), week)) {
      continue;
    }
    if (req.allowedClassroomIds.includes(classroomId)) {
      load += periodsPerWeek(req);
    } else if (room?.type_id && req.requiredRoomTypeId === room.type_id) {
      load += periodsPerWeek(req);
    }
  }
  return load;
}

function overbooked(
  ctx: ConstraintContext,
  scope: 'class' | 'teacher' | 'room',
  scopeId: Id,
  loadOf: (week: WeekMask) => number
): { available: number; load: number } | null {
  for (const week of DIAG_WEEKS) {
    const load = loadOf(week);
    const available = availableSlots(ctx, scope, scopeId, week);
    if (load > available) {
      return { available, load };
    }
  }
  return null;
}

export function diagnose(model: TimetableModel): Violation[] {
  const ctx = buildContext(model);
  const out: Violation[] = [];

  for (const teacher of ctx.model.teachers.values()) {
    const hit = overbooked(ctx, 'teacher', teacher.id, (week) =>
      loadForTeacher(ctx, teacher.id, week)
    );
    if (hit) {
      out.push(
        violation(
          'diag.teacherOverbooked',
          'info',
          0,
          { teacherName: teacherName(teacher), ...hit },
          []
        )
      );
    }
  }

  for (const cohort of ctx.model.cohorts.values()) {
    const hit = overbooked(ctx, 'class', cohort.id, (week) =>
      loadForCohort(ctx, cohort.id, week)
    );
    if (hit) {
      out.push(
        violation(
          'diag.classOverbooked',
          'info',
          0,
          { cohortName: cohort.name, ...hit },
          []
        )
      );
    }
  }

  for (const classroom of ctx.model.classrooms.values()) {
    const hit = overbooked(ctx, 'room', classroom.id, (week) =>
      loadForRoom(ctx, classroom.id, week)
    );
    if (hit) {
      out.push(
        violation(
          'diag.roomOverbooked',
          'info',
          0,
          { classroomName: classroom.name, ...hit },
          []
        )
      );
    }
  }

  const subjectsAskingRoomType = new Set<Id>();
  for (const row of ctx.model.constraints) {
    if (!row.enabled || row.scopeType !== 'subject') {
      continue;
    }
    if (row.params.roomTypeId === undefined) {
      continue;
    }
    for (const subjectId of row.scopeIds) {
      subjectsAskingRoomType.add(subjectId);
    }
  }

  for (const req of ctx.model.requirements.values()) {
    const subjectName = subjectNameOf(ctx, req.subjectId);
    if (req.teacherIds.length === 0) {
      out.push(
        violation(
          'diag.noTeacher',
          'info',
          0,
          { subjectName, requirementId: req.id },
          [],
          req.id
        )
      );
    }
    const hasRoomRule =
      req.allowedClassroomIds.length > 0 ||
      req.requiredRoomTypeId !== null ||
      req.minCapacity !== null;
    if (!hasRoomRule && subjectsAskingRoomType.has(req.subjectId)) {
      out.push(
        violation(
          'diag.noRoomRule',
          'info',
          0,
          { subjectName, requirementId: req.id },
          [],
          req.id
        )
      );
    }
    if (req.groupIds.length > 0) {
      const keys = new Set<string>();
      let missingGroup = false;
      for (const groupId of req.groupIds) {
        const group = ctx.model.groups.get(groupId);
        if (!group || !group.divisionId) {
          missingGroup = true;
          break;
        }
        keys.add(`${group.cohortId}|${group.divisionId}`);
      }
      if (missingGroup || keys.size > 1) {
        out.push(
          violation(
            'diag.divisionMismatch',
            'info',
            0,
            { subjectName, requirementId: req.id },
            [],
            req.id
          )
        );
      }
    }
    if (req.pinnedDayId && req.pinnedPeriodId) {
      const period = ctx.periodNumberOf(req.pinnedPeriodId);
      for (const cohortId of req.cohortIds) {
        const block = ctx.model.educationBlock.get(cohortId);
        if (!block) {
          continue;
        }
        if (period < block.earliest || period > block.latest) {
          out.push(
            violation(
              'diag.stalePin',
              'info',
              0,
              {
                subjectName,
                day: ctx.dayNameOf(req.pinnedDayId),
                period,
              },
              [],
              req.id
            )
          );
        }
      }
    }
  }

  return dedupeAndSort(out);
}

export function score(violations: readonly Violation[]): FitnessSummary {
  let hardPenalty = 0;
  let softScore = 0;
  for (const item of violations) {
    if (item.severity === 'hard') {
      hardPenalty += item.weight;
    } else if (item.severity === 'soft') {
      softScore += item.weight;
    }
  }
  return {
    hardPenalty,
    softScore,
    fitness: hardPenalty * 1_000 + softScore,
  };
}
