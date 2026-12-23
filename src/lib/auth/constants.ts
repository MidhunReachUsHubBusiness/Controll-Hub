export const ACTIVE_TENANT_COOKIE = "ch_active_tenant";

export const PERMISSIONS = {
  TENANT_READ: "tenant.read",
  TENANT_UPDATE: "tenant.update",
  SETTINGS_MANAGE: "settings.manage",
  USERS_READ: "users.read",
  USERS_INVITE: "users.invite",
  USERS_MANAGE: "users.manage",
  DEPARTMENTS_READ: "departments.read",
  DEPARTMENTS_MANAGE: "departments.manage",
  ROLES_READ: "roles.read",
  ROLES_MANAGE: "roles.manage",
  AUDIT_READ: "audit.read",
  DASHBOARD_VIEW_ORG: "dashboard.view_org",
  DASHBOARD_VIEW_DEPARTMENT: "dashboard.view_department",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const SYSTEM_ROLE_KEYS = {
  COMPANY_OWNER: "company_owner",
  COMPANY_ADMIN: "company_admin",
  DEPARTMENT_MANAGER: "department_manager",
  EMPLOYEE: "employee",
} as const;

export const ROLE_PRIORITY: Record<string, number> = {
  company_owner: 100,
  company_admin: 80,
  department_manager: 60,
  employee: 40,
};

export const INDUSTRIES = [
  "Software & IT",
  "SaaS & Cloud Infrastructure",
  "Cybersecurity",
  "AI & Data Engineering",
  "IT Consulting & Services",
  "FinTech Engineering",
  "DevOps & Managed Services",
  "Digital Product Agency",
] as const;

export const COMPANY_SIZES = [
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1000+",
] as const;

export const COUNTRIES = [
  "United States",
  "United Kingdom",
  "Canada",
  "Germany",
  "India",
  "Singapore",
  "Australia",
  "Netherlands",
  "France",
  "Ireland",
  "Other",
] as const;

export const TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Amsterdam",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
] as const;
