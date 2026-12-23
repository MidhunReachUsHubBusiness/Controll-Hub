"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Loader2, Plus, UserPlus } from "lucide-react";
import {
  addProjectMemberAction,
  createMilestoneAction,
  updateMilestoneStatusAction,
  updateProjectAction,
} from "@/actions/projects";
import type { Project } from "@/types/phase2";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface MilestoneItem {
  id: string;
  title: string;
  due_date: string | null;
  status: "pending" | "in_progress" | "completed";
}

interface MemberItem {
  id: string;
  membership_id: string;
  name: string;
  project_role: string;
}

export function ProjectDetailClient({
  project,
  customerName,
  milestones,
  projectMembers,
  availableMembers,
  canManage,
}: {
  project: Project;
  customerName: string | null;
  milestones: MilestoneItem[];
  projectMembers: MemberItem[];
  availableMembers: { id: string; label: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDue, setMilestoneDue] = useState("");
  const [addingMilestone, setAddingMilestone] = useState(false);
  const [newMemberId, setNewMemberId] = useState(availableMembers[0]?.id ?? "");
  const [addingMember, setAddingMember] = useState(false);

  async function handleProgress(progress: number) {
    const res = await updateProjectAction(project.id, { progress });
    if (!res.success) {
      toast.error(res.error ?? "Failed to update progress");
      return;
    }
    toast.success("Progress updated");
    router.refresh();
  }

  async function handleAddMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!milestoneTitle.trim()) return;
    setAddingMilestone(true);
    const res = await createMilestoneAction({
      projectId: project.id,
      title: milestoneTitle,
      dueDate: milestoneDue,
    });
    setAddingMilestone(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to add milestone");
      return;
    }
    setMilestoneTitle("");
    setMilestoneDue("");
    toast.success("Milestone added");
    router.refresh();
  }

  async function handleMilestoneToggle(m: MilestoneItem) {
    const next = m.status === "completed" ? "in_progress" : "completed";
    const res = await updateMilestoneStatusAction(m.id, project.id, next);
    if (!res.success) {
      toast.error(res.error ?? "Could not update milestone");
      return;
    }
    router.refresh();
  }

  async function handleAddMember() {
    if (!newMemberId) return;
    setAddingMember(true);
    const res = await addProjectMemberAction(project.id, newMemberId, "member");
    setAddingMember(false);
    if (!res.success) {
      toast.error(res.error ?? "Could not add member");
      return;
    }
    toast.success("Project member added");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" asChild>
          <Link href="/app/projects">
            <ArrowLeft className="h-4 w-4" />
            Back to Projects
          </Link>
        </Button>
        <Button asChild size="sm">
          <Link href={`/app/tasks?project=${project.id}`}>View Project Tasks</Link>
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs font-mono text-muted-foreground">{project.project_number}</div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{project.name}</h1>
          <p className="text-sm text-muted-foreground">
            {project.project_type === "client" ? `Client: ${customerName || "—"}` : "Internal Project"} ·{" "}
            {project.budget !== null ? `Budget: ${formatCurrency(project.budget)}` : "No budget set"}
          </p>
        </div>
        <Badge variant={project.status === "active" ? "success" : "secondary"}>
          {project.status.replace("_", " ")}
        </Badge>
      </div>

      {canManage ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Project Progress ({project.progress}%)</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            {[0, 25, 50, 75, 100].map((pct) => (
              <Button
                key={pct}
                size="sm"
                variant={project.progress === pct ? "default" : "outline"}
                onClick={() => handleProgress(pct)}
              >
                {pct}%
              </Button>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Milestones ({milestones.length})</CardTitle>
            <CardDescription>Key delivery checkpoints.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManage ? (
              <form onSubmit={handleAddMilestone} className="flex gap-2">
                <Input
                  placeholder="Milestone title"
                  value={milestoneTitle}
                  onChange={(e) => setMilestoneTitle(e.target.value)}
                  required
                />
                <Input
                  type="date"
                  value={milestoneDue}
                  onChange={(e) => setMilestoneDue(e.target.value)}
                  className="w-36"
                />
                <Button type="submit" size="icon" disabled={addingMilestone}>
                  {addingMilestone ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                </Button>
              </form>
            ) : null}

            {milestones.length === 0 ? (
              <p className="text-sm text-muted-foreground">No milestones defined yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {milestones.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <div className={m.status === "completed" ? "line-through text-muted-foreground" : "font-medium"}>
                        {m.title}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Due: {m.due_date ? formatDate(m.due_date) : "—"}
                      </div>
                    </div>
                    {canManage ? (
                      <Button
                        size="sm"
                        variant={m.status === "completed" ? "secondary" : "outline"}
                        onClick={() => handleMilestoneToggle(m)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {m.status === "completed" ? "Completed" : "Mark Done"}
                      </Button>
                    ) : (
                      <Badge variant="secondary">{m.status}</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Project Team ({projectMembers.length})</CardTitle>
            <CardDescription>Members authorized to collaborate on this project.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManage && availableMembers.length > 0 ? (
              <div className="flex gap-2">
                <Select value={newMemberId} onChange={(e) => setNewMemberId(e.target.value)} className="flex-1">
                  {availableMembers.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </Select>
                <Button onClick={handleAddMember} disabled={addingMember}>
                  {addingMember ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                  Add
                </Button>
              </div>
            ) : null}

            <div className="divide-y divide-border">
              {projectMembers.map((pm) => (
                <div key={pm.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="font-medium">{pm.name}</span>
                  <Badge variant="outline" className="capitalize">{pm.project_role}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
