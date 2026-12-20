import { useQuery } from '@tanstack/react-query';
import type { UseQueryOptions } from '@tanstack/react-query';
import type { Dayjs } from 'dayjs';
import { useEffect, useMemo, useState } from 'react';

import type { DepartureGroup } from '../../../schemas';
import { TV_STRINGS } from '../components/tv/strings';
import { useKioskRuntime } from '../runtime';
import { REFETCH_INTERVALS } from '../utils/constants';
import { dayjs } from '../utils/dayjs';
import { isPeriodOver } from '../utils/periods';
import { useNowTick } from './use-clock';

type Period = { endTime: string; period: number };

type SubstitutionLesson = {
  classrooms: { name: string; short: string }[];
  cohorts: { name: string }[];
  id: string;
  period: Period | null;
  teachers: { short: string }[];
};

type Substitution = {
  lessons: (SubstitutionLesson | null)[];
  substitution: { date: string | Date; id: string };
  teacher: { short: string } | null;
};

type MovedLesson = {
  classroom: { name: string; short: string } | null;
  lessons: {
    classrooms: { name: string; short: string }[];
    cohorts: { name: string }[];
  }[];
  manual: {
    cohorts: { name: string }[];
    sourceRoom: { name: string; short: string } | null;
  } | null;
  movedLesson: { date: string | Date; id: string };
  period: Period | null;
};

type Departure = {
  label: string;
  predictedDepartureTime: number;
  routeShortDesc: string;
};

type TvNewsItem = {
  body: string;
  highlighted: boolean;
  id: string;
  imageVersion: string | null;
  kioskIds: string[];
  title: string | null;
};

type TvOrpc = {
  news: {
    kioskFeed: {
      list: {
        queryOptions: (
          input: Record<string, never>
        ) => UseQueryOptions<
          { items: TvNewsItem[] },
          Error,
          { items: TvNewsItem[] },
          readonly unknown[]
        >;
      };
    };
  };
  kiosk: {
    departures: {
      queryOptions: (input: {
        input: { groups: DepartureGroup[] };
      }) => UseQueryOptions<
        { items: (Departure | null)[] },
        Error,
        { items: (Departure | null)[] },
        readonly unknown[]
      >;
    };
    weather: {
      queryOptions: (
        input: Record<string, never>
      ) => UseQueryOptions<
        { icon: string; precipMm: number; tempC: number; windKph: number },
        Error,
        { icon: string; precipMm: number; tempC: number; windKph: number },
        readonly unknown[]
      >;
    };
  };
  timetable: {
    movedLessons: {
      list: {
        queryOptions: (
          input: Record<string, never>
        ) => UseQueryOptions<
          { items: MovedLesson[] },
          Error,
          { items: MovedLesson[] },
          readonly unknown[]
        >;
      };
    };
    periods: {
      getAll: {
        queryOptions: (input: {
          input: { timetableId?: string };
        }) => UseQueryOptions<
          { items: Period[] },
          Error,
          { items: Period[] },
          readonly unknown[]
        >;
      };
    };
    substitutions: {
      list: {
        queryOptions: (
          input: Record<string, never>
        ) => UseQueryOptions<
          { items: Substitution[] },
          Error,
          { items: Substitution[] },
          readonly unknown[]
        >;
      };
    };
    timetables: {
      latestValid: {
        queryOptions: (
          input: Record<string, never>
        ) => UseQueryOptions<
          { id: string },
          Error,
          { id: string },
          readonly unknown[]
        >;
      };
    };
  };
};

const useTvOrpc = (): TvOrpc => useKioskRuntime().orpc as TvOrpc;

/** One announcement of the kiosk feed, as the full-screen takeover shows it. */
export type KioskNewsItem = TvNewsItem;

/** One row of the substitution ticker. */
export type TvSubstitutionRow = {
  cancelled: boolean;
  className: string;
  classroom: string;
  id: string;
  lesson: number;
  missing: string;
  teacher: string;
};

/** One row of the room-change ticker. */
export type TvRoomChangeRow = {
  class: string;
  from: string;
  id: string;
  lesson: number;
  to: string;
};

/** Cohorts and source rooms a moved lesson affects, manual or linked. */
function roomChangeSources(item: MovedLesson): {
  cohorts: string[];
  fromRooms: string[];
} {
  const cohorts = [
    ...item.lessons.flatMap((lesson) =>
      lesson.cohorts.map((cohort) => cohort.name)
    ),
    ...(item.manual?.cohorts.map((cohort) => cohort.name) ?? []),
  ];
  const fromRooms = [
    ...item.lessons.flatMap((lesson) =>
      lesson.classrooms.map((room) => room.short || room.name)
    ),
    ...(item.manual?.sourceRoom
      ? [item.manual.sourceRoom.short || item.manual.sourceRoom.name]
      : []),
  ];
  return { cohorts, fromRooms };
}

