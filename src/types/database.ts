export type TenantStatus = "active" | "suspended" | "archived";
export type MembershipStatus = "active" | "inactive" | "suspended";
export type DepartmentStatus = "active" | "inactive";
export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";
export type PlatformRole = "super_admin" | "platform_support";
export type AuditScope = "tenant" | "platform";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  job_title: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlatformAdmin {
  id: string;
  user_id: string;
  role: PlatformRole;
  is_active: boolean;
  granted_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  legal_name: string | null;
  industry: string;
  business_email: string;
  country: string;
  timezone: string;
  website: string | null;
  company_size: string | null;
  status: TenantStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantSettings {
  id: string;
  tenant_id: string;
  default_timezone: string;
  date_format: "YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY";
  week_starts_on: "monday" | "sunday" | "saturday";
  allow_member_invites: boolean;
  require_mfa_for_admins: boolean;
  audit_retention_days: number;
  session_timeout_minutes: number;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: string;
  tenant_id: string;
  name: string;
  code: string | null;
  description: string | null;
  manager_membership_id: string | null;
  status: DepartmentStatus;
  created_at: string;
  updated_at: string;
}

export interface TenantMembership {
  id: string;
  tenant_id: string;
  user_id: string;
  department_id: string | null;
  status: MembershipStatus;
  job_title: string | null;
  joined_at: string;
  invited_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Permission {
  id: string;
  key: string;
  name: string;
  description: string | null;
  category: string;
  scope: "tenant";
}

export interface Role {
  id: string;
  tenant_id: string;
  key: string;
  name: string;
  description: string | null;
  is_system: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Invitation {
  id: string;
  tenant_id: string;
  email: string;
  role_id: string;
  department_id: string | null;
  invited_by: string;
  status: InvitationStatus;
  expires_at: string;
  accepted_at: string | null;
  accepted_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  tenant_id: string | null;
  actor_user_id: string | null;
  actor_email: string | null;
  scope: AuditScope;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}
