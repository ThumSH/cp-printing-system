import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileSpreadsheet, History, Loader2, Printer, RefreshCw, Search } from 'lucide-react';
import { getCustomers } from '../../services/customerService';
import { getCustomerReceivables } from '../../services/invoiceReceivablesService';
import InvoicePaymentBadge from '../../components/invoice/InvoicePaymentBadge';
import type { Customer } from '../../types/customer';
import type { CustomerReceivables, CustomerReceivableInvoice } from '../../types/invoiceReceivables';
import { printCustomerReceivablesInvoices, exportCustomerReceivablesExcel } from '../../utils/customerReceivablesExports';

type ViewFilter = 'All' | 'Unpaid' | 'Settled' | 'NeedsReview' | 'NoAmountDue';

function todayLocalISO(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function displayDate(value?: string | null): string {
  if (!value) return '—';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const [year, month, day] = value.split('-');
  return `${month}/${day}/${year}`;
}

function amount(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const allFilters: { value: ViewFilter; label: string }[] = [
  { value: 'All', label: 'All invoices' },
  { value: 'Unpaid', label: 'Outstanding' },
  { value: 'Settled', label: 'Settled' },
  { value: 'NeedsReview', label: 'Needs review' },
  { value: 'NoAmountDue', label: 'No amount due' },
];

function currencyTotal(value: number, currency: string): string {
  return `${currency} ${amount(value)}`;
}

export default function CustomerReceivablesPage() {
  const [params] = useSearchParams();
  const [customerId, setCustomerId] = useState(() => params.get('customerId') || '');
  const [asOf, setAsOf] = useState(todayLocalISO);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [report, setReport] = useState<CustomerReceivables | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<ViewFilter>('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadCustomers() {
      try {
        const list = await getCustomers();
        if (active) setCustomers(list);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : 'Unable to load customers.');
      } finally {
        if (active) setLoadingCustomers(false);
      }
    }
    void loadCustomers();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!customerId) {
      setReport(null);
      setError('');
      return () => { active = false; };
    }
    async function loadReceivables() {
      setLoadingReport(true);
      setError('');
      try {
        const result = await getCustomerReceivables(customerId, asOf);
        if (!active) return;
        setReport(result);
      } catch (caught) {
        if (!active) return;
        setReport(null);
        setError(caught instanceof Error ? caught.message : 'Unable to load customer receivables.');
      } finally {
        if (active) setLoadingReport(false);
      }
    }
    void loadReceivables();
    return () => { active = false; };
  }, [customerId, asOf, refreshKey]);

  // Only filter the displayed invoice table by invoice date.
  // Existing receivables summaries remain unchanged; history is on a separate page.
  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);
  const visibleInvoices = useMemo(() => {
    const invoices = report?.invoices ?? [];
    if (invalidDateRange) return [];
    return invoices.filter((invoice) => {
      if (filter !== 'All' && invoice.status !== filter) return false;
      if (selectedInvoiceId && invoice.invoiceId !== selectedInvoiceId) return false;
      if (invoiceSearch && !invoice.invoiceNumber.toLowerCase().includes(invoiceSearch.toLowerCase())) return false;
      const date = invoice.invoiceDate;
      if ((fromDate || toDate) && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
      if (fromDate && date < fromDate) return false;
      if (toDate && date > toDate) return false;
      return true;
    });
  }, [report, filter, fromDate, toDate, selectedInvoiceId, invoiceSearch, invalidDateRange]);

  const invoiceOptions = useMemo(() => [...(report?.invoices ?? [])].sort((a, b) =>
    a.invoiceNumber.localeCompare(b.invoiceNumber)), [report]);

  const unpaidCount = report?.invoices.filter((i) => i.status === 'Unpaid').length ?? 0;
  const paidCount = report?.invoices.filter((i) => i.status === 'Settled').length ?? 0;
  const selectedCustomer = customers.find((customer) => customer.id === customerId);

  function exportInput() {
    if (!report || !selectedCustomer) throw new Error('Select a customer first.');
    if (invalidDateRange) throw new Error('Choose a valid invoice date range.');
    return {
      customerCode: selectedCustomer.customerCode,
      customerName: selectedCustomer.customerName,
      asOfDate: asOf,
      fromDate, toDate,
      statusLabel: allFilters.find(item => item.value === filter)?.label || 'All invoices',
      invoiceLabel: selectedInvoiceId
        ? invoiceOptions.find(item => item.invoiceId === selectedInvoiceId)?.invoiceNumber || selectedInvoiceId
        : invoiceSearch || 'All',
      rows: visibleInvoices,
    };
  }
  function handlePrint() {
    try { printCustomerReceivablesInvoices(exportInput()); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to print invoice report.'); }
  }
  async function handleExcel() {
    try { await exportCustomerReceivablesExcel(exportInput()); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to export invoice report.'); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-blue-600" />
            <h1 className="text-xl font-black text-slate-900">Customer Receivables</h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Customer invoice history, outstanding balances and aged receivables.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/invoice/settle" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
            Settle Invoice
          </Link>
          <Link to={`/invoice/settlement-history${customerId ? `?customerId=${encodeURIComponent(customerId)}` : ''}`} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50">
            <History className="h-4 w-4" /> Settlement History
          </Link>
          <Link to="/invoice/search" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50">
            <ArrowLeft className="h-4 w-4" /> Invoice Search
          </Link>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-end gap-4">
          <label className="min-w-64 flex-1 text-xs font-bold text-slate-600">
            Customer
            <select value={customerId} disabled={loadingCustomers} onChange={(e) => { setCustomerId(e.target.value); setFilter('All'); setSelectedInvoiceId(''); setSearchDraft(''); setInvoiceSearch(''); }}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900">
              <option value="">{loadingCustomers ? 'Loading customers...' : 'Select customer'}</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.customerCode} — {c.customerName}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">
            Report as of
            <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)}
              className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900" />
          </label>
          <button type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={!customerId || loadingReport}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${loadingReport ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
        {selectedCustomer && <p className="mt-3 text-xs text-slate-500">Customer: {selectedCustomer.customerName} · Code: {selectedCustomer.customerCode} · TIN: {selectedCustomer.tinNumber || '—'}</p>}
      </section>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
      {loadingReport && <div className="flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-12 text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading receivables...</div>}
      {!customerId && !loadingReport && <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Choose a customer to view their invoices and payment history.</div>}

      {report && !loadingReport && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            {report.fullySettled ? (
              <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800"><CheckCircle2 className="h-4 w-4" /> Customer fully settled</span>
            ) : unpaidCount > 0 ? (
              <span className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-bold text-amber-800">{unpaidCount} outstanding invoice(s)</span>
            ) : (
              <span className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700">No outstanding payments recorded</span>
            )}
            <span className="text-sm text-slate-500">{paidCount} settled · {report.invoices.length} invoices in total</span>
            {report.needsReviewCount > 0 && <span className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{report.needsReviewCount} invoice(s) need amount review</span>}
          </div>

          <div className="grid grid-cols-1 gap-4">
            {report.currencySummaries.filter((summary) => summary.currency === 'USD').map((summary) => (
              <section key={summary.currency} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-3 text-sm font-black text-slate-800">{summary.currency} Summary</div>
                <div className="grid grid-cols-3 gap-3">
                  <Metric label="Invoiced" value={currencyTotal(summary.totalInvoiced, summary.currency)} />
                  <Metric label="Paid" value={currencyTotal(summary.totalPaid, summary.currency)} />
                  <Metric label="Outstanding" value={currencyTotal(summary.outstanding, summary.currency)} highlight />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-5">
                  <AgeMetric label="Not due" value={summary.notDue} />
                  <AgeMetric label="0–30" value={summary.days0To30} />
                  <AgeMetric label="31–60" value={summary.days31To60} />
                  <AgeMetric label="61–90" value={summary.days61To90} />
                  <AgeMetric label="90+ days" value={summary.over90Days} />
                </div>
              </section>
            ))}
          </div>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-black text-slate-800">All Customer Invoices</h2>
                <p className="mt-1 text-xs text-slate-500">Settled invoices remain in history. Age buckets are based on days past due.</p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs font-bold text-slate-600">
                  Invoice date from
                  <input type="date" value={fromDate} max={toDate || undefined}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
                </label>
                <label className="text-xs font-bold text-slate-600">
                  Invoice date to
                  <input type="date" value={toDate} min={fromDate || undefined}
                    onChange={(e) => setToDate(e.target.value)}
                    className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
                </label>
                <button type="button" onClick={() => { setFromDate(''); setToDate(''); }}
                  disabled={!fromDate && !toDate}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40">
                  Clear dates
                </button>
                <select aria-label="Filter invoices" value={filter} onChange={(e) => setFilter(e.target.value as ViewFilter)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  {allFilters.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
                <label className="text-xs font-bold text-slate-600">Choose invoice
                  <select aria-label="Choose invoice" value={selectedInvoiceId}
                    onChange={(e) => { setSelectedInvoiceId(e.target.value); setInvoiceSearch(''); setSearchDraft(''); }}
                    className="mt-1 block max-w-60 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                    <option value="">All invoices</option>
                    {invoiceOptions.map((invoice) => <option key={invoice.invoiceId} value={invoice.invoiceId}>{invoice.invoiceNumber}</option>)}
                  </select>
                </label>
                <form onSubmit={(e) => { e.preventDefault(); setInvoiceSearch(searchDraft.trim()); setSelectedInvoiceId(''); }}
                  className="flex items-end gap-1">
                  <label className="text-xs font-bold text-slate-600">Search invoice
                    <input aria-label="Search invoice number" value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)}
                      placeholder="Invoice number" className="mt-1 block w-44 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
                  </label>
                  <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-sm font-bold text-white">
                    <Search className="h-4 w-4" /> Search
                  </button>
                </form>
                <button type="button" onClick={handlePrint} disabled={invalidDateRange || !report || loadingReport}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 disabled:opacity-40">
                  <Printer className="h-4 w-4" /> Print
                </button>
                <button type="button" onClick={() => void handleExcel()} disabled={invalidDateRange || !report || loadingReport}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 disabled:opacity-40">
                  <FileSpreadsheet className="h-4 w-4" /> Export Excel
                </button>
              </div>
            </div>
            {invalidDateRange && (
              <p role="alert" className="px-5 pt-3 text-sm font-semibold text-red-600">
                From Date must be on or before To Date.
              </p>
            )}
            {(fromDate || toDate || filter !== 'All' || selectedInvoiceId || invoiceSearch) && !invalidDateRange && (
              <p className="px-5 pt-3 text-xs text-slate-500">
                Showing {visibleInvoices.length} of {report.invoices.length} invoices matching the selected filters. Summary totals above remain unchanged.
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full min-w-310 text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-black uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Invoice Date</th><th className="px-4 py-3">Date Due</th>
                    <th className="px-4 py-3">Description</th><th className="px-4 py-3 text-right">Invoice Total</th>
                    <th className="px-4 py-3 text-right">Paid</th><th className="px-4 py-3 text-right">Amount Due</th>
                    <th className="px-4 py-3">Status</th><th className="px-4 py-3">Aging</th><th className="px-4 py-3">Paid On</th>
                    <th className="px-4 py-3">Receipt / Ref.</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleInvoices.map((invoice) => <InvoiceRow key={invoice.invoiceId} invoice={invoice} />)}
                  {visibleInvoices.length === 0 && <tr><td colSpan={13} className="px-4 py-10 text-center text-sm text-slate-500">No invoices match this view.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>


        </>
      )}
    </div>
  );
}

function Metric({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return <div><div className="text-[11px] font-bold uppercase text-slate-500">{label}</div><div className={`mt-1 text-base font-black ${highlight ? 'text-blue-700' : 'text-slate-900'}`}>{value}</div></div>;
}

function AgeMetric({ label, value }: { label: string; value: number }) {
  return <div><div className="text-slate-500">{label}</div><div className="mt-1 font-bold text-slate-800">{amount(value)}</div></div>;
}

function InvoiceRow({ invoice }: { invoice: CustomerReceivableInvoice }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="whitespace-nowrap px-4 py-3 font-bold"><Link to={`/invoice/${invoice.invoiceId}`} className="text-blue-700 hover:underline">{invoice.invoiceNumber}</Link></td>
      <td className="whitespace-nowrap px-4 py-3">{displayDate(invoice.invoiceDate)}</td>
      <td className="whitespace-nowrap px-4 py-3">{displayDate(invoice.dateDue)}</td>
      <td className="max-w-xs px-4 py-3 text-slate-600">{invoice.description || '—'}</td>
      <td className="whitespace-nowrap px-4 py-3 text-right">{currencyTotal(invoice.originalAmount, invoice.currency)}</td>
      <td className="whitespace-nowrap px-4 py-3 text-right">{currencyTotal(invoice.amountPaid, invoice.currency)}</td>
      <td className="whitespace-nowrap px-4 py-3 text-right font-bold">{currencyTotal(invoice.amountDue, invoice.currency)}</td>
      <td className="px-4 py-3"><InvoicePaymentBadge status={invoice.status} /></td>
      <td className="whitespace-nowrap px-4 py-3">{invoice.ageBand || '—'}{invoice.overdueDays != null && invoice.ageBand !== 'NotDue' ? ` (${invoice.overdueDays}d)` : ''}</td>
      <td className="whitespace-nowrap px-4 py-3">{displayDate(invoice.paidOn)}</td>
      <td className="max-w-xs px-4 py-3">{invoice.receiptNumber || '—'}{invoice.reference ? ` / ${invoice.reference}` : ''}</td>
      <td className="whitespace-nowrap px-4 py-3">{invoice.paymentMethod || '—'}</td>
      <td className="whitespace-nowrap px-4 py-3">
        {invoice.status === 'Unpaid' ? <Link className="font-bold text-emerald-700 hover:underline" to={`/invoice/settle?invoiceId=${encodeURIComponent(invoice.invoiceId)}`}>Settle</Link> : <span className="text-slate-400">—</span>}
      </td>
    </tr>
  );
}
