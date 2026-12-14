const PATH = 'http://localhost:3000/api/ping/time';
// const PATH = 'https://filc.petrik.hu/api/ping/time';

type Listener = () => void;

let offset = 0; // Difference between the server and local clock
// Debug shift in ms. When set, it replaces `offset`.
let debugOffset: number | null = null;
const listeners = new Set<Listener>();

const notify = () => {
  for (const l of listeners) {
    l();
  }
};

// TODO: replace with the project's call (hc client + parseResponse).
// Must return the server time in milliseconds since epoch.
async function fetchServerTimeMs(): Promise<number> {
  const res = await fetch(PATH); // az alap címet igazítsd, ha kell
  if (!res.ok) {
    throw new Error('Server time request failed');
  }
  const data = await res.json();
  if (typeof data.unixMs !== 'number') {
    throw new Error('Bad server time response (not number)');
  }
  return data.unixMs;
}

export function getNow(): number {
  return Date.now() + (debugOffset ?? offset);
}

// Stores only the difference between server and local clock.
// Never called automatically, callers decide when to sync.
export async function resync(): Promise<void> {
  try {
    const start = Date.now();
    const serverMs = await fetchServerTimeMs();
    const end = Date.now();
    // The server answered about halfway through the round trip.
    offset = serverMs - (start + end) / 2;
    notify();
  } catch {
    // Keep the old offset if the request fails; the clock stays usable.
    // console.log('timeSync.resync failed, keeping the old offset', error);
  }
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const debug = {
  // Goes back to the real, synced time.
  // reset() {
  //   debugOffset = null;
  //   notify();
  // },
  // Pretends it is `date` right now; time keeps running from there.
  // An unparsable value is rejected and the current time setup is kept.
  set(date: Date | string | number) {
    const ms = new Date(date).getTime();
    if (Number.isNaN(ms)) {
      // console.log(
      //   `Error: timeSync.debug.set: invalid date format (${String(date)}), nothing changed`
      // );
      return;
    }
    debugOffset = ms - Date.now();
    notify();
  },
};

// Console access for development only (stripped from production builds).
// `window` does not exist during server-side rendering, so check for it first.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { timeSync: unknown }).timeSync = {
    getNow,
    resync,
    debug,
  };
}
