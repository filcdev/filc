import { afterEach, describe, expect, it } from 'bun:test';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  scaffoldModulePackage,
  validateScaffoldedPackage,
} from './module-scaffold';
import { planModuleSync, syncModules } from './modules-sync';
import { runScaffoldModuleCli } from './scaffold-module';

const ROOT_DIR = fileURLToPath(new URL('../../../', import.meta.url));

const tempRoots: string[] = [];

const makeTempRoot = () => {
  const root = mkdtempSync(join(tmpdir(), 'filc-modules-sync-'));
  tempRoots.push(root);
  return root;
};

const write = (root: string, path: string, content: string) => {
  const fullPath = join(root, path);
  mkdirSync(join(fullPath, '..'), { recursive: true });
  writeFileSync(fullPath, content, 'utf8');
};

const writeTargetPackages = (root: string) => {
  for (const path of [
    'packages/api/package.json',
    'apps/chronos/package.json',
    'apps/iris/package.json',
  ]) {
    write(
      root,
      path,
      `${JSON.stringify(
        {
          name: `@test/${path.split('/').slice(0, -1).join('-')}`,
          private: true,
          dependencies: {
            '@filcdev/module-stale': 'workspace:*',
            '@orpc/contract': 'catalog:',
          },
        },
        null,
        2
      )}\n`
    );
  }
};

const writeModule = (
  root: string,
  directory: string,
  options: {
    contractExports: string[];
    env?: boolean;
    id: string;
    routeKeys: string[];
    routerExports: string[];
    runtime?: boolean;
    schema?: boolean;
  }
) => {
  const pkgName = `@filcdev/module-${directory}`;
  const exports: Record<string, string> = {
    './contract': './src/contract.ts',
    './locales': './src/locales/index.ts',
    './manifest': './src/manifest.ts',
    './public': './src/public.ts',
    './router': './src/router.ts',
    './ui/presentation': './src/ui/presentation.ts',
  };
  if (options.schema) {
    exports['./schema'] = './src/server/schema.ts';
  }
  if (options.env) {
    exports['./env'] = './src/env.ts';
  }
  if (options.runtime) {
    exports['./runtime'] = './src/runtime.ts';
  }
  write(
    root,
    `packages/modules/${directory}/package.json`,
    `${JSON.stringify(
      {
        name: pkgName,
        private: true,
        type: 'module',
        exports,
      },
      null,
      2
    )}\n`
  );
  write(
    root,
    `packages/modules/${directory}/src/manifest.ts`,
    [
      "import type { ModuleManifest } from '@filcdev/kernel/module';",
      `export const ${directory.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())}Module = {`,
      `  dependsOn: [],`,
      `  id: '${options.id}',`,
      `  required: false,`,
      `  routeKeys: ${JSON.stringify(options.routeKeys)},`,
      `} as const satisfies ModuleManifest;`,
      '',
    ].join('\n')
  );
  const camel = options.id.replace(/-([a-z])/g, (_, c: string) =>
    c.toUpperCase()
  );
  write(
    root,
    `packages/modules/${directory}/src/ui/presentation.ts`,
    [
      "import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';",
      "import { Blocks } from 'lucide-react';",
      `export const ${camel}Presentation = {`,
      `  descriptionKey: 'modules.${options.id}.description',`,
      '  icon: Blocks,',
      `  nameKey: 'modules.${options.id}.name',`,
      '} as const satisfies ModulePresentation;',
      '',
    ].join('\n')
  );
  write(
    root,
    `packages/modules/${directory}/src/locales/index.ts`,
    "import en from './en.json';\nimport hu from './hu.json';\n\nexport default { en, hu };\n"
  );
  for (const lng of ['en', 'hu'] as const) {
    write(
      root,
      `packages/modules/${directory}/src/locales/${lng}.json`,
      `${JSON.stringify(
        {
          modules: {
            [options.id]: {
              description: `${lng} description for ${options.id}`,
              name: options.id,
            },
          },
        },
        null,
        2
      )}\n`
    );
  }
  write(root, `packages/modules/${directory}/src/public.ts`, 'export {};\n');
  write(
    root,
    `packages/modules/${directory}/src/contract.ts`,
    `${options.contractExports.map((name) => `export const ${name} = {};`).join('\n')}\n`
  );
  write(
    root,
    `packages/modules/${directory}/src/router.ts`,
    `${options.routerExports.map((name) => `export const ${name} = {};`).join('\n')}\n`
  );
  if (options.schema) {
    write(
      root,
      `packages/modules/${directory}/src/server/schema.ts`,
      `export const ${options.id.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())}Schema = {};\n`
    );
  }
  if (options.env) {
    write(
      root,
      `packages/modules/${directory}/src/env.ts`,
      `export const ${options.id.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())}EnvFragment = {};\n`
    );
  }
  if (options.runtime) {
    write(
      root,
      `packages/modules/${directory}/src/runtime.ts`,
      [
        "import type { ModuleRuntime } from '@filcdev/kernel/module';",
        `export const ${camel}Runtime = {} satisfies ModuleRuntime;`,
        '',
      ].join('\n')
    );
  }
};

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

