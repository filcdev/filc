import { badGateway } from '@filcdev/kernel/http';
import { getLogger } from '@logtape/logtape';
import { S3Client, type S3File } from 'bun';

import { storageEnv } from './env';

const logger = getLogger(['chronos', 'storage', 's3']);

/** Storage is optional: without a full config, uploads are refused and images cannot be served. */
export const isObjectStorageConfigured = (): boolean =>
  Boolean(
    storageEnv.s3AccessKeyId &&
    storageEnv.s3Bucket &&
    storageEnv.s3Endpoint &&
    storageEnv.s3SecretAccessKey
  );

let client: S3Client | null = null;

const s3 = (): S3Client => {
  if (!client) {
    client = new S3Client({
      accessKeyId: storageEnv.s3AccessKeyId ?? '',
      bucket: storageEnv.s3Bucket ?? '',
      endpoint: storageEnv.s3Endpoint ?? '',
      region: storageEnv.s3Region,
      secretAccessKey: storageEnv.s3SecretAccessKey ?? '',
    });
  }

  return client;
};

export const putObject = async (
  key: string,
  body: Uint8Array,
  contentType: string
): Promise<void> => {
  try {
    await s3().file(key).write(body, { type: contentType });
  } catch (error) {
    // Bun's `S3Error` message is generic for a transport failure ("an
    // unexpected error has occurred") and LogTape keeps only the message and
    // stack, so the code (`ConnectionRefused`, `NoSuchBucket`,
    // `AccessDenied`, …) has to be logged as its own property.
    logger.error('Failed to write an object', {
      bytes: body.byteLength,
      code:
        error instanceof Error && 'code' in error ? String(error.code) : null,
      contentType,
      endpoint: storageEnv.s3Endpoint,
      error,
      key,
    });

    throw badGateway('Object storage is unavailable', error);
  }
};

/** Lazy reference: nothing is requested until the file is read or streamed. */
export const getObjectFile = (key: string): S3File => s3().file(key);

export const deleteObject = async (key: string): Promise<void> => {
  await s3().file(key).delete();
};
