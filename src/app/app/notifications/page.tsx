import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { createClient } from "@/lib/supabase/server";
import { NotificationsClient } from "@/components/automation/automation-clients";

export default async function NotificationsPage() {
  const context = await requireActiveTenantContext();
  const supabase = await createClient();

  const [{ data: notifications }, { data: announcements }] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, title, body, category, is_read, created_at")
      .eq("tenant_id", context.activeTenant.id)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("announcements")
      .select("id, title, body, priority, published_at")
      .eq("tenant_id", context.activeTenant.id)
      .order("published_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Notifications & Announcements</h1>
        <p className="text-sm text-muted-foreground">
          Personal workspace alerts and company-wide announcements.
        </p>
      </div>
      <NotificationsClient
        notifications={notifications ?? []}
        announcements={announcements ?? []}
        canManageAnnouncements={hasPermission(context.permissions, PERMISSIONS.NOTIFICATIONS_MANAGE)}
      />
    </div>
  );
}
