import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { ProjectForm } from "@/components/projects/project-form";

export default async function NewProjectPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_CREATE, PERMISSIONS.PROJECTS_MANAGE])) {
    redirect("/app/projects?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ count }, { data: customers }, { data: employees }] = await Promise.all([
    supabase.from("projects").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
    supabase.from("crm_customers").select("id, name").eq("tenant_id", tenantId).order("name"),
    supabase
      .from("employees")
      .select("id, first_name, last_name, employee_number")
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .order("first_name"),
  ]);

  const suggestedNumber = `PRJ-${((count ?? 0) + 1).toString().padStart(3, "0")}`;

  return (
    <ProjectForm
      mode="create"
      suggestedNumber={suggestedNumber}
      customers={customers ?? []}
      employees={(employees ?? []).map((e) => ({
        id: e.id,
        label: `${e.first_name} ${e.last_name} (${e.employee_number})`,
      }))}
    />
  );
}
