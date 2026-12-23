import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Building2, Layers, Lock, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAuthSession } from "@/lib/auth/context";

async function HeaderAuthActions() {
  let isAuthenticated = false;
  try {
    const session = await getAuthSession();
    isAuthenticated = Boolean(session);
  } catch {
    isAuthenticated = false;
  }

  if (isAuthenticated) {
    return (
      <Button asChild>
        <Link href="/app/dashboard">
          Open Workspace <ArrowRight className="h-4 w-4" />
        </Link>
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <Button variant="ghost" asChild>
        <Link href="/auth/sign-in">Sign in</Link>
      </Button>
      <Button asChild>
        <Link href="/auth/sign-up">
          Get Started <ArrowRight className="h-4 w-4" />
        </Link>
      </Button>
    </div>
  );
}

export default function HomePage() {
  const pillars = [
    {
      icon: Building2,
      title: "Multi-Tenant Isolation",
      description:
        "Strict PostgreSQL Row Level Security and server-validated workspace switching keep every company's data completely isolated.",
    },
    {
      icon: ShieldCheck,
      title: "Granular RBAC",
      description:
        "Pre-built system roles for Company Owners, Admins, Department Managers, and Employees with extensible permission matrices.",
    },
    {
      icon: Users,
      title: "Organization & Departments",
      description:
        "Structure engineering, product, QA, and operations teams with verified same-tenant managers and controlled invitations.",
    },
    {
      icon: Lock,
      title: "Immutable Audit Trail",
      description:
        "Append-only security and administrative logging across tenant and platform boundaries with zero secret leakage.",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold text-foreground">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Layers className="h-4 w-4" />
            </div>
            <span className="text-base tracking-tight">ControlHub</span>
          </Link>

          <Suspense
            fallback={
              <div className="flex items-center gap-3">
                <Button variant="ghost" asChild>
                  <Link href="/auth/sign-in">Sign in</Link>
                </Button>
                <Button asChild>
                  <Link href="/auth/sign-up">Get Started</Link>
                </Button>
              </div>
            }
          >
            <HeaderAuthActions />
          </Suspense>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Phase 1 Foundation · Enterprise SaaS Architecture
            </div>
            <h1 className="mt-6 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
              The Business Operating System for IT &amp; Software Companies
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
              Centralize your company structure, departments, team access, role-based permissions,
              and security audit trails in one isolated multi-tenant workspace.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button size="lg" asChild>
                <Link href="/auth/sign-up">
                  Create Company Workspace <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/auth/sign-in">Sign in to Workspace</Link>
              </Button>
            </div>
          </div>

          <div className="mt-20 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {pillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-xl border border-border bg-card p-6 shadow-xs"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 text-sm font-semibold text-foreground">{pillar.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <span>ControlHub · Multi-Tenant Business Operating System</span>
          <span>Powered by Next.js App Router &amp; Supabase PostgreSQL RLS</span>
        </div>
      </footer>
    </div>
  );
}
