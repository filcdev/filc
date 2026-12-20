import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

export type BoundaryRule =
  | 'package-alias'
  | 'kernel-module-import'
  | 'module-private-import'
  | 'module-self-import'
  | 'cross-module-private'
  | 'cross-module-public-only'
  | 'module-api-aggregator'
  | 'package-api-aggregator'
  | 'module-app-base'
  | 'module-ui-server-import'
  | 'module-ui-import-in-server'
  | 'cross-module-fk'
  | 'schema-leaf'
  | 'wildcard-export'
  | 'frontend-module-import'
  | 'shim-unregistered'
  | 'shim-invalid'
  | 'pass-through-reexport'
  | 'stray-utils'
  | 'app-local-module';

export type BoundaryViolation = {
  key: string;
  rule: BoundaryRule;
  file: string;
  detail: string;
  message: string;
  module: string;
};

export type BoundaryBaseline = {
  version: number;
  violations: string[];
};

export type ShimCandidate = {
  file: string;
  reason: string;
};

export type ShimRegistration = {
  path: string;
  owner: string;
  removalCondition: string;
  replacement?: string;
};

export type ShimCheckResult = {
  violations: BoundaryViolation[];
  stalePaths: string[];
};

export type SchemaOwnership = {
  tablesByModule: ReadonlyMap<string, ReadonlySet<string>>;
  kernelTables: ReadonlySet<string>;
  moduleIdByPackageName: ReadonlyMap<string, string>;
};

export const makeViolation = (
  rule: BoundaryRule,
  file: string,
  detail: string,
  message: string,
  module: string
): BoundaryViolation => ({
  detail,
  file,
  key: `${rule}|${file}|${detail}`,
  message,
  module,
  rule,
});

const toPosix = (path: string) => path.split(sep).join('/');

const listSourceFiles = (dir: string): string[] => {
  if (!existsSync(dir)) {
    return [];
  }
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === '.turbo'
    ) {
      continue;
    }
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listSourceFiles(fullPath));
    } else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
};

export const importSpecifiers = (source: string): string[] => {
  const specifiers: string[] = [];
  const pattern =
    /\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|\bimport\s+['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(pattern)) {
    const specifier = match[1] ?? match[2] ?? match[3];
    if (specifier) {
      specifiers.push(specifier);
    }
  }
  return specifiers;
};

type ImportBinding = { local: string; imported: string };

const importBindings = (
  source: string
): Array<{ specifier: string; bindings: ImportBinding[]; line: string }> => {
  const imports: Array<{
    specifier: string;
    bindings: ImportBinding[];
    line: string;
  }> = [];
  const pattern =
    /\bimport\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(pattern)) {
    const specifier = match[2];
    if (!specifier) {
      continue;
    }
    const bindings: ImportBinding[] = [];
    for (const part of (match[1] ?? '').split(',')) {
      const trimmed = part.trim().replace(/^type\s+/, '');
      if (!trimmed) {
        continue;
      }
      const [imported, local] = trimmed.split(/\s+as\s+/);
      if (imported) {
        bindings.push({ imported, local: local ?? imported });
      }
    }
    imports.push({ bindings, line: match[0], specifier });
  }
  return imports;
};

const modulePackageInfo = (specifier: string) => {
  if (!specifier.startsWith('@filcdev/module-')) {
    return null;
  }
  const rest = specifier.slice('@filcdev/module-'.length);
  const slash = rest.indexOf('/');
  const directory = slash === -1 ? rest : rest.slice(0, slash);
  const subpath = slash === -1 ? '' : rest.slice(slash + 1);
  return {
    packageName: `@filcdev/module-${directory}`,
    subpath,
  };
};

const isPrivateWorkspaceSpecifier = (specifier: string) =>
  specifier.startsWith('@filcdev/') && specifier.includes('/src/');

const relativeEscapes = (specifier: string, file: string, root: string) => {
  if (!specifier.startsWith('.')) {
    return false;
  }
  const target = resolve(dirname(file), specifier);
  const rel = relative(root, target);
  return rel.startsWith('..') || rel === '' || rel.startsWith(sep);
};

const isAllowedSchemaImport = (
  specifier: string,
  file: string,
  schemaDir: string
) => {
  if (
    specifier === 'zod' ||
    specifier.startsWith('zod/') ||
    specifier === 'drizzle-orm' ||
    specifier.startsWith('drizzle-orm/') ||
    specifier.startsWith('@filcdev/kernel/database/')
  ) {
    return true;
  }
  if (specifier.startsWith('.')) {
    const target = resolve(dirname(file), specifier);
    const rel = relative(schemaDir, target);
    return !rel.startsWith('..') && !rel.startsWith(sep) && rel !== '';
  }
  return false;
};

