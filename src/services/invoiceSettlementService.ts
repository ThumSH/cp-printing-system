import { API, getAuthHeaders } from '../api/client';
import type {
  CreateInvoiceSettlementRequest,
  InvoiceSettlementReceipt,
  OutstandingInvoice,
} from '../types/invoiceSettlement';

const BASE = `${API.BASE}/api/invoice-settlements`;

async function expectJson<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok) {
    const raw = await response.text();
    let message = raw || fallback;
    if (raw) {
      try {
        const json: unknown = JSON.parse(raw);
        if (typeof json === 'string') {
          message = json;
        } else if (json && typeof json === 'object') {
          const body = json as { message?: string; error?: string; title?: string };
          message = body.message || body.error || body.title || fallback;
        }
      } catch {
        // Keep the raw server response.
      }
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export async function getOutstandingInvoices(customerId: string): Promise<OutstandingInvoice[]> {
  const response = await fetch(
    `${BASE}/customers/${encodeURIComponent(customerId)}/outstanding`,
    { headers: getAuthHeaders() }
  );
  return expectJson(response, 'Failed to load outstanding invoices.');
}

export async function getCustomerSettlementHistory(customerId: string): Promise<InvoiceSettlementReceipt[]> {
  const response = await fetch(
    `${BASE}/customers/${encodeURIComponent(customerId)}/history`,
    { headers: getAuthHeaders() }
  );
  return expectJson(response, 'Failed to load settlement history.');
}

export async function createInvoiceSettlement(
  payload: CreateInvoiceSettlementRequest
): Promise<InvoiceSettlementReceipt> {
  const response = await fetch(BASE, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return expectJson(response, 'Failed to settle invoices.');
}
