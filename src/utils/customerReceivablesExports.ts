import ExcelJS from 'exceljs';
import type { CustomerReceivableInvoice } from '../types/invoiceReceivables';
import { companyLogoUrl, printWhenLogoReady, addCompanyLogoToSheet } from './reportBranding';

export interface CustomerInvoiceExportInput {
  customerCode: string;
  customerName: string;
  asOfDate: string;
  fromDate: string;
  toDate: string;
  statusLabel: string;
  invoiceLabel: string;
  rows: CustomerReceivableInvoice[];
}

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch] || ch));
const fmtDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d.slice(8)}/${d.slice(5,7)}/${d.slice(0,4)}` : d || '—';
const details = (i: CustomerReceivableInvoice) => [
  i.invoiceNumber, i.invoiceDate, i.dateDue, i.description, i.currency,
  i.originalAmount, i.amountPaid, i.amountDue, i.status,
  i.paidOn, [i.receiptNumber, i.reference].filter(Boolean).join(' / '), i.paymentMethod,
];
const columns = [
  'Invoice / CM #', 'Invoice Date', 'Date Due', 'Description', 'Currency',
  'Invoice Total', 'Paid', 'Amount Due', 'Status', 'Paid On', 'Receipt / Reference', 'Method',
];
const totals = (rows: CustomerReceivableInvoice[]) => {
  const sums = new Map<string, { invoiced: number; paid: number; due: number }>();
  rows.filter(i => i.status !== 'NeedsReview').forEach(i => {
    const value = sums.get(i.currency) ?? { invoiced: 0, paid: 0, due: 0 };
    value.invoiced += i.originalAmount;
    value.paid += i.amountPaid;
    value.due += i.amountDue;
    sums.set(i.currency, value);
  });
  return [...sums.entries()].sort(([a], [b]) => a.localeCompare(b));
};
const formatRange = (i: CustomerInvoiceExportInput) =>
  `${i.fromDate ? fmtDate(i.fromDate) : 'All'} – ${i.toDate ? fmtDate(i.toDate) : 'All'}`;

export function printCustomerReceivablesInvoices(input: CustomerInvoiceExportInput): void {
  const summary = totals(input.rows).map(([currency, s]) => `
    <tr class="total"><td colspan="5">TOTAL (${escapeHtml(currency)})</td>
    <td class="num">${money(s.invoiced)}</td><td class="num">${money(s.paid)}</td>
    <td class="num">${money(s.due)}</td><td colspan="4"></td></tr>`).join('');
  const body = input.rows.map(i => `<tr>${details(i).map((value, index) =>
    `<td class="${[5,6,7].includes(index) ? 'num' : ''}">${escapeHtml(typeof value === 'number' ? money(value) : value || '—')}</td>`
  ).join('')}</tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"/><title>Customer Receivables</title>