const declaredTableNames = (source: string): string[] => {
  const names = new Set<string>();
  const pattern =
    /\bconst\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*pgTable\s*(?:<[^>]*>)?\s*\(/g;
  for (const match of source.matchAll(pattern)) {
    if (match[1]) {
      names.add(match[1]);
    }
  }
  return [...names];
};

const readPackageModuleId = (
  rootDir: string,
  directory: string
): { moduleId: string; packageName: string } => {
  const moduleDir = join(rootDir, 'packages', 'modules', directory);
  let moduleId = directory;
  const manifestPath = join(moduleDir, 'src', 'manifest.ts');
  if (existsSync(manifestPath)) {
    const match = /\bid\s*:\s*['"]([^'"]+)['"]/.exec(
      readFileSync(manifestPath, 'utf8')
    );
    if (match?.[1]) {
      moduleId = match[1];
    }
  }
  let packageName = `@filcdev/module-${directory}`;
  const packageJsonPath = join(moduleDir, 'package.json');
  if (existsSync(packageJsonPath)) {
    try {
      const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
        name?: string;
      };
      if (pkg.name) {
        packageName = pkg.name;
      }
    } catch {
      // fall back to the conventional package name
    }
  }
  return { moduleId, packageName };
};

/**
 * Build table ownership from every schema file the boundary check scans:
 * package `server/schema.ts` and the kernel's core database schemas. Unknown
 * tables fail closed in the FK check.
 */
export const collectSchemaOwnership = (rootDir: string): SchemaOwnership => {
  const tablesByModule = new Map<string, Set<string>>();
  const kernelTables = new Set<string>();
  const moduleIdByPackageName = new Map<string, string>();

  const addTables = (moduleId: string, source: string) => {
    let tables = tablesByModule.get(moduleId);
    if (!tables) {
      tables = new Set<string>();
      tablesByModule.set(moduleId, tables);
    }
    for (const name of declaredTableNames(source)) {
      tables.add(name);
    }
  };

  for (const file of listSourceFiles(
    join(rootDir, 'packages', 'kernel', 'src', 'database', 'schema')
  )) {
    for (const name of declaredTableNames(readFileSync(file, 'utf8'))) {
      kernelTables.add(name);
    }
  }

  const packageModulesDir = join(rootDir, 'packages', 'modules');
  if (existsSync(packageModulesDir)) {
    for (const entry of readdirSync(packageModulesDir, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory()) {
        continue;
      }
      const schemaPath = join(
        packageModulesDir,
        entry.name,
        'src',
        'server',
        'schema.ts'
      );
      if (!existsSync(schemaPath)) {
        continue;
      }
      const { moduleId, packageName } = readPackageModuleId(
        rootDir,
        entry.name
      );
      moduleIdByPackageName.set(packageName, moduleId);
      addTables(moduleId, readFileSync(schemaPath, 'utf8'));
    }
  }

  return {
    kernelTables,
    moduleIdByPackageName,
    tablesByModule,
  };
};

type TableOwner =
  | { kind: 'self' }
  | { kind: 'kernel' }
  | {
      kind: 'module';
      known: boolean;
      moduleId: string;
      targetLabel: string;
    }
  | { kind: 'unknown'; targetLabel: string };

type SchemaImportContext = {
  file: string;
  schemaDir: string;
  ownerModuleId: string;
  ownerPackageName: string | null;
  ownership: SchemaOwnership;
};

const resolveSchemaImport = (
  specifier: string,
  ctx: SchemaImportContext
): TableOwner => {
  if (specifier.startsWith('.')) {
    const rel = relative(ctx.schemaDir, resolve(dirname(ctx.file), specifier));
    if (!rel.startsWith('..') && !rel.startsWith(sep) && rel !== '') {
      return { kind: 'self' };
    }
    return { kind: 'unknown', targetLabel: specifier };
  }
  if (specifier.startsWith('@filcdev/kernel/database/')) {
    return { kind: 'kernel' };
  }
  const packageInfo = modulePackageInfo(specifier);
  if (packageInfo && packageInfo.subpath === 'schema') {
    if (packageInfo.packageName === ctx.ownerPackageName) {
      return { kind: 'self' };
    }
    const moduleId =
      ctx.ownership.moduleIdByPackageName.get(packageInfo.packageName) ??
      packageInfo.packageName.slice('@filcdev/module-'.length);
    return {
      kind: 'module',
      known: false,
      moduleId,
      targetLabel: `${specifier}#${moduleId}`,
    };
  }
  return { kind: 'unknown', targetLabel: specifier };
};

