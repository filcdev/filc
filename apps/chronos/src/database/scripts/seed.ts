/* oxlint-disable no-nested-ternary -- b-but muh nested ternarey */

import process from 'node:process';

import { checkbox, confirm } from '@inquirer/prompts';
import { getLogger } from '@logtape/logtape';
import { Presets, SingleBar } from 'cli-progress';
import dayjs from 'dayjs';
import { asc, eq, inArray } from 'drizzle-orm';

import { db, prepareDb } from '@/database/index';
import { user } from '@/database/schema/authentication';
import { building, classroom } from '@/modules/campus/schema';
import {
  auditLog,
  card,
  cardDevice,
  device,
  deviceHealth,
} from '@/modules/doorlock/schema';
import {
  announcement,
  announcementCohortMtm,
  blogPost,
  systemMessage,
} from '@/modules/news/schema';
import {
  cohort,
  cohortTimetableMtm,
  dayDefinition,
  lesson,
  lessonCohortMTM,
  lessonRequirement,
  movedLesson,
  movedLessonLessonMTM,
  period,
  subject,
  substitution,
  substitutionLessonMTM,
  teacher,
  timetable,
  weekDefinition,
} from '@/modules/timetable/schema';
import { getActiveTimetableId } from '@/modules/timetable/utils/active';
import { env } from '@/utils/environment';
import { configureLogger } from '@/utils/logger';

const CANCELLATION_PROBABILITY = 0.3;
/** Rows of PetrikTV demo data: one substitution and one moved lesson each. */
const PETRIKTV_ROW_COUNT = 16;
const PETRIKTV_TEST_PREFIX = 'petriktv-test';
const SUBSTITUTION_ROOM_PROBABILITY = 0.4;

await configureLogger('chronos');

const logger = getLogger(['chronos', 'drizzle']);

type BaseData = {
  cohorts: Array<{ id: string; name: string; timetableId: string | null }>;
  teachers: Array<{ id: string }>;
  days: Array<{ id: string }>;
  periods: Array<{ id: string }>;
  classrooms: Array<{ id: string }>;
  users: Array<{ id: string; name: string; email: string }>;
  devices: Array<{ id: string; name: string; apiToken: string }>;
};

type SubstitutionParams = {
  cohortId: string;
  lessonId: string;
  index: number;
  date: Date;
  teachers: Array<{ id: string }>;
};

type MovedLessonParams = {
  cohortId: string;
  lessonId: string;
  index: number;
  date: Date;
  days: Array<{ id: string }>;
  periods: Array<{ id: string }>;
  classrooms: Array<{ id: string }>;
};

const generateDates = (): string[] => {
  const offsets = [1, 2, 3, 5, 7];

  return offsets.map((days) => dayjs().add(days, 'day').format('YYYY-MM-DD'));
};

const fetchBaseData = async (): Promise<BaseData> => {
  const cohorts = await db.select().from(cohort);
  const teachers = await db.select().from(teacher);
  const days = await db.select().from(dayDefinition);
  const periods = await db.select().from(period);
  const classrooms = await db.select().from(classroom);
  const users = await db.select().from(user);
  const devices = await db.select().from(device);

  return { classrooms, cohorts, days, devices, periods, teachers, users };
};

const getCohortLessons = async (cohortId: string) => {
  const cohortLessonRelations = await db
    .select()
    .from(lessonCohortMTM)
    .where(eq(lessonCohortMTM.cohortId, cohortId))
    .limit(5);

  if (cohortLessonRelations.length === 0) {
    return [];
  }

  const lessonIds = cohortLessonRelations.map((rel) => rel.lessonId);
  return db.select().from(lesson).where(inArray(lesson.id, lessonIds));
};

const createSubstitution = async (params: SubstitutionParams) => {
  const isCancelled = Math.random() < CANCELLATION_PROBABILITY;
  const substituterId = isCancelled
    ? null
    : params.teachers[Math.floor(Math.random() * params.teachers.length)]?.id;

  const created = await db.transaction(async (tx) => {
    const [insertedSub] = await tx
      .insert(substitution)
      .values({
        date: params.date,
        id: `sub-${params.cohortId}-${params.lessonId}-${params.index}`,
        substituter: substituterId,
      })
      .returning();

    if (!insertedSub) {
      return null;
    }

    await tx.insert(substitutionLessonMTM).values({
      lessonId: params.lessonId,
      substitutionId: insertedSub.id,
    });

    return isCancelled ? 'cancelled' : 'substituted';
  });

  return created;
};

