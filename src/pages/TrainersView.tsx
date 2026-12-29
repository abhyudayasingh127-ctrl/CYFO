import { useState } from 'react';
import { Plus, Pencil, Trash2, CheckCircle2 } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { Modal, ConfirmDialog } from '../components/Modal';
import type { Member, Trainer, UserProfile } from '../types/cyfo';
import { deleteTrainer, markTrainerAttendance, saveTrainer } from '../lib/db';
import { todayISO } from '../lib/utils';

interface TrainersViewProps {
  user: UserProfile;
  isAdmin: boolean;
  trainers: Trainer[];
  members: Member[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function TrainersView({
  user,
  isAdmin,
  trainers,
  members,
  onRefresh,
  onToast,
}: TrainersViewProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Trainer | null>(null);
  const [deleting, setDeleting] = useState<Trainer | null>(null);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [schedule, setSchedule] = useState('');
  const [shift, setShift] = useState<Trainer['shift']>('morning');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [photoUrl, setPhotoUrl] = useState('');
  const [rating, setRating] = useState(4.8);
  const [userUid, setUserUid] = useState('');

  const openAdd = () => {
    setEditing(null);
    setFullName('');
    setEmail('');
    setMobile('');
    setSpecialization('Strength & Conditioning');
    setSchedule('Mon–Sat · 06:00–13:00');
    setShift('morning');
    setStatus('active');
    setPhotoUrl('');
    setRating(4.8);
    setUserUid('');
    setFormOpen(true);
  };

  const openEdit = (t: Trainer) => {
    setEditing(t);
    setFullName(t.fullName);
    setEmail(t.email);
    setMobile(t.mobile);
    setSpecialization(t.specialization);
    setSchedule(t.schedule);
    setShift(t.shift);
    setStatus(t.status);
    setPhotoUrl(t.photoUrl ?? '');
    setRating(t.rating);
    setUserUid(t.userUid ?? '');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveTrainer(
        user,
        {
          existing: editing ?? undefined,
          fullName,
          email,
          mobile,
          specialization,
          schedule,
          shift,
          status,
          photoUrl,
          rating,
          userUid,
          joinedDate: editing?.joinedDate ?? todayISO(),
        },
        trainers.length
      );
      setFormOpen(false);
      await onRefresh();
      onToast(editing ? 'Trainer updated.' : 'Trainer registered.');
    } catch {
      onToast('Could not save trainer record.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckIn = async (t: Trainer) => {
    try {
      const res = await markTrainerAttendance(user, t);
      if (res === 'duplicate') {
        onToast(`${t.fullName} is already checked in today.`, 'error');
      } else {
        await onRefresh();
        onToast(`${t.fullName} checked in.`);
      }
    } catch {
      onToast('Unable to mark trainer attendance.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteTrainer(user, deleting);
      setDeleting(null);
      await onRefresh();
      onToast('Trainer removed.');
    } catch {
      onToast('Failed to delete trainer.', 'error');
    }
  };

  const today = todayISO();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Trainers
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {trainers.length} coaches · Schedule, attendance & performance
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add trainer
          </button>
        )}
      </div>

      {trainers.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-12 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-white">No trainers registered yet</p>
          <p className="text-xs text-slate-500 mt-1">Add your coaching team to assign members and track shifts.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {trainers.map((t) => {
            const assignedCount = members.filter((m) => m.trainerId === t.id).length;
            const checkedInToday = t.lastCheckInDate === today;
            return (
              <div
                key={t.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={t.fullName} src={t.photoUrl} size="lg" />
                    <div className="min-w-0">
                      <p className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                        {t.fullName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{t.specialization}</p>
                      <p className="text-xs font-mono text-slate-400 mt-0.5">
                        {t.trainerCode} · {t.status}
                      </p>
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Edit trainer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(t)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-rose-500/10"
                        title="Delete trainer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <p>{t.schedule}</p>
                  <p className="font-mono text-slate-500">{t.mobile} · {t.email}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
                  <div>
                    <p className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                      {assignedCount}
                    </p>
                    <p className="text-[11px] text-slate-500">Members</p>
                  </div>
                  <div>
                    <p className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                      {t.attendanceCount}
                    </p>
                    <p className="text-[11px] text-slate-500">Shifts</p>
                  </div>
                  <div>
                    <p className="font-mono text-base font-semibold tabular-nums text-cyan-600 dark:text-cyan-400">
                      {t.rating.toFixed(1)}
                    </p>
                    <p className="text-[11px] text-slate-500">Rating</p>
                  </div>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    disabled={checkedInToday}
                    onClick={() => void handleCheckIn(t)}
                    className={`w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-medium transition-colors ${
                      checkedInToday
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 cursor-default'
                        : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {checkedInToday ? 'Checked in today' : 'Mark shift attendance'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit trainer' : 'Register trainer'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Full name *
              <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Specialization *
              <input required value={specialization} onChange={(e) => setSpecialization(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Email *
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Mobile *
              <input required value={mobile} onChange={(e) => setMobile(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
              Schedule
              <input value={schedule} onChange={(e) => setSchedule(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Shift
              <select value={shift} onChange={(e) => setShift(e.target.value as Trainer['shift'])} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
                <option value="full_day">Full day</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Rating (0–5)
              <input type="number" step="0.1" min="0" max="5" value={rating} onChange={(e) => setRating(Number(e.target.value))} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Photo URL
              <input value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
              Linked Account UID (optional)
              <input value={userUid} onChange={(e) => setUserUid(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white" />
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium">{saving ? 'Saving...' : 'Save trainer'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Remove trainer"
        message={`Delete ${deleting?.fullName} (${deleting?.trainerCode}) from the trainer directory?`}
        confirmLabel="Delete trainer"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
