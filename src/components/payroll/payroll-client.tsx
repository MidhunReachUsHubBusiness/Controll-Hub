"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, DollarSign, Loader2, Play, Plus } from "lucide-react";
import {
  approvePayrollRunAction,
  createPayrollRunAction,
  upsertCompensationAction,
} from "@/actions/payroll";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function PayrollClient({
  employees,
  compensations,
  runs,
  myPayslips,
  canManage,
  canApprove,
}: {
  employees: { id: string; label: string }[];
  compensations: {
    id: string;
    employeeName: string;
    currency: string;
    base_salary: number;
    allowances: number;
    deductions: number;
    tax_jurisdiction: string;
    tax_rate_percent: number;
  }[];
  runs: {
    id: string;
    period_name: string;
    period_start: string;
    period_end: string;
    status: string;
    total_gross: number;
    total_net: number;
  }[];
  myPayslips: { id: string; currency: string; gross_pay: number; tax_amount: number; net_pay: number; status: string }[];
  canManage: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [empId, setEmpId] = useState(employees[0]?.id ?? "");
  const [baseSalary, setBaseSalary] = useState("5000");
  const [allowances, setAllowances] = useState("500");
  const [deductions, setDeductions] = useState("100");
  const [jurisdiction, setJurisdiction] = useState("US-Federal");
  const [taxRate, setTaxRate] = useState("15");
  const [savingComp, setSavingComp] = useState(false);

  const [periodName, setPeriodName] = useState("December 2026");
  const [periodStart, setPeriodStart] = useState("2026-12-01");
  const [periodEnd, setPeriodEnd] = useState("2026-12-31");
  const [runningPayroll, setRunningPayroll] = useState(false);

  async function handleSaveComp(e: React.FormEvent) {
    e.preventDefault();
    setSavingComp(true);
    const res = await upsertCompensationAction({
      employeeId: empId,
      currency: "USD",
      baseSalary: Number(baseSalary) || 0,
      allowances: Number(allowances) || 0,
      deductions: Number(deductions) || 0,
      taxJurisdiction: jurisdiction,
      taxRatePercent: Number(taxRate) || 0,
    });
    setSavingComp(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to save compensation");
      return;
    }
    toast.success("Compensation saved");
    router.refresh();
  }

  async function handleRunPayroll(e: React.FormEvent) {
    e.preventDefault();
    setRunningPayroll(true);
    const res = await createPayrollRunAction({ periodName, periodStart, periodEnd });
    setRunningPayroll(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to run payroll");
      return;
    }
    toast.success("Payroll run generated");
    router.refresh();
  }

  async function handleApprove(runId: string) {
    const res = await approvePayrollRunAction(runId);
    if (!res.success) {
      toast.error(res.error ?? "Approval failed");
      return;
    }
    toast.success("Payroll approved & payslips issued");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Payroll &amp; Compensation</h1>
        <p className="text-sm text-muted-foreground">
          Jurisdiction-aware salary structures, payroll runs, approvals, and employee payslips.
        </p>
      </div>

      {myPayslips.length > 0 ? (
        <Card>
          <CardHeader><CardTitle className="text-base">My Payslips</CardTitle></CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {myPayslips.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-2.5">
                <span>Gross: {formatCurrency(p.gross_pay, p.currency)} · Tax: {formatCurrency(p.tax_amount, p.currency)}</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">Net: {formatCurrency(p.net_pay, p.currency)}</span>
                  <Badge variant={p.status === "issued" ? "success" : "secondary"}>{p.status}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {canManage ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><DollarSign className="h-4 w-4 text-primary" />Set Compensation Structure</CardTitle>
              <CardDescription>Configure base salary, allowances, deductions, and jurisdiction tax rate.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveComp} className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label>Employee</Label>
                  <Select value={empId} onChange={(e) => setEmpId(e.target.value)}>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
                  </Select>
                </div>
                <div className="space-y-1"><Label>Base Salary</Label><Input type="number" min={0} value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} /></div>
                <div className="space-y-1"><Label>Allowances</Label><Input type="number" min={0} value={allowances} onChange={(e) => setAllowances(e.target.value)} /></div>
                <div className="space-y-1"><Label>Deductions</Label><Input type="number" min={0} value={deductions} onChange={(e) => setDeductions(e.target.value)} /></div>
                <div className="space-y-1"><Label>Tax Rate (%)</Label><Input type="number" min={0} max={75} value={taxRate} onChange={(e) => setTaxRate(e.target.value)} /></div>
                <div className="space-y-1 sm:col-span-2"><Label>Tax Jurisdiction</Label><Input value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} /></div>
                <Button type="submit" disabled={savingComp} className="sm:col-span-2">
                  {savingComp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Save Compensation
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Play className="h-4 w-4 text-primary" />Generate Payroll Run</CardTitle>
              <CardDescription>Computes payslips for all employees with active compensation.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRunPayroll} className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2"><Label>Period Name</Label><Input required value={periodName} onChange={(e) => setPeriodName(e.target.value)} /></div>
                <div className="space-y-1"><Label>Start Date</Label><Input type="date" required value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} /></div>
                <div className="space-y-1"><Label>End Date</Label><Input type="date" required value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} /></div>
                <Button type="submit" disabled={runningPayroll} className="sm:col-span-2">
                  {runningPayroll ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Run Payroll
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card>
        <CardHeader><CardTitle>Payroll Runs ({runs.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {runs.length === 0 ? (
            <p className="text-muted-foreground">No payroll runs generated yet.</p>
          ) : (
            runs.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between py-3 gap-2">
                <div>
                  <div className="font-medium">{r.period_name}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatDate(r.period_start)} → {formatDate(r.period_end)} · Gross {formatCurrency(r.total_gross)} · Net {formatCurrency(r.total_net)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={r.status === "approved" ? "success" : "secondary"}>{r.status}</Badge>
                  {canApprove && r.status === "draft" ? (
                    <Button size="sm" variant="outline" onClick={() => handleApprove(r.id)}>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Approve
                    </Button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {compensations.length > 0 ? (
        <Card>
          <CardHeader><CardTitle>Active Compensation Structures ({compensations.length})</CardTitle></CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {compensations.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2.5">
                <div>
                  <div className="font-medium">{c.employeeName}</div>
                  <div className="text-xs text-muted-foreground">{c.tax_jurisdiction} ({c.tax_rate_percent}% tax)</div>
                </div>
                <div className="font-mono text-xs">
                  Base {formatCurrency(c.base_salary, c.currency)} + {formatCurrency(c.allowances, c.currency)}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
