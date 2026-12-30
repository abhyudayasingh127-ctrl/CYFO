import { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { QRCodeSVG } from 'qrcode.react';
import { Camera, CameraOff, Search, LogIn, LogOut, UserX, Pencil, Trash2, CheckCircle2 } from 'lucide-react';
import { Modal, ConfirmDialog } from '../components/Modal';
import type { AttendanceRecord, AttendanceStatus, Member, UserProfile, UserRole } from '../types/cyfo';
import {
  correctAttendanceRecord,
  deleteAttendanceRecord,
  markMemberAbsent,
  recordCheckIn,
  recordCheckOut,
} from '../lib/db';
import {
  addDaysISO,
  buildMemberQrPayload,
  formatDateShort,
  getStatusMeta,
  parseMemberQrPayload,
  todayISO,
} from '../lib/utils';

interface AttendanceViewProps {
  user: UserProfile;
  effectiveRole: UserRole;
  members: Member[];
  attendance: AttendanceRecord[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function AttendanceView({
  user,
  effectiveRole,
  members,
  attendance,
  onRefresh,
  onToast,
}: AttendanceViewProps) {
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [rangeMode, setRangeMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [search, setSearch] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [scannerActive, setScannerActive] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [scanFeedback, setScanFeedback] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [correcting, setCorrecting] = useState<{ member: Member; existing?: AttendanceRecord; date: string } | null>(null);
  const [deletingRec, setDeletingRec] = useState<AttendanceRecord | null>(null);
  const [corrStatus, setCorrStatus] = useState<AttendanceStatus>('present');
  const [corrIn, setCorrIn] = useState('06:30');
  const [corrOut, setCorrOut] = useState('');
  const [corrNote, setCorrNote] = useState('');
  const [corrSaving, setCorrSaving] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const isStaff = effectiveRole === 'admin' || effectiveRole === 'trainer';
  const isOwner = user.role === 'admin' && effectiveRole === 'admin';
  const monthPrefix = selectedDate.slice(0, 7);

  const todayRecordsByMember = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendance.filter((a) => a.date === selectedDate).forEach((a) => map.set(a.memberId, a));
    return map;
  }, [attendance, selectedDate]);

  const monthStats = useMemo(() => {
    const monthRecs = attendance.filter((a) => a.date.startsWith(monthPrefix));
    const present = monthRecs.filter((a) => a.status === 'present').length;
    const absent = monthRecs.filter((a) => a.status === 'absent').length;
    const total = present + absent;
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    const todayPresent = attendance.filter((a) => a.date === selectedDate && a.status === 'present').length;
    return { present, absent, pct, todayPresent };
  }, [attendance, monthPrefix, selectedDate]);

  const weekStart = addDaysISO(selectedDate, -6);

  const rangeRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attendance
      .filter((a) => {
        if (rangeMode === 'weekly') return a.date >= weekStart && a.date <= selectedDate;
        if (rangeMode === 'monthly') return a.date.startsWith(monthPrefix);
        return a.date === selectedDate;
      })
      .filter((a) => {
        if (!q) return true;
        return a.memberName.toLowerCase().includes(q) || a.memberCode.toLowerCase().includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendance, rangeMode, weekStart, selectedDate, monthPrefix, search]);

  const rangeSummary = useMemo(() => {
    const present = rangeRecords.filter((r) => r.status === 'present').length;
    const absent = rangeRecords.filter((r) => r.status === 'absent').length;
    const uniqueMembers = new Set(rangeRecords.filter((r) => r.status === 'present').map((r) => r.memberId)).size;
    return { present, absent, uniqueMembers };
  }, [rangeRecords]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.memberCode.toLowerCase().includes(q) ||
        m.qrToken.toLowerCase().includes(q)
      );
    });
  }, [members, search]);

  const processQrPayload = async (raw: string) => {
    const parsed = parseMemberQrPayload(raw);
    const trimmed = raw.trim();
    const matched = parsed
      ? members.find((m) => m.id === parsed.memberId && m.qrToken === parsed.qrToken)
      : members.find(
          (m) =>
            m.memberCode.toLowerCase() === trimmed.toLowerCase() ||
            m.qrToken.toLowerCase() === trimmed.toLowerCase()
        );

    if (!matched) {
      setScanFeedback({ tone: 'err', text: 'QR code not recognized. Verify the member pass and retry.' });
      return;
    }

    const res = await recordCheckIn(user, matched, 'qr', selectedDate);
    if (res.status === 'expired') {
      setScanFeedback({ tone: 'err', text: `${matched.fullName} (${matched.memberCode}) membership expired on ${formatDateShort(matched.expiryDate)}. Renewal required.` });
    } else if (res.status === 'blocked') {
      setScanFeedback({ tone: 'err', text: `${matched.fullName} is blocked by the gym owner.` });
    } else if (res.status === 'inactive') {
      setScanFeedback({ tone: 'err', text: `${matched.fullName} is currently deactivated.` });
    } else if (res.status === 'forbidden') {
      setScanFeedback({ tone: 'err', text: 'You can only mark your own attendance.' });
    } else if (res.status === 'duplicate') {
      setScanFeedback({ tone: 'warn', text: `${matched.fullName} is already checked in today at ${res.record?.checkInTime}.` });
    } else {
      setScanFeedback({ tone: 'ok', text: `Checked in ${matched.fullName} (${matched.memberCode}) · Plan valid through ${formatDateShort(matched.expiryDate)}.` });
      await onRefresh();
    }
  };

  useEffect(() => {
    return () => {
      if (scannerRef.current?.isScanning) {
        void scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const toggleScanner = async () => {
    if (scannerActive && scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
      setScannerActive(false);
      return;
    }
    try {
      setScannerActive(true);
      setScanFeedback(null);
      setTimeout(async () => {
        try {
          const qr = new Html5Qrcode('cyfo-qr-reader');
          scannerRef.current = qr;
          await qr.start(
            { facingMode: 'environment' },
            { fps: 8, qrbox: { width: 220, height: 220 } },
            (decoded) => {
              void qr.stop().catch(() => {});
              setScannerActive(false);
              void processQrPayload(decoded);
            },
            () => {}
          );
        } catch {
          setScannerActive(false);
          setScanFeedback({
            tone: 'warn',
            text: 'Camera unavailable in this browser. Paste the QR payload or member code below to verify.',
          });
        }
      }, 100);
    } catch {
      setScannerActive(false);
    }
  };

  const handleManualCheckIn = async (m: Member) => {
    setBusyId(m.id);
    try {
      const res = await recordCheckIn(
        user,
        m,
        effectiveRole === 'trainer' ? 'trainer' : 'admin',
        selectedDate
      );
      if (res.status === 'expired') {
        onToast(`${m.fullName}'s membership is expired.`, 'error');
      } else if (res.status === 'blocked') {
        onToast(`${m.fullName} is blocked.`, 'error');
      } else if (res.status === 'inactive') {
        onToast(`${m.fullName} is inactive.`, 'error');
      } else if (res.status === 'duplicate') {
        onToast(`${m.fullName} is already checked in on ${selectedDate}.`, 'error');
      } else if (res.status === 'checked_in') {
        await onRefresh();
        onToast(`${m.fullName} checked in.`);
      }
    } catch {
      onToast('Could not record check-in.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSelfCheckIn = async (m: Member) => {
    setBusyId(m.id);
    try {
      const res = await recordCheckIn(user, m, 'self', todayISO());
      if (res.status === 'expired') {
        onToast(`Your membership expired on ${formatDateShort(m.expiryDate)}. Contact the desk to renew.`, 'error');
      } else if (res.status === 'blocked') {
        onToast('Your account is blocked by the gym owner.', 'error');
      } else if (res.status === 'inactive') {
        onToast('Your account is currently inactive.', 'error');
      } else if (res.status === 'forbidden') {
        onToast('You can only mark your own attendance.', 'error');
      } else if (res.status === 'duplicate') {
        onToast(`Attendance already marked today at ${res.record?.checkInTime}.`, 'error');
      } else {
        await onRefresh();
        onToast(`Attendance marked at ${res.record?.checkInTime}!`);
      }
    } catch {
      onToast('Could not mark attendance.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openCorrection = (m: Member, existing?: AttendanceRecord, date = selectedDate) => {
    setCorrecting({ member: m, existing, date });
    setCorrStatus(existing?.status ?? 'present');
    setCorrIn(existing?.checkInTime || '06:30');
    setCorrOut(existing?.checkOutTime || '');
    setCorrNote(existing?.correctedNote || '');
  };

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correcting) return;
    setCorrSaving(true);
    try {
      await correctAttendanceRecord(user, correcting.member, correcting.date, {
        status: corrStatus,
        checkInTime: corrIn,
        checkOutTime: corrOut,
        note: corrNote,
      });
      setCorrecting(null);
      await onRefresh();
      onToast(`Attendance corrected for ${correcting.member.fullName}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not correct attendance.', 'error');
    } finally {
      setCorrSaving(false);
    }
  };

  const handleDeleteAttendance = async () => {
    if (!deletingRec) return;
    try {
      await deleteAttendanceRecord(user, deletingRec);
      setDeletingRec(null);
      await onRefresh();
      onToast(`Deleted attendance entry for ${deletingRec.memberName} (${deletingRec.date}).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not delete attendance entry.', 'error');
    }
  };

  const handleCheckOut = async (rec: AttendanceRecord) => {
    setBusyId(rec.memberId);
    try {
      await recordCheckOut(user, rec);
      await onRefresh();
      onToast(`${rec.memberName} checked out.`);
    } catch {
      onToast('Could not record check-out.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAbsent = async (m: Member) => {
    setBusyId(m.id);
    try {
      await markMemberAbsent(user, m, selectedDate);
      await onRefresh();
      onToast(`${m.fullName} marked absent.`);
    } catch {
      onToast('Could not mark absent.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  // Member self-view (strictly read-only history + one-entry-per-day self check-in/out)
  if (!isStaff) {
    const myMember = members[0];
    const today = todayISO();
    const myAttendance = attendance.slice().sort((a, b) => b.date.localeCompare(a.date));
    const myTodayRec = myAttendance.find((a) => a.date === today);
    const cannotCheckIn =
      !myMember ||
      Boolean(myMember.blocked) ||
      myMember.status === 'inactive' ||
      myMember.status === 'expired';
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            My Attendance & QR Pass
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Mark your daily attendance once per day or show your QR pass at the desk. Records cannot be edited after saving.
          </p>
        </div>

        {myMember && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="p-3 bg-white rounded-xl border border-slate-200 shrink-0">
                <QRCodeSVG value={buildMemberQrPayload(myMember.id, myMember.qrToken)} size={132} />
              </div>
              <div className="text-center sm:text-left space-y-1.5">
                <p className="font-display text-lg font-bold text-slate-900 dark:text-white">{myMember.fullName}</p>
                <p className="font-mono text-xs text-slate-500">{myMember.memberCode} · {myMember.qrToken}</p>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {myMember.planName} · Valid through {formatDateShort(myMember.expiryDate)}
                </p>
                <p className={`text-xs font-semibold ${getStatusMeta(myMember.blocked ? 'blocked' : myMember.status).colorClass}`}>
                  {getStatusMeta(myMember.blocked ? 'blocked' : myMember.status).label}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center md:items-end gap-2 shrink-0">
              <p className="text-xs font-mono text-slate-500">Today: {formatDateShort(today)}</p>
              {!myTodayRec && (
                <button
                  type="button"
                  disabled={busyId === myMember.id || cannotCheckIn}
                  onClick={() => void handleSelfCheckIn(myMember)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white text-sm font-semibold whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {busyId === myMember.id ? 'Marking...' : 'Mark My Attendance'}
                </button>
              )}
              {myTodayRec && myTodayRec.status === 'present' && !myTodayRec.checkOutTime && (
                <div className="flex flex-col items-center md:items-end gap-2">
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    Checked in at {myTodayRec.checkInTime}
                  </p>
                  <button
                    type="button"
                    disabled={busyId === myMember.id}
                    onClick={() => void handleCheckOut(myTodayRec)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-cyan-500/40 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10 text-xs font-semibold"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Check Out
                  </button>
                </div>
              )}
              {myTodayRec && myTodayRec.status === 'present' && myTodayRec.checkOutTime && (
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  Completed · {myTodayRec.checkInTime} → {myTodayRec.checkOutTime}
                </p>
              )}
              {myTodayRec && myTodayRec.status === 'absent' && (
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Marked absent today
                </p>
              )}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Attendance history
            </h2>
          </div>
          {myAttendance.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">No check-ins recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500">
                  <tr>
                    <th className="text-left px-5 py-3">Date</th>
                    <th className="text-left px-4 py-3">Check-in</th>
                    <th className="text-left px-4 py-3">Check-out</th>
                    <th className="text-left px-4 py-3">Method</th>
                    <th className="text-right px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {myAttendance.map((a) => (
                    <tr key={a.id}>
                      <td className="px-5 py-3 font-mono tabular-nums">{a.date}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{a.checkInTime || '—'}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{a.checkOutTime || '—'}</td>
                      <td className="px-4 py-3 uppercase text-xs text-slate-500">{a.method}</td>
                      <td className={`px-5 py-3 text-right text-xs font-semibold ${getStatusMeta(a.status).colorClass}`}>
                        {getStatusMeta(a.status).label}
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Attendance & QR Check-In
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            {monthStats.todayPresent} present on {formatDateShort(selectedDate)} · {monthStats.pct}% monthly rate
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(['daily', 'weekly', 'monthly'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setRangeMode(mode)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                  rangeMode === mode
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-sm font-mono text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={() => void toggleScanner()}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              scannerActive
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-blue-600 hover:bg-blue-500 text-white'
            }`}
          >
            {scannerActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            {scannerActive ? 'Stop scanner' : 'Scan QR'}
          </button>
        </div>
      </div>

      {/* QR Scanner & Verification Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            placeholder="Scan or paste QR code (e.g. CYFO:mem_1001:AARAV1001X or CYFO-1001)"
            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={() => {
              if (!qrInput.trim()) return;
              void processQrPayload(qrInput);
              setQrInput('');
            }}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-cyan-600 hover:bg-slate-800 dark:hover:bg-cyan-500 text-white text-sm font-medium whitespace-nowrap"
          >
            Verify & Check-In
          </button>
        </div>

        {scannerActive && (
          <div className="max-w-sm mx-auto rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
            <div id="cyfo-qr-reader" className="w-full" />
          </div>
        )}

        {scanFeedback && (
          <div
            className={`rounded-lg px-4 py-3 text-sm border ${
              scanFeedback.tone === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : scanFeedback.tone === 'warn'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
            }`}
          >
            {scanFeedback.text}
          </div>
        )}
      </div>

      {/* Member Daily Roster */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search member ID or name"
          className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-sm text-slate-900 dark:text-white"
        />
      </div>

      {rangeMode === 'daily' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
          {filteredMembers.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">No members available for attendance.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="text-left px-5 py-3">Member</th>
                    <th className="text-left px-4 py-3">Membership</th>
                    <th className="text-left px-4 py-3">Times</th>
                    <th className="text-left px-4 py-3">Status</th>
                    <th className="text-right px-5 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredMembers.map((m) => {
                    const rec = todayRecordsByMember.get(m.id);
                    const memSt = getStatusMeta(m.blocked ? 'blocked' : m.status);
                    const busy = busyId === m.id;
                    return (
                      <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900 dark:text-white">{m.fullName}</p>
                          <p className="text-xs font-mono text-slate-500">{m.memberCode}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs text-slate-700 dark:text-slate-300">{m.planName}</p>
                          <p className={`text-xs font-medium ${memSt.colorClass}`}>{memSt.label}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {rec ? `${rec.checkInTime || '—'} → ${rec.checkOutTime || 'In'}` : '—'}
                        </td>
                        <td className="px-4 py-3">
                          {rec ? (
                            <div className="space-y-0.5">
                              <span className={`text-xs font-semibold ${getStatusMeta(rec.status).colorClass}`}>
                                {getStatusMeta(rec.status).label} · {rec.method.toUpperCase()}
                              </span>
                              {rec.corrected && (
                                <p className="text-[11px] text-amber-600 dark:text-amber-400" title={rec.correctedNote || 'Corrected by owner'}>
                                  Corrected{rec.correctedNote ? `: ${rec.correctedNote}` : ''}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Not marked</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {!rec && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy || Boolean(m.blocked) || m.status === 'expired' || m.status === 'inactive'}
                                  onClick={() => void handleManualCheckIn(m)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-medium whitespace-nowrap"
                                >
                                  <LogIn className="w-3.5 h-3.5" />
                                  Check in
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleAbsent(m)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                                >
                                  <UserX className="w-3.5 h-3.5" />
                                  Absent
                                </button>
                              </>
                            )}
                            {rec && rec.status === 'present' && !rec.checkOutTime && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleCheckOut(rec)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-500/40 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10 text-xs font-medium whitespace-nowrap"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                Check out
                              </button>
                            )}
                            {rec && rec.status === 'present' && rec.checkOutTime && (
                              <span className="text-xs text-slate-400">Complete</span>
                            )}
                            {isOwner && (
                              <button
                                type="button"
                                onClick={() => openCorrection(m, rec, selectedDate)}
                                title="Owner: correct attendance record"
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {isOwner && rec && (
                              <button
                                type="button"
                                onClick={() => setDeletingRec(rec)}
                                title="Owner: delete attendance entry"
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <p className="text-xs text-slate-500">
                {rangeMode === 'weekly' ? `Present (${formatDateShort(weekStart)} – ${formatDateShort(selectedDate)})` : `Present (${monthPrefix})`}
              </p>
              <p className="font-display text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {rangeSummary.present}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <p className="text-xs text-slate-500">Unique members</p>
              <p className="font-display text-2xl font-bold tabular-nums text-cyan-600 dark:text-cyan-400 mt-1">
                {rangeSummary.uniqueMembers}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <p className="text-xs text-slate-500">Absent entries</p>
              <p className="font-display text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
                {rangeSummary.absent}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
            {rangeRecords.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-500">
                No attendance entries found for this {rangeMode === 'weekly' ? 'week' : 'month'}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <tr>
                      <th className="text-left px-5 py-3">Date</th>
                      <th className="text-left px-4 py-3">Member</th>
                      <th className="text-left px-4 py-3">Time</th>
                      <th className="text-left px-4 py-3">Status</th>
                      <th className="text-right px-5 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {rangeRecords.map((rec) => {
                      const mem = members.find((m) => m.id === rec.memberId);
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="px-5 py-3 font-mono text-xs tabular-nums">{formatDateShort(rec.date)}</td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900 dark:text-white">{rec.memberName}</p>
                            <p className="text-xs font-mono text-slate-500">{rec.memberCode}</p>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs tabular-nums">
                            {rec.checkInTime || '—'}{rec.checkOutTime ? ` → ${rec.checkOutTime}` : ''}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`text-xs font-semibold ${getStatusMeta(rec.status).colorClass}`}>
                              {getStatusMeta(rec.status).label} · {rec.method.toUpperCase()}
                            </span>
                            {rec.corrected && (
                              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                                Corrected{rec.correctedNote ? `: ${rec.correctedNote}` : ''}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right">
                            {isOwner && (
                              <div className="inline-flex items-center gap-1.5">
                                {mem && (
                                  <button
                                    type="button"
                                    onClick={() => openCorrection(mem, rec, rec.date)}
                                    title="Owner: edit attendance entry"
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setDeletingRec(rec)}
                                  title="Owner: delete attendance entry"
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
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
      )}

      {/* Owner Attendance Correction Modal */}
      <Modal
        open={Boolean(correcting)}
        onClose={() => setCorrecting(null)}
        title={correcting ? `Correct attendance · ${correcting.member.memberCode}` : 'Correct attendance'}
        subtitle={correcting ? `${correcting.member.fullName} · ${formatDateShort(correcting.date)}` : undefined}
        maxWidthClass="max-w-md"
      >
        {correcting && (
          <form onSubmit={handleSaveCorrection} className="space-y-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Status
              <select
                value={corrStatus}
                onChange={(e) => setCorrStatus(e.target.value as AttendanceStatus)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="present">Present</option>
                <option value="absent">Absent</option>
              </select>
            </label>
            {corrStatus === 'present' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Check-in time
                  <input
                    required
                    type="time"
                    value={corrIn}
                    onChange={(e) => setCorrIn(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Check-out time
                  <input
                    type="time"
                    value={corrOut}
                    onChange={(e) => setCorrOut(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </label>
              </div>
            )}
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Correction reason / note
              <input
                value={corrNote}
                onChange={(e) => setCorrNote(e.target.value)}
                placeholder="e.g. Forgot phone at home"
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCorrecting(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={corrSaving}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium"
              >
                {corrSaving ? 'Saving...' : 'Save correction'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingRec)}
        title="Delete attendance entry"
        message={`Delete attendance for ${deletingRec?.memberName} (${deletingRec?.memberCode}) on ${deletingRec?.date}? This action cannot be undone.`}
        confirmLabel="Delete entry"
        onConfirm={() => void handleDeleteAttendance()}
        onCancel={() => setDeletingRec(null)}
      />
    </div>
  );
}
