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
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.PROJECTS_VIEW,
      PERMISSIONS.PROJECTS_READ,
      PERMISSIONS.PROJECTS_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const { id } = await params;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [
    { data: proj },
    { data: milestones },
    { data: projMembers },
    { data: employees },
    { data: activities },
  ] = await Promise.all([
    supabase
      .from("projects")
      .select("*, crm_customers:customer_id(id, name)")
      .eq("id", id)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    supabase
      .from("project_milestones")
      .select("id, title, due_date, status, employees:owner_employee_id(first_name, last_name)")
      .eq("project_id", id)
      .eq("tenant_id", tenantId)
      .order("due_date"),
    supabase
      .from("project_members")
      .select(
        "id, membership_id, employee_id, project_role, tenant_memberships:membership_id(profiles:user_id(full_name, email))"
      )
      .eq("project_id", id)
      .eq("tenant_id", tenantId),
    supabase
      .from("employees")
      .select("id, membership_id, first_name, last_name, employee_number")
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .order("first_name"),
    supabase
      .from("project_activities")
      .select("id, activity_type, summary, details, created_at")
      .eq("project_id", id)
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  if (!proj) notFound();

  const mappedMembers = (projMembers ?? []).map((pm) => {
    const tm = pm.tenant_memberships as unknown as {
      profiles: { full_name: string | null; email: string } | null;
    } | null;
    return {
      id: pm.id,
      membership_id: pm.membership_id,
      employee_id: pm.employee_id,
      name: tm?.profiles?.full_name || tm?.profiles?.email || "Member",
      project_role: pm.project_role,
    };
  });

  const existingMemIds = new Set(mappedMembers.map((m) => m.membership_id));
  const availableEmployees = (employees ?? [])
    .filter((e) => e.membership_id && !existingMemIds.has(e.membership_id))
    .map((e) => ({
      id: e.id,
      membershipId: e.membership_id as string,
      label: `${e.first_name} ${e.last_name} (${e.employee_number})`,
    }));

  const managerEmp = proj.manager_employee_id
    ? (employees ?? []).find((e) => e.id === proj.manager_employee_id)
    : undefined;

  return (
    <ProjectDetailClient
      project={proj as unknown as Project}
      customer={(proj.crm_customers as unknown as { id: string; name: string } | null) ?? null}
      managerName={managerEmp ? `${managerEmp.first_name} ${managerEmp.last_name}` : null}
      milestones={(milestones ?? []).map((m) => {
        const owner = m.employees as unknown as { first_name: string; last_name: string } | null;
        return {
          id: m.id,
          title: m.title,
          due_date: m.due_date,
          status: m.status as "pending" | "in_progress" | "completed",
          ownerName: owner ? `${owner.first_name} ${owner.last_name}` : null,
        };
      })}
      projectMembers={mappedMembers}
      availableEmployees={availableEmployees}
      activities={activities ?? []}
      canUpdate={hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_UPDATE, PERMISSIONS.PROJECTS_MANAGE])}
      canManageMembers={hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_MANAGE_MEMBERS, PERMISSIONS.PROJECTS_MANAGE])}
      canManageMilestones={hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_MANAGE_MILESTONES, PERMISSIONS.PROJECTS_MANAGE])}
      canViewCrmCustomer={hasPermission(ctx.permissions, [PERMISSIONS.CRM_CUSTOMERS_VIEW, PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE])}
      canViewEmployees={hasPermission(ctx.permissions, [PERMISSIONS.EMPLOYEES_VIEW, PERMISSIONS.EMPLOYEES_READ, PERMISSIONS.EMPLOYEES_MANAGE])}
    />
  );
}
