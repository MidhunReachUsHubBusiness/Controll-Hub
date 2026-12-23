"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, BarChart3, Briefcase, Edit3, Plus } from "lucide-react";
import { archiveProjectAction } from "@/actions/projects";
import type { Project } from "@/types/phase2";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EmptyState } from "@/components/shared/empty-state";

export interface ProjectListItem extends Project {
  customerName: string | null;
}

export function ProjectsClient({
  projects,
  summary,
  canCreate,
  canUpdate,
  canArchive,
  canViewReports,
}: {
  projects: ProjectListItem[];
  summary: { total: number; active: number; completed: number; onHold: number; overdue: number };
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
  canViewReports: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<ProjectListItem | null>(null);

  async function confirmArchive() {
    if (!archiveTarget) return;
    const res = await archiveProjectAction(archiveTarget.id, !archiveTarget.is_archived);
    setArchiveTarget(null);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update archive state");
      return;
    }
    toast.success(archiveTarget.is_archived ? "Project restored" : "Project archived");
    router.refresh();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (Boolean(p.is_archived) !== showArchived) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (priorityFilter !== "all" && p.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.project_number.toLowerCase().includes(q) ||
        (p.customerName ?? "").toLowerCase().includes(q)
      );
    });
  }, [projects, search, statusFilter, priorityFilter, showArchived]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Projects</h1>
          <p className="text-sm text-muted-foreground">
            Internal initiatives and client engagements integrated with CRM &amp; Employees.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canViewReports ? (
            <Button variant="outline" asChild>
              <Link href="/app/projects/reports">
                <BarChart3 className="h-4 w-4" />
                Reports
              </Link>
            </Button>
          ) : null}
          {canCreate ? (
            <Button asChild>
              <Link href="/app/projects/new">
                <Plus className="h-4 w-4" />
                New Project
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 grid-cols-2 sm:grid-cols-5">
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Total</div><div className="text-xl font-bold">{summary.total}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Active</div><div className="text-xl font-bold text-emerald-600">{summary.active}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Completed</div><div className="text-xl font-bold">{summary.completed}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">On Hold</div><div className="text-xl font-bold">{summary.onHold}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Overdue</div><div className="text-xl font-bold text-destructive">{summary.overdue}</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle>{showArchived ? "Archived Projects" : "Projects"} ({filtered.length})</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Input placeholder="Search project or client..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-52" />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
              <option value="all">All Status</option>
              <option value="planning">Planning</option>
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
            <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="w-36">
              <option value="all">All Priority</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
            <Button variant="outline" size="sm" onClick={() => setShowArchived((s) => !s)}>
              {showArchived ? "View Active" : "View Archived"}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <EmptyState icon={Briefcase} title="No projects found" description="Create a project or adjust your filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Ref</th>
                    <th className="pb-3 pr-4">Project</th>
                    <th className="pb-3 pr-4">Type / Client</th>
                    <th className="pb-3 pr-4">Priority</th>
                    <th className="pb-3 pr-4">Progress</th>
                    <th className="pb-3 pr-4">Budget</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/40">
                      <td className="py-3 pr-4 font-mono text-xs text-muted-foreground">{p.project_number}</td>
                      <td className="py-3 pr-4">
                        <Link href={`/app/projects/${p.id}`} className="font-medium hover:text-primary hover:underline">
                          {p.name}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {p.start_date ? formatDate(p.start_date) : "—"} → {p.end_date ? formatDate(p.end_date) : "—"}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {p.project_type === "client" ? p.customerName || "Client" : "Internal"}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={p.priority === "urgent" || p.priority === "high" ? "destructive" : "outline"} className="text-[11px]">
                          {p.priority}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-16 rounded-full bg-muted overflow-hidden">
                            <div className="h-full bg-primary" style={{ width: `${p.progress}%` }} />
                          </div>
                          <span className="text-xs">{p.progress}%</span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs">{p.budget !== null ? formatCurrency(p.budget) : "—"}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={p.status === "active" ? "success" : p.status === "completed" ? "default" : "secondary"}>
                          {p.status.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button variant="outline" size="sm" asChild>
                            <Link href={`/app/projects/${p.id}`}>Open</Link>
                          </Button>
                          {canUpdate ? (
                            <Button variant="ghost" size="sm" asChild>
                              <Link href={`/app/projects/${p.id}/edit`}>
                                <Edit3 className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          ) : null}
                          {canArchive ? (
                            <Button variant="ghost" size="sm" onClick={() => setArchiveTarget(p)}>
                              <Archive className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={Boolean(archiveTarget)} onOpenChange={(o) => !o && setArchiveTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {archiveTarget?.is_archived ? "Restore project?" : "Archive project?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {archiveTarget?.is_archived
                ? `Restore "${archiveTarget.name}" back to active project lists.`
                : `Archive "${archiveTarget?.name}"? Historical milestones and activity logs remain preserved.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmArchive}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
