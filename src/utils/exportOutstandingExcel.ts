import ExcelJS from 'exceljs';
import { addCompanyLogoToSheet } from './reportBranding';
import type { OutstandingReport } from './outstandingPrintReport';
import { displayOutstandingDate, displayOutstandingInvoiceDateRange } from './outstandingPrintReport';

// Export the exact same outstanding rows/totals as the Print button.
export async function exportOutstandingExcel(report: OutstandingReport): Promise<void> {
  const book = new ExcelJS.Workbook();
  book.creator = 'Colour Plus Printing Systems';
  const sheet = book.addWorksheet('Aged Receivables', {
    views: [{ state: 'frozen', ySplit: 7 }],
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  sheet.columns = [
    { key: 'customer', width: 34 }, { key: 'invoice', width: 19 },
    { key: 'notDue', width: 16 }, { key: 'd0', width: 16 },
    { key: 'd31', width: 16 }, { key: 'd61', width: 16 },
    { key: 'over90', width: 20 }, { key: 'amountDue', width: 20 },
  ];
  sheet.mergeCells('C1:H1'); sheet.getCell('C1').value = 'COLOUR PLUS PRINTING SYSTEMS (PVT) LTD';
  sheet.mergeCells('A2:H2'); sheet.getCell('A2').value = 'AGED RECEIVABLES';
  sheet.mergeCells('A3:H3'); sheet.getCell('A3').value = `As of ${displayOutstandingDate(report.asOfDate)}`;
  sheet.mergeCells('A4:H4'); sheet.getCell('A4').value = `Customer: ${report.customerCode} — ${report.customerName}`;
  sheet.mergeCells('A5:H5'); sheet.getCell('A5').value = `Currency: ${report.currency}`;
  sheet.mergeCells('A6:H6'); sheet.getCell('A6').value = displayOutstandingInvoiceDateRange(report);
  sheet.getRow(1).font = { bold: true, size: 15 };
  sheet.getRow(2).font = { bold: true, size: 13 };
  sheet.getRow(4).font = { bold: true };
  await addCompanyLogoToSheet(book, sheet);
  const header = sheet.getRow(7);
  header.values = ['Customer ID / Customer', 'Invoice/CM #', 'Not Due', '0–30', '31–60', '61–90', 'Over 90 days', 'Amount Due'];
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
  header.height = 30;
  header.alignment = { vertical: 'middle', wrapText: true };
  report.rows.forEach((invoice, index) => {
    const row = sheet.addRow([
      index === 0 ? `${report.customerCode} — ${report.customerName}` : '',
      invoice.invoiceNumber,
      invoice.notDue || null, invoice.days0To30 || null,
      invoice.days31To60 || null, invoice.days61To90 || null,
      invoice.over90Days || null, invoice.amountDue,
    ]);
    if (index % 2 === 1) row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  });
  const totals = [report.totals.notDue, report.totals.days0To30, report.totals.days31To60,
    report.totals.days61To90, report.totals.over90Days, report.totals.amountDue];
  for (const label of ['CUSTOMER TOTAL', 'REPORT TOTAL']) {
    const row = sheet.addRow([label, '', ...totals]);
    row.font = { bold: true };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
  }
  for (let i = 8; i <= sheet.rowCount; i += 1) {
    for (let col = 3; col <= 8; col += 1) {
      const cell = sheet.getRow(i).getCell(col);
      cell.numFmt = '#,##0.00;[Red](#,##0.00);"—"';
      cell.alignment = { horizontal: 'right' };
    }
  }
  sheet.pageSetup.printTitlesRow = '1:7';
  sheet.pageSetup.printArea = `A1:H${sheet.rowCount}`;
  sheet.headerFooter.oddFooter = `Colour Plus — Aged Receivables (${report.currency})  |  Page &P of &N`;
  const bytes = await book.xlsx.writeBuffer();
  const blob = new Blob([new Uint8Array(bytes)], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    const safeCode = report.customerCode.replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `ColourPlus_Outstanding_${safeCode}_${report.asOfDate}_${report.currency}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
