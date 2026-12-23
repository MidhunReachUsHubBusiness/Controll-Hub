"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Activity,
  ArrowLeft,
  Edit3,
  FileText,
  Link2,
  Loader2,
  MailPlus,
  Plus,
  Save,
  Trash2,
  Users,
} from "lucide-react";
import {
  addEmployeeDocumentMetadataAction,
  deleteEmployeeDocumentMetadataAction,
  inviteEmployeeAction,
  linkEmployeeAccountAction,
  updateMyEmployeeProfileAction,
} from "@/actions/employees";
import type { Employee } from "@/types/phase2";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface DocMetaItem {
  id: string;
  title: string;
  document_type: string;
  reference_code: string | null;
  issued_at: string | null;
}

interface AuditItem {
  id: string;
  action: string;
  actor_email: string | null;
  created_at: string;
}

interface EmployeeDetailClientProps {
  employee: Employee;
  departmentName: string | null;
  manager: { id: string; name: string; title: string | null } | null;
  directReports: { id: string; name: string; title: string | null; status: string }[];
  linkedAccountEmail: string | null;
  unlinkedMemberships: { id: string; label: string }[];
  roles: { id: string; name: string }[];
  documents: DocMetaItem[];
  activities: AuditItem[];
  canUpdate: boolean;
  canViewSensitive: boolean;
  canInvite: boolean;
  isSelf: boolean;
  canEditSelf: boolean;
}

