// API response from InvoiceAgingReportsController.cs (Step 2).
export type AgingReportMode = 'outstanding' | 'issued';

export interface AgedReceivableInvoice {
  customerId: string;
  customerCode: string;
  customerName: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dateDue: string;
  currency: string;
  originalAmount: number;
  paidAsOf: number;
  amountDue: number;
  ageBand: string;
}

export interface AgedReceivableTotal {
  customerId: string;
  customerCode: string;
  customerName: string;
  currency: string;
  invoiceCount: number;
  totalInvoiced: number;
  paidAsOf: number;
  amountDue: number;
  notDue: number;
  days0To30: number;
  days31To60: number;
  days61To90: number;
  over90Days: number;
}

export interface AgedReportReviewItem {
  invoiceNumber: string;
  reason: string;
}

export interface AgedReceivablesReport {
  from: string;
  to: string;
  mode: AgingReportMode;
  customerId: string;
  customerTotals: AgedReceivableTotal[];
  grandTotals: AgedReceivableTotal[];
  invoices: AgedReceivableInvoice[];
  reviewItems: AgedReportReviewItem[];
}
