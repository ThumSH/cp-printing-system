import type { OutstandingInvoice, SettlementCurrency } from '../types/invoiceSettlement';
import { companyLogoUrl, printWhenLogoReady } from './reportBranding';

// Presentation-only report builder. Does not mutate amounts or settlement state.
export interface OutstandingReportRow {
  invoiceNumber: string;
  dueDate: string;
  notDue: number;
  days0To30: number;
  days31To60: number;
  days61To90: number;
  over90Days: number;
  amountDue: number;
}

export interface OutstandingReport {
  customerCode: string;
  customerName: string;
  customerTelephone: string;
  asOfDate: string;
  invoiceDateFrom?: string;
  invoiceDateTo?: string;
  currency: SettlementCurrency;
  rows: OutstandingReportRow[];
  totals: Omit<OutstandingReportRow, 'invoiceNumber' | 'dueDate'>;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
const isISODate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
};
export const displayOutstandingDate = (value: string): string => {
  if (!isISODate(value)) return value;
  const [year, month, day] = value.split('-');
  return `${month}/${day}/${year}`;
};
export const displayOutstandingMoney = (amount: number): string => amount.toLocaleString('en-US', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});
export const displayOutstandingInvoiceDateRange = (report: OutstandingReport): string => {
  if (!report.invoiceDateFrom && !report.invoiceDateTo) return 'Invoice dates: All';
  const start = report.invoiceDateFrom ? displayOutstandingDate(report.invoiceDateFrom) : 'Beginning';
  const end = report.invoiceDateTo ? displayOutstandingDate(report.invoiceDateTo) : 'Today';
  return `Invoice dates: ${start} – ${end}`;
};

export function makeOutstandingReport(args: {
  customerCode: string;
  customerName: string;
  customerTelephone?: string;
  currency: SettlementCurrency;
  invoices: OutstandingInvoice[];
  asOfDate: string;
  invoiceDateFrom?: string;
  invoiceDateTo?: string;
}): OutstandingReport {
  if (!isISODate(args.asOfDate)) throw new Error('Invalid report date.');
  if (args.invoiceDateFrom && !isISODate(args.invoiceDateFrom)) throw new Error('Invalid invoice date from.');
  if (args.invoiceDateTo && !isISODate(args.invoiceDateTo)) throw new Error('Invalid invoice date to.');
  if (args.invoiceDateFrom && args.invoiceDateTo && args.invoiceDateFrom > args.invoiceDateTo)
    throw new Error('Invoice date from cannot be after invoice date to.');
  if (!args.customerCode || !args.customerName) throw new Error('Select a customer before generating the report.');
  const asOfDay = Date.parse(`${args.asOfDate}T00:00:00Z`) / 86_400_000;
  const rows = args.invoices.map((invoice) => {
    if (invoice.currency !== args.currency) {
      throw new Error('Multiple currencies were found in the selected report. Choose one currency.');
    }
    if ((args.invoiceDateFrom || args.invoiceDateTo) && (
      !isISODate(invoice.invoiceDate) ||
      (args.invoiceDateFrom && invoice.invoiceDate < args.invoiceDateFrom) ||
      (args.invoiceDateTo && invoice.invoiceDate > args.invoiceDateTo)
    )) throw new Error(`Invoice ${invoice.invoiceNumber} is outside the report's invoice-date range.`);
    if (!isISODate(invoice.dateDue)) {
      throw new Error(`Invoice ${invoice.invoiceNumber} has an invalid due date.`);
    }
    if (!Number.isFinite(invoice.amountDue) || invoice.amountDue < 0) {
      throw new Error(`Invoice ${invoice.invoiceNumber} has an invalid outstanding amount.`);
    }
    const due = round2(invoice.amountDue);
    const dueDay = Date.parse(`${invoice.dateDue}T00:00:00Z`) / 86_400_000;
    const daysOverdue = Math.floor(asOfDay - dueDay);
    return {
      invoiceNumber: invoice.invoiceNumber,
      dueDate: invoice.dateDue,
      notDue: daysOverdue <= 0 ? due : 0,
      days0To30: daysOverdue > 0 && daysOverdue <= 30 ? due : 0,
      days31To60: daysOverdue >= 31 && daysOverdue <= 60 ? due : 0,
      days61To90: daysOverdue >= 61 && daysOverdue <= 90 ? due : 0,
      over90Days: daysOverdue > 90 ? due : 0,
      amountDue: due,
    };
  }).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.invoiceNumber.localeCompare(b.invoiceNumber));
  const totals = {
    notDue: round2(rows.reduce((sum, row) => sum + row.notDue, 0)),
    days0To30: round2(rows.reduce((sum, row) => sum + row.days0To30, 0)),
    days31To60: round2(rows.reduce((sum, row) => sum + row.days31To60, 0)),
    days61To90: round2(rows.reduce((sum, row) => sum + row.days61To90, 0)),
    over90Days: round2(rows.reduce((sum, row) => sum + row.over90Days, 0)),
    amountDue: round2(rows.reduce((sum, row) => sum + row.amountDue, 0)),
  };
  if (Math.abs(round2(totals.notDue + totals.days0To30 + totals.days31To60 + totals.days61To90 + totals.over90Days) - totals.amountDue) > 0.01) {
    throw new Error('The report aging totals do not match the outstanding balance.');
  }
  return {customerCode: args.customerCode, customerName: args.customerName,
    customerTelephone: args.customerTelephone || '', currency: args.currency,
    asOfDate: args.asOfDate, invoiceDateFrom: args.invoiceDateFrom,
    invoiceDateTo: args.invoiceDateTo, rows, totals};
}

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const valueCell = (n: number): string => `<td class="number">${n ? displayOutstandingMoney(n) : '—'}</td>`;
const rowCells = (row: OutstandingReportRow): string => [row.notDue, row.days0To30, row.days31To60,
  row.days61To90, row.over90Days, row.amountDue].map(valueCell).join('');

