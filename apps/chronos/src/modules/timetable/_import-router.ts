import { commitImport, previewImport } from './import';

/** The yearly base-data import: preview parses and classifies, commit upserts. */
export const importRouter = {
  import: {
    commit: commitImport,
    preview: previewImport,
  },
};
