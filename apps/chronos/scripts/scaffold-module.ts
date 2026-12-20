import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { scaffoldModulePackage } from './module-scaffold';
import { syncModules } from './modules-sync';

const USAGE = [
  'Usage: bun --cwd apps/chronos run scaffold:module -- <id> [options]',
  '',
  'Options:',
  '  --package <dir>       Target directory name under packages/modules (default: <id>)',
  '  --route-key <key>     Contract/router route key (repeatable; default: camelCase(id))',
  '  --depends-on <id>     Module dependency id (repeatable)',
  '  --required            Mark the module required',
  '  --dry-run             Print planned files without writing them',
  '  --force               Overwrite existing files',
  '',
  'The scaffold writes a golden module package (manifest, contract/router, public,',
  'runtime descriptor, UI presentation/locales/routes/nav/settings/kiosk-kind and',
  'a manifest smoke test), then runs modules:sync to regenerate the central',
  'registries and workspace dependencies. Run `bun install` next.',
  'Migrations stay in the one global Chronos migration stream; no module',
  'migration folder is created.',
].join('\n');

export type ScaffoldCliIo = {
  repoRoot?: string;
  stderr: (text: string) => void;
  stdout: (text: string) => void;
};

export const runScaffoldModuleCli = async (
  args: readonly string[],
  io: ScaffoldCliIo
): Promise<number> => {
  const flags = new Set<string>();
  const values: string[] = [];
  let packageDirectory: string | undefined;
  let dryRun = false;
  let force = false;
  let required = false;
  const dependsOn: string[] = [];
  const routeKeys: string[] = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg) {
      continue;
    }
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--force') {
      force = true;
    } else if (arg === '--required') {
      required = true;
    } else if (arg === '--package') {
      packageDirectory = args[index + 1];
      index += 1;
    } else if (arg === '--route-key') {
      const value = args[index + 1];
      if (value) {
        routeKeys.push(value);
      }
      index += 1;
    } else if (arg === '--depends-on') {
      const value = args[index + 1];
      if (value) {
        dependsOn.push(value);
      }
      index += 1;
    } else if (arg.startsWith('--')) {
      flags.add(arg);
    } else {
      values.push(arg);
    }
  }

  const id = values[0];
  if (!id || flags.size > 0) {
    io.stderr(`${USAGE}\n`);
    return 1;
  }

  const repoRoot =
    io.repoRoot ??
    process.env.FILC_SCAFFOLD_REPO_ROOT ??
    fileURLToPath(new URL('../../../', import.meta.url));
  try {
    const result = scaffoldModulePackage({
      dependsOn,
      dryRun,
      force,
      id,
      packageDirectory,
      required,
      repoRoot,
      routeKeys,
    });

    for (const file of result.files) {
      io.stdout(
        `${dryRun ? 'would write' : 'wrote'} ${file.path.replace(`${repoRoot}/`, '')}\n`
      );
    }
    io.stdout(
      `${dryRun ? 'dry run' : 'scaffolded'} ${result.packageName} in packages/modules/${result.packageDirectory}\n`
    );

    if (!dryRun) {
      const sync = await syncModules({ repoRoot });
      for (const path of sync.written) {
        io.stdout(`synced ${path}\n`);
      }
      io.stdout(
        `${[
          'Registry generated and module dependencies synced.',
          'Next: run `bun install`, implement the module, then run `bun run modules:sync`',
          'and `bun --cwd apps/chronos run modules:check`; verify with `bun run verify`.',
        ].join('\n')}\n`
      );
    }
    return 0;
  } catch (error) {
    io.stderr(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
};

if (import.meta.main) {
  const code = await runScaffoldModuleCli(process.argv.slice(2), {
    stderr: (text) => {
      process.stderr.write(text);
    },
    stdout: (text) => {
      process.stdout.write(text);
    },
  });
  process.exit(code);
}
