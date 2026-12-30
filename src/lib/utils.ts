import type { MembershipStatus } from '../types/cyfo';

export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const clean = path.startsWith('/') ? path.slice(1) : path;
  return `${base.endsWith('/') ? base : base + '/'}${clean}`;
}

export const CYFO_IMAGES = {
  loginHero: assetUrl('src/assets/images/cyfo_login_hero_1798568705526.jpg'),
  trainerMale: assetUrl('src/assets/images/cyfo_trainer_male_1798568706608.jpg'),
  trainerFemale: assetUrl('src/assets/images/cyfo_trainer_female_1798568706536.jpg'),
  adminAvatar: assetUrl('src/assets/images/cyfo_admin_avatar_1798568705608.jpg'),
  ownerPortalIcon: assetUrl('src/assets/images/cyfo_owner_portal_icon_1798650232228.jpg'),
} as const;

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function currentTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function addDaysISO(dateISO: string, days: number): string {
  const parts = dateISO.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetweenISO(fromISO: string, toISO: string): number {
  const a = new Date(`${fromISO}T00:00:00Z`).getTime();
  const b = new Date(`${toISO}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

export function computeMembershipStatus(
  expiryDate: string,
  warningDays = 7,
  inactive = false
): MembershipStatus {
  if (inactive) return 'inactive';
  const remaining = daysBetweenISO(todayISO(), expiryDate);
  if (remaining < 0) return 'expired';
  if (remaining <= warningDays) return 'expiring_soon';
  return 'active';
}

export function formatCurrency(amount: number, currency = 'INR'): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency === 'USD' ? 'USD' : currency === 'EUR' ? 'EUR' : 'INR',
      maximumFractionDigits: 0,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString()}`;
  }
}

export function formatDateShort(iso?: string): string {
  if (!iso || iso.length < 10) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function makeMemberCode(existingCount: number): string {
  const num = 1001 + existingCount + Math.floor(Math.random() * 9);
  return `CYFO-${num}`;
}

export function makeTrainerCode(existingCount: number): string {
  const num = 101 + existingCount + Math.floor(Math.random() * 5);
  return `TRN-${num}`;
}

export function makeReceiptNumber(): string {
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  const tail = Math.floor(1000 + Math.random() * 9000);
  return `RCP-${ym}-${tail}`;
}

export function makeQrToken(): string {
  return `${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
}

export function buildMemberQrPayload(memberId: string, qrToken: string): string {
  return `CYFO:${memberId}:${qrToken}`;
}

export function parseMemberQrPayload(raw: string): { memberId: string; qrToken: string } | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('CYFO:')) return null;
  const parts = trimmed.split(':');
  if (parts.length !== 3 || !parts[1] || !parts[2]) return null;
  return { memberId: parts[1], qrToken: parts[2] };
}

export function sanitizeStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function getStatusMeta(status: string): { label: string; colorClass: string } {
  switch (status) {
    case 'active':
    case 'verified':
    case 'present':
      return {
        label: status === 'verified' ? 'Verified' : status === 'present' ? 'Present' : 'Active',
        colorClass: 'text-emerald-600 dark:text-emerald-400',
      };
    case 'expiring_soon':
      return { label: 'Expiring soon', colorClass: 'text-amber-600 dark:text-amber-400' };
    case 'pending_renewal':
    case 'pending':
      return {
        label: status === 'pending' ? 'Pending approval' : 'Pending renewal',
        colorClass: 'text-amber-600 dark:text-amber-400',
      };
    case 'expired':
    case 'failed':
    case 'absent':
    case 'blocked':
      return {
        label:
          status === 'failed'
            ? 'Failed'
            : status === 'absent'
            ? 'Absent'
            : status === 'blocked'
            ? 'Blocked'
            : 'Expired',
        colorClass: 'text-rose-600 dark:text-rose-400',
      };
    default:
      return { label: 'Inactive', colorClass: 'text-slate-500 dark:text-slate-400' };
  }
}

export function paymentMethodLabel(method: string): string {
  switch (method) {
    case 'cash':
      return 'Cash';
    case 'upi':
      return 'UPI';
    case 'bank_transfer':
      return 'Bank transfer';
    default:
      return 'Other';
  }
}

export function isValidSafeUrl(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function buildWhatsAppLink(phone: string, text: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
