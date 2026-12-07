/* oxlint-disable no-console -- logger would pull in .env */
console.info('Starting Chronos server build...');
console.time('Built Chronos server');

await Bun.build({
  entrypoints: [
    'src/index.ts',
    'src/modules/timetable/generation/generator-worker.ts',
  ],
  minify: true,
  outdir: 'dist',
  packages: 'bundle',
  sourcemap: true,
  target: 'bun',
});

console.timeEnd('Built Chronos server');

// we must make this file a module
// in order to make top-level export work
export {};
