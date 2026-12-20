import { Button } from '@filcdev/ui/components/button';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import { Field, FieldLabel } from '@filcdev/ui/components/field';
import { Input } from '@filcdev/ui/components/input';
import {
  type FormAsyncValidateOrFn,
  type FormValidateOrFn,
  type ReactFormExtendedApi,
  useForm,
  useStore,
} from '@tanstack/react-form';
import { Plus, Trash } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { type TvKioskConfig, tvKioskConfigSchema } from '../schemas';
import type { KioskKindUiDefinition } from './kiosk-kinds';

type DepartureStopForm = {
  key: string;
  routeFilter: string;
  stopId: string;
};

type DepartureGroupForm = {
  key: string;
  label: string;
  stops: DepartureStopForm[];
};

type TvKioskFormValues = {
  departures: DepartureGroupForm[];
  highlightedNews: boolean;
  newsImages: boolean;
  newsSlideSeconds: number;
  newsTickerSeconds: number;
};

const DEFAULT_NEWS_SLIDE_SECONDS = 20;
const DEFAULT_NEWS_TICKER_SECONDS = 60;

function toTvFormValues(config: unknown): TvKioskFormValues {
  const parsed = tvKioskConfigSchema.safeParse(config);
  const data: TvKioskConfig = parsed.success
    ? parsed.data
    : {
        departures: [],
        highlightedNews: true,
        newsImages: true,
        newsSlideSeconds: DEFAULT_NEWS_SLIDE_SECONDS,
        newsTickerSeconds: DEFAULT_NEWS_TICKER_SECONDS,
      };

  return {
    departures: data.departures.map((group, groupIndex) => ({
      key: `group-${groupIndex}`,
      label: group.label,
      stops: group.stops.map((stop, stopIndex) => ({
        key: `stop-${groupIndex}-${stopIndex}`,
        routeFilter: stop.routeFilter ?? '',
        stopId: stop.stopId,
      })),
    })),
    highlightedNews: data.highlightedNews,
    newsImages: data.newsImages,
    newsSlideSeconds: data.newsSlideSeconds,
    newsTickerSeconds: data.newsTickerSeconds,
  };
}

function toTvConfig(values: TvKioskFormValues): unknown {
  return {
    departures: values.departures.map((group) => ({
      label: group.label,
      stops: group.stops.map((stop) => ({
        routeFilter: stop.routeFilter.trim() || null,
        stopId: stop.stopId,
      })),
    })),
    highlightedNews: values.highlightedNews,
    newsImages: values.newsImages,
    newsSlideSeconds: values.newsSlideSeconds,
    newsTickerSeconds: values.newsTickerSeconds,
  };
}

type KioskFormApi = ReactFormExtendedApi<
  TvKioskFormValues,
  SyncValidator,
  SyncValidator,
  AsyncValidator,
  SyncValidator,
  AsyncValidator,
  SyncValidator,
  AsyncValidator,
  SyncValidator,
  AsyncValidator,
  AsyncValidator,
  unknown
>;

type SyncValidator = FormValidateOrFn<TvKioskFormValues> | undefined;
type AsyncValidator = FormAsyncValidateOrFn<TvKioskFormValues> | undefined;

