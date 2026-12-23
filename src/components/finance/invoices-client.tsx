"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DollarSign, Loader2, Plus } from "lucide-react";
import { createInvoiceAction, recordPaymentAction } from "@/actions/finance";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function InvoicesClient({
  invoices,
  customers,
  canManage,
}: {
  invoices: {
    id: string;
    invoice_number: string;
    customerName: string;
    due_date: string;
    total_amount: number;
    paid_amount: number;
    status: string;
  }[];
  customers: { id: string; name: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [invNum, setInvNum] = useState(`INV-${(invoices.length + 1).toString().padStart(4, "0")}`);
  const [custId, setCustId] = useState(customers[0]?.id ?? "");
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [subtotal, setSubtotal] = useState("2500");
  const [taxRate, setTaxRate] = useState("10");
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createInvoiceAction({
      invoiceNumber: invNum,
      customerId: custId,
      dueDate,
      subtotal: Number(subtotal) || 0,
      taxRatePercent: Number(taxRate) || 0,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to create invoice");
      return;
    }
    toast.success("Invoice created");
    router.refresh();
  }

  async function handleMarkPaid(inv: { id: string; total_amount: number; paid_amount: number }) {
    const remaining = Math.max(0.01, inv.total_amount - inv.paid_amount);
    const res = await recordPaymentAction({
      invoiceId: inv.id,
      amount: remaining,
      method: "bank_transfer",
    });
    if (!res.success) {
      toast.error(res.error ?? "Payment failed");
      return;
    }
    toast.success("Payment recorded");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Invoices &amp; Receivables</h1>
        <p className="text-sm text-muted-foreground">Create customer invoices and record payments.</p>
      </div>

      {canManage && customers.length > 0 ? (
        <Card>
          <CardHeader><CardTitle className="text-base">New Invoice</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-5 items-end">
              <div className="space-y-1"><Label>Invoice #</Label><Input required value={invNum} onChange={(e) => setInvNum(e.target.value)} /></div>
              <div className="space-y-1"><Label>Customer</Label><Select value={custId} onChange={(e) => setCustId(e.target.value)}>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
              <div className="space-y-1"><Label>Due Date</Label><Input type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
              <div className="space-y-1"><Label>Subtotal (USD)</Label><Input type="number" min={0} required value={subtotal} onChange={(e) => setSubtotal(e.target.value)} /></div>
              <div className="space-y-1"><Label>Tax (%)</Label><Input type="number" min={0} value={taxRate} onChange={(e) => setTaxRate(e.target.value)} /></div>
              <Button type="submit" disabled={saving} className="sm:col-span-5 w-fit">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Create Invoice
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle>Invoices ({invoices.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {invoices.length === 0 ? (
            <p className="text-muted-foreground">No invoices created yet.</p>
          ) : (
            invoices.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between py-3 gap-2">
                <div>
                  <div className="font-medium">{inv.invoice_number} · {inv.customerName}</div>
                  <div className="text-xs text-muted-foreground">
                    Due {formatDate(inv.due_date)} · Total {formatCurrency(inv.total_amount)} · Paid {formatCurrency(inv.paid_amount)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={inv.status === "paid" ? "success" : "secondary"}>{inv.status}</Badge>
                  {canManage && inv.status !== "paid" && inv.status !== "void" ? (
                    <Button size="sm" variant="outline" onClick={() => handleMarkPaid(inv)}>
                      <DollarSign className="h-3.5 w-3.5" />
                      Record Payment
                    </Button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
