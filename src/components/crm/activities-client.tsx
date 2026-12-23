"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Activity, CalendarClock, CheckCircle2 } from "lucide-react";
import { completeCrmFollowupAction } from "@/actions/crm";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export interface FollowupItem {
  id: string;
  entity_type: string;
  title: string;
  due_at: string;
  status: string;
}

export interface ActivityItem {
  id: string;
  entity_type: string;
  activity_type: string;
  summary: string;
  details: string | null;
  created_at: string;
}

export function ActivitiesClient({
  followups,
  activities,
  canManage,
}: {
  followups: FollowupItem[];
  activities: ActivityItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [completingId, setCompletingId] = useState<string | null>(null);

  async function handleComplete(id: string) {
    setCompletingId(id);
    const res = await completeCrmFollowupAction(id, "Completed");
    setCompletingId(null);
    if (!res.success) {
      toast.error(res.error ?? "Failed to complete follow-up");
      return;
    }
    toast.success("Follow-up completed");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          CRM Activities &amp; Follow-ups
        </h1>
        <p className="text-sm text-muted-foreground">
          Upcoming follow-up reminders and logged calls, meetings, notes, and status changes.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" />
              Follow-ups ({followups.length})
            </CardTitle>
            <CardDescription>Scheduled follow-up tasks across leads and deals.</CardDescription>
          </CardHeader>
          <CardContent>
            {followups.length === 0 ? (
              <EmptyState icon={CalendarClock} title="No follow-ups scheduled" description="Schedule follow-ups from any lead or opportunity profile." />
            ) : (
              <div className="divide-y divide-border text-sm">
                {followups.map((f) => (
                  <div key={f.id} className="flex items-center justify-between py-2.5 gap-3">
                    <div>
                      <div className="font-medium">{f.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {f.entity_type} · Due {formatDate(f.due_at, true)}
                      </div>
                    </div>
                    {f.status === "pending" && canManage ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={completingId === f.id}
                        onClick={() => handleComplete(f.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Done
                      </Button>
                    ) : (
                      <Badge variant={f.status === "completed" ? "success" : "secondary"}>
                        {f.status}
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              Activity Log ({activities.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activities.length === 0 ? (
              <EmptyState icon={Activity} title="No activities yet" description="CRM calls, notes, and stage transitions will appear here." />
            ) : (
              <div className="divide-y divide-border text-sm">
                {activities.map((a) => (
                  <div key={a.id} className="py-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[11px]">{a.activity_type}</Badge>
                        <span className="font-medium">{a.summary}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">{formatDate(a.created_at, true)}</span>
                    </div>
                    {a.details ? <p className="mt-1 text-xs text-muted-foreground">{a.details}</p> : null}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
