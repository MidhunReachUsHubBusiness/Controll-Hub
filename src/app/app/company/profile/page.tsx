import { redirect } from "next/navigation";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { CompanyProfileForm } from "@/components/company/company-profile-form";

export default async function CompanyProfilePage() {
  const ctx = await requireActiveTenantContext();

  if (!hasPermission(ctx.permissions, PERMISSIONS.TENANT_READ)) {
    redirect("/app/dashboard?error=forbidden");
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Company Profile</h1>
        <p className="text-sm text-muted-foreground">
          Manage your organization&apos;s public identity, contact details, and regional defaults.
        </p>
      </div>
      <CompanyProfileForm
        tenant={ctx.activeTenant}
        canEdit={hasPermission(ctx.permissions, PERMISSIONS.TENANT_UPDATE)}
      />
    </div>
  );
}
