import { useState } from 'react';
import { Calendar, CheckCircle2, Clock } from 'lucide-react';
import { recordCheckIn } from '../lib/db';
import type {
  AppNotification,
  AttendanceRecord,
  GymSettings,
  Member,
  Payment,
  Trainer,
  UserProfile,
} from '../types/cyfo';
import { formatDateShort, todayISO } from '../lib/utils';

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
  attendance,
  onRefresh,
  onToast,
}: MemberDashboardProps) {
  const [busy, setBusy] = useState(false);
  const today = todayISO();
  const sortedHistory = attendance.slice().sort((a, b) => b.date.localeCompare(a.date));
  const todayRec = sortedHistory.find((a) => a.date === today);

  const handleMarkAttendance = async () => {
    if (!member) return;
    setBusy(true);
    try {
      const res = await recordCheckIn(user, member, 'self', today);
      if (res.status === 'duplicate') {
        onToast(`Attendance already marked today at ${res.record?.checkInTime}.`, 'error');
      } else if (res.status === 'blocked') {
        onToast('Your account is blocked by the gym owner.', 'error');
      } else if (res.status === 'expired') {
        onToast('Your membership has expired. Contact the gym owner.', 'error');
      } else if (res.status === 'inactive') {
        onToast('Your account is inactive. Contact the gym owner.', 'error');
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

  if (!member) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-8 text-center">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-2">
            Welcome, {user.displayName}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Your member profile is not linked yet. Please contact the gym owner.
          </p>
        </div>
      </div>
    );
  }

  const cannotMark = Boolean(member.blocked) || member.status === 'inactive' || member.status === 'expired';
  const displayMemberId = member.memberCode.toLowerCase();
  const formattedToday = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Attendance-Only Member Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome, {member.fullName}
            </h1>
            <p className="text-sm font-mono text-slate-500 dark:text-slate-400 mt-1">
              Member ID: <span className="font-semibold text-blue-600 dark:text-cyan-400">{displayMemberId}</span>
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 self-start sm:self-center">
            <Calendar className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
            <span>{formattedToday}</span>
          </div>
        </div>

        {/* Daily Attendance Action & Status */}
        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {todayRec && todayRec.status === 'present' ? (
            <div className="flex items-center gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-emerald-700 dark:text-emerald-300 w-full">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <div>
                <p className="text-sm font-semibold">Attendance Marked for Today</p>
                <p className="text-xs opacity-90 flex items-center gap-1 mt-0.5 font-mono">
                  <Clock className="w-3.5 h-3.5" />
                  Recorded at {todayRec.checkInTime} · {formatDateShort(todayRec.date)}
                </p>
              </div>
            </div>
          ) : todayRec && todayRec.status === 'absent' ? (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-700 dark:text-rose-300 w-full">
              Marked absent for today. Contact the gym owner if this is an error.
            </div>
          ) : (
            <>
              <div className="text-sm text-slate-600 dark:text-slate-300">
                {member.blocked
                  ? 'Your account is blocked by the gym owner.'
                  : member.status === 'expired'
                  ? 'Your membership has expired. Contact the gym owner to renew.'
                  : member.status === 'inactive'
                  ? 'Your account is currently inactive.'
                  : 'You have not marked your attendance for today yet.'}
              </div>
              <button
                type="button"
                disabled={busy || cannotMark}
                onClick={() => void handleMarkAttendance()}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white text-sm font-semibold whitespace-nowrap transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                {busy ? 'Marking...' : 'Mark Attendance'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Personal Attendance History (read-only) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            My Attendance History
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {sortedHistory.filter((a) => a.status === 'present').length} present days
          </span>
        </div>
        {sortedHistory.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">
            No attendance records yet. Click &ldquo;Mark Attendance&rdquo; above to log today.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500">
                <tr>
                  <th className="text-left px-6 py-3">Date</th>
                  <th className="text-left px-4 py-3">Time</th>
                  <th className="text-right px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {sortedHistory.map((a) => (
                  <tr key={a.id}>
                    <td className="px-6 py-3 font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatDateShort(a.date)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {a.checkInTime || '—'}
                    </td>
                    <td
                      className={`px-6 py-3 text-right text-xs font-semibold capitalize ${
                        a.status === 'present'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {a.status}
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
