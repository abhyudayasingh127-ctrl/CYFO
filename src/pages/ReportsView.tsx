import { useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, Search } from 'lucide-react';
import type { AttendanceRecord, GymSettings, Member, Payment } from '../types/cyfo';
import { exportToExcel, exportToPdf } from '../lib/export';
import { addDaysISO, formatCurrency, todayISO } from '../lib/utils';

type ReportType =
  | 'daily_attendance'
  | 'monthly_attendance'
  | 'member_list'
  | 'fee_collection'
  | 'pending_payments'
  | 'membership_expiry'
  | 'monthly_revenue';

interface ReportsViewProps {
  members: Member[];
  attendance: AttendanceRecord[];
  payments: Payment[];
  settings: GymSettings | null;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const REPORT_OPTIONS: { id: ReportType; label: string }[] = [
  { id: 'daily_attendance', label: 'Daily attendance' },
  { id: 'monthly_attendance', label: 'Monthly attendance' },
  { id: 'member_list', label: 'Member list' },
  { id: 'fee_collection', label: 'Fee collection' },
  { id: 'pending_payments', label: 'Pending payments' },
  { id: 'membership_expiry', label: 'Membership expiry' },
  { id: 'monthly_revenue', label: 'Monthly revenue' },
];

export function ReportsView({ members, attendance, payments, settings, onToast }: ReportsViewProps) {
  const [reportType, setReportType] = useState<ReportType>('member_list');
  const [fromDate, setFromDate] = useState(addDaysISO(todayISO(), -30));
  const [toDate, setToDate] = useState(todayISO());
  const [query, setQuery] = useState('');
  const currency = settings?.currency ?? 'INR';

  const dataset = useMemo(() => {
    const q = query.trim().toLowerCase();
    switch (reportType) {
      case 'daily_attendance': {
        const rows = attendance
          .filter((a) => a.date === toDate)
          .filter((a) => !q || a.memberName.toLowerCase().includes(q) || a.memberCode.toLowerCase().includes(q));
        return {
          title: `Daily Attendance (${toDate})`,
          columns: ['Member ID', 'Name', 'Date', 'Check-in', 'Check-out', 'Method', 'Status'],
          rows: rows.map((a) => [a.memberCode, a.memberName, a.date, a.checkInTime || '—', a.checkOutTime || '—', a.method.toUpperCase(), a.status]),
        };
      }
      case 'monthly_attendance': {
        const rows = attendance
          .filter((a) => a.date >= fromDate && a.date <= toDate)
          .filter((a) => !q || a.memberName.toLowerCase().includes(q) || a.memberCode.toLowerCase().includes(q));
        return {
          title: `Monthly Attendance (${fromDate} to ${toDate})`,
          columns: ['Member ID', 'Name', 'Date', 'Check-in', 'Check-out', 'Status'],
          rows: rows.map((a) => [a.memberCode, a.memberName, a.date, a.checkInTime || '—', a.checkOutTime || '—', a.status]),
        };
      }
      case 'fee_collection': {
        const rows = payments
          .filter((p) => p.status === 'verified' && p.paymentDate >= fromDate && p.paymentDate <= toDate)
          .filter((p) => !q || p.memberName.toLowerCase().includes(q) || p.receiptNumber.toLowerCase().includes(q));
        return {
          title: `Fee Collection (${fromDate} to ${toDate})`,
          columns: ['Receipt', 'Member ID', 'Member', 'Plan', 'Date', 'Method', 'Amount'],
          rows: rows.map((p) => [p.receiptNumber, p.memberCode, p.memberName, p.planName, p.paymentDate, p.method, formatCurrency(p.amount, currency)]),
        };
      }
      case 'pending_payments': {
        const rows = payments
          .filter((p) => p.status === 'pending')
          .filter((p) => !q || p.memberName.toLowerCase().includes(q) || p.memberCode.toLowerCase().includes(q));
        return {
          title: 'Pending Payments',
          columns: ['Receipt', 'Member ID', 'Member', 'Plan', 'Date', 'Reference', 'Amount'],
          rows: rows.map((p) => [p.receiptNumber, p.memberCode, p.memberName, p.planName, p.paymentDate, p.transactionRef, formatCurrency(p.amount, currency)]),
        };
      }
      case 'membership_expiry': {
        const rows = members
          .filter((m) => m.status === 'expiring_soon' || m.status === 'expired')
          .filter((m) => !q || m.fullName.toLowerCase().includes(q) || m.memberCode.toLowerCase().includes(q));
        return {
          title: 'Membership Expiry Report',
          columns: ['Member ID', 'Name', 'Mobile', 'Plan', 'Expiry Date', 'Status'],
          rows: rows.map((m) => [m.memberCode, m.fullName, m.mobile, m.planName, m.expiryDate, m.status]),
        };
      }
      case 'monthly_revenue': {
        const buckets = new Map<string, { count: number; total: number }>();
        payments
          .filter((p) => p.status === 'verified')
          .forEach((p) => {
            const key = p.paymentDate.slice(0, 7);
            const cur = buckets.get(key) ?? { count: 0, total: 0 };
            buckets.set(key, { count: cur.count + 1, total: cur.total + p.amount });
          });
        const sorted = Array.from(buckets.entries()).sort((a, b) => b[0].localeCompare(a[0]));
        return {
          title: 'Monthly Revenue Summary',
          columns: ['Month', 'Verified Payments', 'Total Revenue'],
          rows: sorted.map(([month, v]) => [month, v.count, formatCurrency(v.total, currency)]),
        };
      }
      default: {
        const rows = members.filter(
          (m) => !q || m.fullName.toLowerCase().includes(q) || m.memberCode.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
        );
        return {
          title: 'Complete Member Directory',
          columns: ['Member ID', 'Name', 'Email', 'Mobile', 'Plan', 'Expiry', 'Status'],
          rows: rows.map((m) => [m.memberCode, m.fullName, m.email, m.mobile, m.planName, m.expiryDate, m.status]),
        };
      }
    }
  }, [reportType, fromDate, toDate, query, members, attendance, payments, currency]);

  const handleExcel = () => {
    const objects = dataset.rows.map((r) => {
      const obj: Record<string, string | number> = {};
      dataset.columns.forEach((col, i) => {
        obj[col] = r[i] ?? '';
      });
      return obj;
    });
    exportToExcel(`cyfo_${reportType}_${todayISO()}`, reportType, objects);
    onToast('Excel report downloaded.');
  };

  const handlePdf = () => {
    exportToPdf(
      `cyfo_${reportType}_${todayISO()}`,
      dataset.title,
      `Generated ${todayISO()} · ${dataset.rows.length} rows`,
      dataset.columns,
      dataset.rows
    );
    onToast('PDF report downloaded.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Reports & Exports
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Download filtered operational data in PDF or Excel format.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExcel}
            disabled={dataset.rows.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={handlePdf}
            disabled={dataset.rows.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium disabled:opacity-50 whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Report Selector & Filters */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {REPORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setReportType(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                reportType === opt.id
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search records"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Preview Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">{dataset.title}</h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">{dataset.rows.length} rows</span>
        </div>
        {dataset.rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No data found for the selected report and date range.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500">
                <tr>
                  {dataset.columns.map((c) => (
                    <th key={c} className="text-left px-4 py-3 whitespace-nowrap">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {dataset.rows.slice(0, 50).map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-4 py-3 text-slate-700 dark:text-slate-200 whitespace-nowrap font-mono text-xs tabular-nums">
                        {String(cell)}
                      </td>
                    ))}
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
