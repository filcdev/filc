import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

type LiteralValue =
  | LiteralValue[]
  | null
  | boolean
  | number
  | string
  | { [key: string]: LiteralValue }
  | { $ref: string };

export type PackageJsonLike = {
  exports?: Record<string, string>;
  name?: string;
  [key: string]: unknown;
};

export type ScannedRoute = {
  layout: string;
  path: string;
  shell?: string;
};

export type ScannedNav = {
  adminSections: Array<{
    devOnly?: boolean;
    id: string;
    items: Array<{ order: number; titleKey: string; url: string }>;
    labelKey: string;
    moduleId?: string;
    order: number;
  }>;
  navbarActions: Array<{ id: string; order: number }>;
  navbarItems: Array<{ order: number; titleKey: string; url: string }>;
};

export type ScannedSettings = Array<{
  id: string;
  labelKey: string;
  order: number;
}>;

export type ScannedModuleUi = {
  hasKioskKinds: boolean;
  hasNav: boolean;
  hasRoutes: boolean;
  hasSettings: boolean;
  hasUiDir: boolean;
  kioskKinds: Array<{ kind: string }>;
  nav?: ScannedNav;
  presentationExport: string;
  routes: ScannedRoute[];
  settings: ScannedSettings;
};

const isRef = (value: LiteralValue): value is { $ref: string } =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  typeof (value as { $ref?: unknown }).$ref === 'string';

const isObject = (
  value: LiteralValue | undefined
): value is Record<string, LiteralValue> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  !isRef(value);

class LiteralParser {
  private index: number;

  constructor(
    private readonly source: string,
    start: number
  ) {
    this.index = start;
  }

  private skipTrivia(): void {
    while (this.index < this.source.length) {
      const char = this.source[this.index];
      if (char && /\s/.test(char)) {
        this.index += 1;
        continue;
      }
      if (this.source.startsWith('//', this.index)) {
        const end = this.source.indexOf('\n', this.index);
        this.index = end === -1 ? this.source.length : end + 1;
        continue;
      }
      if (this.source.startsWith('/*', this.index)) {
        const end = this.source.indexOf('*/', this.index + 2);
        this.index = end === -1 ? this.source.length : end + 2;
        continue;
      }
      break;
    }
  }

  private parseString(): string {
    const quote = this.source[this.index];
    if (!quote) {
      throw new Error('Unexpected end of source');
    }
    this.index += 1;
    let result = '';
    while (this.index < this.source.length) {
      const char = this.source[this.index];
      this.index += 1;
      if (char === quote) {
        return result;
      }
      if (char !== '\\') {
        result += char;
        continue;
      }
      const escaped = this.source[this.index];
      this.index += 1;
      if (escaped === 'n') {
        result += '\n';
      } else if (escaped === 'r') {
        result += '\r';
      } else if (escaped === 't') {
        result += '\t';
      } else if (escaped !== undefined) {
        result += escaped;
      }
    }
    throw new Error('Unterminated string literal');
  }

  private parseNumber(): number {
    const match = /^-?\d+(?:\.\d+)?/.exec(this.source.slice(this.index));
    if (!match) {
      throw new Error('Invalid number literal');
    }
    this.index += match[0].length;
    return Number(match[0]);
  }

  private parseIdentifier(): string {
    const match = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/.exec(
      this.source.slice(this.index)
    );
    if (!match) {
      throw new Error(
        `Invalid identifier near: ${this.source.slice(this.index, this.index + 40)}`
      );
    }
    this.index += match[0].length;
    return match[0];
  }

