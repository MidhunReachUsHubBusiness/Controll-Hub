import { Suspense } from "react";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { Skeleton } from "@/components/ui/skeleton";

async function TenantShellLoader({ children }: { children: React.ReactNode }) {
  const ctx = await requireActiveTenantContext();
  const roleLabel = ctx.roles.map((r) => r.name).join(", ") || "Member";

  return (
    <WorkspaceShell
      mode="tenant"
      userEmail={ctx.email}
      userName={ctx.profile.full_name}
      isPlatformAdmin={Boolean(ctx.platformAdmin?.is_active)}
      activeTenant={{
        id: ctx.activeTenant.id,
        name: ctx.activeTenant.name,
        slug: ctx.activeTenant.slug,
      }}
      availableTenants={ctx.availableTenants}
      roleLabel={roleLabel}
      permissions={ctx.permissions}
    >
      {children}
    </WorkspaceShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex bg-background">
          <div className="hidden lg:block w-64 border-r border-border bg-card p-4 space-y-3">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
          <div className="flex-1 p-6 space-y-6">
            <Skeleton className="h-10 w-64" />
            <div className="grid gap-4 sm:grid-cols-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          </div>
        </div>
      }
    >
      <TenantShellLoader>{children}</TenantShellLoader>
    </Suspense>
  );
}