function DeparturesField({ form }: { form: KioskFormApi }) {
  const { t } = useTranslation();

  return (
    <form.Field mode="array" name="departures">
      {(groupsField) => (
        <div className="space-y-4">
          {groupsField.state.value.map((group, groupIndex) => (
            <div className="space-y-3 rounded-md border p-3" key={group.key}>
              <div className="flex items-end gap-2">
                <form.Field name={`departures[${groupIndex}].label`}>
                  {(field) => (
                    <Field className="flex-1">
                      <FieldLabel htmlFor={field.name}>
                        {t('kiosk.fields.groupLabel')}
                      </FieldLabel>
                      <Input
                        id={field.name}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        value={field.state.value}
                      />
                    </Field>
                  )}
                </form.Field>
                <Button
                  aria-label={t('kiosk.removeGroup')}
                  onClick={() => groupsField.removeValue(groupIndex)}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                >
                  <Trash className="text-destructive h-4 w-4" />
                </Button>
              </div>

              <form.Field mode="array" name={`departures[${groupIndex}].stops`}>
                {(stopsField) => (
                  <div className="space-y-2">
                    {stopsField.state.value.map((stop, stopIndex) => (
                      <div className="flex items-end gap-2" key={stop.key}>
                        <form.Field
                          name={`departures[${groupIndex}].stops[${stopIndex}].stopId`}
                        >
                          {(field) => (
                            <Field className="flex-1">
                              <FieldLabel htmlFor={field.name}>
                                {t('kiosk.fields.stopId')}
                              </FieldLabel>
                              <Input
                                id={field.name}
                                onChange={(event) =>
                                  field.handleChange(event.target.value)
                                }
                                value={field.state.value}
                              />
                            </Field>
                          )}
                        </form.Field>
                        <form.Field
                          name={`departures[${groupIndex}].stops[${stopIndex}].routeFilter`}
                        >
                          {(field) => (
                            <Field className="flex-1">
                              <FieldLabel htmlFor={field.name}>
                                {t('kiosk.fields.routeFilter')}
                              </FieldLabel>
                              <Input
                                id={field.name}
                                onChange={(event) =>
                                  field.handleChange(event.target.value)
                                }
                                value={field.state.value}
                              />
                            </Field>
                          )}
                        </form.Field>
                        <Button
                          aria-label={t('kiosk.removeStop')}
                          onClick={() => stopsField.removeValue(stopIndex)}
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <Trash className="text-destructive h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button
                      onClick={() =>
                        stopsField.pushValue({
                          key: crypto.randomUUID(),
                          routeFilter: '',
                          stopId: '',
                        })
                      }
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      <Plus className="h-4 w-4" />
                      {t('kiosk.addStop')}
                    </Button>
                  </div>
                )}
              </form.Field>
            </div>
          ))}
          <Button
            onClick={() =>
              groupsField.pushValue({
                key: crypto.randomUUID(),
                label: '',
                stops: [
                  { key: crypto.randomUUID(), routeFilter: '', stopId: '' },
                ],
              })
            }
            type="button"
            variant="outline"
          >
            <Plus className="h-4 w-4" />
            {t('kiosk.addGroup')}
          </Button>
        </div>
      )}
    </form.Field>
  );
}

/** The TV kiosk's news ticker settings. */
function TvNewsFields({ form }: { form: KioskFormApi }) {
  const { t } = useTranslation();

  return (
    <div className="space-y-3 rounded-md border p-3">
      <form.Field name="highlightedNews">
        {(field) => (
          <Field orientation="horizontal">
            <FieldLabel htmlFor={field.name}>
              {t('kiosk.fields.highlightedNews')}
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
      <form.Field name="newsImages">
        {(field) => (
          <Field orientation="horizontal">
            <FieldLabel htmlFor={field.name}>
              {t('kiosk.fields.newsImages')}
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
      <form.Field name="newsSlideSeconds">
        {(field) => (
          <Field>
            <FieldLabel htmlFor={field.name}>
              {t('kiosk.fields.newsSlideSeconds')}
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
      <form.Field name="newsTickerSeconds">
        {(field) => (
          <Field>
            <FieldLabel htmlFor={field.name}>
              {t('kiosk.fields.newsTickerSeconds')}
            </FieldLabel>
            <Input
              id={field.name}
              max={600}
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
    </div>
  );
}

type TvConfigFieldsProps = {
  config: unknown;
  onChange: (config: unknown) => void;
};

function TvConfigFields({ config, onChange }: TvConfigFieldsProps) {
  const form = useForm({
    defaultValues: toTvFormValues(config),
  });
  const values = useStore(form.store, (state) => state.values);

  useEffect(() => {
    onChange(toTvConfig(values));
  }, [onChange, values]);

  return (
    <div className="space-y-4">
      <DeparturesField form={form} />
      <TvNewsFields form={form} />
    </div>
  );
}

export const tvKioskKindUiDefinition = {
  ConfigFields: TvConfigFields,
  emptyConfig: {
    departures: [],
    highlightedNews: true,
    newsImages: true,
    newsSlideSeconds: DEFAULT_NEWS_SLIDE_SECONDS,
    newsTickerSeconds: DEFAULT_NEWS_TICKER_SECONDS,
  },
  kind: 'tv',
  labelKey: 'kiosk.kindTv',
  parseConfig: (value: unknown) => {
    const parsed = tvKioskConfigSchema.safeParse(value);
    return parsed.success
      ? { data: parsed.data, success: true as const }
      : { success: false as const };
  },
} satisfies KioskKindUiDefinition;
