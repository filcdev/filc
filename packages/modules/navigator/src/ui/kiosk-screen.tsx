import { Alert, AlertDescription } from '@filcdev/ui/components/alert';
import { Badge } from '@filcdev/ui/components/badge';
import { Button } from '@filcdev/ui/components/button';
import { Spinner } from '@filcdev/ui/components/spinner';
import { useQuery } from '@tanstack/react-query';
import type { UseQueryOptions } from '@tanstack/react-query';
import { Navigate, useNavigate, useSearch } from '@tanstack/react-router';
import { Moon, Sun } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  type ClassroomRow,
  DEFAULT_IDLE_RESET_SECONDS,
  DEFAULT_PETRIK_NEWS_DWELL_SECONDS,
  DEFAULT_PETRIK_NEWS_ENABLED,
  DEFAULT_PETRIK_NEWS_FEED_URL,
  DEFAULT_PETRIK_NEWS_IDLE_SECONDS,
  DEFAULT_PETRIK_NEWS_MAX_ITEMS,
  type MyLocation,
  navigatorKioskConfigSchema,
} from '../schemas';
import { NavigatePanel } from './kiosk/components/navigate-panel';
import { PetrikNewsOverlay } from './kiosk/components/petrik-news';
import { SearchPanel } from './kiosk/components/search-panel';
import { TypeHighlighter } from './kiosk/components/type-highlighter';
import { useIdleTimer } from './kiosk/hooks/use-idle-timer';
import {
  useKioskLanguage,
  useKioskTranslations,
} from './kiosk/hooks/use-kiosk-translations';
import { useNavigatorCanvasBackground } from './kiosk/hooks/use-navigator-theme';
import { VirtualKeyboardProvider } from './kiosk/keyboard/virtual-keyboard-context';
import {
  NavigatorKioskRuntimeProvider,
  useNavigatorKioskRuntime,
} from './kiosk/runtime';
import type { Translator } from './kiosk/utils/classroom-search';
import { NAVIGATOR_REFETCH_INTERVALS } from './kiosk/utils/constants';
import KioskView3D from './viewer/kiosk-view';
import type {
  IsolatedFloor,
  KioskHighlight,
  KioskSelection,
} from './viewer/kiosk-view';
import type { KioskNode } from './viewer/kiosk/types';
import { GraphPathBuilder } from './viewer/path/path-builder';
import type { Vec3 } from './viewer/types/three/vector';

export type NavigatorKioskHeartbeat =
  | { state: 'unknown' }
  | { state: 'disabled'; kiosk: { id: string; kind: string; name: string } }
  | { state: 'module-disabled'; moduleId: string }
  | { state: 'unavailable' }
  | {
      state: 'enabled';
      kiosk: { id: string; kind: string; name: string };
      config: unknown;
    };

export type NavigatorKioskRuntime = {
  orpc: unknown;
};

type NavigatorKioskOrpc = {
  navigator: {
    graph: {
      queryOptions: (
        input: Record<string, never>
      ) => UseQueryOptions<
        import('../schemas').FullGraph,
        Error,
        import('../schemas').FullGraph,
        readonly unknown[]
      >;
    };
    translations: {
      available: {
        queryOptions: (
          input: Record<string, never>
        ) => UseQueryOptions<
          { items: string[] },
          Error,
          { items: string[] },
          readonly unknown[]
        >;
      };
    };
  };
};

type NavigatorKioskScreenProps = {
  heartbeat: NavigatorKioskHeartbeat | undefined;
  machine: string;
  runtime: NavigatorKioskRuntime;
};

type View = 'search' | 'navigate';

/** Kiosk navigator URL, preserving the `machine`/`theme`/`lang` query contract. */
function navigatorKioskHref(
  path: string,
  search: Record<string, undefined | string>
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined && value !== '') {
      params.set(key, value);
    }
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

/** Route to draw: an explicit start wins, otherwise the kiosk's configured
 *  location. Anything shorter than two waypoints is not a route. */
