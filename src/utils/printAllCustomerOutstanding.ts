import type { AgedReceivablesReport } from '../types/invoiceAgingReport';
import { companyLogoUrl, printWhenLogoReady } from './reportBranding';
import {
  AGE_FIELDS, customerRowsForCurrency, escapeReportHTML, invoiceRowsForCurrency,
  money, reportCurrencies, reportScope, showDate, totalForCurrency, verifyReport,
} from './allCustomerOutstandingReport';

const e = escapeReportHTML;
const cell = (value: number): string => `<td class="num">${value ? e(money(value)) : '—'}</td>`;

export function printAllCustomerOutstanding(
  report: AgedReceivablesReport,
  includeInvoiceDetails: boolean,
  showZeroBalances: boolean,
): void {
  verifyReport(report);
  const currencies = reportCurrencies(report);
  const tableHeader = `<thead><tr><th>Customer ID / Customer</th><th>Not Due</th><th>0–30</th>
    <th>31–60</th><th>61–90</th><th>Over 90 days</th><th>Amount Due</th></tr></thead>`;

  const sections = currencies.map((currency) => {
    const totals = totalForCurrency(report, currency);
    if (!totals) return '';
    const rows = customerRowsForCurrency(report, currency, showZeroBalances);
    const body = rows.map((customer) => `<tr><td class="customer">${e(customer.customerCode)}<span class="name">${e(customer.customerName)}</span></td>
      ${AGE_FIELDS.map(({ key }) => cell(customer[key])).join('')}${cell(customer.amountDue)}</tr>`).join('');
    const grand = `<tr class="grand"><td>REPORT TOTAL (${e(currency)})</td>
      ${AGE_FIELDS.map(({ key }) => cell(totals[key])).join('')}${cell(totals.amountDue)}</tr>`;

    const detailRows = invoiceRowsForCurrency(report, currency);
    const details = !includeInvoiceDetails ? '' : `
      <h3>Outstanding invoice details — ${e(currency)}</h3>
      <table class="detail"><thead><tr><th>Customer</th><th>Invoice / CM #</th><th>Invoice Date</th><th>Due Date</th>
      <th>Age</th><th>Amount Due</th></tr></thead><tbody>
      ${detailRows.map((invoice) => `<tr><td>${e(invoice.customerCode)} — ${e(invoice.customerName)}</td>
       <td>${e(invoice.invoiceNumber)}</td><td>${e(showDate(invoice.invoiceDate))}</td>
       <td>${e(showDate(invoice.dateDue))}</td><td>${e(invoice.ageBand)}</td>${cell(invoice.amountDue)}</tr>`).join('')
       || '<tr><td colspan="6">No outstanding invoices in this currency.</td></tr>'}
      </tbody></table>`;

    return `<section><h2>Currency: ${e(currency)}</h2><table>${tableHeader}<tbody>
      ${body || '<tr><td colspan="7">No matching customers.</td></tr>'}${grand}</tbody></table>
      ${details}</section>`;
  }).join('');

  // Keep the omitted-invoice count visible without the previous warning paragraph.
  const exclusions = report.reviewItems.length
    ? `<p class="exclusions">Excluded from totals: ${report.reviewItems.length} invoice(s).</p>`
    : '';
  const html = `<!doctype html><html><head><meta charset="utf-8" />
  <title>Colour Plus — All Customer Aged Receivables</title>
  <style>
  @page { size: A4 landscape; margin: 12mm; }
  body { margin: 0; color: #172133; font: 10px Arial, sans-serif; }
  header { text-align:center; border-bottom: 1px solid #64748b; padding-bottom: 9px; margin-bottom: 12px; }
  .brand { display: flex; justify-content: center; align-items: center; gap: 12px; }
  .brand img { display: block; width: 54px; height: 54px; object-fit: contain; }
  header h1 { font-size: 16px; margin: 0 0 3px; }
  header h2 { font-size: 13px; margin: 0 0 6px; }
  header p { margin: 0; color: #334155; }
  h2 { font-size: 12px; margin: 18px 0 7px; }
  h3 { font-size: 10px; margin-top: 16px; }
  table { border-collapse: collapse; width: 100%; table-layout: fixed; }
  thead { display: table-header-group; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 5px 6px; vertical-align: top; }
  th { background: #e2e8f0; text-align: right; font-size: 9px; }
  th:first-child { text-align: left; width: 29%; }
  .num { white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
  .customer { font-weight: bold; overflow-wrap: anywhere; }
  .name { display: block; font-weight: normal; margin-top: 2px; }
  .grand { font-weight: bold; background: #f1f5f9; border-top: 2px solid #334155; }
  .detail th:first-child { width: 30%; }
  .detail th:nth-child(2) { width: 20%; }
  .detail th:nth-child(3), .detail th:nth-child(4) { width: 13%; }
  .detail th:nth-child(5) { width: 10%; }
  .detail td:last-child { text-align: right; }
  section { page-break-inside: auto; }
  tr { break-inside: avoid; }
  .exclusions { margin-top: 10px; color: #475569; font-size: 9px; }
  </style></head><body>
  <header><div class="brand"><img id="cp-report-logo" alt="Colour Plus logo" src="${e(companyLogoUrl())}" />
    <div><h1>COLOUR PLUS PRINTING SYSTEMS (PVT) LTD</h1>
    <h2>AGED RECEIVABLES — ALL CUSTOMERS (USD)</h2>
    <p>${e(reportScope(report))}</p></div></div></header>
  ${sections || '<p>No matching invoices.</p>'}${exclusions}
  </body></html>`;

  const iframe = document.createElement('iframe');
  iframe.title = 'All Customer Outstanding Print';
  Object.assign(iframe.style, { position: 'fixed', left: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) {
    iframe.remove();
    throw new Error('Print view could not be created.');
  }
  doc.open();
  doc.write(html);
  doc.close();
  let cleaned = false;
  function cleanup() {
    if (!cleaned) { cleaned = true; iframe.remove(); }
  }
  win.addEventListener('afterprint', cleanup, { once: true });
  window.setTimeout(cleanup, 60_000);
  printWhenLogoReady(doc, win, cleanup);
}
