import { API, getAuthHeaders } from '../api/client';
import type { SettlementHistoryFilters, SettlementHistoryResult } from '../types/settlementReceiptHistory';

export async function getSettlementReceiptHistory(filters: SettlementHistoryFilters): Promise<SettlementHistoryResult> {
  const search = new URLSearchParams();
  if (filters.customerId) search.set('customerId', filters.customerId);
  if (filters.from) search.set('from', filters.from);
  if (filters.to) search.set('to', filters.to);
  if (filters.q) search.set('q', filters.q);
  search.set('page', String(filters.page ?? 1));
  search.set('pageSize', String(filters.pageSize ?? 50));
  const response = await fetch(`${API.BASE}/api/settlement-receipt-history?${search.toString()}`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || 'Could not load settlement receipts.');
  }
  return response.json() as Promise<SettlementHistoryResult>;
}
