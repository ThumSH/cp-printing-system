import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, CalendarRange, FileSpreadsheet, Loader2,
  Printer, RefreshCw, Search, Table2,
} from 'lucide-react';
import { getAgedReceivablesReport } from '../../services/invoiceAgingReportService';
import type { AgedReportFilters } from '../../services/invoiceAgingReportService';
import type {
  AgedReceivablesReport, AgedReceivableTotal, AgingReportMode,
} from '../../types/invoiceAgingReport';
import {
  AGE_FIELDS, customerRowsForCurrency, invoiceRowsForCurrency,
  money, reportCurrencies, reportScope, showDate, startOfYearISO,
  todayISO, totalForCurrency, verifyReport,
} from '../../utils/allCustomerOutstandingReport';
import { printAllCustomerOutstanding } from '../../utils/printAllCustomerOutstanding';
import { exportAllCustomerOutstandingExcel } from '../../utils/exportAllCustomerOutstandingExcel';

const inputStyle = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800';
const actionStyle = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40';

export default function AllCustomerOutstandingPage() {
  const [from, setFrom] = useState(startOfYearISO);
  const [to, setTo] = useState(todayISO);
  const [mode, setMode] = useState<AgingReportMode>('outstanding');
  const [applied, setApplied] = useState<AgedReportFilters>(() => ({
    from: startOfYearISO(), to: todayISO(), mode: 'outstanding',
  }));
  const [refreshKey, setRefreshKey] = useState(0);
  const [report, setReport] = useState<AgedReceivablesReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showZeroBalances, setShowZeroBalances] = useState(false);
  const [showInvoiceDetails, setShowInvoiceDetails] = useState(false);
  const [includeDetailsInPrint, setIncludeDetailsInPrint] = useState(false);

  const invalidDateRange = !from || !to || from > to;
  const filtersChanged = from !== applied.from || to !== applied.to || mode !== applied.mode;

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setReport(null);
      try {
        const result = await getAgedReceivablesReport(applied);
        if (!active) return;
        verifyReport(result);
        setReport(result);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : 'Unable to load outstanding report.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [applied, refreshKey]);

  const currencies = useMemo(() => report ? reportCurrencies(report) : [], [report]);
  const outstandingCustomerCount = useMemo(() => {
    if (!report) return 0;
    return new Set(report.customerTotals
      .filter((customer) => customer.amountDue > 0)
      .map((customer) => customer.customerId)).size;
  }, [report]);
  const outstandingInvoiceCount = useMemo(() =>
    report?.invoices.filter((invoice) => invoice.amountDue > 0).length ?? 0, [report]);

  function applyFilters() {
    if (invalidDateRange) {
      setError('Choose valid From and To dates. From Date cannot be later than To Date.');
      return;
    }
    setError('');
    setApplied({ from, to, mode });
    if (!filtersChanged) setRefreshKey((n) => n + 1);
  }

  function handlePrint() {
    if (!report || loading || filtersChanged) return;
    setError('');
    try { printAllCustomerOutstanding(report, includeDetailsInPrint, showZeroBalances); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to print the report.'); }
  }

  async function handleExcel() {
    if (!report || loading || filtersChanged) return;
    setError('');
    try { await exportAllCustomerOutstandingExcel(report, showZeroBalances); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to export Excel.'); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Table2 className="h-6 w-6 text-blue-600" />
            <h1 className="text-xl font-black text-slate-900">All Customer Outstanding (USD)</h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Consolidated aged receivables in USD. LKR invoice conversions are reference-only.
          </p>
        </div>
        <Link className={actionStyle} to="/invoice/receivables">
          <ArrowLeft className="h-4 w-4" /> Customer Receivables
        </Link>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-sm font-black text-slate-800">
          <CalendarRange className="h-4 w-4 text-blue-600" /> Report filters
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_auto] lg:items-end">
          <label className="text-xs font-bold text-slate-600">
            From Date
            <input aria-label="From Date" type="date" value={from} max={to || undefined}
              onChange={(e) => setFrom(e.target.value)} className={inputStyle} />
          </label>
          <label className="text-xs font-bold text-slate-600">
            To Date
            <input aria-label="To Date" type="date" value={to} min={from || undefined}
              onChange={(e) => setTo(e.target.value)} className={inputStyle} />
          </label>
          <label className="text-xs font-bold text-slate-600">
            Report Type
            <select value={mode} onChange={(e) => setMode(e.target.value as AgingReportMode)} className={inputStyle}>
              <option value="outstanding">Outstanding as of To Date</option>
              <option value="issued">Invoices issued within From–To Date</option>
            </select>
          </label>
          <button type="button" onClick={applyFilters} disabled={loading || invalidDateRange}
            className="inline-flex h-10.5 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-40">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Apply
          </button>
        </div>
        <div className="mt-3 text-xs text-slate-500">
          {mode === 'outstanding'
            ? 'Outstanding mode includes unpaid invoices issued before From Date. To Date determines the historical balance and aging.'
            : 'Issued mode includes only invoices dated from From Date through To Date. Balances are calculated as of To Date.'}
          {' '}Both dates are inclusive.
        </div>
        {filtersChanged && (
          <div className="mt-2 text-xs font-semibold text-amber-700">Filters changed — click Apply to refresh totals and enable exports.</div>
        )}
      </section>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {loading && (
        <div className="flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-12 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading outstanding balances...
        </div>
      )}

      {report && !loading && (
        <>
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div>
              <p className="text-sm font-black text-slate-800">{reportScope(report)}</p>
              <p className="mt-1 text-xs text-slate-500">
                {outstandingCustomerCount} customer(s) with balances · {outstandingInvoiceCount} outstanding invoice(s).
                {' '}Amounts shown in USD only.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setRefreshKey((n) => n + 1)} disabled={filtersChanged}
                className={actionStyle} title="Refresh report"><RefreshCw className="h-4 w-4" /> Refresh</button>
              <button type="button" onClick={handlePrint} disabled={filtersChanged}
                className={actionStyle} title="Open print dialog; choose Save as PDF if needed">
                <Printer className="h-4 w-4" /> Print / Save PDF
              </button>
              <button type="button" onClick={() => void handleExcel()} disabled={filtersChanged}
                className={actionStyle}><FileSpreadsheet className="h-4 w-4" /> Export Excel</button>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-5 px-1 text-xs text-slate-600">
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={showZeroBalances} onChange={(e) => setShowZeroBalances(e.target.checked)} />
              Show zero-balance customer rows
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={includeDetailsInPrint} onChange={(e) => setIncludeDetailsInPrint(e.target.checked)} />
              Include invoice details when printing
            </label>
          </div>

          {report.reviewItems.length > 0 && (
            <details className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <summary className="cursor-pointer font-bold">
                <AlertTriangle className="mr-2 inline h-4 w-4" />
                {report.reviewItems.length} invoice(s) excluded from report totals — review required
              </summary>
              <p className="mt-2 text-xs">The totals may be incomplete. Excluded records also appear in the Excel Review Items tab.</p>
              <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-xs">
                {report.reviewItems.map((issue, i) => <li key={`${issue.invoiceNumber}-${i}`}>
                  {issue.invoiceNumber}: {issue.reason}
                </li>)}
              </ul>
            </details>
          )}

          {currencies.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No invoices found for the selected reporting criteria.
            </div>
          )}

          {currencies.map((currency) => {
            const grand = totalForCurrency(report, currency);
            if (!grand) return null;
            const customers = customerRowsForCurrency(report, currency, showZeroBalances);
            return (
              <section key={currency} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
                  <div>
                    <h2 className="text-base font-black text-slate-800">{currency} — All Customer Balances</h2>
                    <p className="mt-1 text-xs text-slate-500">{customers.length} customer row(s) shown</p>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-bold uppercase text-slate-500">Total outstanding</div>
                    <div className="text-xl font-black text-blue-700">{currency} {money(grand.amountDue)}</div>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-225 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Customer Code / Name</th>
                        {AGE_FIELDS.map(({ key, label }) => <th key={key} className="px-4 py-3 text-right">{label}</th>)}
                        <th className="px-4 py-3 text-right">Amount Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {customers.map((customer) => <CustomerTotalRow key={customer.customerId} value={customer} />)}
                      {customers.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        No customers with a balance in this currency.
                      </td></tr>}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-300 bg-blue-50 font-black text-slate-900">
                      <tr>
                        <td className="px-4 py-4">REPORT TOTAL ({currency})</td>
                        {AGE_FIELDS.map(({ key }) => <td key={key} className="px-4 py-4 text-right">{money(grand[key])}</td>)}
                        <td className="px-4 py-4 text-right text-blue-700">{money(grand.amountDue)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            );
          })}

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <button type="button" className="flex w-full items-center justify-between p-5 text-left"
              onClick={() => setShowInvoiceDetails((value) => !value)} aria-expanded={showInvoiceDetails}>
              <div>
                <h2 className="text-sm font-black text-slate-800">Outstanding Invoice Details</h2>
                <p className="mt-1 text-xs text-slate-500">{outstandingInvoiceCount} invoice(s). Click to {showInvoiceDetails ? 'hide' : 'view'} the invoice-level list.</p>
              </div>
              <span className="font-bold text-blue-700">{showInvoiceDetails ? 'Hide' : 'Show'}</span>
            </button>
            {showInvoiceDetails && (
              <div className="overflow-x-auto border-t border-slate-100">
                <table className="w-full min-w-245 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-bold uppercase text-slate-500"><tr>
                    <th className="px-4 py-3">Customer</th><th className="px-4 py-3">Invoice / CM #</th>
                    <th className="px-4 py-3">Invoice Date</th><th className="px-4 py-3">Date Due</th>
                    <th className="px-4 py-3">Currency</th><th className="px-4 py-3">Age</th>
                    <th className="px-4 py-3 text-right">Amount Due</th>
                  </tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {currencies.flatMap((currency) => invoiceRowsForCurrency(report, currency)).map((invoice) => (
                      <tr key={invoice.invoiceId} className="hover:bg-slate-50">
                        <td className="px-4 py-3">{invoice.customerCode} — {invoice.customerName}</td>
                        <td className="px-4 py-3 font-bold"><Link className="text-blue-700 hover:underline" to={`/invoice/${invoice.invoiceId}`}>{invoice.invoiceNumber}</Link></td>
                        <td className="px-4 py-3">{showDate(invoice.invoiceDate)}</td>
                        <td className="px-4 py-3">{showDate(invoice.dateDue)}</td>
                        <td className="px-4 py-3">{invoice.currency}</td><td className="px-4 py-3">{invoice.ageBand}</td>
                        <td className="px-4 py-3 text-right font-bold">{money(invoice.amountDue)}</td>
                      </tr>
                    ))}
                    {outstandingInvoiceCount === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No outstanding invoices.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="text-xs text-slate-500">
            The report is read-only and uses each invoice's saved USD total as of the selected To Date.
            LKR reference conversions are not included. Historical LKR settlements that cannot be reconciled
            to USD are listed under Review Items. No invoice or payment records are changed.
            Print opens the system print dialog, where Save as PDF may be available.
          </p>
        </>
      )}
    </div>
  );
}

function CustomerTotalRow({ value }: { value: AgedReceivableTotal }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="px-4 py-3">
        <Link to={`/invoice/receivables?customerId=${encodeURIComponent(value.customerId)}`} className="font-bold text-blue-700 hover:underline">
          {value.customerCode}
        </Link>
        <div className="mt-0.5 text-xs text-slate-600">{value.customerName}</div>
      </td>
      {AGE_FIELDS.map(({ key }) => <td key={key} className="px-4 py-3 text-right tabular-nums">{money(value[key])}</td>)}
      <td className="px-4 py-3 text-right font-black text-slate-900 tabular-nums">{money(value.amountDue)}</td>
    </tr>
  );
}
