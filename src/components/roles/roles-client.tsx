"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, Lock, Plus, Save, Shield } from "lucide-react";
import { createRoleAction, updateRolePermissionsAction } from "@/actions/roles";
import { createRoleSchema, type CreateRoleInput } from "@/lib/validations/roles";
import type { Permission } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export interface RoleWithPermissions {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissionIds: string[];
}

interface RolesClientProps {
  roles: RoleWithPermissions[];
  permissions: Permission[];
  canManage: boolean;
}

export function RolesClient({ roles, permissions, canManage }: RolesClientProps) {
  const router = useRouter();
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id ?? "");
  const [createOpen, setCreateOpen] = useState(false);
  const [savingMatrix, setSavingMatrix] = useState(false);

  const selectedRole = roles.find((r) => r.id === selectedRoleId) ?? roles[0];
  const [draftPermIds, setDraftPermIds] = useState<string[]>(
    selectedRole?.permissionIds ?? []
  );

  function selectRole(role: RoleWithPermissions) {
    setSelectedRoleId(role.id);
    setDraftPermIds(role.permissionIds);
  }

  function togglePermission(permId: string) {
    setDraftPermIds((prev) =>
      prev.includes(permId) ? prev.filter((id) => id !== permId) : [...prev, permId]
    );
  }

  async function handleSavePermissions() {
    if (!selectedRole) return;
    setSavingMatrix(true);
    const res = await updateRolePermissionsAction({
      roleId: selectedRole.id,
      permissionIds: draftPermIds,
    });
    setSavingMatrix(false);

    if (!res.success) {
      toast.error(res.error ?? "Failed to update role permissions");
      return;
    }

    toast.success(`Updated permissions for ${selectedRole.name}`);
    router.refresh();
  }

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateRoleInput>({
    resolver: zodResolver(createRoleSchema),
    defaultValues: {
      name: "",
      key: "",
      description: "",
      permissionIds: [],
    },
  });

  const newRolePermIds = watch("permissionIds");

  function toggleNewRolePerm(permId: string) {
    const current = newRolePermIds ?? [];
    const next = current.includes(permId)
      ? current.filter((id) => id !== permId)
      : [...current, permId];
    setValue("permissionIds", next, { shouldValidate: true });
  }

  async function onCreateRole(values: CreateRoleInput) {
    const res = await createRoleAction(values);
    if (!res.success) {
      toast.error(res.error ?? "Failed to create role");
      return;
    }

    toast.success("Custom role created");
    setCreateOpen(false);
    reset({ name: "", key: "", description: "", permissionIds: [] });
    if (res.data?.id) {
      setSelectedRoleId(res.data.id);
      setDraftPermIds(values.permissionIds);
    }
    router.refresh();
  }

  const groupedPermissions = permissions.reduce<Record<string, Permission[]>>((acc, perm) => {
    const cat = perm.category;
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(perm);
    return acc;
  }, {});

  const isOwnerRole = selectedRole?.key === "company_owner";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Roles &amp; Permissions
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure tenant-scoped roles and permission matrices. Platform privileges are
            strictly isolated.
          </p>
        </div>

        {canManage ? (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4" />
                Create Custom Role
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Create custom role</DialogTitle>
                <DialogDescription>
                  Define a new role scoped strictly to this company workspace.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit(onCreateRole)} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="role-name">Role name *</Label>
                    <Input id="role-name" placeholder="Security Auditor" {...register("name")} />
                    {errors.name ? (
                      <p className="text-xs text-destructive">{errors.name.message}</p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="role-key">Role key *</Label>
                    <Input id="role-key" placeholder="security_auditor" {...register("key")} />
                    {errors.key ? (
                      <p className="text-xs text-destructive">{errors.key.message}</p>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="role-desc">Description</Label>
                  <Textarea
                    id="role-desc"
                    placeholder="Read-only access to audit trails and compliance settings"
                    {...register("description")}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Permissions *</Label>
                  <div className="grid gap-2 sm:grid-cols-2 max-h-56 overflow-y-auto rounded-lg border border-border p-3">
                    {permissions.map((p) => (
                      <label key={p.id} className="flex items-start gap-2 text-xs cursor-pointer">
                        <Checkbox
                          checked={(newRolePermIds ?? []).includes(p.id)}
                          onCheckedChange={() => toggleNewRolePerm(p.id)}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="font-medium text-foreground">{p.name}</span>
                          <span className="block text-muted-foreground">{p.key}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  {errors.permissionIds ? (
                    <p className="text-xs text-destructive">{errors.permissionIds.message}</p>
                  ) : null}
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Create Role
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-2">
          {roles.map((role) => {
            const active = role.id === selectedRole?.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => selectRole(role)}
                className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  active
                    ? "border-primary bg-primary/5"
                    : "border-border bg-card hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-sm text-foreground flex items-center gap-2">
                    <Shield className="h-4 w-4 text-primary" />
                    {role.name}
                  </span>
                  <Badge variant={role.isSystem ? "secondary" : "outline"}>
                    {role.isSystem ? "System" : "Custom"}
                  </Badge>
                </div>
                {role.description ? (
                  <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2">
                    {role.description}
                  </p>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8">
          {selectedRole ? (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle>{selectedRole.name}</CardTitle>
                    <CardDescription>
                      {selectedRole.description || `Role key: ${selectedRole.key}`}
                    </CardDescription>
                  </div>
                  {isOwnerRole ? (
                    <Badge variant="secondary" className="gap-1">
                      <Lock className="h-3 w-3" />
                      Owner Locked
                    </Badge>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {Object.entries(groupedPermissions).map(([category, perms]) => (
                  <div key={category} className="space-y-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {category}
                    </h4>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {perms.map((perm) => {
                        const checked = draftPermIds.includes(perm.id);
                        return (
                          <label
                            key={perm.id}
                            className="flex items-start gap-3 rounded-lg border border-border bg-background/50 p-3 cursor-pointer"
                          >
                            <Checkbox
                              checked={checked}
                              disabled={!canManage || isOwnerRole}
                              onCheckedChange={() => togglePermission(perm.id)}
                              className="mt-0.5"
                            />
                            <div className="space-y-0.5">
                              <div className="text-sm font-medium text-foreground">{perm.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {perm.description}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </CardContent>
              {canManage && !isOwnerRole ? (
                <CardFooter className="flex justify-end border-t border-border pt-6">
                  <Button onClick={handleSavePermissions} disabled={savingMatrix}>
                    {savingMatrix ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Permission Matrix
                  </Button>
                </CardFooter>
              ) : null}
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