const dependsOnClosure = (
  start: string,
  moduleDependsOn: ReadonlyMap<string, readonly string[]>
): Set<string> => {
  const seen = new Set<string>();
  const stack = [...(moduleDependsOn.get(start) ?? [])];
  while (stack.length > 0) {
    const next = stack.pop();
    if (!next || seen.has(next)) {
      continue;
    }
    seen.add(next);
    stack.push(...(moduleDependsOn.get(next) ?? []));
  }
  return seen;
};

const isAllowedSchemaModuleImport = (
  specifier: string,
  ctx: SchemaImportContext,
  dependsOn: readonly string[],
  moduleDependsOn: ReadonlyMap<string, readonly string[]>
): boolean => {
  const resolved = resolveSchemaImport(specifier, ctx);
  if (resolved.kind !== 'module') {
    return false;
  }
  if (resolved.moduleId === ctx.ownerModuleId) {
    return false;
  }
  if (!dependsOn.includes(resolved.moduleId)) {
    return false;
  }
  // Lower-layer only: the target must not transitively depend on us.
  return !dependsOnClosure(resolved.moduleId, moduleDependsOn).has(
    ctx.ownerModuleId
  );
};

const scanSchemaFile = (input: {
  source: string;
  file: string;
  fileLabel: string;
  schemaDir: string;
  ownerPackageName: string | null;
  ownerModuleId: string;
  dependsOn: readonly string[];
  moduleDependsOn: ReadonlyMap<string, readonly string[]>;
  ownership: SchemaOwnership;
  moduleLabel: string;
}): BoundaryViolation[] => {
  const violations: BoundaryViolation[] = [];
  const tableOwners = new Map<string, TableOwner>();
  const importContext: SchemaImportContext = {
    file: input.file,
    schemaDir: input.schemaDir,
    ownerModuleId: input.ownerModuleId,
    ownerPackageName: input.ownerPackageName,
    ownership: input.ownership,
  };

  for (const specifier of importSpecifiers(input.source)) {
    if (
      !isAllowedSchemaImport(specifier, input.file, input.schemaDir) &&
      !isAllowedSchemaModuleImport(
        specifier,
        importContext,
        input.dependsOn,
        input.moduleDependsOn
      )
    ) {
      violations.push(
        makeViolation(
          'schema-leaf',
          input.fileLabel,
          specifier,
          `${input.fileLabel} imports "${specifier}"; schema files must stay leaf-only (drizzle/zod/kernel database helpers, same-directory schema helpers or a declared lower-layer module schema for an FK)`,
          input.moduleLabel
        )
      );
    }
  }

  const declared = new Set(declaredTableNames(input.source));
  for (const local of declared) {
    tableOwners.set(local, { kind: 'self' });
  }

  for (const entry of importBindings(input.source)) {
    const resolved = resolveSchemaImport(entry.specifier, importContext);
    for (const binding of entry.bindings) {
      const owner: TableOwner =
        resolved.kind === 'module'
          ? {
              ...resolved,
              known:
                input.ownership.tablesByModule
                  .get(resolved.moduleId)
                  ?.has(binding.imported) ?? false,
            }
          : resolved;
      if (
        owner.kind === 'kernel' &&
        input.ownership.kernelTables.size > 0 &&
        !input.ownership.kernelTables.has(binding.imported)
      ) {
        tableOwners.set(binding.local, {
          kind: 'unknown',
          targetLabel: entry.specifier,
        });
      } else {
        tableOwners.set(binding.local, owner);
      }
    }
  }

  const declaredDeps = new Set(input.dependsOn);
  for (const dep of input.moduleDependsOn.get(input.ownerModuleId) ?? []) {
    declaredDeps.add(dep);
  }

  const referencePattern =
    /\.references\s*\([\s\S]*?=>\s*([A-Za-z_$][\w$]*)\s*\./g;
  for (const match of input.source.matchAll(referencePattern)) {
    const local = match[1];
    if (!local) {
      continue;
    }
    const owner = tableOwners.get(local);
    if (!owner) {
      violations.push(
        makeViolation(
          'cross-module-fk',
          input.fileLabel,
          `unknown#${local}`,
          `${input.fileLabel} declares a foreign key to "${local}", whose owning module cannot be determined; import the table from its owning module or kernel schema`,
          input.moduleLabel
        )
      );
      continue;
    }
    if (owner.kind === 'self' || owner.kind === 'kernel') {
      continue;
    }
    if (owner.kind === 'unknown') {
      violations.push(
        makeViolation(
          'cross-module-fk',
          input.fileLabel,
          `${owner.targetLabel}#${local}`,
          `${input.fileLabel} declares a foreign key to "${local}" from an unknown owning module (${owner.targetLabel}); cross-module FKs require a determinable lower-layer owning module declared in dependsOn`,
          input.moduleLabel
        )
      );
      continue;
    }
    if (!owner.known) {
      violations.push(
        makeViolation(
          'cross-module-fk',
          input.fileLabel,
          `${owner.targetLabel}#${local}`,
          `${input.fileLabel} declares a foreign key to "${local}", but table ownership for module "${owner.moduleId}" cannot be determined from its schema exports; cross-module FKs require a determinable owning module declared in dependsOn`,
          input.moduleLabel
        )
      );
      continue;
    }
    if (owner.moduleId === input.ownerModuleId) {
      continue;
    }

    if (declaredDeps.has(owner.moduleId)) {
      if (
        dependsOnClosure(owner.moduleId, input.moduleDependsOn).has(
          input.ownerModuleId
        )
      ) {
        violations.push(
          makeViolation(
            'cross-module-fk',
            input.fileLabel,
            `${owner.targetLabel}#${local}`,
            `${input.fileLabel} declares a cyclic cross-module foreign key to "${local}" (${owner.targetLabel}); "${owner.moduleId}" transitively depends on "${input.ownerModuleId}", so cross-module FKs may only point to a declared lower-layer dependsOn module`,
            input.moduleLabel
          )
        );
      }
      continue;
    }

    const targetDependsOnOwner = dependsOnClosure(
      owner.moduleId,
      input.moduleDependsOn
    ).has(input.ownerModuleId);
    const explanation = targetDependsOnOwner
      ? `module "${owner.moduleId}" depends on "${input.ownerModuleId}" (upward FK)`
      : `module "${owner.moduleId}" is not a declared dependsOn lower layer of "${input.ownerModuleId}" (sibling/undeclared dependency)`;
    violations.push(
      makeViolation(
        'cross-module-fk',
        input.fileLabel,
        `${owner.targetLabel}#${local}`,
        `${input.fileLabel} declares a cross-module foreign key to "${local}" (${owner.targetLabel}); ${explanation}; cross-module FKs are only allowed from a dependent module to a module declared in its dependsOn lower layer`,
        input.moduleLabel
      )
    );
  }

  return violations;
};

const UI_ONLY_IMPORTS = [
  '@filcdev/iris-runtime',
  '@filcdev/ui',
  '@tanstack/react-form',
  '@tanstack/react-query',
  '@tanstack/react-router',
  'lucide-react',
  'react',
  'react-dom',
  'react-i18next',
  'sonner',
];

const isUiOnlyImport = (specifier: string) =>
  UI_ONLY_IMPORTS.some(
    (prefix) => specifier === prefix || specifier.startsWith(`${prefix}/`)
  );

export type ModulePackageScanInput = {
  rootDir: string;
  directory: string;
  packageName: string;
  moduleId: string;
  moduleDeps: ReadonlySet<string>;
  dependsOn?: readonly string[];
  moduleDependsOn?: ReadonlyMap<string, readonly string[]>;
  ownership?: SchemaOwnership;
};

export const scanModulePackageDirectory = (
  input: ModulePackageScanInput
): BoundaryViolation[] => {
  const violations: BoundaryViolation[] = [];
  const moduleDir = join(input.rootDir, 'packages', 'modules', input.directory);
  const srcDir = join(moduleDir, 'src');
  const ownership = input.ownership ?? collectSchemaOwnership(input.rootDir);
  const moduleDependsOn = input.moduleDependsOn ?? new Map();

  for (const file of listSourceFiles(srcDir)) {
    const source = readFileSync(file, 'utf8');
    const rel = toPosix(relative(moduleDir, file));
    const fileLabel = `packages/modules/${input.directory}/${rel}`;
    const isUiFile = rel === 'src/ui' || rel.startsWith('src/ui/');
    const isMailTemplate = rel.startsWith('src/mail/templates/');
    const isSchema = rel.endsWith('/schema.ts') || rel === 'schema.ts';
    const schemaImportContext: SchemaImportContext = {
      file,
      ownerModuleId: input.moduleId,
      ownerPackageName: input.packageName,
      ownership,
      schemaDir: dirname(file),
    };

    if (isSchema) {
      violations.push(
        ...scanSchemaFile({
          dependsOn: input.dependsOn ?? [],
          file,
          fileLabel,
          moduleDependsOn,
          moduleLabel: input.moduleId,
          ownerModuleId: input.moduleId,
          ownerPackageName: input.packageName,
          ownership,
          schemaDir: dirname(file),
          source,
        })
      );
    }

    for (const specifier of importSpecifiers(source)) {
      const schemaModuleImport =
        isSchema &&
        isAllowedSchemaModuleImport(
          specifier,
          schemaImportContext,
          input.dependsOn ?? [],
          moduleDependsOn
        );
      if (specifier.startsWith('@/') || specifier.startsWith('apps/')) {
        violations.push(
          makeViolation(
            'package-alias',
            fileLabel,
            specifier,
            `${fileLabel} imports app-only path "${specifier}"; packages must resolve through workspace package exports`,
            input.moduleId
          )
        );
      }
      if (
        specifier.startsWith('@/orpc') ||
        specifier.startsWith('@/middleware') ||
        specifier.startsWith('@/index') ||
        specifier.startsWith('apps/chronos')
      ) {
        violations.push(
          makeViolation(
            'module-app-base',
            fileLabel,
            specifier,
            `${fileLabel} imports app base/middleware "${specifier}"; module packages must build their own implementer and use kernel guards`,
            input.moduleId
          )
        );
      }
      if (
        isPrivateWorkspaceSpecifier(specifier) ||
        relativeEscapes(specifier, file, moduleDir)
      ) {
        violations.push(
          makeViolation(
            'module-private-import',
            fileLabel,
            specifier,
            `${fileLabel} imports private path "${specifier}"; use a declared package export`,
            input.moduleId
          )
        );
      }
      if (specifier.startsWith('@filcdev/api')) {
        violations.push(
          makeViolation(
            'module-api-aggregator',
            fileLabel,
            specifier,
            `${fileLabel} imports @filcdev/api ("${specifier}"); module packages must not depend on the composed API package`,
            input.moduleId
          )
        );
      }

      const target = modulePackageInfo(specifier);
      if (target) {
        if (target.packageName === input.packageName) {
          violations.push(
            makeViolation(
              'module-self-import',
              fileLabel,
              specifier,
              `${fileLabel} imports its own package subpath "${specifier}"; use a relative import`,
              input.moduleId
            )
          );
        } else if (!schemaModuleImport) {
          if (!input.moduleDeps.has(target.packageName)) {
            violations.push(
              makeViolation(
                'cross-module-public-only',
                fileLabel,
                `${specifier}:undeclared`,
                `${fileLabel} imports "${specifier}" without declaring ${target.packageName} as a module dependency`,
                input.moduleId
              )
            );
          }
          if (target.subpath !== 'public') {
            violations.push(
              makeViolation(
                'cross-module-public-only',
                fileLabel,
                specifier,
                `${fileLabel} imports "${specifier}"; cross-module server imports must use ${target.packageName}/public`,
                input.moduleId
              )
            );
          }
        }
      }

      if (!isUiFile && !isMailTemplate && isUiOnlyImport(specifier)) {
        violations.push(
          makeViolation(
            'module-ui-import-in-server',
            fileLabel,
            specifier,
            `${fileLabel} server code imports UI-only "${specifier}"`,
            input.moduleId
          )
        );
      }
      const isBrowserSafeKernel =
        specifier.startsWith('@filcdev/kernel/contracts/') ||
        specifier === '@filcdev/kernel/auth' ||
        specifier === '@filcdev/kernel/auth/client' ||
        specifier === '@filcdev/kernel/auth/avatar';
      if (
        isUiFile &&
        ((specifier.startsWith('@filcdev/kernel/') && !isBrowserSafeKernel) ||
          specifier === '@filcdev/kernel' ||
          specifier === 'drizzle-orm' ||
          specifier.startsWith('drizzle-orm/') ||
          specifier.startsWith('@filcdev/api'))
      ) {
        violations.push(
          makeViolation(
            'module-ui-server-import',
            fileLabel,
            specifier,
            `${fileLabel} UI code imports server-only "${specifier}"; module UI must not pull kernel/db/server code into the client bundle`,
            input.moduleId
          )
        );
      }
    }
  }

  return violations;
};

export type WorkspacePackageScanInput = {
  rootDir: string;
  directory: string;
  relativeDirectory: string;
  packageName: string | undefined;
  exports: Record<string, unknown> | undefined;
};

export const scanWorkspacePackage = (
  input: WorkspacePackageScanInput
): BoundaryViolation[] => {
  const violations: BoundaryViolation[] = [];
  const packageDir = join(input.rootDir, input.relativeDirectory);
  const moduleLabel = `packages/${input.directory}`;
  const packageFileLabel = `${input.relativeDirectory}/package.json`;

  if (input.packageName === '@filcdev/kernel') {
    const pkgPath = join(packageDir, 'package.json');
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
        dependencies?: Record<string, string>;
      };
      for (const name of Object.keys(pkg.dependencies ?? {})) {
        if (name.startsWith('@filcdev/module-') || name === '@filcdev/api') {
          violations.push(
            makeViolation(
              'kernel-module-import',
              packageFileLabel,
              `dependency:${name}`,
              `Kernel package must not depend on ${name}`,
              'kernel'
            )
          );
        }
      }
    }
  }

  if (input.exports) {
    for (const [key, target] of Object.entries(input.exports)) {
      if (key.includes('*') || String(target).includes('*')) {
        violations.push(
          makeViolation(
            'wildcard-export',
            packageFileLabel,
            key,
            `${packageFileLabel} has wildcard export "${key}"; use explicit subpath exports`,
            moduleLabel
          )
        );
      }
    }
  }

  for (const file of listSourceFiles(join(packageDir, 'src'))) {
    const source = readFileSync(file, 'utf8');
    const rel = toPosix(relative(packageDir, file));
    const fileLabel = `${input.relativeDirectory}/${rel}`;

    for (const specifier of importSpecifiers(source)) {
      if (specifier.startsWith('@/') || specifier.startsWith('apps/')) {
        violations.push(
          makeViolation(
            'package-alias',
            fileLabel,
            specifier,
            `${fileLabel} imports app-only path "${specifier}"; packages must resolve through workspace package exports`,
            moduleLabel
          )
        );
      }
      if (
        isPrivateWorkspaceSpecifier(specifier) ||
        relativeEscapes(specifier, file, packageDir)
      ) {
        violations.push(
          makeViolation(
            'module-private-import',
            fileLabel,
            specifier,
            `${fileLabel} imports private path "${specifier}"; use a declared package export`,
            moduleLabel
          )
        );
      }
      if (
        input.packageName === '@filcdev/kernel' &&
        specifier.startsWith('@filcdev/module-')
      ) {
        violations.push(
          makeViolation(
            'kernel-module-import',
            fileLabel,
            specifier,
            `packages/kernel/${rel} imports module package "${specifier}"; kernel must stay below modules`,
            'kernel'
          )
        );
      }
      if (
        input.packageName !== '@filcdev/api' &&
        input.packageName !== '@filcdev/kernel' &&
        specifier.startsWith('@filcdev/api')
      ) {
        violations.push(
          makeViolation(
            'package-api-aggregator',
            fileLabel,
            specifier,
            `${fileLabel} imports @filcdev/api ("${specifier}"); only the composed API consumer surface should depend on the aggregator`,
            moduleLabel
          )
        );
      }
    }
  }

  return violations;
};

