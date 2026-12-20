import { getTeacherLinkResolver } from './teacher-link';
import type { ChannelDefaults } from './types';

/**
 * The fallbacks a user gets when their stored preferences do not name a
 * channel. Teachers keep email on; everyone else starts with email off. With
 * no teacher-link resolver registered (school disabled or absent) everyone
 * gets the non-teacher default.
 */
export async function channelDefaultsForUser(
  userId: string
): Promise<ChannelDefaults> {
  const resolver = getTeacherLinkResolver();
  return { email: resolver ? await resolver.isTeacherUser(userId) : false };
}