const createMovedLesson = async (params: MovedLessonParams) => {
  const targetDay =
    params.days.length > 0
      ? params.days[Math.floor(Math.random() * params.days.length)]?.id
      : null;
  const targetPeriod =
    params.periods.length > 0
      ? params.periods[Math.floor(Math.random() * params.periods.length)]?.id
      : null;
  const targetRoom =
    params.classrooms.length > 0 &&
    Math.random() > SUBSTITUTION_ROOM_PROBABILITY
      ? params.classrooms[Math.floor(Math.random() * params.classrooms.length)]
          ?.id
      : null;

  const created = await db.transaction(async (tx) => {
    const insertedMoved = await tx
      .insert(movedLesson)
      .values({
        date: params.date,
        id: `moved-${params.cohortId}-${params.lessonId}-${params.index}`,
        room: targetRoom,
        startingDay: targetDay,
        startingPeriod: targetPeriod,
      })
      .returning();

    const moved = insertedMoved[0];
    if (!moved) {
      return false;
    }

    await tx.insert(movedLessonLessonMTM).values({
      lessonId: params.lessonId,
      movedLessonId: moved.id,
    });

    return true;
  });

  return created;
};

const processCohortLessons = async (
  currentCohort: { id: string; name: string },
  dates: string[],
  baseData: BaseData
) => {
  const cohortLessons = await getCohortLessons(currentCohort.id);

  for (let i = 0; i < Math.min(3, cohortLessons.length); i++) {
    const selectedLesson = cohortLessons[i];
    if (!selectedLesson) {
      continue;
    }

    const date = dates[i % dates.length];
    if (!date) {
      continue;
    }

    const isSubstitution = Math.random() > 0.5;

    if (isSubstitution) {
      const result = await createSubstitution({
        cohortId: currentCohort.id,
        date: new Date(date),
        index: i,
        lessonId: selectedLesson.id,
        teachers: baseData.teachers,
      });

      if (result) {
        logger.info(
          `Created ${result} lesson for cohort ${currentCohort.name}`
        );
      }
    } else {
      const created = await createMovedLesson({
        classrooms: baseData.classrooms,
        cohortId: currentCohort.id,
        date: new Date(date),
        days: baseData.days,
        index: i,
        lessonId: selectedLesson.id,
        periods: baseData.periods,
      });

      if (created) {
        logger.info(`Created moved lesson for cohort ${currentCohort.name}`);
      }
    }
  }
};

