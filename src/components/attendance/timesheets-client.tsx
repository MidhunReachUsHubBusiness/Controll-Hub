"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Clock, Loader2, Plus, Send, X } from "lucide-react";
import {
  logTimeEntryAction,
  reviewTimesheetAction,
  submitTimesheetAction,
} from "@/actions/attendance";
import { formatDate, formatMinutes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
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

export interface TimesheetItem {
  id: string;
  employeeName: string;
  weekStartDate: string;
  status: string;
  totalMinutes: number;
  isOwn: boolean;
}

export interface TimeEntryItem {
  id: string;
  employeeName: string;
  projectName: string;
  entryDate: string;
  durationMinutes: number;
  isBillable: boolean;
  isManual: boolean;
  description: string | null;
}

export function TimesheetsClient({
  timesheets,
  entries,
  projects,
  canManage,
  hasEmployeeProfile,
}: {
  timesheets: TimesheetItem[];
  entries: TimeEntryItem[];
  projects: { id: string; name: string }[];
  canManage: boolean;
  hasEmployeeProfile: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    projectId: projects[0]?.id ?? "",
    entryDate: new Date().toISOString().slice(0, 10),
    hours: "2",
    isBillable: true,
    isManual: false,
    description: "",
  });

  async function handleLogTime(e: React.FormEvent) {
    e.preventDefault();
    const durationMinutes = Math.round((Number(form.hours) || 0) * 60);
    setSaving(true);
    const res = await logTimeEntryAction({
      projectId: form.projectId,
      entryDate: form.entryDate,
      durationMinutes,
      isBillable: form.isBillable,
      isManual: form.isManual,
      description: form.description,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to log time");
      return;
    }
    toast.success("Time entry logged");
    setOpen(false);
    setForm({ ...form, description: "" });
    router.refresh();
  }

  async function handleSubmitTs(id: string) {
    const res = await submitTimesheetAction(id);
    if (!res.success) {
      toast.error(res.error ?? "Failed to submit timesheet");
      return;
    }
    toast.success("Timesheet submitted for approval");
    router.refresh();
  }

  async function handleReviewTs(id: string, decision: "approved" | "rejected") {
    const res = await reviewTimesheetAction(id, decision);
    if (!res.success) {
      toast.error(res.error ?? "Failed to review timesheet");
      return;
    }
    toast.success(`Timesheet ${decision}`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Timesheets &amp; Time Tracking
          </h1>
          <p className="text-sm text-muted-foreground">
            Log project hours and manage weekly timesheet approvals.
          </p>
        </div>

        {hasEmployeeProfile && projects.length > 0 ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4" />
                Log Time
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Log project time</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleLogTime} className="space-y-3">
                <div className="space-y-1">
                  <Label>Project *</Label>
                  <Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Date *</Label>
                    <Input type="date" required value={form.entryDate} onChange={(e) => setForm({ ...form, entryDate: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>Hours *</Label>
                    <Input type="number" step="0.25" min="0.25" max="24" required value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Description</Label>
                  <Input placeholder="What did you work on?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <Checkbox checked={form.isBillable} onCheckedChange={(c) => setForm({ ...form, isBillable: Boolean(c) })} />
                    <span>Billable</span>
                  </label>
                  {canManage ? (
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <Checkbox checked={form.isManual} onCheckedChange={(c) => setForm({ ...form, isManual: Boolean(c) })} />
                      <span>Manual Admin Override</span>
                    </label>
                  ) : null}
                </div>
                <DialogFooter className="pt-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Save Entry
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Weekly Timesheets ({timesheets.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {timesheets.length === 0 ? (
            <EmptyState icon={Clock} title="No timesheets yet" description="Log project hours to generate your weekly timesheet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Employee</th>
                    <th className="pb-3 pr-4">Week Starting</th>
                    <th className="pb-3 pr-4">Total Logged</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {timesheets.map((ts) => (
                    <tr key={ts.id}>
                      <td className="py-3 pr-4 font-medium">{ts.employeeName}</td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">{formatDate(ts.weekStartDate)}</td>
                      <td className="py-3 pr-4 font-mono text-xs">{formatMinutes(ts.totalMinutes)}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={ts.status === "approved" ? "success" : ts.status === "rejected" ? "destructive" : "secondary"}>
                          {ts.status}
                        </Badge>
                      </td>
                      <td className="py-3 text-right space-x-2">
                        {ts.isOwn && ts.status === "draft" ? (
                          <Button size="sm" variant="outline" onClick={() => handleSubmitTs(ts.id)}>
                            <Send className="h-3.5 w-3.5" />
                            Submit
                          </Button>
                        ) : null}
                        {canManage && ts.status === "submitted" ? (
                          <>
                            <Button size="sm" variant="outline" onClick={() => handleReviewTs(ts.id, "approved")}>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              Approve
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleReviewTs(ts.id, "rejected")}>
                              <X className="h-3.5 w-3.5 text-destructive" />
                              Reject
                            </Button>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Time Entries ({entries.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">No time entries recorded yet.</p>
          ) : (
            <div className="divide-y divide-border text-sm">
              {entries.map((e) => (
                <div key={e.id} className="flex flex-col sm:flex-row sm:items-center justify-between py-2.5 gap-1">
                  <div>
                    <span className="font-medium">{e.projectName}</span>
                    <span className="text-muted-foreground"> · {e.employeeName}</span>
                    {e.description ? <p className="text-xs text-muted-foreground">{e.description}</p> : null}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {e.isBillable ? <Badge variant="outline">Billable</Badge> : null}
                    <span className="text-muted-foreground">{formatDate(e.entryDate)}</span>
                    <span className="font-mono font-semibold">{formatMinutes(e.durationMinutes)}</span>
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
