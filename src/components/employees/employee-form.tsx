"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { createEmployeeAction, updateEmployeeAction } from "@/actions/employees";
import { employeeSchema, type EmployeeInput } from "@/lib/validations/employees";
import type { Employee } from "@/types/phase2";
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

interface EmployeeFormProps {
  mode: "create" | "edit";
  employee?: Employee;
  suggestedNumber?: string;
  departments: { id: string; name: string }[];
  managers: { id: string; name: string }[];
  unlinkedMemberships: { id: string; label: string }[];
  canViewSensitive: boolean;
  canManageDepartment: boolean;
  canCreateDepartment: boolean;
  canManageReporting: boolean;
}

export function EmployeeForm({
  mode,
  employee,
  suggestedNumber = "EMP-001",
  departments,
  managers,
  unlinkedMemberships,
  canViewSensitive,
  canManageDepartment,
  canCreateDepartment,
  canManageReporting,
}: EmployeeFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeInput>({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      employeeNumber: employee?.employee_number ?? suggestedNumber,
      firstName: employee?.first_name ?? "",
      lastName: employee?.last_name ?? "",
      workEmail: employee?.work_email ?? "",
      personalEmail: employee?.personal_email ?? "",
      phone: employee?.phone ?? "",
      jobTitle: employee?.job_title ?? "",
      departmentId: employee?.department_id ?? departments[0]?.id ?? "",
      managerEmployeeId: employee?.manager_employee_id ?? "",
      membershipId: employee?.membership_id ?? "",
      employmentType: employee?.employment_type ?? "full_time",
      status: employee?.status ?? "active",
      joiningDate: employee?.joining_date ?? new Date().toISOString().slice(0, 10),
      probationEndDate: employee?.probation_end_date ?? "",
      terminationDate: employee?.termination_date ?? "",
      workLocation: employee?.work_location ?? "",
      emergencyContactName: employee?.emergency_contact_name ?? "",
      emergencyContactPhone: employee?.emergency_contact_phone ?? "",
      notes: employee?.notes ?? "",
    },
  });

  async function onSubmit(values: EmployeeInput) {
    setServerError(null);
    const res =
      mode === "create"
        ? await createEmployeeAction(values)
        : await updateEmployeeAction(employee!.id, values);

    if (!res.success) {
      setServerError(res.error ?? "Failed to save employee record.");
      return;
    }

    toast.success(mode === "create" ? "Employee created" : "Employee updated");
    const targetId = mode === "create" ? (res as { data?: { id: string } }).data?.id : employee!.id;
    router.push(targetId ? `/app/employees/${targetId}` : "/app/employees");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <Button variant="outline" size="sm" asChild>
        <Link href={employee ? `/app/employees/${employee.id}` : "/app/employees"}>
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>{mode === "create" ? "Add New Employee" : "Edit Employee"}</CardTitle>
          <CardDescription>
            Fields marked with <span className="text-destructive">*</span> are required.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {serverError ? (
              <div
                role="alert"
                className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
              >
                {serverError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="employeeNumber">Employee number *</Label>
              <Input id="employeeNumber" {...register("employeeNumber")} />
              {errors.employeeNumber ? (
                <p className="text-xs text-destructive">{errors.employeeNumber.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="workEmail">Work email *</Label>
              <Input id="workEmail" type="email" {...register("workEmail")} />
              {errors.workEmail ? (
                <p className="text-xs text-destructive">{errors.workEmail.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="firstName">First name *</Label>
              <Input id="firstName" {...register("firstName")} />
              {errors.firstName ? (
                <p className="text-xs text-destructive">{errors.firstName.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lastName">Last name *</Label>
              <Input id="lastName" {...register("lastName")} />
              {errors.lastName ? (
                <p className="text-xs text-destructive">{errors.lastName.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="jobTitle">Job title *</Label>
              <Input id="jobTitle" placeholder="Senior Backend Engineer" {...register("jobTitle")} />
              {errors.jobTitle ? (
                <p className="text-xs text-destructive">{errors.jobTitle.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="departmentId">Department *</Label>
              <Select
                id="departmentId"
                aria-invalid={Boolean(errors.departmentId)}
                aria-describedby={errors.departmentId ? "departmentId-error" : undefined}
                disabled={!canManageDepartment || departments.length === 0}
                {...register("departmentId")}
              >
                {departments.length === 0 ? (
                  <option value="">No departments available</option>
                ) : (
                  departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))
                )}
              </Select>
              {departments.length === 0 ? (
                canCreateDepartment ? (
                  <p className="text-xs text-muted-foreground">
                    No departments yet. <Link className="font-medium text-primary underline underline-offset-4" href="/app/departments">Create a department</Link> first.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No departments are available. Ask a workspace administrator to create one.
                  </p>
                )
              ) : null}
              {errors.departmentId ? (
                <p id="departmentId-error" className="text-xs text-destructive">{errors.departmentId.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="employmentType">Employment type *</Label>
              <Select id="employmentType" {...register("employmentType")}>
                <option value="full_time">Full-time</option>
                <option value="part_time">Part-time</option>
                <option value="contract">Contract</option>
                <option value="intern">Intern</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="status">Employment status *</Label>
              <Select id="status" {...register("status")}>
                <option value="active">Active</option>
                <option value="onboarding">Onboarding</option>
                <option value="on_leave">On Leave</option>
                <option value="terminated">Terminated</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="joiningDate">Joining date *</Label>
              <Input id="joiningDate" type="date" {...register("joiningDate")} />
              {errors.joiningDate ? (
                <p className="text-xs text-destructive">{errors.joiningDate.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="probationEndDate">Probation end date (optional)</Label>
              <Input id="probationEndDate" type="date" {...register("probationEndDate")} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="managerEmployeeId">Reporting manager (optional)</Label>
              <Select
                id="managerEmployeeId"
                disabled={!canManageReporting}
                {...register("managerEmployeeId")}
              >
                <option value="">No reporting manager</option>
                {managers
                  .filter((m) => m.id !== employee?.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="workLocation">Work location (optional)</Label>
              <Input id="workLocation" placeholder="Remote / San Francisco" {...register("workLocation")} />
            </div>

            {mode === "create" ? (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="membershipId">Link existing workspace account (optional)</Label>
                <Select id="membershipId" {...register("membershipId")}>
                  <option value="">None (can link or invite later)</option>
                  {unlinkedMemberships.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}

            {canViewSensitive ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="personalEmail">Personal email (restricted)</Label>
                  <Input id="personalEmail" type="email" {...register("personalEmail")} />
                  {errors.personalEmail ? (
                    <p className="text-xs text-destructive">{errors.personalEmail.message}</p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Phone number (restricted)</Label>
                  <Input id="phone" {...register("phone")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="emergencyContactName">Emergency contact name (restricted)</Label>
                  <Input id="emergencyContactName" {...register("emergencyContactName")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="emergencyContactPhone">Emergency contact phone (restricted)</Label>
                  <Input id="emergencyContactPhone" {...register("emergencyContactPhone")} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="notes">Confidential HR notes (restricted)</Label>
                  <Textarea id="notes" {...register("notes")} />
                </div>
              </>
            ) : null}
          </CardContent>
          <CardFooter className="flex justify-end gap-3 border-t border-border pt-6">
            <Button type="button" variant="outline" asChild>
              <Link href={employee ? `/app/employees/${employee.id}` : "/app/employees"}>
                Cancel
              </Link>
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {mode === "create" ? "Create Employee" : "Save Changes"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
