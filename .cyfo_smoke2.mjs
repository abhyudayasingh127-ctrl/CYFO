// <define:import.meta.env>
var define_import_meta_env_default = { BASE_URL: "/" };

// .cyfo_smoke2.ts
import assert from "node:assert/strict";

// src/lib/db.ts
import {
  collection,
  deleteDoc,
  doc as doc2,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from "firebase/firestore";

// src/lib/firebase.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { doc, getDocFromServer, getFirestore } from "firebase/firestore";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "red-voyage-s4flp",
  appId: "1:127828862228:web:515a9d8102cd4836bfce01",
  apiKey: "AIzaSyBUYUroJN2gLDg1k2OxVjzxPJFrryX-Ve8",
  authDomain: "red-voyage-s4flp.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-e6505b5d-ac5e-460b-92b8-e3ed8423d72a",
  storageBucket: "red-voyage-s4flp.firebasestorage.app",
  messagingSenderId: "127828862228",
  measurementId: "",
  oAuthClientId: "127828862228-62c7ld9k4vce8s6m9n04u8lf4ojmpbeq.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/lib/firebase.ts
var app = getApps().length ? getApp() : initializeApp(firebase_applet_config_default);
var auth = getAuth(app);
var db = getFirestore(app, firebase_applet_config_default.firestoreDatabaseId);
var googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email
      })) || []
    },
    operationType,
    path
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
void testConnection();

