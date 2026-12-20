import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryOptions,
} from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import type { wifiContract } from '../contract';
import type { MutationCallbacks } from './types';

export type WifiApi = ContractRouterClient<{
  wifi: typeof wifiContract;
}>;

export type WifiOrpc = ReturnType<typeof createTanstackQueryUtils<WifiApi>>;

const wifiOrpc = () => getIrisRuntime<WifiOrpc, WifiApi>().orpc;

/**
 * Query inputs are the procedures' *wire* input types, not the parsed output
 * types: `wifiAuthLogListQuerySchema.result` is `'true' | 'false'` on the wire
 * and a boolean after parsing, and the client takes the former.
 */
export type WifiListQuery = Parameters<WifiApi['wifi']['users']['list']>[0];
export type WifiDeviceListQuery = Parameters<
  WifiApi['wifi']['devices']['list']
>[0];
export type WifiAuthLogListQuery = Parameters<
  WifiApi['wifi']['authLogs']['list']
>[0];

type UsersData = Awaited<ReturnType<WifiApi['wifi']['users']['list']>>;
type DevicesData = Awaited<ReturnType<WifiApi['wifi']['devices']['list']>>;
type LogsData = Awaited<ReturnType<WifiApi['wifi']['authLogs']['list']>>;
type NasData = Awaited<ReturnType<WifiApi['wifi']['nas']['list']>>;
type SpeedProfilesData = Awaited<
  ReturnType<WifiApi['wifi']['speedProfiles']['list']>
>;
type RoleProfilesData = Awaited<
  ReturnType<WifiApi['wifi']['roleSpeedProfiles']['list']>
>;

export type WifiUser = UsersData['items'][number];
export type WifiDevice = DevicesData['items'][number];
export type WifiAuthLog = LogsData['items'][number];
export type WifiNas = NasData['items'][number];
export type WifiSpeedProfile = SpeedProfilesData['items'][number];
export type WifiRoleSpeedProfile = RoleProfilesData['items'][number];

export type WifiUserPayload = Parameters<WifiApi['wifi']['users']['create']>[0];
export type WifiDevicePayload = Parameters<
  WifiApi['wifi']['devices']['create']
>[0];
export type WifiNasPayload = Parameters<WifiApi['wifi']['nas']['create']>[0];
export type WifiSpeedProfilePayload = Parameters<
  WifiApi['wifi']['speedProfiles']['create']
>[0];
export type WifiRoleProfilePayload = Parameters<
  WifiApi['wifi']['roleSpeedProfiles']['create']
>[0];

type WifiRoleOption = { name: string };

type RolesRuntime = {
  roles: {
    list: {
      queryOptions: () => UseQueryOptions<
        { items: WifiRoleOption[] },
        Error,
        { items: WifiRoleOption[] },
        readonly unknown[]
      >;
    };
  };
};

/** Role names for the role speed-profile mapping picker. */
export function useWifiRoles() {
  const { orpc } = getIrisRuntime<RolesRuntime, unknown>();
  return useQuery(orpc.roles.list.queryOptions());
}

/** Account, device, active-device and auth statistics. */
export function useWifiAdminStatsOverview() {
  return useQuery(wifiOrpc().wifi.stats.overview.queryOptions());
}

/** WiFi accounts, newest last. */
export function useWifiUsers(input: WifiListQuery) {
  return useQuery({ ...wifiOrpc().wifi.users.list.queryOptions({ input }) });
}

/** Devices, optionally filtered by owner; `wifiUserId: null` means unowned. */
export function useWifiDevices(input: WifiDeviceListQuery) {
  return useQuery({ ...wifiOrpc().wifi.devices.list.queryOptions({ input }) });
}

/** Every authorized NAS. */
export function useWifiNas() {
  return useQuery(wifiOrpc().wifi.nas.list.queryOptions());
}

/** Speed profiles mirrored from the UniFi controller. */
export function useWifiSpeedProfiles() {
  return useQuery(wifiOrpc().wifi.speedProfiles.list.queryOptions());
}

/** Role → speed-profile mappings. */
export function useWifiRoleProfiles() {
  return useQuery(wifiOrpc().wifi.roleSpeedProfiles.list.queryOptions());
}

