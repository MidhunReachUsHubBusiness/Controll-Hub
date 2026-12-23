"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { updateTenantSettingsAction } from "@/actions/tenant";
import { tenantSettingsSchema, type TenantSettingsInput } from "@/lib/validations/settings";
import { TIMEZONES } from "@/lib/auth/constants";
import type { TenantSettings } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function CompanySettingsForm({ settings }: { settings: TenantSettings }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TenantSettingsInput>({
    resolver: zodResolver(tenantSettingsSchema),
    defaultValues: {
      defaultTimezone: settings.default_timezone,
      dateFormat: settings.date_format,
      weekStartsOn: settings.week_starts_on,
      allowMemberInvites: settings.allow_member_invites,
      requireMfaForAdmins: settings.require_mfa_for_admins,
      auditRetentionDays: settings.audit_retention_days,
      sessionTimeoutMinutes: settings.session_timeout_minutes,
    },
  });

  const allowMemberInvites = watch("allowMemberInvites");
  const requireMfaForAdmins = watch("requireMfaForAdmins");

  async function onSubmit(values: TenantSettingsInput) {
    const res = await updateTenantSettingsAction(values);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update settings");
      return;
    }
    toast.success("Company settings saved");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Regional &amp; Formatting</CardTitle>
          <CardDescription>Default time and calendar preferences for this workspace.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="defaultTimezone">Default timezone</Label>
            <Select id="defaultTimezone" {...register("defaultTimezone")}>
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="dateFormat">Date format</Label>
            <Select id="dateFormat" {...register("dateFormat")}>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="weekStartsOn">Week starts on</Label>
            <Select id="weekStartsOn" {...register("weekStartsOn")}>
              <option value="monday">Monday</option>
              <option value="sunday">Sunday</option>
              <option value="saturday">Saturday</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Security &amp; Governance</CardTitle>
          <CardDescription>
            Control invitation policies, session lifetimes, and audit retention.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
            <div>
              <div className="text-sm font-medium text-foreground">Allow member invitations</div>
              <p className="text-xs text-muted-foreground">
                Allow roles with invite permission to onboard colleagues without owner approval.
              </p>
            </div>
            <Switch
              checked={allowMemberInvites}
              onCheckedChange={(checked) => setValue("allowMemberInvites", checked)}
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
            <div>
              <div className="text-sm font-medium text-foreground">
                Require MFA for administrators
              </div>
              <p className="text-xs text-muted-foreground">
                Policy flag indicating multi-factor authentication is expected for admin roles.
              </p>
            </div>
            <Switch
              checked={requireMfaForAdmins}
              onCheckedChange={(checked) => setValue("requireMfaForAdmins", checked)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="auditRetentionDays">Audit log retention (days)</Label>
              <Input
                id="auditRetentionDays"
                type="number"
                min={30}
                max={3650}
                {...register("auditRetentionDays", { valueAsNumber: true })}
              />
              {errors.auditRetentionDays ? (
                <p className="text-xs text-destructive">{errors.auditRetentionDays.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sessionTimeoutMinutes">Session timeout (minutes)</Label>
              <Input
                id="sessionTimeoutMinutes"
                type="number"
                min={15}
                max={10080}
                {...register("sessionTimeoutMinutes", { valueAsNumber: true })}
              />
              {errors.sessionTimeoutMinutes ? (
                <p className="text-xs text-destructive">{errors.sessionTimeoutMinutes.message}</p>
              ) : null}
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex justify-end border-t border-border pt-6">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Settings
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
