import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { appContract } from '@filcdev/api/contract';
import {
  type ModuleManifest,
  validateModuleManifests,
} from '@filcdev/kernel/module';

import {
  extractedModulePackages,
  moduleManifests,
} from '../src/registry/generated-modules';
import {
  applyBoundaryBaseline,
  type BoundaryViolation,
  checkShimRegistry,
  collectSchemaOwnership,
  findShimCandidates,
  parseBaseline,
  parseShimRegistry,
  scanAppLocalModules,
  scanAppPassThroughReexports,
  scanAppUtilsGuardrail,
  scanFrontendModuleImports,
  scanModulePackageDirectory,
  scanWorkspacePackage,
} from './boundary-scanner';

const ROOT_DIR = fileURLToPath(new URL('../../../', import.meta.url));
export const BASELINE_PATH =
  'apps/chronos/scripts/module-boundary-baseline.json';
export const SHIM_REGISTRY_PATH = 'apps/chronos/scripts/module-shims.json';

/**
 * Golden module package anatomy: explicit subpaths only, no wildcards.
 *
 * Migrations stay one global Chronos stream for now, so `./migrations` is not
 * an allowed module package export yet. Small kernel-adjacent admin/view
 * modules may stay app-local or share one package; route-key ownership is per
 * manifest, never a requirement for one workspace package per route key.
 */
const REQUIRED_EXPORTS = {
  contract: './src/contract.ts',
  manifest: './src/manifest.ts',
  public: './src/public.ts',
  router: './src/router.ts',
} as const;

const STANDARD_OPTIONAL_EXPORTS = {
  env: './src/env.ts',
  locales: './src/locales/index.ts',
  runtime: './src/runtime.ts',
  schema: './src/server/schema.ts',
  schemas: './src/schemas.ts',
  ui: './src/ui/index.ts',
} as const;

const STANDARD_EXPORT_NAMES = new Set([
  ...Object.keys(REQUIRED_EXPORTS),
  ...Object.keys(STANDARD_OPTIONAL_EXPORTS),
]);

type JsonObject = Record<string, unknown>;

type PackageJson = {
  dependencies?: Record<string, string>;
  exports?: Record<string, string>;
  name?: string;
  private?: boolean;
  type?: string;
};

const readJson = (path: string): JsonObject | null => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as JsonObject;
  } catch {
    return null;
  }
};

const listPackageDirectories = (rootDir: string): string[] => {
  const packagesDir = join(rootDir, 'packages');
  if (!existsSync(packagesDir)) {
    return [];
  }
  return readdirSync(packagesDir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        entry.name !== 'modules' &&
        existsSync(join(packagesDir, entry.name, 'package.json'))
    )
    .map((entry) => entry.name)
    .sort();
};

