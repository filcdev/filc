import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import {
  applyColorScheme,
  DEFAULT_COLOR_SCHEME,
} from '@filcdev/ui/lib/color-scheme';
import { DEFAULT_SITE_THEME } from '@filcdev/ui/lib/site-theme';
import { cn } from '@filcdev/ui/lib/utils';
import { useTheme } from 'next-themes';
import { useEffect, useId, useState } from 'react';

import { type ColorScheme, colorSchemeIds } from '../schemas';
import { useThemeSettings, useUpdateThemeSettings } from './hooks';

export type ThemeAppearanceDraft = {
  colorScheme: ColorScheme;
  siteThemeEnabled: boolean;
  theme: string;
};

/** Theme-owned half of the Appearance pane: light/dark, palette and seasonal opt-out. */
export function useThemeAppearance(active: boolean) {
  const { resolvedTheme, setTheme: applyTheme } = useTheme();
  const settingsQuery = useThemeSettings(active);
  const saveTheme = useUpdateThemeSettings();
  const [draft, setDraft] = useState<ThemeAppearanceDraft>({
    colorScheme: 'default',
    siteThemeEnabled: true,
    theme: 'system',
  });

  useEffect(() => {
    if (settingsQuery.data) {
      setDraft({
        colorScheme: settingsQuery.data.colorScheme,
        siteThemeEnabled: settingsQuery.data.siteThemeEnabled,
        theme: settingsQuery.data.theme,
      });
    }
  }, [settingsQuery.data]);

  const setTheme = (value: string) => {
    setDraft((current) => ({ ...current, theme: value }));
    applyTheme(value);
  };

  const setColorScheme = (value: ColorScheme) => {
    setDraft((current) => ({ ...current, colorScheme: value }));
    applyColorScheme(value);
  };

  const setSiteThemeEnabled = (value: boolean) => {
    setDraft((current) => ({ ...current, siteThemeEnabled: value }));
  };

  const save = async () => {
    await saveTheme.mutateAsync(draft);
  };

  const applySavedTheme = () => {
    applyTheme(draft.theme);
  };

  return {
    applySavedTheme,
    draft,
    isError: settingsQuery.isError,
    isLoading: settingsQuery.isLoading,
    isSaving: saveTheme.isPending,
    resolvedTheme,
    save,
    setColorScheme,
    setSiteThemeEnabled,
    setTheme,
  };
}

export type ThemeAppearanceState = ReturnType<typeof useThemeAppearance>;

export function ThemeAppearanceSection({
  state,
}: {
  state: ThemeAppearanceState;
}) {
  const { t } = useTranslation();
  const seasonalThemesId = useId();
  const {
    draft,
    resolvedTheme,
    setColorScheme,
    setSiteThemeEnabled,
    setTheme,
  } = state;

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <span>{t('preferences.theme')}</span>
        <Select
          items={[
            { label: t('preferences.themeLight'), value: 'light' },
            { label: t('preferences.themeDark'), value: 'dark' },
            { label: t('preferences.themeSystem'), value: 'system' },
          ]}
          onValueChange={(value) => {
            if (value) {
              setTheme(value);
            }
          }}
          value={draft.theme}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
        </Select>
      </div>

      <div className="space-y-2">
        <span>{t('preferences.colorScheme')}</span>
        <div className="grid gap-2 sm:grid-cols-2">
          {colorSchemeIds.map((id) => (
            <button
              aria-pressed={draft.colorScheme === id}
              className={cn(
                'flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors',
                draft.colorScheme === id
                  ? 'border-primary ring-primary ring-1'
                  : 'hover:border-primary/40'
              )}
              key={id}
              onClick={() => setColorScheme(id)}
              type="button"
            >
              <span className="text-sm">
                {t(`preferences.colorSchemeId.${id}`)}
              </span>
              <SchemeSwatch dark={resolvedTheme === 'dark'} scheme={id} />
            </button>
          ))}
        </div>
        <p className="text-muted-foreground text-sm">
          {t('preferences.colorSchemeDescription')}
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <label className="text-sm" htmlFor={seasonalThemesId}>
            {t('preferences.seasonalThemes')}
          </label>
          <Checkbox
            checked={draft.siteThemeEnabled}
            id={seasonalThemesId}
            onCheckedChange={(checked) => setSiteThemeEnabled(checked === true)}
          />
        </div>
        <p className="text-muted-foreground text-sm">
          {t('preferences.seasonalThemesDescription')}
        </p>
      </div>
    </>
  );
}

/**
 * One palette's four dots. `default` has no block in `schemes.css`, so without
 * `data-site-theme="default"` its swatch would inherit the active seasonal skin
 * from `<html>` instead of showing the everyday palette. The `dark` class keeps
 * that preview on the visitor's own side of the palette.
 */
function SchemeSwatch({
  dark,
  scheme,
}: {
  dark: boolean;
  scheme: ColorScheme;
}) {
  const isDefault = scheme === DEFAULT_COLOR_SCHEME;

  return (
    <span
      className={cn('flex gap-1', isDefault && dark && 'dark')}
      data-color-scheme={scheme}
      data-site-theme={isDefault ? DEFAULT_SITE_THEME : undefined}
    >
      <span className="bg-background ring-border h-3 w-3 rounded-full ring-1" />
      <span className="bg-primary h-3 w-3 rounded-full" />
      <span className="bg-accent h-3 w-3 rounded-full" />
      <span className="bg-foreground h-3 w-3 rounded-full" />
    </span>
  );
}