const seedBaseTimetable = async () => {
  logger.info('Seeding base timetable data...');

  const schoolYear = dayjs().year();
  const timetableId = 'seed-timetable';
  const weekIds = {
    a: 'seed-week-a',
    b: 'seed-week-b',
    every: 'seed-week-every',
  };
  const buildingId = 'seed-building';
  const days = [
    { days: ['1'], id: 'seed-day-mon', name: 'Hétfő', short: 'H' },
    { days: ['2'], id: 'seed-day-tue', name: 'Kedd', short: 'K' },
    { days: ['3'], id: 'seed-day-wed', name: 'Szerda', short: 'Sze' },
    { days: ['4'], id: 'seed-day-thu', name: 'Csütörtök', short: 'Cs' },
    { days: ['5'], id: 'seed-day-fri', name: 'Péntek', short: 'P' },
  ];
  const periods = [
    { endTime: '08:45', id: 'seed-period-1', period: 1, startTime: '08:00' },
    { endTime: '09:35', id: 'seed-period-2', period: 2, startTime: '08:50' },
    { endTime: '10:30', id: 'seed-period-3', period: 3, startTime: '09:45' },
    { endTime: '11:25', id: 'seed-period-4', period: 4, startTime: '10:40' },
    { endTime: '12:20', id: 'seed-period-5', period: 5, startTime: '11:35' },
    { endTime: '13:15', id: 'seed-period-6', period: 6, startTime: '12:30' },
    { endTime: '14:10', id: 'seed-period-7', period: 7, startTime: '13:25' },
  ];
  const subjects = [
    { id: 'seed-subject-math', name: 'Matematika', short: 'Mat' },
    { id: 'seed-subject-hungarian', name: 'Magyar', short: 'Mag' },
    { id: 'seed-subject-history', name: 'Történelem', short: 'Tör' },
    { id: 'seed-subject-english', name: 'Angol', short: 'Ang' },
    { id: 'seed-subject-biology', name: 'Biológia', short: 'Bió' },
    { id: 'seed-subject-pe', name: 'Testnevelés', short: 'Tes' },
  ];
  const teacherNames = [
    ['Kovács', 'Anna', 'KA'],
    ['Nagy', 'Bence', 'NB'],
    ['Tóth', 'Csilla', 'TCs'],
    ['Szabó', 'Dávid', 'SZD'],
    ['Horváth', 'Emese', 'HE'],
    ['Varga', 'Ferenc', 'VF'],
    ['Kiss', 'Gábor', 'KG'],
    ['Molnár', 'Hanna', 'MH'],
    ['Németh', 'István', 'NI'],
    ['Farkas', 'Judit', 'FJ'],
  ];
  const teachers = teacherNames.map(([lastName, firstName, short], index) => ({
    firstName: firstName as string,
    id: `seed-teacher-${index + 1}`,
    lastName: lastName as string,
    short: short as string,
  }));
  const cohorts = [
    { id: 'seed-cohort-9a', name: '9.A', short: '9a' },
    { id: 'seed-cohort-9b', name: '9.B', short: '9b' },
    { id: 'seed-cohort-10a', name: '10.A', short: '10a' },
    { id: 'seed-cohort-10b', name: '10.B', short: '10b' },
    { id: 'seed-cohort-11a', name: '11.A', short: '11a' },
    { id: 'seed-cohort-11b', name: '11.B', short: '11b' },
  ];
  const rooms = [
    { id: 'seed-room-1', name: '101', short: '101' },
    { id: 'seed-room-2', name: '102', short: '102' },
    { id: 'seed-room-3', name: '103', short: '103' },
  ];

  await db.insert(timetable).values({
    id: timetableId,
    name: 'Default Timetable',
    status: 'published',
    validFrom: dayjs().format('YYYY-MM-DD'),
  });

  await db.insert(weekDefinition).values([
    { id: weekIds.a, name: 'A hét', short: 'A', weeks: ['A'] },
    { id: weekIds.b, name: 'B hét', short: 'B', weeks: ['B'] },
    {
      id: weekIds.every,
      name: 'Minden hét',
      short: 'M',
      weeks: ['A', 'B'],
    },
  ]);

  await db.insert(dayDefinition).values(days);
  await db.insert(period).values(periods);
  await db.insert(subject).values(subjects);
  await db.insert(teacher).values(teachers);

  await db.insert(building).values({ id: buildingId, name: 'Főépület' });
  await db.insert(classroom).values(
    rooms.map((room) => ({
      building_id: buildingId,
      id: room.id,
      name: room.name,
      short: room.short,
    }))
  );

  await db.insert(cohort).values(
    cohorts.map((cohortRow, index) => ({
      ...cohortRow,
      schoolYear,
      teacherId: teachers[index]?.id,
    }))
  );

  await db.insert(cohortTimetableMtm).values(
    cohorts.map((cohortRow) => ({
      cohortId: cohortRow.id,
      timetableId,
    }))
  );

  const requirementRows = cohorts.flatMap((cohortRow, index) => {
    const mathTeacher = teachers[index % teachers.length];
    const hungarianTeacher =
      teachers[(index + cohorts.length) % teachers.length];

    return [
      {
        blockLengths: [1, 1],
        cohortIds: [cohortRow.id],
        schoolYear,
        subjectId: 'seed-subject-math',
        teacherIds: mathTeacher ? [mathTeacher.id] : [],
        weeksDefinitionId: weekIds.every,
      },
      {
        blockLengths: [1, 1],
        cohortIds: [cohortRow.id],
        schoolYear,
        subjectId: 'seed-subject-hungarian',
        teacherIds: hungarianTeacher ? [hungarianTeacher.id] : [],
        weeksDefinitionId: weekIds.every,
      },
    ];
  });

  const insertedRequirements = await db
    .insert(lessonRequirement)
    .values(requirementRows)
    .returning({
      cohortIds: lessonRequirement.cohortIds,
      id: lessonRequirement.id,
      subjectId: lessonRequirement.subjectId,
      teacherIds: lessonRequirement.teacherIds,
    });

  const cards = insertedRequirements.flatMap((requirement, index) => {
    const cohortIndex = Math.floor(index / 2);
    const day = days[(cohortIndex + (index % 2)) % days.length];
    const room = rooms[cohortIndex % rooms.length];

    return [0, 1].flatMap((offset) => {
      const slot =
        periods[(cohortIndex * 2 + (index % 2) * 2 + offset) % periods.length];

      if (!day || !room || !slot) {
        return [];
      }

      return {
        classroomIds: [room.id],
        dayDefinitionId: day.id,
        groupsIds: [],
        id: crypto.randomUUID(),
        periodId: slot.id,
        periodsPerWeek: 1,
        requirementId: requirement.id,
        subjectId: requirement.subjectId,
        teacherIds: requirement.teacherIds,
        timetableId,
        weeksDefinitionId: weekIds.every,
      };
    });
  });

  await db.insert(lesson).values(cards);

  await db.insert(lessonCohortMTM).values(
    cards.flatMap((lessonCard) => {
      const requirement = insertedRequirements.find(
        (item) => item.id === lessonCard.requirementId
      );
      const cohortId = requirement?.cohortIds[0];
      return cohortId ? [{ cohortId, lessonId: lessonCard.id }] : [];
    })
  );

  logger.info('Base timetable seeded.');
};