<style>@page{size:A4 landscape;margin:11mm 9mm}body{font-family:Arial,sans-serif;font-size:9px;color:#172033}
header{display:flex;gap:12px;align-items:center;border-bottom:1px solid #334155;padding-bottom:12px;margin-bottom:10px}
header img{width:58px;height:58px;object-fit:contain}h1{font-size:15px;margin:0}h2{font-size:12px;margin:3px 0 0}
.meta{margin:5px 0 12px;line-height:1.6;font-size:10px}table{width:100%;border-collapse:collapse;table-layout:fixed}
th{background:#e2e8f0;text-align:left;font-size:8px}th,td{border-bottom:1px solid #e2e8f0;padding:5px 3px;word-break:break-word;vertical-align:top}
th:nth-child(4){width:18%}th:nth-child(11){width:10%}.num{text-align:right;white-space:nowrap}
thead{display:table-header-group}tr{break-inside:avoid}.total{font-weight:bold;background:#eff6ff}</style></head><body>
<header><img id="cp-report-logo" src="${escapeHtml(companyLogoUrl())}" alt="CP logo"/>
<div><h1>COLOUR PLUS PRINTING SYSTEMS (PVT) LTD</h1><h2>CUSTOMER RECEIVABLES — ${escapeHtml(input.statusLabel.toUpperCase())}</h2></div></header>
<div class="meta"><strong>${escapeHtml(input.customerCode)} — ${escapeHtml(input.customerName)}</strong>
<span style="float:right">Aging as of ${escapeHtml(fmtDate(input.asOfDate))}</span><br/>
Invoice date: ${escapeHtml(formatRange(input))} · Invoice: ${escapeHtml(input.invoiceLabel || 'All')} · ${input.rows.length} invoice(s)</div>
<table><thead><tr>${columns.map(c => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead><tbody>
${body || '<tr><td colspan="12">No invoices match the selected filters.</td></tr>'}${summary}</tbody></table></body></html>`;
  const frame = document.createElement('iframe');
  frame.title = 'Customer Receivables Print';
  Object.assign(frame.style, { position:'fixed', right:'0', bottom:'0', width:'0', height:'0', border:'0' });
  document.body.appendChild(frame);
  const doc = frame.contentDocument, win = frame.contentWindow;
  if (!doc || !win) { frame.remove(); throw new Error('Could not open print view.'); }
  doc.open(); doc.write(html); doc.close();
  let removed = false;
  const cleanup = () => { if (!removed) { removed = true; frame.remove(); } };
  win.addEventListener('afterprint', cleanup, { once:true });
  window.setTimeout(cleanup, 60_000);
  printWhenLogoReady(doc, win, cleanup);
}

export async function exportCustomerReceivablesExcel(input: CustomerInvoiceExportInput): Promise<void> {
  const book = new ExcelJS.Workbook();
  book.creator = 'Colour Plus Printing Systems';
  const sheet = book.addWorksheet('Customer Receivables', {
    views: [{ state:'frozen', ySplit:7 }],
    pageSetup: { paperSize:9, orientation:'landscape', fitToPage:true, fitToWidth:1, fitToHeight:0 },
  });
  sheet.columns = [17,15,15,42,11,17,17,17,17,15,25,17].map(width => ({width}));
  sheet.mergeCells('B1:L1'); sheet.getCell('B1').value = 'COLOUR PLUS PRINTING SYSTEMS (PVT) LTD';
  sheet.mergeCells('B2:L2'); sheet.getCell('B2').value = `CUSTOMER RECEIVABLES — ${input.statusLabel}`;
  sheet.mergeCells('A4:L4'); sheet.getCell('A4').value = `${input.customerCode} — ${input.customerName}`;
  sheet.mergeCells('A5:L5'); sheet.getCell('A5').value = `Invoice date: ${formatRange(input)} | Aging as of: ${fmtDate(input.asOfDate)} | Invoice: ${input.invoiceLabel || 'All'}`;
  sheet.getRow(1).font = { bold:true, size:15 }; sheet.getRow(2).font = { bold:true, size:12 };
  sheet.getRow(4).font = { bold:true };
  await addCompanyLogoToSheet(book, sheet);
  sheet.getRow(7).values = columns;
  sheet.getRow(7).height = 28;
  sheet.getRow(7).font = {bold:true, color:{argb:'FFFFFFFF'}};
  sheet.getRow(7).fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FF1E3A5F'}};
  sheet.getRow(7).alignment = {vertical:'middle', wrapText:true};
  input.rows.forEach((invoice,index) => {
    const row = sheet.addRow(details(invoice));
    if (index % 2) row.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FFF1F5F9'}};
  });
  for (const [currency,s] of totals(input.rows)) {
    const row=sheet.addRow([`TOTAL (${currency})`,'','','','',s.invoiced,s.paid,s.due]);
    row.font={bold:true}; row.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFDBEAFE'}};
  }
  for (let index=8;index<=sheet.rowCount;index++) {
    [6,7,8].forEach(n=>{ sheet.getRow(index).getCell(n).numFmt='#,##0.00;[Red](#,##0.00);"—"'; });
  }
  sheet.autoFilter = {from:{row:7,column:1},to:{row:Math.max(7,sheet.rowCount),column:12}};
  sheet.pageSetup.printArea = `A1:L${sheet.rowCount}`;
  sheet.pageSetup.printTitlesRow = '1:7';
  sheet.headerFooter.oddFooter = 'Colour Plus — Customer Receivables | Page &P of &N';
  const bytes = await book.xlsx.writeBuffer();
  const blob = new Blob([new Uint8Array(bytes)], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url=URL.createObjectURL(blob);
  try {
    const anchor=document.createElement('a');anchor.href=url;
    const safe=(input.customerCode||'customer').replace(/[^a-zA-Z0-9_-]/g,'_');
    anchor.download=`ColourPlus_Receivables_${safe}_${input.statusLabel.replace(/\s+/g,'_')}_${input.asOfDate}.xlsx`;
    document.body.appendChild(anchor);anchor.click();anchor.remove();
  } finally { window.setTimeout(()=>URL.revokeObjectURL(url),30_000); }
}
