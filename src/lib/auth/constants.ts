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
  // Phase 2 & 2.1 Employees
  EMPLOYEES_READ: "employees.read",
  EMPLOYEES_MANAGE: "employees.manage",
  EMPLOYEES_VIEW_SELF: "employees.view_self",
  EMPLOYEES_EDIT_SELF: "employees.edit_self",
  EMPLOYEES_VIEW: "employees.view",
  EMPLOYEES_CREATE: "employees.create",
  EMPLOYEES_UPDATE: "employees.update",
  EMPLOYEES_DEACTIVATE: "employees.deactivate",
  EMPLOYEES_VIEW_SENSITIVE: "employees.view_sensitive",
  EMPLOYEES_MANAGE_DEPARTMENT: "employees.manage_department",
  EMPLOYEES_MANAGE_REPORTING: "employees.manage_reporting",
  EMPLOYEES_INVITE: "employees.invite",
  EMPLOYEES_UPDATE_OWN_PROFILE: "employees.update_own_profile",
  CRM_READ: "crm.read",
  CRM_MANAGE: "crm.manage",
  CRM_LEADS_ASSIGN: "crm.leads_assign",
  PROJECTS_READ: "projects.read",
  PROJECTS_MANAGE: "projects.manage",
  TASKS_READ: "tasks.read",
  TASKS_MANAGE: "tasks.manage",
  TASKS_VIEW_SELF: "tasks.view_self",
  ATTENDANCE_READ: "attendance.read",
  ATTENDANCE_MANAGE: "attendance.manage",
  ATTENDANCE_SELF: "attendance.self",
  TIMESHEETS_READ: "timesheets.read",
  TIMESHEETS_MANAGE: "timesheets.manage",
  TIMESHEETS_SELF: "timesheets.self",
  LEAVE_READ: "leave.read",
  LEAVE_APPROVE: "leave.approve",
  LEAVE_SELF: "leave.self",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const SYSTEM_ROLE_KEYS = {
  COMPANY_OWNER: "company_owner",
  COMPANY_ADMIN: "company_admin",
  HR_MANAGER: "hr_manager",
  PROJECT_MANAGER: "project_manager",
  SALES_MANAGER: "sales_manager",
  DEPARTMENT_MANAGER: "department_manager",
  EMPLOYEE: "employee",
} as const;

export const ROLE_PRIORITY: Record<string, number> = {
  company_owner: 100,
  company_admin: 80,
  hr_manager: 70,
  project_manager: 70,
  sales_manager: 70,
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