const seedLessons = async (baseData: BaseData) => {
  const dates = generateDates();

  for (const currentCohort of baseData.cohorts) {
    await processCohortLessons(currentCohort, dates, baseData);
  }
};

const seedDoorlockDevices = async (): Promise<
  Array<{ id: string; name: string; apiToken: string }>
> => {
  const deviceData = [
    {
      apiToken: crypto.randomUUID(),
      id: crypto.randomUUID(),
      location: 'Main Building - Entrance',
      name: 'Main Entrance',
    },
    {
      apiToken: crypto.randomUUID(),
      id: crypto.randomUUID(),
      location: 'Science Wing - Floor 2',
      name: 'Lab Access',
    },
    {
      apiToken: crypto.randomUUID(),
      id: crypto.randomUUID(),
      location: 'Administration - Floor 1',
      name: 'Admin Office',
    },
    {
      apiToken: crypto.randomUUID(),
      id: crypto.randomUUID(),
      location: 'Gym Building',
      name: 'Gym Entrance',
    },
  ];

  const created = await db.insert(device).values(deviceData).returning();

  logger.info(`Created ${created.length} doorlock devices`);
  return created;
};

const seedDoorlockCards = async (
  baseData: BaseData
): Promise<Array<{ id: string; userId: string | null; cardData: string }>> => {
  if (baseData.users.length === 0) {
    logger.warn('No users found to create cards for');
    return [];
  }

  const cardsToCreate = baseData.users.slice(0, 10).map((currentUser, idx) => ({
    cardData: `${(idx + 1).toString().padStart(8, '0')}ABCD`,
    enabled: Math.random() > 0.1, // 90% enabled
    frozen: Math.random() < 0.05, // 5% frozen
    id: crypto.randomUUID(),
    name: `${currentUser.name}'s Card`,
    userId: currentUser.id,
  }));

  const created = await db
    .insert(card)
    .values(cardsToCreate)
    .onConflictDoNothing()
    .returning();

  logger.info(`Created ${created.length} access cards`);
  return created;
};

const seedCardDeviceRelations = async (
  cards: Array<{ id: string }>,
  devices: Array<{ id: string }>
) => {
  if (cards.length === 0 || devices.length === 0) {
    logger.warn('No cards or devices to create relationships for');
    return;
  }

  const relations: Array<{ cardId: string; deviceId: string }> = [];

  for (const currentCard of cards) {
    // Each card gets access to 1-3 random devices
    const accessCount = Math.floor(Math.random() * 3) + 1;
    const shuffledDevices = [...devices].sort(() => Math.random() - 0.5);

    for (let i = 0; i < Math.min(accessCount, shuffledDevices.length); i++) {
      const selectedDevice = shuffledDevices[i];
      if (selectedDevice) {
        relations.push({
          cardId: currentCard.id,
          deviceId: selectedDevice.id,
        });
      }
    }
  }

  await db.insert(cardDevice).values(relations);
  logger.info(`Created ${relations.length} card-device relationships`);
};

const seedAuditLogs = async (
  cards: Array<{ id: string; userId: string | null; cardData: string }>,
  devices: Array<{ id: string }>
) => {
  if (cards.length === 0 || devices.length === 0) {
    logger.warn('No cards or devices to create audit logs for');
    return;
  }

  const logs: Array<{
    buttonPressed: boolean;
    cardData: string | null;
    cardId: string | null;
    deviceId: string;
    result: boolean;
    timestamp: Date;
    userId: string | null;
  }> = [];

  // Generate logs for the past 7 days
  const now = dayjs();
  const logCount = 50 + Math.floor(Math.random() * 50); // 50-100 logs

  for (let i = 0; i < logCount; i++) {
    const daysAgo = Math.floor(Math.random() * 7);
    const hoursAgo = Math.floor(Math.random() * 24);
    const minutesAgo = Math.floor(Math.random() * 60);

    const timestamp = now
      .subtract(daysAgo, 'day')
      .subtract(hoursAgo, 'hour')
      .subtract(minutesAgo, 'minute')
      .toDate();

    const selectedDevice = devices[Math.floor(Math.random() * devices.length)];
    if (!selectedDevice) {
      continue;
    }

    // 10% button presses without card
    const isButtonPress = Math.random() < 0.1;

    if (isButtonPress) {
      logs.push({
        buttonPressed: true,
        cardData: null,
        cardId: null,
        deviceId: selectedDevice.id,
        result: true, // Button presses always succeed
        timestamp,
        userId: null,
      });
    } else {
      const selectedCard = cards[Math.floor(Math.random() * cards.length)];
      if (!selectedCard) {
        continue;
      }

      // 85% success rate for card scans
      const isSuccess = Math.random() < 0.85;

      logs.push({
        buttonPressed: false,
        cardData: selectedCard.cardData,
        cardId: selectedCard.id,
        deviceId: selectedDevice.id,
        result: isSuccess,
        timestamp,
        userId: selectedCard.userId,
      });
    }
  }

  // Sort by timestamp
  logs.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

  await db.insert(auditLog).values(logs);
  logger.info(`Created ${logs.length} audit log entries`);
};

