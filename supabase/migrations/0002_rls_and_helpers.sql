-- 0002_rls_and_helpers.sql
-- Security-definer helper functions and Row Level Security policies

-- 1. Security helper functions (SECURITY DEFINER with locked search_path)

CREATE OR REPLACE FUNCTION public.is_platform_admin(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_admins pa
    WHERE pa.user_id = p_user_id
      AND pa.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_member(
  p_tenant_id uuid,
  p_user_id uuid DEFAULT auth.uid()
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_memberships tm
    JOIN public.tenants t ON t.id = tm.tenant_id
    WHERE tm.tenant_id = p_tenant_id
      AND tm.user_id = p_user_id
      AND tm.status = 'active'
      AND t.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_tenant_permission(
  p_tenant_id uuid,
  p_permission_key text,
  p_user_id uuid DEFAULT auth.uid()
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_memberships tm
    JOIN public.tenants t ON t.id = tm.tenant_id
    JOIN public.membership_roles mr ON mr.membership_id = tm.id AND mr.tenant_id = tm.tenant_id
    JOIN public.roles r ON r.id = mr.role_id AND r.tenant_id = tm.tenant_id
    JOIN public.role_permissions rp ON rp.role_id = r.id AND rp.tenant_id = tm.tenant_id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE tm.tenant_id = p_tenant_id
      AND tm.user_id = p_user_id
      AND tm.status = 'active'
      AND t.status = 'active'
      AND r.is_active = true
      AND p.key = p_permission_key
  );
$$;

CREATE OR REPLACE FUNCTION public.share_active_tenant(
  p_other_user_id uuid,
  p_user_id uuid DEFAULT auth.uid()
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_memberships tm1
    JOIN public.tenant_memberships tm2 ON tm1.tenant_id = tm2.tenant_id
    WHERE tm1.user_id = p_user_id
      AND tm2.user_id = p_other_user_id
      AND tm1.status = 'active'
  );
$$;

-- 2. Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 3. Profiles policies
CREATE POLICY profiles_select_policy
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.share_active_tenant(id)
    OR public.is_platform_admin()
  );

CREATE POLICY profiles_update_own_policy
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 4. Platform admins policies (read-only for platform admins, no client writes)
CREATE POLICY platform_admins_select_policy
  ON public.platform_admins FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_platform_admin()
  );

-- 5. Tenants policies
CREATE POLICY tenants_select_policy
  ON public.tenants FOR SELECT
  TO authenticated
  USING (
    public.is_tenant_member(id)
    OR public.is_platform_admin()
  );

CREATE POLICY tenants_update_policy
  ON public.tenants FOR UPDATE
  TO authenticated
  USING (public.has_tenant_permission(id, 'tenant.update'))
  WITH CHECK (public.has_tenant_permission(id, 'tenant.update'));

-- 6. Tenant settings policies
CREATE POLICY tenant_settings_select_policy
  ON public.tenant_settings FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

CREATE POLICY tenant_settings_update_policy
  ON public.tenant_settings FOR UPDATE
  TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'settings.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'settings.manage'));

-- 7. Departments policies
CREATE POLICY departments_select_policy
  ON public.departments FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

CREATE POLICY departments_insert_policy
  ON public.departments FOR INSERT
  TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'departments.manage'));

CREATE POLICY departments_update_policy
  ON public.departments FOR UPDATE
  TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'departments.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'departments.manage'));

-- 8. Tenant memberships policies
CREATE POLICY tenant_memberships_select_policy
  ON public.tenant_memberships FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_tenant_member(tenant_id)
  );

CREATE POLICY tenant_memberships_insert_policy
  ON public.tenant_memberships FOR INSERT
  TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'users.manage'));

CREATE POLICY tenant_memberships_update_policy
  ON public.tenant_memberships FOR UPDATE
  TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'users.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'users.manage'));

-- 9. Permissions catalog policies (read-only for authenticated users)
CREATE POLICY permissions_select_policy
  ON public.permissions FOR SELECT
  TO authenticated
  USING (true);

-- 10. Roles policies
CREATE POLICY roles_select_policy
  ON public.roles FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

CREATE POLICY roles_insert_policy
  ON public.roles FOR INSERT
  TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'roles.manage'));

CREATE POLICY roles_update_policy
  ON public.roles FOR UPDATE
  TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'roles.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'roles.manage'));

CREATE POLICY roles_delete_policy
  ON public.roles FOR DELETE
  TO authenticated
  USING (
    is_system = false
    AND public.has_tenant_permission(tenant_id, 'roles.manage')
  );

-- 11. Role permissions policies
CREATE POLICY role_permissions_select_policy
  ON public.role_permissions FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

CREATE POLICY role_permissions_insert_policy
  ON public.role_permissions FOR INSERT
  TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'roles.manage'));

CREATE POLICY role_permissions_delete_policy
  ON public.role_permissions FOR DELETE
  TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'roles.manage'));

-- 12. Membership roles policies
CREATE POLICY membership_roles_select_policy
  ON public.membership_roles FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

CREATE POLICY membership_roles_insert_policy
  ON public.membership_roles FOR INSERT
  TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'users.manage'));

CREATE POLICY membership_roles_delete_policy
  ON public.membership_roles FOR DELETE
  TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'users.manage'));

-- 13. Invitations policies
CREATE POLICY invitations_select_policy
  ON public.invitations FOR SELECT
  TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'users.read')
    OR public.has_tenant_permission(tenant_id, 'users.invite')
    OR public.has_tenant_permission(tenant_id, 'users.manage')
  );

CREATE POLICY invitations_insert_policy
  ON public.invitations FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'users.invite')
    OR public.has_tenant_permission(tenant_id, 'users.manage')
  );

CREATE POLICY invitations_update_policy
  ON public.invitations FOR UPDATE
  TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'users.invite')
    OR public.has_tenant_permission(tenant_id, 'users.manage')
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'users.invite')
    OR public.has_tenant_permission(tenant_id, 'users.manage')
  );

-- 14. Audit logs policies (append-only, immutable)
CREATE POLICY audit_logs_select_policy
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (
    (scope = 'tenant' AND tenant_id IS NOT NULL AND public.has_tenant_permission(tenant_id, 'audit.read'))
    OR (scope = 'platform' AND public.is_platform_admin())
  );

CREATE POLICY audit_logs_insert_policy
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_user_id = auth.uid()
    AND (
      (scope = 'tenant' AND tenant_id IS NOT NULL AND public.is_tenant_member(tenant_id))
      OR (scope = 'platform' AND public.is_platform_admin())
    )
  );

REVOKE UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;
