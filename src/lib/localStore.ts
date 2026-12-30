import type {
  AppNotification,
  AttendanceRecord,
  AuditLog,
  GymSettings,
  Member,
  MemberCredentials,
  MemberMedical,
  Membership,
  MembershipPlan,
  OwnerCredentials,
  Payment,
  Trainer,
  UserProfile,
} from '../types/cyfo';
import { computeMembershipStatus, todayISO } from './utils';

const STORAGE_KEY = 'cyfo_local_store_v1';

export interface LocalStoreData {
  profile: UserProfile;
  plans: MembershipPlan[];
  trainers: Trainer[];
  members: Member[];
  medical: Record<string, MemberMedical>;
  credentials: Record<string, MemberCredentials>;
  ownerAuth: OwnerCredentials | null;
  memberships: Membership[];
  attendance: AttendanceRecord[];
  payments: Payment[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  settings: GymSettings;
  seeded: boolean;
}

export function createDefaultSettings(): GymSettings {
  return {
    id: 'main',
    gymName: 'CYFO Performance Club',
    tagline: 'Train Smart. Track Progress. Stay Strong.',
    phone: '+91 98765 43210',
    email: 'desk@cyfogym.com',
    address: '42 Horizon Boulevard, Indiranagar, Bengaluru 560038',
    currency: 'INR',
    expiryWarningDays: 7,
    whatsappEnabled: true,
    whatsappNumber: '919876543210',
  };
}

export function createDefaultLocalProfile(): UserProfile {
  return {
    uid: 'local_owner',
    email: 'local@cyfo.app',
    displayName: 'CYFO Owner',
    photoUrl: '',
    role: 'admin',
    status: 'active',
  };
}

function createEmptyStore(): LocalStoreData {
  return {
    profile: createDefaultLocalProfile(),
    plans: [],
    trainers: [],
    members: [],
    medical: {},
    credentials: {},
    ownerAuth: null,
    memberships: [],
    attendance: [],
    payments: [],
    notifications: [],
    auditLogs: [],
    settings: createDefaultSettings(),
    seeded: false,
  };
}

export function readLocalStore(): LocalStoreData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyStore();
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    const creds = parsed.credentials && typeof parsed.credentials === 'object' ? parsed.credentials : {};
    const members = Array.isArray(parsed.members)
      ? parsed.members.map((m) => ({
          ...m,
          hasPassword: Boolean(m.hasPassword || creds[m.id]?.passwordHash),
          blocked: Boolean(m.blocked),
        }))
      : [];
    return {
      profile: { ...createDefaultLocalProfile(), ...(parsed.profile ?? {}) },
      plans: Array.isArray(parsed.plans) ? parsed.plans : [],
      trainers: Array.isArray(parsed.trainers) ? parsed.trainers : [],
      members,
      medical: parsed.medical && typeof parsed.medical === 'object' ? parsed.medical : {},
      credentials: creds,
      ownerAuth: parsed.ownerAuth && typeof parsed.ownerAuth === 'object' && parsed.ownerAuth.passwordHash
        ? parsed.ownerAuth
        : null,
      memberships: Array.isArray(parsed.memberships) ? parsed.memberships : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      settings: { ...createDefaultSettings(), ...(parsed.settings ?? {}) },
      seeded: Boolean(parsed.seeded),
    };
  } catch {
    return createEmptyStore();
  }
}

export function writeLocalStore(data: LocalStoreData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Could not save local store:', err);
  }
}

export function getLocalProfile(): UserProfile {
  return readLocalStore().profile;
}

export function updateLocalProfileName(displayName: string): UserProfile {
  const store = readLocalStore();
  store.profile = { ...store.profile, displayName };
  writeLocalStore(store);
  return store.profile;
}

