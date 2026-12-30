import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  appendLocalAudit,
  getLocalWorkspaceData,
  readLocalStore,
  updateLocalProfileName,
  writeLocalStore,
} from './localStore';
import { hashPassword, verifyPassword } from './crypto';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  CODE_PATTERN,
  FIELD_LIMITS,
  type AppNotification,
  type AttendanceMethod,
  type AttendanceRecord,
  type AttendanceStatus,
  type AuditLog,
  type GymSettings,
  type Member,
  type MemberMedical,
  type Membership,
  type MembershipPlan,
  type Payment,
  type Trainer,
  type UserProfile,
  type UserRole,
} from '../types/cyfo';
import {
  addDaysISO,
  computeMembershipStatus,
  currentTimeStr,
  makeId,
  makeMemberCode,
  makeQrToken,
  makeReceiptNumber,
  makeTrainerCode,
  sanitizeStr,
  todayISO,
} from './utils';

const isCloudSession = (): boolean => Boolean(auth.currentUser);

export async function logAudit(
  actor: UserProfile,
  action: string,
  module: string,
  entityId: string,
  details: string
): Promise<void> {
  if (!isCloudSession()) {
    const store = readLocalStore();
    appendLocalAudit(store, actor, action, module, entityId, details);
    writeLocalStore(store);
    return;
  }
  const id = makeId('log');
  const path = 'audit_logs';
  try {
    await setDoc(doc(db, path, id), {
      id,
      actorUid: actor.uid,
      actorEmail: sanitizeStr(actor.email, FIELD_LIMITS.EMAIL_MAX),
      actorRole: actor.role,
      action: sanitizeStr(action, 80),
      module: sanitizeStr(module, 48),
      entityId: sanitizeStr(entityId, FIELD_LIMITS.ID_MAX),
      details: sanitizeStr(details, FIELD_LIMITS.DETAILS_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Audit log write skipped:', error);
  }
}

export async function syncUserProfile(): Promise<UserProfile | null> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) return null;

  const uid = fbUser.uid;
  const email = fbUser.email.toLowerCase();
  const isOwnerEmail = email === BOOTSTRAPPED_ADMIN_EMAIL && fbUser.emailVerified;

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const role: UserRole = isOwnerEmail ? 'admin' : 'member';
      const profileData = {
        uid,
        email: sanitizeStr(email, FIELD_LIMITS.EMAIL_MAX),
        displayName: sanitizeStr(fbUser.displayName || email.split('@')[0] || 'CYFO User', FIELD_LIMITS.NAME_MAX),
        photoUrl: fbUser.photoURL ? sanitizeStr(fbUser.photoURL, 500) : '',
        role,
        status: 'active' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (isOwnerEmail) {
        const adminRef = doc(db, 'admins', uid);
        const batch = writeBatch(db);
        batch.set(adminRef, {
          uid,
          email: sanitizeStr(email, FIELD_LIMITS.EMAIL_MAX),
          createdAt: serverTimestamp(),
        });
        batch.set(userRef, profileData);
        await batch.commit();
      } else {
        await setDoc(userRef, profileData);
      }

      const fresh = await getDoc(userRef);
      return fresh.data() as UserProfile;
    }

    const existing = snap.data() as UserProfile;
    if (isOwnerEmail) {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid,
          email: sanitizeStr(email, FIELD_LIMITS.EMAIL_MAX),
          createdAt: serverTimestamp(),
        });
      }
      if (existing.role !== 'admin') {
        await updateDoc(userRef, {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
        return { ...existing, role: 'admin' };
      }
    }
    return existing;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateOwnUserProfile(uid: string, displayName: string): Promise<void> {
  const cleanName = sanitizeStr(displayName, FIELD_LIMITS.NAME_MAX);
  if (!isCloudSession()) {
    updateLocalProfileName(cleanName);
    return;
  }
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// Scoped reads respecting RBAC & Firestore Enterprise quota limits
export async function fetchWorkspaceData(user: UserProfile, effectiveRole: UserRole) {
  if (!isCloudSession()) {
    return getLocalWorkspaceData({ role: user.role, memberId: user.memberId });
  }
  const isAdminUser = user.role === 'admin';
  const showAdminData = isAdminUser && effectiveRole !== 'member' && effectiveRole !== 'trainer';

  const result = {
    plans: [] as MembershipPlan[],
    trainers: [] as Trainer[],
    members: [] as Member[],
    memberships: [] as Membership[],
    attendance: [] as AttendanceRecord[],
    payments: [] as Payment[],
    notifications: [] as AppNotification[],
    auditLogs: [] as AuditLog[],
    settings: null as GymSettings | null,
    seeded: false,
  };

  try {
    const [plansSnap, trainersSnap, settingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'membership_plans'), limit(50))),
      getDocs(query(collection(db, 'trainers'), limit(50))),
      getDoc(doc(db, 'gym_settings', 'main')),
    ]);

    result.plans = plansSnap.docs.map((d) => d.data() as MembershipPlan);
    result.trainers = trainersSnap.docs.map((d) => d.data() as Trainer);
    if (settingsSnap.exists()) {
      result.settings = settingsSnap.data() as GymSettings;
    }

    if (isAdminUser) {
      const [
        membersSnap,
        membershipsSnap,
        attSnap,
        paySnap,
        notifSnap,
        logSnap,
        metaSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'members'), limit(200))),
        getDocs(query(collection(db, 'memberships'), limit(200))),
        getDocs(query(collection(db, 'attendance'), orderBy('date', 'desc'), limit(250))),
        getDocs(query(collection(db, 'payments'), orderBy('paymentDate', 'desc'), limit(200))),
        getDocs(query(collection(db, 'notifications'), limit(100))),
        getDocs(query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(100))),
        getDoc(doc(db, 'meta', 'seed')),
      ]);

      result.members = membersSnap.docs.map((d) => d.data() as Member);
      result.memberships = membershipsSnap.docs.map((d) => d.data() as Membership);
      result.attendance = attSnap.docs.map((d) => d.data() as AttendanceRecord);
      result.payments = paySnap.docs.map((d) => d.data() as Payment);
      result.notifications = notifSnap.docs.map((d) => d.data() as AppNotification);
      result.auditLogs = logSnap.docs.map((d) => d.data() as AuditLog);
      result.seeded = metaSnap.exists() && Boolean(metaSnap.data()?.seeded);
    } else if (user.role === 'trainer') {
      const [membersSnap, attSnap, notifAllSnap] = await Promise.all([
        getDocs(query(collection(db, 'members'), where('trainerUid', '==', user.uid), limit(100))),
        getDocs(query(collection(db, 'attendance'), where('trainerUid', '==', user.uid), limit(200))),
        getDocs(query(collection(db, 'notifications'), where('targetRole', '==', 'all'), limit(50))),
      ]);
      result.members = membersSnap.docs.map((d) => d.data() as Member);
      result.attendance = attSnap.docs.map((d) => d.data() as AttendanceRecord);
      result.notifications = notifAllSnap.docs.map((d) => d.data() as AppNotification);
    } else {
      const [membersSnap, membershipsSnap, attSnap, paySnap, notifAllSnap, notifMineSnap] =
        await Promise.all([
          getDocs(query(collection(db, 'members'), where('userUid', '==', user.uid), limit(5))),
          getDocs(query(collection(db, 'memberships'), where('memberUserUid', '==', user.uid), limit(20))),
          getDocs(query(collection(db, 'attendance'), where('memberUserUid', '==', user.uid), limit(100))),
          getDocs(query(collection(db, 'payments'), where('memberUserUid', '==', user.uid), limit(50))),
          getDocs(query(collection(db, 'notifications'), where('targetRole', '==', 'all'), limit(30))),
          getDocs(query(collection(db, 'notifications'), where('targetMemberUid', '==', user.uid), limit(30))),
        ]);
      result.members = membersSnap.docs.map((d) => d.data() as Member);
      result.memberships = membershipsSnap.docs.map((d) => d.data() as Membership);
      result.attendance = attSnap.docs.map((d) => d.data() as AttendanceRecord);
      result.payments = paySnap.docs.map((d) => d.data() as Payment);
      const map = new Map<string, AppNotification>();
      [...notifAllSnap.docs, ...notifMineSnap.docs].forEach((d) => map.set(d.id, d.data() as AppNotification));
      result.notifications = Array.from(map.values());
    }

    // Recompute live status display cleanly without mutating DB on mount
    const warnDays = result.settings?.expiryWarningDays ?? 7;
    if (showAdminData || user.role !== 'admin') {
      result.members = result.members.map((m) => ({
        ...m,
        status: m.status === 'inactive' ? 'inactive' : computeMembershipStatus(m.expiryDate, warnDays, false),
      }));
    }

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workspace');
  }
}

