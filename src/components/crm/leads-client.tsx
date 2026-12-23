"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRightLeft, Loader2, Plus, UserCheck } from "lucide-react";
import { convertLeadAction, updateLeadStatusAction } from "@/actions/crm";
import type { CrmLead } from "@/types/phase2";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

interface LeadsClientProps {
  leads: CrmLead[];
  canManage: boolean;
}

export function LeadsClient({ leads, canManage }: LeadsClientProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [convertingId, setConvertingId] = useState<string | null>(null);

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
            Track inbound &amp; outbound leads, scores, and convert qualified leads without duplicates.
          </p>
        </div>
        {canManage ? (
          <Button asChild>
            <Link href="/app/crm/leads/new">
              <Plus className="h-4 w-4" />
              Add Lead
            </Link>
          </Button>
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
                    <th className="pb-3 pr-4">Lead / Company</th>
                    <th className="pb-3 pr-4">Source &amp; Priority</th>
                    <th className="pb-3 pr-4">Score</th>
                    <th className="pb-3 pr-4">Est. Value</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((lead) => (
                    <tr key={lead.id} className="hover:bg-muted/40">
                      <td className="py-3 pr-4">
                        <Link href={`/app/crm/leads/${lead.id}`} className="font-medium hover:text-primary hover:underline">
                          {lead.company_name}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {lead.contact_name} · {lead.email}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs capitalize text-muted-foreground">
                        {lead.source} · {lead.priority}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">{lead.lead_score}</td>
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
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button size="sm" variant="outline" asChild>
                            <Link href={`/app/crm/leads/${lead.id}`}>View</Link>
                          </Button>
                          {canManage && lead.status !== "converted" ? (
                            <>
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
                            </>
                          ) : null}
                        </div>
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
