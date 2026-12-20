import { Lazy } from '@filcdev/iris-runtime/components/lazy';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import { Field, FieldLabel } from '@filcdev/ui/components/field';
import { Input } from '@filcdev/ui/components/input';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { useForm, useStore } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import type { UseQueryOptions } from '@tanstack/react-query';
import { type ComponentProps, useEffect } from 'react';

import {
  DEFAULT_IDLE_RESET_SECONDS,
  DEFAULT_PETRIK_NEWS_DWELL_SECONDS,
  DEFAULT_PETRIK_NEWS_ENABLED,
  DEFAULT_PETRIK_NEWS_FEED_URL,
  DEFAULT_PETRIK_NEWS_IDLE_SECONDS,
  DEFAULT_PETRIK_NEWS_MAX_ITEMS,
  type NavigatorKioskConfig,
  navigatorKioskConfigSchema,
} from '../schemas';
import type EditorView3D from './viewer/editor-view';

const loadEditorView3D = () => import('./viewer/editor-view');

type EditorGraph = NonNullable<ComponentProps<typeof EditorView3D>['graph']>;

type BuildingOption = { id: string; name: string };

type NavigatorEditorOrpc = {
  navigator: {
    buildings: {
      list: {
        queryOptions: () => UseQueryOptions<
          { items: BuildingOption[] },
          Error,
          { items: BuildingOption[] },
          readonly unknown[]
        >;
      };
    };
    graph: {
      queryOptions: () => UseQueryOptions<
        EditorGraph,
        Error,
        EditorGraph,
        readonly unknown[]
      >;
    };
  };
};

function useKioskNavigatorGraph() {
  const { orpc } = getIrisRuntime<NavigatorEditorOrpc, unknown>();
  return useQuery(orpc.navigator.graph.queryOptions());
}

