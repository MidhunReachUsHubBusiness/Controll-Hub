"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCircle2, Play, Plug, Plus, Power, Unplug, Workflow } from "lucide-react";
import { toast } from "sonner";
import {
  configureIntegrationAction,
  createAnnouncementAction,
  createWorkflowAction,
  disconnectIntegrationAction,
  markNotificationReadAction,
  runWorkflowTestAction,
  toggleWorkflowAction,
} from "@/actions/automation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ProviderRow {
  key: string;
  name: string;
  category: string;
  description: string;
  auth_type: string;
}

interface TenantIntegrationRow {
  id: string;
  provider_key: string;
  status: string;
  display_label: string | null;
  config_metadata: Record<string, unknown> | null;
  last_error: string | null;
  updated_at: string;
}

interface SyncLogRow {
  id: string;
  event_type: string;
  status: string;
  message: string;
  created_at: string;
}

export function IntegrationsClient({
  providers,
  integrations,
  logs,
  canManage,
}: {
  providers: ProviderRow[];
  integrations: TenantIntegrationRow[];
  logs: SyncLogRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [workspaceSlug, setWorkspaceSlug] = useState("");
  const [endpointUrl, setEndpointUrl] = useState("");
  const [displayLabel, setDisplayLabel] = useState("");
  const [busy, setBusy] = useState(false);

  const byKey = new Map(integrations.map((i) => [i.provider_key, i]));

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedKey) return;
    setBusy(true);
    const res = await configureIntegrationAction({
      providerKey: selectedKey,
      displayLabel,
      workspaceSlug,
      endpointUrl,
    });
    setBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to configure integration");
      return;
    }
    toast.success("Integration configuration saved");
    setSelectedKey(null);
    setWorkspaceSlug("");
    setEndpointUrl("");
    setDisplayLabel("");
    router.refresh();
  }

  async function handleDisconnect(id: string) {
    const res = await disconnectIntegrationAction(id);
    if (!res.success) {
      toast.error(res.error ?? "Failed to disconnect");
      return;
    }
    toast.success("Integration disconnected");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {providers.map((provider) => {
          const existing = byKey.get(provider.key);
          const status = existing?.status ?? "disconnected";
          return (
            <Card key={provider.key} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Plug className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">{provider.name}</CardTitle>
                  </div>
                  <Badge
                    variant={
                      status === "verified"
                        ? "default"
                        : status === "configured"
                          ? "secondary"
                          : "outline"
                    }
                  >
                    {status}
                  </Badge>
                </div>
                <CardDescription className="text-xs capitalize">
                  {provider.category.replace("_", " ")} • {provider.auth_type}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">{provider.description}</p>
                {existing?.last_error ? (
                  <p className="rounded bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
                    {existing.last_error}
                  </p>
                ) : null}
                {canManage ? (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        setSelectedKey(provider.key);
                        setDisplayLabel(existing?.display_label ?? provider.name);
                      }}
                    >
                      Configure
                    </Button>
                    {existing && status !== "disconnected" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDisconnect(existing.id)}
                        title="Disconnect"
                      >
                        <Unplug className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {selectedKey ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-base">Configure {selectedKey}</CardTitle>
            <CardDescription>
              Secrets are never stored in browser-readable tables. Supply non-secret workspace
              metadata here; live OAuth requires provider credentials configured on the server.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Display Label</Label>
                <Input value={displayLabel} onChange={(e) => setDisplayLabel(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Workspace / Org Slug</Label>
                <Input
                  placeholder="e.g. acme-engineering"
                  value={workspaceSlug}
                  onChange={(e) => setWorkspaceSlug(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Endpoint / Webhook URL (optional)</Label>
                <Input
                  placeholder="https://..."
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                />
              </div>
              <div className="flex gap-2 sm:col-span-3">
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving..." : "Save Configuration"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setSelectedKey(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Integration Event Logs</CardTitle>
          <CardDescription>Recent configuration and sync verification events.</CardDescription>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No integration events recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {logs.map((log) => (
                <div key={log.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <div>
                    <p className="font-medium">{log.event_type}</p>
                    <p className="text-xs text-muted-foreground">{log.message}</p>
                  </div>
                  <div className="text-right">
                    <Badge variant="outline">{log.status}</Badge>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {new Date(log.created_at).toLocaleString()}
                    </p>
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

interface WorkflowRow {
  id: string;
  name: string;
  description: string | null;
  trigger_event: string;
  condition_field: string | null;
  condition_operator: string | null;
  condition_value: string | null;
  action_type: string;
  is_active: boolean;
}

interface ExecutionRow {
  id: string;
  workflow_id: string;
  status: string;
  result_summary: string | null;
  executed_at: string;
}

export function WorkflowsClient({
  workflows,
  executions,
  canManage,
}: {
  workflows: WorkflowRow[];
  executions: ExecutionRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [triggerEvent, setTriggerEvent] = useState<
    | "employee.created"
    | "lead.converted"
    | "project.created"
    | "task.overdue"
    | "leave.requested"
    | "invoice.overdue"
    | "deployment.failed"
  >("project.created");
  const [conditionField, setConditionField] = useState("");
  const [conditionValue, setConditionValue] = useState("");
  const [actionType, setActionType] = useState<"create_notification" | "create_task" | "record_audit">(
    "create_notification"
  );
  const [busy, setBusy] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createWorkflowAction({
      name,
      triggerEvent,
      conditionField,
      conditionOperator: "equals",
      conditionValue,
      actionType,
      notificationTitle: name,
    });
    setBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to create workflow");
      return;
    }
    toast.success("Workflow created");
    setName("");
    setConditionField("");
    setConditionValue("");
    router.refresh();
  }

  async function handleTest(id: string) {
    const res = await runWorkflowTestAction(id);
    if (!res.success) {
      toast.error(res.error ?? "Test failed");
      return;
    }
    toast.success(
      res.data?.matched
        ? "Dry-run matched and executed action"
        : "Dry-run completed (condition skipped)"
    );
    router.refresh();
  }

  async function handleToggle(id: string, next: boolean) {
    const res = await toggleWorkflowAction(id, next);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update workflow");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4" /> Create Automation Rule
            </CardTitle>
            <CardDescription>
              Declarative trigger → condition → action rules (no untrusted code execution).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5">
                <Label>Rule Name</Label>
                <Input
                  required
                  placeholder="Notify on project creation"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Trigger Event</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={triggerEvent}
                  onChange={(e) => setTriggerEvent(e.target.value as typeof triggerEvent)}
                >
                  <option value="employee.created">Employee Created</option>
                  <option value="lead.converted">Lead Converted</option>
                  <option value="project.created">Project Created</option>
                  <option value="task.overdue">Task Overdue</option>
                  <option value="leave.requested">Leave Requested</option>
                  <option value="invoice.overdue">Invoice Overdue</option>
                  <option value="deployment.failed">Deployment Failed</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Condition Field (optional)</Label>
                <Input
                  placeholder="e.g. priority"
                  value={conditionField}
                  onChange={(e) => setConditionField(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Equals Value (optional)</Label>
                <Input
                  placeholder="e.g. high"
                  value={conditionValue}
                  onChange={(e) => setConditionValue(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Action</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as typeof actionType)}
                >
                  <option value="create_notification">Create Notification</option>
                  <option value="record_audit">Record Audit Event</option>
                  <option value="create_task">Create Follow-up Task</option>
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-5">
                <Button type="submit" disabled={busy}>
                  {busy ? "Creating..." : "Create Workflow"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Workflow className="h-4 w-4 text-primary" /> Active & Draft Workflows
            </CardTitle>
          </CardHeader>
          <CardContent>
            {workflows.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No workflows configured yet.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {workflows.map((wf) => (
                  <div key={wf.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-medium">{wf.name}</p>
                      <p className="text-xs text-muted-foreground">
                        When <span className="font-mono">{wf.trigger_event}</span> → {wf.action_type}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={wf.is_active ? "default" : "secondary"}>
                        {wf.is_active ? "Active" : "Paused"}
                      </Badge>
                      {canManage ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleTest(wf.id)}
                            title="Run dry-run test"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleToggle(wf.id, !wf.is_active)}
                            title={wf.is_active ? "Pause" : "Enable"}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Executions</CardTitle>
          </CardHeader>
          <CardContent>
            {executions.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No executions recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {executions.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-medium">{ex.result_summary ?? ex.status}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(ex.executed_at).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant={ex.status === "success" ? "default" : "secondary"}>
                      {ex.status}
                    </Badge>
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

interface NotificationRow {
  id: string;
  title: string;
  body: string;
  category: string;
  is_read: boolean;
  created_at: string;
}

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  priority: string;
  published_at: string;
}

export function NotificationsClient({
  notifications,
  announcements,
  canManageAnnouncements,
}: {
  notifications: NotificationRow[];
  announcements: AnnouncementRow[];
  canManageAnnouncements: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"normal" | "important" | "urgent">("normal");
  const [busy, setBusy] = useState(false);

  async function handleMarkRead(id: string) {
    const res = await markNotificationReadAction(id);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update notification");
      return;
    }
    router.refresh();
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createAnnouncementAction({ title, body, priority });
    setBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to publish announcement");
      return;
    }
    toast.success("Announcement published");
    setTitle("");
    setBody("");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4 text-primary" /> Your Notifications
            </CardTitle>
          </CardHeader>
          <CardContent>
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No notifications right now.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {notifications.map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-3 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium">{n.title}</p>
                        {!n.is_read ? <Badge>Unread</Badge> : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{n.body}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
                    {!n.is_read ? (
                      <Button size="sm" variant="ghost" onClick={() => handleMarkRead(n.id)}>
                        <CheckCircle2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Company Announcements</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManageAnnouncements ? (
              <form onSubmit={handlePublish} className="space-y-3 rounded-lg border border-border p-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    required
                    placeholder="Announcement title"
                    className="sm:col-span-2"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                  <select
                    className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as typeof priority)}
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <Textarea
                  required
                  rows={2}
                  placeholder="Write announcement message..."
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                <Button type="submit" size="sm" disabled={busy}>
                  {busy ? "Publishing..." : "Publish Announcement"}
                </Button>
              </form>
            ) : null}

            {announcements.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No announcements published yet.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {announcements.map((a) => (
                  <div key={a.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{a.title}</p>
                      <Badge variant={a.priority === "urgent" ? "destructive" : "secondary"}>
                        {a.priority}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{a.body}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {new Date(a.published_at).toLocaleString()}
                    </p>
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
