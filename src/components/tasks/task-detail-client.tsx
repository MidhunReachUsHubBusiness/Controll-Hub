"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckSquare, Loader2, MessageSquarePlus, Plus } from "lucide-react";
import {
  addTaskChecklistItemAction,
  addTaskCommentAction,
  toggleTaskChecklistItemAction,
  updateTaskStatusAction,
} from "@/actions/projects";
import type { Task } from "@/types/phase2";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function TaskDetailClient({
  task,
  projectName,
  checklists,
  subtasks,
  comments,
  canUpdate,
}: {
  task: Task;
  projectName: string;
  checklists: { id: string; title: string; is_completed: boolean }[];
  subtasks: { id: string; title: string; status: string }[];
  comments: { id: string; body: string; authorName: string; created_at: string }[];
  canUpdate: boolean;
}) {
  const router = useRouter();
  const [newChecklist, setNewChecklist] = useState("");
  const [addingCheck, setAddingCheck] = useState(false);
  const [comment, setComment] = useState("");
  const [posting, setPosting] = useState(false);

  async function handleStatus(status: Task["status"]) {
    const res = await updateTaskStatusAction(task.id, status);
    if (!res.success) {
      toast.error(res.error ?? "Could not update status");
      return;
    }
    toast.success("Status updated");
    router.refresh();
  }

  async function handleAddChecklist(e: React.FormEvent) {
    e.preventDefault();
    if (!newChecklist.trim()) return;
    setAddingCheck(true);
    const res = await addTaskChecklistItemAction(task.id, newChecklist);
    setAddingCheck(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to add checklist item");
      return;
    }
    setNewChecklist("");
    router.refresh();
  }

  async function handleToggleCheck(id: string, current: boolean) {
    const res = await toggleTaskChecklistItemAction(id, task.id, !current);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update checklist");
      return;
    }
    router.refresh();
  }

  async function handleComment(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    setPosting(true);
    const res = await addTaskCommentAction(task.id, comment);
    setPosting(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to post comment");
      return;
    }
    setComment("");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" asChild>
          <Link href="/app/tasks">
            <ArrowLeft className="h-4 w-4" />
            Back to Tasks
          </Link>
        </Button>
        {canUpdate ? (
          <Select value={task.status} onChange={(e) => handleStatus(e.target.value as Task["status"])} className="w-36 h-9">
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="in_review">In Review</option>
            <option value="done">Done</option>
            <option value="blocked">Blocked</option>
          </Select>
        ) : (
          <Badge variant="secondary">{task.status}</Badge>
        )}
      </div>

      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{task.title}</h1>
          <Badge variant={task.priority === "urgent" || task.priority === "high" ? "destructive" : "outline"}>
            {task.priority}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Project: {projectName} · Due: {formatDate(task.due_date)}
        </p>
        {task.description ? <p className="mt-3 text-sm text-foreground">{task.description}</p> : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckSquare className="h-4 w-4 text-primary" />
              Checklist ({checklists.filter((c) => c.is_completed).length}/{checklists.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {canUpdate ? (
              <form onSubmit={handleAddChecklist} className="flex gap-2">
                <Input placeholder="Add checklist item..." value={newChecklist} onChange={(e) => setNewChecklist(e.target.value)} />
                <Button type="submit" size="icon" disabled={addingCheck}>
                  {addingCheck ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                </Button>
              </form>
            ) : null}
            <div className="space-y-2">
              {checklists.map((c) => (
                <label key={c.id} className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <Checkbox
                    checked={c.is_completed}
                    disabled={!canUpdate}
                    onCheckedChange={() => handleToggleCheck(c.id, c.is_completed)}
                  />
                  <span className={c.is_completed ? "line-through text-muted-foreground" : ""}>{c.title}</span>
                </label>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Subtasks ({subtasks.length})</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {subtasks.length === 0 ? (
              <p className="text-muted-foreground">No subtasks.</p>
            ) : (
              subtasks.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2">
                  <Link href={`/app/tasks/${s.id}`} className="font-medium hover:text-primary hover:underline">
                    {s.title}
                  </Link>
                  <Badge variant="outline">{s.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Comments ({comments.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {canUpdate ? (
            <form onSubmit={handleComment} className="space-y-2">
              <Textarea required placeholder="Write a comment..." value={comment} onChange={(e) => setComment(e.target.value)} />
              <Button type="submit" size="sm" disabled={posting}>
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Post Comment
              </Button>
            </form>
          ) : null}
          <div className="divide-y divide-border text-sm">
            {comments.map((c) => (
              <div key={c.id} className="py-2.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{c.authorName}</span>
                  <span>{formatDate(c.created_at, true)}</span>
                </div>
                <p className="mt-1">{c.body}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
