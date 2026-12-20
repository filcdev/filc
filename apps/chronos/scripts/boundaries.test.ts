import { afterEach, describe, expect, it } from 'bun:test';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  applyBoundaryBaseline,
  checkShimRegistry,
  findShimCandidates,
  makeViolation,
  scanAppLocalModules,
  scanAppPassThroughReexports,
  scanAppUtilsGuardrail,
  scanFrontendModuleImports,
  scanModulePackageDirectory,
  scanWorkspacePackage,
  type ShimCandidate,
} from './boundary-scanner';
import {
  scaffoldModulePackage,
  validateScaffoldedPackage,
} from './module-scaffold';

const ROOT_DIR = fileURLToPath(new URL('../../../', import.meta.url));

const listFiles = (dir: string, prefix = ''): string[] => {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...listFiles(join(dir, entry.name), rel));
    } else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) {
      files.push(rel);
    }
  }
  return files.sort();
};

const tempRoots: string[] = [];

const makeTempRoot = () => {
  const root = mkdtempSync(join(tmpdir(), 'filc-boundaries-'));
  tempRoots.push(root);
  return root;
};

const write = (root: string, path: string, content: string) => {
  const fullPath = join(root, path);
  mkdirSync(join(fullPath, '..'), { recursive: true });
  writeFileSync(fullPath, content, 'utf8');
};

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

describe('boundary baseline ratchet', () => {
  it('fails on new violations while tolerating baselined ones', () => {
    const legacy = makeViolation(
      'cross-module-private',
      'packages/modules/a/src/router.ts',
      '@filcdev/module-b/schema',
      'legacy private import',
      'a'
    );
    const fresh = makeViolation(
      'cross-module-private',
      'packages/modules/a/src/new.ts',
      '@filcdev/module-b/schema',
      'new private import',
      'a'
    );
    const result = applyBoundaryBaseline([legacy, fresh], [legacy.key]);
    expect(result.newViolations.map((violation) => violation.key)).toEqual([
      fresh.key,
    ]);
    expect(
      result.baselinedViolations.map((violation) => violation.key)
    ).toEqual([legacy.key]);
  });

  it('reports stale baseline keys without failing current violations', () => {
    const current = makeViolation(
      'schema-leaf',
      'packages/modules/a/src/server/schema.ts',
      '@/features/auth/a',
      'legacy schema import',
      'a'
    );
    const result = applyBoundaryBaseline(
      [current],
      [current.key, 'old|packages/modules/b/src/server/schema.ts|x']
    );
    expect(result.newViolations).toEqual([]);
    expect(result.staleKeys).toEqual([
      'old|packages/modules/b/src/server/schema.ts|x',
    ]);
  });
});

