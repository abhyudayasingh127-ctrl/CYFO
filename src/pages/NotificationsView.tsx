import { useState } from 'react';
import { Bell, Plus, Check, Trash2, Send } from 'lucide-react';
import { Modal } from '../components/Modal';
import type { AppNotification, Member, NotificationType, UserRole } from '../types/cyfo';
import { createNotification, deleteNotification, markNotificationRead } from '../lib/db';

interface NotificationsViewProps {
  isAdmin: boolean;
  notifications: AppNotification[];
  members: Member[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function NotificationsView({
  isAdmin,
  notifications,
  members,
  onRefresh,
  onToast,
}: NotificationsViewProps) {
  const [composeOpen, setComposeOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<NotificationType>('announcement');
  const [targetRole, setTargetRole] = useState<'all' | UserRole>('all');
  const [saving, setSaving] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createNotification({ title, message, type, targetRole });
      setComposeOpen(false);
      setTitle('');
      setMessage('');
      await onRefresh();
      onToast('Announcement published.');
    } catch {
      onToast('Could not publish notification.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const sendExpiryReminders = async () => {
    const expiring = members.filter((m) => m.status === 'expiring_soon' || m.status === 'expired');
    if (expiring.length === 0) {
      onToast('No expiring or expired members right now.');
      return;
    }
    try {
      await Promise.all(
        expiring.slice(0, 5).map((m) =>
          createNotification({
            title: `Renewal reminder · ${m.memberCode}`,
            message: `Hi ${m.fullName}, your ${m.planName} plan ${m.status === 'expired' ? 'expired' : 'expires soon'} on ${m.expiryDate}. Renew at the CYFO desk to stay active.`,
            type: 'expiry',
            targetRole: 'member',
            targetMemberUid: m.userUid ?? '',
            targetMemberId: m.id,
          })
        )
      );
      await onRefresh();
      onToast(`Sent ${Math.min(5, expiring.length)} renewal reminders.`);
    } catch {
      onToast('Failed to send reminders.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Notifications
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Announcements, renewal alerts, and payment confirmations.
          </p>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => void sendExpiryReminders()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              Send expiry reminders
            </button>
            <button
              type="button"
              onClick={() => setComposeOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              New announcement
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] divide-y divide-slate-100 dark:divide-slate-800/70">
        {notifications.length === 0 ? (
          <div className="p-12 text-center">
            <Bell className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <p className="text-sm text-slate-500">No notifications yet.</p>
          </div>
        ) : (
          notifications.map((n) => (
            <div key={n.id} className={`p-5 flex items-start justify-between gap-4 ${n.isRead ? 'opacity-70' : ''}`}>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                  <span className="capitalize font-medium text-blue-600 dark:text-cyan-400">
                    {n.type.replace('_', ' ')}
                  </span>
                  <span>·</span>
                  <span className="capitalize">Audience: {n.targetRole}</span>
                  {!n.isRead && (
                    <>
                      <span>·</span>
                      <span className="text-amber-600 dark:text-amber-400 font-semibold">Unread</span>
                    </>
                  )}
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</p>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{n.message}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!n.isRead && (
                  <button
                    type="button"
                    title="Mark as read"
                    onClick={() => void markNotificationRead(n.id).then(onRefresh)}
                    className="p-2 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-500/10"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    title="Delete notification"
                    onClick={() => void deleteNotification(n.id).then(onRefresh)}
                    className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <Modal open={composeOpen} onClose={() => setComposeOpen(false)} title="Publish announcement">
        <form onSubmit={handleSend} className="space-y-4">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Title *
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Type
              <select value={type} onChange={(e) => setType(e.target.value as NotificationType)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
                <option value="announcement">Announcement</option>
                <option value="expiry">Membership expiry</option>
                <option value="pending_fee">Pending fee</option>
                <option value="payment_success">Payment confirmation</option>
                <option value="new_member">New member</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Audience
              <select value={targetRole} onChange={(e) => setTargetRole(e.target.value as 'all' | UserRole)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white">
                <option value="all">Everyone</option>
                <option value="member">Members</option>
                <option value="trainer">Trainers</option>
                <option value="admin">Admins</option>
              </select>
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Message *
            <textarea required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white" />
          </label>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setComposeOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium">{saving ? 'Publishing...' : 'Publish'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
