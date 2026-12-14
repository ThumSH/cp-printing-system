import { API, getAuthHeaders } from '../api/client';
import type {
  CustomerReceivables,
  InvoicePaymentStatusDto,
} from '../types/invoiceReceivables';

const BASE = `${API.BASE}/api/invoice-receivables`;

async function jsonOrThrow<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok) {
    const raw = await response.text();
    let message = fallback;
    if (raw) {
      try {
        const body: unknown = JSON.parse(raw);
        if (typeof body === 'string') message = body;
        else if (body && typeof body === 'object') {
          const obj = body as { message?: string; error?: string; title?: string };
          message = obj.message || obj.error || obj.title || fallback;
        }
      } catch {
        message = raw.slice(0, 300);
      }
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export async function getInvoicePaymentStatuses(invoiceIds: string[]): Promise<InvoicePaymentStatusDto[]> {
  if (invoiceIds.length === 0) return [];
  const response = await fetch(`${BASE}/statuses`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ invoiceIds }),
  });
  return jsonOrThrow(response, 'Could not load invoice payment statuses.');
}

export async function getCustomerReceivables(
  customerId: string,
  asOfDate: string
): Promise<CustomerReceivables> {
  const params = new URLSearchParams({ asOf: asOfDate });
  const response = await fetch(
    `${BASE}/customers/${encodeURIComponent(customerId)}?${params}`,
    { headers: getAuthHeaders() }
  );
  return jsonOrThrow(response, 'Failed to load customer receivables.');
}
