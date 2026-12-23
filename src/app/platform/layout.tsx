import { Suspense } from "react";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { Skeleton } from "@/components/ui/skeleton";

async function PlatformShellLoader({ children }: { children: React.ReactNode }) {
  const session = await requirePlatformAdmin();

  return (
    <WorkspaceShell
      mode="platform"
      userEmail={session.email}
      userName={session.profile.full_name}
      isPlatformAdmin={true}
      roleLabel={
        session.platformAdmin.role === "super_admin" ? "Super Admin" : "Platform Support"
      }
    >
      {children}
    </WorkspaceShell>
  );
}

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex bg-background p-8">
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <PlatformShellLoader>{children}</PlatformShellLoader>
    </Suspense>
  );
}
