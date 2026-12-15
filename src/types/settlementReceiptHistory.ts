export interface SettlementHistoryInvoice {
  invoiceId: string;
  invoiceNumber: string;
  amountPaid: number;
}
export interface SettlementHistoryReceipt {
  id: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  paymentDate: string;
  receiptNumber: string;
  reference: string;
  paymentMethod: string;
  currency: string;
  amountPaid: number;
  recordedBy: string;
  operatorName: string;
  recordedAt: string;
  invoices: SettlementHistoryInvoice[];
}
export interface SettlementHistoryResult {
  totalCount: number;
  page: number;
  pageSize: number;
  currencyTotals: Array<{ currency: string; amountPaid: number }>;
  receipts: SettlementHistoryReceipt[];
}
export interface SettlementHistoryFilters {
  customerId?: string;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}
