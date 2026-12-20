/**
 * Avatars are content-addressed: the object is stored under the SHA-256 of its
 * bytes, so the same picture always yields the same name. A replacement
 * therefore gets a new URL instead of invalidating a cached one, and two users
 * with the same picture share a single object.
 */
export const AVATAR_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

/** Uploads above this are refused; the profile dialog states the limit. */
export const MAX_AVATAR_BYTES = 4 * 1024 * 1024;

/** Where Chronos serves a stored avatar from; the stored `user.image` value. */
export const AVATAR_URL_PREFIX = '/api/users/avatars/';

export const avatarUrl = (fileName: string): string =>
  `${AVATAR_URL_PREFIX}${fileName}`;
