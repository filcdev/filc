import { useTranslation as useReactI18nextTranslation } from 'react-i18next';

export type Translate = (
  key: string,
  options?: Record<string, unknown> | string
) => string;

/**
 * Broadly typed translation hook for shared/module UI: a server package that
 * augments i18next with its mail-only notification catalogue would otherwise
 * narrow every UI key through that augmentation.
 */
export function useTranslation() {
  return useReactI18nextTranslation() as unknown as {
    i18n: {
      changeLanguage: (language: string) => Promise<unknown>;
      language: string;
    };
    t: Translate;
  };
}