const writeUiModule = (
  root: string,
  directory: string,
  id: string,
  options: {
    extraExports?: Record<string, string>;
    kioskKind?: string;
    navUrl?: string;
    routePath?: string;
    settingsId?: string;
    withRoutes?: boolean;
  } = {}
) => {
  writeModule(root, directory, {
    contractExports: [
      `${id.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())}Contract`,
    ],
    id,
    routeKeys: [id.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())],
    routerExports: [
      `${id.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())}Router`,
    ],
  });
  const pkgPath = `packages/modules/${directory}/package.json`;
  const pkg = JSON.parse(readFileSync(join(root, pkgPath), 'utf8')) as {
    exports: Record<string, string>;
  };
  const routePath = options.routePath ?? `/admin/${id}`;
  const navUrl = options.navUrl ?? routePath;
  const settingsId = options.settingsId ?? 'groups';
  const navOrder = id === 'alpha' ? 10 : 20;
  const settingsOrder = id === 'alpha' ? 1 : 2;
  if (options.withRoutes !== false) {
    pkg.exports['./ui/routes'] = './src/ui/routes.ts';
    write(
      root,
      `packages/modules/${directory}/src/ui/routes.ts`,
      [
        "import type { IrisModuleRouteDescriptor } from '@filcdev/iris-runtime/routes';",
        "const alphaAdminRoute = (parent: unknown) => ({ options: { path: '${routePath}' }, parent });",
        "const alphaSelfRoute = (parent: unknown) => ({ options: { path: '/${id}' }, parent });",
        'export const moduleRoutes = [',
        `  { layout: 'admin', route: alphaAdminRoute },`,
        `  { layout: 'private', route: alphaSelfRoute, shell: 'navbar' },`,
        '] as const satisfies readonly IrisModuleRouteDescriptor[];',
        '',
      ]
        .join('\n')
        .replaceAll('${routePath}', routePath)
        .replaceAll('${id}', id)
    );
  }
  pkg.exports['./ui/nav'] = './src/ui/nav.ts';
  write(
    root,
    `packages/modules/${directory}/src/ui/nav.ts`,
    [
      'const Icon = () => null;',
      'const loadThing = () => Promise.resolve({ default: () => null });',
      'export const moduleNav = {',
      '  adminSections: [',
      '    {',
      "      id: 'management',",
      "      labelKey: 'admin.management',",
      '      order: 50,',
      '      items: [',
      `        { icon: Icon, moduleId: '${id}', order: ${navOrder}, titleKey: '${id}.title', url: '${navUrl}' },`,
      '      ],',
      '    },',
      '  ],',
      '  navbarActions: [',
      `    { id: '${id}-action', load: loadThing, order: ${id === 'alpha' ? 10 : 20}, signedInOnly: true },`,
      '  ],',
      '  navbarItems: [',
      `    { icon: Icon, moduleId: '${id}', order: ${navOrder}, titleKey: '${id}.nav', url: '/${id}' },`,
      '  ],',
      '} as const;',
      '',
    ].join('\n')
  );
  pkg.exports['./ui/settings'] = './src/ui/settings.ts';
  write(
    root,
    `packages/modules/${directory}/src/ui/settings.ts`,
    [
      'const Icon = () => null;',
      'const Pane = () => null;',
      'export const moduleSettings = [',
      `  { component: Pane, icon: Icon, id: '${settingsId}', labelKey: '${id}.settings', order: ${settingsOrder} },`,
      '] as const;',
      '',
    ].join('\n')
  );
  if (options.kioskKind ?? id) {
    pkg.exports['./ui/kiosk-kind'] = './src/ui/kiosk-kind.ts';
    write(
      root,
      `packages/modules/${directory}/src/ui/kiosk-kind.ts`,
      [
        'const ConfigFields = () => null;',
        `export const ${directory}Kind = {`,
        '  ConfigFields,',
        '  emptyConfig: {},',
        `  kind: '${options.kioskKind ?? id}',`,
        `  labelKey: '${id}.kind',`,
        '  parseConfig: () => ({ success: false }),',
        '};',
        `export const moduleKioskKinds = [${directory}Kind] as const;`,
        '',
      ].join('\n')
    );
  }
  write(root, pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
};