export const scanFrontendModuleImports = (
  rootDir: string,
  roots: readonly string[]
): BoundaryViolation[] => {
  const violations: BoundaryViolation[] = [];
  const allowed = new Set(['locales', 'schemas', 'ui']);

  for (const root of roots) {
    const rootPath = join(rootDir, root);
    for (const file of listSourceFiles(rootPath)) {
      const source = readFileSync(file, 'utf8');
      const rel = toPosix(relative(rootPath, file));
      const fileLabel = `${root}/${rel}`;
      for (const specifier of importSpecifiers(source)) {
        if (!specifier.startsWith('@filcdev/module-')) {
          continue;
        }
        const target = modulePackageInfo(specifier);
        const top = target?.subpath.split('/')[0] ?? '';
        if (target && !allowed.has(top)) {
          violations.push(
            makeViolation(
              'frontend-module-import',
              fileLabel,
              specifier,
              `${fileLabel} imports module server export "${specifier}"; frontend apps may only import module ./ui, ./schemas and ./locales`,
              root
            )
          );
        }
      }
    }
  }

  return violations;
};

const PURE_REEXPORT_STATEMENT =
  /\bexport\s+(?:type\s+)?(?:\*(?:\s+as\s+[A-Za-z_$][\w$]*)?|\{[^}]*\})\s+from\s+['"]([^'"]+)['"]\s*;?/g;

