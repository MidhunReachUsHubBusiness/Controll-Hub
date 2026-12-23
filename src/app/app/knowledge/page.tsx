import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { KnowledgeClient } from "@/components/operations/operations-clients";

export default async function KnowledgePage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.KNOWLEDGE_VIEW, PERMISSIONS.KNOWLEDGE_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("knowledge_articles")
    .select("*")
    .eq("tenant_id", ctx.activeTenant.id)
    .order("created_at", { ascending: false });
  return (
    <KnowledgeClient
      articles={data ?? []}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.KNOWLEDGE_MANAGE)}
    />
  );
}
