"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { createProjectAction, updateProjectFullAction } from "@/actions/projects";
import { projectSchema, type ProjectInput } from "@/lib/validations/projects";
import type { Project } from "@/types/phase2";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface ProjectFormProps {
  mode: "create" | "edit";
  project?: Project;
  suggestedNumber?: string;
  customers: { id: string; name: string }[];
  employees: { id: string; label: string }[];
}

export function ProjectForm({
  mode,
  project,
  suggestedNumber = "PRJ-001",
  customers,
  employees,
}: ProjectFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ProjectInput>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      projectNumber: project?.project_number ?? suggestedNumber,
      name: project?.name ?? "",
      description: project?.description ?? "",
      projectType: project?.project_type ?? "internal",
      customerId: project?.customer_id ?? "",
      managerEmployeeId: project?.manager_employee_id ?? "",
      status: project?.status ?? "planning",
      priority: project?.priority ?? "medium",
      startDate: project?.start_date ?? new Date().toISOString().slice(0, 10),
      endDate: project?.end_date ?? "",
      budget: project?.budget ?? null,
      estimatedCost: project?.estimated_cost ?? null,
      progress: project?.progress ?? 0,
      notes: project?.notes ?? "",
    },
  });

  const projectType = watch("projectType");

  async function onSubmit(values: ProjectInput) {
    setServerError(null);
    const res =
      mode === "create"
        ? await createProjectAction(values)
        : await updateProjectFullAction(project!.id, values);

    if (!res.success) {
      setServerError(res.error ?? "Failed to save project.");
      return;
    }

    toast.success(mode === "create" ? "Project created" : "Project updated");
    const targetId = mode === "create" ? (res as { data?: { id: string } }).data?.id : project!.id;
    router.push(targetId ? `/app/projects/${targetId}` : "/app/projects");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <Button variant="outline" size="sm" asChild>
        <Link href={project ? `/app/projects/${project.id}` : "/app/projects"}>
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>{mode === "create" ? "Create Project" : "Edit Project"}</CardTitle>
          <CardDescription>
            Configure project scope, CRM customer association, manager, dates, and budget.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {serverError ? (
              <div role="alert" className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                {serverError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="projectNumber">Reference number *</Label>
              <Input id="projectNumber" {...register("projectNumber")} />
              {errors.projectNumber ? <p className="text-xs text-destructive">{errors.projectNumber.message}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="projectType">Project type *</Label>
              <Select id="projectType" {...register("projectType")}>
                <option value="internal">Internal</option>
                <option value="client">Client</option>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="name">Project name *</Label>
              <Input id="name" placeholder="Cloud Migration Phase 1" {...register("name")} />
              {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
            </div>

            {projectType === "client" ? (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="customerId">Linked CRM Customer</Label>
                <Select id="customerId" {...register("customerId")}>
                  <option value="">Select a customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="status">Status *</Label>
              <Select id="status" {...register("status")}>
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="priority">Priority *</Label>
              <Select id="priority" {...register("priority")}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="managerEmployeeId">Project manager (optional)</Label>
              <Select id="managerEmployeeId" {...register("managerEmployeeId")}>
                <option value="">Unassigned</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.label}</option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="progress">Progress (%)</Label>
              <Input
                id="progress"
                type="number"
                min={0}
                max={100}
                {...register("progress", { valueAsNumber: true })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="startDate">Start date (optional)</Label>
              <Input id="startDate" type="date" {...register("startDate")} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="endDate">End date (optional)</Label>
              <Input id="endDate" type="date" {...register("endDate")} />
              {errors.endDate ? <p className="text-xs text-destructive">{errors.endDate.message}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="budget">Budget (USD, optional)</Label>
              <Input
                id="budget"
                type="number"
                min={0}
                {...register("budget", { setValueAs: (v) => (v === "" ? null : Number(v)) })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="estimatedCost">Estimated cost (USD, optional)</Label>
              <Input
                id="estimatedCost"
                type="number"
                min={0}
                {...register("estimatedCost", { setValueAs: (v) => (v === "" ? null : Number(v)) })}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="description">Description (optional)</Label>
              <Textarea id="description" {...register("description")} />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="notes">Internal notes (optional)</Label>
              <Textarea id="notes" {...register("notes")} />
            </div>
          </CardContent>
          <CardFooter className="flex justify-end gap-3 border-t border-border pt-6">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {mode === "create" ? "Create Project" : "Save Changes"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
