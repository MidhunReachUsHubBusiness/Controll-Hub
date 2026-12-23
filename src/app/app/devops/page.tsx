import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { DevOpsClient } from "@/components/operations/operations-clients";

export default async function DevOpsPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.DEVOPS_VIEW, PERMISSIONS.DEVOPS_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;
  const [{ data: deployments }, { data: repos }] = await Promise.all([
    supabase.from("dev_deployments").select("*, dev_repositories:repository_id(name)").eq("tenant_id", tenantId).order("deployed_at", { ascending: false }).limit(30),
    supabase.from("dev_repositories").select("id, name").eq("tenant_id", tenantId).order("name"),
  ]);
  return (
    <DevOpsClient
      deployments={(deployments ?? []).map((d) => ({
        ...d,
        repoName: (d.dev_repositories as unknown as { name: string } | null)?.name ?? "Repo",
      }))}
      repos={repos ?? []}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.DEVOPS_MANAGE)}
    />
  );
}
