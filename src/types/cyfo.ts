import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'trainer' | 'member';
export type PlanCategory = 'monthly' | 'quarterly' | 'half_yearly' | 'annual' | 'custom';
export type MembershipStatus = 'active' | 'expiring_soon' | 'expired' | 'pending_renewal' | 'inactive';
export type AttendanceMethod = 'admin' | 'trainer' | 'qr' | 'self';
export type AttendanceStatus = 'present' | 'absent';
export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'other';
export type PaymentStatus = 'pending' | 'verified' | 'failed';
export type NotificationType = 'expiry' | 'pending_fee' | 'payment_success' | 'new_member' | 'announcement';
export type ShiftType = 'morning' | 'afternoon' | 'evening' | 'full_day';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'abhyudayasingh127@gmail.com';

// Synced verbatim with firebase-blueprint.json
export const FIELD_LIMITS = {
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
  PASSWORD_MAX: 72,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const CODE_PATTERN = /^[A-Z0-9_-]+$/;
export const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  role: UserRole;
  memberId?: string;
  trainerId?: string;
  status: 'active' | 'inactive';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MembershipPlan {
  id: string;
  name: string;
  durationDays: number;
  price: number;
  benefits: string;
  category: PlanCategory;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Trainer {
  id: string;
  trainerCode: string;
  userUid?: string;
  fullName: string;
  photoUrl?: string;
  email: string;
  mobile: string;
  specialization: string;
  schedule: string;
  shift: ShiftType;
  status: 'active' | 'inactive';
  joinedDate: string;
  attendanceCount: number;
  lastCheckInDate?: string;
  rating: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Member {
  id: string;
  memberCode: string;
  userUid?: string;
  fullName: string;
  photoUrl?: string;
  mobile: string;
  email: string;
  dob?: string;
  address?: string;
  emergencyContact?: string;
  joiningDate: string;
  planId: string;
  planName: string;
  startDate: string;
  expiryDate: string;
  status: MembershipStatus;
  trainerId?: string;
  trainerUid?: string;
  trainerName?: string;
  fitnessGoals?: string;
  qrToken: string;
  blocked?: boolean;
  hasPassword?: boolean;
  passwordUpdatedAt?: string;
  age?: number;
  monthlyFees?: number;
  paymentStatus?: 'paid' | 'pending' | 'unpaid';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemberCredentials {
  memberId: string;
  passwordSalt: string;
  passwordHash: string;
  updatedAt: string;
}

export interface OwnerCredentials {
  passwordSalt: string;
  passwordHash: string;
  updatedAt: string;
  isCustom?: boolean;
}

export interface MemberMedical {
  memberId: string;
  medicalNotes: string;
  allergies: string;
  updatedAt?: Timestamp;
}

export interface Membership {
  id: string;
  memberId: string;
  memberCode: string;
  memberName: string;
  memberUserUid?: string;
  planId: string;
  planName: string;
  price: number;
  startDate: string;
  endDate: string;
  status: Exclude<MembershipStatus, 'inactive'>;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  memberId: string;
  memberCode: string;
  memberName: string;
  memberUserUid?: string;
  trainerId?: string;
  trainerUid?: string;
  date: string;
  checkInTime: string;
  checkOutTime: string;
  method: AttendanceMethod;
  status: AttendanceStatus;
  recordedBy: string;
  serverTimestampISO?: string;
  corrected?: boolean;
  correctedBy?: string;
  correctedNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Payment {
  id: string;
  receiptNumber: string;
  memberId: string;
  memberCode: string;
  memberName: string;
  memberUserUid?: string;
  planId?: string;
  planName: string;
  amount: number;
  paymentDate: string;
  method: PaymentMethod;
  transactionRef: string;
  status: PaymentStatus;
  verifiedBy?: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  targetRole: 'all' | UserRole;
  targetMemberUid?: string;
  targetMemberId?: string;
  isRead: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GymSettings {
  id: string;
  gymName: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  currency: string;
  expiryWarningDays: number;
  whatsappEnabled: boolean;
  whatsappNumber?: string;
  updatedAt?: Timestamp;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  module: string;
  entityId: string;
  details: string;
  createdAt?: Timestamp;
}

export type NavPage =
  | 'dashboard'
  | 'members'
  | 'attendance'
  | 'payments'
  | 'memberships'
  | 'trainers'
  | 'notifications'
  | 'reports'
  | 'settings';