// Pre-computed salted PBKDF2-SHA256 (100,000 iterations) default Owner credential
const DEFAULT_OWNER_CREDENTIAL = {
  passwordSalt: '3cdc221c57a38a3fe67ab62bbf683a59',
  passwordHash: '10192b7bd20d29c6619573319e9fb3ae05f771eca1ba0740c834c03f49950bdc',
} as const;

export function hasLocalOwnerPassword(): boolean {
  return true;
}

export async function setupLocalOwnerPassword(password: string): Promise<UserProfile> {
  const trimmed = password.trim();
  if (trimmed.length < FIELD_LIMITS.PASSWORD_MIN || trimmed.length > FIELD_LIMITS.PASSWORD_MAX) {
    throw new Error(`Password must be ${FIELD_LIMITS.PASSWORD_MIN}–${FIELD_LIMITS.PASSWORD_MAX} characters.`);
  }
  const store = readLocalStore();
  if (store.ownerAuth?.isCustom && store.ownerAuth.passwordHash) {
    throw new Error('Owner password is already configured. Please sign in.');
  }
  const { salt, hash } = await hashPassword(trimmed);
  store.ownerAuth = {
    passwordSalt: salt,
    passwordHash: hash,
    updatedAt: new Date().toISOString(),
    isCustom: true,
  };
  appendLocalAudit(store, store.profile, 'Set owner password', 'settings', 'owner', 'Owner password updated.');
  writeLocalStore(store);
  return store.profile;
}

export async function verifyLocalOwnerPassword(password: string): Promise<UserProfile> {
  const raw = password;
  if (!raw) {
    throw new Error('Enter the owner password.');
  }
  const store = readLocalStore();
  const activeCred =
    store.ownerAuth?.isCustom && store.ownerAuth.passwordHash && store.ownerAuth.passwordSalt
      ? store.ownerAuth
      : DEFAULT_OWNER_CREDENTIAL;
  const ok = await verifyPassword(raw, activeCred.passwordSalt, activeCred.passwordHash);
  if (!ok) {
    throw new Error('Incorrect owner password. Access denied.');
  }
  return store.profile;
}

export async function changeLocalOwnerPassword(
  actor: UserProfile,
  currentPassword: string,
  nextPassword: string
): Promise<void> {
  if (actor.role !== 'admin') throw new Error('Only the owner can change the owner password.');
  const trimmedNext = nextPassword.trim();
  if (trimmedNext.length < FIELD_LIMITS.PASSWORD_MIN || trimmedNext.length > FIELD_LIMITS.PASSWORD_MAX) {
    throw new Error(`New password must be ${FIELD_LIMITS.PASSWORD_MIN}–${FIELD_LIMITS.PASSWORD_MAX} characters.`);
  }
  const store = readLocalStore();
  const activeCred =
    store.ownerAuth?.isCustom && store.ownerAuth.passwordHash && store.ownerAuth.passwordSalt
      ? store.ownerAuth
      : DEFAULT_OWNER_CREDENTIAL;
  const ok = await verifyPassword(currentPassword, activeCred.passwordSalt, activeCred.passwordHash);
  if (!ok) throw new Error('Current owner password is incorrect.');
  const { salt, hash } = await hashPassword(trimmedNext);
  store.ownerAuth = {
    passwordSalt: salt,
    passwordHash: hash,
    updatedAt: new Date().toISOString(),
    isCustom: true,
  };
  appendLocalAudit(store, actor, 'Changed owner password', 'settings', 'owner', 'Owner login password updated.');
  writeLocalStore(store);
}

// Generate clean lowercase Member ID suggestion based on member name (e.g. "Rahul Kumar" -> "rahulkumar")
export function suggestMemberIdFromName(fullName: string, existingCodes?: string[]): string {
  const baseRaw = fullName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 24);
  const base = baseRaw.length >= 3 ? baseRaw : baseRaw ? `${baseRaw}gym` : 'member';
  const taken = new Set(
    (existingCodes ?? readLocalStore().members.map((m) => m.memberCode)).map((c) => c.toUpperCase())
  );
  if (!taken.has(base.toUpperCase())) return base;
  for (let i = 1; i <= 999; i++) {
    const candidate = `${base.slice(0, 28)}${i}`;
    if (!taken.has(candidate.toUpperCase())) return candidate;
  }
  return `${base.slice(0, 22)}${Date.now().toString().slice(-4)}`;
}

export function checkMemberIdAvailability(memberCodeInput: string): {
  valid: boolean;
  available: boolean;
  normalized: string;
  suggestion: string;
} {
  const clean = memberCodeInput.trim().replace(/\s+/g, '');
  const upper = clean.toUpperCase();
  const valid = upper.length >= 3 && upper.length <= 32 && CODE_PATTERN.test(upper);
  const existingCodes = readLocalStore().members.map((m) => m.memberCode);
  const taken = existingCodes.some((c) => c.toUpperCase() === upper);
  return {
    valid,
    available: valid && !taken,
    normalized: clean.toLowerCase(),
    suggestion: taken ? suggestMemberIdFromName(clean, existingCodes) : clean.toLowerCase(),
  };
}

// Generate unique name-based Member ID (e.g. "Rahul Kumar" -> "rahul123")
export function generateNameBasedMemberId(fullName: string, existingCodes?: string[]): string {
  const firstWord = fullName
    .trim()
    .toLowerCase()
    .split(/\s+/)[0] || '';
  const baseRaw = firstWord.replace(/[^a-z0-9]/g, '').slice(0, 18);
  const base = baseRaw.length >= 2 ? baseRaw : 'member';
  const taken = new Set(
    (existingCodes ?? readLocalStore().members.map((m) => m.memberCode)).map((c) => c.toUpperCase())
  );
  for (let attempt = 0; attempt < 40; attempt++) {
    const suffix = attempt === 0 ? 123 : Math.floor(100 + Math.random() * 900);
    const candidate = `${base}${suffix}`.slice(0, 32);
    if (candidate.length >= 3 && !taken.has(candidate.toUpperCase())) {
      return candidate;
    }
  }
  for (let i = 1000; i <= 9999; i++) {
    const candidate = `${base.slice(0, 26)}${i}`;
    if (!taken.has(candidate.toUpperCase())) return candidate;
  }
  return `${base.slice(0, 22)}${Date.now().toString().slice(-5)}`;
}

