import type { DepartureGroup } from '../../../../schemas';
import { useKioskDepartures } from '../../hooks/tv';
import { BusDeparture } from './bus-departure';

type DepartureContainerProps = {
  /** The kiosk's configured stop groups, in display order. */
  groups: DepartureGroup[];
};

/** The departure cards: one per configured group, in configuration order. */
export function DepartureContainer({ groups }: DepartureContainerProps) {
  const { data, isError, isLoading } = useKioskDepartures(groups);

  return (
    <>
      {groups.map((group, index) => (
        <BusDeparture
          departure={data?.items[index] ?? null}
          displayName={group.label}
          isError={isError}
          isLoading={isLoading}
          key={`${group.label}-${group.stops[0]?.stopId ?? ''}`}
        />
      ))}
    </>
  );
}