const seedUsers = async (): Promise<
  Array<{ id: string; name: string; email: string }>
> => {
  const sampleUsers = [
    { email: 'john.doe@school.edu', name: 'John Doe', nickname: 'Johnny' },
    { email: 'jane.smith@school.edu', name: 'Jane Smith', nickname: 'Janie' },
    {
      email: 'mike.johnson@school.edu',
      name: 'Mike Johnson',
      nickname: 'Mikey',
    },
    {
      email: 'sarah.williams@school.edu',
      name: 'Sarah Williams',
      nickname: 'Sarah',
    },
    { email: 'david.brown@school.edu', name: 'David Brown', nickname: 'Dave' },
    { email: 'emily.davis@school.edu', name: 'Emily Davis', nickname: 'Em' },
    {
      email: 'james.wilson@school.edu',
      name: 'James Wilson',
      nickname: 'Jim',
    },
    {
      email: 'lisa.moore@school.edu',
      name: 'Lisa Moore',
      nickname: 'Lisa',
    },
    {
      email: 'robert.taylor@school.edu',
      name: 'Robert Taylor',
      nickname: 'Rob',
    },
    {
      email: 'mary.anderson@school.edu',
      name: 'Mary Anderson',
      nickname: 'Mary',
    },
  ];

  const usersToCreate = sampleUsers.map((u) => ({
    createdAt: new Date(),
    email: u.email,
    emailVerified: true,
    id: crypto.randomUUID(),
    name: u.name,
    nickname: u.nickname,
    roles: ['user'],
  }));

  const created = await db.insert(user).values(usersToCreate).returning();
  logger.info(`Created ${created.length} sample users`);
  return created;
};

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: just read the code, brutal
const seedDeviceHealth = async (devices: Array<{ id: string }>) => {
  if (devices.length === 0) {
    logger.warn('No devices to create health records for');
    return;
  }

  // oxlint-disable-next-line typescript/no-explicit-any -- not prod code
  const healthRecords: any[] = [];
  const now = dayjs();
  const twoWeeksAgo = now.subtract(14, 'day');
  const intervalSeconds = 30;
  const totalIntervals = Math.floor((14 * 24 * 60 * 60) / intervalSeconds); // 40,320 intervals

  logger.info(
    `Generating ${totalIntervals * devices.length} health records (2 weeks @ 30s intervals)...`
  );

  for (const currentDevice of devices) {
    // Generate device characteristics that evolve over time
    const baseRamFree = Math.floor(Math.random() * 30_000) + 20_000;
    const baseStorageUsed = Math.floor(Math.random() * 1_048_576) + 1_048_576;
    const fwVersion = `v${Math.floor(Math.random() * 3) + 1}.${Math.floor(Math.random() * 10)}.${Math.floor(Math.random() * 20)}`;

    let uptime = 0;
    let lastResetReason = 'power_on';

    for (let i = 0; i < totalIntervals; i++) {
      const timestamp = twoWeeksAgo.add(i * intervalSeconds, 'second').toDate();

      // 0.5% chance of errors per interval, 0.1% chance of reboot
      const willReboot = Math.random() < 0.001;
      const hasErrors = Math.random() < 0.005;

      const deviceState = hasErrors
        ? 'error'
        : willReboot
          ? 'booting'
          : Math.random() < 0.002
            ? 'updating'
            : 'idle';

      // Reset uptime on reboot
      if (willReboot) {
        uptime = 0;
        lastResetReason = ['software', 'watchdog', 'power_on'][
          Math.floor(Math.random() * 3)
        ] as string;
      } else {
        uptime += intervalSeconds;
      }

      // RAM fluctuates slightly around base value
      const ramVariation = Math.floor(Math.random() * 10_000) - 5000;
      const ramFree = Math.max(10_000, baseRamFree + ramVariation);

      // Storage grows slowly over time
      const storageGrowth = Math.floor((i / totalIntervals) * 500_000);
      const storageUsed = Math.min(3_670_016, baseStorageUsed + storageGrowth);

      healthRecords.push({
        deviceId: currentDevice.id,
        deviceMeta: {
          debug: {
            deviceState: deviceState as
              'booting' | 'error' | 'idle' | 'updating',
            errors: {
              db: hasErrors && Math.random() < 0.3,
              nfc: hasErrors && Math.random() < 0.5,
              ota: false,
              sd: hasErrors && Math.random() < 0.2,
              wifi: hasErrors && Math.random() < 0.4,
            },
            lastResetReason,
          },
          fwVersion,
          // ramFree: BigInt(ramFree),
          ramFree,
          storage: {
            // total: BigInt(4_194_304), // 4MB
            total: 4_194_304, // 4MB
            // used: BigInt(storageUsed),
            used: storageUsed,
          },
          // uptime: BigInt(uptime),
          uptime,
        },
        timestamp,
      });
    }
  }

  // TODO: fix above BigInt issue with Drizzle
  // probably fixed in drizzle by the time we upgrade to v1
  const progressBar = new SingleBar({}, Presets.shades_classic);

  logger.info('Inserting device health records into database...');
  const timeStart = performance.now();
  const chunkSize = 1000;
  progressBar.start(healthRecords.length, 0);
  for (let i = 0; i < healthRecords.length; i += chunkSize) {
    const chunk = healthRecords.slice(i, i + chunkSize);
    await db.insert(deviceHealth).values(chunk);
    progressBar.update(Math.min(i + chunk.length, healthRecords.length));
  }
  progressBar.stop();
  const timeEnd = performance.now();

  logger.info(
    `Created ${healthRecords.length} device health records in ${(timeEnd - timeStart).toFixed(2)} ms`
  );
};