/**
 * Whether a file's entire content is `export ... from '...'` statements.
 * Returns the target specifiers, or null when the file has any other code.
 */
export const pureReexportTargets = (source: string): string[] | null => {
  const withoutComments = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  const targets: string[] = [];
  const remainder = withoutComments.replace(
    PURE_REEXPORT_STATEMENT,
    (_statement, specifier: string) => {
      targets.push(specifier);
      return '';
    }
  );
  if (targets.length === 0) {
    return null;
  }
  return remainder.replace(/[;\s]/g, '') === '' ? targets : null;
};

export const APP_SOURCE_ROOTS = ['apps/iris/src', 'apps/chronos/src'] as const;

/**
 * App code must import shared helpers directly from the owning package or
 * feature. Pure re-export files under apps are pass-through shims and fail
 * unless explicitly registered in module-shims.json; package barrels are out
 * of scope.
 */
export const scanAppPassThroughReexports = (
  rootDir: string,
  roots: readonly string[],
  registrations: readonly ShimRegistration[] = []
): BoundaryViolation[] => {
  const violations: BoundaryViolation[] = [];
  const registered = new Set(
    registrations
      .map((registration) => registration.path?.trim())
      .filter(Boolean)
  );
  for (const root of roots) {
    const rootPath = join(rootDir, root);
    for (const file of listSourceFiles(rootPath)) {
      const source = readFileSync(file, 'utf8');
      const targets = pureReexportTargets(source);
      if (!targets) {
        continue;
      }
      const fileLabel = toPosix(relative(rootDir, file));
      if (registered.has(fileLabel)) {
        continue;
      }
      const targetList = targets.join(', ');
      violations.push(
        makeViolation(
          'pass-through-reexport',
          fileLabel,
          `re-export:${targets.join(',')}`,
          `${fileLabel} is a pure re-export shim (${targetList}); import directly from ${targetList}, or register it with owner and removalCondition in apps/chronos/scripts/module-shims.json`,
          root
        )
      );
    }
  }
  return violations;
};

