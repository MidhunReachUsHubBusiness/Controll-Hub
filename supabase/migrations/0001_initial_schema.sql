-- 0001_initial_schema.sql
-- Phase 1 Multi-Tenant Business Operating System Schema

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Trigger function for updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- 1. User profiles (1:1 with auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  avatar_url text,
  job_title text,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX profiles_email_lower_idx ON public.profiles (lower(email));

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Platform-level administrators (completely isolated from tenant roles and user metadata)
CREATE TABLE public.platform_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'platform_support')),
  is_active boolean NOT NULL DEFAULT true,
  granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER set_platform_admins_updated_at
  BEFORE UPDATE ON public.platform_admins
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Tenants (Companies)
CREATE TABLE public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  legal_name text,
  industry text NOT NULL DEFAULT 'Software & IT',
  business_email text NOT NULL,
  country text NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  website text,
  company_size text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX tenants_status_idx ON public.tenants (status);
CREATE INDEX tenants_created_by_idx ON public.tenants (created_by);

CREATE TRIGGER set_tenants_updated_at
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Tenant Settings (1:1 with tenants)
CREATE TABLE public.tenant_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  default_timezone text NOT NULL DEFAULT 'UTC',
  date_format text NOT NULL DEFAULT 'YYYY-MM-DD' CHECK (date_format IN ('YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY')),
  week_starts_on text NOT NULL DEFAULT 'monday' CHECK (week_starts_on IN ('monday', 'sunday', 'saturday')),
  allow_member_invites boolean NOT NULL DEFAULT false,
  require_mfa_for_admins boolean NOT NULL DEFAULT false,
  audit_retention_days integer NOT NULL DEFAULT 365 CHECK (audit_retention_days >= 30 AND audit_retention_days <= 3650),
  session_timeout_minutes integer NOT NULL DEFAULT 480 CHECK (session_timeout_minutes >= 15 AND session_timeout_minutes <= 10080),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER set_tenant_settings_updated_at
  BEFORE UPDATE ON public.tenant_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Departments (tenant-scoped)
CREATE TABLE public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  code text,
  description text,
  manager_membership_id uuid,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, name)
);

CREATE INDEX departments_tenant_status_idx ON public.departments (tenant_id, status);

CREATE TRIGGER set_departments_updated_at
  BEFORE UPDATE ON public.departments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Tenant Memberships (users <-> tenants)
CREATE TABLE public.tenant_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_id uuid,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  job_title text,
  joined_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  invited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, user_id),
  CONSTRAINT tenant_memberships_department_same_tenant_fkey
    FOREIGN KEY (tenant_id, department_id)
    REFERENCES public.departments(tenant_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX tenant_memberships_user_idx ON public.tenant_memberships (user_id, status);
CREATE INDEX tenant_memberships_tenant_idx ON public.tenant_memberships (tenant_id, status);
CREATE INDEX tenant_memberships_dept_idx ON public.tenant_memberships (tenant_id, department_id);

-- Enforce that a department manager belongs to the exact same tenant
ALTER TABLE public.departments
  ADD CONSTRAINT departments_manager_same_tenant_fkey
  FOREIGN KEY (tenant_id, manager_membership_id)
  REFERENCES public.tenant_memberships(tenant_id, id)
  ON DELETE SET NULL;

CREATE TRIGGER set_tenant_memberships_updated_at
  BEFORE UPDATE ON public.tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Global Permission Catalog (tenant-scoped capabilities only)
CREATE TABLE public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  category text NOT NULL,
  scope text NOT NULL DEFAULT 'tenant' CHECK (scope IN ('tenant')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER set_permissions_updated_at
  BEFORE UPDATE ON public.permissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Roles (tenant-scoped, extensible for custom roles)
CREATE TABLE public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  key text NOT NULL CHECK (key ~ '^[a-z0-9_]+$'),
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  description text,
  is_system boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, key),
  UNIQUE (tenant_id, name)
);

CREATE INDEX roles_tenant_idx ON public.roles (tenant_id, is_active);

CREATE TRIGGER set_roles_updated_at
  BEFORE UPDATE ON public.roles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Role Permissions
CREATE TABLE public.role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  role_id uuid NOT NULL,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (role_id, permission_id),
  CONSTRAINT role_permissions_role_same_tenant_fkey
    FOREIGN KEY (tenant_id, role_id)
    REFERENCES public.roles(tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX role_permissions_tenant_role_idx ON public.role_permissions (tenant_id, role_id);

-- 10. Membership Roles
CREATE TABLE public.membership_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  role_id uuid NOT NULL,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (membership_id, role_id),
  CONSTRAINT membership_roles_membership_same_tenant_fkey
    FOREIGN KEY (tenant_id, membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT membership_roles_role_same_tenant_fkey
    FOREIGN KEY (tenant_id, role_id)
    REFERENCES public.roles(tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX membership_roles_tenant_membership_idx ON public.membership_roles (tenant_id, membership_id);
CREATE INDEX membership_roles_role_idx ON public.membership_roles (role_id);

-- 11. Invitations (tenant-scoped)
CREATE TABLE public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  email text NOT NULL,
  role_id uuid NOT NULL,
  department_id uuid,
  invited_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz NOT NULL DEFAULT (timezone('utc', now()) + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT invitations_role_same_tenant_fkey
    FOREIGN KEY (tenant_id, role_id)
    REFERENCES public.roles(tenant_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT invitations_department_same_tenant_fkey
    FOREIGN KEY (tenant_id, department_id)
    REFERENCES public.departments(tenant_id, id)
    ON DELETE SET NULL
);

CREATE UNIQUE INDEX invitations_pending_unique_idx
  ON public.invitations (tenant_id, lower(email))
  WHERE status = 'pending';

CREATE INDEX invitations_tenant_status_idx ON public.invitations (tenant_id, status);
CREATE INDEX invitations_email_lower_idx ON public.invitations (lower(email));

CREATE TRIGGER set_invitations_updated_at
  BEFORE UPDATE ON public.invitations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 12. Audit Logs (immutable append-only)
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email text,
  scope text NOT NULL DEFAULT 'tenant' CHECK (scope IN ('tenant', 'platform')),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT audit_logs_scope_tenant_check CHECK (
    (scope = 'tenant' AND tenant_id IS NOT NULL) OR
    (scope = 'platform')
  )
);

CREATE INDEX audit_logs_tenant_created_idx ON public.audit_logs (tenant_id, created_at DESC);
CREATE INDEX audit_logs_scope_created_idx ON public.audit_logs (scope, created_at DESC);
CREATE INDEX audit_logs_actor_idx ON public.audit_logs (actor_user_id, created_at DESC);
