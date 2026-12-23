import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { CrmCustomer } from "@/types/phase2";
import { CustomersClient } from "@/components/crm/customers-client";

export default async function CrmCustomersPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const { data: customers } = await supabase
    .from("crm_customers")
    .select("*")
    .eq("tenant_id", ctx.activeTenant.id)
    .order("name");

  return (
    <CustomersClient
      customers={(customers ?? []) as CrmCustomer[]}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.CRM_MANAGE)}
    />
  );
}
