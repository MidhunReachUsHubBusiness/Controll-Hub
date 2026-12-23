import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { HolidaysClient, type HolidayItem } from "@/components/attendance/holidays-client";

export default async function HolidaysPage() {
  const ctx = await requireActiveTenantContext();
  const supabase = await createClient();
  const { data } = await supabase
    .from("company_holidays")
    .select("*")
    .eq("tenant_id", ctx.activeTenant.id)
    .order("holiday_date");

  return (
    <HolidaysClient
      holidays={(data ?? []) as HolidayItem[]}
      canManage={hasPermission(ctx.permissions, [
        PERMISSIONS.ATTENDANCE_MANAGE,
        PERMISSIONS.SETTINGS_MANAGE,
      ])}
    />
  );
}
