import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { createClient } from "@/lib/supabase/server";
import { AiAssistantClient } from "@/components/intelligence/intelligence-clients";

export default async function AssistantPage() {
  const context = await requireTenantPermission([PERMISSIONS.AI_USE, PERMISSIONS.TENANT_READ]);
  const supabase = await createClient();

  const { data: latestConv } = await supabase
    .from("ai_conversations")
    .select("id")
    .eq("tenant_id", context.activeTenant.id)
    .eq("user_id", context.userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: messages } = latestConv
    ? await supabase
        .from("ai_messages")
        .select("id, role, content, created_at")
        .eq("tenant_id", context.activeTenant.id)
        .eq("conversation_id", latestConv.id)
        .order("created_at", { ascending: true })
    : { data: [] };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">AI Business Assistant</h1>
        <p className="text-sm text-muted-foreground">
          Ask questions grounded in your authorized company data.
        </p>
      </div>
      <AiAssistantClient
        initialConversationId={latestConv?.id ?? null}
        initialMessages={messages ?? []}
      />
    </div>
  );
}
