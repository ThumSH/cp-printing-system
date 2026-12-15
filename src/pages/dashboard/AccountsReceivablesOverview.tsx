import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock3, RefreshCw, Wallet } from 'lucide-react';
import { API, getAuthHeaders } from '../../api/client';

interface CustomerBalance {
  customerId: string;
  customerCode: string;
  customerName: string;
  outstandingUsd: number;
  invoiceCount: number;
}
interface Snapshot {
  asOf: string;
  monthStart: string;
  monthOutstandingUsd: number;
  allTimeOutstandingUsd: number;
  monthCollectedUsd: number;
  totalCollectedUsd: number;
  monthInvoicedUsd: number;
  totalInvoicedUsd: number;
  outstandingInvoiceCount: number;
  settledInvoiceCount: number;
  monthPaymentCount: number;
  customerCountWithOutstanding: number;
  reviewCount: number;
  notDueUsd: number;
  days0To30Usd: number;
  days31To60Usd: number;
  days61To90Usd: number;
  over90DaysUsd: number;
  topCustomers: CustomerBalance[];
}
const money = (n: number) => `USD ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dateDisplay = (d: string) => d ? d.split('-').reverse().join('/') : '—';

export default function AccountsReceivablesOverview() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API.BASE}/api/accounts-receivables-dashboard`, {
        headers: getAuthHeaders(), signal,
      });
      if (!response.ok) throw new Error(`Receivables dashboard API returned HTTP ${response.status}`);
      const result = await response.json() as Snapshot;
      if (!signal?.aborted) setData(result);
    } catch (e) {
      if (!signal?.aborted) setError(e instanceof Error ? e.message : 'Could not load receivables overview.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const cards = data ? [
    { label: 'This Month Outstanding', value: money(data.monthOutstandingUsd), description: 'Unpaid balance of invoices issued this month', icon: Clock3 },
    { label: 'Total Customer Outstanding', value: money(data.allTimeOutstandingUsd), description: `${data.outstandingInvoiceCount} unpaid invoices`, icon: Wallet },
    { label: 'Collected This Month', value: money(data.monthCollectedUsd), description: `${data.monthPaymentCount} invoice payments`, icon: CheckCircle2 },
    { label: 'Collected All Time', value: money(data.totalCollectedUsd), description: `${data.settledInvoiceCount} settled invoices`, icon: CheckCircle2 },
  ] : [];
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900">Receivables Overview</h2>
          <p className="text-xs text-slate-500">USD balances · {data ? `as of ${dateDisplay(data.asOf)}` : 'Current accounting snapshot'}</p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/invoice/outstanding-report" className="text-xs font-bold text-blue-700 hover:underline">All customer balances <ArrowUpRight className="inline h-3.5 w-3.5" /></Link>
          <button type="button" onClick={() => void load()} disabled={loading} className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 disabled:opacity-40" title="Refresh receivables" aria-label="Refresh receivables"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
      </div>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}. Verify that the backend dashboard controller is running.</div>}
      {!data && loading && <div className="rounded-xl bg-white p-8 text-sm text-slate-500">Loading receivables overview...</div>}
      {data && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(({ label, value, description, icon: Icon }) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-500"><Icon className="h-4 w-4 text-blue-600" />{label}</div>
            <div className="text-xl font-black tabular-nums text-slate-900">{value}</div>
            <p className="mt-2 text-[11px] text-slate-500">{description}</p>
          </div>)}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-black text-slate-800">Outstanding by Age</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {([['Not due', data.notDueUsd],['0–30 days', data.days0To30Usd],['31–60 days', data.days31To60Usd],['61–90 days', data.days61To90Usd],['Over 90 days', data.over90DaysUsd]] as const).map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-sm font-bold tabular-nums text-slate-900">{money(value)}</p></div>)}
              <div className="rounded-lg bg-blue-50 p-3"><p className="text-xs text-blue-700">Customers with balance</p><p className="mt-1 text-lg font-black text-blue-800">{data.customerCountWithOutstanding}</p></div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-black text-slate-800">Highest Outstanding Customers</h3>
            {data.topCustomers.length === 0 ? <p className="text-sm text-slate-500">No outstanding customers.</p> : <div className="divide-y divide-slate-100">
              {data.topCustomers.map(c => <Link key={c.customerId} to={`/invoice/receivables?customerId=${encodeURIComponent(c.customerId)}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50">
                <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{c.customerCode} · {c.customerName}</p><p className="text-[11px] text-slate-500">{c.invoiceCount} unpaid invoices</p></div>
                <span className="shrink-0 text-sm font-black tabular-nums text-blue-700">{money(c.outstandingUsd)}</span>
              </Link>)}
            </div>}
          </div>
        </div>
        {data.reviewCount > 0 && <Link to="/invoice/outstanding-report" className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800"><AlertTriangle className="h-4 w-4" />{data.reviewCount} invoice(s) need accounting review; displayed totals exclude them.</Link>}
        <div className="flex flex-wrap gap-4 text-xs font-semibold text-blue-700">
          <Link to="/invoice/settle" className="hover:underline">Settle invoices</Link>
          <Link to="/invoice/receivables" className="hover:underline">Customer receivables</Link>
          <Link to="/invoice/outstanding-report" className="hover:underline">Full outstanding report</Link>
        </div>
      </>}
    </section>
  );
}
