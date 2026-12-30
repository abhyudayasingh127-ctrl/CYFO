import { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, LogOut } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { recordCheckIn, recordCheckOut } from '../lib/db';
import type {
  AppNotification,
  AttendanceRecord,
  GymSettings,
  Member,
  Payment,
  Trainer,
  UserProfile,
} from '../types/cyfo';
import {
  buildMemberQrPayload,
  daysBetweenISO,
  formatCurrency,
  formatDateShort,
  getStatusMeta,
  todayISO,
} from '../lib/utils';

interface MemberDashboardProps {
  user: UserProfile;
  member?: Member;
  trainer?: Trainer;
  attendance: AttendanceRecord[];
  payments: Payment[];
  notifications: AppNotification[];
  settings: GymSettings | null;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function MemberDashboard({
  user,
  member,
  trainer,
  attendance,
  payments,
  notifications,
  settings,
  onRefresh,
  onToast,
}: MemberDashboardProps) {
  const [busy, setBusy] = useState(false);
  const today = todayISO();
  const currency = settings?.currency ?? 'INR';
  const todayRec = attendance.find((a) => a.date === today);

  const handleMarkSelf = async () => {
    if (!member) return;
    setBusy(true);
    try {
      const res = await recordCheckIn(user, member, 'self', today);
      if (res.status === 'duplicate') {
        onToast(`Already checked in today at ${res.record?.checkInTime}.`, 'error');
      } else if (res.status === 'blocked') {
        onToast('Your account is blocked. Contact the gym owner.', 'error');
      } else if (res.status === 'expired') {
        onToast('Your membership has expired. Contact the desk to renew.', 'error');
      } else if (res.status === 'inactive') {
        onToast('Your account is inactive.', 'error');
      } else if (res.status === 'forbidden') {
        onToast('You can only mark your own attendance.', 'error');
      } else {
        await onRefresh();
        onToast(`Attendance marked at ${res.record?.checkInTime}!`);
      }
    } catch {
      onToast('Could not mark attendance.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSelfCheckOut = async () => {
    if (!todayRec) return;
    setBusy(true);
    try {
      await recordCheckOut(user, todayRec);
      await onRefresh();
      onToast('Checked out successfully.');
    } catch {
      onToast('Could not record check-out.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const daysLeft = member ? daysBetweenISO(today, member.expiryDate) : 0;
  const pendingAmount = payments
    .filter((p) => p.status === 'pending')
    .reduce((sum, p) => sum + p.amount, 0);

  // Current month attendance calendar grid
  const calendarDays = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const presentSet = new Set(
      attendance.filter((a) => a.status === 'present').map((a) => a.date)
    );
    const absentSet = new Set(
      attendance.filter((a) => a.status === 'absent').map((a) => a.date)
    );

    const list: { day: number; iso: string; state: 'present' | 'absent' | 'none' }[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      list.push({
        day: d,
        iso,
        state: presentSet.has(iso) ? 'present' : absentSet.has(iso) ? 'absent' : 'none',
      });
    }
    return list;
  }, [attendance]);

  const monthLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const announcements = notifications.slice(0, 4);

  if (!member) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-8">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-2">
            Welcome, {user.displayName}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl">
            Your account is ready, and once the gym administrator links your account ID below to your CYFO member profile, your membership pass, attendance calendar, and payment receipts will appear here.
          </p>
          <div className="mt-5 p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 inline-block">
            <p className="text-xs text-slate-500 mb-1">Your Account UID</p>
            <p className="font-mono text-sm text-blue-600 dark:text-cyan-400 select-all">{user.uid}</p>
          </div>
        </div>

        {announcements.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Gym announcements
            </h2>
            {announcements.map((n) => (
              <div key={n.id} className="border-t border-slate-100 dark:border-slate-800 pt-3">
                <p className="text-sm font-medium text-slate-900 dark:text-white">{n.title}</p>
                <p className="text-xs text-slate-500 mt-0.5">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const st = getStatusMeta(member.blocked ? 'blocked' : member.status);

  return (
    <div className="space-y-6">
      {/* Top profile + Self Attendance + QR pass hero */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          <Avatar name={member.fullName} src={member.photoUrl} size="lg" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white truncate">
              {member.fullName}
            </h1>
            <p className="text-xs font-mono text-slate-500 mt-0.5">
              {member.memberCode} · {member.email} · {member.mobile}
            </p>
            <p className={`text-xs font-semibold mt-1 ${st.colorClass}`}>
              {st.label} · {member.planName}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {!todayRec && (
                <button
                  type="button"
                  disabled={busy || Boolean(member.blocked) || member.status === 'expired' || member.status === 'inactive'}
                  onClick={() => void handleMarkSelf()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {busy ? 'Marking...' : 'Mark My Attendance'}
                </button>
              )}
              {todayRec && todayRec.status === 'present' && !todayRec.checkOutTime && (
                <>
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    Checked in at {todayRec.checkInTime}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSelfCheckOut()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-500/40 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10 text-xs font-semibold"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Check Out
                  </button>
                </>
              )}
              {todayRec && todayRec.status === 'present' && todayRec.checkOutTime && (
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  Today complete · {todayRec.checkInTime} → {todayRec.checkOutTime}
                </span>
              )}
              {todayRec && todayRec.status === 'absent' && (
                <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Marked absent today
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="p-2.5 bg-white rounded-xl border border-slate-200 shrink-0">
          <QRCodeSVG value={buildMemberQrPayload(member.id, member.qrToken)} size={96} />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <p className="text-xs text-slate-500">Current plan</p>
          <p className="font-display text-lg font-bold text-slate-900 dark:text-white mt-1 truncate">
            {member.planName}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <p className="text-xs text-slate-500">Expiry date</p>
          <p className="font-display text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatDateShort(member.expiryDate)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {daysLeft >= 0 ? `${daysLeft} days remaining` : `${Math.abs(daysLeft)} days overdue`}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <p className="text-xs text-slate-500">Sessions logged</p>
          <p className="font-display text-2xl font-bold tabular-nums text-cyan-600 dark:text-cyan-400 mt-1">
            {attendance.filter((a) => a.status === 'present').length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <p className="text-xs text-slate-500">Pending fees</p>
          <p className="font-display text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {formatCurrency(pendingAmount, currency)}
          </p>
        </div>
      </div>

      {/* Calendar + Trainer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Attendance calendar
            </h2>
            <span className="text-xs text-slate-500">{monthLabel}</span>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map((d) => (
              <div
                key={d.iso}
                title={`${d.iso}: ${d.state}`}
                className={`h-10 rounded-lg border flex items-center justify-center text-xs font-mono tabular-nums ${
                  d.state === 'present'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-semibold'
                    : d.state === 'absent'
                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                    : d.iso === today
                    ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'border-slate-200 dark:border-slate-800 text-slate-500'
                }`}
              >
                {d.day}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Assigned trainer
          </h2>
          {trainer ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Avatar name={trainer.fullName} src={trainer.photoUrl} size="md" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{trainer.fullName}</p>
                  <p className="text-xs text-slate-500">{trainer.specialization}</p>
                </div>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p>{trainer.schedule}</p>
                <p className="font-mono text-slate-500">{trainer.mobile}</p>
                <p className="text-slate-500">{trainer.email}</p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No personal trainer assigned yet.</p>
          )}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 mb-2">Announcements</p>
            {announcements.length === 0 ? (
              <p className="text-xs text-slate-500">No announcements right now.</p>
            ) : (
              <div className="space-y-2.5">
                {announcements.map((n) => (
                  <div key={n.id}>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{n.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Payment History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Payment history
          </h2>
        </div>
        {payments.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">No payments recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500">
                <tr>
                  <th className="text-left px-5 py-3">Receipt</th>
                  <th className="text-left px-4 py-3">Plan</th>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-right px-4 py-3">Amount</th>
                  <th className="text-right px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3 font-mono text-xs">{p.receiptNumber}</td>
                    <td className="px-4 py-3">{p.planName}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{formatDateShort(p.paymentDate)}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{formatCurrency(p.amount, currency)}</td>
                    <td className={`px-5 py-3 text-right text-xs font-semibold ${getStatusMeta(p.status).colorClass}`}>
                      {getStatusMeta(p.status).label}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
