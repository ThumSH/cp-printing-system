import type { InvoicePaymentStatusDisplay } from '../../types/invoiceReceivables';

export default function InvoicePaymentBadge({ status }: { status: InvoicePaymentStatusDisplay }) {
  const styles: Record<InvoicePaymentStatusDisplay, string> = {
    Settled: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Unpaid: 'bg-amber-50 text-amber-800 border-amber-200',
    NoAmountDue: 'bg-slate-50 text-slate-600 border-slate-200',
    NeedsReview: 'bg-red-50 text-red-700 border-red-200',
    Unknown: 'bg-slate-50 text-slate-500 border-slate-200',
    Loading: 'bg-slate-50 text-slate-500 border-slate-200',
  };
  const labels: Record<InvoicePaymentStatusDisplay, string> = {
    Settled: 'Settled',
    Unpaid: 'Unpaid',
    NoAmountDue: 'No amount due',
    NeedsReview: 'Needs review',
    Unknown: 'Status unavailable',
    Loading: 'Checking status',
  };
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}