/** Today, in the box's own timezone — the ticker is a wall clock. */
function isToday(date: string | Date, now: Dayjs): boolean {
  return dayjs(date).format('YYYY-MM-DD') === now.format('YYYY-MM-DD');
}

/**
 * The timetable the ticker filters against plus every period it defines.
 * Period boundaries live in the database, so the ticker follows the real bell
 * schedule instead of a hardcoded one.
 */
export function useActiveTimetable() {
  const orpc = useTvOrpc();
  const timetable = useQuery({
    ...orpc.timetable.timetables.latestValid.queryOptions({}),
    refetchInterval: REFETCH_INTERVALS.timetable,
    retry: false,
  });

  const timetableId = timetable.data?.id;

  const periods = useQuery({
    ...orpc.timetable.periods.getAll.queryOptions({
      input: timetableId ? { timetableId } : {},
    }),
    enabled: !!timetableId,
    refetchInterval: REFETCH_INTERVALS.timetable,
  });

  return {
    isLoading: timetable.isPending,
    periods: periods.data?.items ?? [],
    timetable: timetable.data ?? null,
  };
}

/**
 * One substitution, expanded into one ticker row per affected lesson. Lessons
 * whose period has already ended are dropped, and a row with no substituter is
 * flagged as cancelled.
 */
function substitutionRows(item: Substitution, now: Dayjs): TvSubstitutionRow[] {
  if (!isToday(item.substitution.date, now)) {
    return [];
  }

  const rows: TvSubstitutionRow[] = [];

  for (const lesson of item.lessons) {
    if (!lesson) {
      continue;
    }

    const period = lesson.period;
    if (!period || isPeriodOver(period, now)) {
      continue;
    }

    rows.push({
      cancelled: item.teacher === null,
      className: lesson.cohorts[0]?.name ?? '',
      classroom: lesson.classrooms[0]?.short ?? '',
      id: `${item.substitution.id}:${lesson.id}`,
      lesson: period.period,
      missing: lesson.teachers[0]?.short ?? '',
      teacher: item.teacher?.short ?? '',
    });
  }

  return rows;
}

/**
 * Today's substitutions, one row per affected lesson, in period order. Rows
 * whose period has already ended are dropped so the ticker only ever shows
 * what is still ahead of the students.
 */
export function useTvSubstitutions() {
  const orpc = useTvOrpc();
  const query = useQuery({
    ...orpc.timetable.substitutions.list.queryOptions({}),
    refetchInterval: REFETCH_INTERVALS.substitutions,
  });

  // The board is a wall clock: a ticking `now` re-runs the period filter even
  // when a refetch returns a structurally identical payload, so rows expire
  // when their period ends instead of freezing on a stale snapshot.
  const now = useNowTick(REFETCH_INTERVALS.substitutions);

  const rows = useMemo<TvSubstitutionRow[]>(
    () =>
      (query.data?.items ?? [])
        .flatMap((item) => substitutionRows(item, now))
        .sort((a, b) => a.lesson - b.lesson),
    [query.data, now]
  );

  return { ...query, rows };
}

/** Today's room changes whose starting period has not ended yet. */
export function useRoomChanges() {
  const orpc = useTvOrpc();
  const query = useQuery({
    ...orpc.timetable.movedLessons.list.queryOptions({}),
    refetchInterval: REFETCH_INTERVALS.roomSubtitutions,
  });

  const now = useNowTick(REFETCH_INTERVALS.roomSubtitutions);

  const rows = useMemo<TvRoomChangeRow[]>(() => {
    const result: TvRoomChangeRow[] = [];

    for (const item of query.data?.items ?? []) {
      if (!(item.classroom && isToday(item.movedLesson.date, now))) {
        continue;
      }

      if (!item.period || isPeriodOver(item.period, now)) {
        continue;
      }

      const { cohorts, fromRooms } = roomChangeSources(item);

      result.push({
        class: [...new Set(cohorts)].join('/'),
        from: [...new Set(fromRooms)].join('/'),
        id: item.movedLesson.id,
        lesson: item.period.period,
        to: item.classroom.short || item.classroom.name,
      });
    }

    return result.sort((a, b) => a.lesson - b.lesson);
  }, [query.data, now]);

  return { ...query, rows };
}

