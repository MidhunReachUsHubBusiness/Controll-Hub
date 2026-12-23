"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Briefcase, Loader2, Plus } from "lucide-react";
import { createProjectAction } from "@/actions/projects";
import type { Project } from "@/types/phase2";
import { formatCurrency, formatDate } from "@/lib/utils";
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

export interface ProjectListItem extends Project {
  customerName: string | null;
}

export function ProjectsClient({
  projects,
  customers,
  members,
  canManage,
}: {
  projects: ProjectListItem[];
  customers: { id: string; name: string }[];
  members: { id: string; label: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    projectNumber: `PRJ-${(projects.length + 1).toString().padStart(3, "0")}`,
    name: "",
    description: "",
    projectType: "internal" as "internal" | "client",
    customerId: "",
    managerMembershipId: "",
    status: "active" as Project["status"],
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    budget: "",
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createProjectAction({
      projectNumber: form.projectNumber,
      name: form.name,
      description: form.description,
      projectType: form.projectType,
      customerId: form.customerId,
      managerMembershipId: form.managerMembershipId,
      status: form.status,
      startDate: form.startDate,
      endDate: form.endDate,
      budget: form.budget ? Number(form.budget) : null,
      progress: 0,
    });
    setSaving(false);

    if (!res.success) {
      toast.error(res.error ?? "Failed to create project");
      return;
    }
    toast.success("Project created");
    setOpen(false);
    router.refresh();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.project_number.toLowerCase().includes(q) ||
        (p.customerName ?? "").toLowerCase().includes(q)
      );
    });
  }, [projects, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Projects</h1>
          <p className="text-sm text-muted-foreground">
            Manage internal initiatives and client engagements with budgets and milestones.
          </p>
        </div>
        {canManage ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4" />
                New Project
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>Create project</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Project number *</Label>
                  <Input required value={form.projectNumber} onChange={(e) => setForm({ ...form, projectNumber: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Project type</Label>
                  <Select value={form.projectType} onChange={(e) => setForm({ ...form, projectType: e.target.value as "internal" | "client" })}>
                    <option value="internal">Internal</option>
                    <option value="client">Client</option>
                  </Select>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label>Project name *</Label>
                  <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                {form.projectType === "client" ? (
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Client / Customer</Label>
                    <Select value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}>
                      <option value="">Select customer...</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </Select>
                  </div>
                ) : null}
                <div className="space-y-1">
                  <Label>Project manager</Label>
                  <Select value={form.managerMembershipId} onChange={(e) => setForm({ ...form, managerMembershipId: e.target.value })}>
                    <option value="">Self (creator)</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Budget (USD)</Label>
                  <Input type="number" min={0} value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Start date</Label>
                  <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>End date</Label>
                  <Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label>Description</Label>
                  <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <DialogFooter className="sm:col-span-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Create Project
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Projects ({filtered.length})</CardTitle>
          <div className="flex gap-2">
            <Input placeholder="Search project..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-52" />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
              <option value="all">All Status</option>
              <option value="planning">Planning</option>
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <EmptyState icon={Briefcase} title="No projects found" description="Create a project to organize milestones, tasks, and time tracking." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Code</th>
                    <th className="pb-3 pr-4">Project</th>
                    <th className="pb-3 pr-4">Type / Client</th>
                    <th className="pb-3 pr-4">Progress</th>
                    <th className="pb-3 pr-4">Budget</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/40">
                      <td className="py-3 pr-4 font-mono text-xs text-muted-foreground">{p.project_number}</td>
                      <td className="py-3 pr-4">
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.start_date ? formatDate(p.start_date) : "—"} → {p.end_date ? formatDate(p.end_date) : "—"}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {p.project_type === "client" ? p.customerName || "Client" : "Internal"}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-20 rounded-full bg-muted overflow-hidden">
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
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/app/projects/${p.id}`}>Open</Link>
                        </Button>
                      </td>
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