function computePath(options: {
  barrierFree: boolean;
  myLocation: MyLocation | null;
  pathBuilder: GraphPathBuilder | null;
  startId: string | null;
  targetId: string | null;
  view: View;
}): Vec3[] {
  const { barrierFree, myLocation, pathBuilder, startId, targetId, view } =
    options;

  if (!pathBuilder || view !== 'navigate' || !targetId) {
    return [];
  }

  if (startId) {
    const result = pathBuilder.getPath(startId, targetId, barrierFree);
    return result.length >= 2 ? result : [];
  }

  if (myLocation) {
    const result = pathBuilder.getPathFromLocation(targetId, barrierFree);
    return result.length >= 2 ? result : [];
  }

  return [];
}

type CanvasOverlayProps = {
  /** Name of the room under the pointer, if any. */
  hoveredName: string | null;
  onClearHighlight: () => void;
  onReset: () => void;
  showClearHighlight: boolean;
  t: Translator;
};

/** Buttons for every language the campus translation bundles exist in; the
 *  active one is highlighted. Chronos owns the list (`translations.available`). */
function LanguageSwitcher({
  onSelect,
  t,
}: {
  onSelect: (lang: string) => void;
  t: Translator;
}) {
  const runtime = useNavigatorKioskRuntime();
  const { orpc } = runtime as { orpc: NavigatorKioskOrpc };
  const { data } = useQuery({
    ...orpc.navigator.translations.available.queryOptions({}),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const active = useKioskLanguage();

  if (!data || data.items.length < 2) {
    return null;
  }

  return (
    <>
      {data.items.map((lang) => (
        <Button
          aria-label={t('ui.kiosk.select_language')}
          key={lang}
          onClick={() => onSelect(lang)}
          size="sm"
          type="button"
          variant={lang === active ? 'default' : 'outline'}
        >
          {lang.toUpperCase()}
        </Button>
      ))}
    </>
  );
}

/** The badges and buttons floating above the campus canvas. */
function CanvasOverlay({
  hoveredName,
  onClearHighlight,
  onReset,
  showClearHighlight,
  t,
}: CanvasOverlayProps) {
  const rawSearch: unknown = useSearch({ strict: false });
  const search = rawSearch as {
    lang?: string;
    machine: string;
    theme?: 'dark' | 'light';
  };
  const { theme } = search;
  const navigate = useNavigate();
  const themeValue = theme === 'dark' ? 'dark' : 'light';
  // Search-param writes keep `?machine=` and survive a reload.
  const setSearch = (patch: Record<string, undefined | string>) => {
    void navigate({
      href: navigatorKioskHref('/kiosk/navigator', { ...search, ...patch }),
    });
  };

  return (
    <>
      {hoveredName && (
        <Badge className="bg-foreground text-background absolute bottom-2 left-2 h-7 px-3 md:h-9 md:px-4 md:text-base">
          {hoveredName}
        </Badge>
      )}

      <div className="absolute top-2 right-2 flex items-center space-x-2">
        {/* Languages the campus translation bundles exist in, straight from
            Chronos; the active one reads as selected. */}
        <LanguageSwitcher onSelect={(lang) => setSearch({ lang })} t={t} />
        <Button
          aria-label={t('ui.kiosk.toggle_theme')}
          onClick={() =>
            setSearch({ theme: themeValue === 'dark' ? 'light' : 'dark' })
          }
          size="icon"
          type="button"
          variant="outline"
        >
          {themeValue === 'dark' ? (
            <Sun className="size-4" />
          ) : (
            <Moon className="size-4" />
          )}
        </Button>
      </div>

      <div className="absolute right-2 bottom-2 space-x-2">
        {showClearHighlight && (
          <Button
            onClick={onClearHighlight}
            size="lg"
            type="button"
            variant="outline"
          >
            {t('ui.kiosk.clear_highlight')}
          </Button>
        )}
        <Button onClick={onReset} size="lg" type="button" variant="outline">
          {t('ui.kiosk.reset')}
        </Button>
      </div>
    </>
  );
}

/** Placeholder shown while the campus graph is still on its way, or when it
 *  could not be loaded at all. */
function GraphPlaceholder({ isError, t }: { isError: boolean; t: Translator }) {
  return (
    <div className="flex h-screen w-screen items-center justify-center p-4">
      {isError ? (
        <Alert className="w-auto" variant="destructive">
          <AlertDescription>
            {t('ui.kiosk.error', {
              error: t('ui.common.unknown'),
            })}
          </AlertDescription>
        </Alert>
      ) : (
        <div className="text-muted-foreground flex items-center gap-2">
          <Spinner className="size-5" />
          <span>{t('ui.kiosk.loading')}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Kiosk navigator. Two modes share one live 3D canvas:
 *  - "search": find a classroom by name/description, see its info + location.
 *  - "navigate": route to that classroom from a chosen start (or the kiosk's
 *    configured "you are here" position).
 *
 * All interaction state lives here; KioskView3D is fully controlled. After the
 * configured idle timeout everything resets to the default search view without
 * a page reload.
 */
function NavigatorKioskPage({
  heartbeat,
  machine,
}: Pick<NavigatorKioskScreenProps, 'heartbeat' | 'machine'>) {
  const rawSearch: unknown = useSearch({ strict: false });
  const search = rawSearch as {
    lang?: string;
    machine?: string;
    theme?: 'dark' | 'light';
  };
  const { t } = useKioskTranslations();
  const canvasBackground = useNavigatorCanvasBackground();
  const runtime = useNavigatorKioskRuntime();
  const { orpc } = runtime as { orpc: NavigatorKioskOrpc };

  const graphQuery = useQuery({
    ...orpc.navigator.graph.queryOptions({}),
    refetchInterval: NAVIGATOR_REFETCH_INTERVALS.navigatorGraph,
  });
  const graph = graphQuery.data ?? null;

  const config =
    heartbeat?.state === 'enabled' && heartbeat.kiosk.kind === 'navigator'
      ? (() => {
          const parsed = navigatorKioskConfigSchema.safeParse(heartbeat.config);
          return parsed.success
            ? parsed.data
            : {
                idleResetSeconds: DEFAULT_IDLE_RESET_SECONDS,
                petrikNewsDwellSeconds: DEFAULT_PETRIK_NEWS_DWELL_SECONDS,
                petrikNewsEnabled: DEFAULT_PETRIK_NEWS_ENABLED,
                petrikNewsFeedUrl: DEFAULT_PETRIK_NEWS_FEED_URL,
                petrikNewsIdleSeconds: DEFAULT_PETRIK_NEWS_IDLE_SECONDS,
                petrikNewsMaxItems: DEFAULT_PETRIK_NEWS_MAX_ITEMS,
                startLocation: null,
              };
        })()
      : null;
  // The marker is owned by the kiosk record in Chronos, not by the box.
  const myLocation = config?.startLocation ?? null;
  // Whether the petrik.hu news slideshow is enabled for this box.
  const petrikNewsEnabled =
    config?.petrikNewsEnabled ?? DEFAULT_PETRIK_NEWS_ENABLED;

  // The news takeover's two thresholds, in milliseconds (the schema stores
  // seconds). Hoisted so the `?.`/`??` live in this memo, not the component.
  const petrikNewsTimings = useMemo(
    () => ({
      dwellMs:
        (config?.petrikNewsDwellSeconds ?? DEFAULT_PETRIK_NEWS_DWELL_SECONDS) *
        1000,
      idleMs:
        (config?.petrikNewsIdleSeconds ?? DEFAULT_PETRIK_NEWS_IDLE_SECONDS) *
        1000,
    }),
    [config]
  );

  const [view, setView] = useState<View>('search');

  // Whether the petrik.hu news slideshow has taken over the screen.
  const [newsVisible, setNewsVisible] = useState(false);

  // The classroom chosen in search → becomes the navigation target.
  const [targetId, setTargetId] = useState<string | null>(null);
  // Explicit navigation start. null + a configured location ⇒ route from there.
  const [startId, setStartId] = useState<string | null>(null);

  const [isolatedFloor, setIsolatedFloor] = useState<IsolatedFloor>(null);
  const [highlightTypeIds, setHighlightTypeIds] = useState<string[]>([]);
  const [barrierFree, setBarrierFree] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Bumped to force the 3D camera back to the default campus framing.
  const [viewResetToken, setViewResetToken] = useState(0);

  const classroomById = useMemo(() => {
    const map = new Map<string, ClassroomRow>();
    for (const classroom of graph?.classrooms ?? []) {
      map.set(classroom.id, classroom);
    }
    return map;
  }, [graph]);

  const nameOf = useCallback(
    (id?: string | null): string =>
      id ? t(classroomById.get(id)?.name ?? id) : '—',
    [classroomById, t]
  );

  const resetAll = useCallback(() => {
    setView('search');
    setTargetId(null);
    setStartId(null);
    setIsolatedFloor(null);
    setHighlightTypeIds([]);
    setBarrierFree(false);
    setHoveredId(null);
    setViewResetToken((previous) => previous + 1);
  }, []);

  useIdleTimer(
    resetAll,
    (config?.idleResetSeconds ?? DEFAULT_IDLE_RESET_SECONDS) * 1000
  );

  // The petrik.hu news slideshow has its own idle threshold; a stable callback
  // keeps the hook from tearing down its listeners on every render.
  const showNews = useCallback(() => setNewsVisible(true), []);
  const dismissNews = useCallback(() => setNewsVisible(false), []);
  useIdleTimer(showNews, petrikNewsTimings.idleMs, petrikNewsEnabled);

  // A toggle-off in Iris hides the slideshow immediately and keeps it hidden
  // until the switch is flipped back on.
  useEffect(() => {
    if (!petrikNewsEnabled) {
      setNewsVisible(false);
    }
  }, [petrikNewsEnabled]);

  const selectTarget = useCallback(
    (id: string) => {
      setTargetId(id);
      const classroom = classroomById.get(id);
      if (classroom) {
        setIsolatedFloor({
          buildingId: classroom.building_id,
          storey: classroom.storey,
        });
      }
    },
    [classroomById]
  );

  const onObjectClick = (node: KioskNode) => {
    if (node.kind !== 'classroom') {
      return;
    }

    if (view === 'navigate') {
      if (startId !== node.id) {
        setStartId(node.id);
      }
      return;
    }

    selectTarget(node.id);
  };

  const onObjectHover = (node: KioskNode | null) => {
    if (!node) {
      setHoveredId(null);
      return;
    }

    if (node.kind !== 'classroom') {
      return;
    }

    setHoveredId(node.id);
  };

  // ---- Navigation start/target & pathfinding -----------------------------
  const goToNavigate = useCallback(() => {
    if (!targetId) {
      return;
    }
    setView('navigate');
    setStartId(null); // default to the configured location (if any)
    setIsolatedFloor(null); // show the whole campus so the route is visible
  }, [targetId]);

  const backToSearch = useCallback(() => {
    setView('search');
    const classroom = targetId ? classroomById.get(targetId) : null;
    if (classroom) {
      setIsolatedFloor({
        buildingId: classroom.building_id,
        storey: classroom.storey,
      });
    }
  }, [classroomById, targetId]);

  const pathBuilder = useMemo(() => {
    if (!graph) {
      return null;
    }
    return new GraphPathBuilder(graph, barrierFree, myLocation);
  }, [barrierFree, graph, myLocation]);

  const path = useMemo<Vec3[]>(
    () =>
      computePath({
        barrierFree,
        myLocation,
        pathBuilder,
        startId,
        targetId,
        view,
      }),
    [barrierFree, myLocation, pathBuilder, startId, targetId, view]
  );

  const hasStart = !!startId || (view === 'navigate' && !!myLocation);
  const noRoute =
    view === 'navigate' && !!targetId && hasStart && path.length < 2;
  const needsStart = view === 'navigate' && !!targetId && !hasStart;

  // ---- Props passed to the 3D view ---------------------------------------
  const selection = useMemo<KioskSelection>(() => {
    if (view === 'navigate') {
      return { end: targetId, start: startId };
    }
    // Search mode: highlight the located room as the "start" marker.
    return { end: null, start: targetId };
  }, [startId, targetId, view]);

  const highlight = useMemo<KioskHighlight>(
    () => ({
      dimOthers: highlightTypeIds.length > 0,
      typeIds: highlightTypeIds,
    }),
    [highlightTypeIds]
  );

  // Re-enrolled as a TV box: follow the registry instead of showing a campus.
  if (heartbeat?.state === 'enabled' && heartbeat.kiosk.kind === 'tv') {
    return (
      <Navigate
        replace
        to="."
        href={navigatorKioskHref('/kiosk/tv', {
          lang: search.lang,
          machine,
          theme: search.theme,
        })}
      />
    );
  }

  if (!graph) {
    return <GraphPlaceholder isError={graphQuery.isError} t={t} />;
  }

  return (
    <VirtualKeyboardProvider>
      <div className="flex flex-col md:h-screen">
        <main className="min-h-0 flex-1 overflow-auto p-4 md:overflow-hidden">
          <div className="flex h-full min-h-0 flex-col gap-4 xl:flex-row">
            <div className="border-border relative min-h-[50%] flex-1 overflow-hidden rounded-xl border md:min-h-0">
              <KioskView3D
                background={canvasBackground}
                className="h-full w-full"
                emptyLabel={t('ui.common.no_data')}
                graph={graph}
                highlight={highlight}
                isolatedFloor={isolatedFloor}
                markerLabel={t('kiosk.location.marker')}
                myLocation={myLocation}
                onObjectClick={onObjectClick}
                onObjectHover={onObjectHover}
                path={path}
                selection={selection}
                viewResetToken={viewResetToken}
              />

              <CanvasOverlay
                hoveredName={hoveredId ? nameOf(hoveredId) : null}
                onClearHighlight={() => setHighlightTypeIds([])}
                onReset={resetAll}
                showClearHighlight={highlightTypeIds.length > 0}
                t={t}
              />
            </div>

            {/* Control panel: type filter first, then the search (which fills
                the rest) or the routing controls. */}
            <div className="flex min-h-0 flex-1 flex-col gap-3 xl:w-96 xl:flex-none">
              <TypeHighlighter
                selectedIds={highlightTypeIds}
                setSelectedIds={setHighlightTypeIds}
                types={graph.classroom_types}
              />

              {view === 'search' ? (
                <SearchPanel
                  graph={graph}
                  key={viewResetToken}
                  onNavigate={goToNavigate}
                  onSelect={selectTarget}
                  selectedId={targetId}
                  selectedTypeIds={highlightTypeIds}
                />
              ) : (
                <NavigatePanel
                  barrierFree={barrierFree}
                  endId={targetId ?? ''}
                  graph={graph}
                  hasPos={!!myLocation}
                  needsStart={needsStart}
                  noRoute={noRoute}
                  onBack={backToSearch}
                  onSelectStart={setStartId}
                  setBarrierFree={setBarrierFree}
                  startId={startId}
                />
              )}
            </div>
          </div>
        </main>
      </div>
      {petrikNewsEnabled && newsVisible && (
        <PetrikNewsOverlay
          dwellMs={petrikNewsTimings.dwellMs}
          machine={machine}
          onDismiss={dismissNews}
        />
      )}
    </VirtualKeyboardProvider>
  );
}

/** Navigator kiosk screen mounted by Iris at `/kiosk/navigator`. */
export function NavigatorKioskScreen({
  heartbeat,
  machine,
  runtime,
}: NavigatorKioskScreenProps) {
  return (
    <NavigatorKioskRuntimeProvider runtime={runtime}>
      <NavigatorKioskPage heartbeat={heartbeat} machine={machine} />
    </NavigatorKioskRuntimeProvider>
  );
}