/**
 * Legitimate app-level utils. Keep this list small and explicit: anything not
 * listed belongs beside its feature or in a shared package. Chronos has no
 * src/utils directory at all.
 */
export const APP_UTILS_ALLOWLIST: Readonly<Record<string, readonly string[]>> =
  {
    'apps/iris/src/utils': [
      'admin-ui-permissions.ts',
      'auth-redirect.test.ts',
      'auth-redirect.ts',
      'i18n.ts',
      'notification-schema-parity.test.ts',
      'orpc.ts',
      'request.ts',
      'telemetry.ts',
      'web-vitals.ts',
    ],
  };

const FORBIDDEN_UTILS_DIRS = ['apps/chronos/src/utils'] as const;

/**
 * Guard against stray utility buckets reappearing in apps. Chronos' utils
 * directory must not exist; Iris may only keep the explicit allowlist of
 * genuine app utilities.
 */
export const scanAppUtilsGuardrail = (rootDir: string): BoundaryViolation[] => {
  const violations: BoundaryViolation[] = [];
  for (const forbidden of FORBIDDEN_UTILS_DIRS) {
    if (existsSync(join(rootDir, forbidden))) {
      violations.push(
        makeViolation(
          'stray-utils',
          forbidden,
          'directory-exists',
          `${forbidden} must not exist; keep shared code in packages or beside its feature`,
          'apps'
        )
      );
    }
  }
  for (const [directory, allowed] of Object.entries(APP_UTILS_ALLOWLIST)) {
    const directoryPath = join(rootDir, directory);
    if (!existsSync(directoryPath)) {
      continue;
    }
    const allowedSet = new Set(allowed);
    for (const file of listSourceFiles(directoryPath)) {
      const rel = toPosix(relative(directoryPath, file));
      if (allowedSet.has(rel)) {
        continue;
      }
      violations.push(
        makeViolation(
          'stray-utils',
          `${directory}/${rel}`,
          `unlisted:${rel}`,
          `${directory}/${rel} is not in the app utils allowlist; colocate it with its feature or move it to a shared package`,
          'apps'
        )
      );
    }
  }
  return violations;
};

