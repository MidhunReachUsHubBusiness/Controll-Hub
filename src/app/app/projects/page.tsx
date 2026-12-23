import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { ProjectsClient, type ProjectListItem } from "@/components/projects/projects-client";

export default async function ProjectsPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_READ, PERMISSIONS.PROJECTS_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: projectRows }, { data: customers }, { data: memberRows }] = await Promise.all([
    supabase
      .from("projects")
      .select("*, crm_customers:customer_id(name)")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false }),
    supabase.from("crm_customers").select("id, name").eq("tenant_id", tenantId).order("name"),
    supabase
      .from("tenant_memberships")
      .select("id, profiles:user_id(full_name, email)")
      .eq("tenant_id", tenantId)
      .eq("status", "active"),
  ]);

  const projects: ProjectListItem[] = (projectRows ?? []).map((p) => ({
    ...(p as unknown as ProjectListItem),
    customerName: (p.crm_customers as unknown as { name: string } | null)?.name ?? null,
  }));

  const members = (memberRows ?? []).map((m) => {
    const p = m.profiles as unknown as { full_name: string | null; email: string } | null;
    return { id: m.id, label: p?.full_name || p?.email || m.id };
  });

  return (
    <ProjectsClient
      projects={projects}
      customers={customers ?? []}
      members={members}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.PROJECTS_MANAGE)}
    />
  );
}
