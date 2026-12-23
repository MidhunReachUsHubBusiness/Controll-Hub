import { Suspense } from "react";
import Link from "next/link";
import { Layers } from "lucide-react";
import { getActiveTenantContext, requireAuthSession } from "@/lib/auth/context";
import { CompanyOnboardingForm } from "@/components/onboarding/company-onboarding-form";
import { Skeleton } from "@/components/ui/skeleton";

async function OnboardingContent() {
  const session = await requireAuthSession();
  const existingTenantContext = await getActiveTenantContext();

  return (
    <div className="w-full max-w-2xl space-y-4">
      {existingTenantContext ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <div>
            <p className="font-medium text-foreground">
              Active workspace: {existingTenantContext.activeTenant.name}
            </p>
            <p className="text-xs text-muted-foreground">
              You already belong to this workspace. Open your dashboard or create an additional company below.
            </p>
          </div>
          <Link
            href="/app/dashboard"
            prefetch={false}
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            Open Dashboard
          </Link>
        </div>
      ) : null}
      <CompanyOnboardingForm defaultEmail={session.email} />
    </div>
  );
}

export default function CompanyOnboardingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold text-foreground">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Layers className="h-4 w-4" />
            </div>
            <span>ControlHub</span>
          </Link>
          <Link
            href="/app/dashboard"
            prefetch={false}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            Back to Workspace
          </Link>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Suspense fallback={<Skeleton className="h-[520px] w-full max-w-2xl rounded-xl" />}>
          <OnboardingContent />
        </Suspense>
      </main>
    </div>
  );
}
