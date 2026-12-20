import { Tv } from 'lucide-react';

import { type NewsTakeoverPolicy, useFeaturedNews } from '../../hooks/tv';
import { useClock } from '../../hooks/use-clock';
import { useKioskRuntime } from '../../runtime';
import { Marquee } from './marquee';
import { Loading, QueryError } from './query-states';
import { TV_STRINGS } from './strings';

type HeaderProps = {
  /** The box's takeover policy: featured news is not repeated in the ticker. */
  newsPolicy: NewsTakeoverPolicy;
};

/** Ticker header: brand, announcement marquee and the wall clock. */
export function Header({ newsPolicy }: HeaderProps) {
  const [dateText, timeText] = useClock();
  const { appVersion } = useKioskRuntime();

  return (
    <>
      <div>
        <span className="flex items-center gap-1 text-lg font-bold">
          <Tv className="size-6" />
          <span>
            {TV_STRINGS.header.brand}
            <span className="text-sm font-light">{appVersion}</span>
          </span>
        </span>
      </div>
      <div className="flex max-w-md items-center">
        <News policy={newsPolicy} />
      </div>
      <div className="flex items-center gap-2">
        <span>{dateText}</span>
        <span className="font-bold">{timeText}</span>
      </div>
    </>
  );
}

/** Announcement titles, scrolling slowly enough to be readable. */
function News({ policy }: { policy: NewsTakeoverPolicy }) {
  const { data, headlines, isError, isLoading } = useFeaturedNews(policy);

  if (isLoading && data === undefined) {
    return <Loading />;
  }

  // A failed background refetch keeps the last successful payload; only a
  // first load with nothing to show is an error.
  if (isError && data === undefined) {
    return <QueryError />;
  }

  if (!headlines) {
    return null;
  }

  return <Marquee className="px-2 py-0.5" text={headlines} />;
}
