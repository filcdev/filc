import type {
  ImportKind,
  ImportPreviewResult,
  ImportRow,
} from '@filcdev/api/domains/timetable/base-import';
import { permissions } from '@filcdev/api/permissions';
import { normalizeEmail, normalizeName } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import { eq } from 'drizzle-orm';
import ExcelJS from 'exceljs';

import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import { building, classroom, classroomType } from '@/modules/campus/schema';
import { cohort, subject, teacher } from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { badRequest } from '@/utils/http';

const logger = getLogger(['chronos', 'timetable', 'import']);

const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MAX_IMPORT_ROWS = 5000;
const MAX_IMPORT_COLUMNS = 64;

type ImportTable = { headers: string[]; rows: string[][] };

/**
 * Header aliases, already accent- and case-folded by `headerKey`. The canonical
 * key on the left is what a preview row's `values` carries.
 */
const ALIASES: Record<ImportKind, Record<string, string[]>> = {
  subjects: {
    name: ['name', 'nev', 'megnevezes'],
    short: ['short', 'rovid', 'rovidites'],
  },
  classes: {
    headTeacher: ['headteacher', 'osztalyfonok'],
    name: ['name', 'osztaly'],
    short: ['short', 'rovid'],
    year: ['year', 'evfolyam'],
  },
  teachers: {
    email: ['email', 'e-mail'],
    firstName: ['firstname', 'vezeteknev', 'surname'],
    lastName: ['lastname', 'keresztnev', 'utonev', 'givenname', 'givennames'],
    name: ['name', 'nev'],
    short: ['short', 'rovid'],
  },
  rooms: {
    building: ['building', 'epulet'],
    capacity: ['capacity', 'ferohely'],
    name: ['name', 'terem'],
    short: ['short', 'rovid'],
    type: ['type', 'tipus'],
  },
};

function headerKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function aliasLookup(kind: ImportKind): Map<string, string> {
  const lookup = new Map<string, string>();
  for (const [field, aliases] of Object.entries(ALIASES[kind])) {
    for (const alias of aliases) {
      lookup.set(headerKey(alias), field);
    }
  }
  return lookup;
}

/** Excel-compatible delimited parser: doubled quotes and quoted newlines. */
function parseDelimited(text: string, delimiter: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];

    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (char === '\r') {
      if (source[i + 1] !== '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      }
    } else {
      cell += char;
    }
  }

  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'object' && 'text' in value) {
    return String((value as { text: unknown }).text ?? '');
  }
  if (typeof value === 'object' && 'result' in value) {
    return String((value as { result: unknown }).result ?? '');
  }
  return String(value);
}

async function parseWorkbook(file: File): Promise<string[][]> {
  const workbook = new ExcelJS.Workbook();
  // ExcelJS ships its own `Buffer extends ArrayBuffer` type; the runtime
  // accepts the ArrayBuffer Bun hands back, which the bundled typings reject.
  const load = workbook.xlsx.load as unknown as (
    data: ArrayBuffer
  ) => Promise<unknown>;
  await load(await file.arrayBuffer());
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw badRequest('The workbook has no worksheet.');
  }

  const rows: string[][] = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      cells[columnNumber - 1] = cellText(cell.value).trim();
    });
    rows.push(cells);
  });
  return rows;
}

async function readTable(input: {
  data: File;
  format: 'tsv' | 'csv' | 'xlsx';
}): Promise<ImportTable> {
  if (input.data.size > MAX_IMPORT_BYTES) {
    throw badRequest(
      `The import is ${input.data.size} bytes; the limit is ${MAX_IMPORT_BYTES} bytes.`
    );
  }

  const table =
    input.format === 'xlsx'
      ? await parseWorkbook(input.data)
      : parseDelimited(
          await input.data.text(),
          input.format === 'tsv' ? '\t' : ','
        );

  const headerIndex = table.findIndex((row) =>
    row.some((cell) => cell.trim() !== '')
  );
  if (headerIndex === -1) {
    throw badRequest('The import file is empty.');
  }

  const headers = table[headerIndex].map((cell) => cell.trim());
  const rows = table
    .slice(headerIndex + 1)
    .filter((row) => row.some((cell) => cell.trim() !== ''));

  const columnCount = Math.max(
    headers.length,
    ...rows.map((row) => row.length)
  );
  if (columnCount > MAX_IMPORT_COLUMNS) {
    throw badRequest(
      `The import has ${columnCount} columns; the limit is ${MAX_IMPORT_COLUMNS}.`
    );
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    throw badRequest(
      `The import has ${rows.length} rows; the limit is ${MAX_IMPORT_ROWS}.`
    );
  }

  return { headers, rows };
}

type MappedRow = { error: string | null; values: Record<string, string> };

