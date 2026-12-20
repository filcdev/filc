import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import {
  BASELINE_PATH,
  checkModuleBoundariesReport,
  formatBoundaryScoreboard,
  writeBoundaryBaseline,
} from './boundaries';
import { planModuleSync } from './modules-sync';

const out = (line: string) => process.stdout.write(`${line}\n`);
const fail = (line: string) => process.stderr.write(`${line}\n`);
const rootDir = fileURLToPath(new URL('../../../', import.meta.url));

const updateBaseline = process.argv.includes('--update-baseline');
const report = checkModuleBoundariesReport();
const registryPlan = await planModuleSync(rootDir);
const staleRegistryIssues = registryPlan.stale.map(
  (path) =>
    `Generated module registry file is stale: ${path}; run \`bun run modules:sync\``
);
report.structuralIssues.push(...staleRegistryIssues);

if (updateBaseline) {
  if (report.structuralIssues.length > 0) {
    fail(
      '✗ refusing to update baseline while structural module package checks fail:'
    );
    for (const issue of report.structuralIssues) {
      fail(`  - ${issue}`);
    }
    process.exit(1);
  }
  writeFileSync(
    join(rootDir, BASELINE_PATH),
    writeBoundaryBaseline(report),
    'utf8'
  );
  out(
    `✓ wrote ${BASELINE_PATH} with ${report.allViolations.length} baseline violation(s)`
  );
  for (const line of formatBoundaryScoreboard({
    ...report,
    baselinedViolations: report.allViolations,
    baselineSize: report.allViolations.length,
    newViolations: [],
  })) {
    out(line);
  }
  process.exit(0);
}

const lines = formatBoundaryScoreboard(report);
const failed =
  report.structuralIssues.length > 0 || report.newViolations.length > 0;
for (const line of lines) {
  if (failed) {
    fail(line);
  } else {
    out(line);
  }
}
if (report.staleBaselineKeys.length > 0) {
  out(
    `  note: ${report.staleBaselineKeys.length} baseline key(s) no longer occur; run modules:check --update-baseline to burn them down`
  );
}
process.exit(failed ? 1 : 0);
