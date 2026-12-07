/**
 * Turn a timetable's placed cards into lesson requirements.
 *
 * Cards that share a subject, week, teachers, cohorts and groups belong to one
 * requirement. The card runs inside that group become `blockLengths`.
 */
import type { Id } from '@filcdev/timetable';

export type RequirementCard = {
  /** The lesson rows this card was collapsed from (aSc writes one per teacher). */
  cardIds?: readonly Id[];
  classroomIds: readonly Id[];
  cohortIds: readonly Id[];
  dayIndex: number;
  groupIds: readonly Id[];
  id: Id;
  periodNumber: number;
  schoolYear: number;
  subjectId: Id;
  teacherIds: readonly Id[];
  weekDefinitionId: Id;
};

export type DerivedRequirement = {
  allowedClassroomIds: Id[];
  blockLengths: number[];
  cardIds: Id[];
  cohortIds: Id[];
  groupIds: Id[];
  schoolYear: number;
  subjectId: Id;
  teacherIds: Id[];
  weekDefinitionId: Id;
};

export type DerivedRequirements = {
  duplicatesDropped: number;
  longRuns: { requirementId: Id; run: number }[];
  requirements: DerivedRequirement[];
  suspicious: { requirementId: Id; load: number }[];
};

const sorted = (values: readonly Id[]): Id[] => [...new Set(values)].sort();

const baseKey = (card: RequirementCard): string =>
  JSON.stringify([
    card.schoolYear,
    card.subjectId,
    card.weekDefinitionId,
    sorted(card.cohortIds),
    sorted(card.groupIds),
    sorted(card.teacherIds),
  ]);

const cardKey = (card: RequirementCard): string =>
  JSON.stringify([
    baseKey(card),
    card.dayIndex,
    card.periodNumber,
    sorted(card.classroomIds),
  ]);

/**
 * Requirements are keyed by their natural key, including the derived block
 * lengths, so a second run against the same data produces the same key.
 */
export function deriveRequirements(
  cards: readonly RequirementCard[]
): DerivedRequirements {
  const unique = new Map<string, RequirementCard>();
  let duplicatesDropped = 0;

  // One aSc lesson exports one row per teacher. Collapse rows that share the
  // slot, subject, classes and groups and have disjoint teachers, so the load
  // counts the slot once and the requirement carries every teacher.
  const slotKey = (card: RequirementCard): string =>
    JSON.stringify([
      card.schoolYear,
      card.subjectId,
      card.weekDefinitionId,
      sorted(card.cohortIds),
      sorted(card.groupIds),
      card.dayIndex,
      card.periodNumber,
    ]);
  const collapsed = new Map<string, RequirementCard>();
  for (const card of cards) {
    const key = slotKey(card);
    const existing = collapsed.get(key);
    if (!existing) {
      collapsed.set(key, { ...card, cardIds: [card.id] });
      continue;
    }
    const coTaught =
      existing.teacherIds.length > 0 &&
      card.teacherIds.length > 0 &&
      existing.teacherIds.every((id) => !card.teacherIds.includes(id));
    if (!coTaught) {
      collapsed.set(`${key}|${card.id}`, { ...card, cardIds: [card.id] });
      continue;
    }
    collapsed.set(key, {
      ...existing,
      cardIds: [...(existing.cardIds ?? [existing.id]), card.id],
      classroomIds: [
        ...new Set([...existing.classroomIds, ...card.classroomIds]),
      ],
      teacherIds: [...new Set([...existing.teacherIds, ...card.teacherIds])],
    });
  }

  for (const card of collapsed.values()) {
    const key = cardKey(card);
    if (unique.has(key)) {
      duplicatesDropped += 1;
      continue;
    }
    unique.set(key, card);
  }

  const groups = new Map<string, RequirementCard[]>();
  for (const card of unique.values()) {
    const key = baseKey(card);
    const group = groups.get(key);
    if (group) {
      group.push(card);
    } else {
      groups.set(key, [card]);
    }
  }

  const requirements: DerivedRequirement[] = [];
  const longRuns: { requirementId: Id; run: number }[] = [];
  const suspicious: { requirementId: Id; load: number }[] = [];

  for (const group of groups.values()) {
    group.sort(
      (a, b) => a.dayIndex - b.dayIndex || a.periodNumber - b.periodNumber
    );

    const blockLengths: number[] = [];
    let run = 1;
    for (let index = 1; index < group.length; index += 1) {
      const previous = group[index - 1];
      const current = group[index];
      if (!previous || !current) {
        break;
      }
      if (
        current.dayIndex === previous.dayIndex &&
        current.periodNumber === previous.periodNumber + 1
      ) {
        run += 1;
      } else {
        blockLengths.push(run);
        run = 1;
      }
    }
    blockLengths.push(run);

    const first = group[0];
    if (!first) {
      continue;
    }
    const roomSets = new Set(
      group.map((card) => JSON.stringify(sorted(card.classroomIds)))
    );
    const [onlyRoomSet] = roomSets;
    const allowedClassroomIds =
      roomSets.size === 1 && onlyRoomSet !== undefined
        ? sorted(JSON.parse(onlyRoomSet) as Id[])
        : [];

    const requirement: DerivedRequirement = {
      allowedClassroomIds,
      blockLengths,
      cardIds: group.flatMap((card) => card.cardIds ?? [card.id]),
      cohortIds: sorted(first.cohortIds),
      groupIds: sorted(first.groupIds),
      schoolYear: first.schoolYear,
      subjectId: first.subjectId,
      teacherIds: sorted(first.teacherIds),
      weekDefinitionId: first.weekDefinitionId,
    };

    const load = blockLengths.reduce((sum, length) => sum + length, 0);
    const key = requirementKey(requirement);
    if (load > 50) {
      suspicious.push({ load, requirementId: key });
    }
    for (const length of blockLengths) {
      if (length > 8) {
        longRuns.push({ requirementId: key, run: length });
      }
    }

    requirements.push(requirement);
  }

  requirements.sort((a, b) =>
    requirementKey(a).localeCompare(requirementKey(b))
  );

  return { duplicatesDropped, longRuns, requirements, suspicious };
}

/** The `(school_year, subject, week, cohorts, groups, teachers, blocks)` key. */
export function requirementKey(
  requirement: Pick<
    DerivedRequirement,
    | 'blockLengths'
    | 'cohortIds'
    | 'groupIds'
    | 'schoolYear'
    | 'subjectId'
    | 'teacherIds'
    | 'weekDefinitionId'
  >
): string {
  return JSON.stringify([
    requirement.schoolYear,
    requirement.subjectId,
    requirement.weekDefinitionId,
    sorted(requirement.cohortIds),
    sorted(requirement.groupIds),
    sorted(requirement.teacherIds),
    requirement.blockLengths,
  ]);
}
