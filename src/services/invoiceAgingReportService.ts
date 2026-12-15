import { API, getAuthHeaders } from '../api/client';
import type { AgedReceivablesReport, AgingReportMode } from '../types/invoiceAgingReport';

export interface AgedReportFilters {
  from: string;
  to: string;
  mode: AgingReportMode;
  customerId?: string;
}

/** Read-only reporting endpoint added in backend Step 2. */
export async function getAgedReceivablesReport(
  filters: AgedReportFilters,
): Promise<AgedReceivablesReport> {
  const params = new URLSearchParams({
    from: filters.from,
    to: filters.to,
    mode: filters.mode,
  });
  if (filters.customerId) params.set('customerId', filters.customerId);

  const response = await fetch(`${API.BASE}/api/invoice-receivables/reports/aged?${params}`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Aged receivables report failed (${response.status}): ${message.slice(0, 250)}`);
  }
  return response.json() as Promise<AgedReceivablesReport>;
}