const checkModuleExports = (
  rootDir: string,
  directory: string,
  pkg: PackageJson
): string[] => {
  const issues: string[] = [];
  const moduleDir = join(rootDir, 'packages', 'modules', directory);

  if (pkg.private !== true) {
    issues.push(`Module package "${pkg.name}" must be private`);
  }
  if (pkg.type !== 'module') {
    issues.push(`Module package "${pkg.name}" must have "type": "module"`);
  }

  const exports = pkg.exports;
  if (!exports || typeof exports !== 'object') {
    issues.push(`Module package "${pkg.name}" must declare explicit exports`);
    return issues;
  }

  for (const [name, target] of Object.entries(REQUIRED_EXPORTS)) {
    const key = `./${name}`;
    if (exports[key] !== target) {
      issues.push(
        `Module package "${pkg.name}" must export "${key}" as "${target}"`
      );
    }
  }

  for (const [name, target] of Object.entries(STANDARD_OPTIONAL_EXPORTS)) {
    const exists = existsSync(join(moduleDir, target));
    const key = `./${name}`;
    if (exists && exports[key] !== target) {
      issues.push(
        `Module package "${pkg.name}" has ${target} and must export "${key}" as "${target}"`
      );
    }
  }

  for (const [key, target] of Object.entries(exports)) {
    if (key.includes('*') || target.includes('*')) {
      issues.push(
        `Module package "${pkg.name}" must not use wildcard export "${key}"`
      );
      continue;
    }
    if (key === '.') {
      issues.push(
        `Module package "${pkg.name}" must use explicit "./public" instead of the legacy "." root export`
      );
      continue;
    }
    const isStandardKey =
      key.startsWith('./') && STANDARD_EXPORT_NAMES.has(key.slice(2));
    const isUiSubpath = key.startsWith('./ui/') && key.length > './ui/'.length;
    if (!isStandardKey && !isUiSubpath) {
      issues.push(
        `Module package "${pkg.name}" has non-standard export "${key}"; allowed exports are ./contract, ./manifest, ./router, ./public, ./runtime, ./schema, ./schemas, ./ui (+ ./ui/<entry>), ./locales`
      );
      continue;
    }
    if (typeof target !== 'string' || !existsSync(join(moduleDir, target))) {
      issues.push(
        `Module package "${pkg.name}" export "${key}" points at missing file "${String(target)}"`
      );
    }
  }

  return issues;
};

const checkPackageModuleCoverage = (rootDir: string): string[] => {
  const issues: string[] = [];
  const moduleRootPath = join(rootDir, 'packages', 'modules');
  const actualDirectories = existsSync(moduleRootPath)
    ? readdirSync(moduleRootPath, { withFileTypes: true })
        .filter(
          (entry) =>
            entry.isDirectory() &&
            existsSync(join(moduleRootPath, entry.name, 'package.json'))
        )
        .map((entry) => entry.name)
        .sort()
    : [];
  const listed = new Set<string>(
    extractedModulePackages.map((entry) => entry.directory)
  );
  for (const directory of actualDirectories) {
    if (!listed.has(directory)) {
      issues.push(
        `packages/modules/${directory} is not registered in extractedModulePackages`
      );
    }
  }
  for (const entry of extractedModulePackages) {
    if (!actualDirectories.includes(entry.directory)) {
      issues.push(
        `extractedModulePackages lists "${entry.directory}", but packages/modules/${entry.directory}/package.json does not exist`
      );
    }
  }
  return issues;
};

export type BoundaryModuleDebt = {
  module: string;
  count: number;
};

export type BoundaryUnblocking = {
  id: string;
  dependents: number;
};

export type BoundaryReport = {
  structuralIssues: string[];
  allViolations: BoundaryViolation[];
  newViolations: BoundaryViolation[];
  baselinedViolations: BoundaryViolation[];
  staleBaselineKeys: string[];
  debtByModule: BoundaryModuleDebt[];
  nextUnblocking: BoundaryUnblocking[];
  staleShims: string[];
  baselineSize: number;
};

const readOptionalFile = (path: string): string | null => {
  if (!existsSync(path)) {
    return null;
  }
  return readFileSync(path, 'utf8');
};

