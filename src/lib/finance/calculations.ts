/**
 * Integer-cents safe payroll & finance calculations to avoid floating-point drift.
 */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function computePayslipNumbers(params: {
  baseSalary: number;
  allowances: number;
  deductions: number;
  taxRatePercent: number;
}) {
  const baseCents = toCents(params.baseSalary);
  const allowCents = toCents(params.allowances);
  const dedCents = toCents(params.deductions);
  const grossCents = Math.max(0, baseCents + allowCents);
  const taxCents = Math.round((grossCents * Math.max(0, params.taxRatePercent)) / 100);
  const netCents = Math.max(0, grossCents - dedCents - taxCents);

  return {
    grossPay: fromCents(grossCents),
    allowances: fromCents(allowCents),
    deductions: fromCents(dedCents),
    taxAmount: fromCents(taxCents),
    netPay: fromCents(netCents),
  };
}

export function computeInvoiceTotals(subtotal: number, taxRatePercent: number) {
  const subCents = toCents(subtotal);
  const taxCents = Math.round((subCents * Math.max(0, taxRatePercent)) / 100);
  return {
    subtotal: fromCents(subCents),
    taxAmount: fromCents(taxCents),
    totalAmount: fromCents(subCents + taxCents),
  };
}