  parseValue(): LiteralValue {
    this.skipTrivia();
    const char = this.source[this.index];
    if (!char) {
      throw new Error('Unexpected end of source');
    }
    if (char === "'" || char === '"') {
      return this.parseString();
    }
    if (char === '{') {
      return this.parseObject();
    }
    if (char === '[') {
      return this.parseArray();
    }
    if (char === '-' || /\d/.test(char)) {
      return this.parseNumber();
    }
    if (/[A-Za-z_$]/.test(char)) {
      const identifier = this.parseIdentifier();
      if (identifier === 'true') {
        return true;
      }
      if (identifier === 'false') {
        return false;
      }
      if (identifier === 'null') {
        return null;
      }
      return { $ref: identifier };
    }
    throw new Error(`Unexpected character "${char}" at index ${this.index}`);
  }

  private parseObject(): Record<string, LiteralValue> {
    this.index += 1;
    const result: Record<string, LiteralValue> = {};
    while (true) {
      this.skipTrivia();
      if (this.source[this.index] === '}') {
        this.index += 1;
        return result;
      }
      if (this.source.startsWith('...', this.index)) {
        this.index += 3;
        this.parseValue();
      } else {
        let key: string;
        const char = this.source[this.index];
        if (char === "'" || char === '"') {
          key = this.parseString();
        } else {
          key = this.parseIdentifier().split('.')[0] ?? '';
        }
        this.skipTrivia();
        if (this.source[this.index] === ':') {
          this.index += 1;
          result[key] = this.parseValue();
        } else {
          result[key] = { $ref: key };
        }
      }
      this.skipTrivia();
      if (this.source[this.index] === ',') {
        this.index += 1;
        continue;
      }
      if (this.source[this.index] === '}') {
        this.index += 1;
        return result;
      }
      throw new Error(
        `Expected "," or "}" near: ${this.source.slice(this.index, this.index + 40)}`
      );
    }
  }

  private parseArray(): LiteralValue[] {
    this.index += 1;
    const result: LiteralValue[] = [];
    while (true) {
      this.skipTrivia();
      if (this.source[this.index] === ']') {
        this.index += 1;
        return result;
      }
      result.push(this.parseValue());
      this.skipTrivia();
      if (this.source[this.index] === ',') {
        this.index += 1;
        continue;
      }
      if (this.source[this.index] === ']') {
        this.index += 1;
        return result;
      }
      throw new Error(
        `Expected "," or "]" near: ${this.source.slice(this.index, this.index + 40)}`
      );
    }
  }
}

const findInitializerIndex = (source: string, exportName: string): number => {
  const pattern = new RegExp(`\\bexport\\s+const\\s+${exportName}\\b`);
  const match = pattern.exec(source);
  if (!match) {
    throw new Error(`Missing export const ${exportName}`);
  }
  let index = match.index + match[0].length;
  while (index < source.length) {
    const char = source[index];
    if (
      char === '=' &&
      source[index + 1] !== '>' &&
      source[index - 1] !== '='
    ) {
      index += 1;
      break;
    }
    index += 1;
  }
  while (index < source.length) {
    const char = source[index];
    if (char && /\s/.test(char)) {
      index += 1;
      continue;
    }
    if (source.startsWith('//', index)) {
      const end = source.indexOf('\n', index);
      index = end === -1 ? source.length : end + 1;
      continue;
    }
    if (source.startsWith('/*', index)) {
      const end = source.indexOf('*/', index + 2);
      index = end === -1 ? source.length : end + 2;
      continue;
    }
    break;
  }
  return index;
};

export const parseExportedLiteral = (
  source: string,
  exportName: string
): LiteralValue => {
  const start = findInitializerIndex(source, exportName);
  return new LiteralParser(source, start).parseValue();
};

const requireString = (
  object: Record<string, LiteralValue>,
  key: string,
  context: string
): string => {
  const value = object[key];
  if (typeof value !== 'string') {
    throw new Error(`${context} field "${key}" must be a string literal`);
  }
  return value;
};

const optionalString = (
  object: Record<string, LiteralValue>,
  key: string,
  context: string
): string | undefined => {
  const value = object[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(`${context} field "${key}" must be a string literal`);
  }
  return value;
};