/** Auth attempts, newest first. */
export function useWifiAuthLogs(input: WifiAuthLogListQuery) {
  return useQuery({ ...wifiOrpc().wifi.authLogs.list.queryOptions({ input }) });
}

/**
 * A user write changes the account *and* the devices the admin pages group
 * under it, so both lists are invalidated.
 */
const invalidateUsersAndDevices = (
  queryClient: ReturnType<typeof useQueryClient>
): void => {
  void queryClient.invalidateQueries({
    queryKey: wifiOrpc().wifi.users.list.key(),
  });
  void queryClient.invalidateQueries({
    queryKey: wifiOrpc().wifi.devices.list.key(),
  });
};

export function useCreateWifiUser({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.users.create.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminUsers.createError'));
      },
      onSuccess: () => {
        invalidateUsersAndDevices(queryClient);
        toast.success(t('wifiAdminUsers.createSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useUpdateWifiUser({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.users.update.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminUsers.updateError'));
      },
      onSuccess: () => {
        invalidateUsersAndDevices(queryClient);
        toast.success(t('wifiAdminUsers.updateSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useDeleteWifiUser({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.users.delete.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminUsers.deleteError'));
      },
      onSuccess: () => {
        invalidateUsersAndDevices(queryClient);
        toast.success(t('wifiAdminUsers.deleteSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useCreateWifiDevice({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.devices.create.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminUsers.createDeviceError'));
      },
      onSuccess: () => {
        invalidateUsersAndDevices(queryClient);
        toast.success(t('wifiAdminUsers.createDeviceSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useUpdateWifiDevice({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.devices.update.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminUsers.updateDeviceError'));
      },
      onSuccess: () => {
        invalidateUsersAndDevices(queryClient);
        toast.success(t('wifiAdminUsers.updateDeviceSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useDeleteWifiDevice({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.devices.delete.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminUsers.deleteDeviceError'));
      },
      onSuccess: () => {
        invalidateUsersAndDevices(queryClient);
        toast.success(t('wifiAdminUsers.deleteDeviceSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useCreateWifiNas({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.nas.create.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminNas.createError'));
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: wifiOrpc().wifi.nas.list.key(),
        });
        toast.success(t('wifiAdminNas.createSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useUpdateWifiNas({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.nas.update.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminNas.updateError'));
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: wifiOrpc().wifi.nas.list.key(),
        });
        toast.success(t('wifiAdminNas.updateSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useDeleteWifiNas({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.nas.delete.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminNas.deleteError'));
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: wifiOrpc().wifi.nas.list.key(),
        });
        toast.success(t('wifiAdminNas.deleteSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useCreateWifiSpeedProfile({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.speedProfiles.create.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminProfiles.createError'));
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: wifiOrpc().wifi.speedProfiles.list.key(),
        });
        toast.success(t('wifiAdminProfiles.createSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useUpdateWifiSpeedProfile({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.speedProfiles.update.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminProfiles.updateError'));
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: wifiOrpc().wifi.speedProfiles.list.key(),
        });
        toast.success(t('wifiAdminProfiles.updateSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useDeleteWifiSpeedProfile({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.speedProfiles.delete.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminProfiles.deleteError'));
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: wifiOrpc().wifi.speedProfiles.list.key(),
        });
        void queryClient.invalidateQueries({
          queryKey: wifiOrpc().wifi.roleSpeedProfiles.list.key(),
        });
        toast.success(t('wifiAdminProfiles.deleteSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useCreateWifiRoleProfile({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.roleSpeedProfiles.create.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminProfiles.createMappingError'));
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: wifiOrpc().wifi.roleSpeedProfiles.list.key(),
        });
        toast.success(t('wifiAdminProfiles.createMappingSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useUpdateWifiRoleProfile({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.roleSpeedProfiles.update.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminProfiles.updateMappingError'));
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: wifiOrpc().wifi.roleSpeedProfiles.list.key(),
        });
        toast.success(t('wifiAdminProfiles.updateMappingSuccess'));
        onSaved?.();
      },
    })
  );
}

export function useDeleteWifiRoleProfile({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.roleSpeedProfiles.delete.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifiAdminProfiles.deleteMappingError'));
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: wifiOrpc().wifi.roleSpeedProfiles.list.key(),
        });
        toast.success(t('wifiAdminProfiles.deleteMappingSuccess'));
        onSaved?.();
      },
    })
  );
}