const seedDoorlock = async (baseData: BaseData) => {
  logger.info('Seeding doorlock module...');

  // Create devices first
  const createdDevices = await seedDoorlockDevices();

  // Create cards for users
  const createdCards = await seedDoorlockCards(baseData);

  // Create card-device relationships
  await seedCardDeviceRelations(createdCards, createdDevices);

  // Create audit logs
  await seedAuditLogs(createdCards, createdDevices);

  // Create device health records
  await seedDeviceHealth(createdDevices);

  logger.info('Doorlock module seeded successfully');
};

const seedNews = async (baseData: BaseData) => {
  logger.info('Seeding news module...');

  const authorId = baseData.users[0]?.id ?? (await seedUsers())[0]?.id;
  if (!authorId) {
    logger.warn('No users available. Skipping news seeding.');
    return;
  }

  const now = new Date();
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const oneWeekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const twoWeeksFromNow = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const oneWeekAgoEnd = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

  // Announcements
  const [globalAnnouncement] = await db
    .insert(announcement)
    .values({
      authorId,
      content: [
        {
          content:
            'Welcome back to a new semester! We hope you had a great break.',
          type: 'paragraph',
        },
        {
          content:
            'Please check the new timetables and contact your homeroom teacher if you have questions.',
          type: 'paragraph',
        },
      ],
      title: 'Welcome Back to School',
      validFrom: oneWeekAgo,
      validUntil: oneWeekFromNow,
    })
    .returning();
  if (globalAnnouncement) {
    logger.info(`Created global announcement: ${globalAnnouncement.id}`);
  }

  // Cohort-targeted announcement
  const targetCohort = baseData.cohorts[0];
  const [cohortAnnouncement] = await db
    .insert(announcement)
    .values({
      authorId,
      content: [
        {
          content:
            'Please submit your signed permission slips for the upcoming field trip by Friday.',
          type: 'paragraph',
        },
      ],
      title: 'Field Trip Permission Slips Due',
      validFrom: now,
      validUntil: twoWeeksFromNow,
    })
    .returning();

  if (targetCohort && cohortAnnouncement) {
    await db.insert(announcementCohortMtm).values({
      announcementId: cohortAnnouncement.id,
      cohortId: targetCohort.id,
    });
  }
  if (cohortAnnouncement) {
    logger.info(
      `Created cohort-targeted announcement: ${cohortAnnouncement.id}`
    );
  }

  // Expired announcement
  await db.insert(announcement).values({
    authorId,
    content: [
      {
        content:
          'Due to weather conditions, the holiday schedule has been adjusted.',
        type: 'paragraph',
      },
    ],
    title: 'Holiday Schedule Change',
    validFrom: twoWeeksAgo,
    validUntil: oneWeekAgoEnd,
  });
  logger.info('Created expired announcement');

  // System messages
  await db.insert(systemMessage).values({
    authorId,
    content: [
      {
        content:
          'The school portal will be undergoing scheduled maintenance this weekend.',
        type: 'paragraph',
      },
      { content: 'Expected downtime: Saturday 2AM - 6AM.', type: 'paragraph' },
    ],
    title: 'Scheduled Maintenance',
    validFrom: now,
    validUntil: oneWeekFromNow,
  });

  await db.insert(systemMessage).values({
    authorId,
    content: [
      {
        content:
          'You can now view your timetable on the mobile app! Update to the latest version to try it out.',
        type: 'paragraph',
      },
    ],
    title: 'New Feature: Mobile Timetable',
    validFrom: oneWeekAgo,
    validUntil: twoWeeksFromNow,
  });
  logger.info('Created 2 system messages');

  // Blog posts
  await db.insert(blogPost).values({
    authorId,
    content: [
      {
        content:
          'We are proud to announce the winners of this years annual science fair!',
        type: 'paragraph',
      },
      {
        content:
          'First place goes to the Solar Energy project by the 10th grade team.',
        type: 'paragraph',
      },
    ],
    publishedAt: oneWeekAgo,
    slug: 'annual-science-fair-results',
    status: 'published',
    title: 'Annual Science Fair Results',
  });

  await db.insert(blogPost).values({
    authorId,
    content: [
      {
        content:
          'What an incredible Sports Day! Here are the highlights from the event.',
        type: 'paragraph',
      },
    ],
    publishedAt: now,
    slug: 'sports-day-highlights',
    status: 'published',
    title: 'Sports Day Highlights',
  });

  await db.insert(blogPost).values({
    authorId,
    content: [
      {
        content:
          'Draft: We are considering several changes to the curriculum for the next academic year.',
        type: 'paragraph',
      },
    ],
    slug: 'upcoming-curriculum-changes',
    status: 'draft',
    title: 'Upcoming Curriculum Changes',
  });
  logger.info('Created 3 blog posts (2 published, 1 draft)');

  logger.info('News module seeded successfully');
};

