"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2, Plus, X } from "lucide-react";
import { createExpenseAction, decideExpenseAction } from "@/actions/finance";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ExpensesClient({
  expenses,
  canManage,
}: {
  expenses: {
    id: string;
    expense_date: string;
    category: string;
    vendor: string | null;
    amount: number;
    status: string;
  }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [category, setCategory] = useState("Cloud Infrastructure");
  const [vendor, setVendor] = useState("");
  const [amount, setAmount] = useState("250");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createExpenseAction({
      expenseDate: date,
      category,
      vendor,
      amount: Number(amount) || 0,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to log expense");
      return;
    }
    toast.success("Expense logged");
    setVendor("");
    router.refresh();
  }

  async function handleDecision(id: string, decision: "approved" | "rejected") {
    const res = await decideExpenseAction(id, decision);
    if (!res.success) {
      toast.error(res.error ?? "Failed");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Expenses</h1>
        <p className="text-sm text-muted-foreground">Track vendor bills, operational expenses, and approvals.</p>
      </div>

      {canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Record Expense</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-4 items-end">
              <div className="space-y-1"><Label>Category *</Label><Input required value={category} onChange={(e) => setCategory(e.target.value)} /></div>
              <div className="space-y-1"><Label>Vendor</Label><Input value={vendor} onChange={(e) => setVendor(e.target.value)} /></div>
              <div className="space-y-1"><Label>Amount (USD) *</Label><Input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
              <div className="space-y-1"><Label>Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
              <Button type="submit" disabled={saving} className="sm:col-span-4 w-fit">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Save Expense
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle>Expenses ({expenses.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {expenses.length === 0 ? (
            <p className="text-muted-foreground">No expenses recorded yet.</p>
          ) : (
            expenses.map((ex) => (
              <div key={ex.id} className="flex flex-wrap items-center justify-between py-3 gap-2">
                <div>
                  <div className="font-medium">{ex.category} {ex.vendor ? `· ${ex.vendor}` : ""}</div>
                  <div className="text-xs text-muted-foreground">{formatDate(ex.expense_date)} · {formatCurrency(ex.amount)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={ex.status === "approved" ? "success" : ex.status === "rejected" ? "destructive" : "secondary"}>{ex.status}</Badge>
                  {canManage && ex.status === "pending" ? (
                    <>
                      <Button size="sm" variant="outline" onClick={() => handleDecision(ex.id, "approved")}><Check className="h-3.5 w-3.5 text-emerald-600" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDecision(ex.id, "rejected")}><X className="h-3.5 w-3.5 text-destructive" /></Button>
                    </>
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