const requireNumber = (
  object: Record<string, LiteralValue>,
  key: string,
  context: string
): number => {
  const value = object[key];
  if (typeof value !== 'number') {
    throw new Error(`${context} field "${key}" must be a number literal`);
  }
  return value;
};

const optionalBoolean = (
  object: Record<string, LiteralValue>,
  key: string,
  context: string
): boolean | undefined => {
  const value = object[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'boolean') {
    throw new Error(`${context} field "${key}" must be a boolean literal`);
  }
  return value;
};

const requireArray = (
  value: LiteralValue | undefined,
  context: string
): LiteralValue[] => {
  if (!Array.isArray(value)) {
    throw new Error(`${context} must be an array literal`);
  }
  return value;
};

const requireObject = (
  value: LiteralValue | undefined,
  context: string
): Record<string, LiteralValue> => {
  if (!isObject(value)) {
    throw new Error(`${context} must be an object literal`);
  }
  return value;
};

const requireRef = (
  object: Record<string, LiteralValue>,
  key: string,
  context: string
): string => {
  const value = object[key];
  if (value === undefined) {
    throw new Error(`${context} is missing "${key}"`);
  }
  if (isRef(value)) {
    return value.$ref;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return value;
  }
  throw new Error(
    `${context} field "${key}" must be an identifier or non-empty string literal`
  );
};

export const exportedConstNames = (source: string): string[] => {
  const names = new Set<string>();
  for (const match of source.matchAll(
    /\bexport\s+const\s+([A-Za-z_$][\w$]*)/g
  )) {
    if (match[1]) {
      names.add(match[1]);
    }
  }
  return [...names];
};

const label = (input: { packageName: string; relativePath: string }) =>
  `${input.packageName} (${input.relativePath})`;

const exportTarget = (
  pkg: PackageJsonLike,
  packageName: string,
  moduleRoot: string,
  subpath: string
): string | undefined => {
  const key = `./${subpath}`;
  const target = pkg.exports?.[key];
  if (target && !existsSync(join(moduleRoot, target))) {
    throw new Error(
      `Module package "${packageName}" exports "./${subpath}" but its file "${target}" is missing`
    );
  }
  return target;
};

const conventionalFile = (
  moduleRoot: string,
  relativePath: string
): string | undefined => {
  const full = join(moduleRoot, relativePath);
  return existsSync(full) ? full : undefined;
};

const readSource = (path: string): string => readFileSync(path, 'utf8');

const declarationSegment = (
  source: string,
  name: string,
  context: string
): string => {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const declaration = new RegExp(`(?:export\\s+)?const\\s+${escaped}\\b`).exec(
    source
  );
  if (!declaration) {
    throw new Error(`${context}: "${name}" must be declared in the same file`);
  }
  const start = declaration.index + declaration[0].length;
  const next = /(?:^|\n)(?:export\s+)?(?:const|function|class)\s+/g;
  next.lastIndex = start;
  const nextMatch = next.exec(source);
  return source.slice(start, nextMatch?.index ?? source.length);
};

