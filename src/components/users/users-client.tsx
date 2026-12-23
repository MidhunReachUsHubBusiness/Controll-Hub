"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, Mail, Plus, ShieldCheck, UserPlus, Users, XCircle } from "lucide-react";
import { inviteUserAction, revokeInvitationAction } from "@/actions/users";
import { inviteUserSchema, type InviteUserInput } from "@/lib/validations/users";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";

export interface MemberListItem {
  id: string;
  userId: string;
  fullName: string | null;
  email: string;
  jobTitle: string | null;
  status: string;
  departmentName: string | null;
  roles: { id: string; key: string; name: string }[];
  joinedAt: string;
}

export interface InvitationListItem {
  id: string;
  email: string;
  status: string;
  roleName: string;
  departmentName: string | null;
  expiresAt: string;
  createdAt: string;
}

interface UsersClientProps {
  members: MemberListItem[];
  invitations: InvitationListItem[];
  roles: { id: string; key: string; name: string }[];
  departments: { id: string; name: string }[];
  canInvite: boolean;
  canManage: boolean;
}

export function UsersClient({
  members,
  invitations,
  roles,
  departments,
  canInvite,
  canManage,
}: UsersClientProps) {
  const router = useRouter();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const defaultRoleId =
    roles.find((r) => r.key === "employee")?.id ?? roles[0]?.id ?? "";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteUserInput>({
    resolver: zodResolver(inviteUserSchema),
    defaultValues: {
      email: "",
      roleId: defaultRoleId,
      departmentId: "",
    },
  });

  async function onInvite(values: InviteUserInput) {
    const res = await inviteUserAction(values);
    if (!res.success) {
      toast.error(res.error ?? "Failed to send invitation");
      return;
    }
    toast.success(res.data?.note ?? "Invitation created");
    setInviteOpen(false);
    reset({ email: "", roleId: defaultRoleId, departmentId: "" });
    router.refresh();
  }

  async function handleRevoke(invitationId: string) {
    setRevokingId(invitationId);
    const res = await revokeInvitationAction(invitationId);
    setRevokingId(null);
    if (!res.success) {
      toast.error(res.error ?? "Could not revoke invitation");
      return;
    }
    toast.success("Invitation revoked");
    router.refresh();
  }

  const filteredMembers = members.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.email.toLowerCase().includes(q) ||
      (m.fullName ?? "").toLowerCase().includes(q) ||
      (m.departmentName ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Users &amp; Access
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage company team members, role assignments, and pending invitations.
          </p>
        </div>
        {canInvite ? (
          <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
            <DialogTrigger asChild>
              <Button>
                <UserPlus className="h-4 w-4" />
                Invite User
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Invite a team member</DialogTitle>
                <DialogDescription>
                  Send a secure workspace invitation via Supabase Auth.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit(onInvite)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="invite-email">Work email *</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    placeholder="colleague@company.com"
                    {...register("email")}
                  />
                  {errors.email ? (
                    <p className="text-xs text-destructive">{errors.email.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="invite-role">Role *</Label>
                  <Select id="invite-role" {...register("roleId")}>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                  {errors.roleId ? (
                    <p className="text-xs text-destructive">{errors.roleId.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="invite-dept">Department (optional)</Label>
                  <Select id="invite-dept" {...register("departmentId")}>
                    <option value="">No department assigned</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setInviteOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    Send Invitation
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Company Members ({members.length})</CardTitle>
            <CardDescription>Active and inactive users scoped to this workspace.</CardDescription>
          </div>
          <Input
            placeholder="Search by name, email, or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="sm:max-w-xs"
          />
        </CardHeader>
        <CardContent>
          {filteredMembers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No matching members"
              description="Try adjusting your search filter or invite a new team member."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">User</th>
                    <th className="pb-3 pr-4">Department</th>
                    <th className="pb-3 pr-4">Roles</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 pr-4">Joined</th>
                    {canManage ? <th className="pb-3 text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredMembers.map((member) => (
                    <tr key={member.id} className="hover:bg-muted/40">
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-foreground">
                          {member.fullName || member.email}
                        </div>
                        <div className="text-xs text-muted-foreground">{member.email}</div>
                      </td>
                      <td className="py-3.5 pr-4 text-muted-foreground">
                        {member.departmentName || "—"}
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {member.roles.map((r) => (
                            <Badge key={r.id} variant="secondary" className="gap-1">
                              <ShieldCheck className="h-3 w-3 text-primary" />
                              {r.name}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 pr-4">
                        <Badge
                          variant={
                            member.status === "active"
                              ? "success"
                              : member.status === "suspended"
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {member.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 pr-4 text-muted-foreground">
                        {formatDate(member.joinedAt)}
                      </td>
                      {canManage ? (
                        <td className="py-3.5 text-right">
                          <Button variant="outline" size="sm" asChild>
                            <Link href={`/app/users/${member.id}`}>Manage</Link>
                          </Button>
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

      <Card>
        <CardHeader>
          <CardTitle>Invitations ({invitations.length})</CardTitle>
          <CardDescription>
            Pending, accepted, and revoked invitations for this company.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {invitations.length === 0 ? (
            <EmptyState
              icon={Mail}
              title="No invitations yet"
              description="Invited users will appear here with their current acceptance status."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Email</th>
                    <th className="pb-3 pr-4">Role</th>
                    <th className="pb-3 pr-4">Department</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 pr-4">Expires</th>
                    {canInvite ? <th className="pb-3 text-right">Action</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {invitations.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-3 pr-4 font-medium text-foreground">{inv.email}</td>
                      <td className="py-3 pr-4 text-muted-foreground">{inv.roleName}</td>
                      <td className="py-3 pr-4 text-muted-foreground">
                        {inv.departmentName || "—"}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            inv.status === "accepted"
                              ? "success"
                              : inv.status === "pending"
                              ? "warning"
                              : "secondary"
                          }
                        >
                          {inv.status}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground">
                        {formatDate(inv.expiresAt)}
                      </td>
                      {canInvite ? (
                        <td className="py-3 text-right">
                          {inv.status === "pending" ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={revokingId === inv.id}
                              onClick={() => handleRevoke(inv.id)}
                              className="text-destructive hover:text-destructive"
                            >
                              {revokingId === inv.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5" />
                              )}
                              Revoke
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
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
    </div>
  );
}
