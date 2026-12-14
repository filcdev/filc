import { describe, expect, test } from 'bun:test';

import { parseAsc, parseAscFile } from './parse';

const devXml = new URL('../../../../public/timetables/dev.xml', import.meta.url)
  .pathname;
const realDatabaseXml =
  '/home/nya/Documents/Code/petrik/petrik-timetables/2024_25-11-04.xml';
const real2012Xml =
  '/home/nya/Documents/Code/petrik/petrik-timetables/asctt2012.xml';

describe('parseAsc', () => {
  test('reads the database-export shape', async () => {
    const data = await parseAscFile(devXml);

    expect(data.days).toHaveLength(5);
    expect(data.days[0]).toMatchObject({ day: 1, name: 'Hétfő' });
    expect(data.periods[0]).toMatchObject({ period: 0, startTime: '7:10' });
    expect(data.subjects.length).toBeGreaterThan(100);
    expect(data.teachers[0]).toMatchObject({
      firstName: 'Babusa',
      lastName: 'Tamás Gyula',
      name: 'Babusa Tamás Gyula',
    });
    expect(data.classes).toHaveLength(36);
    expect(data.classrooms[0]).toMatchObject({
      capacity: null,
      name: 'As.007 - Tornaterem III.',
      short: 'As007',
    });
    expect(data.lessons).toHaveLength(10);
    // The dev export holds only 10 sample cards, so they are rebuilt from the
    // placed `<TimeTableSchedules>` rows.
    expect(data.schedules.length).toBeGreaterThan(2000);
    expect(data.cards.length).toBeGreaterThan(10);
    expect(data.teacherSubjects.length).toBeGreaterThan(900);
    expect(data.teacherSubjects[0]).toEqual({
      classId: '*1',
      optionalClassId: null,
      subjectId: '*21',
      teacherId: '*53',
    });
  });

  test('reads the 2012 export wrappers', () => {
    const data = parseAsc(`
      <timetable>
        <daysdefs><daysdef id="1" name="Mon" short="M" days="10"/></daysdefs>
        <weeksdefs><weekdef id="A" name="A" short="A" weeks="10"/></weeksdefs>
        <termsdefs><termdef id="Y" name="Year" short="YR" terms="11"/></termsdefs>
        <lessons>
          <lesson id="L1" subjectid="S1" classids="C1" teacherids="T1" periodsperweek="2" periodspercard="1"/>
        </lessons>
        <cards>
          <card lessonid="L1" day="1" period="2" weeks="10" classroomid="R1"/>
        </cards>
      </timetable>
    `);

    expect(data.days[0]).toEqual({ day: 1, name: 'Mon', short: 'M' });
    expect(data.weeks[0]).toMatchObject({ id: 'A', weeks: '10' });
    expect(data.terms[0]).toMatchObject({ id: 'Y', terms: '11' });
    expect(data.lessons[0]).toMatchObject({
      classIds: ['C1'],
      periodsPerCard: 1,
      periodsPerWeek: 2,
      teacherIds: ['T1'],
    });
    expect(data.cards[0]).toMatchObject({
      classroomIds: ['R1'],
      day: 1,
      lessonId: 'L1',
      period: 2,
    });
  });
});

describe('parseAscFile', () => {
  test('reads the whole week from TimeTableSchedules', async () => {
    const data = await parseAscFile(realDatabaseXml);

    expect(data.schedules.length).toBeGreaterThan(2000);
    expect(data.cards.length).toBeGreaterThan(0);
    expect(
      data.cards.filter((card) => card.classIds.includes('*19')).length
    ).toBeGreaterThan(0);
    expect(
      data.cards.find(
        (card) =>
          card.day === 3 &&
          card.period === 1 &&
          card.subjectId === '*126' &&
          card.classIds.includes('*19')
      )
    ).toMatchObject({
      classroomIds: ['*15'],
      // Two teachers co-taught the same lesson, one row per teacher.
      teacherIds: ['*26', '*55'],
    });
  });

  test('still reads the 2012 export', async () => {
    const data = await parseAscFile(real2012Xml);

    expect(data.schedules).toHaveLength(0);
    expect(data.cards).toHaveLength(1783);
    expect(data.lessons.length).toBeGreaterThan(0);
    expect(data.classes.length).toBeGreaterThan(0);
    // Each 2012 card is resolved through its lesson, day included.
    const card = data.cards[0];
    expect(card?.classIds.length).toBeGreaterThan(0);
    expect(card?.subjectId).not.toBeNull();
    expect(card?.teacherIds.length).toBeGreaterThan(0);
    expect(card?.groupIds.length).toBeGreaterThan(0);
    expect(card?.day).toBeGreaterThanOrEqual(1);
    expect(card?.day).toBeLessThanOrEqual(5);
  });
});

describe('2012 day masks', () => {
  test('daysdef order comes from the days bitstring', () => {
    const data = parseAsc(`
      <timetable>
        <daysdefs>
          <daysdef id="a" name="Hétfő" short="Hé" days="10000"/>
          <daysdef id="b" name="Kedd" short="Ke" days="01000"/>
          <daysdef id="c" name="Szerda" short="Sz" days="00100"/>
        </daysdefs>
      </timetable>
    `);
    expect(data.days.map((row) => row.day)).toEqual([1, 2, 3]);
  });
});
