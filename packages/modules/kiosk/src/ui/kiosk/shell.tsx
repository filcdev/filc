import { Navigate, Outlet, useSearch } from '@tanstack/react-router';
import { useEffect } from 'react';
import z from 'zod';

import { useKioskHeartbeat } from './hooks/kiosk';
import {
  DisabledScreen,
  EnrolmentScreen,
  MissingMachineId,
  ModuleDisabledScreen,
  UnavailableScreen,
} from './screens';

/** URL contract shared by every kiosk page. */
export const kioskSearchSchema = z.object({
  lang: z.string().min(2).max(10).optional(),
  machine: z.string().min(1),
  theme: z.enum(['dark', 'light']).optional(),
});

export const kioskMissingMachineId = MissingMachineId;

type KioskSearch = z.infer<typeof kioskSearchSchema>;

/** Kiosk page URL, preserving the `machine`/`theme`/`lang` query contract. */
export function kioskHref(
  path: string,
  search: {
    lang?: string;
    machine: string;
    theme?: 'dark' | 'light';
  }
): string {
  const params = new URLSearchParams({ machine: search.machine });
  if (search.theme) {
    params.set('theme', search.theme);
  }
  if (search.lang) {
    params.set('lang', search.lang);
  }
  return `${path}?${params.toString()}`;
}

/**
 * Gates every kiosk page on the heartbeat: an unknown box gets the enrolment
 * screen, a disabled one the disabled screen, and both keep polling so Iris
 * changes reach the box without a restart.
 */
export function KioskLayout() {
  const search: unknown = useSearch({ strict: false });
  const { machine, theme } = search as KioskSearch;
  const heartbeat = useKioskHeartbeat(machine);

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.classList.contains('dark');
    root.classList.toggle('dark', theme === 'dark');
    return () => {
      root.classList.toggle('dark', previous);
    };
  }, [theme]);

  if (!heartbeat || heartbeat.state === 'unknown') {
    return <EnrolmentScreen machineId={machine} />;
  }

  if (heartbeat.state === 'disabled') {
    return (
      <DisabledScreen kioskName={heartbeat.kiosk.name} machineId={machine} />
    );
  }

  if (heartbeat.state === 'module-disabled') {
    return (
      <ModuleDisabledScreen machineId={machine} moduleId={heartbeat.moduleId} />
    );
  }

  if (heartbeat.state === 'unavailable') {
    return <UnavailableScreen machineId={machine} />;
  }

  return <Outlet />;
}

/** Sends the box to the page its kind is enrolled for. */
export function KioskIndex() {
  const search: unknown = useSearch({ strict: false });
  const { lang, machine, theme } = search as KioskSearch;
  const heartbeat = useKioskHeartbeat(machine);

  if (heartbeat?.state !== 'enabled') {
    return null;
  }

  if (heartbeat.kiosk.kind === 'navigator') {
    return (
      <Navigate
        replace
        to="."
        href={kioskHref('/kiosk/navigator', { lang, machine, theme })}
      />
    );
  }

  if (heartbeat.kiosk.kind === 'tv') {
    return (
      <Navigate
        replace
        to="."
        href={kioskHref('/kiosk/tv', { lang, machine, theme })}
      />
    );
  }

  return null;
}
