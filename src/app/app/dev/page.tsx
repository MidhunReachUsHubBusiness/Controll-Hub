import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { DevClient } from "@/components/operations/operations-clients";

export default async function DevPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.DEV_VIEW, PERMISSIONS.DEV_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;
  const [{ data: repos }, { data: sprints }, { data: projects }] = await Promise.all([
    supabase.from("dev_repositories").select("*").eq("tenant_id", tenantId).order("name"),
    supabase.from("dev_sprints").select("*, projects:project_id(name)").eq("tenant_id", tenantId).order("start_date", { ascending: false }),
    supabase.from("projects").select("id, name").eq("tenant_id", tenantId).order("name"),
  ]);
  return (
    <DevClient
      repos={repos ?? []}
      sprints={(sprints ?? []).map((s) => ({
        ...s,
        projectName: (s.projects as unknown as { name: string } | null)?.name ?? "Project",
      }))}
      projects={projects ?? []}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.DEV_MANAGE)}
    />
  );
}
