import { useMemo } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Plus, QrCode, Database, ArrowUpRight } from 'lucide-react';
import type {
  AttendanceRecord,
  GymSettings,
  Member,
  Membership,
  NavPage,
  Payment,
} from '../types/cyfo';
import { addDaysISO, formatCurrency, formatDateShort, getStatusMeta, todayISO } from '../lib/utils';

interface AdminDashboardProps {
  members: Member[];
  memberships: Membership[];
  attendance: AttendanceRecord[];
  payments: Payment[];
  settings: GymSettings | null;
  seeded: boolean;
  seeding: boolean;
  onSeed: () => Promise<void>;
  onNavigate: (page: NavPage) => void;
  onGenerateMember?: () => void;
  dark: boolean;
}

export function AdminDashboard({
  members,
  memberships,
  attendance,
  payments,
  settings,
  seeded,
  seeding,
  onSeed,
  onNavigate,
  onGenerateMember,
  dark,
}: AdminDashboardProps) {
  const today = todayISO();
  const currency = settings?.currency ?? 'INR';
  const monthPrefix = today.slice(0, 7);

  const stats = useMemo(() => {
    const active = members.filter((m) => m.status === 'active' || m.status === 'expiring_soon').length;
    const expired = members.filter((m) => m.status === 'expired').length;
    const expiringSoon = members.filter((m) => m.status === 'expiring_soon').length;
    const todayPresent = attendance.filter((a) => a.date === today && a.status === 'present').length;
    const monthlyRevenue = payments
      .filter((p) => p.status === 'verified' && p.paymentDate.startsWith(monthPrefix))
      .reduce((acc, p) => acc + p.amount, 0);
    const pendingFees = payments
      .filter((p) => p.status === 'pending')
      .reduce((acc, p) => acc + p.amount, 0);
    const newRegs = members.filter((m) => m.joiningDate.startsWith(monthPrefix)).length;
    const renewals = memberships.filter((ms) => ms.startDate.startsWith(monthPrefix)).length;

    return {
      total: members.length,
      active,
      expired,
      expiringSoon,
      todayPresent,
      monthlyRevenue,
      pendingFees,
      newRegs,
      renewals,
    };
  }, [members, memberships, attendance, payments, today, monthPrefix]);

  // Monthly Income (last 6 months computed from real payments)
  const monthlyIncomeData = useMemo(() => {
    const buckets: { key: string; label: string; income: number }[] = [];
    const base = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      const income = payments
        .filter((p) => p.status === 'verified' && p.paymentDate.startsWith(key))
        .reduce((s, p) => s + p.amount, 0);
      buckets.push({ key, label, income });
    }
    return buckets;
  }, [payments]);

  // Daily Attendance (last 7 days from real records)
  const dailyAttendanceData = useMemo(() => {
    const rows: { day: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const dt = addDaysISO(today, -i);
      const count = attendance.filter((a) => a.date === dt && a.status === 'present').length;
      rows.push({ day: dt.slice(5), count });
    }
    return rows;
  }, [attendance, today]);

  // Active vs Expired donut
  const statusPieData = useMemo(
    () => [
      { name: 'Active', value: members.filter((m) => m.status === 'active').length, color: '#10B981' },
      { name: 'Expiring soon', value: members.filter((m) => m.status === 'expiring_soon').length, color: '#F59E0B' },
      { name: 'Expired', value: members.filter((m) => m.status === 'expired').length, color: '#F43F5E' },
    ].filter((s) => s.value > 0),
    [members]
  );

  // Membership growth (cumulative by month)
  const growthData = useMemo(() => {
    const base = new Date();
    const rows: { month: string; members: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i + 1, 0);
      const cutoff = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      const cumulative = members.filter((m) => m.joiningDate <= cutoff).length;
      rows.push({ month: label, members: cumulative });
    }
    return rows;
  }, [members]);

  const gridColor = dark ? '#1E293B' : '#E2E8F0';
  const tickColor = dark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: dark ? '#0F172A' : '#FFFFFF',
    border: `1px solid ${gridColor}`,
    borderRadius: '8px',
    color: dark ? '#F1F5F9' : '#0F172A',
    fontSize: '12px',
  };

  const kpis = [
    { label: 'Total members', value: String(stats.total), note: `${stats.newRegs} joined this month` },
    { label: 'Active memberships', value: String(stats.active), note: `${stats.expiringSoon} expiring soon` },
    { label: 'Expired memberships', value: String(stats.expired), note: 'Eligible for renewal' },
    { label: "Today's attendance", value: String(stats.todayPresent), note: formatDateShort(today) },
    { label: 'Monthly revenue', value: formatCurrency(stats.monthlyRevenue, currency), note: 'Verified receipts' },
    { label: 'Pending fees', value: formatCurrency(stats.pendingFees, currency), note: 'Awaiting confirmation' },
    { label: 'New registrations', value: String(stats.newRegs), note: 'Current month' },
    { label: 'Membership renewals', value: String(stats.renewals), note: 'Current month' },
  ];

  const recentPayments = payments.slice(0, 5);
  const expiringMembers = members
    .filter((m) => m.status === 'expiring_soon' || m.status === 'expired')
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Header action bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {settings?.gymName || 'CYFO Performance Club'} · Live operations snapshot
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {!seeded && members.length === 0 && (
            <button
              type="button"
              onClick={() => void onSeed()}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-blue-500/40 bg-blue-600/10 text-blue-600 dark:text-blue-400 hover:bg-blue-600/20 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Loading data...' : 'Load starter data'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
          >
            <QrCode className="w-4 h-4" />
            QR Check-In
          </button>
          <button
            type="button"
            onClick={() => (onGenerateMember ? onGenerateMember() : onNavigate('members'))}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-xs sm:text-sm font-bold tracking-wide shadow-lg shadow-blue-900/25 transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            GENERATE NEW MEMBER
          </button>
        </div>
      </div>

      {/* 8-KPI flat hairline grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
              {kpi.value}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">{kpi.note}</p>
          </div>
        ))}
      </div>

      {/* Charts 2x2 Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Monthly Income */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Monthly income
            </h2>
            <span className="text-xs text-slate-500">Verified payments · 6 months</span>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyIncomeData}>
                <defs>
                  <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} width={52} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => [formatCurrency(Number(v ?? 0), currency), 'Revenue']} />
                <Area type="monotone" dataKey="income" stroke="#3B82F6" strokeWidth={2} fill="url(#incomeGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Daily Attendance */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Daily attendance
            </h2>
            <span className="text-xs text-slate-500">Last 7 days</span>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyAttendanceData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="day" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} width={36} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Check-ins" fill="#06B6D4" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Active vs Expired */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Active vs expired members
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">{stats.total} total</span>
          </div>
          {statusPieData.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-sm text-slate-500">
              Add members to view distribution.
            </div>
          ) : (
            <div className="h-[240px] flex flex-col sm:flex-row items-center gap-4">
              <div className="w-full sm:w-1/2 h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusPieData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={84} paddingAngle={3}>
                      {statusPieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full sm:w-1/2 space-y-3 text-sm">
                {statusPieData.map((s) => (
                  <div key={s.name} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/70 pb-2">
                    <span className="text-slate-600 dark:text-slate-300">{s.name}</span>
                    <span className="font-mono font-semibold tabular-nums" style={{ color: s.color }}>
                      {s.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Membership Growth */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Membership growth
            </h2>
            <span className="text-xs text-slate-500">Cumulative members</span>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={growthData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="month" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} width={36} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line type="monotone" dataKey="members" name="Members" stroke="#3B82F6" strokeWidth={2.5} dot={{ r: 3.5, fill: '#06B6D4' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Operational Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Payments */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent payments
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              View ledger <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {recentPayments.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No payments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {recentPayments.map((p) => {
                    const meta = getStatusMeta(p.status);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900 dark:text-white">{p.memberName}</p>
                          <p className="text-xs text-slate-500 font-mono">{p.receiptNumber} · {p.planName}</p>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                            {formatCurrency(p.amount, currency)}
                          </p>
                          <p className={`text-xs font-medium ${meta.colorClass}`}>{meta.label}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Renewals & Expiring Members */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Renewals & expiries
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('memberships')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Manage plans <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {expiringMembers.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">All active memberships are in good standing.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {expiringMembers.map((m) => {
                    const meta = getStatusMeta(m.status);
                    return (
                      <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900 dark:text-white">{m.fullName}</p>
                          <p className="text-xs text-slate-500 font-mono">{m.memberCode} · {m.planName}</p>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {formatDateShort(m.expiryDate)}
                          </p>
                          <p className={`text-xs font-medium ${meta.colorClass}`}>{meta.label}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
