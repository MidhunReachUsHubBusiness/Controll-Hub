import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { AssetsClient } from "@/components/operations/operations-clients";

export default async function AssetsPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.ASSETS_VIEW, PERMISSIONS.ASSETS_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;
  const [{ data: assets }, { data: employees }] = await Promise.all([
    supabase.from("company_assets").select("id, asset_tag, name, category, status, employees:assigned_employee_id(first_name, last_name)").eq("tenant_id", tenantId).order("asset_tag"),
    supabase.from("employees").select("id, first_name, last_name, employee_number").eq("tenant_id", tenantId).eq("status", "active").order("first_name"),
  ]);
  return (
    <AssetsClient
      assets={(assets ?? []).map((a) => {
        const emp = a.employees as unknown as { first_name: string; last_name: string } | null;
        return {
          id: a.id,
          asset_tag: a.asset_tag,
          name: a.name,
          category: a.category,
          status: a.status,
          employeeName: emp ? `${emp.first_name} ${emp.last_name}` : null,
        };
      })}
      employees={(employees ?? []).map((e) => ({ id: e.id, label: `${e.first_name} ${e.last_name} (${e.employee_number})` }))}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.ASSETS_MANAGE)}
    />
  );
}