// Member Login using Member ID & Password (case-insensitive Member ID match)
export async function authenticateMemberByIdPassword(
  memberCodeInput: string,
  passwordInput: string
): Promise<{ user: UserProfile; member: Member }> {
  const code = memberCodeInput.trim().toUpperCase();
  const password = passwordInput;
  if (!code || !password) {
    throw new Error('Enter both Member ID and password.');
  }

  const store = readLocalStore();
  const member = store.members.find((m) => m.memberCode.toUpperCase() === code);
  if (!member) {
    throw new Error('Invalid Member ID or password.');
  }
  if (member.blocked) {
    throw new Error('Your account has been blocked by the gym owner. Please contact the desk.');
  }
  if (member.status === 'inactive') {
    throw new Error('Your account is inactive. Please contact the gym owner.');
  }
  const cred = store.credentials[member.id];
  if (!cred?.passwordHash || !cred.passwordSalt) {
    throw new Error('Password has not been set for this Member ID yet. Contact the gym owner.');
  }
  const valid = await verifyPassword(password, cred.passwordSalt, cred.passwordHash);
  if (!valid) {
    throw new Error('Invalid Member ID or password.');
  }

  const userProfile: UserProfile = {
    uid: `mem_auth_${member.id}`,
    email: member.email,
    displayName: member.fullName,
    photoUrl: member.photoUrl,
    role: 'member',
    memberId: member.id,
    status: 'active',
  };
  return { user: userProfile, member };
}

