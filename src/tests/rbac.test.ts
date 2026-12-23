import { describe, expect, it } from "vitest";
import {
  AuthorizationError,
  assertNotRemovingLastOwner,
  canAssignRoleKey,
  getPrimaryRoleKey,
  hasAllPermissions,
  hasPermission,
} from "@/lib/auth/rbac";
import { PERMISSIONS, SYSTEM_ROLE_KEYS } from "@/lib/auth/constants";

describe("RBAC authorization helpers", () => {
  it("checks single and array permissions accurately", () => {
    const perms = [PERMISSIONS.USERS_READ, PERMISSIONS.DEPARTMENTS_READ];
    expect(hasPermission(perms, PERMISSIONS.USERS_READ)).toBe(true);
    expect(hasPermission(perms, PERMISSIONS.USERS_MANAGE)).toBe(false);
    expect(
      hasPermission(perms, [PERMISSIONS.USERS_MANAGE, PERMISSIONS.DEPARTMENTS_READ])
    ).toBe(true);
    expect(hasAllPermissions(perms, [PERMISSIONS.USERS_READ, PERMISSIONS.DEPARTMENTS_READ])).toBe(
      true
    );
    expect(hasAllPermissions(perms, [PERMISSIONS.USERS_READ, PERMISSIONS.ROLES_MANAGE])).toBe(
      false
    );
  });

  it("resolves highest-priority primary role", () => {
    expect(
      getPrimaryRoleKey([SYSTEM_ROLE_KEYS.EMPLOYEE, SYSTEM_ROLE_KEYS.COMPANY_ADMIN])
    ).toBe(SYSTEM_ROLE_KEYS.COMPANY_ADMIN);
    expect(
      getPrimaryRoleKey([SYSTEM_ROLE_KEYS.COMPANY_ADMIN, SYSTEM_ROLE_KEYS.COMPANY_OWNER])
    ).toBe(SYSTEM_ROLE_KEYS.COMPANY_OWNER);
    expect(getPrimaryRoleKey([])).toBe(SYSTEM_ROLE_KEYS.EMPLOYEE);
  });

  it("prevents privilege escalation to platform roles or unauthorized owner assignment", () => {
    expect(canAssignRoleKey([SYSTEM_ROLE_KEYS.COMPANY_OWNER], "super_admin")).toBe(false);
    expect(canAssignRoleKey([SYSTEM_ROLE_KEYS.COMPANY_OWNER], "platform_support")).toBe(false);
    expect(
      canAssignRoleKey([SYSTEM_ROLE_KEYS.COMPANY_ADMIN], SYSTEM_ROLE_KEYS.COMPANY_OWNER)
    ).toBe(false);
    expect(
      canAssignRoleKey([SYSTEM_ROLE_KEYS.COMPANY_OWNER], SYSTEM_ROLE_KEYS.COMPANY_OWNER)
    ).toBe(true);
    expect(
      canAssignRoleKey([SYSTEM_ROLE_KEYS.COMPANY_ADMIN], SYSTEM_ROLE_KEYS.DEPARTMENT_MANAGER)
    ).toBe(true);
  });

  it("protects the last active Company Owner from removal or deactivation", () => {
    expect(() =>
      assertNotRemovingLastOwner({
        targetCurrentlyIsOwner: true,
        targetWillRemainOwner: false,
        activeOwnerCount: 1,
      })
    ).toThrow(AuthorizationError);

    expect(() =>
      assertNotRemovingLastOwner({
        targetCurrentlyIsOwner: true,
        targetWillRemainOwner: false,
        activeOwnerCount: 2,
      })
    ).not.toThrow();

    expect(() =>
      assertNotRemovingLastOwner({
        targetCurrentlyIsOwner: false,
        targetWillRemainOwner: false,
        activeOwnerCount: 1,
      })
    ).not.toThrow();
  });
});
