import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

export type ScaffoldModuleOptions = {
  repoRoot: string;
  id: string;
  packageDirectory?: string;
  routeKeys?: readonly string[];
  required?: boolean;
  dependsOn?: readonly string[];
  dryRun?: boolean;
  force?: boolean;
};

export type ScaffoldOutputFile = {
  path: string;
  content: string;
};

export type ScaffoldModuleResult = {
  packageDirectory: string;
  packageName: string;
  files: ScaffoldOutputFile[];
};

const ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

const camelCase = (id: string) =>
  id.replace(/-([a-z0-9])/g, (_, char: string) => char.toUpperCase());

const pascalCase = (id: string) =>
  id
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');

const nextNavOrder = (repoRoot: string): number => {
  const modulesRoot = join(repoRoot, 'packages', 'modules');
  if (!existsSync(modulesRoot)) {
    return 10;
  }
  let maxOrder = 0;
  for (const entry of readdirSync(modulesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    for (const relativePath of [
      'src/ui/nav.ts',
      'src/ui/settings.ts',
      'src/ui/kiosk-kind.ts',
      'src/ui/kiosk-kind.tsx',
    ]) {
      const path = join(modulesRoot, entry.name, relativePath);
      if (!existsSync(path)) {
        continue;
      }
      const source = readFileSync(path, 'utf8');
      for (const match of source.matchAll(/\border:\s*(\d+)/g)) {
        const order = Number(match[1]);
        if (Number.isFinite(order)) {
          maxOrder = Math.max(maxOrder, order);
        }
      }
    }
  }
  return maxOrder > 0 ? maxOrder + 10 : 10;
};

const scaffoldFiles = (options: {
  camel: string;
  dependsOn: readonly string[];
  id: string;
  packageDir: string;
  packageName: string;
  pascal: string;
  required: boolean;
  routeKeys: readonly string[];
  navOrder: number;
}): ScaffoldOutputFile[] => {
  const {
    camel,
    dependsOn,
    id,
    navOrder,
    packageDir,
    packageName,
    pascal,
    required,
    routeKeys,
  } = options;
  return [
    {
      path: join(packageDir, 'package.json'),
      content: `${JSON.stringify(
        {
          name: packageName,
          private: true,
          type: 'module',
          exports: {
            './contract': './src/contract.ts',
            './locales': './src/locales/index.ts',
            './manifest': './src/manifest.ts',
            './router': './src/router.ts',
            './public': './src/public.ts',
            './runtime': './src/runtime.ts',
            './ui': './src/ui/index.ts',
            './ui/kiosk-kind': './src/ui/kiosk-kind.ts',
            './ui/nav': './src/ui/nav.ts',
            './ui/presentation': './src/ui/presentation.ts',
            './ui/routes': './src/ui/routes.ts',
            './ui/settings': './src/ui/settings.ts',
          },
          scripts: {
            test: 'bun test',
            typecheck: 'tsc',
          },
          dependencies: {
            '@filcdev/iris-runtime': 'workspace:*',
            '@filcdev/kernel': 'workspace:*',
            '@orpc/contract': 'catalog:',
            '@orpc/server': 'catalog:',
            '@tanstack/react-router': 'catalog:',
            'lucide-react': 'catalog:',
            react: 'catalog:',
            zod: 'catalog:',
          },
          devDependencies: {
            '@filcdev/tsconfig': 'workspace:*',
            '@types/bun': 'catalog:',
            '@types/react': 'catalog:',
            typescript: 'catalog:',
          },
        },
        null,
        2
      )}\n`,
    },
    {
      path: join(packageDir, 'tsconfig.json'),
      content: `${JSON.stringify(
        {
          extends: '@filcdev/tsconfig/react-library.json',
          include: ['src'],
          compilerOptions: {
            resolveJsonModule: true,
            types: ['bun', 'react'],
          },
        },
        null,
        2
      )}\n`,
    },
    {
      path: join(packageDir, 'src', 'manifest.ts'),
      content: `import type { ModuleManifest } from '@filcdev/kernel/module';

/** The ${id} module manifest. Keep this file free of runtime imports. */
export const ${camel}Module = {
  dependsOn: ${JSON.stringify(dependsOn)},
  id: '${id}',
  required: ${required},
  routeKeys: ${JSON.stringify(routeKeys)},
} as const satisfies ModuleManifest;
`,
    },
    {
      path: join(packageDir, 'src', 'contract.ts'),
      content: `import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { oc } from '@orpc/contract';

export const ${camel}Contract = oc.errors(apiErrors).router({});
`,
    },
    {
      path: join(packageDir, 'src', 'router.ts'),
      content: `import type { ChronosContext } from '@filcdev/kernel/context';
import { implement } from '@orpc/server';

import { ${camel}Contract } from './contract';

export const ${camel}Base =
  implement(${camel}Contract).$context<ChronosContext>();

export const ${camel}Router = {};
`,
    },
    {
      path: join(packageDir, 'src', 'public.ts'),
      content: `/**
 * Public cross-module API for the ${id} module. Other modules may only import
 * this subpath, and only when their manifest dependsOn names "${id}".
 */
export {};
`,
    },
    {
      path: join(packageDir, 'src', 'runtime.ts'),
      content: `import type { ModuleRuntime } from '@filcdev/kernel/module';

/** The ${id} module's optional backend runtime descriptor. */
export const ${camel}Runtime = {} satisfies ModuleRuntime;
`,
    },
    {
      path: join(packageDir, 'src', 'ui', 'presentation.ts'),
      content: `import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { Blocks } from 'lucide-react';

/** The ${id} module's admin-card presentation metadata. */
export const ${camel}Presentation = {
  descriptionKey: 'modules.${id}.description',
  icon: Blocks,
  nameKey: 'modules.${id}.name',
} as const satisfies ModulePresentation;
`,
    },
    {
      path: join(packageDir, 'src', 'ui', 'page.tsx'),
      content: `/** Placeholder admin page for the ${id} module. */
export function ${pascal}Page() {
  return <main className="p-4" />;
}
`,
    },
    {
      path: join(packageDir, 'src', 'ui', 'routes.ts'),
      content: `import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

const ${camel}AdminRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(() => import('./page'), '${pascal}Page'),
    getParentRoute: () => parentRoute,
    path: '/admin/${id}',
  });

/** ${id} module routes mounted by the generated Iris module route registry. */
export const moduleRoutes = [
  { layout: 'admin', route: ${camel}AdminRoute },
] as const satisfies readonly IrisModuleRouteDescriptor[];
`,
    },
    {
      path: join(packageDir, 'src', 'ui', 'nav.ts'),
      content: `import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { Blocks } from 'lucide-react';

/** Admin navigation contribution for the ${id} module. */
export const moduleNav = {
  adminSections: [
    {
      id: '${id}',
      items: [
        {
          icon: Blocks,
          moduleId: '${id}',
          order: 10,
          titleKey: 'modules.${id}.name',
          url: '/admin/${id}',
        },
      ],
      labelKey: 'modules.${id}.name',
      moduleId: '${id}',
      order: ${navOrder},
    },
  ],
} as const satisfies IrisModuleNav;
`,
    },
    {
      path: join(packageDir, 'src', 'ui', 'settings.ts'),
      content: `import type { IrisModuleSettingsPane } from '@filcdev/iris-runtime/settings';

/** Optional settings-dialog panes owned by the ${id} module. */
export const moduleSettings = [] as const satisfies readonly IrisModuleSettingsPane[];
`,
    },
    {
      path: join(packageDir, 'src', 'ui', 'kiosk-kind.ts'),
      content: `/** Optional kiosk kind UI definitions owned by the ${id} module. */
export const moduleKioskKinds = [] as const;
`,
    },
    {
      path: join(packageDir, 'src', 'ui', 'index.ts'),
      content: `export { ${camel}Presentation } from './presentation';
export { moduleKioskKinds } from './kiosk-kind';
export { moduleNav } from './nav';
export { moduleRoutes } from './routes';
export { moduleSettings } from './settings';
`,
    },
    {
      path: join(packageDir, 'src', 'locales', 'index.ts'),
      content: `import en from './en.json';
import hu from './hu.json';

const locales = { en, hu };

export default locales;
`,
    },
    ...(['en', 'hu'] as const).map((lng) => ({
      path: join(packageDir, 'src', 'locales', `${lng}.json`),
      content: `${JSON.stringify(
        {
          modules: {
            [id]: {
              description: `${lng} description for ${id}`,
              name: id,
            },
          },
        },
        null,
        2
      )}\n`,
    })),
    {
      path: join(packageDir, 'src', 'manifest.test.ts'),
      content: `import { expect, test } from 'bun:test';

import { ${camel}Module } from './manifest';

test('${id} manifest has its canonical id', () => {
  expect(${camel}Module.id).toBe('${id}');
});
`,
    },
  ];
};

export const scaffoldModulePackage = (
  options: ScaffoldModuleOptions
): ScaffoldModuleResult => {
  const packageDirectory = options.packageDirectory ?? options.id;
  if (!ID_PATTERN.test(options.id)) {
    throw new Error(
      `Invalid module id "${options.id}": use lowercase kebab-case`
    );
  }
  if (!ID_PATTERN.test(packageDirectory)) {
    throw new Error(
      `Invalid package directory "${packageDirectory}": use lowercase kebab-case`
    );
  }

  const packageName = `@filcdev/module-${options.id}`;
  const camel = camelCase(options.id);
  const routeKeys = options.routeKeys?.length ? options.routeKeys : [camel];
  const dependsOn = options.dependsOn ?? [];
  const required = options.required ?? false;
  const packageDir = join(
    options.repoRoot,
    'packages',
    'modules',
    packageDirectory
  );
  const files = scaffoldFiles({
    camel,
    dependsOn,
    id: options.id,
    navOrder: nextNavOrder(options.repoRoot),
    packageDir,
    packageName,
    pascal: pascalCase(options.id),
    required,
    routeKeys,
  });

  if (!options.dryRun) {
    for (const file of files) {
      if (existsSync(file.path) && !options.force) {
        throw new Error(
          `Refusing to overwrite existing ${file.path}; pass --force to replace`
        );
      }
      mkdirSync(dirname(file.path), { recursive: true });
      writeFileSync(file.path, file.content, 'utf8');
    }
  }

  return { files, packageDirectory, packageName };
};

export const validateScaffoldedPackage = (packageDir: string): string[] => {
  const issues: string[] = [];
  const packageJsonPath = join(packageDir, 'package.json');
  if (!existsSync(packageJsonPath)) {
    return ['missing package.json'];
  }
  const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
    exports?: Record<string, string>;
    name?: string;
    private?: boolean;
    scripts?: Record<string, string>;
    type?: string;
  };
  const requiredExports = {
    './contract': './src/contract.ts',
    './locales': './src/locales/index.ts',
    './manifest': './src/manifest.ts',
    './public': './src/public.ts',
    './router': './src/router.ts',
    './ui/presentation': './src/ui/presentation.ts',
  };
  if (pkg.private !== true) {
    issues.push('package must be private');
  }
  if (pkg.type !== 'module') {
    issues.push('package must have type module');
  }
  if (typeof pkg.scripts?.test !== 'string') {
    issues.push('package must include a test script');
  }
  for (const [key, target] of Object.entries(requiredExports)) {
    if (pkg.exports?.[key] !== target) {
      issues.push(`missing export ${key} -> ${target}`);
    }
    if (!existsSync(join(packageDir, target))) {
      issues.push(`missing file ${target}`);
    }
  }
  const optionalExports: Array<[string, readonly string[]]> = [
    ['./runtime', ['src/runtime.ts']],
    ['./schema', ['src/server/schema.ts']],
    ['./schemas', ['src/schemas.ts']],
    ['./env', ['src/env.ts']],
    ['./ui', ['src/ui/index.ts']],
    ['./ui/routes', ['src/ui/routes.ts', 'src/ui/routes.tsx']],
    ['./ui/nav', ['src/ui/nav.ts']],
    ['./ui/settings', ['src/ui/settings.ts']],
    ['./ui/kiosk-kind', ['src/ui/kiosk-kind.ts', 'src/ui/kiosk-kind.tsx']],
  ];
  for (const [key, candidates] of optionalExports) {
    const present = candidates.find((candidate) =>
      existsSync(join(packageDir, candidate))
    );
    if (present && pkg.exports?.[key] !== `./${present}`) {
      issues.push(`missing export ${key} -> ./${present}`);
    }
    if (!present && pkg.exports?.[key]) {
      issues.push(`export ${key} has no conventional source file`);
    }
  }
  for (const [key, target] of Object.entries(pkg.exports ?? {})) {
    if (key.includes('*') || target.includes('*')) {
      issues.push(`wildcard export ${key}`);
    }
  }
  if (!existsSync(join(packageDir, 'tsconfig.json'))) {
    issues.push('missing tsconfig.json');
  }
  return issues;
};
