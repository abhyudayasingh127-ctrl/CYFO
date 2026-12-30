import assert from 'node:assert/strict';

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, v); },
  removeItem: (k: string) => { mem.delete(k); },
  clear: () => { mem.clear(); },
};

import {
  verifyLocalOwnerPassword,
  changeLocalOwnerPassword,
  suggestMemberIdFromName,
  checkMemberIdAvailability,
  registerMemberSelf,
  authenticateMemberByIdPassword,
  recordCheckIn,
  correctAttendanceRecord,
  deleteAttendanceRecord,
  setMemberBlocked,
  resetMemberPassword,
  savePlan,
  saveGymSettings,
} from './src/lib/db';
import { getLocalWorkspaceData, readLocalStore } from './src/lib/localStore';

async function main() {
  // 1. Existing legacy records preserved non-destructively
  mem.set('cyfo_local_store_v1', JSON.stringify({
    version: 1,
    seeded: true,
    profile: { uid: 'local_owner', email: 'local@cyfo.app', displayName: 'CYFO Owner', role: 'admin', status: 'active' },
    plans: [{ id: 'p1', name: 'Monthly', durationDays: 30, price: 2000, benefits: 'All', category: 'monthly', isActive: true }],
    trainers: [],
    members: [{
      id: 'm_legacy', memberCode: 'CYFO-LEGACY', fullName: 'Existing Member', mobile: '9111111111',
      email: 'old@cyfo.test', joiningDate: '2026-01-01', planId: 'p1', planName: 'Monthly',
      startDate: '2026-12-01', expiryDate: '2027-01-30', status: 'active', qrToken: 'qr_old_123'
    }],
    medical: {}, memberships: [], attendance: [], payments: [], notifications: [], auditLogs: [], settings: null
  }));
  assert.equal(readLocalStore().members.length, 1);

  // 2. Owner login with exact password Singh@10 works immediately; wrong password denied
  await assert.rejects(() => verifyLocalOwnerPassword('WrongPassword'));
  await assert.rejects(() => verifyLocalOwnerPassword('singh@10'));
  const owner = await verifyLocalOwnerPassword('Singh@10');
  assert.equal(owner.role, 'admin');

  // 3. Name-based Member ID suggestion (Rahul Kumar -> rahulkumar)
  assert.equal(suggestMemberIdFromName('Rahul Kumar'), 'rahulkumar');

  // 4. Member self-registration + duplicate rejection + suggestion
  const reg1 = await registerMemberSelf({
    fullName: 'Rahul Kumar',
    mobile: '9876543210',
    memberCode: 'rahulkumar',
    password: 'RahulPass1',
    confirmPassword: 'RahulPass1',
  });
  assert.equal(reg1.user.role, 'member');
  assert.equal(reg1.member.memberCode, 'RAHULKUMAR');

  const checkDup = checkMemberIdAvailability('rahulkumar');
  assert.equal(checkDup.available, false);
  assert.equal(checkDup.suggestion, 'rahulkumar1');
  await assert.rejects(() => registerMemberSelf({
    fullName: 'Rahul Kumar 2',
    mobile: '9876543211',
    memberCode: 'rahulkumar',
    password: 'OtherPass1',
    confirmPassword: 'OtherPass1',
  }), /rahulkumar1/);

  // Register second member with suggested ID
  const reg2 = await registerMemberSelf({
    fullName: 'Rahul Kumar',
    mobile: '9876543211',
    memberCode: 'rahulkumar1',
    password: 'OtherPass1',
    confirmPassword: 'OtherPass1',
  });

  // 5. Case-insensitive member login & strict isolation
  const login1 = await authenticateMemberByIdPassword('rahulkumar', 'RahulPass1');
  assert.equal(login1.user.memberId, reg1.member.id);
  await assert.rejects(() => authenticateMemberByIdPassword('rahulkumar', 'WrongPass'));
  const scoped1 = getLocalWorkspaceData({ role: 'member', memberId: reg1.member.id });
  assert.equal(scoped1.members.length, 1);
  assert.equal(scoped1.members[0].id, reg1.member.id);
  assert.equal(scoped1.auditLogs.length, 0);

  // 6. Member attendance: once per day, no cross-member mark, no edit/delete/admin access
  const att1 = await recordCheckIn(login1.user, reg1.member, 'self', '2026-12-30');
  assert.equal(att1.status, 'checked_in');
  const attDup = await recordCheckIn(login1.user, reg1.member, 'self', '2026-12-30');
  assert.equal(attDup.status, 'duplicate');
  const attCross = await recordCheckIn(login1.user, reg2.member, 'self', '2026-12-30');
  assert.equal(attCross.status, 'forbidden');

  await assert.rejects(() => correctAttendanceRecord(login1.user, reg1.member, '2026-12-30', { status: 'absent', checkInTime: '', checkOutTime: '', note: 'hack' }));
  await assert.rejects(() => deleteAttendanceRecord(login1.user, att1.record!));
  await assert.rejects(() => setMemberBlocked(login1.user, reg2.member, true));
  await assert.rejects(() => resetMemberPassword(login1.user, reg2.member, 'Hacked99'));
  await assert.rejects(() => savePlan(login1.user, { name: 'Free', durationDays: 999, price: 0, benefits: 'x', category: 'custom', isActive: true }));
  await assert.rejects(() => saveGymSettings(login1.user, { gymName: 'X', tagline: 'Y', phone: '1', email: 'a@b.c', address: 'z', currency: 'INR', expiryWarningDays: 7, whatsappEnabled: false }));

  // 7. Owner full control: correct attendance, delete attendance, block/unblock, reset password
  await correctAttendanceRecord(owner, reg1.member, '2026-12-30', { status: 'present', checkInTime: '06:00', checkOutTime: '07:30', note: 'Verified by owner' });
  const corrected = readLocalStore().attendance.find((a) => a.id === att1.record!.id);
  assert.equal(corrected?.checkInTime, '06:00');
  assert.equal(corrected?.corrected, true);

  await deleteAttendanceRecord(owner, corrected!);
  assert.equal(readLocalStore().attendance.find((a) => a.id === att1.record!.id), undefined);

  await setMemberBlocked(owner, reg1.member, true);
  await assert.rejects(() => authenticateMemberByIdPassword('rahulkumar', 'RahulPass1'));
  await setMemberBlocked(owner, reg1.member, false);
  await resetMemberPassword(owner, reg1.member, 'ResetPass2');
  await authenticateMemberByIdPassword('rahulkumar', 'ResetPass2');

  // 8. Owner password can still be changed securely
  await changeLocalOwnerPassword(owner, 'Singh@10', 'NewOwner99');
  await assert.rejects(() => verifyLocalOwnerPassword('Singh@10'));
  await verifyLocalOwnerPassword('NewOwner99');

  // 9. Existing legacy member still preserved!
  assert.ok(readLocalStore().members.some((m) => m.id === 'm_legacy'));

  // 10. Zero plaintext passwords stored anywhere in localStorage
  const raw = mem.get('cyfo_local_store_v1') || '';
  for (const secret of ['Singh@10', 'RahulPass1', 'OtherPass1', 'ResetPass2', 'NewOwner99']) {
    assert.equal(raw.includes(secret), false, `Plaintext secret leaked: ${secret}`);
  }

  console.log('ALL 10 WORKFLOW TESTS PASSED');
}
main().catch((e) => { console.error(e); process.exit(1); });
