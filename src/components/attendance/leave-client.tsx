"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarOff, Check, Loader2, Plus, X } from "lucide-react";
import { createLeaveRequestAction, decideLeaveRequestAction } from "@/actions/attendance";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";

export interface LeaveRequestItem {
  id: string;
  employeeName: string;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string | null;
  status: string;
}

export function LeaveClient({
  requests,
  leaveTypes,
  canApprove,
  hasEmployeeProfile,
}: {
  requests: LeaveRequestItem[];
  leaveTypes: { id: string; name: string; annual_allowance_days: number }[];
  canApprove: boolean;
  hasEmployeeProfile: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    leaveTypeId: leaveTypes[0]?.id ?? "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    totalDays: "1",
    reason: "",
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createLeaveRequestAction({
      leaveTypeId: form.leaveTypeId,
      startDate: form.startDate,
      endDate: form.endDate,
      totalDays: Number(form.totalDays) || 1,
      reason: form.reason,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to submit leave request");
      return;
    }
    toast.success("Leave request submitted");
    setOpen(false);
    setForm({ ...form, reason: "" });
    router.refresh();
  }

  async function handleDecision(id: string, decision: "approved" | "rejected") {
    const res = await decideLeaveRequestAction(id, decision);
    if (!res.success) {
      toast.error(res.error ?? "Could not update leave request");
      return;
    }
    toast.success(`Leave request ${decision}`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Leave Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Submit time-off requests and manage HR/manager approvals.
          </p>
        </div>

        {hasEmployeeProfile && leaveTypes.length > 0 ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4" />
                Request Leave
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New leave request</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="space-y-1">
                  <Label>Leave type *</Label>
                  <Select value={form.leaveTypeId} onChange={(e) => setForm({ ...form, leaveTypeId: e.target.value })}>
                    {leaveTypes.map((lt) => (
                      <option key={lt.id} value={lt.id}>
                        {lt.name} ({lt.annual_allowance_days} days/yr)
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Start date *</Label>
                    <Input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>End date *</Label>
                    <Input type="date" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>Total days *</Label>
                    <Input type="number" step="0.5" min="0.5" required value={form.totalDays} onChange={(e) => setForm({ ...form, totalDays: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Reason</Label>
                  <Textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
                </div>
                <DialogFooter className="pt-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Submit Request
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Leave Requests ({requests.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <EmptyState icon={CalendarOff} title="No leave requests" description="Submitted leave requests and approvals will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Employee</th>
                    <th className="pb-3 pr-4">Type</th>
                    <th className="pb-3 pr-4">Dates</th>
                    <th className="pb-3 pr-4">Days</th>
                    <th className="pb-3 pr-4">Status</th>
                    {canApprove ? <th className="pb-3 text-right">Decision</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 pr-4">
                        <div className="font-medium">{r.employeeName}</div>
                        {r.reason ? <div className="text-xs text-muted-foreground line-clamp-1">{r.reason}</div> : null}
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground">{r.leaveTypeName}</td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {formatDate(r.startDate)} → {formatDate(r.endDate)}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">{r.totalDays}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={r.status === "approved" ? "success" : r.status === "rejected" ? "destructive" : "warning"}>
                          {r.status}
                        </Badge>
                      </td>
                      {canApprove ? (
                        <td className="py-3 text-right space-x-2">
                          {r.status === "pending" ? (
                            <>
                              <Button size="sm" variant="outline" onClick={() => handleDecision(r.id, "approved")}>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                Approve
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => handleDecision(r.id, "rejected")}>
                                <X className="h-3.5 w-3.5 text-destructive" />
                                Reject
                              </Button>
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                      ) : null}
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