describe('boundary scanner', () => {
  it('flags new module package alias/base imports and respects a baseline', () => {
    const root = makeTempRoot();
    const file = 'packages/modules/demo/src/router.ts';
    write(
      root,
      file,
      "import { base } from '@/orpc';\nexport const router = { base };\n"
    );
    const violations = scanModulePackageDirectory({
      directory: 'demo',
      moduleDeps: new Set(),
      moduleId: 'demo',
      packageName: '@filcdev/module-demo',
      rootDir: root,
    });
    const keys = violations.map((violation) => violation.key);
    expect(keys).toContain(`package-alias|${file}|@/orpc`);
    expect(keys).toContain(`module-app-base|${file}|@/orpc`);

    const baselined = applyBoundaryBaseline(
      violations,
      keys.filter((key) => key.startsWith('package-alias|'))
    );
    expect(baselined.newViolations.map((violation) => violation.rule)).toEqual([
      'module-app-base',
    ]);
  });

  it('allows kernel contract primitives in UI and mail templates to use React', () => {
    const root = makeTempRoot();
    const uiFile = 'packages/modules/demo/src/ui/nav.ts';
    const templateFile =
      'packages/modules/demo/src/mail/templates/email-layout.tsx';
    write(
      root,
      uiFile,
      "import { permissions } from '@filcdev/kernel/contracts/permissions';\nimport { useSession } from '@filcdev/kernel/auth/client';\nimport { avatarUrl } from '@filcdev/kernel/auth/avatar';\nexport const nav = [permissions, useSession, avatarUrl];\n"
    );
    write(
      root,
      templateFile,
      "import type { ReactNode } from 'react';\nexport const Layout = (p: { children: ReactNode }) => p.children;\n"
    );
    const violations = scanModulePackageDirectory({
      directory: 'demo',
      moduleDeps: new Set(),
      moduleId: 'demo',
      packageName: '@filcdev/module-demo',
      rootDir: root,
    });
    expect(violations).toEqual([]);
  });

  const campusSchema = [
    "import { pgTable, text } from 'drizzle-orm/pg-core';",
    "export const building = pgTable('building', { id: text('id').primaryKey() });",
  ].join('\n');

  const demoFkSchema = [
    "import { pgTable, text } from 'drizzle-orm/pg-core';",
    "import { building } from '@filcdev/module-campus/schema';",
    "export const demo = pgTable('demo', {",
    "  buildingId: text('building_id').references(() => building.id),",
    '});',
  ].join('\n');

  const scanDemo = (
    root: string,
    demoPath: string,
    options: {
      campusDependsOn?: readonly string[];
      demoDependsOn?: readonly string[];
    } = {}
  ) =>
    scanModulePackageDirectory({
      dependsOn: options.demoDependsOn ?? [],
      directory: 'demo',
      moduleDependsOn: new Map([
        ['demo', options.demoDependsOn ?? []],
        ['campus', options.campusDependsOn ?? []],
      ]),
      moduleDeps: new Set(['@filcdev/module-campus']),
      moduleId: 'demo',
      packageName: '@filcdev/module-demo',
      rootDir: root,
    }).filter((violation) => violation.file.endsWith(demoPath));

  const writePackageSchemaModule = (
    root: string,
    moduleId: string,
    schema: string
  ) => {
    const path = `packages/modules/${moduleId}/src/server/schema.ts`;
    write(root, path, schema);
    return path;
  };

  it('allows a cross-module FK to a declared dependsOn lower-layer module', () => {
    const root = makeTempRoot();
    writePackageSchemaModule(root, 'campus', campusSchema);
    const demoPath = writePackageSchemaModule(root, 'demo', demoFkSchema);
    const violations = scanDemo(root, demoPath, {
      campusDependsOn: [],
      demoDependsOn: ['campus'],
    });
    expect(violations).toEqual([]);
  });

  it('rejects upward, sibling, cyclic and unknown-owner FKs', () => {
    const upwardRoot = makeTempRoot();
    writePackageSchemaModule(upwardRoot, 'campus', campusSchema);
    const upwardPath = writePackageSchemaModule(
      upwardRoot,
      'demo',
      demoFkSchema
    );
    const upward = scanDemo(upwardRoot, upwardPath, {
      campusDependsOn: ['demo'],
    }).filter((v) => v.rule === 'cross-module-fk');
    expect(upward.map((v) => v.key)).toEqual([
      `cross-module-fk|${upwardPath}|@filcdev/module-campus/schema#campus#building`,
    ]);
    expect(upward[0]?.message).toContain('upward');

    const siblingRoot = makeTempRoot();
    writePackageSchemaModule(siblingRoot, 'campus', campusSchema);
    const siblingPath = writePackageSchemaModule(
      siblingRoot,
      'demo',
      demoFkSchema
    );
    const sibling = scanDemo(siblingRoot, siblingPath).filter(
      (v) => v.rule === 'cross-module-fk'
    );
    expect(sibling.map((v) => v.key)).toEqual([
      `cross-module-fk|${siblingPath}|@filcdev/module-campus/schema#campus#building`,
    ]);
    expect(sibling[0]?.message).toContain('sibling');

    const cyclicRoot = makeTempRoot();
    writePackageSchemaModule(cyclicRoot, 'campus', campusSchema);
    const cyclicPath = writePackageSchemaModule(
      cyclicRoot,
      'demo',
      demoFkSchema
    );
    const cyclic = scanDemo(cyclicRoot, cyclicPath, {
      campusDependsOn: ['demo'],
      demoDependsOn: ['campus'],
    }).filter((v) => v.rule === 'cross-module-fk');
    expect(cyclic.map((v) => v.key)).toEqual([
      `cross-module-fk|${cyclicPath}|@filcdev/module-campus/schema#campus#building`,
    ]);
    expect(cyclic[0]?.message).toContain('cyclic');

    const unknownRoot = makeTempRoot();
    writePackageSchemaModule(unknownRoot, 'campus', campusSchema);
    const unknownPath = writePackageSchemaModule(
      unknownRoot,
      'demo',
      demoFkSchema.replaceAll('building', 'missingTable')
    );
    const unknown = scanDemo(unknownRoot, unknownPath, {
      demoDependsOn: ['campus'],
    }).filter((v) => v.rule === 'cross-module-fk');
    expect(unknown.map((v) => v.key)).toEqual([
      `cross-module-fk|${unknownPath}|@filcdev/module-campus/schema#campus#missingTable`,
    ]);
    expect(unknown[0]?.message).toContain('cannot be determined');
  });

  it('rejects undeclared schema imports and FKs between package modules', () => {
    const root = makeTempRoot();
    write(root, 'packages/modules/campus/src/server/schema.ts', campusSchema);
    const demoPath = 'packages/modules/demo/src/server/schema.ts';
    write(root, demoPath, demoFkSchema);
    const violations = scanModulePackageDirectory({
      dependsOn: [],
      directory: 'demo',
      moduleDependsOn: new Map([
        ['demo', []],
        ['campus', []],
      ]),
      moduleDeps: new Set(),
      moduleId: 'demo',
      packageName: '@filcdev/module-demo',
      rootDir: root,
    });
    const keys = violations.map((violation) => violation.key);
    expect(keys).toContain(
      `schema-leaf|${demoPath}|@filcdev/module-campus/schema`
    );
    expect(keys).toContain(
      `cross-module-fk|${demoPath}|@filcdev/module-campus/schema#campus#building`
    );
  });

  it('allows leaf schema imports from drizzle and kernel database helpers', () => {
    const root = makeTempRoot();
    write(
      root,
      'packages/modules/demo/src/server/schema.ts',
      [
        "import { timestamps } from '@filcdev/kernel/database/helpers';",
        "import { user } from '@filcdev/kernel/database/schema/authentication';",
        "import { pgTable, uuid } from 'drizzle-orm/pg-core';",
        "export const demo = pgTable('demo', {",
        "  id: uuid('id').references(() => user.id),",
        '  ...timestamps,',
        '});',
      ].join('\n')
    );
    const violations = scanModulePackageDirectory({
      dependsOn: [],
      directory: 'demo',
      moduleDeps: new Set(),
      moduleId: 'demo',
      packageName: '@filcdev/module-demo',
      rootDir: root,
    });
    expect(violations).toEqual([]);
  });

  it('rejects app-local module manifests and features/core-admin', () => {
    const root = makeTempRoot();
    write(
      root,
      'apps/chronos/src/features/core-admin/roles/_manifest.ts',
      "export const rolesManifest = { dependsOn: [], id: 'roles', required: true, routeKeys: ['roles'] } as const;\n"
    );
    write(
      root,
      'apps/chronos/src/features/legacy/_manifest.ts',
      "export const legacyManifest = { dependsOn: [], id: 'legacy', required: false, routeKeys: [] } as const;\n"
    );
    const keys = scanAppLocalModules(root).map((violation) => violation.key);
    expect(keys).toContain(
      'app-local-module|apps/chronos/src/features/core-admin|directory-exists'
    );
    expect(keys).toContain(
      'app-local-module|apps/chronos/src/features/legacy/_manifest.ts|manifest'
    );
    expect(scanAppLocalModules(ROOT_DIR)).toEqual([]);
  });

  it('flags wildcard workspace package exports but accepts explicit ones', () => {
    const root = makeTempRoot();
    write(root, 'packages/demo/package.json', '{}');
    const wildcard = scanWorkspacePackage({
      directory: 'demo',
      exports: { './components/*': './src/components/*.tsx' },
      packageName: '@filcdev/demo',
      relativeDirectory: 'packages/demo',
      rootDir: root,
    });
    expect(wildcard.map((violation) => violation.key)).toEqual([
      'wildcard-export|packages/demo/package.json|./components/*',
    ]);

    const explicit = scanWorkspacePackage({
      directory: 'demo',
      exports: { './components/button': './src/components/button.tsx' },
      packageName: '@filcdev/demo',
      relativeDirectory: 'packages/demo',
      rootDir: root,
    });
    expect(explicit).toEqual([]);
  });

  it('keeps @filcdev/api, @filcdev/kernel auth and @filcdev/ui exports explicit', () => {
    for (const directory of ['api', 'kernel', 'ui']) {
      const relativeDirectory = `packages/${directory}`;
      const pkg = JSON.parse(
        readFileSync(join(ROOT_DIR, relativeDirectory, 'package.json'), 'utf8')
      ) as { exports?: Record<string, string>; name?: string };
      expect(
        scanWorkspacePackage({
          directory,
          exports: pkg.exports,
          packageName: pkg.name,
          relativeDirectory,
          rootDir: ROOT_DIR,
        })
      ).toEqual([]);
    }

    const apiPackage = JSON.parse(
      readFileSync(join(ROOT_DIR, 'packages/api/package.json'), 'utf8')
    ) as { exports: Record<string, string> };
    expect(Object.keys(apiPackage.exports).sort()).toEqual([
      './client',
      './contract',
    ]);
    expect(existsSync(join(ROOT_DIR, 'packages/api/src/domains'))).toBe(false);

    const kernelPackage = JSON.parse(
      readFileSync(join(ROOT_DIR, 'packages/kernel/package.json'), 'utf8')
    ) as { exports: Record<string, string> };
    for (const key of [
      './auth',
      './auth/avatar',
      './auth/client',
      './auth/server',
      './auth/avatars',
      './auth/audit',
    ]) {
      const target = kernelPackage.exports[key];
      expect(target).toBeTruthy();
      if (target) {
        expect(existsSync(join(ROOT_DIR, 'packages/kernel', target))).toBe(
          true
        );
      }
    }
    expect(existsSync(join(ROOT_DIR, 'packages/auth'))).toBe(false);

    const uiPackage = JSON.parse(
      readFileSync(join(ROOT_DIR, 'packages/ui/package.json'), 'utf8')
    ) as { exports: Record<string, string> };
    const uiExports = (dir: string) =>
      Object.keys(uiPackage.exports)
        .filter((key) => key.startsWith(`./${dir}/`))
        .sort();
    for (const dir of ['components', 'hooks', 'lib']) {
      const expected = listFiles(join(ROOT_DIR, 'packages/ui/src', dir))
        .map((file) => `./${dir}/${file.replace(/\.[^.]+$/, '')}`)
        .sort();
      expect(uiExports(dir)).toEqual(expected);
    }
  });

  it('only allows frontend apps to import module ui/schemas/locales', () => {
    const root = makeTempRoot();
    write(
      root,
      'apps/iris/src/page.ts',
      [
        "import { Page } from '@filcdev/module-demo/ui';",
        "import { router } from '@filcdev/module-demo/router';",
        'export { Page, router };',
      ].join('\n')
    );
    const violations = scanFrontendModuleImports(root, ['apps/iris/src']);
    expect(violations.map((violation) => violation.key)).toEqual([
      'frontend-module-import|apps/iris/src/page.ts|@filcdev/module-demo/router',
    ]);
  });
});

