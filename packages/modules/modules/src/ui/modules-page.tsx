import { QueryBoundary } from '@filcdev/iris-runtime/components/query-boundary';
import { StatCard } from '@filcdev/iris-runtime/components/stat-card';
import type { Translate } from '@filcdev/iris-runtime/i18n';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { ModuleIcon } from '@filcdev/iris-runtime/module-presentation';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@filcdev/ui/components/alert';
import { Badge } from '@filcdev/ui/components/badge';
import { Button } from '@filcdev/ui/components/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@filcdev/ui/components/card';
import { Empty } from '@filcdev/ui/components/empty';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@filcdev/ui/components/input-group';
import { Skeleton } from '@filcdev/ui/components/skeleton';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@filcdev/ui/components/toggle-group';
import { cn } from '@filcdev/ui/lib/utils';
import {
  AlertCircle,
  Blocks,
  CheckCircle2,
  CircleOff,
  Loader2,
  LockKeyhole,
  RefreshCw,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useState } from 'react';

import type { ModuleState } from '../schemas';
import { useModules, useUpdateModule } from './hooks';
import { getModuleToggleAction, type ModuleBlocker } from './module-flags';

type ModuleFilter = 'all' | 'enabled' | 'disabled';

const FILTERS: { labelKey: string; value: ModuleFilter }[] = [
  { labelKey: 'featureFlags.filterAll', value: 'all' },
  { labelKey: 'featureFlags.filterEnabled', value: 'enabled' },
  { labelKey: 'featureFlags.filterDisabled', value: 'disabled' },
];

const SKELETON_CARDS = ['one', 'two', 'three', 'four', 'five', 'six'];

const moduleName = (id: string, t: Translate) =>
  t(`modules.${id}.name`, { defaultValue: id });

function blockerText(blocker: ModuleBlocker, t: Translate) {
  switch (blocker.kind) {
    case 'required':
      return t('featureFlags.blocked.required');
    case 'unavailable':
      return t('featureFlags.blocked.unavailable');
    case 'missingDependencies':
      return t('featureFlags.blocked.missingDependencies', {
        modules: blocker.modules.map((id) => moduleName(id, t)).join(', '),
      });
    case 'enabledDependents':
      return t('featureFlags.blocked.enabledDependents', {
        modules: blocker.modules.map((id) => moduleName(id, t)).join(', '),
      });
  }
}

function ModuleRefList({
  emptyLabel,
  ids,
  t,
}: {
  emptyLabel: string;
  ids: readonly string[];
  t: Translate;
}) {
  if (ids.length === 0) {
    return <span className="text-muted-foreground/80">{emptyLabel}</span>;
  }
  return (
    <span className="flex flex-wrap gap-1">
      {ids.map((id) => (
        <span
          className="bg-muted text-foreground/85 inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium"
          key={id}
          title={id}
        >
          {moduleName(id, t)}
        </span>
      ))}
    </span>
  );
}

function ToggleIcon({
  isPending,
  nextEnabled,
}: {
  isPending: boolean;
  nextEnabled: boolean;
}) {
  if (isPending) {
    return <Loader2 aria-hidden="true" className="animate-spin" />;
  }
  if (nextEnabled) {
    return <CheckCircle2 aria-hidden="true" />;
  }
  return <CircleOff aria-hidden="true" />;
}