describe('module registry sync', () => {
  it('generates deterministic sorted maps with fallback route-key exports', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    writeModule(root, 'zeta', {
      contractExports: ['zetaContract'],
      env: true,
      id: 'zeta',
      routeKeys: ['zeta'],
      routerExports: ['zetaRouter'],
      schema: true,
    });
    writeModule(root, 'school', {
      contractExports: ['schoolContract'],
      id: 'school',
      routeKeys: ['cohort'],
      routerExports: ['schoolRouter'],
    });
    writeModule(root, 'health', {
      contractExports: ['pingContract', 'healthContract'],
      id: 'health',
      routeKeys: ['ping', 'health'],
      routerExports: ['pingRouter', 'healthRouter'],
    });

    const plan = await planModuleSync(root);
    const byPath = new Map(plan.files.map((file) => [file.path, file.content]));
    const contractFile = byPath.get('packages/api/src/contract/generated.ts');
    const chronosFile = byPath.get(
      'apps/chronos/src/registry/generated-modules.ts'
    );
    expect(contractFile).toBeString();
    expect(chronosFile).toBeString();

    const contractText = contractFile ?? '';
    expect(contractText).toContain('Do not edit by hand');
    expect(contractText.indexOf('health: healthContract')).toBeLessThan(
      contractText.indexOf('cohort: schoolContract')
    );
    expect(contractText.indexOf('cohort: schoolContract')).toBeLessThan(
      contractText.indexOf('zeta: zetaContract')
    );
    expect(contractText.indexOf('health: healthContract')).toBeLessThan(
      contractText.indexOf('ping: pingContract')
    );

    const chronosText = chronosFile ?? '';
    expect(chronosText).toContain("id: 'health'");
    expect(chronosText).toContain("id: 'school'");
    expect(chronosText).toContain("id: 'zeta'");
    expect(chronosText.indexOf("id: 'health'")).toBeLessThan(
      chronosText.indexOf("id: 'school'")
    );
    expect(chronosText.indexOf("id: 'school'")).toBeLessThan(
      chronosText.indexOf("id: 'zeta'")
    );
    expect(chronosText).toContain('hasEnv: true');
    expect(
      byPath.get('apps/chronos/src/registry/generated-schemas.ts')
    ).toContain('...zetaSchema');
    expect(byPath.get('apps/chronos/src/registry/generated-env.ts')).toContain(
      'zetaEnvFragment'
    );

    const runtimeFile = byPath.get(
      'apps/chronos/src/registry/generated-runtime.ts'
    );
    expect(runtimeFile).toBeString();
    expect(runtimeFile).toContain('as const satisfies readonly');
    expect(runtimeFile).not.toContain('zetaRuntime');
    expect(chronosText).toContain('hasRuntime: false');

    const apiPkg = JSON.parse(
      byPath.get('packages/api/package.json') ?? '{}'
    ) as { dependencies: Record<string, string> };
    const moduleDeps = Object.keys(apiPkg.dependencies).filter((name) =>
      name.startsWith('@filcdev/module-')
    );
    expect(moduleDeps).toEqual([
      '@filcdev/module-health',
      '@filcdev/module-school',
      '@filcdev/module-zeta',
    ]);
    expect(
      moduleDeps.every((name) => apiPkg.dependencies[name] === 'workspace:*')
    ).toBe(true);
    expect(apiPkg.dependencies['@orpc/contract']).toBe('catalog:');

    expect(plan.stale).toContain('packages/api/src/contract/generated.ts');
    for (const file of plan.files) {
      if (!file.path.endsWith('.json')) {
        expect(file.content).toContain('Do not edit by hand');
      }
    }
    await syncModules({ repoRoot: root });
    expect((await planModuleSync(root)).stale).toEqual([]);

    const written = await syncModules({ check: true, repoRoot: root });
    expect(written.written).toEqual([]);
    writeFileSync(
      join(root, 'packages/api/src/contract/generated.ts'),
      '// changed\n',
      'utf8'
    );
    const staleCheck = await syncModules({ check: true, repoRoot: root });
    expect(staleCheck.plan.stale).toEqual([
      'packages/api/src/contract/generated.ts',
    ]);
    expect(
      readFileSync(join(root, 'packages/api/src/contract/generated.ts'), 'utf8')
    ).toBe('// changed\n');
  });

  it('discovers optional runtime descriptors and emits generated runtime entries', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    writeModule(root, 'alpha', {
      contractExports: ['alphaContract'],
      id: 'alpha',
      routeKeys: ['alpha'],
      routerExports: ['alphaRouter'],
      runtime: true,
    });
    writeModule(root, 'beta', {
      contractExports: ['betaContract'],
      id: 'beta',
      routeKeys: ['beta'],
      routerExports: ['betaRouter'],
    });

    const plan = await planModuleSync(root);
    const byPath = new Map(plan.files.map((file) => [file.path, file.content]));
    const modulesFile = byPath.get(
      'apps/chronos/src/registry/generated-modules.ts'
    );
    expect(modulesFile).toContain('hasRuntime: true');
    expect(modulesFile).toContain('hasRuntime: false');

    const runtimeFile = byPath.get(
      'apps/chronos/src/registry/generated-runtime.ts'
    );
    expect(runtimeFile).toContain(
      "import { alphaRuntime } from '@filcdev/module-alpha/runtime';"
    );
    expect(runtimeFile).toContain("id: 'alpha'");
    expect(runtimeFile).toContain('runtime: alphaRuntime');
    expect(runtimeFile).not.toContain('beta');
    expect(runtimeFile).toContain(
      '] as const satisfies readonly { id: string; runtime: ModuleRuntime }[];'
    );
  });

  it('rejects runtime files without a single *Runtime descriptor export', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    writeModule(root, 'broken-runtime', {
      contractExports: ['brokenRuntimeContract'],
      id: 'broken-runtime',
      routeKeys: ['brokenRuntime'],
      routerExports: ['brokenRuntimeRouter'],
      runtime: true,
    });
    write(
      root,
      'packages/modules/broken-runtime/src/runtime.ts',
      'export const notADescriptor = {};\n'
    );
    await expect(planModuleSync(root)).rejects.toThrow(
      /runtime file must export exactly one \*Runtime descriptor/
    );
  });

  it('wires a freshly scaffolded module through CLI sync and Iris registry', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    const nodeModules = join(root, 'node_modules');
    mkdirSync(nodeModules, { recursive: true });
    const links: Record<string, string> = {
      '@filcdev/iris-runtime': join(ROOT_DIR, 'packages/iris-runtime'),
      '@filcdev/kernel': join(ROOT_DIR, 'packages/kernel'),
      '@filcdev/tsconfig': join(ROOT_DIR, 'packages/tsconfig'),
      '@orpc/contract': join(
        ROOT_DIR,
        'apps/chronos/node_modules/@orpc/contract'
      ),
      '@orpc/server': join(ROOT_DIR, 'apps/chronos/node_modules/@orpc/server'),
      '@tanstack/react-router': join(
        ROOT_DIR,
        'packages/modules/bug-report/node_modules/@tanstack/react-router'
      ),
      '@types/bun': join(
        ROOT_DIR,
        'packages/modules/bug-report/node_modules/@types/bun'
      ),
      '@types/react': join(
        ROOT_DIR,
        'packages/modules/bug-report/node_modules/@types/react'
      ),
      'bun-types': join(
        ROOT_DIR,
        'node_modules/.bun/bun-types@1.5.0/node_modules/bun-types'
      ),
      'lucide-react': join(ROOT_DIR, 'apps/iris/node_modules/lucide-react'),
      react: join(ROOT_DIR, 'apps/iris/node_modules/react'),
    };
    for (const [name, target] of Object.entries(links)) {
      const destination = join(nodeModules, name);
      mkdirSync(join(destination, '..'), { recursive: true });
      symlinkSync(target, destination, 'dir');
    }
    const output: string[] = [];
    const io = {
      stderr: (text: string) => output.push(text),
      stdout: (text: string) => output.push(text),
    };

    const dryRun = await runScaffoldModuleCli(
      ['demo', '--route-key', 'demo', '--dry-run'],
      { ...io, repoRoot: root }
    );
    expect(dryRun).toBe(0);
    expect(
      existsSync(join(root, 'packages/modules/demo/src/manifest.ts'))
    ).toBe(false);
    expect(output.join('')).toContain(
      'would write packages/modules/demo/src/ui/routes.ts'
    );

    const realRun = await runScaffoldModuleCli(
      ['demo', '--route-key', 'demo'],
      { ...io, repoRoot: root }
    );
    expect(realRun).toBe(0);
    expect(output.join('')).toContain('synced ');

    const packageDir = join(root, 'packages/modules/demo');
    expect(validateScaffoldedPackage(packageDir)).toEqual([]);
    const scaffoldFiles = [
      'src/manifest.ts',
      'src/contract.ts',
      'src/router.ts',
      'src/public.ts',
      'src/runtime.ts',
      'src/ui/presentation.ts',
      'src/ui/routes.ts',
      'src/ui/nav.ts',
      'src/ui/settings.ts',
      'src/ui/kiosk-kind.ts',
      'src/ui/page.tsx',
      'src/locales/en.json',
      'src/locales/hu.json',
    ];
    for (const relativePath of scaffoldFiles) {
      expect(existsSync(join(packageDir, relativePath))).toBe(true);
    }

    const contractText = readFileSync(
      join(root, 'packages/api/src/contract/generated.ts'),
      'utf8'
    );
    const chronosText = readFileSync(
      join(root, 'apps/chronos/src/registry/generated-modules.ts'),
      'utf8'
    );
    const routersText = readFileSync(
      join(root, 'apps/chronos/src/registry/generated-routers.ts'),
      'utf8'
    );
    const runtimeText = readFileSync(
      join(root, 'apps/chronos/src/registry/generated-runtime.ts'),
      'utf8'
    );
    const presentationsText = readFileSync(
      join(root, 'apps/iris/src/generated/module-presentations.ts'),
      'utf8'
    );
    const localesText = readFileSync(
      join(root, 'apps/iris/src/generated/module-locales.ts'),
      'utf8'
    );
    const routesText = readFileSync(
      join(root, 'apps/iris/src/generated/module-routes.ts'),
      'utf8'
    );
    const navText = readFileSync(
      join(root, 'apps/iris/src/generated/module-nav.ts'),
      'utf8'
    );
    const sourcesText = readFileSync(
      join(root, 'apps/iris/src/generated/module-sources.css'),
      'utf8'
    );
    expect(contractText).toContain('demo: demoContract');
    expect(contractText).toContain(
      "import { demoContract } from '@filcdev/module-demo/contract';"
    );
    expect(routersText).toContain('demo: demoRouter');
    expect(chronosText).toContain('demoModule');
    expect(chronosText).toContain('hasRuntime: true');
    expect(runtimeText).toContain('demoRuntime');
    expect(presentationsText).toContain(
      "import { demoPresentation as demoModulePresentation } from '@filcdev/module-demo/ui/presentation';"
    );
    expect(localesText).toContain(
      "import demoLocales from '@filcdev/module-demo/locales';"
    );
    expect(routesText).toContain(
      "import { moduleRoutes as demoModuleRoutes } from '@filcdev/module-demo/ui/routes';"
    );
    expect(navText).toContain(
      "import { moduleNav as demoModuleNav } from '@filcdev/module-demo/ui/nav';"
    );
    expect(sourcesText).toContain(
      "@source '../../../../packages/modules/demo/src/ui';"
    );
    const irisPkg = JSON.parse(
      readFileSync(join(root, 'apps/iris/package.json'), 'utf8')
    ) as { dependencies: Record<string, string> };
    expect(irisPkg.dependencies['@filcdev/module-demo']).toBe('workspace:*');
    for (const target of [
      'apps/chronos/package.json',
      'packages/api/package.json',
    ]) {
      const pkg = JSON.parse(readFileSync(join(root, target), 'utf8')) as {
        dependencies: Record<string, string>;
      };
      expect(pkg.dependencies['@filcdev/module-demo']).toBe('workspace:*');
    }

    expect((await planModuleSync(root)).stale).toEqual([]);
    const typecheck = Bun.spawnSync(
      [
        join(ROOT_DIR, 'node_modules/.bin/tsc'),
        '--noEmit',
        '-p',
        join(packageDir, 'tsconfig.json'),
      ],
      { cwd: packageDir, stderr: 'pipe', stdout: 'pipe' }
    );
    expect(
      typecheck.exitCode,
      `${typecheck.stdout.toString()}${typecheck.stderr.toString()}`
    ).toBe(0);
  });

  it('reports stale generated files from a scaffolded module until synced', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    scaffoldModulePackage({ id: 'late', repoRoot: root, routeKeys: ['late'] });
    const before = await planModuleSync(root);
    expect(before.stale).toContain('packages/api/src/contract/generated.ts');
    expect(before.stale).toContain(
      'apps/chronos/src/registry/generated-modules.ts'
    );
    const staleCheck = await syncModules({ check: true, repoRoot: root });
    expect(staleCheck.written).toEqual([]);
    expect(staleCheck.plan.stale.length).toBeGreaterThan(0);
    await syncModules({ repoRoot: root });
    expect((await planModuleSync(root)).stale).toEqual([]);
  });

  it('rejects route keys without a matching contract export', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    writeModule(root, 'broken', {
      contractExports: ['firstContract', 'secondContract'],
      id: 'broken',
      routeKeys: ['broken'],
      routerExports: ['brokenRouter'],
    });
    await expect(planModuleSync(root)).rejects.toThrow(
      /route key "broken" does not match a Contract export/
    );
  });
});

