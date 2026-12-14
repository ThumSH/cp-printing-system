export type SettlementCurrency = 'USD' | 'LKR';
export type SettlementPaymentMethod = 'Cash' | 'Cheque' | 'Credit Card' | 'Bank';

export interface OutstandingInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dateDue: string;
  description: string;
  currency: SettlementCurrency;
  amountDue: number;
}

export interface CreateInvoiceSettlementRequest {
  customerId: string;
  reference: string;
  receiptNumber: string;
  paymentDate: string; // yyyy-MM-dd, serialized as DateOnly in ASP.NET Core
  paymentMethod: SettlementPaymentMethod;
  currency: SettlementCurrency;
  invoiceIds: string[];
}

export interface SettlementReceiptItem {
  invoiceId: string;
  invoiceNumber: string;
  amountPaid: number;
}

export interface InvoiceSettlementReceipt {
  id: string;
  customerId: string;
  reference: string;
  receiptNumber: string;
  paymentDate: string;
  paymentMethod: SettlementPaymentMethod;
  currency: SettlementCurrency;
  totalPaid: number;
  recordedBy: string;
  operatorName: string;
  recordedAt: string;
  items: SettlementReceiptItem[];
}
