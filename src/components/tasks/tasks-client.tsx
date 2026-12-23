"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckSquare, LayoutGrid, List, Loader2, MessageSquare, Plus } from "lucide-react";
import {
  addTaskCommentAction,
  createTaskAction,
  updateTaskStatusAction,
} from "@/actions/projects";
import type { Task } from "@/types/phase2";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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

export interface TaskListItem extends Task {
  projectName: string;
  assigneeIds: string[];
  assigneeNames: string[];
  commentCount: number;
}

const STATUS_COLUMNS: { key: Task["status"]; label: string }[] = [
  { key: "todo", label: "To Do" },
  { key: "in_progress", label: "In Progress" },
  { key: "in_review", label: "In Review" },
  { key: "done", label: "Done" },
  { key: "blocked", label: "Blocked" },
];

export function TasksClient({
  tasks,
  projects,
  members,
  currentMembershipId,
  canCreate,
  canManage,
  initialProjectFilter = "all",
}: {
  tasks: TaskListItem[];
  projects: { id: string; name: string }[];
  members: { id: string; label: string }[];
  currentMembershipId: string;
  canCreate: boolean;
  canManage: boolean;
  initialProjectFilter?: string;
}) {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [projectFilter, setProjectFilter] = useState(initialProjectFilter);
  const [onlyMine, setOnlyMine] = useState(false);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [commentTask, setCommentTask] = useState<TaskListItem | null>(null);
  const [commentBody, setCommentBody] = useState("");
  const [sendingComment, setSendingComment] = useState(false);

  const [form, setForm] = useState({
    projectId: projects[0]?.id ?? "",
    title: "",
    description: "",
    priority: "medium" as Task["priority"],
    dueDate: "",
    assigneeIds: [currentMembershipId] as string[],
  });

  function toggleAssignee(id: string) {
    setForm((prev) => ({
      ...prev,
      assigneeIds: prev.assigneeIds.includes(id)
        ? prev.assigneeIds.filter((a) => a !== id)
        : [...prev.assigneeIds, id],
    }));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createTaskAction({
      projectId: form.projectId,
      title: form.title,
      description: form.description,
      status: "todo",
      priority: form.priority,
      dueDate: form.dueDate,
      assigneeMembershipIds: form.assigneeIds,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to create task");
      return;
    }
    toast.success("Task created");
    setCreateOpen(false);
    setForm({ ...form, title: "", description: "" });
    router.refresh();
  }

  async function handleStatusChange(taskId: string, status: Task["status"]) {
    const res = await updateTaskStatusAction(taskId, status);
    if (!res.success) {
      toast.error(res.error ?? "Cannot update task status");
      return;
    }
    router.refresh();
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentTask || !commentBody.trim()) return;
    setSendingComment(true);
    const res = await addTaskCommentAction(commentTask.id, commentBody);
    setSendingComment(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to post comment");
      return;
    }
    toast.success("Comment added");
    setCommentBody("");
    setCommentTask(null);
    router.refresh();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (projectFilter !== "all" && t.project_id !== projectFilter) return false;
      if (onlyMine && !t.assigneeIds.includes(currentMembershipId)) return false;
      if (!q) return true;
      return t.title.toLowerCase().includes(q) || t.projectName.toLowerCase().includes(q);
    });
  }, [tasks, projectFilter, onlyMine, search, currentMembershipId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Tasks</h1>
          <p className="text-sm text-muted-foreground">
            Kanban &amp; list tracking scoped to your authorized projects and assignments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
            <Button
              size="sm"
              variant={viewMode === "kanban" ? "secondary" : "ghost"}
              onClick={() => setViewMode("kanban")}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kanban
            </Button>
            <Button
              size="sm"
              variant={viewMode === "list" ? "secondary" : "ghost"}
              onClick={() => setViewMode("list")}
            >
              <List className="h-3.5 w-3.5" />
              List
            </Button>
          </div>

          {canCreate && projects.length > 0 ? (
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4" />
                  New Task
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create task</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreate} className="space-y-3">
                  <div className="space-y-1">
                    <Label>Project *</Label>
                    <Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Title *</Label>
                    <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Priority</Label>
                      <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Task["priority"] })}>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Due date</Label>
                      <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Description</Label>
                    <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  </div>
                  {canManage ? (
                    <div className="space-y-1.5">
                      <Label>Assignees</Label>
                      <div className="max-h-32 overflow-y-auto rounded-lg border border-border p-2 space-y-1.5">
                        {members.map((m) => (
                          <label key={m.id} className="flex items-center gap-2 text-xs cursor-pointer">
                            <Checkbox
                              checked={form.assigneeIds.includes(m.id)}
                              onCheckedChange={() => toggleAssignee(m.id)}
                            />
                            <span>{m.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <DialogFooter className="pt-2">
                    <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                    <Button type="submit" disabled={saving}>
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Create Task
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input placeholder="Search tasks..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
        <Select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="w-48">
          <option value="all">All Accessible Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <Checkbox checked={onlyMine} onCheckedChange={(c) => setOnlyMine(Boolean(c))} />
          <span>My Assigned Tasks</span>
        </label>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={CheckSquare} title="No tasks found" description="Create a task or adjust your project/assignee filters." />
      ) : viewMode === "kanban" ? (
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
          {STATUS_COLUMNS.map((col) => {
            const colTasks = filtered.filter((t) => t.status === col.key);
            return (
              <Card key={col.key}>
                <CardHeader className="p-3.5 pb-2 flex flex-row items-center justify-between">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {col.label}
                  </CardTitle>
                  <Badge variant="secondary">{colTasks.length}</Badge>
                </CardHeader>
                <CardContent className="p-3 pt-1 space-y-2.5">
                  {colTasks.map((task) => (
                    <div key={task.id} className="rounded-lg border border-border bg-background p-3 space-y-2">
                      <Link href={`/app/tasks/${task.id}`} className="block text-xs font-medium text-foreground hover:text-primary hover:underline">
                        {task.title}
                      </Link>
                      <div className="text-[11px] text-muted-foreground">{task.projectName}</div>
                      <div className="flex items-center justify-between gap-1">
                        <Badge variant={task.priority === "urgent" || task.priority === "high" ? "destructive" : "outline"} className="text-[10px]">
                          {task.priority}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => setCommentTask(task)}
                          className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <MessageSquare className="h-3 w-3" />
                          {task.commentCount}
                        </button>
                      </div>
                      <Select
                        value={task.status}
                        onChange={(e) => handleStatusChange(task.id, e.target.value as Task["status"])}
                        className="h-7 text-[11px]"
                      >
                        {STATUS_COLUMNS.map((s) => (
                          <option key={s.key} value={s.key}>{s.label}</option>
                        ))}
                      </Select>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="pt-6 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                  <th className="pb-3 pr-4">Task</th>
                  <th className="pb-3 pr-4">Project</th>
                  <th className="pb-3 pr-4">Priority</th>
                  <th className="pb-3 pr-4">Due Date</th>
                  <th className="pb-3 pr-4">Status</th>
                  <th className="pb-3 text-right">Comment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((task) => (
                  <tr key={task.id}>
                    <td className="py-3 pr-4 font-medium">{task.title}</td>
                    <td className="py-3 pr-4 text-muted-foreground">{task.projectName}</td>
                    <td className="py-3 pr-4">
                      <Badge variant={task.priority === "urgent" ? "destructive" : "secondary"}>{task.priority}</Badge>
                    </td>
                    <td className="py-3 pr-4 text-xs text-muted-foreground">{formatDate(task.due_date)}</td>
                    <td className="py-3 pr-4">
                      <Select
                        value={task.status}
                        onChange={(e) => handleStatusChange(task.id, e.target.value as Task["status"])}
                        className="h-8 w-32 text-xs"
                      >
                        {STATUS_COLUMNS.map((s) => (
                          <option key={s.key} value={s.key}>{s.label}</option>
                        ))}
                      </Select>
                    </td>
                    <td className="py-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => setCommentTask(task)}>
                        <MessageSquare className="h-3.5 w-3.5" />
                        {task.commentCount}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(commentTask)} onOpenChange={(o) => !o && setCommentTask(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add comment to {commentTask?.title}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddComment} className="space-y-3">
            <Textarea
              required
              placeholder="Write an update or question..."
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCommentTask(null)}>Cancel</Button>
              <Button type="submit" disabled={sendingComment}>
                {sendingComment ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Post Comment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