describe('central composition smoke check', () => {
  it('keeps central composition files free of manual module imports', () => {
    for (const relativePath of [
      'packages/api/src/contract/index.ts',
      'apps/chronos/src/router.ts',
      'apps/chronos/src/registry/index.ts',
      'apps/chronos/src/registry/extensions.ts',
      'apps/chronos/src/registry/preferences.ts',
      'apps/chronos/src/registry/auth-hooks.ts',
      'apps/chronos/src/registry/runtime.ts',
      'apps/chronos/src/env-config.ts',
    ]) {
      const source = readFileSync(join(ROOT_DIR, relativePath), 'utf8');
      expect(source).not.toContain('@filcdev/module-');
      expect(source).toMatch(/generated/);
    }
  });

  it('consumes generated Iris registries from the app shell', () => {
    const consumers: Array<[string, RegExp]> = [
      ['apps/iris/src/router.tsx', /generated\/configure/],
      ['apps/iris/src/router.tsx', /generated\/module-routes/],
      ['apps/iris/src/components/admin/sidebar.tsx', /generated\/module-nav/],
      ['apps/iris/src/components/navbar.tsx', /generated\/module-nav/],
      [
        'apps/iris/src/components/settings-dialog.tsx',
        /generated\/module-settings/,
      ],
      ['apps/iris/src/utils/i18n.ts', /generated\/module-locales/],
      ['apps/iris/src/global.css', /generated\/module-sources\.css/],
    ];
    for (const [relativePath, pattern] of consumers) {
      const source = readFileSync(join(ROOT_DIR, relativePath), 'utf8');
      expect(source, relativePath).toMatch(pattern);
    }
  });
});

