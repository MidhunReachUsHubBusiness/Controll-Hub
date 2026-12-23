import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { Project } from "@/types/phase2";
import { ProjectDetailClient } from "@/components/projects/project-detail-client";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_READ, PERMISSIONS.PROJECTS_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }

  const { id } = await params;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: proj }, { data: milestones }, { data: projMembers }, { data: allMembers }] =
    await Promise.all([
      supabase
        .from("projects")
        .select("*, crm_customers:customer_id(name)")
        .eq("id", id)
        .eq("tenant_id", tenantId)
        .maybeSingle(),
      supabase
        .from("project_milestones")
        .select("id, title, due_date, status")
        .eq("project_id", id)
        .eq("tenant_id", tenantId)
        .order("due_date"),
      supabase
        .from("project_members")
        .select("id, membership_id, project_role, tenant_memberships:membership_id(profiles:user_id(full_name, email))")
        .eq("project_id", id)
        .eq("tenant_id", tenantId),
      supabase
        .from("tenant_memberships")
        .select("id, profiles:user_id(full_name, email)")
        .eq("tenant_id", tenantId)
        .eq("status", "active"),
    ]);

  if (!proj) {
    notFound();
  }

  const mappedMembers = (projMembers ?? []).map((pm) => {
    const tm = pm.tenant_memberships as unknown as {
      profiles: { full_name: string | null; email: string } | null;
    } | null;
    return {
      id: pm.id,
      membership_id: pm.membership_id,
      name: tm?.profiles?.full_name || tm?.profiles?.email || "Member",
      project_role: pm.project_role,
    };
  });

  const existingMemberIds = new Set(mappedMembers.map((m) => m.membership_id));
  const availableMembers = (allMembers ?? [])
    .filter((m) => !existingMemberIds.has(m.id))
    .map((m) => {
      const p = m.profiles as unknown as { full_name: string | null; email: string } | null;
      return { id: m.id, label: p?.full_name || p?.email || m.id };
    });

  return (
    <ProjectDetailClient
      project={proj as unknown as Project}
      customerName={(proj.crm_customers as unknown as { name: string } | null)?.name ?? null}
      milestones={milestones ?? []}
      projectMembers={mappedMembers}
      availableMembers={availableMembers}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.PROJECTS_MANAGE)}
    />
  );
}
