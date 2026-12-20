import type { SQL, SQLWrapper } from 'drizzle-orm';

/**
 * Role-aware hooks owned by the school module, registered through
 * `registerTeacherLinkResolver` at app composition so notifications does not
 * depend on school. Without a resolver (or while school is disabled) every
 * account uses the non-teacher defaults.
 */
export type TeacherLinkResolver = {
  isTeacherUser: (userId: string) => Promise<boolean>;
  linkedTeacherExists: (userId: string | SQLWrapper) => SQL<boolean>;
};

let resolver: TeacherLinkResolver | null = null;

export const registerTeacherLinkResolver = (
  next: TeacherLinkResolver | null
): void => {
  resolver = next;
};

export const getTeacherLinkResolver = (): TeacherLinkResolver | null =>
  resolver;