export const findShimCandidates = (
  rootDir: string,
  roots: readonly string[]
): ShimCandidate[] => {
  const candidates: ShimCandidate[] = [];
  const namePattern = /(?:^|[-_.])(?:shim|shims|compat|legacy)(?:[-_.]|$)/i;
  const reexportPattern =
    /\bexport\s+(?:type\s+)?(?:\*|\{[^}]*\})\s+from\s+['"]([^'"]+)['"]/g;
  const markerPattern =
    /\/\/[^\n]*@(?:legacy-)?shim\b|\/\*[\s\S]*?@(?:legacy-)?shim\b/;

  for (const root of roots) {
    const rootPath = join(rootDir, root);
    for (const file of listSourceFiles(rootPath)) {
      const source = readFileSync(file, 'utf8');
      const rel = toPosix(relative(rootDir, file));
      const appPureReexport =
        APP_SOURCE_ROOTS.some((appRoot) => rel.startsWith(`${appRoot}/`)) &&
        pureReexportTargets(source) !== null;
      if (namePattern.test(rel)) {
        candidates.push({ file: rel, reason: 'shim-like-path' });
      }
      if (markerPattern.test(source)) {
        candidates.push({ file: rel, reason: 'shim-marker' });
      }
      const seen = new Set<string>();
      for (const match of source.matchAll(reexportPattern)) {
        const specifier = match[1];
        if (!specifier || seen.has(specifier) || appPureReexport) {
          continue;
        }
        if (
          specifier.startsWith('@/') ||
          specifier.startsWith('apps/') ||
          specifier.startsWith('@filcdev/api/domains') ||
          specifier.startsWith('@filcdev/module-')
        ) {
          seen.add(specifier);
          candidates.push({
            file: rel,
            reason: `re-export:${specifier}`,
          });
        }
      }
    }
  }

  return candidates;
};