describe('app pass-through re-export guardrail', () => {
  const appRoots = ['apps/iris/src', 'apps/chronos/src'];

  it('flags pure re-export shims under apps with their targets', () => {
    const root = makeTempRoot();
    write(
      root,
      'apps/iris/src/components/foo.tsx',
      "export { Foo } from '@filcdev/iris-runtime/components/foo';\n"
    );
    write(
      root,
      'apps/iris/src/utils/bar.ts',
      "// temporary\nexport * from './baz';\n"
    );
    write(
      root,
      'apps/chronos/src/shim.ts',
      "export type { X } from '@/features/x';\nexport { y } from './y';\n"
    );
    const violations = scanAppPassThroughReexports(root, appRoots);
    expect(
      violations
        .map(({ file, rule }) => ({ file, rule }))
        .sort((a, b) => a.file.localeCompare(b.file))
    ).toEqual([
      { file: 'apps/chronos/src/shim.ts', rule: 'pass-through-reexport' },
      {
        file: 'apps/iris/src/components/foo.tsx',
        rule: 'pass-through-reexport',
      },
      { file: 'apps/iris/src/utils/bar.ts', rule: 'pass-through-reexport' },
    ]);
    expect(violations.map((violation) => violation.key)).toContain(
      'pass-through-reexport|apps/iris/src/components/foo.tsx|re-export:@filcdev/iris-runtime/components/foo'
    );
  });

  it('accepts genuine app modules and non-pure files that export helpers', () => {
    const root = makeTempRoot();
    write(
      root,
      'apps/iris/src/utils/orpc.ts',
      'export const orpc = { ready: true };\n'
    );
    write(
      root,
      'apps/iris/src/components/panel.tsx',
      "import { Button } from '@filcdev/ui/components/button';\nexport { Button };\n"
    );
    expect(scanAppPassThroughReexports(root, appRoots)).toEqual([]);
  });

  it('clears a registered shim path when module-shims.json lists it', () => {
    const root = makeTempRoot();
    const file = 'apps/iris/src/components/foo.tsx';
    write(root, file, "export * from '@filcdev/ui/components/button';\n");
    const registration = {
      owner: 'iris',
      path: file,
      removalCondition: 'drop when callers import button directly',
    };
    expect(scanAppPassThroughReexports(root, appRoots)).toHaveLength(1);
    expect(scanAppPassThroughReexports(root, appRoots, [registration])).toEqual(
      []
    );
  });
});

