import { Building2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export default async function PlatformCompaniesPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();

  const { data: companies } = await supabase
    .from("tenants")
    .select("id, name, slug, industry, country, status, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Platform Companies
        </h1>
        <p className="text-sm text-muted-foreground">
          Directory of tenant organizations registered on the platform.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Companies ({companies?.length ?? 0})</CardTitle>
          <CardDescription>Tenant metadata only — private records remain isolated.</CardDescription>
        </CardHeader>
        <CardContent>
          {!companies || companies.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No companies found"
              description="Registered companies will appear in this directory."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Company</th>
                    <th className="pb-3 pr-4">Slug</th>
                    <th className="pb-3 pr-4">Industry</th>
                    <th className="pb-3 pr-4">Country</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {companies.map((company) => (
                    <tr key={company.id}>
                      <td className="py-3 pr-4 font-medium text-foreground">{company.name}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted-foreground">
                        {company.slug}
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground">{company.industry}</td>
                      <td className="py-3 pr-4 text-muted-foreground">{company.country}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={company.status === "active" ? "success" : "secondary"}>
                          {company.status}
                        </Badge>
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {formatDate(company.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
