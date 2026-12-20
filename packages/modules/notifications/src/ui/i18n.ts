import { useTranslation as useReactI18nextTranslation } from 'react-i18next';

export type Translate = (
  key: string,
  options?: Record<string, unknown>
) => string;

/**
 * Broadly typed translation hook for module UI: the server half of this package
 * augments i18next with its mail-only notification catalogue, which would
 * otherwise narrow every UI key to that catalogue.
 */
export function useTranslation() {
  return useReactI18nextTranslation() as unknown as {
    i18n: { language: string };
    t: Translate;
  };
}