describe('app utils guardrail', () => {
  it('fails when apps/chronos/src/utils exists', () => {
    const root = makeTempRoot();
    write(
      root,
      'apps/chronos/src/utils/date.ts',
      'export const format = (date: Date) => date.toISOString();\n'
    );
    const violations = scanAppUtilsGuardrail(root);
    expect(violations.map((violation) => violation.key)).toEqual([
      'stray-utils|apps/chronos/src/utils|directory-exists',
    ]);
  });

  it('flags unlisted files in the iris utils directory', () => {
    const root = makeTempRoot();
    write(root, 'apps/iris/src/utils/orpc.ts', 'export const orpc = {};\n');
    write(root, 'apps/iris/src/utils/helper.ts', 'export const helper = 1;\n');
    write(root, 'apps/iris/src/utils/bucket.ts', 'export const bucket = 1;\n');
    const violations = scanAppUtilsGuardrail(root);
    expect(violations.map((violation) => violation.file).sort()).toEqual([
      'apps/iris/src/utils/bucket.ts',
      'apps/iris/src/utils/helper.ts',
    ]);
    expect(
      violations.every((violation) => violation.rule === 'stray-utils')
    ).toBe(true);
  });

  it('keeps the real repository clean of pass-through shims and stray utils', () => {
    expect(
      scanAppPassThroughReexports(ROOT_DIR, [
        'apps/iris/src',
        'apps/chronos/src',
      ])
    ).toEqual([]);
    expect(scanAppUtilsGuardrail(ROOT_DIR)).toEqual([]);
  });

  it('keeps generated registry files free of shim markers and server imports in Iris', () => {
    expect(
      scanFrontendModuleImports(ROOT_DIR, [
        'apps/iris/src',
        'packages/iris-runtime/src',
      ])
    ).toEqual([]);
    expect(
      findShimCandidates(ROOT_DIR, [
        'apps/chronos/src',
        'apps/iris/src',
        'packages',
      ])
    ).toEqual([]);
  });
});