export function printOutstandingReport(report: OutstandingReport): void {
  const dataRows = report.rows.map((row, index) => `<tr>
      <td>${index === 0 ? `${escapeHtml(report.customerCode)}<br/>${escapeHtml(report.customerName)}<br/>${escapeHtml(report.customerTelephone)}` : ''}</td>
      <td>${escapeHtml(row.invoiceNumber)}</td>${rowCells(row)}</tr>`).join('');
  const totalsRow = (label: string) => `<tr class="total"><td colspan="2">${escapeHtml(label)}</td>
    ${[report.totals.notDue, report.totals.days0To30, report.totals.days31To60,
      report.totals.days61To90, report.totals.over90Days, report.totals.amountDue].map(valueCell).join('')}</tr>`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Aged Receivables</title>
<style>
@page { size: A4 portrait; margin: 11mm 9mm 13mm; }
body { font: 9px Arial, sans-serif; color: #111; }
header { text-align: center; padding-bottom: 13px; }
.brand { display:flex; align-items:center; justify-content:center; gap:12px; }
.brand img { width:54px; height:54px; object-fit:contain; }
header h1 { margin: 0; font-size: 15px; } header h2 { margin: 4px 0 0; font-size: 13px; }
.meta { display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 10px; }
table { border-collapse: collapse; width: 100%; table-layout: fixed; }
thead { display: table-header-group; }
th, td { padding: 5px 3px; vertical-align: top; }
th { border-top: 1px solid #222; border-bottom: 1px solid #222; text-align: left; }
th:nth-child(1) { width: 20%; } th:nth-child(2) { width: 13%; }
th:nth-child(n+3) { text-align: right; } .number { text-align: right; white-space: nowrap; }
tbody tr { break-inside: avoid; } .total { border-top: 1px solid #111; font-weight: bold; }
.total:last-child { border-bottom: 2px double #111; }
</style></head><body>
<header><div class="brand"><img id="cp-report-logo" alt="Colour Plus logo" src="${escapeHtml(companyLogoUrl())}" />
<div><h1>COLOUR PLUS PRINTING SYSTEMS (PVT) LTD</h1><h2>Aged Receivables</h2>
<h2>As of ${escapeHtml(displayOutstandingDate(report.asOfDate))}</h2></div></div></header>
<div class="meta"><span>Customer: ${escapeHtml(report.customerCode)} — ${escapeHtml(report.customerName)}</span>
<span>Currency: ${escapeHtml(report.currency)} · Printed: ${escapeHtml(new Date().toLocaleString('en-GB'))}</span></div>
<div class="meta"><span>${escapeHtml(displayOutstandingInvoiceDateRange(report))}</span></div>
<table><thead><tr><th>Customer ID / Customer</th><th>Invoice/CM #</th>
<th>Not Due</th><th>0–30</th><th>31–60</th><th>61–90</th><th>Over 90 days</th><th>Amount Due</th></tr></thead>
<tbody>${dataRows || '<tr><td colspan="8">No outstanding invoices.</td></tr>'}
${totalsRow('Customer Total')}${totalsRow('Report Total')}</tbody></table>
</body></html>`;
  const iframe = document.createElement('iframe');
  iframe.title = 'Aged Receivables Print';
  Object.assign(iframe.style, {position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0'});
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument, win = iframe.contentWindow;
  if (!doc || !win) { iframe.remove(); throw new Error('Print view could not be opened.'); }
  doc.open(); doc.write(html); doc.close();
  let removed = false;
  const removeFrame = () => { if (!removed) { removed = true; iframe.remove(); } };
  win.addEventListener('afterprint', removeFrame, {once: true});
  window.setTimeout(removeFrame, 60_000);
  printWhenLogoReady(doc, win, removeFrame);
}
