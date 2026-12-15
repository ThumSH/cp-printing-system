import type {
  AgedReceivablesReport,
  AgedReceivableTotal,
  AgedReceivableInvoice,
} from '../types/invoiceAgingReport';

const NUMBER_FORMAT: Intl.NumberFormatOptions = {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
};

export const money = (n: number) => n.toLocaleString('en-US', NUMBER_FORMAT);

export function showDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || '—';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

export function todayISO(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
}

export function startOfYearISO(): string {
  return `${todayISO().slice(0, 4)}-01-01`;
}

export const AGE_FIELDS = [
  { key: 'notDue', label: 'Not Due' },
  { key: 'days0To30', label: '0–30' },
  { key: 'days31To60', label: '31–60' },
  { key: 'days61To90', label: '61–90' },
  { key: 'over90Days', label: 'Over 90' },
] as const;

export function reportCurrencies(report: AgedReceivablesReport): string[] {
  return Array.from(new Set([
    ...report.grandTotals.map((x) => x.currency),
    ...report.customerTotals.map((x) => x.currency),
  ])).sort();
}

export function customerRowsForCurrency(
  report: AgedReceivablesReport,
  currency: string,
  showZeroBalances = false,
): AgedReceivableTotal[] {
  return report.customerTotals
    .filter((x) => x.currency === currency && (showZeroBalances || x.amountDue > 0))
    .sort((a, b) => a.customerCode.localeCompare(b.customerCode)
      || a.customerName.localeCompare(b.customerName));
}

export function invoiceRowsForCurrency(
  report: AgedReceivablesReport,
  currency: string,
): AgedReceivableInvoice[] {
  return report.invoices
    .filter((x) => x.currency === currency && x.amountDue > 0)
    .sort((a, b) => a.customerCode.localeCompare(b.customerCode)
      || a.invoiceDate.localeCompare(b.invoiceDate)
      || a.invoiceNumber.localeCompare(b.invoiceNumber));
}

export function totalForCurrency(
  report: AgedReceivablesReport,
  currency: string,
): AgedReceivableTotal | undefined {
  return report.grandTotals.find((x) => x.currency === currency);
}

// Validate the data before handing it to print/export. This does not alter any amounts.
export function verifyReport(report: AgedReceivablesReport): void {
  // Do not silently hide LKR-classified invoices returned by an older API.
  // All invoices must be recalculated in USD on the server before displaying/exporting.
  const nonUsd = [
    ...report.grandTotals,
    ...report.customerTotals,
    ...report.invoices,
  ].find((row) => row.currency !== 'USD');
  if (nonUsd) {
    throw new Error(
      'The reporting API is still returning LKR balances. Install the updated ' +
      'InvoiceAgingReportsController.cs on the backend; do not hide LKR rows in the UI.'
    );
  }
  for (const currency of reportCurrencies(report)) {
    const grand = totalForCurrency(report, currency);
    if (!grand) throw new Error(`Missing grand total for ${currency}.`);
    const fields = ['notDue', 'days0To30', 'days31To60', 'days61To90', 'over90Days', 'amountDue'] as const;
    const customerRows = report.customerTotals.filter((x) => x.currency === currency);
    for (const field of fields) {
      const customerSum = customerRows.reduce((sum, x) => sum + x[field], 0);
      if (Math.abs(customerSum - grand[field]) > 0.02) {
        throw new Error(`${currency} ${field} customer totals do not reconcile with the report total.`);
      }
    }
    const agingSum = AGE_FIELDS.reduce((sum, x) => sum + grand[x.key], 0);
    if (Math.abs(agingSum - grand.amountDue) > 0.02) {
      throw new Error(`${currency} aging buckets do not reconcile with outstanding total.`);
    }
  }
}

export function reportScope(report: AgedReceivablesReport): string {
  return report.mode === 'issued'
    ? `Invoices issued ${showDate(report.from)} to ${showDate(report.to)}; outstanding as of ${showDate(report.to)}`
    : `All invoices issued through ${showDate(report.to)}; outstanding as of ${showDate(report.to)}`;
}

export function escapeReportHTML(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
