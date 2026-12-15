import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronRight, History, Loader2, RefreshCw, Search } from 'lucide-react';
import { getCustomers } from '../../services/customerService';
import { getSettlementReceiptHistory } from '../../services/settlementReceiptHistoryService';
import type { Customer } from '../../types/customer';
import type { SettlementHistoryResult } from '../../types/settlementReceiptHistory';

const amount = (value: number, currency: string) => `${currency} ${value.toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2})}`;
const date = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
  ? `${value.slice(8)}/${value.slice(5,7)}/${value.slice(0,4)}` : value || '—';
const controls = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900';

export default function SettlementReceiptHistoryPage() {
  const [params] = useSearchParams();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState(params.get('customerId') || '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [openRows, setOpenRows] = useState<string[]>([]);
  const [report, setReport] = useState<SettlementHistoryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const invalidRange = Boolean(from && to && from > to);

  useEffect(() => {
    let active = true;
    void getCustomers().then(items => { if (active) setCustomers(items); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Unable to load customers.'); });
    return () => { active=false; };
  }, []);

  useEffect(() => {
    if (invalidRange) { setReport(null); return; }
    let active=true;
    setLoading(true); setError('');
    void getSettlementReceiptHistory({ customerId, from, to, q:search, page, pageSize:50 })
      .then(result => { if (active) { setReport(result); setOpenRows([]); } })
      .catch(e => { if (active) { setReport(null); setError(e instanceof Error ? e.message : 'Could not load receipts.'); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active=false; };
  }, [customerId, from, to, search, page, refreshKey, invalidRange]);

  const pages = Math.max(1, Math.ceil((report?.totalCount ?? 0) / 50));
  const starting = Math.min((page-1)*50+1, report?.totalCount ?? 0);
  const ending = Math.min(page*50, report?.totalCount ?? 0);
  const totals = useMemo(() => report?.currencyTotals ?? [], [report]);
  const toggle = (id: string) => setOpenRows(old => old.includes(id) ? old.filter(x=>x!==id) : [...old,id]);
  const updateCustomer = (value:string) => {setCustomerId(value);setPage(1);};
  const updateFrom = (value:string) => {setFrom(value);setPage(1);};
  const updateTo = (value:string) => {setTo(value);setPage(1);};

  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex items-center gap-2"><History className="h-5 w-5 text-blue-600" /><h1 className="text-xl font-black text-slate-900">Settlement Receipt History</h1></div>
        <p className="mt-1 text-sm text-slate-500">Recorded payments, receipt references, and the invoices settled by each receipt.</p>
      </div>
      <Link to="/invoice/receivables" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"><ArrowLeft className="h-4 w-4"/>Customer Receivables</Link>
    </div>

    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-bold text-slate-600">Customer
          <select className={controls} value={customerId} onChange={e=>updateCustomer(e.target.value)}>
            <option value="">All customers</option>
            {customers.map(c=><option key={c.id} value={c.id}>{c.customerCode} — {c.customerName}</option>)}
          </select>
        </label>
        <label className="text-xs font-bold text-slate-600">Payment date from
          <input type="date" className={controls} value={from} max={to||undefined} onChange={e=>updateFrom(e.target.value)}/>
        </label>
        <label className="text-xs font-bold text-slate-600">Payment date to
          <input type="date" className={controls} value={to} min={from||undefined} onChange={e=>updateTo(e.target.value)}/>
        </label>
        <form className="text-xs font-bold text-slate-600" onSubmit={e=>{e.preventDefault();setSearch(searchText.trim());setPage(1);}}>
          Search receipt / invoice
          <div className="mt-1 flex gap-1">
            <input className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal" placeholder="Invoice, receipt, reference" value={searchText} onChange={e=>setSearchText(e.target.value)}/>
            <button type="submit" className="rounded-lg bg-blue-600 px-3 text-white" title="Search"><Search className="h-4 w-4"/></button>
          </div>
        </form>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={()=>{setFrom('');setTo('');setSearch('');setSearchText('');setCustomerId('');setPage(1);}} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">Clear filters</button>
        <button type="button" onClick={()=>setRefreshKey(x=>x+1)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700"><RefreshCw className="h-4 w-4"/> Refresh</button>
      </div>
      {invalidRange && <p role="alert" className="mt-3 text-sm font-semibold text-red-600">From Date must be on or before To Date.</p>}
    </section>
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    {report && !loading && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
      <span className="text-sm text-slate-500"><strong>{report.totalCount}</strong> receipt(s) match · {starting}–{ending} shown</span>
      <div className="flex flex-wrap gap-3">{totals.map(t=><span key={t.currency} className="text-sm font-black text-slate-800">Total {t.currency}: {amount(t.amountPaid,t.currency)}</span>)}</div>
    </div>}
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {loading ? <div className="flex items-center justify-center gap-2 p-12 text-slate-500"><Loader2 className="h-5 w-5 animate-spin"/>Loading receipts...</div> :
        <div className="overflow-x-auto"><table className="w-full min-w-240 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-bold uppercase text-slate-500"><tr>
            <th className="px-4 py-3">Payment date</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Receipt No.</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Recorded by</th><th className="px-4 py-3 text-right">Amount paid</th><th className="px-4 py-3">Invoices</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {(report?.receipts ?? []).map(r=><Fragment key={r.id}>
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-4 py-3">{date(r.paymentDate)}</td>
                <td className="px-4 py-3"><Link to={`/invoice/receivables?customerId=${encodeURIComponent(r.customerId)}`} className="font-bold text-blue-700 hover:underline">{r.customerCode}</Link><div className="text-xs text-slate-500">{r.customerName}</div></td>
                <td className="px-4 py-3">{r.receiptNumber || '—'}</td><td className="px-4 py-3">{r.reference || '—'}</td>
                <td className="px-4 py-3">{r.paymentMethod}</td><td className="px-4 py-3">{r.operatorName || r.recordedBy || '—'}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-bold">{amount(r.amountPaid,r.currency)}</td>
                <td className="px-4 py-3"><button type="button" onClick={()=>toggle(r.id)} className="inline-flex items-center gap-1 font-semibold text-blue-700">{r.invoices.length} invoice(s) {openRows.includes(r.id)?<ChevronDown className="h-4 w-4"/>:<ChevronRight className="h-4 w-4"/>}</button></td>
              </tr>
              {openRows.includes(r.id) && <tr key={`${r.id}-detail`} className="bg-blue-50/40"><td colSpan={8} className="px-5 py-3"><div className="flex flex-wrap gap-3">{r.invoices.map(i=><Link key={i.invoiceId} to={`/invoice/${i.invoiceId}`} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:underline">{i.invoiceNumber} · {amount(i.amountPaid,r.currency)}</Link>)}</div></td></tr>}
            </Fragment>)}
            {(report?.receipts.length??0)===0 && <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500">No settlement receipts match these filters.</td></tr>}
          </tbody>
        </table></div>}
      {report && pages>1 && <div className="flex items-center justify-end gap-3 border-t border-slate-200 p-4 text-sm"><button type="button" className="rounded-lg border border-slate-300 px-4 py-2 disabled:opacity-40" disabled={loading||page<=1} onClick={()=>setPage(n=>n-1)}>Previous</button><span>Page {page} of {pages}</span><button type="button" className="rounded-lg border border-slate-300 px-4 py-2 disabled:opacity-40" disabled={loading||page>=pages} onClick={()=>setPage(n=>n+1)}>Next</button></div>}
    </section>
  </div>;
}
