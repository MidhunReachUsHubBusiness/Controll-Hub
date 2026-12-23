"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Activity,
  Archive,
  ArrowLeft,
  ArrowRightLeft,
  CalendarPlus,
  Loader2,
  MessageSquarePlus,
} from "lucide-react";
import {
  archiveLeadAction,
  convertLeadAction,
  createCrmFollowupAction,
  logCrmActivityAction,
} from "@/actions/crm";
import type { CrmLead } from "@/types/phase2";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function LeadDetailClient({
  lead,
  assignedEmployeeName,
  customers,
  activities,
  canConvert,
  canDelete,
  canLogActivity,
}: {
  lead: CrmLead;
  assignedEmployeeName: string | null;
  customers: { id: string; name: string }[];
  activities: { id: string; activity_type: string; summary: string; details: string | null; created_at: string }[];
  canConvert: boolean;
  canDelete: boolean;
  canLogActivity: boolean;
}) {
  const router = useRouter();
  const [convertOpen, setConvertOpen] = useState(false);
  const [existingCustomerId, setExistingCustomerId] = useState("");
  const [createOpp, setCreateOpp] = useState(true);
  const [oppTitle, setOppTitle] = useState(`${lead.company_name} - Deal`);
  const [converting, setConverting] = useState(false);

  const [actType, setActType] = useState<"note" | "call" | "email" | "meeting">("call");
  const [actSummary, setActSummary] = useState("");
  const [actDetails, setActDetails] = useState("");
  const [loggingAct, setLoggingAct] = useState(false);

  const [followupTitle, setFollowupTitle] = useState("");
  const [followupDue, setFollowupDue] = useState("");
  const [creatingFollowup, setCreatingFollowup] = useState(false);

  async function handleConvert() {
    setConverting(true);
    const res = await convertLeadAction(
      lead.id,
      createOpp,
      existingCustomerId || null,
      oppTitle
    );
    setConverting(false);
    if (!res.success) {
      toast.error(res.error ?? "Conversion failed");
      return;
    }
    toast.success("Lead converted to customer");
    setConvertOpen(false);
    if (res.data?.customerId) {
      router.push(`/app/crm/customers/${res.data.customerId}`);
    } else {
      router.refresh();
    }
  }

  async function handleArchive() {
    const res = await archiveLeadAction(lead.id);
    if (!res.success) {
      toast.error(res.error ?? "Failed to archive");
      return;
    }
    toast.success("Lead archived");
    router.push("/app/crm/leads");
    router.refresh();
  }

  async function handleLogActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!actSummary.trim()) return;
    setLoggingAct(true);
    const res = await logCrmActivityAction({
      entityType: "lead",
      entityId: lead.id,
      activityType: actType,
      summary: actSummary,
      details: actDetails,
    });
    setLoggingAct(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to log activity");
      return;
    }
    setActSummary("");
    setActDetails("");
    toast.success("Activity logged");
    router.refresh();
  }

  async function handleAddFollowup(e: React.FormEvent) {
    e.preventDefault();
    if (!followupTitle.trim() || !followupDue) return;
    setCreatingFollowup(true);
    const res = await createCrmFollowupAction({
      entityType: "lead",
      entityId: lead.id,
      title: followupTitle,
      dueAt: followupDue,
    });
    setCreatingFollowup(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to schedule follow-up");
      return;
    }
    setFollowupTitle("");
    setFollowupDue("");
    toast.success("Follow-up scheduled");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" asChild>
          <Link href="/app/crm/leads">
            <ArrowLeft className="h-4 w-4" />
            Back to Leads
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {lead.status === "converted" && lead.converted_customer_id ? (
            <Button size="sm" variant="outline" asChild>
              <Link href={`/app/crm/customers/${lead.converted_customer_id}`}>
                View Customer Account
              </Link>
            </Button>
          ) : (
            <>
              {canConvert ? (
                <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm">
                      <ArrowRightLeft className="h-4 w-4" />
                      Convert Lead
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Convert Lead to Customer</DialogTitle>
                      <DialogDescription>
                        Create a new customer or link to an existing customer without duplicates.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <Label>Target Customer</Label>
                        <Select
                          value={existingCustomerId}
                          onChange={(e) => setExistingCustomerId(e.target.value)}
                        >
                          <option value="">Create new customer ({lead.company_name})</option>
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              Existing: {c.name}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <Checkbox
                          checked={createOpp}
                          onCheckedChange={(c) => setCreateOpp(Boolean(c))}
                        />
                        <span>Also create a sales opportunity</span>
                      </label>
                      {createOpp ? (
                        <div className="space-y-1.5">
                          <Label>Opportunity Title</Label>
                          <Input value={oppTitle} onChange={(e) => setOppTitle(e.target.value)} />
                        </div>
                      ) : null}
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setConvertOpen(false)}>
                        Cancel
                      </Button>
                      <Button onClick={handleConvert} disabled={converting}>
                        {converting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                        Confirm Conversion
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              ) : null}
              {canDelete ? (
                <Button size="sm" variant="ghost" className="text-destructive" onClick={handleArchive}>
                  <Archive className="h-4 w-4" />
                  Archive
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {lead.contact_name} · {lead.company_name}
          </h1>
          <Badge variant={lead.status === "converted" ? "success" : "secondary"}>
            {lead.status}
          </Badge>
          <Badge variant="outline">Score: {lead.lead_score}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {lead.email} {lead.phone ? `· ${lead.phone}` : ""} · Est.{" "}
          {formatCurrency(lead.estimated_value)}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Lead Details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">Source</div>
              <div className="font-medium capitalize">{lead.source}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Priority</div>
              <div className="font-medium capitalize">{lead.priority}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Industry</div>
              <div className="font-medium">{lead.industry || "—"}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Assigned To</div>
              <div className="font-medium">{assignedEmployeeName || "Unassigned"}</div>
            </div>
            {lead.notes ? (
              <div className="col-span-2">
                <div className="text-xs text-muted-foreground">Notes</div>
                <p className="mt-1 whitespace-pre-wrap">{lead.notes}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {canLogActivity ? (
          <Card>
            <CardHeader>
              <CardTitle>Log Activity &amp; Follow-up</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <form onSubmit={handleLogActivity} className="space-y-2.5">
                <div className="flex gap-2">
                  <Select
                    value={actType}
                    onChange={(e) => setActType(e.target.value as typeof actType)}
                    className="w-32"
                  >
                    <option value="call">Call</option>
                    <option value="meeting">Meeting</option>
                    <option value="email">Email (Log)</option>
                    <option value="note">Note</option>
                  </Select>
                  <Input
                    required
                    placeholder="Activity summary..."
                    value={actSummary}
                    onChange={(e) => setActSummary(e.target.value)}
                  />
                </div>
                <Textarea
                  placeholder="Optional details or outcome..."
                  value={actDetails}
                  onChange={(e) => setActDetails(e.target.value)}
                />
                <Button type="submit" size="sm" disabled={loggingAct}>
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  Log Activity
                </Button>
              </form>

              <form onSubmit={handleAddFollowup} className="space-y-2.5 border-t border-border pt-4">
                <Label>Schedule Follow-up</Label>
                <div className="flex gap-2">
                  <Input
                    required
                    placeholder="Follow-up task..."
                    value={followupTitle}
                    onChange={(e) => setFollowupTitle(e.target.value)}
                  />
                  <Input
                    required
                    type="datetime-local"
                    value={followupDue}
                    onChange={(e) => setFollowupDue(e.target.value)}
                    className="w-48"
                  />
                </div>
                <Button type="submit" size="sm" variant="outline" disabled={creatingFollowup}>
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Schedule
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Activity Timeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activities recorded yet.</p>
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
  );
}
