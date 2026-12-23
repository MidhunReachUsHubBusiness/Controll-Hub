import Link from "next/link";
import { Activity, Building2, ShieldAlert, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export default async function PlatformDashboardPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();

  const [
    { count: totalCompanies },
    { count: activeCompanies },
    { count: totalUsers },
    { count: platformAdminsCount },
    { data: recentCompanies },
  ] = await Promise.all([
    supabase.from("tenants").select("id", { count: "exact", head: true }),
    supabase
      .from("tenants")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase
      .from("platform_admins")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("tenants")
      .select("id, name, slug, industry, status, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const stats = [
    { label: "Total Companies", value: totalCompanies ?? 0, icon: Building2, href: "/platform/companies" },
    { label: "Active Companies", value: activeCompanies ?? 0, icon: Building2, href: "/platform/companies" },
    { label: "Registered Users", value: totalUsers ?? 0, icon: Users, href: "/platform/users" },
    { label: "Platform Admins", value: platformAdminsCount ?? 0, icon: ShieldAlert, href: "/platform/users" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Platform Super Admin Console
        </h1>
        <p className="text-sm text-muted-foreground">
          Platform-wide tenant and user statistics. Private tenant business data remains isolated.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link key={stat.label} href={stat.href}>
              <Card className="transition-colors hover:border-primary/40">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {stat.label}
                  </CardTitle>
                  <Icon className="h-4 w-4 text-primary" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{stat.value}</div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recently Registered Companies</CardTitle>
          <CardDescription>
            Metadata overview of organizations onboarded to ControlHub.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!recentCompanies || recentCompanies.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No companies registered yet"
              description="Newly onboarded tenant workspaces will appear here."
            />
          ) : (
            <div className="divide-y divide-border">
              {recentCompanies.map((c) => (
                <div key={c.id} className="flex items-center justify-between py-3">
                  <div>
                    <div className="font-medium text-sm text-foreground">{c.name}</div>
                    <div className="text-xs text-muted-foreground">
                      /{c.slug} · {c.industry}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={c.status === "active" ? "success" : "secondary"}>
                      {c.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(c.created_at)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
