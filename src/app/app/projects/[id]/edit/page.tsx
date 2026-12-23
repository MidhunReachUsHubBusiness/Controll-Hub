import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { Project } from "@/types/phase2";
import { ProjectForm } from "@/components/projects/project-form";

export default async function EditProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_UPDATE, PERMISSIONS.PROJECTS_MANAGE])) {
    redirect("/app/projects?error=forbidden");
  }

  const { id } = await params;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: project }, { data: customers }, { data: employees }] = await Promise.all([
    supabase.from("projects").select("*").eq("id", id).eq("tenant_id", tenantId).maybeSingle(),
    supabase.from("crm_customers").select("id, name").eq("tenant_id", tenantId).order("name"),
    supabase
      .from("employees")
      .select("id, first_name, last_name, employee_number")
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .order("first_name"),
  ]);

  if (!project) notFound();

  return (
    <ProjectForm
      mode="edit"
      project={project as Project}
      customers={customers ?? []}
      employees={(employees ?? []).map((e) => ({
        id: e.id,
        label: `${e.first_name} ${e.last_name} (${e.employee_number})`,
      }))}
    />
  );
}