function mapRows(kind: ImportKind, table: ImportTable): MappedRow[] {
  const lookup = aliasLookup(kind);
  const fields = table.headers.map((header) => lookup.get(headerKey(header)));

  if (!fields.includes('name')) {
    throw badRequest('The import has no name column.');
  }

  return table.rows.map((row) => {
    const values: Record<string, string> = {};
    for (const [index, field] of fields.entries()) {
      if (!field) {
        continue;
      }
      const value = (row[index] ?? '').trim();
      if (value) {
        values[field] = value;
      }
    }

    // A teacher's natural single-name column is surname first.
    if (kind === 'teachers' && values.name) {
      const [surname, ...given] = values.name.split(/\s+/);
      values.firstName ??= surname;
      values.lastName ??= given.join(' ');
    }

    return { error: null, values };
  });
}

function nameKey(firstName: string, lastName: string): string {
  return normalizeName(`${firstName} ${lastName}`);
}

function validateRow(
  kind: ImportKind,
  values: Record<string, string>,
  buildingNames: Set<string>
): string | null {
  if (!values.name && kind !== 'teachers') {
    return 'name is required';
  }

  switch (kind) {
    case 'classes': {
      if (!values.year) {
        return 'year is required';
      }
      if (!Number.isInteger(Number(values.year))) {
        return `year "${values.year}" is not a whole number`;
      }
      return null;
    }
    case 'rooms': {
      if (!values.building) {
        return 'building is required';
      }
      if (!buildingNames.has(normalizeName(values.building))) {
        return `unknown building "${values.building}"`;
      }
      if (values.capacity && !Number.isInteger(Number(values.capacity))) {
        return `capacity "${values.capacity}" is not a whole number`;
      }
      return null;
    }
    case 'teachers': {
      if (!values.firstName || !values.lastName) {
        return 'firstName and lastName are required';
      }
      return null;
    }
    default:
      return null;
  }
}

function duplicateKey(kind: ImportKind, values: Record<string, string>) {
  if (kind === 'teachers') {
    return nameKey(values.firstName ?? '', values.lastName ?? '');
  }
  return normalizeName(values.name ?? '');
}

type ReferenceRow = { id: string };

type TxOrDb =
  typeof db | Parameters<Parameters<(typeof db)['transaction']>[0]>[0];

async function loadReferences(tx: TxOrDb = db) {
  const [buildings, subjects, teachers, cohorts, rooms, roomTypes] =
    await Promise.all([
      tx.select({ id: building.id, name: building.name }).from(building),
      tx.select({ id: subject.id, name: subject.name }).from(subject),
      tx
        .select({
          firstName: teacher.firstName,
          id: teacher.id,
          lastName: teacher.lastName,
        })
        .from(teacher),
      tx
        .select({
          id: cohort.id,
          name: cohort.name,
          schoolYear: cohort.schoolYear,
        })
        .from(cohort),
      tx.select({ id: classroom.id, name: classroom.name }).from(classroom),
      tx
        .select({ id: classroomType.id, name: classroomType.name })
        .from(classroomType),
    ]);

  return {
    buildings,
    cohorts,
    rooms,
    roomTypes,
    subjects,
    teachers,
  };
}

type References = Awaited<ReturnType<typeof loadReferences>>;

function existingKey(kind: ImportKind, values: Record<string, string>): string {
  if (kind === 'classes') {
    return `${values.year ?? ''}\u0000${normalizeName(values.name ?? '')}`;
  }
  return duplicateKey(kind, values);
}

function existingMap(kind: ImportKind, references: References) {
  const map = new Map<string, ReferenceRow>();
  if (kind === 'subjects') {
    for (const row of references.subjects) {
      map.set(normalizeName(row.name), row);
    }
  } else if (kind === 'rooms') {
    for (const row of references.rooms) {
      map.set(normalizeName(row.name), row);
    }
  } else if (kind === 'teachers') {
    for (const row of references.teachers) {
      map.set(nameKey(row.firstName, row.lastName), row);
    }
  } else {
    for (const row of references.cohorts) {
      map.set(`${row.schoolYear}\u0000${normalizeName(row.name)}`, row);
    }
  }
  return map;
}

export const previewImport = base.timetable.import.preview
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }): Promise<ImportPreviewResult> => {
    const table = await readTable(input);
    const mapped = mapRows(input.kind, table);
    const references = await loadReferences();
    const buildingNames = new Set(
      references.buildings.map((row) => normalizeName(row.name))
    );
    const existing = existingMap(input.kind, references);

    const summary = { conflict: 0, existing: 0, invalid: 0, new: 0 };
    const seen = new Map<string, number>();
    const rows: ImportRow[] = mapped.map(({ values }, index) => {
      const line = index + 2;
      const error = validateRow(input.kind, values, buildingNames);

      if (error) {
        summary.invalid += 1;
        return {
          error: `Line ${line}: ${error}`,
          index,
          match: 'conflict',
          values,
        };
      }

      const key = duplicateKey(input.kind, values);
      const first = seen.get(key);
      if (first !== undefined) {
        summary.conflict += 1;
        return {
          error: `Line ${line}: duplicates line ${first + 2}`,
          index,
          match: 'conflict',
          values,
        };
      }
      seen.set(key, index);

      const match = existing.has(existingKey(input.kind, values))
        ? 'existing'
        : 'new';
      summary[match] += 1;
      return { error: null, index, match, values };
    });

    logger.info('timetable import preview', {
      format: input.format,
      kind: input.kind,
      requestId: context.requestId,
      summary,
    });

    return { rows, summary };
  });