/** Minutes since midnight, for comparing a period's end against the clock. */
const timeToMinutes = (value: string): number => {
  const [hours, minutes] = value.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
};

type PetrikTvLesson = {
  dayDefinitionId: string;
  id: string;
  periodId: string;
};

/**
 * Demo data for the PetrikTV kiosk screens: substitutions and moved lessons on
 * today's date, derived from the lessons that have not finished yet. Re-running
 * it replaces the previous batch — the rows carry a prefixed id, so nothing else
 * in the database is touched.
 */
const seedPetrikTv = async () => {
  if (env.mode === 'production') {
    throw new Error('The PetrikTV test-data seeder cannot run in production.');
  }

  const timetableId = await getActiveTimetableId();
  if (!timetableId) {
    throw new Error('No active timetable found. Import a timetable first.');
  }

  const now = dayjs();
  const nowMinutes = now.hour() * 60 + now.minute();
  const today = new Date(`${now.format('YYYY-MM-DD')}T12:00:00.000Z`);

  const [teachers, classrooms, lessons] = await Promise.all([
    db.select({ id: teacher.id }).from(teacher),
    db.select({ id: classroom.id }).from(classroom),
    db
      .select({
        dayDefinitionId: lesson.dayDefinitionId,
        id: lesson.id,
        periodEndTime: period.endTime,
        periodId: lesson.periodId,
      })
      .from(lesson)
      .innerJoin(period, eq(lesson.periodId, period.id))
      .where(eq(lesson.timetableId, timetableId))
      .orderBy(asc(period.period), asc(lesson.id)),
  ]);

  const upcomingLessons: PetrikTvLesson[] = lessons
    .filter((item) => timeToMinutes(item.periodEndTime) > nowMinutes)
    .map(({ dayDefinitionId, id, periodId }) => ({
      dayDefinitionId,
      id,
      periodId,
    }));

  if (upcomingLessons.length === 0) {
    throw new Error('No upcoming lessons found for the active timetable.');
  }

  if (classrooms.length === 0) {
    throw new Error('No classrooms found. Moved lessons need target rooms.');
  }

  const selectedLessons = Array.from(
    { length: PETRIKTV_ROW_COUNT },
    (_, index) => {
      const selectedLesson = upcomingLessons[index % upcomingLessons.length];
      if (!selectedLesson) {
        throw new Error('Failed to select an upcoming lesson.');
      }
      return selectedLesson;
    }
  );

  const substitutionIds = Array.from(
    { length: PETRIKTV_ROW_COUNT },
    (_, index) =>
      `${PETRIKTV_TEST_PREFIX}-sub-${String(index + 1).padStart(2, '0')}`
  );
  const movedLessonIds = Array.from(
    { length: PETRIKTV_ROW_COUNT },
    (_, index) =>
      `${PETRIKTV_TEST_PREFIX}-moved-${String(index + 1).padStart(2, '0')}`
  );

  await db.transaction(async (tx) => {
    await tx
      .delete(substitutionLessonMTM)
      .where(inArray(substitutionLessonMTM.substitutionId, substitutionIds));
    await tx
      .delete(substitution)
      .where(inArray(substitution.id, substitutionIds));
    await tx
      .delete(movedLessonLessonMTM)
      .where(inArray(movedLessonLessonMTM.movedLessonId, movedLessonIds));
    await tx.delete(movedLesson).where(inArray(movedLesson.id, movedLessonIds));

    await tx.insert(substitution).values(
      selectedLessons.map((_, index) => ({
        comment: 'PetrikTV test data',
        date: today,
        id: substitutionIds[index] as string,
        substituter:
          index % 8 === 7
            ? null
            : (teachers[index % teachers.length]?.id ?? null),
      }))
    );

    await tx.insert(substitutionLessonMTM).values(
      selectedLessons.map((selectedLesson, index) => ({
        lessonId: selectedLesson.id,
        substitutionId: substitutionIds[index] as string,
      }))
    );

    await tx.insert(movedLesson).values(
      selectedLessons.map((selectedLesson, index) => ({
        comment: 'PetrikTV test data',
        date: today,
        id: movedLessonIds[index] as string,
        room: classrooms[index % classrooms.length]?.id ?? null,
        startingDay: selectedLesson.dayDefinitionId,
        startingPeriod: selectedLesson.periodId,
      }))
    );

    await tx.insert(movedLessonLessonMTM).values(
      selectedLessons.map((selectedLesson, index) => ({
        lessonId: selectedLesson.id,
        movedLessonId: movedLessonIds[index] as string,
      }))
    );
  });

  logger.info(
    `Created ${PETRIKTV_ROW_COUNT} substitutions and ${PETRIKTV_ROW_COUNT} moved lessons for ${now.format('YYYY-MM-DD')}.`
  );
};