// Members CRUD + restricted medical notes & isolated credentials
export async function saveMember(
  actor: UserProfile,
  input: {
    existing?: Member;
    memberCode?: string;
    password?: string;
    fullName: string;
    email?: string;
    mobile: string;
    age?: number;
    monthlyFees?: number;
    paymentStatus?: 'paid' | 'pending' | 'unpaid';
    customExpiryDate?: string;
    dob?: string;
    address?: string;
    emergencyContact?: string;
    joiningDate: string;
    plan: MembershipPlan;
    startDate: string;
    trainer?: Trainer;
    fitnessGoals?: string;
    photoUrl?: string;
    userUid?: string;
    medicalNotes?: string;
    allergies?: string;
    status?: Member['status'];
    blocked?: boolean;
  },
  existingCount: number,
  warningDays = 7
): Promise<Member> {
  if (actor.role !== 'admin') {
    throw new Error('Only the gym owner can add or edit member records.');
  }
  const isEdit = Boolean(input.existing);
  const id = input.existing?.id ?? makeId('mem');
  const requestedCode = (input.memberCode ?? input.existing?.memberCode ?? makeMemberCode(existingCount))
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
  if (requestedCode.length < 3 || requestedCode.length > 32 || !CODE_PATTERN.test(requestedCode)) {
    throw new Error('Member ID must be 3–32 characters using letters, numbers, "-" or "_".');
  }
  const memberCode = requestedCode;
  const fullName = sanitizeStr(input.fullName, FIELD_LIMITS.NAME_MAX);
  if (fullName.length < 2) {
    throw new Error('Please enter the member full name.');
  }
  const mobile = sanitizeStr(input.mobile, FIELD_LIMITS.PHONE_MAX);
  if (mobile.replace(/\D/g, '').length < 6) {
    throw new Error('Please enter a valid mobile number.');
  }
  const normalizedEmail = sanitizeStr(
    (input.email ?? '').trim().toLowerCase() ||
      input.existing?.email ||
      `${memberCode.toLowerCase()}@member.cyfo.local`,
    FIELD_LIMITS.EMAIL_MAX
  );
  const qrToken = input.existing?.qrToken ?? makeQrToken();
  const customExp = (input.customExpiryDate ?? '').trim();
  const expiryDate =
    customExp && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(customExp)
      ? customExp
      : addDaysISO(input.startDate, input.plan.durationDays);
  const status =
    input.status === 'inactive' || (isEdit && input.existing?.status === 'inactive' && input.status === undefined)
      ? 'inactive'
      : computeMembershipStatus(expiryDate, warningDays, false);
  const blocked = input.blocked ?? input.existing?.blocked ?? false;

  const age =
    typeof input.age === 'number' && Number.isFinite(input.age) && input.age >= 1 && input.age <= 120
      ? Math.round(input.age)
      : input.existing?.age;
  const monthlyFees =
    typeof input.monthlyFees === 'number' &&
    Number.isFinite(input.monthlyFees) &&
    input.monthlyFees >= 0 &&
    input.monthlyFees <= 1000000
      ? Math.round(input.monthlyFees)
      : input.existing?.monthlyFees ?? input.plan.price;
  const paymentStatus: 'paid' | 'pending' | 'unpaid' =
    input.paymentStatus ?? input.existing?.paymentStatus ?? 'unpaid';

  const trimmedPassword = (input.password ?? '').trim();
  if (trimmedPassword) {
    if (trimmedPassword.length < FIELD_LIMITS.PASSWORD_MIN || trimmedPassword.length > FIELD_LIMITS.PASSWORD_MAX) {
      throw new Error(`Member password must be ${FIELD_LIMITS.PASSWORD_MIN}–${FIELD_LIMITS.PASSWORD_MAX} characters.`);
    }
  }
  const hashedCred = trimmedPassword ? await hashPassword(trimmedPassword) : null;
  const nowIso = new Date().toISOString();

  const memberDoc: Record<string, unknown> = {
    id,
    memberCode,
    userUid: sanitizeStr(input.userUid ?? input.existing?.userUid ?? '', FIELD_LIMITS.ID_MAX),
    fullName,
    photoUrl: sanitizeStr(input.photoUrl ?? input.existing?.photoUrl ?? '', 500),
    mobile,
    email: normalizedEmail,
    dob: sanitizeStr(input.dob ?? '', 10),
    address: sanitizeStr(input.address ?? '', FIELD_LIMITS.ADDRESS_MAX),
    emergencyContact: sanitizeStr(input.emergencyContact ?? '', 120),
    joiningDate: input.joiningDate,
    planId: input.plan.id,
    planName: sanitizeStr(input.plan.name, FIELD_LIMITS.PLAN_NAME_MAX),
    startDate: input.startDate,
    expiryDate,
    status,
    trainerId: sanitizeStr(input.trainer?.id ?? '', FIELD_LIMITS.ID_MAX),
    trainerUid: sanitizeStr(input.trainer?.userUid ?? '', FIELD_LIMITS.ID_MAX),
    trainerName: sanitizeStr(input.trainer?.fullName ?? '', FIELD_LIMITS.NAME_MAX),
    fitnessGoals: sanitizeStr(input.fitnessGoals ?? '', FIELD_LIMITS.GOALS_MAX),
    qrToken,
    blocked,
    hasPassword: Boolean(hashedCred || input.existing?.hasPassword),
    ...(hashedCred
      ? { passwordUpdatedAt: nowIso }
      : input.existing?.passwordUpdatedAt
      ? { passwordUpdatedAt: input.existing.passwordUpdatedAt }
      : {}),
    ...(age !== undefined ? { age } : {}),
    ...(monthlyFees !== undefined ? { monthlyFees } : {}),
    paymentStatus,
    updatedAt: serverTimestamp(),
  };

  const shouldCreateInitialPayment =
    !isEdit && monthlyFees > 0 && (paymentStatus === 'paid' || paymentStatus === 'pending');

  if (!isCloudSession()) {
    const store = readLocalStore();
    const duplicateCode = store.members.find(
      (m) => m.id !== id && m.memberCode.toUpperCase() === memberCode
    );
    if (duplicateCode) {
      throw new Error(`Member ID "${memberCode.toLowerCase()}" is already used by ${duplicateCode.fullName}.`);
    }
    const existingCred = store.credentials[id];
    const hasPassword = Boolean(hashedCred || existingCred?.passwordHash);
    const localMember: Member = {
      id,
      memberCode,
      userUid: String(memberDoc.userUid),
      fullName: String(memberDoc.fullName),
      photoUrl: String(memberDoc.photoUrl),
      mobile: String(memberDoc.mobile),
      email: String(memberDoc.email),
      dob: String(memberDoc.dob),
      address: String(memberDoc.address),
      emergencyContact: String(memberDoc.emergencyContact),
      joiningDate: String(memberDoc.joiningDate),
      planId: input.plan.id,
      planName: String(memberDoc.planName),
      startDate: input.startDate,
      expiryDate,
      status,
      trainerId: String(memberDoc.trainerId),
      trainerUid: String(memberDoc.trainerUid),
      trainerName: String(memberDoc.trainerName),
      fitnessGoals: String(memberDoc.fitnessGoals),
      qrToken,
      blocked,
      hasPassword,
      passwordUpdatedAt: hashedCred ? nowIso : input.existing?.passwordUpdatedAt,
      ...(age !== undefined ? { age } : {}),
      monthlyFees,
      paymentStatus,
    };
    if (hashedCred) {
      store.credentials[id] = {
        memberId: id,
        passwordSalt: hashedCred.salt,
        passwordHash: hashedCred.hash,
        updatedAt: nowIso,
      };
    }
    if (isEdit) {
      store.members = store.members.map((m) => (m.id === id ? localMember : m));
    } else {
      store.members = [localMember, ...store.members];
      const msId = makeId('ms');
      store.memberships = [
        {
          id: msId,
          memberId: id,
          memberCode,
          memberName: localMember.fullName,
          memberUserUid: localMember.userUid ?? '',
          planId: input.plan.id,
          planName: input.plan.name,
          price: monthlyFees,
          startDate: input.startDate,
          endDate: expiryDate,
          status: status === 'inactive' ? 'expired' : status,
        },
        ...store.memberships,
      ];
      if (shouldCreateInitialPayment) {
        store.payments = [
          {
            id: makeId('pay'),
            receiptNumber: makeReceiptNumber(),
            memberId: id,
            memberCode,
            memberName: localMember.fullName,
            memberUserUid: localMember.userUid ?? '',
            planId: input.plan.id,
            planName: input.plan.name,
            amount: monthlyFees,
            paymentDate: input.joiningDate || todayISO(),
            method: 'cash',
            transactionRef: paymentStatus === 'paid' ? 'INITIAL-ENROLL' : 'PENDING-INITIAL',
            status: paymentStatus === 'paid' ? 'verified' : 'pending',
            verifiedBy: paymentStatus === 'paid' ? actor.displayName || actor.email : '',
            notes: 'Recorded during member generation',
          },
          ...store.payments,
        ];
      }
      store.notifications = [
        {
          id: makeId('ntf'),
          title: sanitizeStr(`New member: ${localMember.fullName}`, FIELD_LIMITS.NOTIF_TITLE_MAX),
          message: sanitizeStr(`${memberCode.toLowerCase()} enrolled in ${input.plan.name} through ${expiryDate}.`, FIELD_LIMITS.NOTIF_MSG_MAX),
          type: 'new_member',
          targetRole: 'admin',
          targetMemberUid: '',
          targetMemberId: id,
          isRead: false,
        },
        ...store.notifications,
      ];
    }
    if (input.medicalNotes !== undefined || input.allergies !== undefined) {
      store.medical[id] = {
        memberId: id,
        medicalNotes: sanitizeStr(input.medicalNotes ?? '', FIELD_LIMITS.MEDICAL_MAX),
        allergies: sanitizeStr(input.allergies ?? '', FIELD_LIMITS.ALLERGIES_MAX),
      };
    }
    appendLocalAudit(
      store,
      actor,
      isEdit ? 'Updated member' : 'Generated member',
      'members',
      id,
      `${localMember.fullName} (${memberCode.toLowerCase()}) · ${input.plan.name}`
    );
    writeLocalStore(store);
    return localMember;
  }

  try {
    if (isEdit) {
      await updateDoc(doc(db, 'members', id), memberDoc);
    } else {
      memberDoc.createdAt = serverTimestamp();
      await setDoc(doc(db, 'members', id), memberDoc);

      // Record initial membership history
      const msId = makeId('ms');
      await setDoc(doc(db, 'memberships', msId), {
        id: msId,
        memberId: id,
        memberCode,
        memberName: memberDoc.fullName,
        memberUserUid: memberDoc.userUid || '',
        planId: input.plan.id,
        planName: input.plan.name,
        price: monthlyFees,
        startDate: input.startDate,
        endDate: expiryDate,
        status: status === 'inactive' ? 'expired' : status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (shouldCreateInitialPayment) {
        const payId = makeId('pay');
        await setDoc(doc(db, 'payments', payId), {
          id: payId,
          receiptNumber: makeReceiptNumber(),
          memberId: id,
          memberCode,
          memberName: memberDoc.fullName,
          memberUserUid: memberDoc.userUid || '',
          planId: input.plan.id,
          planName: input.plan.name,
          amount: monthlyFees,
          paymentDate: input.joiningDate || todayISO(),
          method: 'cash',
          transactionRef: paymentStatus === 'paid' ? 'INITIAL-ENROLL' : 'PENDING-INITIAL',
          status: paymentStatus === 'paid' ? 'verified' : 'pending',
          verifiedBy: paymentStatus === 'paid' ? actor.displayName || actor.email : '',
          notes: 'Recorded during member generation',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Notify admins about new registration
      await createNotification({
        title: `New member: ${memberDoc.fullName}`,
        message: `${memberCode.toLowerCase()} enrolled in ${input.plan.name} through ${expiryDate}.`,
        type: 'new_member',
        targetRole: 'admin',
      });
    }

    if (input.medicalNotes !== undefined || input.allergies !== undefined) {
      await setDoc(doc(db, 'members', id, 'private', 'medical'), {
        memberId: id,
        medicalNotes: sanitizeStr(input.medicalNotes ?? '', FIELD_LIMITS.MEDICAL_MAX),
        allergies: sanitizeStr(input.allergies ?? '', FIELD_LIMITS.ALLERGIES_MAX),
        updatedAt: serverTimestamp(),
      });
    }

    if (hashedCred) {
      await setDoc(doc(db, 'members', id, 'private', 'credentials'), {
        memberId: id,
        passwordSalt: hashedCred.salt,
        passwordHash: hashedCred.hash,
        updatedAt: nowIso,
      });
    }

    await logAudit(
      actor,
      isEdit ? 'Updated member' : 'Registered member',
      'members',
      id,
      `${memberDoc.fullName} (${memberCode}) · ${input.plan.name}`
    );

    const saved = await getDoc(doc(db, 'members', id));
    return saved.data() as Member;
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, `members/${id}`);
  }
}

export async function fetchMemberMedical(memberId: string): Promise<MemberMedical | null> {
  if (!isCloudSession()) {
    return readLocalStore().medical[memberId] ?? null;
  }
  try {
    const snap = await getDoc(doc(db, 'members', memberId, 'private', 'medical'));
    return snap.exists() ? (snap.data() as MemberMedical) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `members/${memberId}/private/medical`);
  }
}

export async function deleteMember(actor: UserProfile, member: Member): Promise<void> {
  if (actor.role !== 'admin') throw new Error('Only the gym owner can delete members.');
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.members = store.members.filter((m) => m.id !== member.id);
    delete store.medical[member.id];
    delete store.credentials[member.id];
    appendLocalAudit(store, actor, 'Deleted member', 'members', member.id, `${member.fullName} (${member.memberCode})`);
    writeLocalStore(store);
    return;
  }
  try {
    await deleteDoc(doc(db, 'members', member.id));
    await logAudit(actor, 'Deleted member', 'members', member.id, `${member.fullName} (${member.memberCode})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `members/${member.id}`);
  }
}

export async function resetMemberPassword(
  actor: UserProfile,
  member: Member,
  newPassword: string
): Promise<void> {
  if (actor.role !== 'admin') throw new Error('Only the gym owner can reset member passwords.');
  const trimmed = newPassword.trim();
  if (trimmed.length < FIELD_LIMITS.PASSWORD_MIN || trimmed.length > FIELD_LIMITS.PASSWORD_MAX) {
    throw new Error(`Password must be ${FIELD_LIMITS.PASSWORD_MIN}–${FIELD_LIMITS.PASSWORD_MAX} characters.`);
  }
  const { salt, hash } = await hashPassword(trimmed);
  const nowIso = new Date().toISOString();
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.credentials[member.id] = {
      memberId: member.id,
      passwordSalt: salt,
      passwordHash: hash,
      updatedAt: nowIso,
    };
    store.members = store.members.map((m) =>
      m.id === member.id ? { ...m, hasPassword: true, passwordUpdatedAt: nowIso } : m
    );
    appendLocalAudit(store, actor, 'Reset member password', 'members', member.id, `Password reset for ${member.memberCode}`);
    writeLocalStore(store);
    return;
  }
  try {
    await setDoc(doc(db, 'members', member.id, 'private', 'credentials'), {
      memberId: member.id,
      passwordSalt: salt,
      passwordHash: hash,
      updatedAt: nowIso,
    });
    await updateDoc(doc(db, 'members', member.id), {
      hasPassword: true,
      passwordUpdatedAt: nowIso,
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'Reset member password', 'members', member.id, `Password reset for ${member.memberCode}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `members/${member.id}/private/credentials`);
  }
}

export async function setMemberBlocked(
  actor: UserProfile,
  member: Member,
  blocked: boolean
): Promise<void> {
  if (actor.role !== 'admin') throw new Error('Only the gym owner can block or activate members.');
  const nextStatus = blocked ? 'inactive' : computeMembershipStatus(member.expiryDate, 7, false);
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.members = store.members.map((m) =>
      m.id === member.id ? { ...m, blocked, status: nextStatus } : m
    );
    appendLocalAudit(
      store,
      actor,
      blocked ? 'Blocked member account' : 'Activated member account',
      'members',
      member.id,
      member.memberCode
    );
    writeLocalStore(store);
    return;
  }
  try {
    await updateDoc(doc(db, 'members', member.id), {
      blocked,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await logAudit(
      actor,
      blocked ? 'Blocked member account' : 'Activated member account',
      'members',
      member.id,
      member.memberCode
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
  }
}

export async function toggleMemberActive(actor: UserProfile, member: Member): Promise<void> {
  await setMemberBlocked(actor, member, !(member.blocked || member.status === 'inactive'));
}

// Trainers CRUD
export async function saveTrainer(
  actor: UserProfile,
  input: {
    existing?: Trainer;
    fullName: string;
    email: string;
    mobile: string;
    specialization: string;
    schedule: string;
    shift: Trainer['shift'];
    status: 'active' | 'inactive';
    photoUrl?: string;
    userUid?: string;
    joinedDate: string;
    rating?: number;
  },
  existingCount: number
): Promise<void> {
  const isEdit = Boolean(input.existing);
  const id = input.existing?.id ?? makeId('trn');
  const payload: Record<string, unknown> = {
    id,
    trainerCode: input.existing?.trainerCode ?? makeTrainerCode(existingCount),
    userUid: sanitizeStr(input.userUid ?? input.existing?.userUid ?? '', FIELD_LIMITS.ID_MAX),
    fullName: sanitizeStr(input.fullName, FIELD_LIMITS.NAME_MAX),
    photoUrl: sanitizeStr(input.photoUrl ?? input.existing?.photoUrl ?? '', 500),
    email: sanitizeStr(input.email.toLowerCase(), FIELD_LIMITS.EMAIL_MAX),
    mobile: sanitizeStr(input.mobile, FIELD_LIMITS.PHONE_MAX),
    specialization: sanitizeStr(input.specialization, 120),
    schedule: sanitizeStr(input.schedule, FIELD_LIMITS.SCHEDULE_MAX),
    shift: input.shift,
    status: input.status,
    joinedDate: input.joinedDate,
    attendanceCount: input.existing?.attendanceCount ?? 0,
    lastCheckInDate: input.existing?.lastCheckInDate ?? '',
    rating: Math.min(5, Math.max(0, Number(input.rating ?? input.existing?.rating ?? 4.8))),
    updatedAt: serverTimestamp(),
  };
  if (!isCloudSession()) {
    const store = readLocalStore();
    const localTrainer: Trainer = {
      id,
      trainerCode: String(payload.trainerCode),
      userUid: String(payload.userUid),
      fullName: String(payload.fullName),
      photoUrl: String(payload.photoUrl),
      email: String(payload.email),
      mobile: String(payload.mobile),
      specialization: String(payload.specialization),
      schedule: String(payload.schedule),
      shift: input.shift,
      status: input.status,
      joinedDate: input.joinedDate,
      attendanceCount: Number(payload.attendanceCount),
      lastCheckInDate: String(payload.lastCheckInDate),
      rating: Number(payload.rating),
    };
    store.trainers = isEdit
      ? store.trainers.map((t) => (t.id === id ? localTrainer : t))
      : [localTrainer, ...store.trainers];
    appendLocalAudit(store, actor, isEdit ? 'Updated trainer' : 'Added trainer', 'trainers', id, localTrainer.fullName);
    writeLocalStore(store);
    return;
  }
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'trainers', id), payload);
    } else {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'trainers', id), payload);
    }
    await logAudit(actor, isEdit ? 'Updated trainer' : 'Added trainer', 'trainers', id, `${payload.fullName}`);
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, `trainers/${id}`);
  }
}