export function EmployeeDetailClient({
  employee,
  departmentName,
  manager,
  directReports,
  linkedAccountEmail,
  unlinkedMemberships,
  roles,
  documents,
  activities,
  canUpdate,
  canViewSensitive,
  canInvite,
  isSelf,
  canEditSelf,
}: EmployeeDetailClientProps) {
  const router = useRouter();
  const [savingSelf, setSavingSelf] = useState(false);
  const [selfForm, setSelfForm] = useState({
    personalEmail: employee.personal_email ?? "",
    phone: employee.phone ?? "",
    workLocation: employee.work_location ?? "",
    emergencyContactName: employee.emergency_contact_name ?? "",
    emergencyContactPhone: employee.emergency_contact_phone ?? "",
  });

  const [selectedMembershipId, setSelectedMembershipId] = useState(
    unlinkedMemberships[0]?.id ?? ""
  );
  const [linking, setLinking] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState(roles[0]?.id ?? "");
  const [inviting, setInviting] = useState(false);

  const [docTitle, setDocTitle] = useState("");
  const [docType, setDocType] = useState<
    "contract" | "id_proof" | "tax_form" | "certification" | "nda" | "other"
  >("contract");
  const [docRef, setDocRef] = useState("");
  const [addingDoc, setAddingDoc] = useState(false);

  async function handleSaveSelf(e: React.FormEvent) {
    e.preventDefault();
    setSavingSelf(true);
    const res = await updateMyEmployeeProfileAction(employee.id, selfForm);
    setSavingSelf(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update profile");
      return;
    }
    toast.success("Personal contact details updated");
    router.refresh();
  }

  async function handleLinkAccount() {
    if (!selectedMembershipId) return;
    setLinking(true);
    const res = await linkEmployeeAccountAction(employee.id, selectedMembershipId);
    setLinking(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to link account");
      return;
    }
    toast.success("Workspace account linked");
    router.refresh();
  }

  async function handleInvite() {
    if (!selectedRoleId) return;
    setInviting(true);
    const res = await inviteEmployeeAction(employee.id, selectedRoleId);
    setInviting(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to invite employee");
      return;
    }
    toast.success(res.data?.note ?? "Invitation sent");
    router.refresh();
  }

  async function handleAddDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!docTitle.trim()) return;
    setAddingDoc(true);
    const res = await addEmployeeDocumentMetadataAction({
      employeeId: employee.id,
      title: docTitle,
      documentType: docType,
      referenceCode: docRef,
    });
    setAddingDoc(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to add document metadata");
      return;
    }
    setDocTitle("");
    setDocRef("");
    toast.success("Document metadata recorded");
    router.refresh();
  }

  async function handleDeleteDoc(docId: string) {
    const res = await deleteEmployeeDocumentMetadataAction(docId, employee.id);
    if (!res.success) {
      toast.error(res.error ?? "Failed to remove metadata");
      return;
    }
    toast.success("Metadata removed");
    router.refresh();
  }

  const showSensitive = canViewSensitive || isSelf;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" asChild>
          <Link href="/app/employees">
            <ArrowLeft className="h-4 w-4" />
            Back to Directory
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <Badge variant={employee.status === "active" ? "success" : "secondary"}>
            {employee.status.replace("_", " ")}
          </Badge>
          {canUpdate ? (
            <Button size="sm" asChild>
              <Link href={`/app/employees/${employee.id}/edit`}>
                <Edit3 className="h-3.5 w-3.5" />
                Edit Employee
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Overview Header */}
      <div>
        <div className="text-xs font-mono text-muted-foreground">{employee.employee_number}</div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {employee.first_name} {employee.last_name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {employee.job_title || "No title"} · {departmentName || "Unassigned Department"} ·{" "}
          {employee.work_email}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Employment Information */}
        <Card>
          <CardHeader>
            <CardTitle>Employment Information</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">Employment Type</div>
              <div className="font-medium capitalize">
                {employee.employment_type.replace("_", " ")}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Work Location</div>
              <div className="font-medium">{employee.work_location || "—"}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Joining Date</div>
              <div className="font-medium">{formatDate(employee.joining_date)}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Probation End Date</div>
              <div className="font-medium">{formatDate(employee.probation_end_date)}</div>
            </div>
            {employee.termination_date ? (
              <div>
                <div className="text-xs text-muted-foreground">End Date</div>
                <div className="font-medium text-destructive">
                  {formatDate(employee.termination_date)}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Department & Reporting Structure */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              Department &amp; Reporting Structure
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">Department</div>
              <div className="font-medium">{departmentName || "Unassigned"}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Reporting Manager</div>
              {manager ? (
                <Link
                  href={`/app/employees/${manager.id}`}
                  className="font-medium text-primary hover:underline"
                >
                  {manager.name} {manager.title ? `(${manager.title})` : ""}
                </Link>
              ) : (
                <div className="text-muted-foreground">None assigned</div>
              )}
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1.5">
                Direct Reports ({directReports.length})
              </div>
              {directReports.length === 0 ? (
                <div className="text-muted-foreground">No direct reports</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {directReports.map((dr) => (
                    <Link key={dr.id} href={`/app/employees/${dr.id}`}>
                      <Badge variant="outline" className="hover:bg-muted">
                        {dr.name}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Contact & Sensitive Information */}
        <Card>
          <CardHeader>
            <CardTitle>Contact Information</CardTitle>
            <CardDescription>
              {showSensitive
                ? "Restricted personal details visible to authorized HR and self."
                : "Restricted personal fields are hidden based on your role permissions."}
            </CardDescription>
          </CardHeader>
          {isSelf && canEditSelf ? (
            <form onSubmit={handleSaveSelf}>
              <CardContent className="space-y-3 text-sm">
                <div className="space-y-1">
                  <Label>Personal Email</Label>
                  <Input
                    type="email"
                    value={selfForm.personalEmail}
                    onChange={(e) => setSelfForm({ ...selfForm, personalEmail: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Phone Number</Label>
                  <Input
                    value={selfForm.phone}
                    onChange={(e) => setSelfForm({ ...selfForm, phone: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Work Location</Label>
                  <Input
                    value={selfForm.workLocation}
                    onChange={(e) => setSelfForm({ ...selfForm, workLocation: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Emergency Contact Name</Label>
                  <Input
                    value={selfForm.emergencyContactName}
                    onChange={(e) =>
                      setSelfForm({ ...selfForm, emergencyContactName: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Emergency Contact Phone</Label>
                  <Input
                    value={selfForm.emergencyContactPhone}
                    onChange={(e) =>
                      setSelfForm({ ...selfForm, emergencyContactPhone: e.target.value })
                    }
                  />
                </div>
              </CardContent>
              <CardFooter className="border-t border-border pt-4 justify-end">
                <Button type="submit" size="sm" disabled={savingSelf}>
                  {savingSelf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Update My Contact Info
                </Button>
              </CardFooter>
            </form>
          ) : (
            <CardContent className="space-y-3 text-sm">
              <div>
                <div className="text-xs text-muted-foreground">Work Email</div>
                <div className="font-medium">{employee.work_email}</div>
              </div>
              {showSensitive ? (
                <>
                  <div>
                    <div className="text-xs text-muted-foreground">Personal Email</div>
                    <div className="font-medium">{employee.personal_email || "—"}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Phone Number</div>
                    <div className="font-medium">{employee.phone || "—"}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Emergency Contact</div>
                    <div className="font-medium">
                      {employee.emergency_contact_name || "—"}{" "}
                      {employee.emergency_contact_phone ? `(${employee.emergency_contact_phone})` : ""}
                    </div>
                  </div>
                  {employee.notes ? (
                    <div>
                      <div className="text-xs text-muted-foreground">HR Notes</div>
                      <div className="text-foreground whitespace-pre-wrap">{employee.notes}</div>
                    </div>
                  ) : null}
                </>
              ) : null}
            </CardContent>
          )}
        </Card>

        {/* Account Information & Linking */}
        <Card>
          <CardHeader>
            <CardTitle>Authentication Account</CardTitle>
            <CardDescription>
              Link an existing workspace user or invite this employee to ControlHub.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {linkedAccountEmail ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
                Linked to workspace account: <strong>{linkedAccountEmail}</strong>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800">
                  No authentication account linked yet.
                </div>

                {canUpdate && unlinkedMemberships.length > 0 ? (
                  <div className="space-y-2">
                    <Label>Link Existing Workspace User</Label>
                    <div className="flex gap-2">
                      <Select
                        value={selectedMembershipId}
                        onChange={(e) => setSelectedMembershipId(e.target.value)}
                        className="flex-1"
                      >
                        {unlinkedMemberships.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </Select>
                      <Button onClick={handleLinkAccount} disabled={linking} variant="outline">
                        {linking ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Link2 className="h-4 w-4" />
                        )}
                        Link
                      </Button>
                    </div>
                  </div>
                ) : null}

                {canInvite && roles.length > 0 ? (
                  <div className="space-y-2 border-t border-border pt-3">
                    <Label>Send Workspace Invitation to {employee.work_email}</Label>
                    <div className="flex gap-2">
                      <Select
                        value={selectedRoleId}
                        onChange={(e) => setSelectedRoleId(e.target.value)}
                        className="flex-1"
                      >
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </Select>
                      <Button onClick={handleInvite} disabled={inviting}>
                        {inviting ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <MailPlus className="h-4 w-4" />
                        )}
                        Invite
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Document Metadata */}
      <Card>
        <CardHeader>
          <CardTitle>Document Metadata</CardTitle>
          <CardDescription>
            Reference records for contracts, NDAs, and certifications (metadata only; no file
            uploads).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {canUpdate ? (
            <form onSubmit={handleAddDoc} className="grid gap-3 sm:grid-cols-4">
              <Input
                placeholder="Document title"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                required
              />
              <Select
                value={docType}
                onChange={(e) => setDocType(e.target.value as typeof docType)}
              >
                <option value="contract">Contract</option>
                <option value="nda">NDA</option>
                <option value="id_proof">ID Proof</option>
                <option value="tax_form">Tax Form</option>
                <option value="certification">Certification</option>
                <option value="other">Other</option>
              </Select>
              <Input
                placeholder="Ref code (optional)"
                value={docRef}
                onChange={(e) => setDocRef(e.target.value)}
              />
              <Button type="submit" disabled={addingDoc}>
                {addingDoc ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add Record
              </Button>
            </form>
          ) : null}

          {documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No document metadata recorded.</p>
          ) : (
            <div className="divide-y divide-border">
              {documents.map((d) => (
                <div key={d.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="flex items-center gap-2.5">
                    <FileText className="h-4 w-4 text-primary" />
                    <div>
                      <div className="font-medium">{d.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {d.document_type} {d.reference_code ? `· ${d.reference_code}` : ""}
                      </div>
                    </div>
                  </div>
                  {canUpdate ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteDoc(d.id)}
                      aria-label="Delete metadata"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Activity History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Activity History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No audit events recorded for this employee.</p>
          ) : (
            <div className="divide-y divide-border text-sm">
              {activities.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="font-mono text-[11px]">
                      {a.action}
                    </Badge>
                    <span>{a.actor_email || "System"}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(a.created_at, true)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
