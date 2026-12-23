"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Handshake, Loader2, Plus } from "lucide-react";
import { createOpportunityAction, updateOpportunityStageAction } from "@/actions/crm";
import type { CrmPipelineStage } from "@/types/phase2";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";

export interface OpportunityItem {
  id: string;
  title: string;
  customerName: string;
  stageId: string;
  amount: number;
  probability: number;
}

export function OpportunitiesClient({
  stages,
  opportunities,
  customers,
  canManage,
}: {
  stages: CrmPipelineStage[];
  opportunities: OpportunityItem[];
  customers: { id: string; name: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    customerId: customers[0]?.id ?? "",
    stageId: stages[0]?.id ?? "",
    amount: "10000",
    probability: "25",
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createOpportunityAction({
      title: form.title,
      customerId: form.customerId,
      stageId: form.stageId,
      amount: Number(form.amount) || 0,
      currency: "USD",
      probability: Number(form.probability) || 25,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to create deal");
      return;
    }
    toast.success("Opportunity created");
    setOpen(false);
    setForm({ ...form, title: "" });
    router.refresh();
  }

  async function handleStageChange(oppId: string, stageId: string) {
    const res = await updateOpportunityStageAction(oppId, stageId);
    if (!res.success) {
      toast.error(res.error ?? "Failed to move deal");
      return;
    }
    toast.success("Deal stage updated");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Sales Pipeline &amp; Opportunities
          </h1>
          <p className="text-sm text-muted-foreground">Manage active deals across pipeline stages.</p>
        </div>
        {canManage && customers.length > 0 ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4" />
                New Opportunity
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New sales opportunity</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-3">
                <div className="space-y-1">
                  <Label>Deal title *</Label>
                  <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Customer *</Label>
                  <Select value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Stage</Label>
                    <Select value={form.stageId} onChange={(e) => setForm({ ...form, stageId: e.target.value })}>
                      {stages.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Amount (USD)</Label>
                    <Input type="number" min={0} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                  </div>
                </div>
                <DialogFooter className="pt-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Create Deal
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>

      {opportunities.length === 0 ? (
        <EmptyState icon={Handshake} title="No opportunities yet" description="Convert a lead or create a new opportunity to populate your sales pipeline." />
      ) : (
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6">
          {stages.map((stage) => {
            const items = opportunities.filter((o) => o.stageId === stage.id);
            const total = items.reduce((s, i) => s + i.amount, 0);
            return (
              <Card
                key={stage.id}
                className="flex flex-col"
                onDragOver={(e) => canManage && e.preventDefault()}
                onDrop={(e) => {
                  if (!canManage) return;
                  const oppId = e.dataTransfer.getData("text/plain");
                  if (oppId) handleStageChange(oppId, stage.id);
                }}
              >
                <CardHeader className="p-4 pb-2">
                  <div className="flex items-center justify-between gap-1">
                    <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {stage.name}
                    </CardTitle>
                    <Badge variant="secondary">{items.length}</Badge>
                  </div>
                  <p className="text-xs font-semibold text-foreground">{formatCurrency(total)}</p>
                </CardHeader>
                <CardContent className="p-3 pt-1 space-y-2.5">
                  {items.map((opp) => (
                    <div
                      key={opp.id}
                      draggable={canManage}
                      onDragStart={(e) => e.dataTransfer.setData("text/plain", opp.id)}
                      className="rounded-lg border border-border bg-background p-3 space-y-2 cursor-grab active:cursor-grabbing"
                    >
                      <div className="font-medium text-xs text-foreground">{opp.title}</div>
                      <div className="text-[11px] text-muted-foreground">{opp.customerName}</div>
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{formatCurrency(opp.amount)}</span>
                        <span className="text-muted-foreground">{opp.probability}%</span>
                      </div>
                      {canManage ? (
                        <Select
                          value={opp.stageId}
                          onChange={(e) => handleStageChange(opp.id, e.target.value)}
                          className="h-7 text-[11px]"
                        >
                          {stages.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </Select>
                      ) : null}
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