export async function markTrainerAttendance(actor: UserProfile, trainer: Trainer): Promise<'marked' | 'duplicate'> {
  const today = todayISO();
  if (trainer.lastCheckInDate === today) return 'duplicate';
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.trainers = store.trainers.map((t) =>
      t.id === trainer.id
        ? { ...t, attendanceCount: (t.attendanceCount ?? 0) + 1, lastCheckInDate: today }
        : t
    );
    appendLocalAudit(store, actor, 'Trainer check-in', 'trainers', trainer.id, `${trainer.fullName} checked in ${today}`);
    writeLocalStore(store);
    return 'marked';
  }
  try {
    await updateDoc(doc(db, 'trainers', trainer.id), {
      attendanceCount: (trainer.attendanceCount ?? 0) + 1,
      lastCheckInDate: today,
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'Trainer check-in', 'trainers', trainer.id, `${trainer.fullName} checked in ${today}`);
    return 'marked';
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `trainers/${trainer.id}`);
  }
}

export async function deleteTrainer(actor: UserProfile, trainer: Trainer): Promise<void> {
  if (actor.role !== 'admin') throw new Error('Only the gym owner can delete trainers.');
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.trainers = store.trainers.filter((t) => t.id !== trainer.id);
    appendLocalAudit(store, actor, 'Deleted trainer', 'trainers', trainer.id, trainer.fullName);
    writeLocalStore(store);
    return;
  }
  try {
    await deleteDoc(doc(db, 'trainers', trainer.id));
    await logAudit(actor, 'Deleted trainer', 'trainers', trainer.id, trainer.fullName);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `trainers/${trainer.id}`);
  }
}

