import { useEffect, useState } from 'react';

import { getNow, resync, subscribe } from '@/utils/time-sync';

// Module level, so it survives remounts and is reset only by a page reload.
let hasSynced = false;

// Current server-synced time, rounded down to the minute. The state only
// changes when the minute changes, so the page re-renders once a minute
// (and right away after a resync or a debug.set), not every tick.
const getMinute = () => Math.floor(getNow() / 60_000) * 60_000;

export function useNow(): number {
  const [now, setNow] = useState(getMinute);

  useEffect(() => {
    // Sync with the server once per page load; the clock then keeps running
    // from the local time plus the stored offset.
    if (!hasSynced) {
      hasSynced = true;
      resync();
    }

    const update = () => setNow(getMinute());
    const unsubscribe = subscribe(update);
    // Checks often enough to catch the minute change within seconds.
    const tickId = setInterval(update, 10_000);

    return () => {
      unsubscribe();
      clearInterval(tickId);
    };
  }, []);

  return now;
}