const routePathFor = (source: string, routeRef: string, context: string) => {
  const segment = declarationSegment(source, routeRef, context);
  const pathMatch = /\bpath:\s*(['"])([^'"]+)\1/.exec(segment);
  if (!pathMatch?.[2]) {
    throw new Error(
      `${context}: route factory "${routeRef}" has no literal path option`
    );
  }
  return pathMatch[2];
};

const scanPresentation = (input: {
  moduleId: string;
  moduleRoot: string;
  packageName: string;
  pkg: PackageJsonLike;
}): string => {
  const target = exportTarget(
    input.pkg,
    input.packageName,
    input.moduleRoot,
    'ui/presentation'
  );
  if (!target) {
    throw new Error(
      `Module package "${input.packageName}" must export "./ui/presentation" (src/ui/presentation.ts)`
    );
  }
  const path = join(input.moduleRoot, target);
  const source = readSource(path);
  const names = exportedConstNames(source).filter((name) =>
    name.endsWith('Presentation')
  );
  if (names.length !== 1) {
    throw new Error(
      `${label({ ...input, relativePath: target })} must export exactly one *Presentation descriptor (found: ${names.join(', ') || 'none'})`
    );
  }
  const [exportName] = names;
  if (!exportName) {
    throw new Error(
      `${label({ ...input, relativePath: target })} must export a *Presentation descriptor`
    );
  }
  const descriptor = requireObject(
    parseExportedLiteral(source, exportName),
    `${input.packageName} ${exportName}`
  );
  requireRef(descriptor, 'icon', `${input.packageName} ${exportName}`);
  const nameKey = requireString(
    descriptor,
    'nameKey',
    `${input.packageName} ${exportName}`
  );
  const descriptionKey = requireString(
    descriptor,
    'descriptionKey',
    `${input.packageName} ${exportName}`
  );
  if (nameKey !== `modules.${input.moduleId}.name`) {
    throw new Error(
      `${input.packageName} ${exportName} nameKey must be "modules.${input.moduleId}.name" (found "${nameKey}")`
    );
  }
  if (descriptionKey !== `modules.${input.moduleId}.description`) {
    throw new Error(
      `${input.packageName} ${exportName} descriptionKey must be "modules.${input.moduleId}.description" (found "${descriptionKey}")`
    );
  }
  return exportName;
};

const scanLocales = (input: {
  moduleId: string;
  moduleRoot: string;
  packageName: string;
  pkg: PackageJsonLike;
}) => {
  const target = exportTarget(
    input.pkg,
    input.packageName,
    input.moduleRoot,
    'locales'
  );
  if (!target) {
    throw new Error(
      `Module package "${input.packageName}" must export "./locales" (src/locales/index.ts)`
    );
  }
  const source = readSource(join(input.moduleRoot, target));
  if (!/\bexport\s+default\b/.test(source)) {
    throw new Error(
      `Module package "${input.packageName}" locales entry must have a default export`
    );
  }
  for (const lng of ['en', 'hu'] as const) {
    const localePath = join(input.moduleRoot, 'src', 'locales', `${lng}.json`);
    if (!existsSync(localePath)) {
      throw new Error(
        `Module package "${input.packageName}" must include src/locales/${lng}.json with modules.${input.moduleId}.{name,description}`
      );
    }
    let tree: unknown;
    try {
      tree = JSON.parse(readSource(localePath));
    } catch (error) {
      throw new Error(
        `Module package "${input.packageName}" has invalid JSON in src/locales/${lng}.json: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error }
      );
    }
    const modules =
      tree && typeof tree === 'object'
        ? (tree as { modules?: unknown }).modules
        : undefined;
    const descriptor =
      modules && typeof modules === 'object'
        ? (modules as Record<string, unknown>)[input.moduleId]
        : undefined;
    const record =
      descriptor && typeof descriptor === 'object'
        ? (descriptor as Record<string, unknown>)
        : undefined;
    for (const field of ['name', 'description'] as const) {
      const value = record?.[field];
      if (typeof value !== 'string' || value.trim().length === 0) {
        throw new Error(
          `Module package "${input.packageName}" src/locales/${lng}.json must define non-empty modules.${input.moduleId}.${field}`
        );
      }
    }
  }
};

const scanRoutes = (input: {
  moduleId: string;
  moduleRoot: string;
  packageName: string;
  pkg: PackageJsonLike;
}): ScannedRoute[] => {
  const file = conventionalFile(input.moduleRoot, 'src/ui/routes.ts');
  const target = exportTarget(
    input.pkg,
    input.packageName,
    input.moduleRoot,
    'ui/routes'
  );
  if (!file && !target) {
    return [];
  }
  if (!target) {
    throw new Error(
      `Module package "${input.packageName}" has src/ui/routes.ts but no "./ui/routes" export`
    );
  }
  const source = readSource(join(input.moduleRoot, target));
  const context = label({ ...input, relativePath: target });
  if (!exportedConstNames(source).includes('moduleRoutes')) {
    throw new Error(`${context} must export const moduleRoutes`);
  }
  const descriptors = requireArray(
    parseExportedLiteral(source, 'moduleRoutes'),
    `${context} moduleRoutes`
  );
  const layouts = new Set(['admin', 'private', 'public', 'kiosk']);
  const shells = new Set(['navbar']);
  return descriptors.map((value, index) => {
    const descriptor = requireObject(
      value,
      `${context} moduleRoutes[${index}]`
    );
    const layout = requireString(
      descriptor,
      'layout',
      `${context} moduleRoutes[${index}]`
    );
    if (!layouts.has(layout)) {
      throw new Error(
        `${context} moduleRoutes[${index}] has unknown layout "${layout}"`
      );
    }
    const shell = optionalString(
      descriptor,
      'shell',
      `${context} moduleRoutes[${index}]`
    );
    if (shell && !shells.has(shell)) {
      throw new Error(
        `${context} moduleRoutes[${index}] has unknown shell "${shell}"`
      );
    }
    const routeRef = requireRef(
      descriptor,
      'route',
      `${context} moduleRoutes[${index}]`
    );
    const path = routePathFor(source, routeRef, context);
    if (!path.startsWith('/')) {
      throw new Error(
        `${context} route "${routeRef}" path "${path}" must start with "/"`
      );
    }
    return shell ? { layout, path, shell } : { layout, path };
  });
};

const scanNav = (input: {
  moduleId: string;
  moduleRoot: string;
  packageName: string;
  pkg: PackageJsonLike;
}): ScannedNav | undefined => {
  const file = conventionalFile(input.moduleRoot, 'src/ui/nav.ts');
  const target = exportTarget(
    input.pkg,
    input.packageName,
    input.moduleRoot,
    'ui/nav'
  );
  if (!file && !target) {
    return undefined;
  }
  if (!target) {
    throw new Error(
      `Module package "${input.packageName}" has src/ui/nav.ts but no "./ui/nav" export`
    );
  }
  const source = readSource(join(input.moduleRoot, target));
  const context = label({ ...input, relativePath: target });
  if (!exportedConstNames(source).includes('moduleNav')) {
    throw new Error(`${context} must export const moduleNav`);
  }
  const root = requireObject(
    parseExportedLiteral(source, 'moduleNav'),
    `${context} moduleNav`
  );
  const adminSections = requireArray(
    root.adminSections ?? [],
    `${context} moduleNav.adminSections`
  ).map((value, sectionIndex) => {
    const sectionContext = `${context} adminSections[${sectionIndex}]`;
    const section = requireObject(value, sectionContext);
    const moduleId = optionalString(section, 'moduleId', sectionContext);
    if (moduleId !== undefined && moduleId !== input.moduleId) {
      throw new Error(
        `${sectionContext} moduleId "${moduleId}" must match module "${input.moduleId}"`
      );
    }
    const items = requireArray(section.items, `${sectionContext}.items`).map(
      (itemValue, itemIndex) => {
        const itemContext = `${sectionContext}.items[${itemIndex}]`;
        const item = requireObject(itemValue, itemContext);
        requireRef(item, 'icon', itemContext);
        const itemModuleId = requireString(item, 'moduleId', itemContext);
        if (itemModuleId !== input.moduleId) {
          throw new Error(
            `${itemContext} moduleId "${itemModuleId}" must match module "${input.moduleId}"`
          );
        }
        const url = requireString(item, 'url', itemContext);
        if (!url.startsWith('/')) {
          throw new Error(`${itemContext} url "${url}" must start with "/"`);
        }
        return {
          order: requireNumber(item, 'order', itemContext),
          titleKey: requireString(item, 'titleKey', itemContext),
          url,
        };
      }
    );
    const devOnly = optionalBoolean(section, 'devOnly', sectionContext);
    return {
      ...(devOnly === undefined ? {} : { devOnly }),
      id: requireString(section, 'id', sectionContext),
      items,
      labelKey: requireString(section, 'labelKey', sectionContext),
      ...(moduleId === undefined ? {} : { moduleId }),
      order: requireNumber(section, 'order', sectionContext),
    };
  });
  const navbarItems = requireArray(
    root.navbarItems ?? [],
    `${context} moduleNav.navbarItems`
  ).map((value, index) => {
    const itemContext = `${context} navbarItems[${index}]`;
    const item = requireObject(value, itemContext);
    requireRef(item, 'icon', itemContext);
    const moduleId = requireString(item, 'moduleId', itemContext);
    if (moduleId !== input.moduleId) {
      throw new Error(
        `${itemContext} moduleId "${moduleId}" must match module "${input.moduleId}"`
      );
    }
    const url = requireString(item, 'url', itemContext);
    if (!url.startsWith('/')) {
      throw new Error(`${itemContext} url "${url}" must start with "/"`);
    }
    return {
      order: requireNumber(item, 'order', itemContext),
      titleKey: requireString(item, 'titleKey', itemContext),
      url,
    };
  });
  const navbarActions = requireArray(
    root.navbarActions ?? [],
    `${context} moduleNav.navbarActions`
  ).map((value, index) => {
    const actionContext = `${context} navbarActions[${index}]`;
    const action = requireObject(value, actionContext);
    const id = requireString(action, 'id', actionContext);
    requireRef(action, 'load', actionContext);
    optionalBoolean(action, 'signedInOnly', actionContext);
    return { id, order: requireNumber(action, 'order', actionContext) };
  });
  return { adminSections, navbarActions, navbarItems };
};

const scanSettings = (input: {
  moduleRoot: string;
  packageName: string;
  pkg: PackageJsonLike;
}): ScannedSettings => {
  const file = conventionalFile(input.moduleRoot, 'src/ui/settings.ts');
  const target = exportTarget(
    input.pkg,
    input.packageName,
    input.moduleRoot,
    'ui/settings'
  );
  if (!file && !target) {
    return [];
  }
  if (!target) {
    throw new Error(
      `Module package "${input.packageName}" has src/ui/settings.ts but no "./ui/settings" export`
    );
  }
  const source = readSource(join(input.moduleRoot, target));
  const context = label({ ...input, relativePath: target });
  if (!exportedConstNames(source).includes('moduleSettings')) {
    throw new Error(`${context} must export const moduleSettings`);
  }
  const entries = requireArray(
    parseExportedLiteral(source, 'moduleSettings'),
    `${context} moduleSettings`
  );
  return entries.map((value, index) => {
    const entryContext = `${context} moduleSettings[${index}]`;
    const entry = requireObject(value, entryContext);
    requireRef(entry, 'icon', entryContext);
    requireRef(entry, 'component', entryContext);
    return {
      id: requireString(entry, 'id', entryContext),
      labelKey: requireString(entry, 'labelKey', entryContext),
      order: requireNumber(entry, 'order', entryContext),
    };
  });
};

const scanKioskKinds = (input: {
  moduleRoot: string;
  packageName: string;
  pkg: PackageJsonLike;
}): { hasKioskKinds: boolean; kioskKinds: Array<{ kind: string }> } => {
  const target = exportTarget(
    input.pkg,
    input.packageName,
    input.moduleRoot,
    'ui/kiosk-kind'
  );
  const conventional = ['src/ui/kiosk-kind.ts', 'src/ui/kiosk-kind.tsx'].some(
    (path) => existsSync(join(input.moduleRoot, path))
  );
  if (!target && conventional) {
    throw new Error(
      `Module package "${input.packageName}" has src/ui/kiosk-kind.* but no "./ui/kiosk-kind" export`
    );
  }
  if (!target) {
    return { hasKioskKinds: false, kioskKinds: [] };
  }
  const source = readSource(join(input.moduleRoot, target));
  const context = label({ ...input, relativePath: target });
  if (!exportedConstNames(source).includes('moduleKioskKinds')) {
    throw new Error(`${context} must export const moduleKioskKinds`);
  }
  const entries = requireArray(
    parseExportedLiteral(source, 'moduleKioskKinds'),
    `${context} moduleKioskKinds`
  );
  const kioskKinds = entries.map((value, index) => {
    const entryContext = `${context} moduleKioskKinds[${index}]`;
    if (isRef(value) && !value.$ref.includes('.')) {
      const segment = declarationSegment(source, value.$ref, context);
      const kindMatch = /\bkind:\s*(['"])([^'"]+)\1/.exec(segment);
      if (!kindMatch?.[2]) {
        throw new Error(`${entryContext} kind definition has no literal kind`);
      }
      return { kind: kindMatch[2] };
    }
    const entry = requireObject(value, entryContext);
    return { kind: requireString(entry, 'kind', entryContext) };
  });
  return {
    hasKioskKinds: kioskKinds.length > 0,
    kioskKinds,
  };
};

export const scanModuleUi = (input: {
  moduleId: string;
  moduleRoot: string;
  packageName: string;
  pkg: PackageJsonLike;
}): ScannedModuleUi => {
  const presentationExport = scanPresentation(input);
  scanLocales(input);
  const routes = scanRoutes(input);
  const nav = scanNav(input);
  const settings = scanSettings(input);
  const kiosk = scanKioskKinds(input);
  const hasNav =
    nav !== undefined &&
    (nav.adminSections.length > 0 ||
      nav.navbarItems.length > 0 ||
      nav.navbarActions.length > 0);
  return {
    hasKioskKinds: kiosk.hasKioskKinds,
    hasNav,
    hasRoutes: routes.length > 0,
    hasSettings: settings.length > 0,
    hasUiDir: existsSync(join(input.moduleRoot, 'src', 'ui')),
    kioskKinds: kiosk.kioskKinds,
    ...(nav ? { nav } : {}),
    presentationExport,
    routes,
    settings,
  };
};

const SETTINGS_SECTIONS = new Set([
  'profile',
  'general',
  'appearance',
  'groups',
  'notifications',
  'apiKeys',
]);

export const validateModuleUi = (
  modules: readonly { id: string; ui: ScannedModuleUi }[]
): void => {
  const routePaths = new Map<string, string>();
  const adminSections = new Map<
    string,
    {
      devOnly?: boolean;
      id: string;
      items: Array<{
        order: number;
        moduleId: string;
        titleKey: string;
        url: string;
      }>;
      labelKey: string;
      moduleId?: string;
      order: number;
    }
  >();
  const adminUrls = new Map<string, string>();
  const navbarUrls = new Map<string, string>();
  const navbarActionIds = new Map<string, string>();
  const sectionOrders = new Map<number, string>();
  const settingsIds = new Map<string, string>();
  const settingsOrders = new Map<number, string>();
  const kioskKinds = new Map<string, string>();
  const sectionLabelOwners = new Map<string, string>();
  const presentationOwners = new Map<string, string>();

  for (const module of modules) {
    const presentationOwner = presentationOwners.get(module.id);
    if (presentationOwner) {
      throw new Error(
        `Duplicate presentation module id "${module.id}" (already owned by "${presentationOwner}")`
      );
    }
    presentationOwners.set(module.id, module.id);

    for (const route of module.ui.routes) {
      const key = `${route.layout}:${route.path}`;
      const owner = routePaths.get(key);
      if (owner) {
        throw new Error(
          `Duplicate module route "${key}" in "${module.id}" (already owned by "${owner}")`
        );
      }
      routePaths.set(key, module.id);
    }

    if (module.ui.nav) {
      for (const section of module.ui.nav.adminSections) {
        const existing = adminSections.get(section.id);
        if (existing) {
          if (
            existing.labelKey !== section.labelKey ||
            existing.order !== section.order ||
            existing.moduleId !== section.moduleId ||
            existing.devOnly !== section.devOnly
          ) {
            throw new Error(
              `Shared nav section "${section.id}" has inconsistent metadata in module "${module.id}"`
            );
          }
        } else {
          const labelOwner = sectionLabelOwners.get(section.labelKey);
          if (labelOwner) {
            throw new Error(
              `Admin nav section labelKey "${section.labelKey}" is used by both "${labelOwner}" and "${section.id}"`
            );
          }
          const orderOwner = sectionOrders.get(section.order);
          if (orderOwner) {
            throw new Error(
              `Admin nav section order ${section.order} is used by both "${orderOwner}" and "${section.id}"`
            );
          }
          sectionLabelOwners.set(section.labelKey, section.id);
          sectionOrders.set(section.order, section.id);
          adminSections.set(section.id, {
            ...(section.devOnly === undefined
              ? {}
              : { devOnly: section.devOnly }),
            id: section.id,
            items: [],
            labelKey: section.labelKey,
            ...(section.moduleId === undefined
              ? {}
              : { moduleId: section.moduleId }),
            order: section.order,
          });
        }
        const target = adminSections.get(section.id);
        if (!target) {
          continue;
        }
        for (const item of section.items) {
          const urlOwner = adminUrls.get(item.url);
          if (urlOwner) {
            throw new Error(
              `Duplicate admin nav url "${item.url}" in module "${module.id}" (already used by "${urlOwner}")`
            );
          }
          if (
            target.items.some((candidate) => candidate.order === item.order)
          ) {
            throw new Error(
              `Duplicate admin nav item order ${item.order} in section "${section.id}" (module "${module.id}")`
            );
          }
          adminUrls.set(item.url, module.id);
          target.items.push({ ...item, moduleId: module.id });
        }
      }
      for (const item of module.ui.nav.navbarItems) {
        const owner = navbarUrls.get(item.url);
        if (owner) {
          throw new Error(
            `Duplicate navbar nav url "${item.url}" in module "${module.id}" (already used by "${owner}")`
          );
        }
        navbarUrls.set(item.url, module.id);
      }
      for (const action of module.ui.nav.navbarActions) {
        const owner = navbarActionIds.get(action.id);
        if (owner) {
          throw new Error(
            `Duplicate navbar action id "${action.id}" in module "${module.id}" (already used by "${owner}")`
          );
        }
        navbarActionIds.set(action.id, module.id);
      }
    }

    for (const setting of module.ui.settings) {
      if (!SETTINGS_SECTIONS.has(setting.id)) {
        throw new Error(
          `Module "${module.id}" settings pane id "${setting.id}" is not a SettingsSection`
        );
      }
      const idOwner = settingsIds.get(setting.id);
      if (idOwner) {
        throw new Error(
          `Duplicate settings pane id "${setting.id}" in module "${module.id}" (already owned by "${idOwner}")`
        );
      }
      const orderOwner = settingsOrders.get(setting.order);
      if (orderOwner) {
        throw new Error(
          `Duplicate settings pane order ${setting.order} in module "${module.id}" (already used by "${orderOwner}")`
        );
      }
      settingsIds.set(setting.id, module.id);
      settingsOrders.set(setting.order, setting.id);
    }

    for (const kind of module.ui.kioskKinds) {
      const owner = kioskKinds.get(kind.kind);
      if (owner) {
        throw new Error(
          `Duplicate kiosk kind "${kind.kind}" in module "${module.id}" (already registered by "${owner}")`
        );
      }
      kioskKinds.set(kind.kind, module.id);
    }
  }
};
