import { permissions } from '@filcdev/api/permissions';
import { useSession } from '@filcdev/auth/client';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { Skeleton } from '@filcdev/ui/components/skeleton';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@filcdev/ui/components/toggle-group';
import { createFileRoute } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { TimeOffGrid } from '@/components/timetable/time-off-grid';
import { PermissionGuard } from '@/components/util/permission-guard';
import {
  type TimeOffScope,
  useTimeOffEntities,
  useTimeOffReference,
} from '@/hooks/timetable-constraints';
import { useHasPermission } from '@/hooks/use-has-permission';
import { orpc, prefetch } from '@/utils/orpc';

const SCOPES: TimeOffScope[] = ['class', 'teacher', 'subject', 'room'];

export const Route = createFileRoute('/_private/admin/timetable/time-off')({
  validateSearch: (search: Record<string, unknown>) => ({
    scope: SCOPES.includes(search.scope as TimeOffScope)
      ? (search.scope as TimeOffScope)
      : undefined,
    scopeId: typeof search.scopeId === 'string' ? search.scopeId : undefined,
  }),
  component: () => (
    <PermissionGuard permission={permissions.timetableEdit}>
      <TimeOffPage />
    </PermissionGuard>
  ),
  loader: ({ context }) =>
    Promise.all([
      prefetch(
        context.queryClient,
        orpc.timetable.settings.days.list.queryOptions()
      ),
      prefetch(
        context.queryClient,
        orpc.timetable.periods.getAll.queryOptions({ input: {} })
      ),
      prefetch(
        context.queryClient,
        orpc.timetable.settings.weeks.list.queryOptions()
      ),
      prefetch(context.queryClient, orpc.cohort.cohort.queryOptions()),
    ]),
});

function ToolbarLabel({ children }: { children: ReactNode }) {
  return (
    <span className="text-muted-foreground text-xs font-medium">
      {children}
    </span>
  );
}

function TimeOffPage() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const canEdit = useHasPermission(
    permissions.timetableSettings,
    session?.user.permissions
  );
  const search = Route.useSearch();
  const reference = useTimeOffReference();
  const [scope, setScope] = useState<TimeOffScope>(search.scope ?? 'class');
  const [entityChoice, setEntityChoice] = useState<string | null>(
    search.scopeId ?? null
  );
  const [weekChoice, setWeekChoice] = useState<string | null>(null);
  const entitiesQuery = useTimeOffEntities(scope);

  const days = reference.days.data ?? [];
  const periods = reference.periods.data ?? [];
  const weeks = reference.weeks.data ?? [];
  const entities = entitiesQuery.entities;

  const entityId =
    entityChoice && entities.some((entity) => entity.id === entityChoice)
      ? entityChoice
      : (entities[0]?.id ?? null);
  const weekId =
    weekChoice && weeks.some((week) => week.id === weekChoice)
      ? weekChoice
      : (weeks[0]?.id ?? null);

  const isLoading =
    reference.days.isLoading ||
    reference.periods.isLoading ||
    reference.weeks.isLoading ||
    entitiesQuery.isLoading;

  let content: ReactNode;
  if (isLoading) {
    content = (
      <div className="space-y-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  } else if (
    !entityId ||
    !weekId ||
    days.length === 0 ||
    periods.length === 0
  ) {
    content = (
      <p className="text-muted-foreground text-sm">
        {t('timetable.timeOff.empty')}
      </p>
    );
  } else {
    content = (
      <TimeOffGrid
        days={days}
        periods={periods}
        readOnly={!canEdit}
        scope={scope}
        scopeId={entityId}
        weekDefinitionId={weekId}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight">
            {t('timetable.timeOff.title')}
          </h1>
          <p className="text-muted-foreground text-xs">
            {t('timetable.timeOff.description')}
          </p>
        </div>
      </div>

      <div className="border-border flex min-h-11 flex-wrap items-center gap-3 border-y px-1 py-1">
        <div className="flex items-center gap-2">
          <ToolbarLabel>{t('timetable.timeOff.scopeLabel')}</ToolbarLabel>
          <ToggleGroup
            aria-label={t('timetable.timeOff.scopeLabel')}
            className=""
            onValueChange={(next) => {
              const selected = next[0];
              if (selected) {
                setScope(selected as TimeOffScope);
                setEntityChoice(null);
              }
            }}
            value={[scope]}
          >
            {SCOPES.map((item) => (
              <ToggleGroupItem
                aria-label={t(`timetable.timeOff.scope.${item}`)}
                className="h-8 px-2 text-xs"
                key={item}
                title={t(`timetable.timeOff.scope.${item}`)}
                value={item}
              >
                {t(`timetable.timeOff.scope.${item}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex items-center gap-2">
          <ToolbarLabel>{t('timetable.timeOff.entityLabel')}</ToolbarLabel>
          <Select
            items={entities.map((entity) => ({
              label: entity.name,
              value: entity.id,
            }))}
            onValueChange={(value) => setEntityChoice(value)}
            value={entityId}
          >
            <SelectTrigger
              aria-label={t('timetable.timeOff.entityLabel')}
              className="h-8 w-52"
              size="sm"
            >
              <SelectValue />
            </SelectTrigger>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <ToolbarLabel>{t('timetable.timeOff.weekLabel')}</ToolbarLabel>
          <ToggleGroup
            aria-label={t('timetable.timeOff.weekLabel')}
            className=""
            onValueChange={(next) => {
              const selected = next[0];
              if (selected) {
                setWeekChoice(selected);
              }
            }}
            value={weekId ? [weekId] : []}
          >
            {weeks.map((week) => (
              <ToggleGroupItem
                aria-label={week.name}
                className="h-8 px-2 text-xs"
                key={week.id}
                title={week.name}
                value={week.id}
              >
                {week.name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>

      {content}
    </div>
  );
}
