import { createContext, type ReactNode, useContext } from 'react';

export type KioskRuntime = {
  api: unknown;
  apiBaseUrl: string;
  appVersion: string;
  orpc: unknown;
};

const KioskRuntimeContext = createContext<KioskRuntime | null>(null);

export function KioskRuntimeProvider({
  children,
  runtime,
}: {
  children: ReactNode;
  runtime: KioskRuntime;
}) {
  return (
    <KioskRuntimeContext.Provider value={runtime}>
      {children}
    </KioskRuntimeContext.Provider>
  );
}

export function useKioskRuntime(): KioskRuntime {
  const runtime = useContext(KioskRuntimeContext);
  if (!runtime) {
    throw new Error('Kiosk runtime is not configured');
  }
  return runtime;
}
