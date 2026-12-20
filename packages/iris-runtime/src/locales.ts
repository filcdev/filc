export type LocaleTree = { [key: string]: unknown };

/** A module's locale fragment: both supported languages, same key paths. */
export type ModuleLocales = { en: LocaleTree; hu: LocaleTree };

const isTree = (value: unknown): value is LocaleTree =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Deep merge so a module can own a leaf under a namespace the app also uses. */
const mergeTrees = (base: LocaleTree, extra: LocaleTree): LocaleTree => {
  const result: LocaleTree = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    const current = result[key];
    result[key] =
      isTree(current) && isTree(value) ? mergeTrees(current, value) : value;
  }
  return result;
};

/**
 * Merge bundled module locale fragments into the app's translation trees.
 * Fragments are plain bundled objects, so SSR and the first client render both
 * have them synchronously.
 */
export const mergeModuleLocales = (
  base: ModuleLocales,
  modules: readonly ModuleLocales[]
): ModuleLocales => ({
  en: modules.reduce((tree, module) => mergeTrees(tree, module.en), base.en),
  hu: modules.reduce((tree, module) => mergeTrees(tree, module.hu), base.hu),
});
