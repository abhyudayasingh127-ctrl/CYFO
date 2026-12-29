import { useMemo, useState } from 'react';
import { Plus, CheckCircle2, XCircle, Printer, MessageCircle } from 'lucide-react';
import { Modal } from '../components/Modal';
import { CyfoLogo } from '../components/CyfoLogo';
import type {
  GymSettings,
  Member,
  MembershipPlan,
  Payment,
  PaymentMethod,
  PaymentStatus,
  UserProfile,
} from '../types/cyfo';
import { confirmPaymentStatus, recordPayment } from '../lib/db';
import {
  buildWhatsAppLink,
  formatCurrency,
  formatDateShort,
  getStatusMeta,
  paymentMethodLabel,
  todayISO,
} from '../lib/utils';

interface PaymentsViewProps {
  user: UserProfile;
  isAdmin: boolean;
  members: Member[];
  plans: MembershipPlan[];
  payments: Payment[];
  settings: GymSettings | null;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function PaymentsView({
  user,
  isAdmin,
  members,
  plans,
  payments,
  settings,
  onRefresh,
  onToast,
}: PaymentsViewProps) {
  const [filter, setFilter] = useState<'all' | PaymentStatus>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [saving, setSaving] = useState(false);

  const [memberId, setMemberId] = useState('');
  const [planId, setPlanId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [transactionRef, setTransactionRef] = useState('');
  const [status, setStatus] = useState<PaymentStatus>('pending');
  const [notes, setNotes] = useState('');

  const currency = settings?.currency ?? 'INR';

  const filtered = useMemo(
    () => payments.filter((p) => (filter === 'all' ? true : p.status === filter)),
    [payments, filter]
  );

  const totals = useMemo(() => {
    const collected = payments.filter((p) => p.status === 'verified').reduce((s, p) => s + p.amount, 0);
    const pending = payments.filter((p) => p.status === 'pending').reduce((s, p) => s + p.amount, 0);
    const pendingCount = payments.filter((p) => p.status === 'pending').length;
    return { collected, pending, pendingCount };
  }, [payments]);

  const openModal = () => {
    const m = members[0];
    const p = plans.find((pl) => pl.id === m?.planId) ?? plans[0];
    setMemberId(m?.id ?? '');
    setPlanId(p?.id ?? '');
    setAmount(p ? String(p.price) : '');
    setPaymentDate(todayISO());
    setMethod('upi');
    setTransactionRef('');
    setStatus(isAdmin ? 'pending' : 'pending');
    setNotes('');
    setFormOpen(true);
  };

  const handlePlanChange = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    const p = plans.find((pl) => pl.id === nextPlanId);
    if (p) setAmount(String(p.price));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const m = members.find((mem) => mem.id === memberId);
    if (!m) {
      onToast('Select a member first.', 'error');
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onToast('Enter a valid positive amount.', 'error');
      return;
    }
    const p = plans.find((pl) => pl.id === planId);
    setSaving(true);
    try {
      await recordPayment(user, {
        member: m,
        planId: p?.id ?? m.planId,
        planName: p?.name ?? m.planName,
        amount: amt,
        paymentDate,
        method,
        transactionRef,
        status: isAdmin ? status : 'pending',
        notes,
      });
      setFormOpen(false);
      await onRefresh();
      onToast(
        isAdmin && status === 'verified'
          ? 'Payment recorded and verified.'
          : 'Payment logged as pending admin confirmation.'
      );
    } catch {
      onToast('Could not record payment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirm = async (p: Payment, next: 'verified' | 'failed') => {
    try {
      await confirmPaymentStatus(user, p, next);
      await onRefresh();
      onToast(next === 'verified' ? `Payment ${p.receiptNumber} verified.` : `Payment ${p.receiptNumber} marked failed.`);
    } catch {
      onToast('Failed to update payment status.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Fees & Payments
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Payments are marked successful only after admin confirmation.
          </p>
        </div>
        {members.length > 0 && (
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {isAdmin ? 'Record payment' : 'Submit payment proof'}
          </button>
        )}
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <p className="text-xs text-slate-500">Verified collection</p>
          <p className="font-display text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {formatCurrency(totals.collected, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <p className="text-xs text-slate-500">Pending confirmation</p>
          <p className="font-display text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {formatCurrency(totals.pending, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <p className="text-xs text-slate-500">Awaiting review</p>
          <p className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {totals.pendingCount}
          </p>
        </div>
      </div>

      {/* Status filter */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {(['all', 'pending', 'verified', 'failed'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize ${
              filter === k
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {k}
          </button>
        ))}
      </div>

      {/* Ledger table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No payments match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="text-left px-5 py-3">Receipt / Member</th>
                  <th className="text-left px-4 py-3">Plan & Ref</th>
                  <th className="text-left px-4 py-3">Method & Date</th>
                  <th className="text-right px-4 py-3">Amount</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filtered.map((p) => {
                  const st = getStatusMeta(p.status);
                  const member = members.find((m) => m.id === p.memberId);
                  const waLink =
                    isAdmin && settings?.whatsappEnabled && member
                      ? buildWhatsAppLink(
                          member.mobile,
                          `Hi ${member.fullName}, regarding your CYFO ${p.planName} payment (${p.receiptNumber}) of ${formatCurrency(p.amount, currency)} — status: ${st.label}.`
                        )
                      : null;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">{p.memberName}</p>
                        <p className="text-xs font-mono text-slate-500">{p.receiptNumber} · {p.memberCode}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-700 dark:text-slate-200">{p.planName}</p>
                        <p className="text-xs font-mono text-slate-500">{p.transactionRef}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-700 dark:text-slate-300">{paymentMethodLabel(p.method)}</p>
                        <p className="text-xs font-mono text-slate-500 tabular-nums">{formatDateShort(p.paymentDate)}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatCurrency(p.amount, currency)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-semibold ${st.colorClass}`}>{st.label}</span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isAdmin && p.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleConfirm(p, 'verified')}
                                title="Confirm & verify payment"
                                className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleConfirm(p, 'failed')}
                                title="Mark failed"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setReceipt(p)}
                            title="Print receipt"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {waLink && (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Send WhatsApp reminder"
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Payment Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={isAdmin ? 'Record fee payment' : 'Submit payment confirmation'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Member *
              <select required value={memberId} onChange={(e) => setMemberId(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.fullName} ({m.memberCode})</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Plan
              <select value={planId} onChange={(e) => handlePlanChange(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {formatCurrency(p.price, currency)}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Amount *
              <input required type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Payment date *
              <input required type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Method
              <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Transaction reference
              <input value={transactionRef} onChange={(e) => setTransactionRef(e.target.value)} placeholder="UPI / NEFT / Receipt #" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white" />
            </label>
            {isAdmin && (
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
                Confirmation status
                <select value={status} onChange={(e) => setStatus(e.target.value as PaymentStatus)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
                  <option value="pending">Pending confirmation</option>
                  <option value="verified">Admin verified & paid</option>
                  <option value="failed">Failed / rejected</option>
                </select>
              </label>
            )}
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
              Notes
              <input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium">{saving ? 'Saving...' : 'Save payment'}</button>
          </div>
        </form>
      </Modal>

      {/* Printable Receipt Modal */}
      <Modal open={Boolean(receipt)} onClose={() => setReceipt(null)} title="Payment Receipt" maxWidthClass="max-w-lg">
        {receipt && (
          <div className="space-y-6">
            <div className="cyfo-print-area rounded-xl border border-slate-200 dark:border-slate-700 p-6 bg-white text-slate-900 space-y-5">
              <div className="flex items-start justify-between">
                <div>
                  <CyfoLogo />
                  <p className="text-xs text-slate-500 mt-1">{settings?.address || 'CYFO Performance Club'}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-xs font-semibold text-slate-700">{receipt.receiptNumber}</p>
                  <p className="text-xs text-slate-500">{formatDateShort(receipt.paymentDate)}</p>
                </div>
              </div>
              <div className="border-t border-b border-slate-200 py-4 space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-slate-500">Member</span><span className="font-medium">{receipt.memberName} ({receipt.memberCode})</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Plan</span><span>{receipt.planName}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Method</span><span>{paymentMethodLabel(receipt.method)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Reference</span><span className="font-mono">{receipt.transactionRef}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Status</span><span className="font-semibold capitalize">{receipt.status}</span></div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">Total amount</span>
                <span className="font-display text-2xl font-bold tabular-nums">{formatCurrency(receipt.amount, currency)}</span>
              </div>
              {receipt.verifiedBy && (
                <p className="text-xs text-slate-500">Confirmed by {receipt.verifiedBy}</p>
              )}
            </div>
            <div className="flex justify-end gap-3 no-print">
              <button type="button" onClick={() => setReceipt(null)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm">Close</button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium">
                <Printer className="w-4 h-4" />
                Print receipt
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