// Plans CRUD
export async function savePlan(
  actor: UserProfile,
  input: {
    existing?: MembershipPlan;
    name: string;
    durationDays: number;
    price: number;
    benefits: string;
    category: MembershipPlan['category'];
    isActive: boolean;
  }
): Promise<void> {
  if (actor.role !== 'admin') throw new Error('Only the gym owner can manage membership plans.');
  const isEdit = Boolean(input.existing);
  const id = input.existing?.id ?? makeId('plan');
  const payload: Record<string, unknown> = {
    id,
    name: sanitizeStr(input.name, FIELD_LIMITS.PLAN_NAME_MAX),
    durationDays: Math.max(1, Math.min(3650, Math.round(input.durationDays))),
    price: Math.max(0, Math.min(1000000, Number(input.price))),
    benefits: sanitizeStr(input.benefits, FIELD_LIMITS.BENEFITS_MAX),
    category: input.category,
    isActive: input.isActive,
    updatedAt: serverTimestamp(),
  };
  if (!isCloudSession()) {
    const store = readLocalStore();
    const localPlan: MembershipPlan = {
      id,
      name: String(payload.name),
      durationDays: Number(payload.durationDays),
      price: Number(payload.price),
      benefits: String(payload.benefits),
      category: input.category,
      isActive: input.isActive,
    };
    store.plans = isEdit
      ? store.plans.map((p) => (p.id === id ? localPlan : p))
      : [...store.plans, localPlan];
    appendLocalAudit(store, actor, isEdit ? 'Updated plan' : 'Created plan', 'memberships', id, localPlan.name);
    writeLocalStore(store);
    return;
  }
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'membership_plans', id), payload);
    } else {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'membership_plans', id), payload);
    }
    await logAudit(actor, isEdit ? 'Updated plan' : 'Created plan', 'memberships', id, `${payload.name}`);
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, `membership_plans/${id}`);
  }
}

export async function deletePlan(actor: UserProfile, plan: MembershipPlan): Promise<void> {
  if (actor.role !== 'admin') throw new Error('Only the gym owner can delete membership plans.');
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.plans = store.plans.filter((p) => p.id !== plan.id);
    appendLocalAudit(store, actor, 'Deleted plan', 'memberships', plan.id, plan.name);
    writeLocalStore(store);
    return;
  }
  try {
    await deleteDoc(doc(db, 'membership_plans', plan.id));
    await logAudit(actor, 'Deleted plan', 'memberships', plan.id, plan.name);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `membership_plans/${plan.id}`);
  }
}

// Renew membership
export async function renewMemberPlan(
  actor: UserProfile,
  member: Member,
  plan: MembershipPlan,
  startDate: string,
  warningDays = 7
): Promise<void> {
  if (actor.role !== 'admin') throw new Error('Only the gym owner can renew memberships.');
  const endDate = addDaysISO(startDate, plan.durationDays);
  const status = computeMembershipStatus(endDate, warningDays, false);
  const msId = makeId('ms');
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.members = store.members.map((m) =>
      m.id === member.id
        ? { ...m, planId: plan.id, planName: plan.name, startDate, expiryDate: endDate, status }
        : m
    );
    store.memberships = [
      {
        id: msId,
        memberId: member.id,
        memberCode: member.memberCode,
        memberName: member.fullName,
        memberUserUid: member.userUid ?? '',
        planId: plan.id,
        planName: plan.name,
        price: plan.price,
        startDate,
        endDate,
        status: status === 'inactive' ? 'active' : status,
      },
      ...store.memberships,
    ];
    appendLocalAudit(store, actor, 'Renewed membership', 'memberships', member.id, `${member.memberCode} · ${plan.name} → ${endDate}`);
    writeLocalStore(store);
    return;
  }
  try {
    await updateDoc(doc(db, 'members', member.id), {
      planId: plan.id,
      planName: plan.name,
      startDate,
      expiryDate: endDate,
      status,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'memberships', msId), {
      id: msId,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? '',
      planId: plan.id,
      planName: plan.name,
      price: plan.price,
      startDate,
      endDate,
      status: status === 'inactive' ? 'active' : status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'Renewed membership', 'memberships', member.id, `${member.memberCode} · ${plan.name} → ${endDate}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `members/${member.id}`);
  }
}

// Attendance Check-In / Check-Out (deterministic doc ID prevents duplicate same-day check-in)
export async function recordCheckIn(
  actor: UserProfile,
  member: Member,
  method: AttendanceMethod,
  date = todayISO()
): Promise<{ status: 'checked_in' | 'duplicate' | 'expired' | 'inactive' | 'blocked' | 'forbidden'; record?: AttendanceRecord }> {
  if (actor.role === 'member' && actor.memberId !== member.id) {
    return { status: 'forbidden' };
  }
  if (member.blocked) return { status: 'blocked' };
  const liveStatus = member.status === 'inactive' ? 'inactive' : computeMembershipStatus(member.expiryDate, 7, false);
  if (liveStatus === 'inactive') return { status: 'inactive' };
  if (liveStatus === 'expired') return { status: 'expired' };

  const id = `${member.id}_${date}`;
  const serverTimestampISO = new Date().toISOString();
  if (!isCloudSession()) {
    const store = readLocalStore();
    const existing = store.attendance.find((a) => a.id === id);
    if (existing && existing.status === 'present') {
      return { status: 'duplicate', record: existing };
    }
    const checkInTime = currentTimeStr();
    const record: AttendanceRecord = {
      id,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? '',
      trainerId: member.trainerId ?? '',
      trainerUid: member.trainerUid ?? '',
      date,
      checkInTime,
      checkOutTime: '',
      method,
      status: 'present',
      recordedBy: actor.displayName || actor.email,
      serverTimestampISO,
    };
    store.attendance = [record, ...store.attendance.filter((a) => a.id !== id)];
    appendLocalAudit(store, actor, 'Member check-in', 'attendance', id, `${member.memberCode} via ${method.toUpperCase()} at ${checkInTime}`);
    writeLocalStore(store);
    return { status: 'checked_in', record };
  }
  const ref = doc(db, 'attendance', id);
  try {
    const existing = await getDoc(ref);
    if (existing.exists() && existing.data()?.status === 'present') {
      return { status: 'duplicate', record: existing.data() as AttendanceRecord };
    }
    const checkInTime = currentTimeStr();
    const payload = {
      id,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? '',
      trainerId: member.trainerId ?? '',
      trainerUid: member.trainerUid ?? '',
      date,
      checkInTime,
      checkOutTime: '',
      method,
      status: 'present' as const,
      recordedBy: actor.displayName || actor.email,
      serverTimestampISO,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    await logAudit(actor, 'Member check-in', 'attendance', id, `${member.memberCode} via ${method.toUpperCase()} at ${checkInTime}`);
    const saved = await getDoc(ref);
    return { status: 'checked_in', record: saved.data() as AttendanceRecord };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `attendance/${id}`);
  }
}

export async function recordCheckOut(actor: UserProfile, record: AttendanceRecord): Promise<void> {
  if (actor.role === 'member' && actor.memberId !== record.memberId) {
    throw new Error('You can only check out your own attendance.');
  }
  const outTime = currentTimeStr();
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.attendance = store.attendance.map((a) =>
      a.id === record.id ? { ...a, checkOutTime: outTime } : a
    );
    appendLocalAudit(store, actor, 'Member check-out', 'attendance', record.id, `${record.memberCode} at ${outTime}`);
    writeLocalStore(store);
    return;
  }
  try {
    await updateDoc(doc(db, 'attendance', record.id), {
      checkOutTime: outTime,
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'Member check-out', 'attendance', record.id, `${record.memberCode} at ${outTime}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `attendance/${record.id}`);
  }
}

