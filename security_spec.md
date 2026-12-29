# CYFO Security Specification

## Data Invariants
1. Every document write requires an authenticated user with `email_verified == true`.
2. Users cannot assign themselves the `admin` or `trainer` role during signup; only the bootstrapped owner email (`abhyudayasingh127@gmail.com`) or an existing admin in `/admins/{uid}` can grant elevated roles.
3. Sensitive medical notes are stored exclusively under `/members/{memberId}/private/medical` and are accessible only to Admins and the assigned Trainer (`trainerUid`).
4. Members can only read their own member profile, membership history, attendance records, payments, and targeted notifications.
5. Payments cannot be marked `verified` by members or trainers; only Admins can confirm payment verification. Once `verified`, a payment is locked from non-admin modification.
6. Audit logs (`/audit_logs/{logId}`) are append-only (no client update or delete).
7. Every document ID path variable is validated with `isValidId()` on single-doc operations, and every string/number field has explicit type and boundary validation.
8. Timestamps (`createdAt`, `updatedAt`) are verified against `request.time`.

## Dirty Dozen Adversarial Payloads
1. **Self-assigned Admin Role**: `{ uid: "u1", email: "evil@test.com", displayName: "Evil", role: "admin", status: "active" }` on `/users/u1` → DENIED.
2. **Email Spoofing**: Token has `email: "abhyudayasingh127@gmail.com"` with `email_verified: false` → DENIED.
3. **Shadow Field Injection**: Creating a member with extra field `isVerified: true` → DENIED by `keys().hasOnly(...)`.
4. **Medical Note Snooping**: Member reading `/members/mem_other/private/medical` → DENIED.
5. **Cross-Member Payment Read**: Member listing `/payments` without filtering `memberUserUid == request.auth.uid` → DENIED.
6. **Self-Verified Payment**: Member creating `/payments/pay_1` with `status: "verified"` → DENIED.
7. **Tampering Verified Payment**: Trainer updating `/payments/pay_1` where `existing().status == "verified"` → DENIED.
8. **ID Poisoning**: Creating `/members/../../bad!id` or 200-char ID → DENIED by `isValidId()`.
9. **Oversized String DoS**: Creating notification with 5,000-char `message` → DENIED by `.size() <= 600`.
10. **Forged Timestamp**: Creating `/audit_logs/log_1` with `createdAt` from 1999 → DENIED by `createdAt == request.time`.
11. **Audit Log Deletion**: Admin or user deleting `/audit_logs/log_1` → DENIED.
12. **Blanket User List Scraping**: Member calling `list` on `/users` or `/members` → DENIED.
