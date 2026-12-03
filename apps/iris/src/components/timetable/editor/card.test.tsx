import { describe, expect, test } from 'bun:test';

import { buildModel } from '@filcdev/timetable';
import i18next from 'i18next';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';

import { Card, compareClass, stripeClass, weekClass } from './card';
import { colorFor, type EditorCard } from './editor-store';

await i18next.init({
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  lng: 'en',
  resources: { en: { translation: {} } },
});

const card = (overrides: Partial<EditorCard> = {}): EditorCard => ({
  capacity: false,
  cohort: '9A',
  color: '#336699',
  compare: null,
  dayId: 'd1',
  dayIndex: 0,
  dayLabel: 'Hétfő',
  ghost: false,
  hard: false,
  id: 'p1:c1',
  locked: false,
  noRoom: false,
  noTeacher: false,
  periodLabel: '1.',
  placementId: 'p1',
  requirementId: 'r1',
  room: 'R1',
  rowIndex: 0,
  rowKey: 'c1',
  soft: false,
  span: 1,
  start: 0,
  subject: 'Mat',
  teacher: 'T1',
  timeLabel: '08:00–08:45',
  title: 'Matematika · 9A · T1 · R1',
  week: 'all',
  ...overrides,
});

describe('timetable card', () => {
  test('stripes follow hard, capacity and no-room priority', () => {
    expect(stripeClass(card())).toBe('border-b-transparent');
    expect(stripeClass(card({ noRoom: true }))).toBe('border-b-white');
    expect(stripeClass(card({ capacity: true }))).toBe('border-b-purple-500');
    expect(
      stripeClass(card({ capacity: true, hard: true, noRoom: true }))
    ).toBe('border-b-destructive');
  });

  test('a card without a teacher turns pink and keeps a pink stripe', () => {
    expect(stripeClass(card({ noTeacher: true }))).toBe('border-b-pink-400');
    const markup = renderToStaticMarkup(
      <I18nextProvider i18n={i18next}>
        <Card
          card={card({ noTeacher: true, teacher: '' })}
          onHover={() => {}}
          view="class"
        />
      </I18nextProvider>
    );
    expect(markup).toContain('bg-pink-100');
    expect(markup).toContain('border-t-pink-400');
  });

  test('week badges use the A/B palette and compare outlines differ', () => {
    expect(weekClass('A')).toContain('bg-blue-500/15');
    expect(weekClass('B')).toContain('bg-violet-500/15');
    expect(compareClass('added')).toContain('outline-emerald-500');
    expect(compareClass('moved')).toContain('outline-amber-500');
    expect(compareClass('removed')).toContain('outline-dashed');
    expect(compareClass(null)).toBe('');
  });

  test('renders the week badge, lock and colour', () => {
    const markup = renderToStaticMarkup(
      <I18nextProvider i18n={i18next}>
        <Card
          card={card({ locked: true, week: 'A' })}
          onHover={() => {}}
          view="class"
        />
      </I18nextProvider>
    );

    expect(markup).toContain('>A<');
    expect(markup).toContain('timetable.timetable.card.locked');
    expect(markup).toContain('#336699');
    expect(markup).toContain('data-placement-id="p1"');
  });

  test('colour-by picks the teacher colour before the palette', () => {
    const model = buildModel({
      classroomTypes: [],
      classrooms: [],
      cohorts: [],
      constraints: [],
      days: [],
      divisions: [],
      groups: [],
      periods: [],
      placements: [],
      requirements: [],
      subjects: [],
      teachers: [
        {
          color: '#abcdef',
          firstName: 'Tanár',
          id: 't1',
          lastName: 'Egy',
          short: 'T1',
        },
      ],
      timeOff: [],
      weeks: [
        { id: 'w1', mask: '11', name: 'Minden hét', short: 'M' },
        { id: 'w2', mask: '10', name: 'A hét', short: 'A' },
        { id: 'w3', mask: '01', name: 'B hét', short: 'B' },
      ],
    });

    const placement = {
      classroomIds: [],
      cohortIds: [],
      dayDefinitionId: 'd1',
      groupIds: [],
      id: 'p1',
      locked: false,
      periodId: 'p1',
      requirementId: null,
      subjectId: null,
      teacherIds: ['t1'],
      weekDefinitionId: 'w1',
    };
    expect(colorFor(model, 'teacher', placement)).toBe('#abcdef');
  });
});
