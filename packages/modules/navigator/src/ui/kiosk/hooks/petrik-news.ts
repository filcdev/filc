import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { KioskPetrikNewsItem } from '../../../schemas';
import { useNavigatorKioskRuntime } from '../runtime';
import { NAVIGATOR_REFETCH_INTERVALS } from '../utils/constants';

type PetrikNewsQuery = {
  items: KioskPetrikNewsItem[];
};

type PetrikNewsOrpc = {
  kiosk: {
    petrikNews: {
      queryOptions: (input: {
        input: { machine: string };
      }) => import('@tanstack/react-query').UseQueryOptions<
        PetrikNewsQuery,
        Error,
        PetrikNewsQuery,
        readonly unknown[]
      >;
    };
  };
};

export type PetrikNewsItem = KioskPetrikNewsItem;

/** The petrik.hu feed the navigator shows full screen after idling. */
export function usePetrikNews(machine: string): { items: PetrikNewsItem[] } {
  const runtime = useNavigatorKioskRuntime();
  const { orpc } = runtime as { orpc: PetrikNewsOrpc };
  const query = useQuery({
    ...orpc.kiosk.petrikNews.queryOptions({ input: { machine } }),
    refetchInterval: NAVIGATOR_REFETCH_INTERVALS.news,
  });

  return { items: query.data?.items ?? [] };
}

/**
 * One item at a time for `dwellMs`, looping back to the start. The index
 * restarts when the feed's length changes, and `advance` skips an item whose
 * image failed to load.
 */
export function usePetrikNewsSlideshow(
  items: PetrikNewsItem[],
  dwellMs: number
): { advance: () => void; current: PetrikNewsItem | null } {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [items.length]);

  useEffect(() => {
    if (items.length === 0) {
      return;
    }

    const timer = setInterval(() => {
      setIndex((previous) => (previous + 1) % items.length);
    }, dwellMs);

    return () => clearInterval(timer);
  }, [dwellMs, items.length]);

  const advance = () => {
    if (items.length === 0) {
      return;
    }
    setIndex((previous) => (previous + 1) % items.length);
  };

  return { advance, current: items[index] ?? null };
}
