import { ROLE_PRIORITY, SYSTEM_ROLE_KEYS } from "./constants";

export class AuthorizationError extends Error {
  public readonly code = "FORBIDDEN";
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export function hasPermission(
  userPermissions: readonly string[],
  required: string | readonly string[]
): boolean {
  if (!required) {
    return false;
  }
  const permSet = new Set(userPermissions);
  if (typeof required === "string") {
    return permSet.has(required);
  }
  if (!Array.isArray(required) || required.length === 0) {
    return false;
  }
  return required.some((key) => typeof key === "string" && permSet.has(key));
}

export function hasAllPermissions(
  userPermissions: readonly string[],
  required: readonly string[]
): boolean {
  const permSet = new Set(userPermissions);
  return required.every((key) => permSet.has(key));
}

export function getPrimaryRoleKey(roleKeys: readonly string[]): string {
  if (roleKeys.length === 0) return SYSTEM_ROLE_KEYS.EMPLOYEE;
  return [...roleKeys].sort(
    (a, b) => (ROLE_PRIORITY[b] ?? 10) - (ROLE_PRIORITY[a] ?? 10)
  )[0];
}

export function canAssignRoleKey(
  actorRoleKeys: readonly string[],
  targetRoleKey: string
): boolean {
  // Tenant actors can never assign platform-level roles
  if (targetRoleKey === "super_admin" || targetRoleKey === "platform_support") {
    return false;
  }

  // Only an existing Company Owner can assign the Company Owner role
  if (targetRoleKey === SYSTEM_ROLE_KEYS.COMPANY_OWNER) {
    return actorRoleKeys.includes(SYSTEM_ROLE_KEYS.COMPANY_OWNER);
  }

  return true;
}

export function assertNotRemovingLastOwner(params: {
  targetCurrentlyIsOwner: boolean;
  targetWillRemainOwner: boolean;
  activeOwnerCount: number;
}): void {
  if (
    params.targetCurrentlyIsOwner &&
    !params.targetWillRemainOwner &&
    params.activeOwnerCount <= 1
  ) {
    throw new AuthorizationError(
      "Cannot remove or deactivate the last active Company Owner in this workspace."
    );
  }
}
