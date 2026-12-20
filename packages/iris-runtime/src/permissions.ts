/** Permission predicate. Safe to call from callbacks and non-component code. */
export const hasPermission = (
  permission: string | readonly string[],
  userPermissions?: string[] | null
): boolean => {
  if (!userPermissions) {
    return false;
  }
  const granted = new Set(userPermissions);
  if (granted.has('*')) {
    return true;
  }

  if (typeof permission !== 'string') {
    return permission.some((item) => granted.has(item));
  }

  return granted.has(permission);
};

/** Component-body alias kept for existing call sites. */
export const useHasPermission = hasPermission;