function ModuleCard({
  allModules,
  module,
}: {
  allModules: readonly ModuleState[];
  module: ModuleState;
}) {
  const { t } = useTranslation();
  const updateModule = useUpdateModule();
  const action = getModuleToggleAction(module, allModules);
  const isPending =
    updateModule.isPending && updateModule.variables?.id === module.id;
  const updateFailed =
    updateModule.isError && updateModule.variables?.id === module.id;
  const description = t(`modules.${module.id}.description`, {
    defaultValue: '',
  });

  return (
    <Card
      className={cn(
        'h-full',
        module.enabled ? 'ring-primary/40' : 'bg-muted/20'
      )}
      size="sm"
    >
      <CardHeader className="gap-3">
        <div className="flex items-start gap-3">
          <div
            aria-hidden="true"
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-xl border',
              module.enabled
                ? 'border-primary/20 bg-primary/10 text-primary'
                : 'border-border bg-background text-muted-foreground'
            )}
          >
            <ModuleIcon className="size-5" id={module.id} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <CardTitle className="text-base font-semibold">
                {moduleName(module.id, t)}
              </CardTitle>
              <Badge variant={module.enabled ? 'default' : 'outline'}>
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-1.5 rounded-full',
                    module.enabled
                      ? 'bg-primary-foreground'
                      : 'bg-muted-foreground'
                  )}
                />
                {module.enabled
                  ? t('featureFlags.enabled')
                  : t('featureFlags.disabled')}
              </Badge>
              {module.required && (
                <Badge variant="secondary">
                  <LockKeyhole data-icon="inline-start" />
                  {t('featureFlags.required')}
                </Badge>
              )}
              {!module.available && (
                <Badge variant="destructive">
                  <TriangleAlert data-icon="inline-start" />
                  {t('featureFlags.unavailable')}
                </Badge>
              )}
            </div>
            <p className="text-muted-foreground mt-1 font-mono text-xs">
              {module.id}
            </p>
          </div>
        </div>
        {description && (
          <p className="text-muted-foreground text-sm leading-relaxed">
            {description}
          </p>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <dl className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground font-medium">
            {t('featureFlags.dependencies')}
          </dt>
          <dd className="min-w-0">
            <ModuleRefList
              emptyLabel={t('featureFlags.none')}
              ids={module.dependsOn}
              t={t}
            />
          </dd>
          <dt className="text-muted-foreground font-medium">
            {t('featureFlags.dependents')}
          </dt>
          <dd className="min-w-0">
            <ModuleRefList
              emptyLabel={t('featureFlags.none')}
              ids={module.dependents}
              t={t}
            />
          </dd>
        </dl>

        <div className="mt-auto flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 text-xs">
            {!action.allowed && (
              <span className="text-muted-foreground flex items-start gap-1.5">
                <LockKeyhole
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0"
                />
                <span>
                  <span className="text-foreground font-medium">
                    {t('featureFlags.blockedTitle')}
                  </span>
                  {': '}
                  {blockerText(action.blocker, t)}
                </span>
              </span>
            )}
            {updateFailed && (
              <p
                className="text-destructive mt-1.5 flex items-start gap-1.5"
                role="alert"
              >
                <AlertCircle
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0"
                />
                {t('featureFlags.updateErrorInline')}
              </p>
            )}
          </div>
          <Button
            aria-busy={isPending}
            className="shrink-0"
            disabled={!action.allowed || isPending}
            onClick={() =>
              updateModule.mutate({
                enabled: action.nextEnabled,
                id: module.id,
              })
            }
            size="sm"
            variant={action.nextEnabled ? 'default' : 'outline'}
          >
            <ToggleIcon
              isPending={isPending}
              nextEnabled={action.nextEnabled}
            />
            {action.nextEnabled
              ? t('featureFlags.enable')
              : t('featureFlags.disable')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ModulesSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {SKELETON_CARDS.map((id) => (
        <Card key={id} size="sm">
          <CardHeader className="gap-3">
            <div className="flex items-center gap-3">
              <Skeleton className="size-11 rounded-xl" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-16 w-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function AdminModulesPage() {
  const { t } = useTranslation();
  const modulesQuery = useModules();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ModuleFilter>('all');

  const allModules = modulesQuery.data?.items ?? [];
  const enabledCount = allModules.filter((module) => module.enabled).length;
  const requiredCount = allModules.filter((module) => module.required).length;
  const unavailableCount = allModules.filter(
    (module) => !module.available
  ).length;

  const term = search.trim().toLowerCase();
  const filteredModules = allModules.filter((module) => {
    const matchesFilter =
      filter === 'all' ||
      (filter === 'enabled' ? module.enabled : !module.enabled);
    if (!matchesFilter) {
      return false;
    }
    if (!term) {
      return true;
    }
    const haystack = [
      module.id,
      moduleName(module.id, t),
      t(`modules.${module.id}.description`, { defaultValue: '' }),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(term);
  });
  const hasActiveFilter = term.length > 0 || filter !== 'all';
  const clearFilters = () => {
    setSearch('');
    setFilter('all');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {t('featureFlags.title')}
          </h1>
          <p className="text-muted-foreground">
            {t('featureFlags.description')}
          </p>
        </div>
        <Button onClick={() => modulesQuery.refetch()} variant="outline">
          <RefreshCw className="h-4 w-4" />
          {t('featureFlags.refresh')}
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          icon={<CheckCircle2 className="text-primary" />}
          isLoading={modulesQuery.isLoading}
          label={t('featureFlags.enabled')}
          value={enabledCount}
        />
        <StatCard
          icon={<LockKeyhole className="text-primary" />}
          isLoading={modulesQuery.isLoading}
          label={t('featureFlags.required')}
          value={requiredCount}
        />
        <StatCard
          icon={<TriangleAlert className="text-primary" />}
          isLoading={modulesQuery.isLoading}
          label={t('featureFlags.unavailable')}
          value={unavailableCount}
        />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <InputGroup className="sm:max-w-xs">
            <InputGroupAddon>
              <Search aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              aria-label={t('featureFlags.searchPlaceholder')}
              id="module-search"
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('featureFlags.searchPlaceholder')}
              type="search"
              value={search}
            />
            {search && (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  aria-label={t('featureFlags.clearSearch')}
                  onClick={() => setSearch('')}
                >
                  <X aria-hidden="true" />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
          <ToggleGroup
            aria-label={t('featureFlags.title')}
            onValueChange={(value) => {
              const next = value[0] as ModuleFilter | undefined;
              if (next) {
                setFilter(next);
              }
            }}
            value={[filter]}
          >
            {FILTERS.map(({ labelKey, value }) => (
              <ToggleGroupItem key={value} value={value}>
                {t(labelKey)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        {modulesQuery.data && (
          <p className="text-muted-foreground text-sm">
            {t('featureFlags.summaryEnabled', {
              enabled: enabledCount,
              total: allModules.length,
            })}
          </p>
        )}
      </div>

      <QueryBoundary
        data={modulesQuery.data}
        error={(message) => (
          <Alert variant="destructive">
            <TriangleAlert />
            <AlertTitle>{t('featureFlags.loadError')}</AlertTitle>
            <AlertDescription>{message}</AlertDescription>
            <div className="col-start-2 mt-2">
              <Button
                onClick={() => modulesQuery.refetch()}
                size="sm"
                variant="outline"
              >
                {t('featureFlags.retry')}
              </Button>
            </div>
          </Alert>
        )}
        loading={<ModulesSkeleton />}
        query={modulesQuery}
      >
        {() =>
          filteredModules.length === 0 ? (
            <Empty
              description={t('featureFlags.empty')}
              icon={<Blocks aria-hidden="true" className="size-5" />}
            >
              {hasActiveFilter && (
                <Button onClick={clearFilters} size="sm" variant="outline">
                  {t('featureFlags.clearFilters')}
                </Button>
              )}
            </Empty>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredModules.map((module) => (
                <ModuleCard
                  allModules={allModules}
                  key={module.id}
                  module={module}
                />
              ))}
            </div>
          )
        }
      </QueryBoundary>
    </div>
  );
}
