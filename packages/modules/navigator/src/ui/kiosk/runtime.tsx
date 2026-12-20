import { createContext, useContext } from 'react';

export type NavigatorKioskRuntime = {
  orpc: unknown;
};

const NavigatorKioskRuntimeContext =
  createContext<NavigatorKioskRuntime | null>(null);

export function NavigatorKioskRuntimeProvider({
  children,
  runtime,
}: {
  children: React.ReactNode;
  runtime: NavigatorKioskRuntime;
}) {
  return (
    <NavigatorKioskRuntimeContext.Provider value={runtime}>
      {children}
    </NavigatorKioskRuntimeContext.Provider>
  );
}

export function useNavigatorKioskRuntime(): NavigatorKioskRuntime {
  const runtime = useContext(NavigatorKioskRuntimeContext);
  if (!runtime) {
    throw new Error('Navigator kiosk runtime is not configured');
  }
  return runtime;
}
