import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  ShieldAlert,
  KeyRound,
  Ban,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Avatar } from '../components/Avatar';
import { Modal, ConfirmDialog } from '../components/Modal';
import type {
  AttendanceRecord,
  Member,
  MemberMedical,
  MembershipPlan,
  Trainer,
  UserProfile,
} from '../types/cyfo';
import {
  addDaysISO,
  buildMemberQrPayload,
  formatDateShort,
  getStatusMeta,
  makeMemberCode,
  todayISO,
} from '../lib/utils';
import { generateTemporaryPassword } from '../lib/crypto';
import {
  deleteMember,
  fetchMemberMedical,
  resetMemberPassword,
  saveMember,
  setMemberBlocked,
} from '../lib/db';

interface MembersViewProps {
  user: UserProfile;
  isAdmin: boolean;
  members: Member[];
  plans: MembershipPlan[];
  trainers: Trainer[];
  attendance: AttendanceRecord[];
  warningDays: number;
  globalQuery: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function MembersView({
  user,
  isAdmin,
  members,
  plans,
  trainers,
  attendance,
  warningDays,
  globalQuery,
  onRefresh,
  onToast,
}: MembersViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'blocked' | Member['status']>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [viewing, setViewing] = useState<Member | null>(null);
  const [viewingMedical, setViewingMedical] = useState<MemberMedical | null>(null);
  const [deleting, setDeleting] = useState<Member | null>(null);
  const [resetting, setResetting] = useState<Member | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [resetSaving, setResetSaving] = useState(false);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [memberCodeInput, setMemberCodeInput] = useState('');
  const [memberPasswordInput, setMemberPasswordInput] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [dob, setDob] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [joiningDate, setJoiningDate] = useState(todayISO());
  const [startDate, setStartDate] = useState(todayISO());
  const [planId, setPlanId] = useState('');
  const [trainerId, setTrainerId] = useState('');
  const [fitnessGoals, setFitnessGoals] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [userUid, setUserUid] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');
  const [allergies, setAllergies] = useState('');

  const effectiveQuery = (search || globalQuery).trim().toLowerCase();

  const filtered = useMemo(() => {
    return members.filter((m) => {
      if (statusFilter === 'blocked') {
        if (!m.blocked) return false;
      } else if (statusFilter !== 'all' && m.status !== statusFilter) {
        return false;
      }
      if (!effectiveQuery) return true;
      return (
        m.fullName.toLowerCase().includes(effectiveQuery) ||
        m.memberCode.toLowerCase().includes(effectiveQuery) ||
        m.email.toLowerCase().includes(effectiveQuery) ||
        m.mobile.includes(effectiveQuery)
      );
    });
  }, [members, statusFilter, effectiveQuery]);

  const selectedPlan = plans.find((p) => p.id === planId) ?? plans[0];
  const calculatedExpiry = selectedPlan ? addDaysISO(startDate || todayISO(), selectedPlan.durationDays) : '';

  const openAdd = () => {
    setEditing(null);
    setMemberCodeInput(makeMemberCode(members.length));
    setMemberPasswordInput(generateTemporaryPassword(8));
    setFullName('');
    setEmail('');
    setMobile('');
    setDob('');
    setAddress('');
    setEmergencyContact('');
    setJoiningDate(todayISO());
    setStartDate(todayISO());
    setPlanId(plans[0]?.id ?? '');
    setTrainerId('');
    setFitnessGoals('');
    setPhotoUrl('');
    setUserUid('');
    setMedicalNotes('');
    setAllergies('');
    setFormOpen(true);
  };

  const openEdit = async (m: Member) => {
    setEditing(m);
    setMemberCodeInput(m.memberCode);
    setMemberPasswordInput('');
    setFullName(m.fullName);
    setEmail(m.email);
    setMobile(m.mobile);
    setDob(m.dob ?? '');
    setAddress(m.address ?? '');
    setEmergencyContact(m.emergencyContact ?? '');
    setJoiningDate(m.joiningDate);
    setStartDate(m.startDate);
    setPlanId(m.planId);
    setTrainerId(m.trainerId ?? '');
    setFitnessGoals(m.fitnessGoals ?? '');
    setPhotoUrl(m.photoUrl ?? '');
    setUserUid(m.userUid ?? '');
    setMedicalNotes('');
    setAllergies('');
    setFormOpen(true);
    try {
      const med = await fetchMemberMedical(m.id);
      if (med) {
        setMedicalNotes(med.medicalNotes);
        setAllergies(med.allergies);
      }
    } catch {
      // restricted
    }
  };

  const openProfile = async (m: Member) => {
    setViewing(m);
    setViewingMedical(null);
    try {
      const med = await fetchMemberMedical(m.id);
      setViewingMedical(med);
    } catch {
      setViewingMedical(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) {
      onToast('Create at least one membership plan before adding members.', 'error');
      return;
    }
    setSaving(true);
    try {
      const trainer = trainers.find((t) => t.id === trainerId);
      const saved = await saveMember(
        user,
        {
          existing: editing ?? undefined,
          memberCode: memberCodeInput,
          password: memberPasswordInput || undefined,
          fullName,
          email,
          mobile,
          dob,
          address,
          emergencyContact,
          joiningDate,
          startDate,
          plan: selectedPlan,
          trainer,
          fitnessGoals,
          photoUrl,
          userUid,
          medicalNotes,
          allergies,
        },
        members.length,
        warningDays
      );
      setFormOpen(false);
      await onRefresh();
      onToast(
        editing
          ? `Member ${saved.memberCode} updated.`
          : `Member ${saved.memberCode} registered with login credentials.`
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Could not save member record. Check required fields.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteMember(user, deleting);
      setDeleting(null);
      await onRefresh();
      onToast('Member removed.');
    } catch {
      onToast('Failed to delete member.', 'error');
    }
  };

  const handleToggleBlocked = async (m: Member) => {
    const nextBlocked = !m.blocked;
    try {
      await setMemberBlocked(user, m, nextBlocked);
      await onRefresh();
      onToast(nextBlocked ? `${m.memberCode} blocked from logging in.` : `${m.memberCode} activated.`);
    } catch {
      onToast('Could not update member status.', 'error');
    }
  };

  const openResetPassword = (m: Member) => {
    setResetting(m);
    setResetPasswordValue(generateTemporaryPassword(8));
    setCopiedCreds(false);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetting) return;
    setResetSaving(true);
    try {
      await resetMemberPassword(user, resetting, resetPasswordValue);
      await onRefresh();
      onToast(`Password updated for ${resetting.memberCode}.`);
      setResetting(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not reset password.', 'error');
    } finally {
      setResetSaving(false);
    }
  };

  const handleCopyCredentials = async (code: string, pass: string) => {
    try {
      await navigator.clipboard.writeText(`CYFO Login\nMember ID: ${code}\nPassword: ${pass}`);
      setCopiedCreds(true);
      onToast('Member ID & password copied.');
      setTimeout(() => setCopiedCreds(false), 2000);
    } catch {
      onToast('Copy failed. Please select and copy manually.', 'error');
    }
  };

  const viewingAttendance = viewing
    ? attendance.filter((a) => a.memberId === viewing.id).slice(0, 10)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Members
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {members.length} total registered · {filtered.length} shown
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add member
          </button>
        )}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, ID, email or phone"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {([
            ['all', 'All'],
            ['active', 'Active'],
            ['expiring_soon', 'Expiring'],
            ['expired', 'Expired'],
            ['blocked', 'Blocked'],
            ['inactive', 'Inactive'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                statusFilter === key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-white">No members match your filter</p>
            <p className="text-xs text-slate-500 mt-1">Register a new member or clear your search criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-left px-5 py-3">Member</th>
                  <th className="text-left px-4 py-3">Plan & Expiry</th>
                  <th className="text-left px-4 py-3">Trainer</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filtered.map((m) => {
                  const st = getStatusMeta(m.blocked ? 'blocked' : m.status);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={m.fullName} src={m.photoUrl} size="sm" />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white truncate">{m.fullName}</p>
                            <p className="text-xs text-slate-500 font-mono truncate">
                              {m.memberCode} · {m.mobile}
                            </p>
                            <p className={`text-[11px] font-mono ${m.hasPassword ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                              {m.hasPassword ? 'Login ready' : 'No password set'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800 dark:text-slate-200">{m.planName}</p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">{formatDateShort(m.expiryDate)}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {m.trainerName || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-semibold ${st.colorClass}`}>{st.label}</span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void openProfile(m)}
                            title="View profile & QR pass"
                            className="p-2 rounded-lg text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => void openEdit(m)}
                                title="Edit member"
                                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openResetPassword(m)}
                                title="Set / Reset password"
                                className="p-2 rounded-lg text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                <KeyRound className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleBlocked(m)}
                                title={m.blocked ? 'Activate account' : 'Block account'}
                                className={`p-2 rounded-lg transition-colors ${
                                  m.blocked
                                    ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
                                    : 'text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                {m.blocked ? <CheckCircle2 className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleting(m)}
                                title="Delete member"
                                className="p-2 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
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

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.memberCode}` : 'Register new member'}
        subtitle={calculatedExpiry ? `Auto-calculated expiry: ${formatDateShort(calculatedExpiry)}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Unique Member ID *
              <input
                required
                value={memberCodeInput}
                onChange={(e) => setMemberCodeInput(e.target.value.toUpperCase())}
                placeholder="CYFO-1005"
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono uppercase text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {editing ? 'New Password (leave blank to keep)' : 'Login Password *'}
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  required={!editing}
                  minLength={4}
                  value={memberPasswordInput}
                  onChange={(e) => setMemberPasswordInput(e.target.value)}
                  placeholder={editing ? 'Unchanged' : 'Min 4 characters'}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setMemberPasswordInput(generateTemporaryPassword(8))}
                  title="Generate random password"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Full name *
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Mobile number *
              <input
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Email address *
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Date of birth
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Joining date *
              <input
                required
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Membership start date *
              <input
                required
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Membership plan *
              <select
                required
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.durationDays}d)
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Assigned trainer
              <select
                value={trainerId}
                onChange={(e) => setTrainerId(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="">Unassigned</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName} · {t.specialization}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
              Address
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Emergency contact
              <input
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Name · Phone"
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Profile photo URL
              <input
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
              Fitness goals
              <input
                value={fitnessGoals}
                onChange={(e) => setFitnessGoals(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
              Medical notes (restricted access)
              <textarea
                rows={2}
                value={medicalNotes}
                onChange={(e) => setMedicalNotes(e.target.value)}
                placeholder="Stored separately; visible only to Admin & assigned Trainer."
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Allergies
              <input
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Linked Account UID (optional)
              <input
                value={userUid}
                onChange={(e) => setUserUid(e.target.value)}
                placeholder="For member portal sign-in"
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
              />
            </label>
          </div>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium"
            >
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Register member'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Member Full Profile + QR Pass */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.fullName || 'Member Profile'}
        subtitle={viewing ? `${viewing.memberCode} · ${viewing.planName}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        {viewing && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
              <div className="p-3 rounded-xl bg-white border border-slate-200 shrink-0">
                <QRCodeSVG value={buildMemberQrPayload(viewing.id, viewing.qrToken)} size={120} />
              </div>
              <div className="space-y-1.5 text-sm flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <Avatar name={viewing.fullName} src={viewing.photoUrl} size="sm" />
                  <span className={`text-xs font-semibold ${getStatusMeta(viewing.status).colorClass}`}>
                    {getStatusMeta(viewing.status).label}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{viewing.email}</p>
                <p className="text-slate-600 dark:text-slate-300 font-mono">{viewing.mobile}</p>
                <p className="text-xs text-slate-500">
                  Start {formatDateShort(viewing.startDate)} · Expiry {formatDateShort(viewing.expiryDate)}
                </p>
                <p className="text-xs text-slate-500">
                  Trainer: {viewing.trainerName || 'Unassigned'} · QR Token:{' '}
                  <span className="font-mono">{viewing.qrToken}</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-4 border-t border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 mb-1">Address</p>
                <p className="text-slate-800 dark:text-slate-200">{viewing.address || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Emergency contact</p>
                <p className="text-slate-800 dark:text-slate-200">{viewing.emergencyContact || '—'}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-slate-500 mb-1">Fitness goals</p>
                <p className="text-slate-800 dark:text-slate-200">{viewing.fitnessGoals || '—'}</p>
              </div>
            </div>

            {viewingMedical && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400 mb-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Restricted medical notes
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">{viewingMedical.medicalNotes || 'None'}</p>
                <p className="text-xs text-slate-500 mt-1">Allergies: {viewingMedical.allergies || 'None'}</p>
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500 mb-2">Recent attendance</p>
              {viewingAttendance.length === 0 ? (
                <p className="text-xs text-slate-500">No attendance logged yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {viewingAttendance.map((a) => (
                    <div key={a.id} className="flex items-center justify-between py-2">
                      <span className="font-mono text-slate-700 dark:text-slate-300">{a.date}</span>
                      <span className="font-mono text-slate-500">
                        {a.checkInTime || '—'} → {a.checkOutTime || 'Active'}
                      </span>
                      <span className={getStatusMeta(a.status).colorClass}>{a.method.toUpperCase()} · {a.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Reset Member Password Modal */}
      <Modal
        open={Boolean(resetting)}
        onClose={() => setResetting(null)}
        title={resetting ? `Reset password · ${resetting.memberCode}` : 'Reset password'}
        subtitle={resetting ? `Set a new login password for ${resetting.fullName}` : undefined}
        maxWidthClass="max-w-md"
      >
        {resetting && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 text-xs space-y-1">
              <p className="text-slate-500">Member ID (for login)</p>
              <p className="font-mono font-semibold text-slate-900 dark:text-white">{resetting.memberCode}</p>
            </div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              New password *
              <div className="mt-1 flex items-center gap-2">
                <input
                  required
                  minLength={4}
                  value={resetPasswordValue}
                  onChange={(e) => setResetPasswordValue(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setResetPasswordValue(generateTemporaryPassword(8))}
                  title="Generate password"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </label>
            <button
              type="button"
              onClick={() => void handleCopyCredentials(resetting.memberCode, resetPasswordValue)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {copiedCreds ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCreds ? 'Copied ID & Password' : 'Copy Member ID & Password'}
            </button>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setResetting(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetSaving}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium"
              >
                {resetSaving ? 'Updating...' : 'Update password'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete member"
        message={`Permanently remove ${deleting?.fullName} (${deleting?.memberCode}) from CYFO? This action cannot be undone.`}
        confirmLabel="Delete member"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
