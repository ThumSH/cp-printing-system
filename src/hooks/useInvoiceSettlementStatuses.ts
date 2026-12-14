import { useEffect, useState } from 'react';
import { getInvoicePaymentStatuses } from '../services/invoiceReceivablesService';
import type {
  InvoicePaymentStatus,
  InvoicePaymentStatusDisplay,
} from '../types/invoiceReceivables';

interface StatusState {
  key: string;
  statuses: Record<string, InvoicePaymentStatus>;
  error: string;
}

// One status request per list/page, not one request per invoice row.
// Unverified invoices NEVER display an optimistic "Unpaid" status.
export function useInvoiceSettlementStatuses(invoiceIds: string[]) {
  const key = Array.from(new Set(invoiceIds)).sort().join(',');
  const [state, setState] = useState<StatusState>({
    key: '', statuses: {}, error: '',
  });

  useEffect(() => {
    let active = true;
    const ids = key ? key.split(',') : [];
    if (ids.length === 0) {
      setState({ key, statuses: {}, error: '' });
      return () => { active = false; };
    }

    async function load() {
      try {
        const results = await getInvoicePaymentStatuses(ids);
        if (!active) return;
        const statuses: Record<string, InvoicePaymentStatus> = {};
        for (const entry of results) statuses[entry.invoiceId] = entry.status;
        setState({ key, statuses, error: '' });
      } catch (caught) {
        if (!active) return;
        setState({
          key, statuses: {},
          error: caught instanceof Error ? caught.message : 'Payment status unavailable.',
        });
      }
    }
    void load();
    return () => { active = false; };
  }, [key]);

  const loading = state.key !== key;
  const statusFor = (invoiceId: string): InvoicePaymentStatusDisplay =>
    loading ? 'Loading' : (state.statuses[invoiceId] || 'Unknown');

  return { statusFor, loading, error: loading ? '' : state.error };
}
