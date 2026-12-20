import { Navigate, useSearch } from '@tanstack/react-router';
import { useEffect } from 'react';

import { tvKioskConfigSchema } from '../schemas';
import { NewsTakeover } from './kiosk/components/tv/news-takeover';
import { Loading } from './kiosk/components/tv/query-states';
import { TvApp } from './kiosk/components/tv/tv-app';
import { useKioskHeartbeat } from './kiosk/hooks/kiosk';
import { type NewsTakeoverPolicy, useActiveTimetable } from './kiosk/hooks/tv';
import { kioskHref } from './kiosk/shell';
import {
  DEFAULT_NEWS_SLIDE_SECONDS,
  DEFAULT_NEWS_TICKER_SECONDS,
} from './kiosk/utils/constants';

type TvKioskScreenProps = {
  machine: string;
};

/**
 * PetrikTV ticker. Nothing is painted until the heartbeat has handed over the
 * kiosk's config and the active timetable is known, so a box booted before the
 * school's data is up never flashes an empty board.
 */
export function TvKioskScreen({ machine }: TvKioskScreenProps) {
  const rawSearch: unknown = useSearch({ strict: false });
  const search = rawSearch as {
    lang?: string;
    machine?: string;
    theme?: 'dark' | 'light';
  };
  const heartbeat = useKioskHeartbeat(machine);
  const timetable = useActiveTimetable();

  // A box with a physical keyboard can be reloaded with "r" — there is no
  // updater any more.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'r') {
        window.location.reload();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Re-enrolled as a navigator box: follow the registry instead of spinning.
  if (heartbeat?.state === 'enabled' && heartbeat.kiosk.kind === 'navigator') {
    return (
      <Navigate
        replace
        to="."
        href={kioskHref('/kiosk/navigator', {
          lang: search.lang,
          machine,
          theme: search.theme,
        })}
      />
    );
  }

  if (
    heartbeat?.state !== 'enabled' ||
    heartbeat.kiosk.kind !== 'tv' ||
    timetable.isLoading
  ) {
    return (
      <div className="flex h-screen w-screen items-center justify-center">
        <Loading />
      </div>
    );
  }

  const parsed = tvKioskConfigSchema.safeParse(heartbeat.config);
  const config = parsed.success
    ? parsed.data
    : {
        departures: [],
        highlightedNews: true,
        newsImages: true,
        newsSlideSeconds: DEFAULT_NEWS_SLIDE_SECONDS,
        newsTickerSeconds: DEFAULT_NEWS_TICKER_SECONDS,
      };

  const newsPolicy: NewsTakeoverPolicy = {
    highlightedNews: config.highlightedNews,
    kioskId: heartbeat.kiosk.id,
    newsImages: config.newsImages,
  };

  return (
    <div className="tv dark h-dvh w-screen">
      <TvApp departures={config.departures} newsPolicy={newsPolicy} />
      <NewsTakeover
        dwellMs={config.newsSlideSeconds * 1000}
        policy={newsPolicy}
        tickerMs={config.newsTickerSeconds * 1000}
      />
    </div>
  );
}

/** The TV route wrapper mounted by Iris at `/kiosk/tv`. */
export function TvKioskRoute() {
  const search: unknown = useSearch({ strict: false });
  const { machine } = search as { machine: string };
  return <TvKioskScreen machine={machine} />;
}
