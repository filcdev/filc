import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

  const files: ScaffoldOutputFile[] = [
    {
      path: join(packageDir, 'package.json'),
      content: `${JSON.stringify(
        {
          name: packageName,
          private: true,
          type: 'module',
          exports: {
            './contract': './src/contract.ts',
            './manifest': './src/manifest.ts',
            './router': './src/router.ts',
            './public': './src/public.ts',
          },
          scripts: {
            test: 'bun test',
            typecheck: 'tsc',
          },
          dependencies: {
            '@filcdev/kernel': 'workspace:*',
            '@orpc/contract': 'catalog:',
            '@orpc/server': 'catalog:',
            zod: 'catalog:',
          },
          devDependencies: {
            '@filcdev/tsconfig': 'workspace:*',
            '@types/bun': 'catalog:',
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
          extends: '@filcdev/tsconfig/node.json',
          include: ['src'],
        },
        null,
        2
      )}\n`,
    },
    {
      path: join(packageDir, 'src', 'manifest.ts'),
      content: `import type { ModuleManifest } from '@filcdev/kernel/module';

/** The ${options.id} module manifest. Keep this file free of runtime imports. */
export const ${camel}Module = {
  dependsOn: ${JSON.stringify(dependsOn)},
  id: '${options.id}',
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
 * Public cross-module API for the ${options.id} module. Other modules may only
 * import this subpath, and only when their manifest dependsOn names "${options.id}".
 */
export {};
`,
    },
    {
      path: join(packageDir, 'src', 'manifest.test.ts'),
      content: `import { expect, test } from 'bun:test';

import { ${camel}Module } from './manifest';

test('${options.id} manifest has its canonical id', () => {
  expect(${camel}Module.id).toBe('${options.id}');
});
`,
    },
  ];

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
    './manifest': './src/manifest.ts',
    './public': './src/public.ts',
    './router': './src/router.ts',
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
