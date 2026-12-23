import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { ContactsClient, type ContactItem } from "@/components/crm/contacts-client";

export default async function CrmContactsPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: contactRows }, { data: customers }] = await Promise.all([
    supabase
      .from("crm_contacts")
      .select("id, first_name, last_name, email, phone, job_title, is_primary, crm_customers:customer_id(name)")
      .eq("tenant_id", tenantId)
      .order("first_name"),
    supabase.from("crm_customers").select("id, name").eq("tenant_id", tenantId).order("name"),
  ]);

  const contacts: ContactItem[] = (contactRows ?? []).map((c) => ({
    id: c.id,
    firstName: c.first_name,
    lastName: c.last_name,
    email: c.email,
    phone: c.phone,
    jobTitle: c.job_title,
    isPrimary: c.is_primary,
    customerName: (c.crm_customers as unknown as { name: string } | null)?.name ?? "—",
  }));

  return (
    <ContactsClient
      contacts={contacts}
      customers={customers ?? []}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.CRM_MANAGE)}
    />
  );
}
