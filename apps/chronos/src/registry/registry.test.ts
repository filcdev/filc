import { describe, expect, it } from 'bun:test';
import { fileURLToPath } from 'node:url';

import { appContract } from '@filcdev/api/contract';
import { MODULE_MANIFEST_FIELDS } from '@filcdev/kernel/module';

import { checkModuleBoundaries } from '../../scripts/boundaries';
import { collectSchemaOwnership } from '../../scripts/boundary-scanner';
import {
  extractedModulePackages,
  generatedModules,
  moduleManifests,
} from './generated-modules';

const ROOT_DIR = fileURLToPath(new URL('../../../../', import.meta.url));

describe('module registry', () => {
  it('passes manifest and extracted package boundary checks', () => {
    expect(checkModuleBoundaries()).toEqual([]);
  });

  it('keeps school structure and people tables owned by the school module', () => {
    const ownership = collectSchemaOwnership(ROOT_DIR);
    expect([...(ownership.tablesByModule.get('school') ?? [])].sort()).toEqual([
      'building',
      'classroom',
      'classroomType',
      'cohort',
      'cohortGroup',
      'teacher',
    ]);
    for (const moduleId of ['timetable', 'navigator', 'news']) {
      const tables = ownership.tablesByModule.get(moduleId) ?? new Set();
      for (const table of [
        'building',
        'classroom',
        'classroomType',
        'cohort',
        'cohortGroup',
        'teacher',
      ]) {
        expect(tables.has(table)).toBe(false);
      }
    }
    expect(ownership.tablesByModule.get('kiosk')?.has('kiosk')).toBe(true);
    expect(
      [...(ownership.tablesByModule.get('navigator') ?? [])].sort()
    ).toEqual([
      'navigatorCorridor',
      'navigatorLift',
      'navigatorStair',
      'navigatorTranslation',
    ]);
    expect(
      [...(ownership.tablesByModule.get('timetable') ?? [])].sort()
    ).toEqual([
      'cohortTimetableMtm',
      'dayDefinition',
      'lesson',
      'lessonCohortMTM',
      'movedLesson',
      'movedLessonLessonMTM',
      'period',
      'subject',
      'substitution',
      'substitutionLessonMTM',
      'termDefinition',
      'timetable',
      'userGroup',
      'weekDefinition',
    ]);
    expect(
      ownership.tablesByModule.get('news')?.has('announcementKioskMtm')
    ).toBe(true);
    expect(
      [...(ownership.tablesByModule.get('notifications') ?? [])].sort()
    ).toEqual(['fcmToken', 'notification']);
    expect(
      [...(ownership.tablesByModule.get('doorlock') ?? [])].sort()
    ).toEqual(['auditLog', 'card', 'cardDevice', 'device', 'deviceHealth']);
  });

  it('directs the news/kiosk dependency from news to kiosk', () => {
    const byId = new Map(
      moduleManifests.map((manifest) => [manifest.id, manifest])
    );
    expect(byId.get('kiosk')?.dependsOn).toEqual([]);
    expect(byId.get('navigator')?.dependsOn).toEqual([
      'school',
      'kiosk',
      'timetable',
    ]);
    expect(byId.get('notifications')?.dependsOn).toEqual([]);
    expect(byId.get('news')?.dependsOn).toEqual([
      'kiosk',
      'notifications',
      'school',
    ]);
    expect(byId.get('timetable')?.dependsOn).toEqual([
      'notifications',
      'school',
    ]);
    expect(byId.get('doorlock')?.dependsOn).toEqual(['notifications']);
  });

  it('covers every app router key exactly once', () => {
    const owned: string[] = moduleManifests.flatMap(
      (manifest) => manifest.routeKeys
    );
    expect(owned.sort()).toEqual(Object.keys(appContract).sort());
    expect(new Set(moduleManifests.map((manifest) => manifest.id)).size).toBe(
      moduleManifests.length
    );
  });

  it('has extracted package entries for every package manifest', () => {
    expect(extractedModulePackages.length).toBeGreaterThan(0);
    expect(extractedModulePackages).toBe(generatedModules);
    for (const entry of extractedModulePackages) {
      expect(moduleManifests).toContain(entry.manifest);
      expect(entry.id).toBe(entry.manifest.id);
      expect(entry.routeKeys).toEqual(entry.manifest.routeKeys);
      expect(entry.packageName).toBe(`@filcdev/module-${entry.directory}`);
      expect(typeof entry.hasEnv).toBe('boolean');
      expect(typeof entry.hasSchema).toBe('boolean');
    }
  });

  it('keeps generated metadata sorted by manifest id and deterministic', () => {
    const ids = generatedModules.map((entry) => entry.id);
    expect(ids).toEqual([...ids].sort((a, b) => a.localeCompare(b)));
  });

  it('gives every manifest the same canonical field set', () => {
    const expected = [...MODULE_MANIFEST_FIELDS].sort();
    for (const manifest of moduleManifests) {
      expect(Object.keys(manifest).sort()).toEqual(expected);
    }
  });
});
