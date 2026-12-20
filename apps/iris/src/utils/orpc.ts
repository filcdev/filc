import { createApiClient } from '@filcdev/api/client';
import {
  configureIrisRuntime,
  createIrisApiClient,
} from '@filcdev/iris-runtime/orpc';

const client = createIrisApiClient(createApiClient);

const { client: rpcClient, orpc } = client;

configureIrisRuntime({ api: rpcClient, orpc });

export { orpc };
/** Imperative calls, outside React Query. */
export const api = rpcClient;