function useKioskBuildings() {
  const { orpc } = getIrisRuntime<NavigatorEditorOrpc, unknown>();
  return useQuery({
    ...orpc.navigator.buildings.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

type NavigatorFormValues = {
  idleResetSeconds: number;
  petrikNewsDwellSeconds: number;
  petrikNewsEnabled: boolean;
  petrikNewsFeedUrl: string;
  petrikNewsIdleSeconds: number;
  petrikNewsMaxItems: number;
  startBuildingId: string;
  startStorey: number;
  startX: number;
  startY: number;
};

function toNavigatorFormValues(config: unknown): NavigatorFormValues {
  const parsed = navigatorKioskConfigSchema.safeParse(config);
  const data: NavigatorKioskConfig = parsed.success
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
  const start = data.startLocation;

  return {
    idleResetSeconds: data.idleResetSeconds,
    petrikNewsDwellSeconds: data.petrikNewsDwellSeconds,
    petrikNewsEnabled: data.petrikNewsEnabled,
    petrikNewsFeedUrl: data.petrikNewsFeedUrl,
    petrikNewsIdleSeconds: data.petrikNewsIdleSeconds,
    petrikNewsMaxItems: data.petrikNewsMaxItems,
    startBuildingId: start?.buildingId ?? '',
    startStorey: start?.storey ?? 0,
    startX: start?.x ?? 0,
    startY: start?.y ?? 0,
  };
}

function toNavigatorConfig(values: NavigatorFormValues): unknown {
  return {
    idleResetSeconds: values.idleResetSeconds,
    petrikNewsDwellSeconds: values.petrikNewsDwellSeconds,
    petrikNewsEnabled: values.petrikNewsEnabled,
    petrikNewsFeedUrl: values.petrikNewsFeedUrl,
    petrikNewsIdleSeconds: values.petrikNewsIdleSeconds,
    petrikNewsMaxItems: values.petrikNewsMaxItems,
    startLocation: values.startBuildingId
      ? {
          buildingId: values.startBuildingId,
          storey: values.startStorey,
          x: values.startX,
          y: values.startY,
        }
      : null,
  };
}

function NavigatorKioskConfigFields({
  config,
  onChange,
}: {
  config: unknown;
  onChange: (config: unknown) => void;
}) {
  const { t } = useTranslation();
  const form = useForm({
    defaultValues: toNavigatorFormValues(config),
  });
  const values = useStore(form.store, (state) => state.values);
  const graph = useKioskNavigatorGraph();
  const buildings = useKioskBuildings();

  useEffect(() => {
    onChange(toNavigatorConfig(values));
  }, [onChange, values]);

  const buildingItems = (buildings.data ?? []).map((building) => ({
    label: building.name,
    value: building.id,
  }));

  const myLocation = values.startBuildingId
    ? {
        buildingId: values.startBuildingId,
        storey: values.startStorey,
        x: values.startX,
        y: values.startY,
      }
    : null;

  return (
    <div className="space-y-4">
      <form.Field name="idleResetSeconds">
        {(field) => (
          <Field>
            <FieldLabel htmlFor={field.name}>
              {t('navigator.kiosk.fields.idleResetSeconds')}
            </FieldLabel>
            <Input
              id={field.name}
              max={600}
              min={10}
              onChange={(event) =>
                field.handleChange(Number(event.target.value))
              }
              type="number"
              value={field.state.value}
            />
          </Field>
        )}
      </form.Field>
      <form.Field name="petrikNewsEnabled">
        {(field) => (
          <Field orientation="horizontal">
            <FieldLabel htmlFor={field.name}>
              {t('navigator.kiosk.fields.petrikNewsEnabled')}
            </FieldLabel>
            <Checkbox
              checked={field.state.value}
              id={field.name}
              onCheckedChange={(checked) =>
                field.handleChange(checked === true)
              }
            />
          </Field>
        )}
      </form.Field>
      {values.petrikNewsEnabled && (
        <>
          <form.Field name="petrikNewsIdleSeconds">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>
                  {t('navigator.kiosk.fields.petrikNewsIdleSeconds')}
                </FieldLabel>
                <Input
                  id={field.name}
                  max={600}
                  min={10}
                  onChange={(event) =>
                    field.handleChange(Number(event.target.value))
                  }
                  type="number"
                  value={field.state.value}
                />
              </Field>
            )}
          </form.Field>
          <form.Field name="petrikNewsDwellSeconds">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>
                  {t('navigator.kiosk.fields.petrikNewsDwellSeconds')}
                </FieldLabel>
                <Input
                  id={field.name}
                  max={120}
                  min={5}
                  onChange={(event) =>
                    field.handleChange(Number(event.target.value))
                  }
                  type="number"
                  value={field.state.value}
                />
              </Field>
            )}
          </form.Field>
          <form.Field name="petrikNewsFeedUrl">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>
                  {t('navigator.kiosk.fields.petrikNewsFeedUrl')}
                </FieldLabel>
                <Input
                  id={field.name}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder={DEFAULT_PETRIK_NEWS_FEED_URL}
                  type="text"
                  value={field.state.value}
                />
              </Field>
            )}
          </form.Field>
          <form.Field name="petrikNewsMaxItems">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>
                  {t('navigator.kiosk.fields.petrikNewsMaxItems')}
                </FieldLabel>
                <Input
                  id={field.name}
                  max={30}
                  min={1}
                  onChange={(event) =>
                    field.handleChange(Number(event.target.value))
                  }
                  type="number"
                  value={field.state.value}
                />
              </Field>
            )}
          </form.Field>
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <form.Field name="startBuildingId">
          {(field) => (
            <Field>
              <FieldLabel>{t('navigator.kiosk.fields.building')}</FieldLabel>
              <Select
                items={buildingItems}
                onValueChange={(value) => field.handleChange(value ?? '')}
                value={field.state.value}
              >
                <SelectTrigger className="w-full">
                  <SelectValue
                    placeholder={t('navigator.kiosk.fields.building')}
                  />
                </SelectTrigger>
              </Select>
            </Field>
          )}
        </form.Field>
        <form.Field name="startStorey">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>
                {t('navigator.kiosk.fields.storey')}
              </FieldLabel>
              <Input
                id={field.name}
                onChange={(event) =>
                  field.handleChange(Number(event.target.value))
                }
                type="number"
                value={field.state.value}
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="startX">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>
                {t('navigator.kiosk.fields.x')}
              </FieldLabel>
              <Input
                id={field.name}
                onChange={(event) =>
                  field.handleChange(Number(event.target.value))
                }
                step="any"
                type="number"
                value={field.state.value}
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="startY">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>
                {t('navigator.kiosk.fields.y')}
              </FieldLabel>
              <Input
                id={field.name}
                onChange={(event) =>
                  field.handleChange(Number(event.target.value))
                }
                step="any"
                type="number"
                value={field.state.value}
              />
            </Field>
          )}
        </form.Field>
      </div>
      <div className="h-[40vh] overflow-hidden rounded-xl border">
        <Lazy
          emptyLabel={t('ui.common.no_data')}
          graph={graph.data ?? null}
          initialDistance={120}
          load={loadEditorView3D}
          myLocation={myLocation}
          onTransform={(patch) => {
            if (patch.x !== undefined) {
              form.setFieldValue('startX', patch.x);
            }
            if (patch.y !== undefined) {
              form.setFieldValue('startY', patch.y);
            }
          }}
          showAxes
        />
      </div>
    </div>
  );
}

export const navigatorKioskKindUiDefinition = {
  ConfigFields: NavigatorKioskConfigFields,
  emptyConfig: {},
  kind: 'navigator',
  labelKey: 'navigator.kiosk.kind',
  moduleId: 'navigator',
  parseConfig: (value: unknown) => {
    const parsed = navigatorKioskConfigSchema.safeParse(value);
    return parsed.success
      ? { data: parsed.data, success: true as const }
      : { success: false as const };
  },
};

/** Kiosk UI kind contributions registered by the generated Iris registry. */
export const moduleKioskKinds = [navigatorKioskKindUiDefinition] as const;
