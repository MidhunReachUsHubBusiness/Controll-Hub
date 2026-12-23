"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRightLeft, Loader2, Plus, UserCheck } from "lucide-react";
import { convertLeadAction, createLeadAction, updateLeadStatusAction } from "@/actions/crm";
import type { CrmLead } from "@/types/phase2";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

interface LeadsClientProps {
  leads: CrmLead[];
  members: { id: string; label: string }[];
  canManage: boolean;
}

export function LeadsClient({ leads, members, canManage }: LeadsClientProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    companyName: "",
    contactName: "",
    email: "",
    phone: "",
    source: "website" as CrmLead["source"],
    estimatedValue: "0",
    assignedMembershipId: "",
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createLeadAction({
      companyName: form.companyName,
      contactName: form.contactName,
      email: form.email,
      phone: form.phone,
      source: form.source,
      estimatedValue: Number(form.estimatedValue) || 0,
      assignedMembershipId: form.assignedMembershipId,
    });
    setSaving(false);

    if (!res.success) {
      toast.error(res.error ?? "Failed to create lead");
      return;
    }
    toast.success("Lead created");
    setOpen(false);
    setForm({
      companyName: "",
      contactName: "",
      email: "",
      phone: "",
      source: "website",
      estimatedValue: "0",
      assignedMembershipId: "",
    });
    router.refresh();
  }

  async function handleConvert(leadId: string) {
    setConvertingId(leadId);
    const res = await convertLeadAction(leadId, true);
    setConvertingId(null);
    if (!res.success) {
      toast.error(res.error ?? "Conversion failed");
      return;
    }
    toast.success("Lead converted to Customer & Opportunity");
    router.refresh();
  }

  async function handleStatus(leadId: string, status: "new" | "contacted" | "qualified" | "lost") {
    const res = await updateLeadStatusAction(leadId, status);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update status");
      return;
    }
    router.refresh();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.company_name.toLowerCase().includes(q) ||
        l.contact_name.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q)
      );
    });
  }, [leads, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">CRM Leads</h1>
          <p className="text-sm text-muted-foreground">
            Track inbound &amp; outbound leads and convert qualified leads without duplicates.
          </p>
        </div>
        {canManage ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4" />
                Add Lead
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New sales lead</DialogTitle>
                <DialogDescription>Capture lead details and assign an owner.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-3">
                <div className="space-y-1">
                  <Label>Company name *</Label>
                  <Input
                    required
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Contact name *</Label>
                    <Input
                      required
                      value={form.contactName}
                      onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Email *</Label>
                    <Input
                      required
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Source</Label>
                    <Select
                      value={form.source}
                      onChange={(e) => setForm({ ...form, source: e.target.value as CrmLead["source"] })}
                    >
                      <option value="website">Website</option>
                      <option value="referral">Referral</option>
                      <option value="outbound">Outbound</option>
                      <option value="partner">Partner</option>
                      <option value="event">Event</option>
                      <option value="other">Other</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Est. value (USD)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={form.estimatedValue}
                      onChange={(e) => setForm({ ...form, estimatedValue: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Assign to</Label>
                  <Select
                    value={form.assignedMembershipId}
                    onChange={(e) => setForm({ ...form, assignedMembershipId: e.target.value })}
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <DialogFooter className="pt-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Create Lead
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Leads ({filtered.length})</CardTitle>
          <div className="flex gap-2">
            <Input
              placeholder="Search company, contact..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-56"
            />
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-36"
            >
              <option value="all">All Status</option>
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="qualified">Qualified</option>
              <option value="converted">Converted</option>
              <option value="lost">Lost</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="No leads found"
              description="Create a lead to begin tracking your sales funnel."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Company</th>
                    <th className="pb-3 pr-4">Contact</th>
                    <th className="pb-3 pr-4">Source</th>
                    <th className="pb-3 pr-4">Est. Value</th>
                    <th className="pb-3 pr-4">Status</th>
                    {canManage ? <th className="pb-3 text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((lead) => (
                    <tr key={lead.id} className="hover:bg-muted/40">
                      <td className="py-3 pr-4 font-medium">{lead.company_name}</td>
                      <td className="py-3 pr-4">
                        <div>{lead.contact_name}</div>
                        <div className="text-xs text-muted-foreground">{lead.email}</div>
                      </td>
                      <td className="py-3 pr-4 text-xs capitalize text-muted-foreground">
                        {lead.source}
                      </td>
                      <td className="py-3 pr-4">{formatCurrency(lead.estimated_value)}</td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            lead.status === "converted"
                              ? "success"
                              : lead.status === "qualified"
                              ? "default"
                              : lead.status === "lost"
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {lead.status}
                        </Badge>
                      </td>
                      {canManage ? (
                        <td className="py-3 text-right">
                          {lead.status === "converted" ? (
                            <span className="text-xs text-muted-foreground">Converted</span>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <Select
                                value={lead.status}
                                onChange={(e) =>
                                  handleStatus(
                                    lead.id,
                                    e.target.value as "new" | "contacted" | "qualified" | "lost"
                                  )
                                }
                                className="h-8 w-28 text-xs"
                              >
                                <option value="new">New</option>
                                <option value="contacted">Contacted</option>
                                <option value="qualified">Qualified</option>
                                <option value="lost">Lost</option>
                              </Select>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={convertingId === lead.id}
                                onClick={() => handleConvert(lead.id)}
                              >
                                {convertingId === lead.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <ArrowRightLeft className="h-3.5 w-3.5" />
                                )}
                                Convert
                              </Button>
                            </div>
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
