import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Download, Loader2, Plus, Printer, Receipt, Search, Wallet } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import type { FeeInvoice, FeeStatus, PaymentRecord } from '../../types/school';
import { CURRENT_BILLING_MONTH } from '../../utils/schoolData';
import { buildCsv, formatPKR, getInvoiceStatus, summarizeFees } from '../../utils/schoolRules';
import { resolveAssetUrl } from '../../utils/assetUrl';
import {
  Button,
  Card,
  FieldLabel,
  Input,
  Modal,
  ScreenHeader,
  SegmentedTabs,
  Select,
  StatTile,
  triggerCsvDownload,
} from '../ui/Primitives';

const PAGE_SIZE = 20;

export const FeesScreen: React.FC = () => {
  const {
    db,
    t,
    currentUser,
    recordFeePayment,
    createOrUpdateFeeInvoice,
    updateFeeInvoiceDueDate,
    updateSettings,
  } = useSchool();
  const [tab, setTab] = useState<'invoices' | 'history' | 'charts'>('invoices');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FeeStatus>('all');
  const [page, setPage] = useState(1);

  const [payModalInvoice, setPayModalInvoice] = useState<FeeInvoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentRecord['method']>('Cash');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');
  const [paySaving, setPaySaving] = useState(false);

  const [createInvOpen, setCreateInvOpen] = useState(false);
  const [invStudentId, setInvStudentId] = useState('');
  const [invMonth, setInvMonth] = useState(CURRENT_BILLING_MONTH);
  const [invMonthlyFee, setInvMonthlyFee] = useState(String(db.settings.monthlyFee));
  const [invAdmissionFee, setInvAdmissionFee] = useState(String(db.settings.admissionFee));
  const [invDueDate, setInvDueDate] = useState(`${CURRENT_BILLING_MONTH}-28`);
  const [invError, setInvError] = useState('');
  const [invSaving, setInvSaving] = useState(false);

  const [editDueInv, setEditDueInv] = useState<FeeInvoice | null>(null);
  const [editDueDateVal, setEditDueDateVal] = useState('');
  const [editDueError, setEditDueError] = useState('');
  const [editDueSaving, setEditDueSaving] = useState(false);

  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);
  const [feeConfigOpen, setFeeConfigOpen] = useState(false);
  const [cfgMonthly, setCfgMonthly] = useState(String(db.settings.monthlyFee));
  const [cfgAdmission, setCfgAdmission] = useState(String(db.settings.admissionFee));

  const feeSummary = useMemo(
    () => summarizeFees(db.invoices, db.payments, CURRENT_BILLING_MONTH),
    [db.invoices, db.payments]
  );

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.invoices
      .filter((inv) => inv.billingMonth === CURRENT_BILLING_MONTH)
      .map((inv) => {
        const stu = db.students.find((s) => s.id === inv.studentId);
        return { inv, stu, status: getInvoiceStatus(inv) };
      })
      .filter(({ stu, status }) => {
        if (statusFilter !== 'all' && status !== statusFilter) return false;
        if (!q) return true;
        return Boolean(
          stu &&
            (stu.name.toLowerCase().includes(q) ||
              stu.admissionNo.toLowerCase().includes(q) ||
              stu.rollNo.toLowerCase().includes(q))
        );
      });
  }, [db.invoices, db.students, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredInvoices.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const classFeeChart = useMemo(
    () =>
      db.classes.map((c) => {
        const ids = new Set(db.students.filter((s) => s.classId === c.id).map((s) => s.id));
        const invs = db.invoices.filter((i) => i.billingMonth === CURRENT_BILLING_MONTH && ids.has(i.studentId));
        const collected = invs.reduce((sum, i) => sum + i.paidAmount, 0);
        const pending = invs.reduce((sum, i) => sum + Math.max(0, i.totalDue - i.paidAmount), 0);
        return { name: c.name.replace('Class ', 'C'), collected, pending };
      }),
    [db.classes, db.students, db.invoices]
  );

  const openPaymentModal = (inv: FeeInvoice) => {
    setPayModalInvoice(inv);
    setPayAmount(String(inv.totalDue - inv.paidAmount));
    setPayMethod('Cash');
    setPayNote('');
    setPayError('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalInvoice) return;
    setPayError('');
    setPaySaving(true);
    try {
      const res = await recordFeePayment(
        payModalInvoice.id,
        Number(payAmount),
        payMethod,
        payNote.trim() || undefined
      );
      if (!res.ok) {
        setPayError(res.error || 'Could not record payment.');
        return;
      }
      setPayModalInvoice(null);
      if (res.payment) setReceiptPayment(res.payment);
    } finally {
      setPaySaving(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setInvError('');
    if (!invStudentId) {
      setInvError('Please select a student.');
      return;
    }
    setInvSaving(true);
    try {
      const res = await createOrUpdateFeeInvoice({
        studentId: invStudentId,
        billingMonth: invMonth,
        monthlyFee: Math.max(0, Number(invMonthlyFee) || 0),
        admissionFee: Math.max(0, Number(invAdmissionFee) || 0),
        dueDate: invDueDate,
      });
      if (!res.ok) {
        setInvError(res.error || 'Could not save invoice.');
        return;
      }
      setCreateInvOpen(false);
      setInvStudentId('');
    } finally {
      setInvSaving(false);
    }
  };

  const handleSaveDueDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDueInv) return;
    setEditDueError('');
    setEditDueSaving(true);
    try {
      const res = await updateFeeInvoiceDueDate(editDueInv.id, editDueDateVal);
      if (!res.ok) {
        setEditDueError(res.error || 'Could not update due date.');
        return;
      }
      setEditDueInv(null);
    } finally {
      setEditDueSaving(false);
    }
  };

  const downloadReceiptTxt = (p: PaymentRecord) => {
    const stu = db.students.find((s) => s.id === p.studentId);
    const inv = db.invoices.find((i) => i.id === p.invoiceId);
    const cls = db.classes.find((c) => c.id === stu?.classId)?.name ?? '';
    const remaining = inv ? Math.max(0, inv.totalDue - inv.paidAmount) : 0;
    const text = [
      db.settings.schoolName,
      `Contact: ${db.settings.contactNumber}`,
      '----------------------------------------',
      `FEE RECEIPT: ${p.receiptNo}`,
      `Student: ${stu?.name ?? p.studentId}`,
      `Admission No: ${stu?.admissionNo ?? ''}`,
      `Class: ${cls} (${stu?.section ?? ''})`,
      `Billing Month: ${p.billingMonth}`,
      `Payment Date: ${p.paymentDate}`,
      `Method: ${p.method}`,
      `Amount Paid: PKR ${p.amount}`,
      `Remaining Balance: PKR ${remaining}`,
      '----------------------------------------',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${p.receiptNo}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportFeesCsv = () => {
    const csv = buildCsv(
      ['Admission No', 'Student', 'Class', 'Billing Month', 'Due Date', 'Due', 'Paid', 'Pending', 'Status'],
      filteredInvoices.map(({ inv, stu, status }) => [
        stu?.admissionNo ?? '',
        stu?.name ?? '',
        db.classes.find((c) => c.id === stu?.classId)?.name ?? '',
        inv.billingMonth,
        inv.dueDate,
        inv.totalDue,
        inv.paidAmount,
        inv.totalDue - inv.paidAmount,
        status,
      ])
    );
    triggerCsvDownload(`fees-${CURRENT_BILLING_MONTH}.csv`, csv);
  };

  const receiptStu = receiptPayment ? db.students.find((s) => s.id === receiptPayment.studentId) : null;
  const receiptInv = receiptPayment ? db.invoices.find((i) => i.id === receiptPayment.invoiceId) : null;

  return (
    <div className="space-y-5">
      <ScreenHeader
        title={t.fees.title}
        subtitle={t.fees.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={exportFeesCsv}>
              <Download className="w-4 h-4" />
              {t.exportCsv}
            </Button>
            {currentUser.role === 'admin' && (
              <>
                <Button
                  variant="primary"
                  onClick={() => {
                    setInvError('');
                    setInvMonthlyFee(String(db.settings.monthlyFee));
                    setInvAdmissionFee(String(db.settings.admissionFee));
                    setCreateInvOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4" />
                  Create Invoice
                </Button>
                <Button onClick={() => {
                  setCfgMonthly(String(db.settings.monthlyFee));
                  setCfgAdmission(String(db.settings.admissionFee));
                  setFeeConfigOpen(true);
                }}>
                  Configure Fees
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatTile label="Monthly Fee / Student" value={formatPKR(db.settings.monthlyFee)} />
        <StatTile label="Total Monthly Billed" value={formatPKR(feeSummary.totalBilled)} detail={`${feeSummary.invoiceCount} invoices`} />
        <StatTile label="Total Collected" value={formatPKR(feeSummary.totalCollected)} tone="positive" detail={`${feeSummary.paidCount} paid`} />
        <StatTile label="Total Outstanding" value={formatPKR(feeSummary.totalPending)} tone="warning" detail={`${feeSummary.unpaidCount} unpaid · ${feeSummary.partialCount} partial`} />
        <StatTile label="Collection %" value={`${feeSummary.collectionRate}%`} tone="accent" />
      </div>

      <SegmentedTabs
        activeId={tab}
        onChange={(id) => setTab(id as 'invoices' | 'history' | 'charts')}
        tabs={[
          { id: 'invoices', label: `Monthly Invoices (${CURRENT_BILLING_MONTH})`, count: feeSummary.invoiceCount },
          { id: 'history', label: 'Payment History', count: db.payments.length },
          { id: 'charts', label: 'Collection Charts' },
        ]}
      />

      {tab === 'invoices' && (
        <>
          <Card className="p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute top-3 start-3 text-[var(--text-muted)]" />
              <Input
                className="ps-9"
                placeholder="Search student name, admission no, or roll no..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              />
            </div>
            <Select
              aria-label="Filter fee status"
              className="sm:max-w-[200px]"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value as 'all' | FeeStatus); setPage(1); }}
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid ({feeSummary.paidCount})</option>
              <option value="partial">Partially Paid ({feeSummary.partialCount})</option>
              <option value="unpaid">Unpaid ({feeSummary.unpaidCount})</option>
            </Select>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="theme-subtle border-b theme-border text-xs text-[var(--text-secondary)]">
                    <th className="py-3 px-4 text-start font-medium">Student</th>
                    <th className="py-3 px-4 text-start font-medium">Class</th>
                    <th className="py-3 px-4 text-start font-medium">Due Date</th>
                    <th className="py-3 px-4 text-end font-medium">Monthly Due</th>
                    <th className="py-3 px-4 text-end font-medium">Paid</th>
                    <th className="py-3 px-4 text-end font-medium">Pending</th>
                    <th className="py-3 px-4 text-start font-medium">Status</th>
                    <th className="py-3 px-4 text-end font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {pageItems.map(({ inv, stu, status }) => {
                    const pending = Math.max(0, inv.totalDue - inv.paidAmount);
                    const clsName = db.classes.find((c) => c.id === stu?.classId)?.name ?? '';
                    const lastPay = db.payments.find((p) => p.invoiceId === inv.id);
                    return (
                      <tr key={inv.id} className="hover:bg-[var(--bg-subtle)]/40">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-[var(--text-primary)]">{stu?.name ?? inv.studentId}</div>
                          <div className="text-[11px] font-mono-num text-[var(--text-muted)]">{stu?.admissionNo}</div>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[var(--text-secondary)]">{clsName} ({stu?.section})</td>
                        <td className="py-2.5 px-4 text-xs font-mono-num text-[var(--text-secondary)] whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <span>{inv.dueDate}</span>
                            {currentUser.role === 'admin' && !currentUser.isDemo && (
                              <button
                                type="button"
                                aria-label="Edit due date"
                                onClick={() => {
                                  setEditDueInv(inv);
                                  setEditDueDateVal(inv.dueDate);
                                  setEditDueError('');
                                }}
                                className="text-[var(--accent)] hover:underline cursor-pointer"
                              >
                                <Calendar className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-end font-mono-num">{formatPKR(inv.totalDue)}</td>
                        <td className="py-2.5 px-4 text-end font-mono-num text-emerald-600 dark:text-emerald-400">
                          {formatPKR(inv.paidAmount)}
                        </td>
                        <td className="py-2.5 px-4 text-end font-mono-num text-amber-600 dark:text-amber-400">
                          {formatPKR(pending)}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-medium capitalize">
                          <span
                            className={
                              status === 'paid'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : status === 'partial'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }
                          >
                            {status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-end">
                          <div className="flex items-center justify-end gap-1.5">
                            {pending > 0 && currentUser.role === 'admin' && (
                              <Button size="sm" variant="primary" onClick={() => openPaymentModal(inv)}>
                                <Wallet className="w-3.5 h-3.5" />
                                Collect
                              </Button>
                            )}
                            {lastPay && (
                              <Button size="sm" onClick={() => setReceiptPayment(lastPay)}>
                                <Receipt className="w-3.5 h-3.5" />
                                Receipt
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t theme-border flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span className="font-mono-num">Page {safePage} / {totalPages} ({filteredInvoices.length} records)</span>
              <div className="flex gap-1.5">
                <Button size="sm" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
                <Button size="sm" disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          </Card>
        </>
      )}

      {tab === 'history' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="theme-subtle border-b theme-border text-xs text-[var(--text-secondary)]">
                  <th className="py-3 px-4 text-start font-medium">Receipt #</th>
                  <th className="py-3 px-4 text-start font-medium">Student</th>
                  <th className="py-3 px-4 text-start font-medium">Month</th>
                  <th className="py-3 px-4 text-start font-medium">Method</th>
                  <th className="py-3 px-4 text-start font-medium">Date</th>
                  <th className="py-3 px-4 text-end font-medium">Amount</th>
                  <th className="py-3 px-4 text-end font-medium">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {db.payments.slice(0, 60).map((p) => {
                  const stu = db.students.find((s) => s.id === p.studentId);
                  return (
                    <tr key={p.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-2.5 px-4 font-mono-num text-xs font-semibold">{p.receiptNo}</td>
                      <td className="py-2.5 px-4 text-[var(--text-primary)]">{stu?.name ?? p.studentId}</td>
                      <td className="py-2.5 px-4 font-mono-num text-xs">{p.billingMonth}</td>
                      <td className="py-2.5 px-4 text-xs text-[var(--text-secondary)]">{p.method}</td>
                      <td className="py-2.5 px-4 font-mono-num text-xs text-[var(--text-muted)]">{p.paymentDate}</td>
                      <td className="py-2.5 px-4 text-end font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatPKR(p.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-end">
                        <Button size="sm" onClick={() => setReceiptPayment(p)}>View</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'charts' && (
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
            Collected vs Pending Fees by Class ({CURRENT_BILLING_MONTH})
          </h2>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classFeeChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} />
                <YAxis stroke="var(--text-muted)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 8,
                  }}
                />
                <Bar dataKey="collected" name="Collected (PKR)" fill="#16a34a" stackId="a" />
                <Bar dataKey="pending" name="Pending (PKR)" fill="#f59e0b" stackId="a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payModalInvoice)}
        onClose={() => setPayModalInvoice(null)}
        title={t.fees.recordPayment}
        maxWidthClass="max-w-md"
      >
        {payModalInvoice && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            {payError && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">{payError}</div>}
            <div className="p-3 rounded-lg theme-subtle text-xs space-y-1">
              <div className="font-semibold text-[var(--text-primary)]">
                {db.students.find((s) => s.id === payModalInvoice.studentId)?.name}
              </div>
              <div className="text-[var(--text-secondary)] font-mono-num">
                Total Due: {formatPKR(payModalInvoice.totalDue)} · Balance: {formatPKR(payModalInvoice.totalDue - payModalInvoice.paidAmount)}
              </div>
            </div>
            <div>
              <FieldLabel label="Amount Paid (PKR)" required />
              <Input type="number" min={1} max={payModalInvoice.totalDue - payModalInvoice.paidAmount} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
            </div>
            <div>
              <FieldLabel label="Payment Method" />
              <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentRecord['method'])}>
                <option value="Cash">Cash</option>
                <option value="EasyPaisa">EasyPaisa</option>
                <option value="JazzCash">JazzCash</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </Select>
            </div>
            <div>
              <FieldLabel label="Note (Optional)" />
              <Input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Received by school office" />
            </div>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setPayModalInvoice(null)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={paySaving}>
                {paySaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{paySaving ? 'Saving...' : 'Save & Generate Receipt'}</span>
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Receipt Modal */}
      <Modal
        open={Boolean(receiptPayment)}
        onClose={() => setReceiptPayment(null)}
        title={t.fees.receipt}
        maxWidthClass="max-w-md"
      >
        {receiptPayment && (
          <div className="space-y-4">
            <div className="print-only-area p-5 rounded-xl border-2 border-dashed theme-border space-y-3 bg-white text-slate-900">
              <div className="text-center border-b border-slate-200 pb-3">
                <img src={resolveAssetUrl(db.settings.logoUrl, 'assets/school-logo.jpg')} alt="School crest" className="w-12 h-12 rounded-full mx-auto mb-1.5 object-cover" />
                <div className="font-bold text-sm">{db.settings.schoolName}</div>
                <div className="text-[11px] text-slate-500">{db.settings.contactNumber} · Official Fee Receipt</div>
              </div>
              <dl className="space-y-1.5 text-xs">
                {[
                  ['Receipt Number', receiptPayment.receiptNo],
                  ['Student Name', receiptStu?.name ?? receiptPayment.studentId],
                  ['Admission No', receiptStu?.admissionNo ?? '—'],
                  ['Class', `${db.classes.find((c) => c.id === receiptStu?.classId)?.name ?? ''} (${receiptStu?.section ?? ''})`],
                  ['Billing Month', receiptPayment.billingMonth],
                  ['Payment Date', receiptPayment.paymentDate],
                  ['Payment Method', receiptPayment.method],
                  ['Amount Paid', formatPKR(receiptPayment.amount)],
                  ['Remaining Balance', formatPKR(receiptInv ? Math.max(0, receiptInv.totalDue - receiptInv.paidAmount) : 0)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between py-1 border-b border-slate-100">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-semibold font-mono-num text-slate-900">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="flex flex-wrap justify-end gap-2 no-print">
              <Button onClick={() => downloadReceiptTxt(receiptPayment)}>
                <Download className="w-3.5 h-3.5" />
                Download
              </Button>
              <Button variant="primary" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" />
                {t.print}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Configure Fee Policy Modal */}
      <Modal open={feeConfigOpen} onClose={() => setFeeConfigOpen(false)} title="Configure School Fees" maxWidthClass="max-w-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateSettings({
              monthlyFee: Math.max(0, Number(cfgMonthly) || 20),
              admissionFee: Math.max(0, Number(cfgAdmission) || 0),
            });
            setFeeConfigOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <FieldLabel label="Monthly Tuition Fee (PKR)" />
            <Input type="number" min={0} value={cfgMonthly} onChange={(e) => setCfgMonthly(e.target.value)} />
          </div>
          <div>
            <FieldLabel label="Admission Fee (PKR)" />
            <Input type="number" min={0} value={cfgAdmission} onChange={(e) => setCfgAdmission(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setFeeConfigOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Fees</Button>
          </div>
        </form>
      </Modal>

      {/* Create Fee Invoice Modal */}
      <Modal open={createInvOpen} onClose={() => setCreateInvOpen(false)} title="Create Fee Invoice (Supabase)" maxWidthClass="max-w-md">
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          {invError && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">{invError}</div>}
          <div>
            <FieldLabel label="Student" required />
            <Select value={invStudentId} onChange={(e) => setInvStudentId(e.target.value)} required>
              <option value="">Select student...</option>
              {db.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.admissionNo})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Billing Month (YYYY-MM)" required />
              <Input type="month" value={invMonth} onChange={(e) => setInvMonth(e.target.value)} required />
            </div>
            <div>
              <FieldLabel label="Due Date" required />
              <Input type="date" value={invDueDate} onChange={(e) => setInvDueDate(e.target.value)} required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Monthly Fee (PKR)" required />
              <Input type="number" min={0} value={invMonthlyFee} onChange={(e) => setInvMonthlyFee(e.target.value)} required />
            </div>
            <div>
              <FieldLabel label="Admission Fee (PKR)" />
              <Input type="number" min={0} value={invAdmissionFee} onChange={(e) => setInvAdmissionFee(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setCreateInvOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={invSaving}>
              {invSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{invSaving ? 'Saving...' : 'Save Invoice'}</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Due Date Modal */}
      <Modal open={Boolean(editDueInv)} onClose={() => setEditDueInv(null)} title="Edit Invoice Due Date" maxWidthClass="max-w-sm">
        <form onSubmit={handleSaveDueDate} className="space-y-4">
          {editDueError && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">{editDueError}</div>}
          <div>
            <FieldLabel label="Due Date" required />
            <Input type="date" value={editDueDateVal} onChange={(e) => setEditDueDateVal(e.target.value)} required />
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setEditDueInv(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={editDueSaving}>
              {editDueSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editDueSaving ? 'Saving...' : 'Update Due Date'}</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
