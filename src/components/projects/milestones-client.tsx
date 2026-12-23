"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Loader2, Plus } from "lucide-react";
import { createMilestoneAction, updateMilestoneStatusAction } from "@/actions/projects";
import { calculateMilestoneProgress } from "@/lib/projects/metrics";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface MilestoneRow {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: "pending" | "in_progress" | "completed";
  ownerName: string | null;
}

export function MilestonesClient({
  projectId,
  projectName,
  milestones,
  employees,
  canManage,
}: {
  projectId: string;
  projectName: string;
  milestones: MilestoneRow[];
  employees: { id: string; label: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [saving, setSaving] = useState(false);

  const progressPct = calculateMilestoneProgress(milestones);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createMilestoneAction({
      projectId,
      title,
      dueDate,
      ownerEmployeeId: ownerId,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to create milestone");
      return;
    }
    toast.success("Milestone created");
    setTitle("");
    setDueDate("");
    setOwnerId("");
    router.refresh();
  }

  async function handleStatus(id: string, status: "pending" | "in_progress" | "completed") {
    const res = await updateMilestoneStatusAction(id, projectId, status);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update milestone");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <Button variant="outline" size="sm" asChild>
        <Link href={`/app/projects/${projectId}`}>
          <ArrowLeft className="h-4 w-4" />
          Back to {projectName}
        </Link>
      </Button>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Project Milestones</h1>
          <p className="text-sm text-muted-foreground">{projectName} · {progressPct}% milestones completed</p>
        </div>
        <Badge variant="secondary">{milestones.length} total</Badge>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add Milestone</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-4 items-end">
              <div className="space-y-1 sm:col-span-2">
                <Label>Title *</Label>
                <Input required placeholder="Beta Release Sign-off" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Deadline</Label>
                <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Owner</Label>
                <Select value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                  <option value="">Unassigned</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.label}</option>
                  ))}
                </Select>
              </div>
              <Button type="submit" disabled={saving} className="sm:col-span-4 w-fit">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Create Milestone
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Milestones</CardTitle>
          <CardDescription>Track deadlines, owners, and completion status.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {milestones.length === 0 ? (
            <p className="text-muted-foreground">No milestones created yet.</p>
          ) : (
            milestones.map((m) => (
              <div key={m.id} className="flex flex-col sm:flex-row sm:items-center justify-between py-3 gap-2">
                <div>
                  <div className="font-medium flex items-center gap-2">
                    {m.status === "completed" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : null}
                    {m.title}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Deadline: {formatDate(m.due_date)} · Owner: {m.ownerName || "Unassigned"}
                  </div>
                </div>
                {canManage ? (
                  <Select
                    value={m.status}
                    onChange={(e) => handleStatus(m.id, e.target.value as typeof m.status)}
                    className="w-36 h-8 text-xs"
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </Select>
                ) : (
                  <Badge variant="secondary">{m.status}</Badge>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
