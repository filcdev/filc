import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import { Button } from '@filcdev/ui/components/button';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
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
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { JSONType } from 'zod';

import type { KioskKind } from '../schemas';
import { type KioskRow, useCreateKiosk, useUpdateKiosk } from './hooks';
import {
  ensureBuiltInKioskKinds,
  getKioskKindUi,
  isKioskKindAvailable,
  type KioskModuleState,
  listKioskKindUi,
} from './kiosk-kinds';

ensureBuiltInKioskKinds();

type KioskModulesOrpc = {
  modules: {
    list: {
      queryOptions: () => UseQueryOptions<
        { items: KioskModuleState[] },
        Error,
        { items: KioskModuleState[] },
        readonly unknown[]
      >;
    };
  };
};

function useKioskModuleStates() {
  const { orpc } = getIrisRuntime<KioskModulesOrpc, unknown>();
  return useQuery({ ...orpc.modules.list.queryOptions(), staleTime: 0 });
}

type KioskDialogProps = {
  kiosk: KioskRow | null;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type BaseFormValues = {
  enabled: boolean;
  kind: KioskKind;
  machineId: string;
  name: string;
};

function toBaseFormValues(kiosk: KioskRow | null): BaseFormValues {
  if (!kiosk) {
    return {
      enabled: true,
      kind: 'tv',
      machineId: '',
      name: '',
    };
  }

  return {
    enabled: kiosk.enabled,
    kind: kiosk.kind,
    machineId: kiosk.machineId,
    name: kiosk.name,
  };
}

function initialConfig(kiosk: KioskRow | null, kind: KioskKind): unknown {
  if (kiosk && kiosk.kind === kind) {
    return kiosk.config;
  }
  return getKioskKindUi(kind)?.emptyConfig ?? {};
}

export function KioskDialog({ kiosk, onOpenChange, open }: KioskDialogProps) {
  const { t } = useTranslation();
  const createKiosk = useCreateKiosk({ onSaved: () => onOpenChange(false) });
  const updateKiosk = useUpdateKiosk({ onSaved: () => onOpenChange(false) });
  const kindDefinitions = listKioskKindUi();
  const moduleStates = useKioskModuleStates();
  const states = moduleStates.data?.items;

  const form = useForm({
    defaultValues: toBaseFormValues(kiosk),
    onSubmit: ({ value }) => {
      const definition = getKioskKindUi(value.kind);
      if (!definition) {
        toast.error(t('kiosk.configError'));
        return;
      }
      if (!isKioskKindAvailable(definition, states)) {
        toast.error(t('kiosk.kindModuleDisabledError'));
        return;
      }

      const parsed = definition.parseConfig(config);
      if (!parsed.success) {
        toast.error(t('kiosk.configError'));
        return;
      }

      if (kiosk) {
        updateKiosk.mutate({
          config: parsed.data as JSONType,
          enabled: value.enabled,
          id: kiosk.id,
          kind: value.kind,
          name: value.name,
        });
        return;
      }

      createKiosk.mutate({
        config: parsed.data as JSONType,
        enabled: value.enabled,
        kind: value.kind,
        machineId: value.machineId,
        name: value.name,
      });
    },
  });

  const values = useStore(form.store, (state) => state.values);
  const [config, setConfig] = useState(() => initialConfig(kiosk, values.kind));
  const definition = getKioskKindUi(values.kind);
  const selectedAvailable =
    !definition || isKioskKindAvailable(definition, states);
  const kindItems = kindDefinitions.map((item) => {
    const available = isKioskKindAvailable(item, states);
    return {
      disabled: !available,
      label: available
        ? t(item.labelKey)
        : `${t(item.labelKey)} (${t('kiosk.kindModuleDisabled')})`,
      value: item.kind,
    };
  });
  const isPending = createKiosk.isPending || updateKiosk.isPending;

  const handleKindChange = (nextKind: KioskKind) => {
    form.setFieldValue('kind', nextKind);
    setConfig(getKioskKindUi(nextKind)?.emptyConfig ?? {});
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {kiosk ? t('kiosk.editTitle') : t('kiosk.createTitle')}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4 py-4"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <form.Field name="name">
              {(field) => (
                <Field>
                  <FieldLabel htmlFor={field.name}>
                    {t('kiosk.fields.name')}
                  </FieldLabel>
                  <Input
                    id={field.name}
                    onChange={(event) => field.handleChange(event.target.value)}
                    value={field.state.value}
                  />
                </Field>
              )}
            </form.Field>
            <form.Field name="machineId">
              {(field) => (
                <Field>
                  <FieldLabel htmlFor={field.name}>
                    {t('kiosk.fields.machineId')}
                  </FieldLabel>
                  <Input
                    disabled={kiosk !== null}
                    id={field.name}
                    onChange={(event) => field.handleChange(event.target.value)}
                    value={field.state.value}
                  />
                </Field>
              )}
            </form.Field>
            <form.Field name="kind">
              {(field) => (
                <Field>
                  <FieldLabel>{t('kiosk.fields.kind')}</FieldLabel>
                  <Select
                    items={kindItems}
                    onValueChange={(value) =>
                      handleKindChange((value ?? 'tv') as KioskKind)
                    }
                    value={field.state.value}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder={t('kiosk.fields.kind')} />
                    </SelectTrigger>
                  </Select>
                </Field>
              )}
            </form.Field>
            <form.Field name="enabled">
              {(field) => (
                <Field orientation="horizontal">
                  <FieldLabel htmlFor={field.name}>
                    {t('kiosk.fields.enabled')}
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
          </div>

          {definition ? (
            <definition.ConfigFields
              config={config}
              key={`${values.kind}:${kiosk?.id ?? 'new'}`}
              onChange={setConfig}
            />
          ) : null}

          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {t('common.cancel')}
            </Button>
            <Button
              disabled={
                isPending || values.name.length === 0 || !selectedAvailable
              }
              type="submit"
            >
              {isPending ? t('common.loading') : t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
