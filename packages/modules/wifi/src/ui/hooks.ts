import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import { ERROR_CODE } from '@filcdev/kernel/contracts/errors';
import { isDefinedError } from '@orpc/client';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import type { wifiContract } from '../contract';
import type { MutationCallbacks } from './types';

export type WifiApi = ContractRouterClient<{
  wifi: typeof wifiContract;
}>;

export type WifiOrpc = ReturnType<typeof createTanstackQueryUtils<WifiApi>>;

const wifiOrpc = () => getIrisRuntime<WifiOrpc, WifiApi>().orpc;

export type WifiStatus = Awaited<ReturnType<WifiApi['wifi']['status']>>;

export type WifiSelfData = Awaited<ReturnType<WifiApi['wifi']['self']['get']>>;
export type WifiSelfDevice = WifiSelfData['devices'][number];

/**
 * Whether the module is on, and the SSID it authenticates. Reachable without a
 * session and without the module being enabled — it is what the apps read to
 * decide whether to render any WiFi surface at all.
 */
export function useWifiStatus() {
  return useQuery(wifiOrpc().wifi.status.queryOptions());
}

/**
 * The signed-in user's WiFi account. A 404 is the "no account yet" state the
 * page renders as a setup form, so it must not be retried.
 */
export function useWifiSelf(enabled = true) {
  return useQuery({
    ...wifiOrpc().wifi.self.get.queryOptions(),
    enabled,
    retry: (failureCount, error) =>
      !(isDefinedError(error) && error.code === ERROR_CODE.NOT_FOUND) &&
      failureCount < 2,
  });
}

const invalidateSelf = (
  queryClient: ReturnType<typeof useQueryClient>
): void => {
  void queryClient.invalidateQueries({
    queryKey: wifiOrpc().wifi.self.get.key(),
  });
};

/** Create the signed-in user's WiFi account. */
export function useCreateWifiAccount({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.self.create.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifi.createAccountError'));
      },
      onSuccess: () => {
        invalidateSelf(queryClient);
        toast.success(t('wifi.createAccountSuccess'));
        onSaved?.();
      },
    })
  );
}

/** Change the signed-in user's WiFi password. */
export function useUpdateWifiPassword({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.self.changePassword.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifi.passwordChangeError'));
      },
      onSuccess: () => {
        invalidateSelf(queryClient);
        toast.success(t('wifi.passwordChangeSuccess'));
        onSaved?.();
      },
    })
  );
}

/** Rename one of the signed-in user's devices. */
export function useUpdateWifiSelfDevice({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.self.updateDevice.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifi.deviceUpdateError'));
      },
      onSuccess: () => {
        invalidateSelf(queryClient);
        toast.success(t('wifi.deviceUpdateSuccess'));
        onSaved?.();
      },
    })
  );
}

/** Download the network CA certificate the account needs to join. */
export function useDownloadWifiCertificate({
  onSaved,
}: MutationCallbacks = {}) {
  const { t } = useTranslation();
  return useMutation(
    wifiOrpc().wifi.self.certificate.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('wifi.certificateDownloadError'));
      },
      onSuccess: (file) => {
        const url = URL.createObjectURL(file);
        const anchor = document.createElement('a');
        anchor.download = 'wifi-ca.pem';
        anchor.href = url;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        toast.success(t('wifi.certificateDownloadSuccess'));
        onSaved?.();
      },
    })
  );
}
