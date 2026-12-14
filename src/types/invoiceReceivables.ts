export type InvoicePaymentStatus = 'Settled' | 'Unpaid' | 'NoAmountDue' | 'NeedsReview';
export type InvoicePaymentStatusDisplay = InvoicePaymentStatus | 'Unknown' | 'Loading';
export type InvoiceCurrency = 'USD' | 'LKR';

export interface InvoicePaymentStatusDto {
  invoiceId: string;
  status: InvoicePaymentStatus;
}

export interface CustomerReceivableInvoice {
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dateDue: string;
  description: string;
  currency: InvoiceCurrency;
  status: InvoicePaymentStatus;
  originalAmount: number;
  amountPaid: number;
  amountDue: number;
  ageBand: string;
  overdueDays: number | null;
  receiptId: string;
  receiptNumber: string;
  reference: string;
  paymentMethod: string;
  paidOn: string;
}

export interface ReceivableCurrencySummary {
  currency: InvoiceCurrency;
  totalInvoiced: number;
  totalPaid: number;
  outstanding: number;
  notDue: number;
  days0To30: number;
  days31To60: number;
  days61To90: number;
  over90Days: number;
}

export interface CustomerReceivables {
  customerId: string;
  customerCode: string;
  customerName: string;
  asOfDate: string;
  fullySettled: boolean;
  needsReviewCount: number;
  currencySummaries: ReceivableCurrencySummary[];
  invoices: CustomerReceivableInvoice[];
}