/**
 * The announcement feed, plus the titles joined into one marquee line. Shared
 * query key, so the ticker and the takeover fetch it once.
 */
function useKioskNews() {
  const orpc = useTvOrpc();
  const query = useQuery({
    ...orpc.news.kioskFeed.list.queryOptions({}),
    refetchInterval: REFETCH_INTERVALS.news,
  });

  const announcements = query.data?.items ?? [];

  const titles: string[] = [];
  for (const announcement of announcements) {
    if (announcement.title !== null) {
      titles.push(announcement.title);
    }
  }
  const headlines = titles.join(TV_STRINGS.news.separator);

  return { ...query, announcements, headlines };
}

/**
 * What this box may present full screen: which kinds take over, and which box
 * it is. The TV page owns the heartbeat and hands the same policy to the ticker
 * and to the takeover.
 */
export type NewsTakeoverPolicy = {
  highlightedNews: boolean;
  kioskId: string;
  newsImages: boolean;
};

/**
 * The feed split for one box: the items it presents as a full-screen takeover,
 * and the marquee line of everything else. A box never shows the same news both
 * full screen and scrolling, and a featured item is shown without its title —
 * so the takeover is the image, or the body text when there is no image to
 * show. An item targeted at other boxes is left out of the takeover entirely.
 */
export function useFeaturedNews({
  highlightedNews,
  kioskId,
  newsImages,
}: NewsTakeoverPolicy) {
  const query = useKioskNews();

  const featured: KioskNewsItem[] = [];
  const titles: string[] = [];

  for (const item of query.announcements) {
    const targeted =
      item.kioskIds.length === 0 || item.kioskIds.includes(kioskId);
    const takesOverAsImage =
      targeted && newsImages && item.imageVersion !== null;
    const takesOverAsText =
      targeted && highlightedNews && item.highlighted && item.body.length > 0;

    if (takesOverAsImage || takesOverAsText) {
      featured.push(item);
    } else if (item.title !== null) {
      titles.push(item.title);
    }
  }

  return {
    ...query,
    featured,
    headlines: titles.join(TV_STRINGS.news.separator),
  };
}

/**
 * The takeover shown in rounds: one item at a time for `dwellMs` each, then the
 * screen goes back to the ticker for `tickerMs` before the round repeats.
 */
export function useNewsSlideshow(
  items: KioskNewsItem[],
  { dwellMs, tickerMs }: { dwellMs: number; tickerMs: number }
): { advance: () => void; current: KioskNewsItem | null } {
  const [index, setIndex] = useState(0);
  const [isTickerTime, setIsTickerTime] = useState(false);

  useEffect(() => {
    setIndex(0);
    setIsTickerTime(false);
  }, [items.length]);

  useEffect(() => {
    if (isTickerTime || items.length === 0) {
      return;
    }

    const timer = setTimeout(() => {
      if (index + 1 < items.length) {
        setIndex(index + 1);
      } else {
        setIsTickerTime(true);
      }
    }, dwellMs);

    return () => clearTimeout(timer);
  }, [dwellMs, index, isTickerTime, items.length]);

  useEffect(() => {
    if (!isTickerTime || items.length === 0) {
      return;
    }

    const timer = setTimeout(() => {
      setIndex(0);
      setIsTickerTime(false);
    }, tickerMs);

    return () => clearTimeout(timer);
  }, [isTickerTime, items.length, tickerMs]);

  const advance = () => {
    if (items.length === 0) {
      return;
    }

    if (index + 1 < items.length) {
      setIndex(index + 1);
    } else {
      setIsTickerTime(true);
    }
  };

  return {
    advance,
    current: isTickerTime ? null : (items[index] ?? null),
  };
}

export function useKioskWeather() {
  const orpc = useTvOrpc();
  return useQuery({
    ...orpc.kiosk.weather.queryOptions({}),
    refetchInterval: REFETCH_INTERVALS.weather,
  });
}

/**
 * Departure cards for the kiosk's configured groups: the API answers one entry
 * per group, in the same order, `null` when nothing is leaving from any of that
 * group's stops.
 */
export function useKioskDepartures(groups: DepartureGroup[]) {
  const orpc = useTvOrpc();
  return useQuery({
    ...orpc.kiosk.departures.queryOptions({ input: { groups } }),
    refetchInterval: REFETCH_INTERVALS.busDepartures,
    retry: false,
  });
}
