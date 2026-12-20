import { apiBaseUrl } from '@filcdev/iris-runtime/orpc';
import { KioskRuntimeProvider } from '@filcdev/module-kiosk/ui/kiosk-runtime';
import {
  KioskLayout,
  kioskMissingMachineId,
  kioskSearchSchema,
} from '@filcdev/module-kiosk/ui/kiosk-shell';
import { createFileRoute } from '@tanstack/react-router';

import { api, orpc } from '@/utils/orpc';

const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? 'dev';

export const Route = createFileRoute('/kiosk')({
  component: KioskRoute,
  errorComponent: kioskMissingMachineId,
  validateSearch: kioskSearchSchema,
});

function KioskRoute() {
  return (
    <KioskRuntimeProvider
      runtime={{ api, apiBaseUrl, appVersion: APP_VERSION, orpc }}
    >
      <KioskLayout />
    </KioskRuntimeProvider>
  );
}