describe('module UI registry generation', () => {
  it('discovers presentations, locales, routes, nav, settings, kiosk kinds and CSS sources', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    writeUiModule(root, 'alpha', 'alpha');
    writeModule(root, 'backend-only', {
      contractExports: ['backendOnlyContract'],
      id: 'backend-only',
      routeKeys: ['backendOnly'],
      routerExports: ['backendOnlyRouter'],
    });

    const plan = await planModuleSync(root);
    const byPath = new Map(plan.files.map((file) => [file.path, file.content]));

    expect(
      byPath.get('apps/iris/src/generated/module-presentations.ts')
    ).toContain(
      "import { alphaPresentation as alphaModulePresentation } from '@filcdev/module-alpha/ui/presentation';"
    );
    expect(
      byPath.get('apps/iris/src/generated/module-presentations.ts')
    ).toContain("'backend-only': backendOnlyModulePresentation");
    expect(byPath.get('apps/iris/src/generated/module-locales.ts')).toContain(
      "import alphaLocales from '@filcdev/module-alpha/locales';"
    );
    expect(byPath.get('apps/iris/src/generated/module-routes.ts')).toContain(
      "import { moduleRoutes as alphaModuleRoutes } from '@filcdev/module-alpha/ui/routes';"
    );
    expect(byPath.get('apps/iris/src/generated/module-nav.ts')).toContain(
      "import { moduleNav as alphaModuleNav } from '@filcdev/module-alpha/ui/nav';"
    );
    expect(byPath.get('apps/iris/src/generated/module-nav.ts')).toContain(
      'mergeModuleNavs(['
    );
    expect(byPath.get('apps/iris/src/generated/module-settings.ts')).toContain(
      "import { moduleSettings as alphaModuleSettings } from '@filcdev/module-alpha/ui/settings';"
    );
    expect(
      byPath.get('apps/iris/src/generated/module-kiosk-kinds.ts')
    ).toContain(
      "import { moduleKioskKinds as alphaModuleKioskKinds } from '@filcdev/module-alpha/ui/kiosk-kind';"
    );
    expect(byPath.get('apps/iris/src/generated/configure.ts')).toContain(
      'configureModulePresentations(modulePresentations);'
    );
    expect(byPath.get('apps/iris/src/generated/configure.ts')).toContain(
      'registerKioskKindUi(definition);'
    );
    const css = byPath.get('apps/iris/src/generated/module-sources.css') ?? '';
    expect(css).toContain('Do not edit by hand');
    expect(css).toContain(
      "@source '../../../../packages/modules/alpha/src/ui';"
    );
    expect(css).toContain(
      "@source '../../../../packages/modules/backend-only/src/ui';"
    );
    for (const file of [
      'apps/iris/src/generated/module-presentations.ts',
      'apps/iris/src/generated/module-locales.ts',
      'apps/iris/src/generated/module-routes.ts',
      'apps/iris/src/generated/module-nav.ts',
      'apps/iris/src/generated/module-settings.ts',
      'apps/iris/src/generated/module-kiosk-kinds.ts',
      'apps/iris/src/generated/configure.ts',
    ]) {
      expect(byPath.get(file)).toContain('Do not edit by hand');
    }

    await syncModules({ repoRoot: root });
    expect((await planModuleSync(root)).stale).toEqual([]);
    await syncModules({ repoRoot: root });
    expect((await planModuleSync(root)).stale).toEqual([]);

    writeFileSync(
      join(root, 'apps/iris/src/generated/module-nav.ts'),
      '// stale\n',
      'utf8'
    );
    const stale = await syncModules({ check: true, repoRoot: root });
    expect(stale.plan.stale).toEqual(['apps/iris/src/generated/module-nav.ts']);
  });

  it('requires presentations and locales for every module', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    writeModule(root, 'broken', {
      contractExports: ['brokenContract'],
      id: 'broken',
      routeKeys: ['broken'],
      routerExports: ['brokenRouter'],
    });
    const pkgPath = 'packages/modules/broken/package.json';
    const pkg = JSON.parse(readFileSync(join(root, pkgPath), 'utf8')) as {
      exports: Record<string, string>;
    };
    delete pkg.exports['./ui/presentation'];
    write(root, pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    await expect(planModuleSync(root)).rejects.toThrow(
      /must export "\.\/ui\/presentation"/
    );
  });

  it('rejects duplicate UI ids and paths', async () => {
    const cases: Array<{
      beta: {
        kioskKind: string;
        navUrl: string;
        routePath: string;
        settingsId: string;
      };
      message: RegExp;
    }> = [
      {
        beta: {
          kioskKind: 'beta-kind',
          navUrl: '/admin/beta-nav',
          routePath: '/admin/alpha-route',
          settingsId: 'profile',
        },
        message: /Duplicate module route "admin:\/admin\/alpha-route"/,
      },
      {
        beta: {
          kioskKind: 'beta-kind',
          navUrl: '/admin/alpha-nav',
          routePath: '/admin/beta-route',
          settingsId: 'profile',
        },
        message: /Duplicate admin nav url "\/admin\/alpha-nav"/,
      },
      {
        beta: {
          kioskKind: 'beta-kind',
          navUrl: '/admin/beta-nav',
          routePath: '/admin/beta-route',
          settingsId: 'groups',
        },
        message: /Duplicate settings pane id "groups"/,
      },
      {
        beta: {
          kioskKind: 'alpha-kind',
          navUrl: '/admin/beta-nav',
          routePath: '/admin/beta-route',
          settingsId: 'profile',
        },
        message: /Duplicate kiosk kind "alpha-kind"/,
      },
    ];
    for (const testCase of cases) {
      const root = makeTempRoot();
      writeTargetPackages(root);
      writeUiModule(root, 'alpha', 'alpha', {
        kioskKind: 'alpha-kind',
        navUrl: '/admin/alpha-nav',
        routePath: '/admin/alpha-route',
        settingsId: 'groups',
      });
      writeUiModule(root, 'beta', 'beta', testCase.beta);
      await expect(planModuleSync(root)).rejects.toThrow(testCase.message);
    }
  });

  it('rejects missing public exports, missing locale translations and duplicate route keys', async () => {
    const missingPublic = makeTempRoot();
    writeTargetPackages(missingPublic);
    writeModule(missingPublic, 'alpha', {
      contractExports: ['alphaContract'],
      id: 'alpha',
      routeKeys: ['alpha'],
      routerExports: ['alphaRouter'],
    });
    rmSync(join(missingPublic, 'packages/modules/alpha/src/public.ts'));
    await expect(planModuleSync(missingPublic)).rejects.toThrow(
      /public.*missing|must provide src\/public\.ts|export "\.\/public"/
    );

    const missingLocale = makeTempRoot();
    writeTargetPackages(missingLocale);
    writeModule(missingLocale, 'alpha', {
      contractExports: ['alphaContract'],
      id: 'alpha',
      routeKeys: ['alpha'],
      routerExports: ['alphaRouter'],
    });
    write(
      missingLocale,
      'packages/modules/alpha/src/locales/hu.json',
      '{ "modules": { "alpha": { "name": "Alfa" } } }\n'
    );
    await expect(planModuleSync(missingLocale)).rejects.toThrow(
      /src\/locales\/hu\.json must define non-empty modules\.alpha\.description/
    );

    const duplicateRouteKey = makeTempRoot();
    writeTargetPackages(duplicateRouteKey);
    writeModule(duplicateRouteKey, 'alpha', {
      contractExports: ['alphaContract'],
      id: 'alpha',
      routeKeys: ['shared'],
      routerExports: ['alphaRouter'],
    });
    writeModule(duplicateRouteKey, 'beta', {
      contractExports: ['betaContract'],
      id: 'beta',
      routeKeys: ['shared'],
      routerExports: ['betaRouter'],
    });
    await expect(planModuleSync(duplicateRouteKey)).rejects.toThrow(
      /Duplicate route key "shared" owned by modules "alpha" and "beta"/
    );
  });

  it('rejects duplicate presentation ids and nav section label keys', async () => {
    const duplicateId = makeTempRoot();
    writeTargetPackages(duplicateId);
    writeModule(duplicateId, 'alpha', {
      contractExports: ['alphaContract'],
      id: 'shared-id',
      routeKeys: ['alpha'],
      routerExports: ['alphaRouter'],
    });
    writeModule(duplicateId, 'beta', {
      contractExports: ['betaContract'],
      id: 'shared-id',
      routeKeys: ['beta'],
      routerExports: ['betaRouter'],
    });
    await expect(planModuleSync(duplicateId)).rejects.toThrow(
      /Duplicate module id "shared-id"/
    );

    const duplicateLabel = makeTempRoot();
    writeTargetPackages(duplicateLabel);
    writeUiModule(duplicateLabel, 'alpha', 'alpha', {
      kioskKind: 'alpha-kind',
      navUrl: '/admin/alpha-nav',
      routePath: '/admin/alpha-route',
      settingsId: 'groups',
    });
    writeUiModule(duplicateLabel, 'beta', 'beta', {
      kioskKind: 'beta-kind',
      navUrl: '/admin/beta-nav',
      routePath: '/admin/beta-route',
      settingsId: 'profile',
    });
    const betaNavPath = 'packages/modules/beta/src/ui/nav.ts';
    write(
      duplicateLabel,
      betaNavPath,
      readFileSync(join(duplicateLabel, betaNavPath), 'utf8').replace(
        "id: 'management'",
        "id: 'management-beta'"
      )
    );
    await expect(planModuleSync(duplicateLabel)).rejects.toThrow(
      /Admin nav section labelKey "admin.management" is used by both "management" and "management-beta"/
    );
  });

  it('rejects broken presentation descriptors', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    writeUiModule(root, 'alpha', 'alpha');
    const presentationPath = 'packages/modules/alpha/src/ui/presentation.ts';
    write(
      root,
      presentationPath,
      readFileSync(join(root, presentationPath), 'utf8').replace(
        'icon: Blocks,',
        'icon: null,'
      )
    );
    await expect(planModuleSync(root)).rejects.toThrow(
      /field "icon" must be an identifier or non-empty string literal/
    );
  });

  it('rejects duplicate section orders and settings pane orders', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    writeUiModule(root, 'alpha', 'alpha', {
      kioskKind: 'alpha-kind',
      navUrl: '/admin/alpha-nav',
      routePath: '/admin/alpha-route',
      settingsId: 'groups',
    });
    writeUiModule(root, 'beta', 'beta', {
      kioskKind: 'beta-kind',
      navUrl: '/admin/beta-nav',
      routePath: '/admin/beta-route',
      settingsId: 'profile',
    });
    const betaNavPath = 'packages/modules/beta/src/ui/nav.ts';
    const betaNav = readFileSync(join(root, betaNavPath), 'utf8');
    // Both fixtures declare order 50; make beta a distinct section so the
    // failure is the duplicate order rather than a shared-section mismatch.
    write(
      root,
      betaNavPath,
      betaNav
        .replace("id: 'management'", "id: 'beta-section'")
        .replace("labelKey: 'admin.management'", "labelKey: 'admin.beta'")
    );
    await expect(planModuleSync(root)).rejects.toThrow(
      /Admin nav section order 50 is used by both/
    );
  });
});

