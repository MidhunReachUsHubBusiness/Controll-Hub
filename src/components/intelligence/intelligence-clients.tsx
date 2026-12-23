"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Check, CreditCard, Layers, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  askAiAssistantAction,
  assignTenantSubscriptionAction,
  reviewPlanChangeRequestAction,
  selectTenantPlanAction,
  upsertSubscriptionPlanAction,
} from "@/actions/intelligence";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

interface MessageRow {
  id: string;
  role: string;
  content: string;
  created_at: string;
}

export function AiAssistantClient({
  initialConversationId,
  initialMessages,
}: {
  initialConversationId: string | null;
  initialMessages: MessageRow[];
}) {
  const router = useRouter();
  const [conversationId, setConversationId] = useState<string | undefined>(
    initialConversationId ?? undefined
  );
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitPrompt(text: string) {
    if (!text.trim()) return;
    setBusy(true);
    const res = await askAiAssistantAction({ question: text.trim(), conversationId });
    setBusy(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Assistant request failed");
      return;
    }
    setConversationId(res.data.conversationId);
    setQuestion("");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {[
          "Give me an executive operational briefing",
          "What are our current bottlenecks and overdue tasks?",
          "Summarize our sales pipeline and receivables",
        ].map((preset) => (
          <Button
            key={preset}
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => submitPrompt(preset)}
          >
            <Sparkles className="mr-1.5 h-3.5 w-3.5 text-primary" />
            {preset}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bot className="h-4 w-4 text-primary" /> Grounded Business Assistant
          </CardTitle>
          <CardDescription>
            Answers are computed exclusively from your authorized tenant records under PostgreSQL RLS.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-lg border border-border bg-muted/20 p-4">
            {initialMessages.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Ask a question below or pick a quick briefing prompt above.
              </p>
            ) : (
              initialMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg p-3 text-sm ${
                    msg.role === "user"
                      ? "ml-auto max-w-[80%] bg-primary text-primary-foreground"
                      : "mr-auto max-w-[90%] border border-border bg-card"
                  }`}
                >
                  <p className="whitespace-pre-line">{msg.content}</p>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitPrompt(question);
            }}
            className="flex gap-2"
          >
            <Input
              placeholder="Ask about projects, overdue tasks, CRM pipeline, invoices, or support..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={busy}
            />
            <Button type="submit" disabled={busy || !question.trim()}>
              <Send className="mr-1.5 h-4 w-4" />
              {busy ? "Analyzing..." : "Ask"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

interface PlanRow {
  id: string;
  key: string;
  name: string;
  description: string;
  monthly_price_cents: number;
  annual_price_cents: number;
  max_users: number;
  max_projects: number;
  features_json: string[];
}

export function TenantBillingClient({
  plans,
  activePlanId,
  billingCycle,
  status,
  pendingPlanId,
  canManage,
}: {
  plans: PlanRow[];
  activePlanId: string | null;
  billingCycle: string;
  status: string;
  pendingPlanId?: string | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const [cycle, setCycle] = useState<"monthly" | "annual">(
    billingCycle === "annual" ? "annual" : "monthly"
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleSelect(planId: string) {
    setBusyId(planId);
    const res = await selectTenantPlanAction({ planId, billingCycle: cycle });
    setBusyId(null);
    if (!res.success) {
      toast.error(res.error ?? "Could not submit plan change request");
      return;
    }
    toast.success("Plan change request submitted for platform billing approval");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Status:</span>
          <Badge>{status}</Badge>
          {pendingPlanId ? (
            <Badge variant="secondary">Upgrade / Change Request Pending Approval</Badge>
          ) : null}
        </div>
        <div className="flex gap-1 rounded-md border border-border p-1">
          <Button
            size="sm"
            variant={cycle === "monthly" ? "default" : "ghost"}
            onClick={() => setCycle("monthly")}
          >
            Monthly
          </Button>
          <Button
            size="sm"
            variant={cycle === "annual" ? "default" : "ghost"}
            onClick={() => setCycle("annual")}
          >
            Annual
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = plan.id === activePlanId;
          const priceCents = cycle === "annual" ? plan.annual_price_cents : plan.monthly_price_cents;
          return (
            <Card key={plan.id} className={isCurrent ? "border-primary" : ""}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  {isCurrent ? <Badge>Current Plan</Badge> : null}
                </div>
                <CardDescription>{plan.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-2xl font-bold">
                  ${(priceCents / 100).toFixed(0)}
                  <span className="text-xs font-normal text-muted-foreground">
                    /{cycle === "annual" ? "year" : "month"}
                  </span>
                </p>
                <div className="space-y-1.5 text-xs text-muted-foreground">
                  <p>Up to {plan.max_users.toLocaleString()} users</p>
                  <p>Up to {plan.max_projects.toLocaleString()} projects</p>
                  {(Array.isArray(plan.features_json) ? plan.features_json : []).map((feat) => (
                    <p key={feat} className="flex items-center gap-1.5 text-foreground">
                      <Check className="h-3.5 w-3.5 text-primary" /> {feat}
                    </p>
                  ))}
                </div>
                {canManage ? (
                  <Button
                    className="w-full"
                    variant={isCurrent ? "outline" : "default"}
                    disabled={isCurrent || Boolean(pendingPlanId) || busyId === plan.id}
                    onClick={() => handleSelect(plan.id)}
                  >
                    {isCurrent
                      ? "Active Plan"
                      : pendingPlanId === plan.id
                        ? "Request Pending"
                        : busyId === plan.id
                          ? "Submitting..."
                          : "Request Plan Change"}
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export function PlatformPlansClient({ plans }: { plans: PlanRow[] }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [monthlyDollars, setMonthlyDollars] = useState("99");
  const [maxUsers, setMaxUsers] = useState("250");
  const [busy, setBusy] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const monthlyCents = Math.round(Number(monthlyDollars || 0) * 100);
    const res = await upsertSubscriptionPlanAction({
      key,
      name,
      description,
      monthlyPriceCents: monthlyCents,
      annualPriceCents: monthlyCents * 10,
      maxUsers: Number(maxUsers || 50),
      maxProjects: Number(maxUsers || 50) * 2,
    });
    setBusy(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to save plan");
      return;
    }
    toast.success("SaaS plan saved");
    setKey("");
    setName("");
    setDescription("");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="h-4 w-4 text-primary" /> Create or Update SaaS Plan
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label>Plan Key</Label>
              <Input required placeholder="scale" value={key} onChange={(e) => setKey(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Display Name</Label>
              <Input required placeholder="Scale" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Monthly ($)</Label>
              <Input
                type="number"
                min={0}
                value={monthlyDollars}
                onChange={(e) => setMonthlyDollars(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Max Users</Label>
              <Input type="number" min={1} value={maxUsers} onChange={(e) => setMaxUsers(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <Label>Description</Label>
              <Input
                required
                placeholder="For scaling teams"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-5">
              <Button type="submit" disabled={busy}>
                {busy ? "Saving..." : "Save Plan"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <Card key={p.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">{p.name}</CardTitle>
                <Badge variant="outline">{p.key}</Badge>
              </div>
              <CardDescription>{p.description}</CardDescription>
            </CardHeader>
            <CardContent className="text-sm">
              <p className="font-semibold">${(p.monthly_price_cents / 100).toFixed(2)}/mo</p>
              <p className="text-xs text-muted-foreground">
                Limits: {p.max_users} users • {p.max_projects} projects
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

interface TenantSubRow {
  tenantId: string;
  tenantName: string;
  planId: string | null;
  planName: string;
  status: string;
}

interface PendingPlanRequestRow {
  id: string;
  tenantName: string;
  planName: string;
  billingCycle: string;
  createdAt: string;
}

export function PlatformSubscriptionsClient({
  rows,
  plans,
  pendingRequests = [],
}: {
  rows: TenantSubRow[];
  plans: { id: string; name: string }[];
  pendingRequests?: PendingPlanRequestRow[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleReview(requestId: string, decision: "approved" | "rejected") {
    setBusyId(requestId);
    const res = await reviewPlanChangeRequestAction({ requestId, decision });
    setBusyId(null);
    if (!res.success) {
      toast.error(res.error ?? "Failed to review request");
      return;
    }
    toast.success(`Plan change request ${decision}`);
    router.refresh();
  }

  async function handleAssign(
    tenantId: string,
    planId: string,
    status: "trialing" | "active" | "past_due" | "canceled"
  ) {
    setBusyId(tenantId);
    const res = await assignTenantSubscriptionAction({ tenantId, planId, status });
    setBusyId(null);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update subscription");
      return;
    }
    toast.success("Tenant subscription updated");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {pendingRequests.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pending Plan Change Requests</CardTitle>
            <CardDescription>
              Approve or reject tenant-submitted subscription tier requests.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {pendingRequests.map((req) => (
              <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">{req.tenantName}</p>
                  <p className="text-xs text-muted-foreground">
                    Requested: {req.planName} ({req.billingCycle}) •{" "}
                    {new Date(req.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={busyId === req.id}
                    onClick={() => handleReview(req.id, "approved")}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === req.id}
                    onClick={() => handleReview(req.id, "rejected")}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CreditCard className="h-4 w-4 text-primary" /> Tenant Subscriptions
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="divide-y divide-border">
          {rows.map((row) => (
            <div key={row.tenantId} className="flex flex-wrap items-center justify-between gap-4 py-3">
              <div>
                <p className="text-sm font-medium">{row.tenantName}</p>
                <p className="text-xs text-muted-foreground">
                  Current: {row.planName} ({row.status})
                </p>
              </div>
              <div className="flex items-center gap-2">
                {plans[0] ? (
                  <Select
                    aria-label={`Plan for ${row.tenantName}`}
                    className="h-8 w-auto min-w-28 text-xs"
                    defaultValue={row.planId ?? plans[0].id}
                    disabled={busyId === row.tenantId}
                    onChange={(e) => handleAssign(row.tenantId, e.target.value, "active")}
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                ) : null}
                <Badge variant={row.status === "active" ? "default" : "secondary"}>
                  {row.status}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
    </div>
  );
}
