/** The subset of an aSc XML export the bootstrap and the fixture need. */

export type AscDay = { day: number; name: string; short: string };

export type AscPeriod = {
  endTime: string;
  period: number;
  startTime: string;
};

export type AscWeek = {
  id: string;
  name: string;
  short: string;
  /** aSc week mask, e.g. `10`, `01`, `11`. */
  weeks: string;
  days: string;
};

export type AscTerm = {
  id: string;
  name: string;
  short: string;
  terms: string;
};

export type AscSubject = { id: string; name: string; short: string };

export type AscTeacher = {
  color: string | null;
  email: string | null;
  firstName: string;
  gender: string | null;
  id: string;
  lastName: string;
  name: string;
  short: string;
};

export type AscClass = {
  id: string;
  name: string;
  short: string;
  teacherId: string | null;
};

export type AscGroup = {
  classId: string | null;
  divisionTag: string | null;
  entireClass: boolean;
  id: string;
  name: string;
  studentCount: number;
};

export type AscClassroom = {
  buildingId: string | null;
  capacity: number | null;
  id: string;
  name: string;
  short: string;
};

export type AscLesson = {
  classIds: string[];
  classroomIds: string[];
  daysDefinitionId: string | null;
  groupIds: string[];
  id: string;
  periodsPerCard: number | null;
  periodsPerWeek: number;
  subjectId: string | null;
  teacherIds: string[];
  termsDefinitionId: string | null;
  weeksDefinitionId: string | null;
};

export type AscCard = {
  classIds: string[];
  classroomIds: string[];
  day: number;
  /** aSc day bitstring, e.g. `00100`; null when the card has a `day` id. */
  days: string | null;
  groupIds: string[];
  lessonId: string;
  period: number;
  subjectId: string | null;
  teacherIds: string[];
  terms: string | null;
  weeks: string | null;
};

/**
 * One placed row of `<TimeTableSchedules>` in a `database` export.
 *
 * `day` is the 1-based `DayID`, `period` the 1-based `Period` and `lengthId`
 * the row's zero-based `LengthID`. Rows without a `DayID` are unplaced lesson
 * requirements and are not part of the timetable.
 */
export type AscSchedule = {
  classIds: string[];
  classroomIds: string[];
  day: number;
  lengthId: number | null;
  optionalClassId: string | null;
  period: number;
  subjectId: string | null;
  teacherIds: string[];
};

/** One row of `TeacherSubjectClasses`, the qualification source. */
export type AscTeacherSubject = {
  classId: string;
  optionalClassId: string | null;
  subjectId: string;
  teacherId: string;
};

export type AscDatabase = {
  cards: AscCard[];
  classes: AscClass[];
  classrooms: AscClassroom[];
  days: AscDay[];
  groups: AscGroup[];
  lessons: AscLesson[];
  periods: AscPeriod[];
  schedules: AscSchedule[];
  subjects: AscSubject[];
  teacherSubjects: AscTeacherSubject[];
  teachers: AscTeacher[];
  terms: AscTerm[];
  weeks: AscWeek[];
};
