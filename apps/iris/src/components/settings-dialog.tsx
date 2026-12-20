import {
  type SettingsSection,
  useSettingsDialog,
} from '@filcdev/iris-runtime/components/settings-dialog-store';
import type { IrisModuleSettingsPane } from '@filcdev/iris-runtime/settings';
import { Button } from '@filcdev/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Separator } from '@filcdev/ui/components/separator';
import { useIsMobile } from '@filcdev/ui/hooks/use-mobile';
import { cn } from '@filcdev/ui/lib/utils';
import { ChevronLeft, Palette, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppearancePane } from '@/components/settings/appearance-pane';
import { GeneralPane } from '@/components/settings/general-pane';
import { moduleSettingsPanes } from '@/generated/module-settings';

// The two multi-module composite panes stay in the app shell; every single
// module pane (profile, groups, notifications, apiKeys) comes from the
// generated registry.
const APP_PANES: readonly IrisModuleSettingsPane[] = [
  {
    component: GeneralPane,
    icon: SlidersHorizontal,
    id: 'general',
    labelKey: 'preferences.general',
    order: 2,
  },
  {
    component: AppearancePane,
    icon: Palette,
    id: 'appearance',
    labelKey: 'preferences.appearance',
    order: 3,
  },
];

const SETTINGS_PANES: readonly IrisModuleSettingsPane[] = [
  ...APP_PANES,
  ...moduleSettingsPanes,
].sort((first, second) => first.order - second.order);

export function SettingsDialog() {
  const { t } = useTranslation();
  const { closeSettings, open, section, selectSettingsSection } =
    useSettingsDialog();
  const isMobile = useIsMobile();
  // On a phone the nav is a list and the pane replaces it; on a wider screen
  // both are visible side by side.
  const [mobilePaneOpen, setMobilePaneOpen] = useState(false);

  useEffect(() => {
    // Returning to the nav on close means reopening always starts at the list,
    // and a section the caller targeted is not skipped on the next open.
    if (!open) {
      setMobilePaneOpen(false);
    }
  }, [open]);

  // Focus lands on the dialog itself, not the first nav button: Base UI focuses
  // the first focusable child by default, which drew a focus ring around
  // "General" every time the dialog opened.
  const contentRef = useRef<HTMLDivElement>(null);

  const activePane =
    SETTINGS_PANES.find((pane) => pane.id === section) ?? SETTINGS_PANES[0];
  const Pane = activePane?.component;
  // The nav is always visible on a wider screen; on a phone it is replaced by
  // the pane, which is why picking a section has to push the pane on there.
  const showNav = !(isMobile && mobilePaneOpen);
  const showPane = !isMobile || mobilePaneOpen;

  const goToSection = (next: SettingsSection) => {
    selectSettingsSection(next);
    setMobilePaneOpen(true);
  };

  return (
    <Dialog onOpenChange={(next) => !next && closeSettings()} open={open}>
      <DialogContent
        className="h-[85vh] max-h-[600px] gap-0 overflow-hidden p-0 outline-none md:max-w-[820px] md:p-0"
        initialFocus={contentRef}
        ref={contentRef}
        tabIndex={-1}
      >
        <DialogTitle className="sr-only">{t('preferences.title')}</DialogTitle>
        <DialogDescription className="sr-only">
          {t('preferences.description')}
        </DialogDescription>

        <div className="flex h-full min-h-0">
          {showNav && (
            <nav
              aria-label={t('preferences.title')}
              className={cn(
                'border-sidebar-border flex flex-col overflow-y-auto p-3',
                // A fixed rail beside the pane, a full-width list on a phone.
                isMobile ? 'w-full p-4' : 'w-52 shrink-0 border-r'
              )}
            >
              <ul className="flex flex-col gap-1">
                {SETTINGS_PANES.map((item) => (
                  <li key={item.id}>
                    <button
                      className={cn(
                        'flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors',
                        'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                        'focus-visible:ring-sidebar-ring focus-visible:ring-2 focus-visible:outline-hidden',
                        item.id === section &&
                          'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                      )}
                      onClick={() => goToSection(item.id)}
                      type="button"
                    >
                      <item.icon className="size-4 shrink-0" />
                      <span className="truncate">{t(item.labelKey)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {showPane && (
            <div className="flex min-h-0 flex-1 flex-col">
              <header className="flex h-14 shrink-0 items-center gap-2 px-4 md:h-16">
                {isMobile && (
                  <Button
                    aria-label={t('preferences.title')}
                    onClick={() => setMobilePaneOpen(false)}
                    size="icon-sm"
                    variant="ghost"
                  >
                    <ChevronLeft />
                  </Button>
                )}
                <h2 className="text-base font-medium">
                  {activePane ? t(activePane.labelKey) : null}
                </h2>
              </header>
              <Separator />
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {Pane && <Pane active={open} onClose={closeSettings} />}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