export async function markMemberAbsent(actor: UserProfile, member: Member, date = todayISO()): Promise<void> {
  if (actor.role === 'member') throw new Error('Members cannot mark absent status.');
  const id = `${member.id}_${date}`;
  const serverTimestampISO = new Date().toISOString();
  if (!isCloudSession()) {
    const store = readLocalStore();
    const record: AttendanceRecord = {
      id,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? '',
      trainerId: member.trainerId ?? '',
      trainerUid: member.trainerUid ?? '',
      date,
      checkInTime: '',
      checkOutTime: '',
      method: actor.role === 'trainer' ? 'trainer' : 'admin',
      status: 'absent',
      recordedBy: actor.displayName || actor.email,
      serverTimestampISO,
    };
    store.attendance = [record, ...store.attendance.filter((a) => a.id !== id)];
    appendLocalAudit(store, actor, 'Marked absent', 'attendance', id, `${member.memberCode} on ${date}`);
    writeLocalStore(store);
    return;
  }
  try {
    await setDoc(doc(db, 'attendance', id), {
      id,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? '',
      trainerId: member.trainerId ?? '',
      trainerUid: member.trainerUid ?? '',
      date,
      checkInTime: '',
      checkOutTime: '',
      method: actor.role === 'trainer' ? 'trainer' : 'admin',
      status: 'absent',
      recordedBy: actor.displayName || actor.email,
      serverTimestampISO,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'Marked absent', 'attendance', id, `${member.memberCode} on ${date}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendance/${id}`);
  }
}

// Owner-only manual attendance correction
export async function correctAttendanceRecord(
  actor: UserProfile,
  member: Member,
  date: string,
  input: {
    status: AttendanceStatus;
    checkInTime: string;
    checkOutTime: string;
    note: string;
  }
): Promise<void> {
  if (actor.role !== 'admin') {
    throw new Error('Only the gym owner can correct attendance records.');
  }
  const id = `${member.id}_${date}`;
  const cleanIn = sanitizeStr(input.checkInTime, 16);
  const cleanOut = sanitizeStr(input.checkOutTime, 16);
  const cleanNote = sanitizeStr(input.note, FIELD_LIMITS.CORRECTION_NOTE_MAX);
  const correctedBy = sanitizeStr(actor.displayName || actor.email, FIELD_LIMITS.ID_MAX);
  const serverTimestampISO = new Date().toISOString();

  if (!isCloudSession()) {
    const store = readLocalStore();
    const record: AttendanceRecord = {
      id,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? '',
      trainerId: member.trainerId ?? '',
      trainerUid: member.trainerUid ?? '',
      date,
      checkInTime: input.status === 'present' ? cleanIn : '',
      checkOutTime: input.status === 'present' ? cleanOut : '',
      method: 'admin',
      status: input.status,
      recordedBy: correctedBy,
      serverTimestampISO,
      corrected: true,
      correctedBy,
      correctedNote: cleanNote,
    };
    store.attendance = [record, ...store.attendance.filter((a) => a.id !== id)];
    appendLocalAudit(
      store,
      actor,
      'Corrected attendance',
      'attendance',
      id,
      `${member.memberCode} (${date}) → ${input.status}${cleanNote ? ` · ${cleanNote}` : ''}`
    );
    writeLocalStore(store);
    return;
  }
  try {
    const ref = doc(db, 'attendance', id);
    const existingSnap = await getDoc(ref);
    const basePayload = {
      id,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? '',
      trainerId: member.trainerId ?? '',
      trainerUid: member.trainerUid ?? '',
      date,
      checkInTime: input.status === 'present' ? cleanIn : '',
      checkOutTime: input.status === 'present' ? cleanOut : '',
      method: 'admin' as const,
      status: input.status,
      recordedBy: correctedBy,
      serverTimestampISO,
      corrected: true,
      correctedBy,
      correctedNote: cleanNote,
      updatedAt: serverTimestamp(),
    };
    if (existingSnap.exists()) {
      await updateDoc(ref, basePayload);
    } else {
      await setDoc(ref, { ...basePayload, createdAt: serverTimestamp() });
    }
    await logAudit(
      actor,
      'Corrected attendance',
      'attendance',
      id,
      `${member.memberCode} (${date}) → ${input.status}${cleanNote ? ` · ${cleanNote}` : ''}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendance/${id}`);
  }
}

// Owner-only attendance entry deletion
export async function deleteAttendanceRecord(
  actor: UserProfile,
  record: AttendanceRecord
): Promise<void> {
  if (actor.role !== 'admin') {
    throw new Error('Only the gym owner can delete attendance records.');
  }
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.attendance = store.attendance.filter((a) => a.id !== record.id);
    appendLocalAudit(
      store,
      actor,
      'Deleted attendance',
      'attendance',
      record.id,
      `${record.memberCode} (${record.date})`
    );
    writeLocalStore(store);
    return;
  }
  try {
    await deleteDoc(doc(db, 'attendance', record.id));
    await logAudit(actor, 'Deleted attendance', 'attendance', record.id, `${record.memberCode} (${record.date})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `attendance/${record.id}`);
  }
}

// Payments (only Admin can mark verified)
export async function recordPayment(
  actor: UserProfile,
  input: {
    member: Member;
    planId?: string;
    planName: string;
    amount: number;
    paymentDate: string;
    method: Payment['method'];
    transactionRef: string;
    status: Payment['status'];
    notes?: string;
  }
): Promise<Payment> {
  const id = makeId('pay');
  const receiptNumber = makeReceiptNumber();
  const finalStatus: Payment['status'] = actor.role === 'admin' ? input.status : 'pending';
  const payload = {
    id,
    receiptNumber,
    memberId: input.member.id,
    memberCode: input.member.memberCode,
    memberName: input.member.fullName,
    memberUserUid: input.member.userUid ?? '',
    planId: input.planId ?? input.member.planId,
    planName: sanitizeStr(input.planName, FIELD_LIMITS.PLAN_NAME_MAX),
    amount: Number(input.amount),
    paymentDate: input.paymentDate,
    method: input.method,
    transactionRef: sanitizeStr(input.transactionRef || 'MANUAL', FIELD_LIMITS.TX_REF_MAX),
    status: finalStatus,
    verifiedBy: finalStatus === 'verified' ? sanitizeStr(actor.displayName || actor.email, FIELD_LIMITS.ID_MAX) : '',
    notes: sanitizeStr(input.notes ?? '', FIELD_LIMITS.NOTES_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (!isCloudSession()) {
    const store = readLocalStore();
    const localPayment: Payment = {
      id,
      receiptNumber,
      memberId: input.member.id,
      memberCode: input.member.memberCode,
      memberName: input.member.fullName,
      memberUserUid: input.member.userUid ?? '',
      planId: input.planId ?? input.member.planId,
      planName: String(payload.planName),
      amount: Number(input.amount),
      paymentDate: input.paymentDate,
      method: input.method,
      transactionRef: String(payload.transactionRef),
      status: finalStatus,
      verifiedBy: String(payload.verifiedBy),
      notes: String(payload.notes),
    };
    store.payments = [localPayment, ...store.payments];
    if (finalStatus === 'verified') {
      store.notifications = [
        {
          id: makeId('ntf'),
          title: `Payment verified · ${receiptNumber}`,
          message: `${input.member.fullName} paid ${input.amount} for ${input.planName}.`,
          type: 'payment_success',
          targetRole: 'member',
          targetMemberUid: input.member.userUid ?? '',
          targetMemberId: input.member.id,
          isRead: false,
        },
        ...store.notifications,
      ];
    }
    appendLocalAudit(store, actor, `Recorded payment (${finalStatus})`, 'payments', id, `${receiptNumber} · ${input.member.memberCode} · ${input.amount}`);
    writeLocalStore(store);
    return localPayment;
  }

  try {
    await setDoc(doc(db, 'payments', id), payload);
    if (finalStatus === 'verified') {
      await createNotification({
        title: `Payment verified · ${receiptNumber}`,
        message: `${input.member.fullName} paid ${input.amount} for ${input.planName}.`,
        type: 'payment_success',
        targetRole: 'member',
        targetMemberUid: input.member.userUid ?? '',
        targetMemberId: input.member.id,
      });
    }
    await logAudit(actor, `Recorded payment (${finalStatus})`, 'payments', id, `${receiptNumber} · ${input.member.memberCode} · ${input.amount}`);
    const saved = await getDoc(doc(db, 'payments', id));
    return saved.data() as Payment;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `payments/${id}`);
  }
}

export async function confirmPaymentStatus(
  actor: UserProfile,
  payment: Payment,
  nextStatus: 'verified' | 'failed'
): Promise<void> {
  if (actor.role !== 'admin') throw new Error('Only the gym owner can verify or reject payments.');
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.payments = store.payments.map((p) =>
      p.id === payment.id
        ? {
            ...p,
            status: nextStatus,
            verifiedBy: nextStatus === 'verified' ? sanitizeStr(actor.displayName || actor.email, FIELD_LIMITS.ID_MAX) : '',
          }
        : p
    );
    if (nextStatus === 'verified') {
      store.notifications = [
        {
          id: makeId('ntf'),
          title: `Payment confirmed · ${payment.receiptNumber}`,
          message: `Your payment of ${payment.amount} for ${payment.planName} has been verified.`,
          type: 'payment_success',
          targetRole: 'member',
          targetMemberUid: payment.memberUserUid ?? '',
          targetMemberId: payment.memberId,
          isRead: false,
        },
        ...store.notifications,
      ];
    }
    appendLocalAudit(store, actor, `Payment ${nextStatus}`, 'payments', payment.id, `${payment.receiptNumber} · ${payment.memberCode}`);
    writeLocalStore(store);
    return;
  }
  try {
    await updateDoc(doc(db, 'payments', payment.id), {
      status: nextStatus,
      verifiedBy: nextStatus === 'verified' ? sanitizeStr(actor.displayName || actor.email, FIELD_LIMITS.ID_MAX) : '',
      updatedAt: serverTimestamp(),
    });
    if (nextStatus === 'verified') {
      await createNotification({
        title: `Payment confirmed · ${payment.receiptNumber}`,
        message: `Your payment of ${payment.amount} for ${payment.planName} has been verified.`,
        type: 'payment_success',
        targetRole: 'member',
        targetMemberUid: payment.memberUserUid ?? '',
        targetMemberId: payment.memberId,
      });
    }
    await logAudit(actor, `Payment ${nextStatus}`, 'payments', payment.id, `${payment.receiptNumber} · ${payment.memberCode}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payments/${payment.id}`);
  }
}

// Notifications
export async function createNotification(input: {
  title: string;
  message: string;
  type: AppNotification['type'];
  targetRole: AppNotification['targetRole'];
  targetMemberUid?: string;
  targetMemberId?: string;
}): Promise<void> {
  const id = makeId('ntf');
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.notifications = [
      {
        id,
        title: sanitizeStr(input.title, FIELD_LIMITS.NOTIF_TITLE_MAX),
        message: sanitizeStr(input.message, FIELD_LIMITS.NOTIF_MSG_MAX),
        type: input.type,
        targetRole: input.targetRole,
        targetMemberUid: sanitizeStr(input.targetMemberUid ?? '', FIELD_LIMITS.ID_MAX),
        targetMemberId: sanitizeStr(input.targetMemberId ?? '', FIELD_LIMITS.ID_MAX),
        isRead: false,
      },
      ...store.notifications,
    ];
    writeLocalStore(store);
    return;
  }
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      title: sanitizeStr(input.title, FIELD_LIMITS.NOTIF_TITLE_MAX),
      message: sanitizeStr(input.message, FIELD_LIMITS.NOTIF_MSG_MAX),
      type: input.type,
      targetRole: input.targetRole,
      targetMemberUid: sanitizeStr(input.targetMemberUid ?? '', FIELD_LIMITS.ID_MAX),
      targetMemberId: sanitizeStr(input.targetMemberId ?? '', FIELD_LIMITS.ID_MAX),
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.notifications = store.notifications.map((n) => (n.id === notifId ? { ...n, isRead: true } : n));
    writeLocalStore(store);
    return;
  }
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function deleteNotification(notifId: string): Promise<void> {
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.notifications = store.notifications.filter((n) => n.id !== notifId);
    writeLocalStore(store);
    return;
  }
  try {
    await deleteDoc(doc(db, 'notifications', notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notifId}`);
  }
}

