import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';

import { call } from '@orpc/server';

import { USER_A } from './test-ids';

const sourceUrl =
  process.env.DATABASE_URL ??
  process.env.CHRONOS_DATABASE_URL ??
  process.env.TEST_DATABASE_URL;
const suite = sourceUrl ? describe : describe.skip;

let support: typeof import('./test-support');
let constraint: typeof import('./constraint');

beforeAll(async () => {
  if (!sourceUrl) {
    return;
  }
  const { ensureTestDatabase, testDatabaseUrl } = await import('./test-db');
  await ensureTestDatabase(sourceUrl, 'filc_test_constraint');
  process.env.CHRONOS_DATABASE_URL = testDatabaseUrl(
    sourceUrl,
    'filc_test_constraint'
  );
  support = await import('./test-support');
  await support.migrate();
  constraint = await import('./constraint');
});

beforeEach(async () => {
  if (support) {
    await support.truncateAll();
  }
});

const ctx = () => support.contextFor(USER_A, 'Alice');

const create = (overrides: Record<string, unknown> = {}) => ({
  enabled: true,
  kind: 'class.maxPerDay',
  note: null,
  params: { max: 1 },
  scopeIds: ['c1'],
  scopeType: 'class',
  strict: true,
  weekDefinitionId: null,
  ...overrides,
});

suite('timetable constraints (W3.2)', () => {
  test('create, list, update and delete one relation', async () => {
    await support.seedMiniSchool();

    const created = await call(constraint.createConstraint, create() as never, {
      context: ctx(),
    });
    expect(created).toMatchObject({
      enabled: true,
      kind: 'class.maxPerDay',
      scopeIds: ['c1'],
      strict: true,
    });

    const listed = await call(
      constraint.listConstraints,
      {},
      { context: ctx() }
    );
    expect(listed.items.map((item) => item.id)).toEqual([created.id]);

    const updated = await call(
      constraint.updateConstraint,
      { enabled: false, id: created.id } as never,
      { context: ctx() }
    );
    expect(updated.enabled).toBe(false);
    // A partial update must not inject the write defaults.
    expect(updated.strict).toBe(true);
    expect(updated.note).toBeNull();
    expect(updated.weekDefinitionId).toBeNull();

    const deleted = await call(
      constraint.deleteConstraint,
      { id: created.id },
      { context: ctx() }
    );
    expect(deleted).toEqual({ id: created.id });
    const empty = await call(
      constraint.listConstraints,
      {},
      { context: ctx() }
    );
    expect(empty.items).toEqual([]);
  });

  test('a partial update keeps the existing optional fields', async () => {
    await support.seedMiniSchool();
    const created = await call(
      constraint.createConstraint,
      create({
        note: 'keep me',
        strict: false,
        weekDefinitionId: 'w2',
      }) as never,
      { context: ctx() }
    );

    const updated = await call(
      constraint.updateConstraint,
      { enabled: false, id: created.id } as never,
      { context: ctx() }
    );
    expect(updated).toMatchObject({
      enabled: false,
      note: 'keep me',
      strict: false,
      weekDefinitionId: 'w2',
    });
  });

  test('scope rules: minFreePerPeriod is school-only and building takes class or teacher', async () => {
    await support.seedMiniSchool();

    await expect(
      call(
        constraint.createConstraint,
        create({
          kind: 'teacher.minFreePerPeriod',
          params: { min: 1 },
          scopeIds: ['t1'],
          scopeType: 'teacher',
        }) as never,
        { context: ctx() }
      )
    ).rejects.toMatchObject({ status: 400 });

    const school = await call(
      constraint.createConstraint,
      create({
        kind: 'teacher.minFreePerPeriod',
        params: { min: 1 },
        scopeIds: [],
        scopeType: 'school',
      }) as never,
      { context: ctx() }
    );
    expect(school.scopeType).toBe('school');

    for (const scopeType of ['class', 'teacher'] as const) {
      const row = await call(
        constraint.createConstraint,
        create({
          kind: 'building.maxPerDay',
          params: { max: 1 },
          scopeIds: [scopeType === 'class' ? 'c1' : 't1'],
          scopeType,
        }) as never,
        { context: ctx() }
      );
      expect(row.scopeType).toBe(scopeType);
    }
  });

  test('empty scope ids are rejected for non-school scopes', async () => {
    await support.seedMiniSchool();
    await expect(
      call(constraint.createConstraint, create({ scopeIds: [] }) as never, {
        context: ctx(),
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  test('unknown kinds, parameters, ranges and weeks are rejected', async () => {
    await support.seedMiniSchool();

    await expect(
      call(
        constraint.createConstraint,
        create({ kind: 'teacher.nope' }) as never,
        { context: ctx() }
      )
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      call(
        constraint.createConstraint,
        create({ params: { max: 1, extra: 2 } }) as never,
        { context: ctx() }
      )
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      call(
        constraint.createConstraint,
        create({ params: { max: -1 } }) as never,
        { context: ctx() }
      )
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      call(
        constraint.createConstraint,
        create({ weekDefinitionId: 'missing-week' }) as never,
        { context: ctx() }
      )
    ).rejects.toMatchObject({ status: 400 });
  });

  test('unknown scope ids are rejected instead of stored', async () => {
    await support.seedMiniSchool();
    await expect(
      call(
        constraint.createConstraint,
        create({ scopeIds: ['missing-class'] }) as never,
        { context: ctx() }
      )
    ).rejects.toMatchObject({ status: 400 });
  });

  test('an update is validated on the merged row', async () => {
    await support.seedMiniSchool();
    const created = await call(constraint.createConstraint, create() as never, {
      context: ctx(),
    });
    await expect(
      call(
        constraint.updateConstraint,
        { id: created.id, params: { max: -1 } } as never,
        { context: ctx() }
      )
    ).rejects.toMatchObject({ status: 400 });
  });

  test('list filters by kind, enabled and scope', async () => {
    await support.seedMiniSchool();
    const enabled = await call(constraint.createConstraint, create() as never, {
      context: ctx(),
    });
    const disabled = await call(
      constraint.createConstraint,
      create({
        enabled: false,
        kind: 'teacher.maxPerDay',
        scopeIds: ['t1'],
        scopeType: 'teacher',
      }) as never,
      { context: ctx() }
    );

    const byKind = await call(
      constraint.listConstraints,
      { kind: 'teacher.maxPerDay' },
      { context: ctx() }
    );
    expect(byKind.items.map((item) => item.id)).toEqual([disabled.id]);

    const byScope = await call(
      constraint.listConstraints,
      { scopeId: 'c1' },
      { context: ctx() }
    );
    expect(byScope.items.map((item) => item.id)).toEqual([enabled.id]);

    const disabledOnly = await call(
      constraint.listConstraints,
      { enabled: 'false' } as never,
      { context: ctx() }
    );
    expect(disabledOnly.items.map((item) => item.id)).toEqual([disabled.id]);

    const enabledOnly = await call(
      constraint.listConstraints,
      { enabled: 'true' } as never,
      { context: ctx() }
    );
    expect(enabledOnly.items.map((item) => item.id)).toEqual([enabled.id]);
  });
});