export const commitImport = base.timetable.import.commit
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const result = await db.transaction(async (tx) => {
      const references = await loadReferences(tx);
      const existing = existingMap(input.kind, references);
      const buildingMap = new Map(
        references.buildings.map((row) => [normalizeName(row.name), row])
      );
      const buildingNames = new Set(buildingMap.keys());
      const teacherMap = new Map(
        references.teachers.map((row) => [
          nameKey(row.firstName, row.lastName),
          row,
        ])
      );
      const roomTypeMap = new Map(
        references.roomTypes.map((row) => [normalizeName(row.name), row])
      );

      let created = 0;
      let updated = 0;
      let skipped = 0;

      for (const row of input.rows) {
        if (row.match === 'conflict' || row.error) {
          skipped += 1;
          continue;
        }

        const values = row.values;
        const error = validateRow(input.kind, values, buildingNames);
        if (error) {
          skipped += 1;
          continue;
        }

        const key = existingKey(input.kind, values);
        const current = existing.get(key);

        if (input.kind === 'subjects') {
          const name = normalizeName(values.name);
          const short = normalizeName(values.short || values.name);
          if (current) {
            await tx
              .update(subject)
              .set({ name, short })
              .where(eq(subject.id, current.id));
            updated += 1;
          } else {
            const inserted = {
              id: crypto.randomUUID(),
              name,
              short,
            };
            await tx.insert(subject).values(inserted);
            existing.set(key, inserted);
            created += 1;
          }
          continue;
        }

        if (input.kind === 'teachers') {
          const firstName = normalizeName(values.firstName);
          const lastName = normalizeName(values.lastName);
          const short = normalizeName(
            values.short || `${firstName.charAt(0)}${lastName.charAt(0)}`
          );
          const emailInput = values.email?.trim();
          const email = emailInput ? normalizeEmail(emailInput) : undefined;
          if (emailInput && !email) {
            logger.warning(
              'timetable import dropped an invalid teacher email',
              {
                email: emailInput,
                requestId: context.requestId,
                row: row.index + 2,
              }
            );
          }

          if (current) {
            await tx
              .update(teacher)
              .set({
                firstName,
                lastName,
                short,
                ...(email === undefined ? {} : { email: email || null }),
              })
              .where(eq(teacher.id, current.id));
            updated += 1;
          } else {
            const inserted = {
              email: email || null,
              firstName,
              id: crypto.randomUUID(),
              lastName,
              short,
            };
            await tx.insert(teacher).values(inserted);
            existing.set(key, inserted);
            created += 1;
          }
          continue;
        }

        if (input.kind === 'classes') {
          const name = normalizeName(values.name);
          const schoolYear = Number(values.year);
          const short = normalizeName(values.short || values.name);
          const headTeacher = values.headTeacher
            ? teacherMap.get(normalizeName(values.headTeacher))
            : undefined;

          if (current) {
            await tx
              .update(cohort)
              .set({
                name,
                schoolYear,
                short,
                ...(headTeacher ? { teacherId: headTeacher.id } : {}),
              })
              .where(eq(cohort.id, current.id));
            updated += 1;
          } else {
            const inserted = {
              id: crypto.randomUUID(),
              name,
              schoolYear,
              short,
              teacherId: headTeacher?.id ?? null,
            };
            await tx.insert(cohort).values(inserted);
            existing.set(key, inserted);
            created += 1;
          }
          continue;
        }

        const name = normalizeName(values.name);
        const short = normalizeName(values.short || values.name);
        const roomBuilding = buildingMap.get(normalizeName(values.building));
        const capacity = values.capacity ? Number(values.capacity) : undefined;
        const roomType = values.type
          ? roomTypeMap.get(normalizeName(values.type))
          : undefined;

        if (current) {
          await tx
            .update(classroom)
            .set({
              building_id: roomBuilding?.id ?? '',
              name,
              short,
              ...(capacity === undefined ? {} : { capacity }),
              ...(roomType ? { type_id: roomType.id } : {}),
            })
            .where(eq(classroom.id, current.id));
          updated += 1;
        } else {
          const inserted = {
            building_id: roomBuilding?.id ?? '',
            capacity: capacity ?? null,
            id: crypto.randomUUID(),
            name,
            short,
            type_id: roomType?.id ?? null,
          };
          await tx.insert(classroom).values(inserted);
          existing.set(key, inserted);
          created += 1;
        }
      }

      return { created, skipped, updated };
    });

    logger.info('timetable import committed', {
      ...result,
      kind: input.kind,
      requestId: context.requestId,
    });

    return result;
  });
