"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Edit3, FolderKanban, Loader2, Plus, Power } from "lucide-react";
import {
  createDepartmentAction,
  toggleDepartmentStatusAction,
  updateDepartmentAction,
} from "@/actions/departments";
import { departmentSchema, type DepartmentInput } from "@/lib/validations/departments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";

export interface DepartmentItem {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  managerMembershipId: string | null;
  managerName: string | null;
  status: "active" | "inactive";
  memberCount: number;
}

interface DepartmentsClientProps {
  departments: DepartmentItem[];
  activeMembers: { membershipId: string; label: string }[];
  canManage: boolean;
}

export function DepartmentsClient({
  departments,
  activeMembers,
  canManage,
}: DepartmentsClientProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DepartmentItem | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DepartmentInput>({
    resolver: zodResolver(departmentSchema),
    defaultValues: {
      name: "",
      code: "",
      description: "",
      managerMembershipId: "",
      status: "active",
    },
  });

  function openCreate() {
    setEditing(null);
    reset({
      name: "",
      code: "",
      description: "",
      managerMembershipId: "",
      status: "active",
    });
    setModalOpen(true);
  }

  function openEdit(dept: DepartmentItem) {
    setEditing(dept);
    reset({
      name: dept.name,
      code: dept.code ?? "",
      description: dept.description ?? "",
      managerMembershipId: dept.managerMembershipId ?? "",
      status: dept.status,
    });
    setModalOpen(true);
  }

  async function onSubmit(values: DepartmentInput) {
    const res = editing
      ? await updateDepartmentAction(editing.id, values)
      : await createDepartmentAction(values);

    if (!res.success) {
      toast.error(res.error ?? "Failed to save department");
      return;
    }

    toast.success(editing ? "Department updated" : "Department created");
    setModalOpen(false);
    router.refresh();
  }

  async function handleToggleStatus(dept: DepartmentItem) {
    const nextStatus = dept.status === "active" ? "inactive" : "active";
    setTogglingId(dept.id);
    const res = await toggleDepartmentStatusAction(dept.id, nextStatus);
    setTogglingId(null);

    if (!res.success) {
      toast.error(res.error ?? "Could not change department status");
      return;
    }

    toast.success(`Department ${nextStatus === "active" ? "activated" : "deactivated"}`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Departments</h1>
          <p className="text-sm text-muted-foreground">
            Organize engineering, product, operations, and business units with assigned managers.
          </p>
        </div>
        {canManage ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New Department
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Organization Units ({departments.length})</CardTitle>
          <CardDescription>
            Departments are safely deactivated rather than deleted to preserve member history.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {departments.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No departments created"
              description="Create your first department (e.g. Engineering, Product, QA) to organize your team."
              action={
                canManage ? (
                  <Button onClick={openCreate}>
                    <Plus className="h-4 w-4" />
                    Create Department
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Department</th>
                    <th className="pb-3 pr-4">Code</th>
                    <th className="pb-3 pr-4">Manager</th>
                    <th className="pb-3 pr-4">Members</th>
                    <th className="pb-3 pr-4">Status</th>
                    {canManage ? <th className="pb-3 text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {departments.map((dept) => (
                    <tr key={dept.id} className="hover:bg-muted/40">
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-foreground">{dept.name}</div>
                        {dept.description ? (
                          <div className="text-xs text-muted-foreground line-clamp-1">
                            {dept.description}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-xs text-muted-foreground">
                        {dept.code || "—"}
                      </td>
                      <td className="py-3.5 pr-4 text-muted-foreground">
                        {dept.managerName || "Unassigned"}
                      </td>
                      <td className="py-3.5 pr-4 text-muted-foreground">{dept.memberCount}</td>
                      <td className="py-3.5 pr-4">
                        <Badge variant={dept.status === "active" ? "success" : "secondary"}>
                          {dept.status}
                        </Badge>
                      </td>
                      {canManage ? (
                        <td className="py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEdit(dept)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={togglingId === dept.id}
                              onClick={() => handleToggleStatus(dept)}
                            >
                              {togglingId === dept.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Power className="h-3.5 w-3.5" />
                              )}
                              {dept.status === "active" ? "Deactivate" : "Activate"}
                            </Button>
                          </div>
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

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit department" : "Create department"}</DialogTitle>
            <DialogDescription>
              Department managers must be active members of this company workspace.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="dept-name">Department name *</Label>
                <Input id="dept-name" placeholder="Platform Engineering" {...register("name")} />
                {errors.name ? (
                  <p className="text-xs text-destructive">{errors.name.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dept-code">Code (optional)</Label>
                <Input id="dept-code" placeholder="ENG-PLAT" {...register("code")} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dept-manager">Department manager</Label>
              <Select id="dept-manager" {...register("managerMembershipId")}>
                <option value="">No manager assigned</option>
                {activeMembers.map((m) => (
                  <option key={m.membershipId} value={m.membershipId}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dept-desc">Description</Label>
              <Textarea
                id="dept-desc"
                placeholder="Core infrastructure, reliability, and internal tooling..."
                {...register("description")}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {editing ? "Save Changes" : "Create Department"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
