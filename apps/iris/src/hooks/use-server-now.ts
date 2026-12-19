import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { api, orpc } from '@/utils/orpc';

export type ServerNow = {
  nowMs: number;
  timeZone: string;
};

const MINUTE_MS = 60_000;
const TICK_MS = 10_000;

type ServerClock = {
  offsetMs: number;
  timeZone: string;
};

/**
 * Current time from the school's configured timezone and server clock.
 *
 * `ping.time` is queried once per mount so a server-side `CHRONOS_TIME_ZONE`
 * change takes effect on the next load; its `unixMs` seeds the offset that
 * corrects for client clock skew.
 */
export function useServerNow(enabled = true): ServerNow | null {
  const query = useQuery({
    queryKey: orpc.ping.time.key(),
    queryFn: async (): Promise<ServerClock> => {
      const time = await api.ping.time();
      return { offsetMs: time.unixMs - Date.now(), timeZone: time.timeZone };
    },
    // The first render happens on the server (and must match hydration), so
    // wait until the browser before asking for the server clock.
    enabled: enabled && typeof window !== 'undefined',
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const clock = query.data;
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (!clock) {
      setNowMs(null);
      return;
    }

    const update = () => {
      const minute =
        Math.floor((Date.now() + clock.offsetMs) / MINUTE_MS) * MINUTE_MS;
      setNowMs((previous) => (previous === minute ? previous : minute));
    };

    update();
    const timer = setInterval(update, TICK_MS);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [clock]);

  if (!clock || nowMs === null) {
    return null;
  }

  return { nowMs, timeZone: clock.timeZone };
}