export const checkShimRegistry = (
  rootDir: string,
  candidates: readonly ShimCandidate[],
  registrations: readonly ShimRegistration[]
): ShimCheckResult => {
  const violations: BoundaryViolation[] = [];
  const stalePaths: string[] = [];
  const byPath = new Map<string, ShimRegistration>();
  const invalidPaths = new Set<string>();

  for (const registration of registrations) {
    const path = registration.path?.trim() ?? '';
    const owner = registration.owner?.trim() ?? '';
    const removalCondition = registration.removalCondition?.trim() ?? '';
    if (!path || !owner || !removalCondition) {
      if (path) {
        invalidPaths.add(path);
      }
      violations.push(
        makeViolation(
          'shim-invalid',
          path || '(missing path)',
          'missing-fields',
          `Shim registration "${path || '(missing path)'}" must record a path, owner and removalCondition`,
          'shims'
        )
      );
      continue;
    }
    if (byPath.has(path)) {
      violations.push(
        makeViolation(
          'shim-invalid',
          path,
          'duplicate-path',
          `Shim registration "${path}" is listed more than once`,
          'shims'
        )
      );
      continue;
    }
    byPath.set(path, registration);
    if (!existsSync(join(rootDir, path))) {
      stalePaths.push(path);
    }
  }

  for (const candidate of candidates) {
    if (!byPath.has(candidate.file) && !invalidPaths.has(candidate.file)) {
      violations.push(
        makeViolation(
          'shim-unregistered',
          candidate.file,
          candidate.reason,
          `${candidate.file} looks like a temporary shim/re-export (${candidate.reason}); register it with owner and removalCondition in apps/chronos/scripts/module-shims.json`,
          'shims'
        )
      );
    }
  }

  return { stalePaths, violations };
};

export const applyBoundaryBaseline = (
  violations: readonly BoundaryViolation[],
  baselineKeys: Iterable<string>
): {
  uniqueViolations: BoundaryViolation[];
  newViolations: BoundaryViolation[];
  baselinedViolations: BoundaryViolation[];
  staleKeys: string[];
} => {
  const baseline = new Set(baselineKeys);
  const unique = new Map<string, BoundaryViolation>();
  for (const violation of violations) {
    unique.set(violation.key, violation);
  }
  const uniqueViolations = [...unique.values()].sort((a, b) =>
    a.key.localeCompare(b.key)
  );
  const newViolations = uniqueViolations.filter(
    (violation) => !baseline.has(violation.key)
  );
  const baselinedViolations = uniqueViolations.filter((violation) =>
    baseline.has(violation.key)
  );
  const currentKeys = new Set(
    uniqueViolations.map((violation) => violation.key)
  );
  const staleKeys = [...baseline]
    .filter((key) => !currentKeys.has(key))
    .sort((a, b) => a.localeCompare(b));
  return {
    baselinedViolations,
    newViolations,
    staleKeys,
    uniqueViolations,
  };
};

export const parseBaseline = (text: string): BoundaryBaseline => {
  const parsed = JSON.parse(text) as Partial<BoundaryBaseline>;
  if (
    parsed.version !== 1 ||
    !Array.isArray(parsed.violations) ||
    parsed.violations.some((key) => typeof key !== 'string')
  ) {
    throw new Error(
      'Invalid module boundary baseline: expected { version: 1, violations: string[] }'
    );
  }
  return { version: 1, violations: parsed.violations };
};

/**
 * Every feature module lives in packages/modules; app-local module manifests
 * (or a restored features/core-admin directory) are rejected outright.
 */
export const scanAppLocalModules = (rootDir: string): BoundaryViolation[] => {
  const violations: BoundaryViolation[] = [];
  const appsSrc = join(rootDir, 'apps', 'chronos', 'src');
  const coreAdminDir = join(appsSrc, 'features', 'core-admin');
  if (existsSync(coreAdminDir)) {
    violations.push(
      makeViolation(
        'app-local-module',
        'apps/chronos/src/features/core-admin',
        'directory-exists',
        'apps/chronos/src/features/core-admin must not exist; every module is a golden package under packages/modules/<id>',
        'apps'
      )
    );
  }
  for (const file of listSourceFiles(appsSrc)) {
    if (!file.endsWith(`${sep}_manifest.ts`)) {
      continue;
    }
    const fileLabel = toPosix(relative(rootDir, file));
    violations.push(
      makeViolation(
        'app-local-module',
        fileLabel,
        'manifest',
        `${fileLabel} is an app-local module manifest; extract the module to packages/modules/<id>`,
        'apps'
      )
    );
  }
  return violations;
};

export const parseShimRegistry = (text: string): ShimRegistration[] => {
  const parsed = JSON.parse(text) as { shims?: unknown };
  if (!Array.isArray(parsed.shims)) {
    throw new Error(
      'Invalid module shim registry: expected { shims: ShimRegistration[] }'
    );
  }
  return parsed.shims as ShimRegistration[];
};