const handleUserCreation = async (
  modules: string[],
  baseData: BaseData
): Promise<BaseData> => {
  if (
    (modules.includes('doorlock') || modules.includes('news')) &&
    baseData.users.length === 0
  ) {
    const createUsers = await confirm({
      message:
        'No users found. Do you want to create sample users for seeding?',
    });

    if (createUsers) {
      await seedUsers();
      return fetchBaseData();
    }
    logger.warn('Skipping modules that require users.');
    for (const mod of ['doorlock', 'news']) {
      const idx = modules.indexOf(mod);
      if (idx > -1) {
        modules.splice(idx, 1);
      }
    }
  }
  return baseData;
};

const seed = async () => {
  await prepareDb();

  logger.info('Seeding database...');

  let baseData = await fetchBaseData();

  if (baseData.cohorts.length === 0 || baseData.teachers.length === 0) {
    const proceed = await confirm({
      message:
        'No base timetable data found. Do you want to seed the default timetable?',
    });

    if (!proceed) {
      logger.info(
        "Seeding aborted by user. You'll need to import a timetable first."
      );
      process.exit(1);
    }

    await seedBaseTimetable();
    baseData = await fetchBaseData();
  }

  const modules = await checkbox({
    choices: [
      { name: 'Substitutions and Moved Lessons', value: 'lessons' },
      { name: 'Doorlock (Devices, Cards, Logs)', value: 'doorlock' },
      { name: 'News (Announcements, System Messages, Blogs)', value: 'news' },
      {
        name: 'PetrikTV test data (substitutions and moved lessons for the TV)',
        value: 'petriktv',
      },
    ],
    message: 'Select which modules to seed:',
  });

  const moduleMapping = {
    doorlock: seedDoorlock,
    lessons: seedLessons,
    news: seedNews,
    petriktv: () => seedPetrikTv(),
  };

  if (modules.length === 0) {
    logger.info('No modules selected. Exiting seeding process.');
    process.exit(0);
  }

  // Handle user creation if needed for doorlock
  baseData = await handleUserCreation(modules, baseData);

  for (const module of modules) {
    const seedFunction = moduleMapping[module as keyof typeof moduleMapping];
    if (seedFunction) {
      logger.info(`Seeding module: ${module}...`);
      try {
        await seedFunction(baseData);
      } catch (error) {
        logger.error(`Error seeding module ${module}:`, { error });
      }
    }
  }

  logger.info('Database seeding completed!');
};

await seed();