describe('shim registry policy', () => {
  it('requires temporary shims to record owner and removal condition', () => {
    const root = makeTempRoot();
    const candidate: ShimCandidate = {
      file: 'apps/iris/src/shim.ts',
      reason: 're-export:@filcdev/api/domains/notifications',
    };
    write(root, candidate.file, 'export {};\n');

    expect(
      checkShimRegistry(root, [candidate], []).violations.map(
        (violation) => violation.rule
      )
    ).toEqual(['shim-unregistered']);

    expect(
      checkShimRegistry(
        root,
        [candidate],
        [{ owner: '', path: candidate.file, removalCondition: 'later' }]
      ).violations.map((violation) => violation.rule)
    ).toEqual(['shim-invalid']);

    expect(
      checkShimRegistry(
        root,
        [candidate],
        [
          {
            owner: 'platform',
            path: candidate.file,
            removalCondition: 'remove when module schemas land',
          },
        ]
      ).violations
    ).toEqual([]);
  });
});

describe('module scaffold helper', () => {
  it('dry-runs a golden module package skeleton without writing files', () => {
    const root = makeTempRoot();
    const result = scaffoldModulePackage({
      dryRun: true,
      id: 'demo',
      repoRoot: root,
      routeKeys: ['demo'],
    });
    const paths = result.files.map((file) => file.path.replace(`${root}/`, ''));
    expect(paths).toContain('packages/modules/demo/package.json');
    expect(paths).toContain('packages/modules/demo/tsconfig.json');
    expect(paths).toContain('packages/modules/demo/src/contract.ts');
    expect(paths).toContain('packages/modules/demo/src/manifest.ts');
    expect(paths).toContain('packages/modules/demo/src/public.ts');
    expect(paths).toContain('packages/modules/demo/src/router.ts');
    expect(paths).toContain('packages/modules/demo/src/runtime.ts');
    expect(paths).toContain('packages/modules/demo/src/locales/index.ts');
    expect(paths).toContain('packages/modules/demo/src/locales/en.json');
    expect(paths).toContain('packages/modules/demo/src/locales/hu.json');
    expect(paths).toContain('packages/modules/demo/src/ui/presentation.ts');
    expect(paths).toContain('packages/modules/demo/src/ui/routes.ts');
    expect(paths).toContain('packages/modules/demo/src/ui/nav.ts');
    expect(paths).toContain('packages/modules/demo/src/ui/settings.ts');
    expect(paths).toContain('packages/modules/demo/src/ui/kiosk-kind.ts');
    expect(paths).toContain('packages/modules/demo/src/manifest.test.ts');
    expect(paths.some((path) => path.includes('migrations'))).toBe(false);
    expect(existsSync(join(root, 'packages/modules/demo/package.json'))).toBe(
      false
    );
  });

  it('generates a package that passes golden skeleton validation', () => {
    const root = makeTempRoot();
    const result = scaffoldModulePackage({
      id: 'demo',
      repoRoot: root,
      routeKeys: ['demo'],
    });
    const packageDir = join(
      root,
      'packages',
      'modules',
      result.packageDirectory
    );
    expect(validateScaffoldedPackage(packageDir)).toEqual([]);
    const pkg = JSON.parse(
      readFileSync(join(packageDir, 'package.json'), 'utf8')
    ) as {
      exports: Record<string, string>;
      scripts: Record<string, string>;
    };
    expect(pkg.scripts.test).toBe('bun test');
    expect(pkg.exports['./runtime']).toBe('./src/runtime.ts');
    expect(pkg.exports['./ui/presentation']).toBe('./src/ui/presentation.ts');
    expect(pkg.exports['./ui/routes']).toBe('./src/ui/routes.ts');
    expect(pkg.exports['./ui/nav']).toBe('./src/ui/nav.ts');
    expect(pkg.exports['./ui/settings']).toBe('./src/ui/settings.ts');
    expect(pkg.exports['./ui/kiosk-kind']).toBe('./src/ui/kiosk-kind.ts');
    const violations = scanModulePackageDirectory({
      dependsOn: [],
      directory: 'demo',
      moduleDeps: new Set(),
      moduleId: 'demo',
      packageName: '@filcdev/module-demo',
      rootDir: root,
    });
    expect(violations).toEqual([]);
  });
});
