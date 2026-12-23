"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Activity,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Edit3,
  Loader2,
  MessageSquarePlus,
  Plus,
  Trash2,
  UserPlus,
} from "lucide-react";
import {
  addProjectMemberAction,
  createMilestoneAction,
  logProjectNoteAction,
  removeProjectMemberAction,
  updateMilestoneStatusAction,
  updateProjectAction,
} from "@/actions/projects";
import type { Project } from "@/types/phase2";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface MilestoneItem {
  id: string;
  title: string;
  due_date: string | null;
  status: "pending" | "in_progress" | "completed";
  ownerName: string | null;
}

interface MemberItem {
  id: string;
  membership_id: string;
  employee_id: string | null;
  name: string;
  project_role: string;
}

interface ActivityItem {
  id: string;
  activity_type: string;
  summary: string;
  details: string | null;
  created_at: string;
}

export function ProjectDetailClient({
  project,
  customer,
  managerName,
  milestones,
  projectMembers,
  availableEmployees,
  activities,
  canUpdate,
  canManageMembers,
  canManageMilestones,
  canViewCrmCustomer,
  canViewEmployees,
}: {
  project: Project;
  customer: { id: string; name: string } | null;
  managerName: string | null;
  milestones: MilestoneItem[];
  projectMembers: MemberItem[];
  availableEmployees: { id: string; membershipId: string; label: string }[];
  activities: ActivityItem[];
  canUpdate: boolean;
  canManageMembers: boolean;
  canManageMilestones: boolean;
  canViewCrmCustomer: boolean;
  canViewEmployees: boolean;
}) {
  const router = useRouter();
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDue, setMilestoneDue] = useState("");
  const [addingMilestone, setAddingMilestone] = useState(false);

  const [newEmpId, setNewEmpId] = useState(availableEmployees[0]?.id ?? "");
  const [newRole, setNewRole] = useState<"lead" | "member" | "viewer">("member");
  const [addingMember, setAddingMember] = useState(false);

  const [noteSummary, setNoteSummary] = useState("");
  const [noteDetails, setNoteDetails] = useState("");
  const [addingNote, setAddingNote] = useState(false);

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
    const emp = availableEmployees.find((e) => e.id === newEmpId);
    if (!emp) return;
    setAddingMember(true);
    const res = await addProjectMemberAction(project.id, emp.membershipId, newRole, emp.id);
    setAddingMember(false);
    if (!res.success) {
      toast.error(res.error ?? "Could not add member");
      return;
    }
    toast.success("Team member added");
    router.refresh();
  }

  async function handleRemoveMember(memberId: string) {
    const res = await removeProjectMemberAction(project.id, memberId);
    if (!res.success) {
      toast.error(res.error ?? "Could not remove member");
      return;
    }
    toast.success("Team member removed");
    router.refresh();
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteSummary.trim()) return;
    setAddingNote(true);
    const res = await logProjectNoteAction(project.id, noteSummary, noteDetails);
    setAddingNote(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to add note");
      return;
    }
    setNoteSummary("");
    setNoteDetails("");
    toast.success("Note added");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" asChild>
          <Link href="/app/projects">
            <ArrowLeft className="h-4 w-4" />
            Back to Projects
          </Link>
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/app/projects/${project.id}/milestones`}>Milestones</Link>
          </Button>
          {canUpdate ? (
            <Button size="sm" asChild>
              <Link href={`/app/projects/${project.id}/edit`}>
                <Edit3 className="h-3.5 w-3.5" />
                Edit Project
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs font-mono text-muted-foreground">{project.project_number}</div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{project.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span>Manager: {managerName || "Unassigned"}</span>
            {project.project_type === "client" && customer ? (
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5" />
                {canViewCrmCustomer ? (
                  <Link href={`/app/crm/customers/${customer.id}`} className="text-primary hover:underline">
                    {customer.name}
                  </Link>
                ) : (
                  customer.name
                )}
              </span>
            ) : (
              <span>Internal Project</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={project.priority === "urgent" || project.priority === "high" ? "destructive" : "outline"}>
            {project.priority}
          </Badge>
          <Badge variant={project.status === "active" ? "success" : "secondary"}>
            {project.status.replace("_", " ")}
          </Badge>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Progress</div><div className="text-xl font-bold">{project.progress}%</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Budget</div><div className="text-xl font-bold">{project.budget !== null ? formatCurrency(project.budget) : "—"}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Est. Cost</div><div className="text-xl font-bold">{project.estimated_cost !== null ? formatCurrency(project.estimated_cost) : "—"}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Target End</div><div className="text-xl font-bold">{formatDate(project.end_date)}</div></CardContent></Card>
      </div>

      {canUpdate ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Quick Progress Update</CardTitle>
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
        {/* Milestones */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Milestones ({milestones.length})</CardTitle>
              <CardDescription>Key delivery checkpoints.</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/app/projects/${project.id}/milestones`}>Manage All</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManageMilestones ? (
              <form onSubmit={handleAddMilestone} className="flex gap-2">
                <Input placeholder="Milestone title" value={milestoneTitle} onChange={(e) => setMilestoneTitle(e.target.value)} required />
                <Input type="date" value={milestoneDue} onChange={(e) => setMilestoneDue(e.target.value)} className="w-36" />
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
                        Due: {m.due_date ? formatDate(m.due_date) : "—"} {m.ownerName ? `· ${m.ownerName}` : ""}
                      </div>
                    </div>
                    {canManageMilestones ? (
                      <Button size="sm" variant={m.status === "completed" ? "secondary" : "outline"} onClick={() => handleMilestoneToggle(m)}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {m.status === "completed" ? "Done" : "Complete"}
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

        {/* Project Team */}
        <Card>
          <CardHeader>
            <CardTitle>Project Team ({projectMembers.length})</CardTitle>
            <CardDescription>Employees assigned to this project.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManageMembers && availableEmployees.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                <Select value={newEmpId} onChange={(e) => setNewEmpId(e.target.value)} className="flex-1 min-w-[160px]">
                  {availableEmployees.map((e) => (
                    <option key={e.id} value={e.id}>{e.label}</option>
                  ))}
                </Select>
                <Select value={newRole} onChange={(e) => setNewRole(e.target.value as typeof newRole)} className="w-28">
                  <option value="lead">Lead</option>
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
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
                  <div>
                    {pm.employee_id && canViewEmployees ? (
                      <Link href={`/app/employees/${pm.employee_id}`} className="font-medium hover:text-primary hover:underline">
                        {pm.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{pm.name}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="capitalize">{pm.project_role}</Badge>
                    {canManageMembers ? (
                      <Button variant="ghost" size="icon" onClick={() => handleRemoveMember(pm.id)} aria-label="Remove member">
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Notes & Activity History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Notes &amp; Activity History
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {canUpdate ? (
            <form onSubmit={handleAddNote} className="space-y-2">
              <Input required placeholder="Add project update or note..." value={noteSummary} onChange={(e) => setNoteSummary(e.target.value)} />
              <Textarea placeholder="Optional details..." value={noteDetails} onChange={(e) => setNoteDetails(e.target.value)} />
              <Button type="submit" size="sm" disabled={addingNote}>
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Post Note
              </Button>
            </form>
          ) : null}

          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No project activity recorded yet.</p>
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
