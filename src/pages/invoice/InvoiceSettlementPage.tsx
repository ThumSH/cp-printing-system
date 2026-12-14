import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileSpreadsheet, Loader2, Printer, Receipt, RefreshCw, Save } from 'lucide-react';
import { getCustomers } from '../../services/customerService';
import { getInvoice } from '../../services/invoiceService';
import { createInvoiceSettlement, getOutstandingInvoices } from '../../services/invoiceSettlementService';
import type { Customer } from '../../types/customer';
import type { OutstandingInvoice, SettlementCurrency, SettlementPaymentMethod } from '../../types/invoiceSettlement';
import type { TaxInvoice } from '../../types/invoice';
import { makeOutstandingReport, printOutstandingReport } from '../../utils/outstandingPrintReport';
import { exportOutstandingExcel } from '../../utils/exportOutstandingExcel';

const paymentMethods: SettlementPaymentMethod[] = ['Cash', 'Cheque', 'Credit Card', 'Bank'];

function todayLocalISO(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
}

function formatDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || '—';
  const [year, month, day] = value.split('-');
  return `${month}/${day}/${year}`;
}

function money(amount: number, currency: SettlementCurrency): string {
  return `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function matchesRegisteredCustomer(invoice: TaxInvoice, customer: Customer): boolean {
  const invoiceTin = invoice.purchaserTin?.trim().toLowerCase();
  const customerTin = customer.tinNumber?.trim().toLowerCase();
  if (invoiceTin && customerTin) return invoiceTin === customerTin;
  return invoice.purchaserName?.trim().toLowerCase() === customer.customerName.trim().toLowerCase();
}

export default function InvoiceSettlementPage() {
  const [searchParams] = useSearchParams();
  const initialInvoiceId = searchParams.get('invoiceId') || '';

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [invoices, setInvoices] = useState<OutstandingInvoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [currency, setCurrency] = useState<SettlementCurrency>('USD');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingInvoiceId, setPendingInvoiceId] = useState(initialInvoiceId);
  const [reference, setReference] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayLocalISO);
  const [paymentMethod, setPaymentMethod] = useState<SettlementPaymentMethod>('Bank');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let alive = true;
    async function loadCustomersAndPrefill() {
      setLoadingCustomers(true);
      try {
        const list = await getCustomers();
        if (!alive) return;
        setCustomers(list);
        if (initialInvoiceId) {
          const invoice = await getInvoice(initialInvoiceId);
          if (!alive) return;
          const customer = list.find((item) => matchesRegisteredCustomer(invoice, item));
          if (!customer) {
            setError('The invoice purchaser does not match a registered customer. Verify the customer record before settling.');
          } else {
            setCustomerId(customer.id);
          }
        }
      } catch (caught) {
        if (alive) setError(caught instanceof Error ? caught.message : 'Unable to load customers or invoice.');
      } finally {
        if (alive) setLoadingCustomers(false);
      }
    }
    void loadCustomersAndPrefill();
    return () => { alive = false; };
  }, [initialInvoiceId]);

  useEffect(() => {
    let alive = true;
    if (!customerId) {
      setInvoices([]);
      setSelectedIds([]);
      return;
    }
    async function loadOutstanding() {
      setLoadingInvoices(true);
      setError('');
      try {
        const items = await getOutstandingInvoices(customerId);
        if (!alive) return;
        setInvoices(items);
        setSelectedIds([]);
        const selectedInvoice = items.find((item) => item.id === pendingInvoiceId);
        if (selectedInvoice) {
          setCurrency(selectedInvoice.currency);
          setSelectedIds([selectedInvoice.id]);
          setPendingInvoiceId('');
        } else {
          const available = items.find((item) => item.currency === currency) ?? items[0];
          if (available) setCurrency(available.currency);
          if (pendingInvoiceId) {
            setError('The requested invoice is not outstanding. It may already be settled or have a zero balance.');
            setPendingInvoiceId('');
          }
        }
      } catch (caught) {
        if (alive) {
          setInvoices([]);
          setError(caught instanceof Error ? caught.message : 'Unable to load outstanding invoices.');
        }
      } finally {
        if (alive) setLoadingInvoices(false);
      }
    }
    void loadOutstanding();
    return () => { alive = false; };
    // ReloadKey forces a refresh after a successful receipt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, reloadKey]);

  const customer = customers.find((item) => item.id === customerId);
  const currencies = useMemo(
    () => Array.from(new Set(invoices.map((item) => item.currency))) as SettlementCurrency[],
    [invoices]
  );
  const visibleInvoices = useMemo(
    () => invoices.filter((item) => item.currency === currency),
    [invoices, currency]
  );
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedInvoices = visibleInvoices.filter((item) => selectedSet.has(item.id));
  const totalOutstanding = visibleInvoices.reduce((sum, item) => sum + item.amountDue, 0);
  const selectedTotal = selectedInvoices.reduce((sum, item) => sum + item.amountDue, 0);
  const allSelected = visibleInvoices.length > 0 && visibleInvoices.every((item) => selectedSet.has(item.id));

  function chooseCustomer(value: string) {
    setCustomerId(value);
    setPendingInvoiceId('');
    setSelectedIds([]);
    setSuccess('');
    setError('');
  }

  function chooseCurrency(next: SettlementCurrency) {
    setCurrency(next);
    setSelectedIds([]);
    setSuccess('');
  }

  function toggleInvoice(id: string) {
    setSelectedIds((previous) => previous.includes(id)
      ? previous.filter((existing) => existing !== id)
      : [...previous, id]);
  }

  function toggleAll() {
    setSelectedIds(allSelected ? [] : visibleInvoices.map((item) => item.id));
  }

// Presentation only: use the existing API's visible, unpaid invoice amounts.
// No database writes, new currency rules, or settlement-state changes.
function createCurrentOutstandingReport() {
  if (!customer) throw new Error('Select a customer first.');
  const now = todayLocalISO();
  return makeOutstandingReport({
    customerCode: customer.customerCode,
    customerName: customer.customerName,
    customerTelephone: customer.telephoneNumber,
    currency,
    invoices: visibleInvoices,
    asOfDate: now,
  });
}

function handlePrintOutstanding() {
  setError('');
  try { printOutstandingReport(createCurrentOutstandingReport()); }
  catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not print outstanding report.'); }
}

async function handleExportOutstanding() {
  setError('');
  try { await exportOutstandingExcel(createCurrentOutstandingReport()); }
  catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not export outstanding report.'); }
}

  async function saveReceipt() {
    setError('');
    setSuccess('');
    if (!customerId) return setError('Select a registered customer.');
    if (!paymentDate) return setError('Select a payment date.');
    if (selectedInvoices.length === 0) return setError('Tick at least one outstanding invoice.');
    if (saving || loadingInvoices) return;

    const confirmed = window.confirm(
      `Settle ${selectedInvoices.length} invoice(s) for ${money(selectedTotal, currency)}? This records a full payment for each selected invoice.`
    );
    if (!confirmed) return;

    setSaving(true);
    try {
      const receipt = await createInvoiceSettlement({
        customerId, reference, receiptNumber, paymentDate, paymentMethod,
        currency, invoiceIds: selectedInvoices.map((item) => item.id),
      });
      setSuccess(`Settlement saved successfully. ${receipt.items.length} invoice(s) paid; ${money(receipt.totalPaid, receipt.currency)}. Receipt ID: ${receipt.id}`);
      setReference('');
      setReceiptNumber('');
      setSelectedIds([]);
      setReloadKey((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Failed to save settlement.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-blue-600" />
            <h1 className="text-xl font-black text-slate-900">Settle Invoice</h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Record full payments for one or more outstanding customer invoices.
          </p>
        </div>
        <Link to="/invoice/search" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50">
          <ArrowLeft className="h-4 w-4" /> Invoice Search
        </Link>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {success && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{success}</div>}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-black text-slate-800">Receipt details</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <label className="block text-xs font-bold text-slate-600">
            Customer <span className="text-red-600">*</span>
            <select value={customerId} disabled={loadingCustomers || saving} onChange={(e) => chooseCustomer(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900">
              <option value="">{loadingCustomers ? 'Loading customers...' : 'Select customer'}</option>
              {customers.map((item) => <option value={item.id} key={item.id}>{item.customerCode} — {item.customerName}</option>)}
            </select>
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Reference (optional)
            <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Bank reference or cheque number" disabled={saving} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal" />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Receipt number (optional)
            <input value={receiptNumber} onChange={(e) => setReceiptNumber(e.target.value)} disabled={saving} placeholder="Manual receipt number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal" />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Payment date <span className="text-red-600">*</span>
            <input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} disabled={saving} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal" />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Payment method <span className="text-red-600">*</span>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as SettlementPaymentMethod)} disabled={saving} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal">
              {paymentMethods.map((method) => <option key={method}>{method}</option>)}
            </select>
          </label>
          {customer && <div className="flex items-center text-xs text-slate-500">TIN: {customer.tinNumber || '—'}<br />{customer.address}</div>}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-black text-slate-800">Outstanding invoices</h2>
            <p className="mt-1 text-xs text-slate-500">Only unpaid invoices are available for selection. Print / Excel use the currently selected currency.</p>
          </div>
          <div className="flex items-center gap-2">
            {currencies.length > 0 && <select aria-label="Settlement currency" value={currency} onChange={(e) => chooseCurrency(e.target.value as SettlementCurrency)} disabled={saving} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold">
              {currencies.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>}
            <button type="button" onClick={handlePrintOutstanding} disabled={!customerId || loadingInvoices || saving || visibleInvoices.length === 0} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40" title="Print current outstanding invoices for selected currency">
              <Printer className="h-4 w-4" /> Print Outstanding
            </button>
            <button type="button" onClick={() => void handleExportOutstanding()} disabled={!customerId || loadingInvoices || saving || visibleInvoices.length === 0} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40" title="Export selected currency outstanding invoices as Excel">
              <FileSpreadsheet className="h-4 w-4" /> Export Excel
            </button>
            <button type="button" onClick={() => setReloadKey((key) => key + 1)} disabled={!customerId || loadingInvoices || saving} className="rounded-lg border border-slate-300 p-2 text-slate-600 disabled:opacity-40" title="Refresh invoices">
              <RefreshCw className={`h-4 w-4 ${loadingInvoices ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
        {loadingInvoices ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading outstanding invoices...</div>
        ) : !customerId ? (
          <div className="p-12 text-center text-sm text-slate-400">Select a customer to view their unpaid invoices.</div>
        ) : invoices.length === 0 ? (
          <div className="p-12 text-center text-sm text-emerald-700">No unpaid invoices found for this customer.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-180 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Date Due</th>
                  <th className="px-4 py-3 text-right">Amount Due</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-center">
                    <label className="flex cursor-pointer items-center justify-center gap-2">
                      <input type="checkbox" checked={allSelected} onChange={toggleAll} disabled={saving || visibleInvoices.length === 0} />
                      Amount Paid
                    </label>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleInvoices.map((item) => (
                  <tr key={item.id} className={selectedSet.has(item.id) ? 'bg-blue-50' : 'hover:bg-slate-50'}>
                    <td className="px-4 py-3 font-bold text-slate-800"><Link className="hover:text-blue-600 hover:underline" to={`/invoice/${item.id}`}>{item.invoiceNumber}</Link></td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(item.dateDue)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">{money(item.amountDue, item.currency)}</td>
                    <td className="max-w-xs px-4 py-3 text-slate-600">{item.description || '—'}</td>
                    <td className="px-4 py-3 text-center"><input type="checkbox" aria-label={`Settle invoice ${item.invoiceNumber}`} checked={selectedSet.has(item.id)} onChange={() => toggleInvoice(item.id)} disabled={saving} className="h-4 w-4 accent-blue-600" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {customerId && !loadingInvoices && (
          <div className="flex flex-wrap justify-between gap-4 border-t border-slate-200 bg-slate-50 px-5 py-4 text-sm">
            <div className="text-slate-600">Outstanding: <strong>{money(totalOutstanding, currency)}</strong> <span className="ml-3">Selected: {selectedInvoices.length} invoice(s)</span></div>
            <div className="font-black text-blue-700">Payment total: {money(selectedTotal, currency)}</div>
          </div>
        )}
      </section>

      <div className="flex justify-end">
        <button type="button" onClick={() => void saveReceipt()} disabled={saving || loadingInvoices || selectedInvoices.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? 'Saving...' : `Save Settlement (${money(selectedTotal, currency)})`}
        </button>
      </div>
    </div>
  );
}
