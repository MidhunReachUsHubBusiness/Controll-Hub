"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { updateMembershipAction } from "@/actions/users";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

interface UserDetailClientProps {
  member: {
    id: string;
    fullName: string | null;
    email: string;
    jobTitle: string | null;
    status: "active" | "inactive" | "suspended";
    departmentId: string | null;
    joinedAt: string;
    roleIds: string[];
  };
  roles: { id: string; key: string; name: string; description: string | null }[];
  departments: { id: string; name: string }[];
  actorIsOwner: boolean;
}

export function UserDetailClient({
  member,
  roles,
  departments,
  actorIsOwner,
}: UserDetailClientProps) {
  const router = useRouter();
  const [jobTitle, setJobTitle] = useState(member.jobTitle ?? "");
  const [departmentId, setDepartmentId] = useState(member.departmentId ?? "");
  const [status, setStatus] = useState<"active" | "inactive" | "suspended">(member.status);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>(member.roleIds);
  const [saving, setSaving] = useState(false);

  function toggleRole(roleId: string) {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (selectedRoleIds.length === 0) {
      toast.error("At least one role must be assigned.");
      return;
    }

    setSaving(true);
    const res = await updateMembershipAction({
      membershipId: member.id,
      jobTitle: jobTitle.trim() || null,
      departmentId: departmentId || null,
      status,
      roleIds: selectedRoleIds,
    });
    setSaving(false);

    if (!res.success) {
      toast.error(res.error ?? "Failed to update membership");
      return;
    }

    toast.success("Member access updated");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" asChild>
          <Link href="/app/users">
            <ArrowLeft className="h-4 w-4" />
            Back to Users
          </Link>
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {member.fullName || member.email}
          </h1>
          <p className="text-sm text-muted-foreground">
            {member.email} · Joined {formatDate(member.joinedAt)}
          </p>
        </div>
        <Badge
          variant={
            status === "active"
              ? "success"
              : status === "suspended"
              ? "destructive"
              : "secondary"
          }
        >
          {status}
        </Badge>
      </div>

      <form onSubmit={handleSave}>
        <Card>
          <CardHeader>
            <CardTitle>Membership &amp; Access Controls</CardTitle>
            <CardDescription>
              Update department assignment, membership status, and workspace roles.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="jobTitle">Job title</Label>
                <Input
                  id="jobTitle"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Senior Software Engineer"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="status">Membership status</Label>
                <Select
                  id="status"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as "active" | "inactive" | "suspended")
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="departmentId">Department</Label>
                <Select
                  id="departmentId"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                >
                  <option value="">No department assigned</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-3">
              <Label>Assigned Roles *</Label>
              <div className="grid gap-3 sm:grid-cols-2">
                {roles.map((role) => {
                  const isOwnerRole = role.key === "company_owner";
                  const disabled = isOwnerRole && !actorIsOwner;
                  const checked = selectedRoleIds.includes(role.id);

                  return (
                    <label
                      key={role.id}
                      className="flex items-start gap-3 rounded-lg border border-border bg-background/60 p-3 cursor-pointer"
                    >
                      <Checkbox
                        checked={checked}
                        disabled={disabled}
                        onCheckedChange={() => toggleRole(role.id)}
                        className="mt-0.5"
                      />
                      <div className="space-y-0.5">
                        <div className="text-sm font-medium text-foreground">{role.name}</div>
                        {role.description ? (
                          <p className="text-xs text-muted-foreground">{role.description}</p>
                        ) : null}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-end border-t border-border pt-6">
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Changes
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