export const checkModuleBoundariesReport = (
  options: { rootDir?: string } = {}
): BoundaryReport => {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const structuralIssues = validateModuleManifests(
    moduleManifests,
    Object.keys(appContract)
  );
  const violations: BoundaryViolation[] = [];

  const packageNameByModuleId = new Map<string, string>(
    extractedModulePackages.map((entry) => [
      entry.manifest.id,
      entry.packageName,
    ])
  );
  const moduleDependsOn = new Map<string, readonly string[]>(
    moduleManifests.map((manifest) => [manifest.id, manifest.dependsOn])
  );
  const schemaOwnership = collectSchemaOwnership(rootDir);

  for (const entry of extractedModulePackages) {
    const packageJsonPath = join(
      rootDir,
      'packages',
      'modules',
      entry.directory,
      'package.json'
    );

    let pkg: PackageJson;
    try {
      pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as PackageJson;
    } catch {
      structuralIssues.push(
        `Cannot read package.json for module "${entry.manifest.id}" at packages/modules/${entry.directory}/package.json`
      );
      continue;
    }

    if (pkg.name !== entry.packageName) {
      structuralIssues.push(
        `Module "${entry.manifest.id}" manifest names package "${entry.packageName}", but package.json is "${pkg.name ?? '(unnamed)'}"`
      );
    }

    structuralIssues.push(...checkModuleExports(rootDir, entry.directory, pkg));
    const moduleDeps = new Set(
      Object.keys(pkg.dependencies ?? {}).filter((name) =>
        name.startsWith('@filcdev/module-')
      )
    );
    violations.push(
      ...scanModulePackageDirectory({
        dependsOn: entry.manifest.dependsOn,
        directory: entry.directory,
        moduleDeps,
        moduleDependsOn,
        moduleId: entry.manifest.id,
        ownership: schemaOwnership,
        packageName: pkg.name ?? entry.packageName,
        rootDir,
      })
    );

    const expected = new Set<string>();
    for (const dependency of entry.manifest.dependsOn) {
      const dependencyPackage = packageNameByModuleId.get(dependency);
      if (!dependencyPackage) {
        structuralIssues.push(
          `Module "${entry.manifest.id}" depends on "${dependency}", which is not an extracted package; a module package cannot depend on an app-local module`
        );
      } else {
        expected.add(dependencyPackage);
      }
    }

    for (const name of expected) {
      if (!moduleDeps.has(name)) {
        structuralIssues.push(
          `Module "${entry.manifest.id}" dependsOn requires "${name}" but its package.json does not declare it`
        );
      }
    }
    for (const name of moduleDeps) {
      if (!expected.has(name)) {
        structuralIssues.push(
          `Package "${pkg.name}" depends on "${name}" but module "${entry.manifest.id}" does not declare it in dependsOn`
        );
      }
    }
  }

  structuralIssues.push(...checkPackageModuleCoverage(rootDir));

  violations.push(...scanAppLocalModules(rootDir));

  for (const directory of listPackageDirectories(rootDir)) {
    const relativeDirectory = `packages/${directory}`;
    const packageJson = readJson(
      join(rootDir, relativeDirectory, 'package.json')
    ) as PackageJson | null;
    violations.push(
      ...scanWorkspacePackage({
        directory,
        exports: packageJson?.exports,
        packageName: packageJson?.name,
        relativeDirectory,
        rootDir,
      })
    );
  }

  violations.push(
    ...scanFrontendModuleImports(rootDir, [
      'apps/iris/src',
      'packages/iris-runtime/src',
    ])
  );

  const shimRegistryText = readOptionalFile(join(rootDir, SHIM_REGISTRY_PATH));
  const shimRegistrations = shimRegistryText
    ? parseShimRegistry(shimRegistryText)
    : [];
  const shimResult = checkShimRegistry(
    rootDir,
    findShimCandidates(rootDir, [
      'apps/chronos/src',
      'apps/iris/src',
      'packages',
    ]),
    shimRegistrations
  );
  violations.push(...shimResult.violations);
  violations.push(
    ...scanAppPassThroughReexports(
      rootDir,
      ['apps/iris/src', 'apps/chronos/src'],
      shimRegistrations
    )
  );
  violations.push(...scanAppUtilsGuardrail(rootDir));

  const baselineText = readOptionalFile(join(rootDir, BASELINE_PATH));
  if (!baselineText) {
    structuralIssues.push(
      `Missing module boundary baseline at ${BASELINE_PATH}; regenerate it with modules:check --update-baseline`
    );
  }
  const baseline = baselineText
    ? parseBaseline(baselineText)
    : { version: 1, violations: [] };
  const baselineResult = applyBoundaryBaseline(violations, baseline.violations);

  const debtCounts = new Map<string, number>();
  for (const violation of baselineResult.baselinedViolations) {
    debtCounts.set(
      violation.module,
      (debtCounts.get(violation.module) ?? 0) + 1
    );
  }
  const debtByModule = [...debtCounts.entries()]
    .map(([module, count]) => ({ count, module }))
    .sort((a, b) => b.count - a.count || a.module.localeCompare(b.module));

  const extractedIds = new Set<string>(
    extractedModulePackages.map((entry) => entry.manifest.id)
  );
  const allManifests: readonly ModuleManifest[] = moduleManifests;
  const nextUnblocking = allManifests
    .filter((manifest) => !extractedIds.has(manifest.id))
    .map((manifest) => ({
      dependents: allManifests.filter(
        (candidate) =>
          candidate.id !== manifest.id &&
          candidate.dependsOn.includes(manifest.id)
      ).length,
      id: manifest.id,
    }))
    .filter((entry) => entry.dependents > 0)
    .sort((a, b) => b.dependents - a.dependents || a.id.localeCompare(b.id))
    .slice(0, 5);

  return {
    allViolations: baselineResult.uniqueViolations,
    baselinedViolations: baselineResult.baselinedViolations,
    baselineSize: baseline.violations.length,
    debtByModule,
    newViolations: baselineResult.newViolations,
    nextUnblocking,
    staleBaselineKeys: baselineResult.staleKeys,
    staleShims: shimResult.stalePaths,
    structuralIssues,
  };
};