// src/lib/utils.ts
function assetUrl(path) {
  const base = define_import_meta_env_default.BASE_URL || "/";
  const clean = path.startsWith("/") ? path.slice(1) : path;
  return `${base.endsWith("/") ? base : base + "/"}${clean}`;
}
var CYFO_IMAGES = {
  loginHero: assetUrl("src/assets/images/cyfo_login_hero_1798568705526.jpg"),
  trainerMale: assetUrl("src/assets/images/cyfo_trainer_male_1798568706608.jpg"),
  trainerFemale: assetUrl("src/assets/images/cyfo_trainer_female_1798568706536.jpg"),
  adminAvatar: assetUrl("src/assets/images/cyfo_admin_avatar_1798568705608.jpg")
};
function todayISO() {
  const d = /* @__PURE__ */ new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function currentTimeStr() {
  const d = /* @__PURE__ */ new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function addDaysISO(dateISO, days) {
  const parts = dateISO.split("-").map(Number);
  const d = new Date(Date.UTC(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function daysBetweenISO(fromISO, toISO) {
  const a = (/* @__PURE__ */ new Date(`${fromISO}T00:00:00Z`)).getTime();
  const b = (/* @__PURE__ */ new Date(`${toISO}T00:00:00Z`)).getTime();
  return Math.round((b - a) / 864e5);
}
function computeMembershipStatus(expiryDate, warningDays = 7, inactive = false) {
  if (inactive) return "inactive";
  const remaining = daysBetweenISO(todayISO(), expiryDate);
  if (remaining < 0) return "expired";
  if (remaining <= warningDays) return "expiring_soon";
  return "active";
}
function makeId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, "");
}
function makeQrToken() {
  return `${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
}
function sanitizeStr(value, maxLen) {
  return value.trim().slice(0, maxLen);
}

// src/lib/localStore.ts
var STORAGE_KEY = "cyfo_local_store_v1";
function createDefaultSettings() {
  return {
    id: "main",
    gymName: "CYFO Performance Club",
    tagline: "Train Smart. Track Progress. Stay Strong.",
    phone: "+91 98765 43210",
    email: "desk@cyfogym.com",
    address: "42 Horizon Boulevard, Indiranagar, Bengaluru 560038",
    currency: "INR",
    expiryWarningDays: 7,
    whatsappEnabled: true,
    whatsappNumber: "919876543210"
  };
}
function createDefaultLocalProfile() {
  return {
    uid: "local_owner",
    email: "local@cyfo.app",
    displayName: "CYFO Owner",
    photoUrl: "",
    role: "admin",
    status: "active"
  };
}
function createEmptyStore() {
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
    seeded: false
  };
}
function readLocalStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyStore();
    const parsed = JSON.parse(raw);
    const creds = parsed.credentials && typeof parsed.credentials === "object" ? parsed.credentials : {};
    const members = Array.isArray(parsed.members) ? parsed.members.map((m) => ({
      ...m,
      hasPassword: Boolean(m.hasPassword || creds[m.id]?.passwordHash),
      blocked: Boolean(m.blocked)
    })) : [];
    return {
      profile: { ...createDefaultLocalProfile(), ...parsed.profile ?? {} },
      plans: Array.isArray(parsed.plans) ? parsed.plans : [],
      trainers: Array.isArray(parsed.trainers) ? parsed.trainers : [],
      members,
      medical: parsed.medical && typeof parsed.medical === "object" ? parsed.medical : {},
      credentials: creds,
      ownerAuth: parsed.ownerAuth && typeof parsed.ownerAuth === "object" && parsed.ownerAuth.passwordHash ? parsed.ownerAuth : null,
      memberships: Array.isArray(parsed.memberships) ? parsed.memberships : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      settings: { ...createDefaultSettings(), ...parsed.settings ?? {} },
      seeded: Boolean(parsed.seeded)
    };
  } catch {
    return createEmptyStore();
  }
}
function writeLocalStore(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn("Could not save local store:", err);
  }
}
function getLocalWorkspaceData(scope) {
  const store = readLocalStore();
  const warnDays = store.settings?.expiryWarningDays ?? 7;
  const normalizedMembers = store.members.map((m) => ({
    ...m,
    hasPassword: Boolean(m.hasPassword || store.credentials[m.id]?.passwordHash),
    blocked: Boolean(m.blocked),
    status: m.status === "inactive" ? "inactive" : computeMembershipStatus(m.expiryDate, warnDays, false)
  }));
  const allAttendance = [...store.attendance].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const allPayments = [...store.payments].sort((a, b) => (b.paymentDate || "").localeCompare(a.paymentDate || ""));
  if (scope?.role === "member" && scope.memberId) {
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
        (n) => n.targetRole === "all" || n.targetMemberId === scope.memberId
      ),
      auditLogs: [],
      settings: store.settings,
      seeded: store.seeded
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
    seeded: store.seeded
  };
}
function appendLocalAudit(store, actor, action, module, entityId, details) {
  const entry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: action.slice(0, 80),
    module: module.slice(0, 48),
    entityId: entityId.slice(0, 128),
    details: details.slice(0, 400)
  };
  store.auditLogs = [entry, ...store.auditLogs].slice(0, 150);
}

// src/lib/crypto.ts
var PBKDF2_ITERATIONS = 1e5;
var SALT_BYTES = 16;
var HASH_BITS = 256;
function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
function hexToBytes(hex) {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}
function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}
async function hashPassword(password, saltHex) {
  const encoder = new TextEncoder();
  const saltBytes = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256"
    },
    keyMaterial,
    HASH_BITS
  );
  return {
    salt: bytesToHex(saltBytes),
    hash: bytesToHex(new Uint8Array(derived))
  };
}
async function verifyPassword(password, saltHex, expectedHashHex) {
  if (!password || !saltHex || !expectedHashHex) return false;
  const { hash } = await hashPassword(password, saltHex);
  return constantTimeEqual(hexToBytes(hash), hexToBytes(expectedHashHex));
}

// src/types/cyfo.ts
var FIELD_LIMITS = {
  ID_MAX: 128,
  NAME_MAX: 120,
  EMAIL_MAX: 160,
  PHONE_MAX: 24,
  ADDRESS_MAX: 300,
  GOALS_MAX: 400,
  MEDICAL_MAX: 1500,
  ALLERGIES_MAX: 400,
  PLAN_NAME_MAX: 80,
  BENEFITS_MAX: 600,
  NOTES_MAX: 300,
  NOTIF_TITLE_MAX: 120,
  NOTIF_MSG_MAX: 600,
  DETAILS_MAX: 400,
  TX_REF_MAX: 80,
  SCHEDULE_MAX: 200,
  TAGLINE_MAX: 160,
  CORRECTION_NOTE_MAX: 300,
  PASSWORD_MIN: 4,
  PASSWORD_MAX: 72
};
var CODE_PATTERN = /^[A-Z0-9_-]+$/;

// src/lib/db.ts
var isCloudSession = () => Boolean(auth.currentUser);
async function logAudit(actor, action, module, entityId, details) {
  if (!isCloudSession()) {
    const store = readLocalStore();
    appendLocalAudit(store, actor, action, module, entityId, details);
    writeLocalStore(store);
    return;
  }
  const id = makeId("log");
  const path = "audit_logs";
  try {
    await setDoc(doc2(db, path, id), {
      id,
      actorUid: actor.uid,
      actorEmail: sanitizeStr(actor.email, FIELD_LIMITS.EMAIL_MAX),
      actorRole: actor.role,
      action: sanitizeStr(action, 80),
      module: sanitizeStr(module, 48),
      entityId: sanitizeStr(entityId, FIELD_LIMITS.ID_MAX),
      details: sanitizeStr(details, FIELD_LIMITS.DETAILS_MAX),
      createdAt: serverTimestamp()
    });
  } catch (error) {
    console.warn("Audit log write skipped:", error);
  }
}
var DEFAULT_OWNER_CREDENTIAL = {
  passwordSalt: "3cdc221c57a38a3fe67ab62bbf683a59",
  passwordHash: "10192b7bd20d29c6619573319e9fb3ae05f771eca1ba0740c834c03f49950bdc"
};
async function verifyLocalOwnerPassword(password) {
  const raw = password;
  if (!raw) {
    throw new Error("Enter the owner password.");
  }
  const store = readLocalStore();
  const activeCred = store.ownerAuth?.isCustom && store.ownerAuth.passwordHash && store.ownerAuth.passwordSalt ? store.ownerAuth : DEFAULT_OWNER_CREDENTIAL;
  const ok = await verifyPassword(raw, activeCred.passwordSalt, activeCred.passwordHash);
  if (!ok) {
    throw new Error("Incorrect owner password. Access denied.");
  }
  return store.profile;
}
async function changeLocalOwnerPassword(actor, currentPassword, nextPassword) {
  if (actor.role !== "admin") throw new Error("Only the owner can change the owner password.");
  const trimmedNext = nextPassword.trim();
  if (trimmedNext.length < FIELD_LIMITS.PASSWORD_MIN || trimmedNext.length > FIELD_LIMITS.PASSWORD_MAX) {
    throw new Error(`New password must be ${FIELD_LIMITS.PASSWORD_MIN}\u2013${FIELD_LIMITS.PASSWORD_MAX} characters.`);
  }
  const store = readLocalStore();
  const activeCred = store.ownerAuth?.isCustom && store.ownerAuth.passwordHash && store.ownerAuth.passwordSalt ? store.ownerAuth : DEFAULT_OWNER_CREDENTIAL;
  const ok = await verifyPassword(currentPassword, activeCred.passwordSalt, activeCred.passwordHash);
  if (!ok) throw new Error("Current owner password is incorrect.");
  const { salt, hash } = await hashPassword(trimmedNext);
  store.ownerAuth = {
    passwordSalt: salt,
    passwordHash: hash,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    isCustom: true
  };
  appendLocalAudit(store, actor, "Changed owner password", "settings", "owner", "Owner login password updated.");
  writeLocalStore(store);
}
function suggestMemberIdFromName(fullName, existingCodes) {
  const baseRaw = fullName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24);
  const base = baseRaw.length >= 3 ? baseRaw : baseRaw ? `${baseRaw}gym` : "member";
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
function checkMemberIdAvailability(memberCodeInput) {
  const clean = memberCodeInput.trim().replace(/\s+/g, "");
  const upper = clean.toUpperCase();
  const valid = upper.length >= 3 && upper.length <= 32 && CODE_PATTERN.test(upper);
  const existingCodes = readLocalStore().members.map((m) => m.memberCode);
  const taken = existingCodes.some((c) => c.toUpperCase() === upper);
  return {
    valid,
    available: valid && !taken,
    normalized: clean.toLowerCase(),
    suggestion: taken ? suggestMemberIdFromName(clean, existingCodes) : clean.toLowerCase()
  };
}
async function registerMemberSelf(input) {
  const fullName = sanitizeStr(input.fullName, FIELD_LIMITS.NAME_MAX);
  const mobile = sanitizeStr(input.mobile, FIELD_LIMITS.PHONE_MAX);
  const cleanId = input.memberCode.trim().replace(/\s+/g, "");
  const memberCodeUpper = cleanId.toUpperCase();
  const password = input.password;
  const confirmPassword = input.confirmPassword;
  if (fullName.length < 2) {
    throw new Error("Please enter your full name.");
  }
  const digitCount = mobile.replace(/\D/g, "").length;
  if (digitCount < 6) {
    throw new Error("Please enter a valid mobile number.");
  }
  if (memberCodeUpper.length < 3 || memberCodeUpper.length > 32 || !CODE_PATTERN.test(memberCodeUpper)) {
    throw new Error('Member ID must be 3\u201332 characters using letters, numbers, "-" or "_".');
  }
  if (password.length < FIELD_LIMITS.PASSWORD_MIN || password.length > FIELD_LIMITS.PASSWORD_MAX) {
    throw new Error(`Password must be ${FIELD_LIMITS.PASSWORD_MIN}\u2013${FIELD_LIMITS.PASSWORD_MAX} characters.`);
  }
  if (password !== confirmPassword) {
    throw new Error("Passwords do not match.");
  }
  const store = readLocalStore();
  const duplicate = store.members.find((m) => m.memberCode.toUpperCase() === memberCodeUpper);
  if (duplicate) {
    const suggestion = suggestMemberIdFromName(cleanId, store.members.map((m) => m.memberCode));
    throw new Error(`Member ID "${cleanId}" is already taken. Try "${suggestion}" instead.`);
  }
  const { salt, hash } = await hashPassword(password);
  const id = makeId("mem");
  const today = todayISO();
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const defaultPlan = store.plans.find((p) => p.isActive) ?? store.plans[0];
  const durationDays = defaultPlan?.durationDays ?? 30;
  const expiryDate = addDaysISO(today, durationDays);
  const member = {
    id,
    memberCode: memberCodeUpper,
    userUid: "",
    fullName,
    photoUrl: "",
    mobile,
    email: `${cleanId.toLowerCase()}@member.cyfo.local`,
    dob: "",
    address: "",
    emergencyContact: "",
    joiningDate: today,
    planId: defaultPlan?.id ?? "general",
    planName: defaultPlan?.name ?? "General Membership",
    startDate: today,
    expiryDate,
    status: "active",
    trainerId: "",
    trainerUid: "",
    trainerName: "",
    fitnessGoals: "",
    qrToken: makeQrToken(),
    blocked: false,
    hasPassword: true,
    passwordUpdatedAt: nowIso
  };
  store.members = [member, ...store.members];
  store.credentials[id] = {
    memberId: id,
    passwordSalt: salt,
    passwordHash: hash,
    updatedAt: nowIso
  };
  store.notifications = [
    {
      id: makeId("ntf"),
      title: sanitizeStr(`New member registered: ${fullName}`, FIELD_LIMITS.NOTIF_TITLE_MAX),
      message: sanitizeStr(`Self-registered with Member ID ${cleanId.toLowerCase()} (${mobile}).`, FIELD_LIMITS.NOTIF_MSG_MAX),
      type: "new_member",
      targetRole: "admin",
      targetMemberUid: "",
      targetMemberId: id,
      isRead: false
    },
    ...store.notifications
  ];
  const userProfile = {
    uid: `mem_auth_${id}`,
    email: member.email,
    displayName: member.fullName,
    photoUrl: "",
    role: "member",
    memberId: id,
    status: "active"
  };
  appendLocalAudit(store, userProfile, "Self-registered member", "members", id, `${fullName} (${cleanId.toLowerCase()})`);
  writeLocalStore(store);
  return { user: userProfile, member };
}
async function authenticateMemberByIdPassword(memberCodeInput, passwordInput) {
  const code = memberCodeInput.trim().toUpperCase();
  const password = passwordInput;
  if (!code || !password) {
    throw new Error("Enter both Member ID and password.");
  }
  const store = readLocalStore();
  const member = store.members.find((m) => m.memberCode.toUpperCase() === code);
  if (!member) {
    throw new Error("Invalid Member ID or password.");
  }
  if (member.blocked) {
    throw new Error("Your account has been blocked by the gym owner. Please contact the desk.");
  }
  if (member.status === "inactive") {
    throw new Error("Your account is inactive. Please contact the gym owner.");
  }
  const cred = store.credentials[member.id];
  if (!cred?.passwordHash || !cred.passwordSalt) {
    throw new Error("Password has not been set for this Member ID yet. Contact the gym owner.");
  }
  const valid = await verifyPassword(password, cred.passwordSalt, cred.passwordHash);
  if (!valid) {
    throw new Error("Invalid Member ID or password.");
  }
  const userProfile = {
    uid: `mem_auth_${member.id}`,
    email: member.email,
    displayName: member.fullName,
    photoUrl: member.photoUrl,
    role: "member",
    memberId: member.id,
    status: "active"
  };
  return { user: userProfile, member };
}
async function resetMemberPassword(actor, member, newPassword) {
  if (actor.role !== "admin") throw new Error("Only the gym owner can reset member passwords.");
  const trimmed = newPassword.trim();
  if (trimmed.length < FIELD_LIMITS.PASSWORD_MIN || trimmed.length > FIELD_LIMITS.PASSWORD_MAX) {
    throw new Error(`Password must be ${FIELD_LIMITS.PASSWORD_MIN}\u2013${FIELD_LIMITS.PASSWORD_MAX} characters.`);
  }
  const { salt, hash } = await hashPassword(trimmed);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.credentials[member.id] = {
      memberId: member.id,
      passwordSalt: salt,
      passwordHash: hash,
      updatedAt: nowIso
    };
    store.members = store.members.map(
      (m) => m.id === member.id ? { ...m, hasPassword: true, passwordUpdatedAt: nowIso } : m
    );
    appendLocalAudit(store, actor, "Reset member password", "members", member.id, `Password reset for ${member.memberCode}`);
    writeLocalStore(store);
    return;
  }
  try {
    await setDoc(doc2(db, "members", member.id, "private", "credentials"), {
      memberId: member.id,
      passwordSalt: salt,
      passwordHash: hash,
      updatedAt: nowIso
    });
    await updateDoc(doc2(db, "members", member.id), {
      hasPassword: true,
      passwordUpdatedAt: nowIso,
      updatedAt: serverTimestamp()
    });
    await logAudit(actor, "Reset member password", "members", member.id, `Password reset for ${member.memberCode}`);
  } catch (error) {
    handleFirestoreError(error, "write" /* WRITE */, `members/${member.id}/private/credentials`);
  }
}
async function setMemberBlocked(actor, member, blocked) {
  if (actor.role !== "admin") throw new Error("Only the gym owner can block or activate members.");
  const nextStatus = blocked ? "inactive" : computeMembershipStatus(member.expiryDate, 7, false);
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.members = store.members.map(
      (m) => m.id === member.id ? { ...m, blocked, status: nextStatus } : m
    );
    appendLocalAudit(
      store,
      actor,
      blocked ? "Blocked member account" : "Activated member account",
      "members",
      member.id,
      member.memberCode
    );
    writeLocalStore(store);
    return;
  }
  try {
    await updateDoc(doc2(db, "members", member.id), {
      blocked,
      status: nextStatus,
      updatedAt: serverTimestamp()
    });
    await logAudit(
      actor,
      blocked ? "Blocked member account" : "Activated member account",
      "members",
      member.id,
      member.memberCode
    );
  } catch (error) {
    handleFirestoreError(error, "update" /* UPDATE */, `members/${member.id}`);
  }
}
async function savePlan(actor, input) {
  if (actor.role !== "admin") throw new Error("Only the gym owner can manage membership plans.");
  const isEdit = Boolean(input.existing);
  const id = input.existing?.id ?? makeId("plan");
  const payload = {
    id,
    name: sanitizeStr(input.name, FIELD_LIMITS.PLAN_NAME_MAX),
    durationDays: Math.max(1, Math.min(3650, Math.round(input.durationDays))),
    price: Math.max(0, Math.min(1e6, Number(input.price))),
    benefits: sanitizeStr(input.benefits, FIELD_LIMITS.BENEFITS_MAX),
    category: input.category,
    isActive: input.isActive,
    updatedAt: serverTimestamp()
  };
  if (!isCloudSession()) {
    const store = readLocalStore();
    const localPlan = {
      id,
      name: String(payload.name),
      durationDays: Number(payload.durationDays),
      price: Number(payload.price),
      benefits: String(payload.benefits),
      category: input.category,
      isActive: input.isActive
    };
    store.plans = isEdit ? store.plans.map((p) => p.id === id ? localPlan : p) : [...store.plans, localPlan];
    appendLocalAudit(store, actor, isEdit ? "Updated plan" : "Created plan", "memberships", id, localPlan.name);
    writeLocalStore(store);
    return;
  }
  try {
    if (isEdit) {
      await updateDoc(doc2(db, "membership_plans", id), payload);
    } else {
      payload.createdAt = serverTimestamp();
      await setDoc(doc2(db, "membership_plans", id), payload);
    }
    await logAudit(actor, isEdit ? "Updated plan" : "Created plan", "memberships", id, `${payload.name}`);
  } catch (error) {
    handleFirestoreError(error, isEdit ? "update" /* UPDATE */ : "create" /* CREATE */, `membership_plans/${id}`);
  }
}
async function recordCheckIn(actor, member, method, date = todayISO()) {
  if (actor.role === "member" && actor.memberId !== member.id) {
    return { status: "forbidden" };
  }
  if (member.blocked) return { status: "blocked" };
  const liveStatus = member.status === "inactive" ? "inactive" : computeMembershipStatus(member.expiryDate, 7, false);
  if (liveStatus === "inactive") return { status: "inactive" };
  if (liveStatus === "expired") return { status: "expired" };
  const id = `${member.id}_${date}`;
  const serverTimestampISO = (/* @__PURE__ */ new Date()).toISOString();
  if (!isCloudSession()) {
    const store = readLocalStore();
    const existing = store.attendance.find((a) => a.id === id);
    if (existing && existing.status === "present") {
      return { status: "duplicate", record: existing };
    }
    const checkInTime = currentTimeStr();
    const record = {
      id,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? "",
      trainerId: member.trainerId ?? "",
      trainerUid: member.trainerUid ?? "",
      date,
      checkInTime,
      checkOutTime: "",
      method,
      status: "present",
      recordedBy: actor.displayName || actor.email,
      serverTimestampISO
    };
    store.attendance = [record, ...store.attendance.filter((a) => a.id !== id)];
    appendLocalAudit(store, actor, "Member check-in", "attendance", id, `${member.memberCode} via ${method.toUpperCase()} at ${checkInTime}`);
    writeLocalStore(store);
    return { status: "checked_in", record };
  }
  const ref = doc2(db, "attendance", id);
  try {
    const existing = await getDoc(ref);
    if (existing.exists() && existing.data()?.status === "present") {
      return { status: "duplicate", record: existing.data() };
    }
    const checkInTime = currentTimeStr();
    const payload = {
      id,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? "",
      trainerId: member.trainerId ?? "",
      trainerUid: member.trainerUid ?? "",
      date,
      checkInTime,
      checkOutTime: "",
      method,
      status: "present",
      recordedBy: actor.displayName || actor.email,
      serverTimestampISO,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await setDoc(ref, payload);
    await logAudit(actor, "Member check-in", "attendance", id, `${member.memberCode} via ${method.toUpperCase()} at ${checkInTime}`);
    const saved = await getDoc(ref);
    return { status: "checked_in", record: saved.data() };
  } catch (error) {
    handleFirestoreError(error, "create" /* CREATE */, `attendance/${id}`);
  }
}
async function correctAttendanceRecord(actor, member, date, input) {
  if (actor.role !== "admin") {
    throw new Error("Only the gym owner can correct attendance records.");
  }
  const id = `${member.id}_${date}`;
  const cleanIn = sanitizeStr(input.checkInTime, 16);
  const cleanOut = sanitizeStr(input.checkOutTime, 16);
  const cleanNote = sanitizeStr(input.note, FIELD_LIMITS.CORRECTION_NOTE_MAX);
  const correctedBy = sanitizeStr(actor.displayName || actor.email, FIELD_LIMITS.ID_MAX);
  const serverTimestampISO = (/* @__PURE__ */ new Date()).toISOString();
  if (!isCloudSession()) {
    const store = readLocalStore();
    const record = {
      id,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? "",
      trainerId: member.trainerId ?? "",
      trainerUid: member.trainerUid ?? "",
      date,
      checkInTime: input.status === "present" ? cleanIn : "",
      checkOutTime: input.status === "present" ? cleanOut : "",
      method: "admin",
      status: input.status,
      recordedBy: correctedBy,
      serverTimestampISO,
      corrected: true,
      correctedBy,
      correctedNote: cleanNote
    };
    store.attendance = [record, ...store.attendance.filter((a) => a.id !== id)];
    appendLocalAudit(
      store,
      actor,
      "Corrected attendance",
      "attendance",
      id,
      `${member.memberCode} (${date}) \u2192 ${input.status}${cleanNote ? ` \xB7 ${cleanNote}` : ""}`
    );
    writeLocalStore(store);
    return;
  }
  try {
    const ref = doc2(db, "attendance", id);
    const existingSnap = await getDoc(ref);
    const basePayload = {
      id,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.fullName,
      memberUserUid: member.userUid ?? "",
      trainerId: member.trainerId ?? "",
      trainerUid: member.trainerUid ?? "",
      date,
      checkInTime: input.status === "present" ? cleanIn : "",
      checkOutTime: input.status === "present" ? cleanOut : "",
      method: "admin",
      status: input.status,
      recordedBy: correctedBy,
      serverTimestampISO,
      corrected: true,
      correctedBy,
      correctedNote: cleanNote,
      updatedAt: serverTimestamp()
    };
    if (existingSnap.exists()) {
      await updateDoc(ref, basePayload);
    } else {
      await setDoc(ref, { ...basePayload, createdAt: serverTimestamp() });
    }
    await logAudit(
      actor,
      "Corrected attendance",
      "attendance",
      id,
      `${member.memberCode} (${date}) \u2192 ${input.status}${cleanNote ? ` \xB7 ${cleanNote}` : ""}`
    );
  } catch (error) {
    handleFirestoreError(error, "write" /* WRITE */, `attendance/${id}`);
  }
}
async function deleteAttendanceRecord(actor, record) {
  if (actor.role !== "admin") {
    throw new Error("Only the gym owner can delete attendance records.");
  }
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.attendance = store.attendance.filter((a) => a.id !== record.id);
    appendLocalAudit(
      store,
      actor,
      "Deleted attendance",
      "attendance",
      record.id,
      `${record.memberCode} (${record.date})`
    );
    writeLocalStore(store);
    return;
  }
  try {
    await deleteDoc(doc2(db, "attendance", record.id));
    await logAudit(actor, "Deleted attendance", "attendance", record.id, `${record.memberCode} (${record.date})`);
  } catch (error) {
    handleFirestoreError(error, "delete" /* DELETE */, `attendance/${record.id}`);
  }
}
async function saveGymSettings(actor, settings) {
  if (actor.role !== "admin") throw new Error("Only the gym owner can update gym settings.");
  if (!isCloudSession()) {
    const store = readLocalStore();
    store.settings = {
      id: "main",
      gymName: sanitizeStr(settings.gymName, 80),
      tagline: sanitizeStr(settings.tagline, FIELD_LIMITS.TAGLINE_MAX),
      phone: sanitizeStr(settings.phone, 32),
      email: sanitizeStr(settings.email, FIELD_LIMITS.EMAIL_MAX),
      address: sanitizeStr(settings.address, FIELD_LIMITS.ADDRESS_MAX),
      currency: sanitizeStr(settings.currency, 8),
      expiryWarningDays: Math.min(90, Math.max(1, Math.round(settings.expiryWarningDays))),
      whatsappEnabled: settings.whatsappEnabled,
      whatsappNumber: sanitizeStr(settings.whatsappNumber ?? "", 32)
    };
    appendLocalAudit(store, actor, "Updated gym settings", "settings", "main", store.settings.gymName);
    writeLocalStore(store);
    return;
  }
  try {
    await setDoc(doc2(db, "gym_settings", "main"), {
      id: "main",
      gymName: sanitizeStr(settings.gymName, 80),
      tagline: sanitizeStr(settings.tagline, FIELD_LIMITS.TAGLINE_MAX),
      phone: sanitizeStr(settings.phone, 32),
      email: sanitizeStr(settings.email, FIELD_LIMITS.EMAIL_MAX),
      address: sanitizeStr(settings.address, FIELD_LIMITS.ADDRESS_MAX),
      currency: sanitizeStr(settings.currency, 8),
      expiryWarningDays: Math.min(90, Math.max(1, Math.round(settings.expiryWarningDays))),
      whatsappEnabled: settings.whatsappEnabled,
      whatsappNumber: sanitizeStr(settings.whatsappNumber ?? "", 32),
      updatedAt: serverTimestamp()
    });
    await logAudit(actor, "Updated gym settings", "settings", "main", settings.gymName);
  } catch (error) {
    handleFirestoreError(error, "write" /* WRITE */, "gym_settings/main");
  }
}

// .cyfo_smoke2.ts
var mem = /* @__PURE__ */ new Map();
globalThis.localStorage = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => {
    mem.set(k, v);
  },
  removeItem: (k) => {
    mem.delete(k);
  },
  clear: () => {
    mem.clear();
  }
};
async function main() {
  mem.set("cyfo_local_store_v1", JSON.stringify({
    version: 1,
    seeded: true,
    profile: { uid: "local_owner", email: "local@cyfo.app", displayName: "CYFO Owner", role: "admin", status: "active" },
    plans: [{ id: "p1", name: "Monthly", durationDays: 30, price: 2e3, benefits: "All", category: "monthly", isActive: true }],
    trainers: [],
    members: [{
      id: "m_legacy",
      memberCode: "CYFO-LEGACY",
      fullName: "Existing Member",
      mobile: "9111111111",
      email: "old@cyfo.test",
      joiningDate: "2026-01-01",
      planId: "p1",
      planName: "Monthly",
      startDate: "2026-12-01",
      expiryDate: "2027-01-30",
      status: "active",
      qrToken: "qr_old_123"
    }],
    medical: {},
    memberships: [],
    attendance: [],
    payments: [],
    notifications: [],
    auditLogs: [],
    settings: null
  }));
  assert.equal(readLocalStore().members.length, 1);
  await assert.rejects(() => verifyLocalOwnerPassword("WrongPassword"));
  await assert.rejects(() => verifyLocalOwnerPassword("singh@10"));
  const owner = await verifyLocalOwnerPassword("Singh@10");
  assert.equal(owner.role, "admin");
  assert.equal(suggestMemberIdFromName("Rahul Kumar"), "rahulkumar");
  const reg1 = await registerMemberSelf({
    fullName: "Rahul Kumar",
    mobile: "9876543210",
    memberCode: "rahulkumar",
    password: "RahulPass1",
    confirmPassword: "RahulPass1"
  });
  assert.equal(reg1.user.role, "member");
  assert.equal(reg1.member.memberCode, "RAHULKUMAR");
  const checkDup = checkMemberIdAvailability("rahulkumar");
  assert.equal(checkDup.available, false);
  assert.equal(checkDup.suggestion, "rahulkumar1");
  await assert.rejects(() => registerMemberSelf({
    fullName: "Rahul Kumar 2",
    mobile: "9876543211",
    memberCode: "rahulkumar",
    password: "OtherPass1",
    confirmPassword: "OtherPass1"
  }), /rahulkumar1/);
  const reg2 = await registerMemberSelf({
    fullName: "Rahul Kumar",
    mobile: "9876543211",
    memberCode: "rahulkumar1",
    password: "OtherPass1",
    confirmPassword: "OtherPass1"
  });
  const login1 = await authenticateMemberByIdPassword("rahulkumar", "RahulPass1");
  assert.equal(login1.user.memberId, reg1.member.id);
  await assert.rejects(() => authenticateMemberByIdPassword("rahulkumar", "WrongPass"));
  const scoped1 = getLocalWorkspaceData({ role: "member", memberId: reg1.member.id });
  assert.equal(scoped1.members.length, 1);
  assert.equal(scoped1.members[0].id, reg1.member.id);
  assert.equal(scoped1.auditLogs.length, 0);
  const att1 = await recordCheckIn(login1.user, reg1.member, "self", "2026-12-30");
  assert.equal(att1.status, "checked_in");
  const attDup = await recordCheckIn(login1.user, reg1.member, "self", "2026-12-30");
  assert.equal(attDup.status, "duplicate");
  const attCross = await recordCheckIn(login1.user, reg2.member, "self", "2026-12-30");
  assert.equal(attCross.status, "forbidden");
  await assert.rejects(() => correctAttendanceRecord(login1.user, reg1.member, "2026-12-30", { status: "absent", checkInTime: "", checkOutTime: "", note: "hack" }));
  await assert.rejects(() => deleteAttendanceRecord(login1.user, att1.record));
  await assert.rejects(() => setMemberBlocked(login1.user, reg2.member, true));
  await assert.rejects(() => resetMemberPassword(login1.user, reg2.member, "Hacked99"));
  await assert.rejects(() => savePlan(login1.user, { name: "Free", durationDays: 999, price: 0, benefits: "x", category: "custom", isActive: true }));
  await assert.rejects(() => saveGymSettings(login1.user, { gymName: "X", tagline: "Y", phone: "1", email: "a@b.c", address: "z", currency: "INR", expiryWarningDays: 7, whatsappEnabled: false }));
  await correctAttendanceRecord(owner, reg1.member, "2026-12-30", { status: "present", checkInTime: "06:00", checkOutTime: "07:30", note: "Verified by owner" });
  const corrected = readLocalStore().attendance.find((a) => a.id === att1.record.id);
  assert.equal(corrected?.checkInTime, "06:00");
  assert.equal(corrected?.corrected, true);
  await deleteAttendanceRecord(owner, corrected);
  assert.equal(readLocalStore().attendance.find((a) => a.id === att1.record.id), void 0);
  await setMemberBlocked(owner, reg1.member, true);
  await assert.rejects(() => authenticateMemberByIdPassword("rahulkumar", "RahulPass1"));
  await setMemberBlocked(owner, reg1.member, false);
  await resetMemberPassword(owner, reg1.member, "ResetPass2");
  await authenticateMemberByIdPassword("rahulkumar", "ResetPass2");
  await changeLocalOwnerPassword(owner, "Singh@10", "NewOwner99");
  await assert.rejects(() => verifyLocalOwnerPassword("Singh@10"));
  await verifyLocalOwnerPassword("NewOwner99");
  assert.ok(readLocalStore().members.some((m) => m.id === "m_legacy"));
  const raw = mem.get("cyfo_local_store_v1") || "";
  for (const secret of ["Singh@10", "RahulPass1", "OtherPass1", "ResetPass2", "NewOwner99"]) {
    assert.equal(raw.includes(secret), false, `Plaintext secret leaked: ${secret}`);
  }
  console.log("ALL 10 WORKFLOW TESTS PASSED");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
