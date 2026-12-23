"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Edit3, IdCard, Plus, UserX } from "lucide-react";
import { deactivateEmployeeAction } from "@/actions/employees";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

export interface EmployeeListItem {
  id: string;
  employeeNumber: string;
  fullName: string;
  workEmail: string;
  jobTitle: string | null;
  departmentId: string | null;
  departmentName: string | null;
  employmentType: string;
  status: string;
  joiningDate: string;
  hasAuthAccount: boolean;
}

interface EmployeesClientProps {
  employees: EmployeeListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  departments: { id: string; name: string }[];
  jobTitles: string[];
  canCreate: boolean;
  canUpdate: boolean;
  canDeactivate: boolean;
}

export function EmployeesClient({
  employees,
  totalCount,
  page,
  pageSize,
  departments,
  jobTitles,
  canCreate,
  canUpdate,
  canDeactivate,
}: EmployeesClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get("q") ?? "");
  const [deactivateTarget, setDeactivateTarget] = useState<EmployeeListItem | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  function updateQuery(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "all") {
        params.delete(k);
      } else {
        params.set(k, v);
      }
    }
    if (!("page" in updates)) {
      params.delete("page");
    }
    router.push(`/app/employees?${params.toString()}`);
  }

  async function confirmDeactivate() {
    if (!deactivateTarget) return;
    setDeactivating(true);
    const res = await deactivateEmployeeAction(deactivateTarget.id);
    setDeactivating(false);
    setDeactivateTarget(null);
    if (!res.success) {
      toast.error(res.error ?? "Failed to deactivate employee");
      return;
    }
    toast.success("Employee deactivated");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Employee Directory
          </h1>
          <p className="text-sm text-muted-foreground">
            Server-paginated HR directory, reporting hierarchy, and account linking.
          </p>
        </div>

        {canCreate ? (
          <Button asChild>
            <Link href="/app/employees/new">
              <Plus className="h-4 w-4" />
              Add Employee
            </Link>
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Employees ({totalCount})</CardTitle>
              <CardDescription>Filter by department, job title, status, or type.</CardDescription>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateQuery({ q: searchInput.trim() });
              }}
              className="flex gap-2"
            >
              <Input
                placeholder="Search name, number, email..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-60"
              />
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>
          </div>

          <div className="flex flex-wrap gap-2">
            <Select
              value={searchParams.get("dept") ?? "all"}
              onChange={(e) => updateQuery({ dept: e.target.value })}
              className="w-44"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>

            <Select
              value={searchParams.get("title") ?? "all"}
              onChange={(e) => updateQuery({ title: e.target.value })}
              className="w-44"
            >
              <option value="all">All Job Titles</option>
              {jobTitles.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>

            <Select
              value={searchParams.get("status") ?? "all"}
              onChange={(e) => updateQuery({ status: e.target.value })}
              className="w-36"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="onboarding">Onboarding</option>
              <option value="on_leave">On Leave</option>
              <option value="terminated">Terminated</option>
            </Select>

            <Select
              value={searchParams.get("type") ?? "all"}
              onChange={(e) => updateQuery({ type: e.target.value })}
              className="w-36"
            >
              <option value="all">All Types</option>
              <option value="full_time">Full-time</option>
              <option value="part_time">Part-time</option>
              <option value="contract">Contract</option>
              <option value="intern">Intern</option>
            </Select>

            <Select
              value={searchParams.get("sort") ?? "employee_number"}
              onChange={(e) => updateQuery({ sort: e.target.value })}
              className="w-44"
            >
              <option value="employee_number">Sort: Employee #</option>
              <option value="first_name">Sort: Name (A–Z)</option>
              <option value="joining_date">Sort: Joining Date</option>
              <option value="status">Sort: Status</option>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {employees.length === 0 ? (
            <EmptyState
              icon={IdCard}
              title="No employees found"
              description="Try clearing your filters or add your first employee."
              action={
                canCreate ? (
                  <Button asChild>
                    <Link href="/app/employees/new">
                      <Plus className="h-4 w-4" />
                      Add Employee
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="pb-3 pr-4">ID</th>
                      <th className="pb-3 pr-4">Employee</th>
                      <th className="pb-3 pr-4">Title &amp; Department</th>
                      <th className="pb-3 pr-4">Type</th>
                      <th className="pb-3 pr-4">Status</th>
                      <th className="pb-3 pr-4">Joined</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {employees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-muted/40">
                        <td className="py-3.5 pr-4 font-mono text-xs text-muted-foreground">
                          {emp.employeeNumber}
                        </td>
                        <td className="py-3.5 pr-4">
                          <Link
                            href={`/app/employees/${emp.id}`}
                            className="font-medium text-foreground hover:text-primary hover:underline"
                          >
                            {emp.fullName}
                          </Link>
                          <div className="text-xs text-muted-foreground">{emp.workEmail}</div>
                        </td>
                        <td className="py-3.5 pr-4">
                          <div className="text-foreground">{emp.jobTitle || "—"}</div>
                          <div className="text-xs text-muted-foreground">
                            {emp.departmentName || "Unassigned"}
                          </div>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-muted-foreground capitalize">
                          {emp.employmentType.replace("_", " ")}
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge
                            variant={
                              emp.status === "active"
                                ? "success"
                                : emp.status === "terminated"
                                ? "destructive"
                                : "warning"
                            }
                          >
                            {emp.status.replace("_", " ")}
                          </Badge>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-muted-foreground">
                          {formatDate(emp.joiningDate)}
                        </td>
                        <td className="py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button variant="outline" size="sm" asChild>
                              <Link href={`/app/employees/${emp.id}`}>View</Link>
                            </Button>
                            {canUpdate ? (
                              <Button variant="ghost" size="sm" asChild>
                                <Link href={`/app/employees/${emp.id}/edit`}>
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Link>
                              </Button>
                            ) : null}
                            {canDeactivate && emp.status !== "terminated" ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setDeactivateTarget(emp)}
                                aria-label={`Deactivate ${emp.fullName}`}
                              >
                                <UserX className="h-3.5 w-3.5" />
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 ? (
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Page {page} of {totalPages} ({totalCount} total)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => updateQuery({ page: String(page - 1) })}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages}
                      onClick={() => updateQuery({ page: String(page + 1) })}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(o) => !o && setDeactivateTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate employee?</AlertDialogTitle>
            <AlertDialogDescription>
              This will mark <strong>{deactivateTarget?.fullName}</strong> as terminated and record
              an audit event. Historical records and audit logs remain preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deactivating}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deactivating}
              onClick={confirmDeactivate}
              className="bg-destructive text-destructive-foreground hover:bg-red-700"
            >
              {deactivating ? "Deactivating..." : "Deactivate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