// Gym Settings
export async function saveGymSettings(actor: UserProfile, settings: Omit<GymSettings, 'id' | 'updatedAt'>): Promise<void> {
  if (actor.role !== 'admin') throw new Error('Only the gym owner can update gym settings.');
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.settings = {
      id: 'main',
      gymName: sanitizeStr(settings.gymName, 80),
      tagline: sanitizeStr(settings.tagline, FIELD_LIMITS.TAGLINE_MAX),
      phone: sanitizeStr(settings.phone, 32),
      email: sanitizeStr(settings.email, FIELD_LIMITS.EMAIL_MAX),
      address: sanitizeStr(settings.address, FIELD_LIMITS.ADDRESS_MAX),
      currency: sanitizeStr(settings.currency, 8),
      expiryWarningDays: Math.min(90, Math.max(1, Math.round(settings.expiryWarningDays))),
      whatsappEnabled: settings.whatsappEnabled,
      whatsappNumber: sanitizeStr(settings.whatsappNumber ?? '', 32),
    };
    appendLocalAudit(store, actor, 'Updated gym settings', 'settings', 'main', store.settings.gymName);
    writeLocalStore(store);
    return;
  }
  try {
    await setDoc(doc(db, 'gym_settings', 'main'), {
      id: 'main',
      gymName: sanitizeStr(settings.gymName, 80),
      tagline: sanitizeStr(settings.tagline, FIELD_LIMITS.TAGLINE_MAX),
      phone: sanitizeStr(settings.phone, 32),
      email: sanitizeStr(settings.email, FIELD_LIMITS.EMAIL_MAX),
      address: sanitizeStr(settings.address, FIELD_LIMITS.ADDRESS_MAX),
      currency: sanitizeStr(settings.currency, 8),
      expiryWarningDays: Math.min(90, Math.max(1, Math.round(settings.expiryWarningDays))),
      whatsappEnabled: settings.whatsappEnabled,
      whatsappNumber: sanitizeStr(settings.whatsappNumber ?? '', 32),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'Updated gym settings', 'settings', 'main', settings.gymName);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'gym_settings/main');
  }
}