/**
 * Human-readable failures for the existing registry test and script: structural
 * package/manifest errors plus any violation not present in the checked-in
 * baseline. Baselined legacy violations are reported by the scoreboard instead.
 */
export const checkModuleBoundaries = (): string[] => {
  const report = checkModuleBoundariesReport();
  return [
    ...report.structuralIssues,
    ...report.newViolations.map(
      (violation) => `[${violation.rule}] ${violation.message}`
    ),
  ];
};

export const formatBoundaryScoreboard = (report: BoundaryReport): string[] => {
  const lines: string[] = [];
  if (report.structuralIssues.length > 0) {
    lines.push(
      `✗ module boundary structure failed (${report.structuralIssues.length} issue(s)):`
    );
    for (const issue of report.structuralIssues) {
      lines.push(`  - ${issue}`);
    }
  }
  if (report.newViolations.length > 0) {
    lines.push(
      `✗ module boundary ratchet failed (${report.newViolations.length} new violation(s)):`
    );
    for (const violation of report.newViolations) {
      lines.push(`  - [${violation.rule}] ${violation.message}`);
    }
  }
  if (
    report.structuralIssues.length === 0 &&
    report.newViolations.length === 0
  ) {
    lines.push(
      `✓ module boundaries valid (baseline: ${report.baselinedViolations.length}/${report.baselineSize} existing, ${report.staleBaselineKeys.length} stale)`
    );
  } else {
    lines.push(
      `baseline: ${report.baselinedViolations.length}/${report.baselineSize} existing, ${report.staleBaselineKeys.length} stale`
    );
  }
  if (report.debtByModule.length > 0) {
    const debt = report.debtByModule
      .slice(0, 8)
      .map((entry) => `${entry.module}:${entry.count}`)
      .join(', ');
    lines.push(`  remaining debt: ${debt}`);
  }
  if (report.nextUnblocking.length > 0) {
    lines.push(
      `  next unblocking: ${report.nextUnblocking
        .map(
          (entry) =>
            `${entry.id} (${entry.dependents} dependent${entry.dependents === 1 ? '' : 's'})`
        )
        .join(', ')}`
    );
  }
  if (report.staleShims.length > 0) {
    lines.push(`  stale shim registrations: ${report.staleShims.join(', ')}`);
  }
  return lines;
};

export const writeBoundaryBaseline = (report: BoundaryReport): string => {
  const payload = {
    version: 1,
    violations: report.allViolations.map((violation) => violation.key).sort(),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
};
