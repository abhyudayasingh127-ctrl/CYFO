import { useRef, useState } from 'react';
import { Download, Save, Upload, KeyRound } from 'lucide-react';
import type {
  AuditLog,
  GymSettings,
  Member,
  MembershipPlan,
  Payment,
  Trainer,
  UserProfile,
} from '../types/cyfo';
import { changeLocalOwnerPassword, saveGymSettings, updateOwnUserProfile } from '../lib/db';
import {
  exportLocalBackupPayload,
  importLocalBackupPayload,
  localTodayBackupName,
} from '../lib/localStore';
import { todayISO } from '../lib/utils';

interface SettingsViewProps {
  user: UserProfile;
  isAdmin: boolean;
  isLocalMode: boolean;
  settings: GymSettings | null;
  auditLogs: AuditLog[];
  backupData: {
    members: Member[];
    trainers: Trainer[];
    plans: MembershipPlan[];
    payments: Payment[];
  };
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function SettingsView({
  user,
  isAdmin,
  isLocalMode,
  settings,
  auditLogs,
  backupData,
  onRefresh,
  onToast,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(user.displayName);
  const [gymName, setGymName] = useState(settings?.gymName ?? 'CYFO Performance Club');
  const [tagline, setTagline] = useState(settings?.tagline ?? 'Train Smart. Track Progress. Stay Strong.');
  const [phone, setPhone] = useState(settings?.phone ?? '');
  const [email, setEmail] = useState(settings?.email ?? '');
  const [address, setAddress] = useState(settings?.address ?? '');
  const [currency, setCurrency] = useState(settings?.currency ?? 'INR');
  const [expiryWarningDays, setExpiryWarningDays] = useState(settings?.expiryWarningDays ?? 7);
  const [whatsappEnabled, setWhatsappEnabled] = useState(settings?.whatsappEnabled ?? true);
  const [whatsappNumber, setWhatsappNumber] = useState(settings?.whatsappNumber ?? '');
  const [currentOwnerPass, setCurrentOwnerPass] = useState('');
  const [newOwnerPass, setNewOwnerPass] = useState('');
  const [saving, setSaving] = useState(false);

  const isMemberReadOnly = user.role === 'member';

  const handleSaveOwnerPass = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await changeLocalOwnerPassword(user, currentOwnerPass, newOwnerPass);
      setCurrentOwnerPass('');
      setNewOwnerPass('');
      await onRefresh();
      onToast('Owner password updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update owner password.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateOwnUserProfile(user.uid, displayName);
      await onRefresh();
      onToast('Profile updated.');
    } catch {
      onToast('Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGym = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveGymSettings(user, {
        gymName,
        tagline,
        phone,
        email,
        address,
        currency,
        expiryWarningDays,
        whatsappEnabled,
        whatsappNumber,
      });
      await onRefresh();
      onToast('Gym settings saved.');
    } catch {
      onToast('Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBackup = () => {
    const content = isLocalMode
      ? exportLocalBackupPayload()
      : JSON.stringify({ exportedAt: new Date().toISOString(), ...backupData }, null, 2);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = isLocalMode ? localTodayBackupName() : `cyfo_backup_${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Database backup JSON downloaded.');
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = importLocalBackupPayload(text);
      if (!res.ok) {
        onToast(res.error ?? 'Invalid backup file.', 'error');
        return;
      }
      await onRefresh();
      onToast('Backup restored successfully.');
    } catch {
      onToast('Could not read backup file.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Settings & Activity Logs
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isLocalMode
              ? 'Stored directly in this browser. Download a backup anytime to move or protect your records.'
              : 'Profile preferences, branding, WhatsApp reminders, and security audit trail.'}
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            {isLocalMode && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleRestore(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  Restore backup
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleBackup}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Download backup
            </button>
          </div>
        )}
      </div>

      {/* Personal profile (read-only for members) */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-4 max-w-2xl"
      >
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Account profile</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Display name
            <input
              required
              readOnly={isMemberReadOnly}
              disabled={isMemberReadOnly}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-70 text-sm text-slate-900 dark:text-white"
            />
          </label>
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Account email
            <p className="mt-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-sm text-slate-500 truncate">
              {user.email}
            </p>
          </div>
        </div>
        <p className="text-xs font-mono text-slate-500">
          Role: {user.role} · UID: {user.uid}
          {isMemberReadOnly ? ' · Managed by gym owner (read-only)' : ''}
        </p>
        {!isMemberReadOnly && (
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium">
            <Save className="w-4 h-4" />
            Save profile
          </button>
        )}
      </form>

      {/* Owner Password Change (Local Mode) */}
      {isAdmin && isLocalMode && (
        <form
          onSubmit={handleSaveOwnerPass}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-4 max-w-2xl"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-cyan-500" />
            Owner login password
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Current password
              <input
                required
                type="password"
                value={currentOwnerPass}
                onChange={(e) => setCurrentOwnerPass(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              New password
              <input
                required
                minLength={4}
                type="password"
                value={newOwnerPass}
                onChange={(e) => setNewOwnerPass(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
          </div>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-cyan-600 hover:bg-slate-800 dark:hover:bg-cyan-500 text-white text-sm font-medium">
            <KeyRound className="w-4 h-4" />
            Update owner password
          </button>
        </form>
      )}

      {/* Gym Settings (Admin only) */}
      {isAdmin && (
        <form
          onSubmit={handleSaveGym}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-4 max-w-3xl"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Gym branding & preferences
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Gym name
              <input required value={gymName} onChange={(e) => setGymName(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Currency
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
              Tagline
              <input value={tagline} onChange={(e) => setTagline(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Phone
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Contact email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
              Address
              <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Expiry warning window (days)
              <input type="number" min="1" max="90" value={expiryWarningDays} onChange={(e) => setExpiryWarningDays(Number(e.target.value))} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              WhatsApp Business number
              <input value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="e.g. 919876543210" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white" />
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={whatsappEnabled} onChange={(e) => setWhatsappEnabled(e.target.checked)} />
            Enable WhatsApp reminder links on payment ledger
          </label>
          <div>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium">
              <Save className="w-4 h-4" />
              Save gym settings
            </button>
          </div>
        </form>
      )}

      {/* Immutable Audit Logs */}
      {isAdmin && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Activity & audit logs</h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">{auditLogs.length} entries</span>
          </div>
          {auditLogs.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">No activity logged yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 sticky top-0">
                  <tr>
                    <th className="text-left px-5 py-2.5">Actor</th>
                    <th className="text-left px-4 py-2.5">Action</th>
                    <th className="text-left px-4 py-2.5">Module</th>
                    <th className="text-left px-5 py-2.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-5 py-2.5 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">{l.actorEmail}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white whitespace-nowrap">{l.action}</td>
                      <td className="px-4 py-2.5 capitalize text-slate-500">{l.module}</td>
                      <td className="px-5 py-2.5 text-slate-600 dark:text-slate-400">{l.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
