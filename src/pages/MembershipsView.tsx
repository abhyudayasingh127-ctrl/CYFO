import { useState } from 'react';
import { Plus, Pencil, Trash2, RefreshCw } from 'lucide-react';
import { Modal, ConfirmDialog } from '../components/Modal';
import type {
  GymSettings,
  Member,
  MembershipPlan,
  PlanCategory,
  UserProfile,
} from '../types/cyfo';
import { deletePlan, renewMemberPlan, savePlan } from '../lib/db';
import { formatCurrency, formatDateShort, getStatusMeta, todayISO } from '../lib/utils';

interface MembershipsViewProps {
  user: UserProfile;
  isAdmin: boolean;
  plans: MembershipPlan[];
  members: Member[];
  settings: GymSettings | null;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function MembershipsView({
  user,
  isAdmin,
  plans,
  members,
  settings,
  onRefresh,
  onToast,
}: MembershipsViewProps) {
  const [planOpen, setPlanOpen] = useState(false);
  const [editing, setEditing] = useState<MembershipPlan | null>(null);
  const [deleting, setDeleting] = useState<MembershipPlan | null>(null);
  const [renewMember, setRenewMember] = useState<Member | null>(null);
  const [renewPlanId, setRenewPlanId] = useState('');
  const [renewStart, setRenewStart] = useState(todayISO());
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [durationDays, setDurationDays] = useState(30);
  const [price, setPrice] = useState(2500);
  const [category, setCategory] = useState<PlanCategory>('monthly');
  const [benefits, setBenefits] = useState('');
  const [isActive, setIsActive] = useState(true);

  const currency = settings?.currency ?? 'INR';
  const warningDays = settings?.expiryWarningDays ?? 7;

  const openAdd = () => {
    setEditing(null);
    setName('');
    setDurationDays(30);
    setPrice(2500);
    setCategory('monthly');
    setBenefits('');
    setIsActive(true);
    setPlanOpen(true);
  };

  const openEdit = (p: MembershipPlan) => {
    setEditing(p);
    setName(p.name);
    setDurationDays(p.durationDays);
    setPrice(p.price);
    setCategory(p.category);
    setBenefits(p.benefits);
    setIsActive(p.isActive);
    setPlanOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await savePlan(user, { existing: editing ?? undefined, name, durationDays, price, category, benefits, isActive });
      setPlanOpen(false);
      await onRefresh();
      onToast(editing ? 'Plan updated.' : 'Membership plan created.');
    } catch {
      onToast('Could not save plan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewMember) return;
    const plan = plans.find((p) => p.id === renewPlanId) ?? plans[0];
    if (!plan) return;
    setSaving(true);
    try {
      await renewMemberPlan(user, renewMember, plan, renewStart, warningDays);
      setRenewMember(null);
      await onRefresh();
      onToast(`${renewMember.fullName} renewed on ${plan.name}.`);
    } catch {
      onToast('Failed to renew membership.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deletePlan(user, deleting);
      setDeleting(null);
      await onRefresh();
      onToast('Plan deleted.');
    } catch {
      onToast('Failed to delete plan.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Membership Plans
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Expiry dates calculate automatically from plan duration and start date.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Create plan
          </button>
        )}
      </div>

      {/* Plans grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {plans.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <p className="font-display text-base font-semibold text-slate-900 dark:text-white">{p.name}</p>
                {isAdmin && (
                  <div className="flex items-center gap-0.5">
                    <button type="button" onClick={() => openEdit(p)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => setDeleting(p)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-rose-500/10"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                )}
              </div>
              <p className="font-display text-2xl font-bold tabular-nums text-blue-600 dark:text-cyan-400 mt-3">
                {formatCurrency(p.price, currency)}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 capitalize">
                {p.durationDays} days · {p.category.replace('_', '-')}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-3">{p.benefits}</p>
            </div>
            <div className="text-xs font-medium pt-3 border-t border-slate-100 dark:border-slate-800 text-slate-500">
              {p.isActive ? 'Available for enrollment' : 'Archived'}
            </div>
          </div>
        ))}
      </div>

      {/* Member status tracker */}
      {isAdmin && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Active & expiring subscriptions
            </h2>
          </div>
          {members.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">No members enrolled yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500">
                  <tr>
                    <th className="text-left px-5 py-3">Member</th>
                    <th className="text-left px-4 py-3">Plan</th>
                    <th className="text-left px-4 py-3">Start</th>
                    <th className="text-left px-4 py-3">Expiry</th>
                    <th className="text-left px-4 py-3">Status</th>
                    <th className="text-right px-5 py-3">Renew</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {members.map((m) => {
                    const st = getStatusMeta(m.status);
                    return (
                      <tr key={m.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900 dark:text-white">{m.fullName}</p>
                          <p className="text-xs font-mono text-slate-500">{m.memberCode}</p>
                        </td>
                        <td className="px-4 py-3">{m.planName}</td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">{formatDateShort(m.startDate)}</td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">{formatDateShort(m.expiryDate)}</td>
                        <td className={`px-4 py-3 text-xs font-semibold ${st.colorClass}`}>{st.label}</td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setRenewMember(m);
                              setRenewPlanId(m.planId || plans[0]?.id || '');
                              setRenewStart(todayISO());
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Renew
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal open={planOpen} onClose={() => setPlanOpen(false)} title={editing ? 'Edit plan' : 'Create membership plan'}>
        <form onSubmit={handleSavePlan} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Plan name *
              <input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Category
              <select value={category} onChange={(e) => setCategory(e.target.value as PlanCategory)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="half_yearly">Half-yearly</option>
                <option value="annual">Annual</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Duration (days) *
              <input required type="number" min="1" value={durationDays} onChange={(e) => setDurationDays(Number(e.target.value))} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Price *
              <input required type="number" min="0" value={price} onChange={(e) => setPrice(Number(e.target.value))} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
              Benefits
              <textarea rows={3} value={benefits} onChange={(e) => setBenefits(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Active plan available for registration
          </label>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setPlanOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium">{saving ? 'Saving...' : 'Save plan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(renewMember)} onClose={() => setRenewMember(null)} title={`Renew ${renewMember?.fullName || ''}`}>
        <form onSubmit={handleRenew} className="space-y-4">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Select plan
            <select value={renewPlanId} onChange={(e) => setRenewPlanId(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
              {plans.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.durationDays}d · {formatCurrency(p.price, currency)})</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Start date
            <input type="date" value={renewStart} onChange={(e) => setRenewStart(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
          </label>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setRenewMember(null)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium">{saving ? 'Renewing...' : 'Confirm renewal'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete membership plan"
        message={`Delete "${deleting?.name}"? Existing members will keep their stored history.`}
        confirmLabel="Delete plan"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
