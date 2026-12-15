import ExcelJS from 'exceljs';
import { addCompanyLogoToSheet } from './reportBranding';
import type { AgedReceivablesReport } from '../types/invoiceAgingReport';
import {
  AGE_FIELDS, customerRowsForCurrency, invoiceRowsForCurrency, reportCurrencies,
  reportScope, totalForCurrency, verifyReport,
} from './allCustomerOutstandingReport';

const NAVY = 'FF17345A';
const PALE = 'FFEAF1F9';
const AMOUNT_FORMAT = '#,##0.00;[Red](#,##0.00);"—"';

function styleHeader(row: ExcelJS.Row): void {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
  row.alignment = { vertical: 'middle', wrapText: true };
  row.height = 30;
}
function styleTotal(row: ExcelJS.Row): void {
  row.font = { bold: true };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PALE } };
}
function currencyCells(row: ExcelJS.Row, start: number, end: number): void {
  for (let col = start; col <= end; col++) {
    const cell = row.getCell(col);
    cell.numFmt = AMOUNT_FORMAT;
    cell.alignment = { horizontal: 'right' };
  }
}

export async function exportAllCustomerOutstandingExcel(
  report: AgedReceivablesReport,
  showZeroBalances = false,
): Promise<void> {
  verifyReport(report);
  const book = new ExcelJS.Workbook();
  book.creator = 'Colour Plus Printing Systems';
  book.created = new Date();
  const scope = reportScope(report);
  const currencies = reportCurrencies(report);

  const summary = book.addWorksheet('Customer Totals', {
    views: [{ state: 'frozen', ySplit: 5 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  summary.columns = [
    { key: 'code', width: 17 }, { key: 'customer', width: 43 },
    { key: 'notDue', width: 17 }, { key: 'd0', width: 17 },
    { key: 'd31', width: 17 }, { key: 'd61', width: 17 },
    { key: 'over90', width: 19 }, { key: 'due', width: 21 },
  ];
  summary.mergeCells('C1:H1'); summary.getCell('C1').value = 'COLOUR PLUS PRINTING SYSTEMS (PVT) LTD';
  summary.mergeCells('A2:H2'); summary.getCell('A2').value = 'AGED RECEIVABLES — ALL CUSTOMER TOTALS (USD)';
  summary.mergeCells('A3:H3'); summary.getCell('A3').value = scope;
  // Keep essential exception disclosure concise; details remain in Review Items.
  if (report.reviewItems.length) {
    summary.mergeCells('A5:H5');
    summary.getCell('A5').value = `Excluded from totals: ${report.reviewItems.length} invoice(s).`;
    summary.getRow(5).font = { color: { argb: 'FF475569' } };
  }
  summary.getRow(1).font = { bold: true, size: 15 };
  summary.getRow(2).font = { bold: true, size: 13 };
  await addCompanyLogoToSheet(book, summary);

  for (const currency of currencies) {
    const total = totalForCurrency(report, currency);
    if (!total) continue;
    summary.addRow([]);
    const sub = summary.addRow([`Currency: ${currency}`]);
    summary.mergeCells(sub.number, 1, sub.number, 8);
    sub.font = { bold: true, size: 12 };
    const header = summary.addRow(['Customer ID', 'Customer Name',
      'Not Due', '0–30', '31–60', '61–90', 'Over 90 days', 'Amount Due']);
    styleHeader(header);
    for (const c of customerRowsForCurrency(report, currency, showZeroBalances)) {
      const row = summary.addRow([c.customerCode, c.customerName, c.notDue,
        c.days0To30, c.days31To60, c.days61To90, c.over90Days, c.amountDue]);
      currencyCells(row, 3, 8);
    }
    const grand = summary.addRow(['REPORT TOTAL', '', ...AGE_FIELDS.map(({ key }) => total[key]), total.amountDue]);
    styleTotal(grand);
    currencyCells(grand, 3, 8);
  }
  if (currencies.length === 0) summary.addRow(['No matching invoices.']);
  summary.pageSetup.printTitlesRow = '1:5';
  summary.pageSetup.printArea = `A1:H${summary.rowCount}`;
  summary.headerFooter.oddFooter = 'Colour Plus — All Customer Aged Receivables | Page &P of &N';

  const details = book.addWorksheet('Outstanding Invoices', {
    views: [{ state: 'frozen', ySplit: 6 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  details.columns = [
    { width: 16 }, { width: 40 }, { width: 26 }, { width: 17 }, { width: 17 },
    { width: 15 }, { width: 18 }, { width: 18 }, { width: 18 },
  ];
  details.mergeCells('C1:I1'); details.getCell('C1').value = 'COLOUR PLUS PRINTING SYSTEMS (PVT) LTD';
  details.mergeCells('A2:I2'); details.getCell('A2').value = 'OUTSTANDING INVOICE DETAILS (USD)';
  details.mergeCells('A3:I3'); details.getCell('A3').value = scope;
  details.getRow(1).font = { bold: true, size: 15 };
  details.getRow(2).font = { bold: true, size: 13 };
  await addCompanyLogoToSheet(book, details);
  const detailHeader = details.getRow(6);
  detailHeader.values = ['Customer ID', 'Customer Name', 'Invoice / CM #',
    'Invoice Date', 'Date Due', 'Age', 'Invoiced', 'Paid as of', 'Amount Due'];
  styleHeader(detailHeader);
  for (const currency of currencies) {
    const section = details.addRow([`Currency: ${currency}`]);
    details.mergeCells(section.number, 1, section.number, 9);
    section.font = { bold: true, color: { argb: NAVY } };
    const visible = invoiceRowsForCurrency(report, currency);
    for (const invoice of visible) {
      const row = details.addRow([
        invoice.customerCode, invoice.customerName, invoice.invoiceNumber,
        invoice.invoiceDate, invoice.dateDue, invoice.ageBand,
        invoice.originalAmount, invoice.paidAsOf, invoice.amountDue,
      ]);
      currencyCells(row, 7, 9);
    }
    const total = totalForCurrency(report, currency);
    if (total) {
      const row = details.addRow([`TOTAL (${currency})`, '', '', '', '', '',
        visible.reduce((sum, x) => sum + x.originalAmount, 0),
        visible.reduce((sum, x) => sum + x.paidAsOf, 0),
        total.amountDue]);
      styleTotal(row);
      currencyCells(row, 7, 9);
    }
  }
  if (currencies.length === 0) details.addRow(['No outstanding invoices.']);
  details.pageSetup.printTitlesRow = '1:6';
  details.pageSetup.printArea = `A1:I${details.rowCount}`;
  details.headerFooter.oddFooter = 'Colour Plus — Outstanding Invoice Details | Page &P of &N';

  if (report.reviewItems.length > 0) {
    const review = book.addWorksheet('Review Items');
    review.columns = [{ width: 32 }, { width: 90 }];
    review.getCell('B1').value = 'COLOUR PLUS PRINTING SYSTEMS (PVT) LTD';
    review.getCell('B2').value = 'EXCLUDED INVOICES';
    review.getRow(1).font = { bold: true, size: 15 };
    await addCompanyLogoToSheet(book, review);
    const header = review.getRow(4);
    header.values = ['Invoice / CM #', 'Reason excluded from report'];
    styleHeader(header);
    for (const issue of report.reviewItems) review.addRow([issue.invoiceNumber, issue.reason]);
    review.autoFilter = { from: 'A4', to: `B${review.rowCount}` };
  }

  const buffer = await book.xlsx.writeBuffer();
  const blob = new Blob([new Uint8Array(buffer)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `ColourPlus_AllCustomerOutstanding_${report.to}_${report.mode}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
