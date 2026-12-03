import type { Violation } from './evaluate';
import type { TimetableModel } from './model';
import type { Classroom, Id, Requirement } from './types';

export type SlotCandidate = {
  dayDefinitionId: Id;
  periodId: Id;
  weekDefinitionId: Id;
  classroomIds: readonly Id[];
  hardViolations: number;
  softScore: number;
};

export function legalSlots(
  _model: TimetableModel,
  _requirement: Requirement,
  _opts?: unknown
): SlotCandidate[] {
  throw new Error('not implemented');
}

export function canPlace(
  _model: TimetableModel,
  _candidate: SlotCandidate,
  _opts?: unknown
): Violation[] {
  throw new Error('not implemented');
}

export function suggestRooms(
  _model: TimetableModel,
  _requirementId: Id,
  _slot: SlotCandidate
): Classroom[] {
  throw new Error('not implemented');
}

export function placementCandidates(
  _model: TimetableModel,
  _slot: SlotCandidate,
  _limit?: number
): Requirement[] {
  throw new Error('not implemented');
}