export function getLocalWorkspaceData(scope?: { role: UserProfile['role']; memberId?: string }) {
  const store = readLocalStore();
  const warnDays = store.settings?.expiryWarningDays ?? 7;
  const normalizedMembers = store.members.map((m) => ({
    ...m,
    hasPassword: Boolean(m.hasPassword || store.credentials[m.id]?.passwordHash),
    blocked: Boolean(m.blocked),
    status: m.status === 'inactive' ? 'inactive' : computeMembershipStatus(m.expiryDate, warnDays, false),
  }));
  const allAttendance = [...store.attendance].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const allPayments = [...store.payments].sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));

  // Strict member data isolation: a logged-in member only receives their own records
  if (scope?.role === 'member' && scope.memberId) {
    const mine = normalizedMembers.filter((m) => m.id === scope.memberId);
    const myTrainerId = mine[0]?.trainerId;
    return {
      plans: store.plans,
      trainers: myTrainerId ? store.trainers.filter((t) => t.id === myTrainerId) : [],
      members: mine,
      memberships: store.memberships.filter((ms) => ms.memberId === scope.memberId),
      attendance: allAttendance.filter((a) => a.memberId === scope.memberId),
      payments: allPayments.filter((p) => p.memberId === scope.memberId),
      notifications: store.notifications.filter(
        (n) => n.targetRole === 'all' || n.targetMemberId === scope.memberId
      ),
      auditLogs: [],
      settings: store.settings,
      seeded: store.seeded,
    };
  }

  return {
    plans: store.plans,
    trainers: store.trainers,
    members: normalizedMembers,
    memberships: store.memberships,
    attendance: allAttendance,
    payments: allPayments,
    notifications: store.notifications,
    auditLogs: store.auditLogs,
    settings: store.settings,
    seeded: store.seeded,
  };
}

export function exportLocalBackupPayload(): string {
  const store = readLocalStore();
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      ...store,
    },
    null,
    2
  );
}

export function importLocalBackupPayload(rawJson: string): { ok: boolean; error?: string } {
  try {
    const parsed = JSON.parse(rawJson) as Partial<LocalStoreData>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Invalid JSON backup file.' };
    }
    const base = readLocalStore();
    const next: LocalStoreData = {
      profile: parsed.profile && typeof parsed.profile === 'object'
        ? { ...createDefaultLocalProfile(), ...parsed.profile, uid: 'local_owner', role: 'admin', status: 'active' }
        : base.profile,
      plans: Array.isArray(parsed.plans) ? parsed.plans : base.plans,
      trainers: Array.isArray(parsed.trainers) ? parsed.trainers : base.trainers,
      members: Array.isArray(parsed.members) ? parsed.members : base.members,
      medical: parsed.medical && typeof parsed.medical === 'object' ? parsed.medical : base.medical,
      credentials: parsed.credentials && typeof parsed.credentials === 'object' ? parsed.credentials : base.credentials,
      ownerAuth: parsed.ownerAuth && typeof parsed.ownerAuth === 'object' && parsed.ownerAuth.passwordHash
        ? parsed.ownerAuth
        : base.ownerAuth,
      memberships: Array.isArray(parsed.memberships) ? parsed.memberships : base.memberships,
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : base.attendance,
      payments: Array.isArray(parsed.payments) ? parsed.payments : base.payments,
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : base.notifications,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : base.auditLogs,
      settings: parsed.settings && typeof parsed.settings === 'object'
        ? { ...createDefaultSettings(), ...parsed.settings, id: 'main' }
        : base.settings,
      seeded: typeof parsed.seeded === 'boolean' ? parsed.seeded : (Array.isArray(parsed.members) && parsed.members.length > 0),
    };
    writeLocalStore(next);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not read backup file. Make sure it is valid JSON.' };
  }
}

export function appendLocalAudit(
  store: LocalStoreData,
  actor: UserProfile,
  action: string,
  module: string,
  entityId: string,
  details: string
): void {
  const entry: AuditLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: action.slice(0, 80),
    module: module.slice(0, 48),
    entityId: entityId.slice(0, 128),
    details: details.slice(0, 400),
  };
  store.auditLogs = [entry, ...store.auditLogs].slice(0, 150);
}

export function localTodayBackupName(): string {
  return `cyfo_backup_${todayISO()}.json`;
}