describe('root module sync lifecycle', () => {
  it('runs modules:sync once before root dev/build/typecheck without recursion', () => {
    const rootPkg = JSON.parse(
      readFileSync(join(ROOT_DIR, 'package.json'), 'utf8')
    ) as { scripts: Record<string, string> };
    for (const script of ['dev', 'build', 'typecheck']) {
      expect(rootPkg.scripts[script]).toMatch(/^bun run modules:sync && /);
    }
    expect(rootPkg.scripts['modules:sync']).not.toContain('turbo');
    expect(rootPkg.scripts.verify).toContain('modules:check');
    const turbo = JSON.parse(
      readFileSync(join(ROOT_DIR, 'turbo.json'), 'utf8')
    ) as { tasks: Record<string, { dependsOn?: string[] }> };
    expect(JSON.stringify(turbo.tasks)).not.toContain('modules:sync');
  });

  it('keeps generated files stable across repeated syncs', async () => {
    const root = makeTempRoot();
    writeTargetPackages(root);
    writeModule(root, 'alpha', {
      contractExports: ['alphaContract'],
      id: 'alpha',
      routeKeys: ['alpha'],
      routerExports: ['alphaRouter'],
    });
    await syncModules({ repoRoot: root });
    const first = await planModuleSync(root);
    expect(first.stale).toEqual([]);
    await syncModules({ repoRoot: root });
    const second = await planModuleSync(root);
    expect(second.stale).toEqual([]);
    expect(second.files.map((f) => f.content)).toEqual(
      first.files.map((f) => f.content)
    );
  });
});
