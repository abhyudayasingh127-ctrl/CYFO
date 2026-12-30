import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { readLocalStore, writeLocalStore } from './localStore';
import type { UserProfile } from '../types/cyfo';
import { addDaysISO, CYFO_IMAGES, todayISO } from './utils';

// Explicit user-triggered one-time starter data loader (never called automatically on mount).
export async function seedInitialGymData(actor: UserProfile): Promise<void> {
  const today = todayISO();

  if (!auth.currentUser) {
    const store = readLocalStore();
    store.settings = {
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
    store.plans = [
      { id: 'plan_monthly', name: 'Monthly Flex', durationDays: 30, price: 2500, category: 'monthly', benefits: 'Full gym floor access, cardio deck, locker room & QR entry.', isActive: true },
      { id: 'plan_quarterly', name: 'Quarterly Core', durationDays: 90, price: 6800, category: 'quarterly', benefits: 'All Monthly benefits plus 2 trainer assessments & body composition tracking.', isActive: true },
      { id: 'plan_half_yearly', name: 'Half-Yearly Pro', durationDays: 180, price: 12500, category: 'half_yearly', benefits: 'Unlimited group HIIT sessions, nutrition plan & priority coach booking.', isActive: true },
      { id: 'plan_annual', name: 'Annual Elite', durationDays: 365, price: 22000, category: 'annual', benefits: 'All-access VIP membership, recovery zone, personal coach check-ins & guest passes.', isActive: true },
    ];
    store.trainers = [
      {
        id: 'trn_rohan', trainerCode: 'TRN-101', userUid: '', fullName: 'Rohan Kulkarni',
        photoUrl: CYFO_IMAGES.trainerMale, email: 'rohan@cyfogym.com', mobile: '+91 98450 11223',
        specialization: 'Strength & Hypertrophy', schedule: 'Mon–Sat · 06:00–13:00', shift: 'morning',
        status: 'active', joinedDate: addDaysISO(today, -420), attendanceCount: 148, lastCheckInDate: today, rating: 4.9,
      },
      {
        id: 'trn_meera', trainerCode: 'TRN-102', userUid: '', fullName: 'Meera Nair',
        photoUrl: CYFO_IMAGES.trainerFemale, email: 'meera@cyfogym.com', mobile: '+91 98450 44556',
        specialization: 'Conditioning & Mobility', schedule: 'Mon–Sat · 15:00–21:30', shift: 'evening',
        status: 'active', joinedDate: addDaysISO(today, -280), attendanceCount: 112, lastCheckInDate: today, rating: 4.8,
      },
    ];
    store.members = [
      {
        id: 'mem_1001', memberCode: 'CYFO-1001', userUid: '', fullName: 'Aarav Sharma', photoUrl: '',
        mobile: '+91 99001 11001', email: 'aarav.sharma@example.com', dob: '1994-06-14',
        address: '12 Palm Avenue, Koramangala', emergencyContact: 'Neha Sharma · +91 99001 11999',
        joiningDate: addDaysISO(today, -150), planId: 'plan_annual', planName: 'Annual Elite',
        startDate: addDaysISO(today, -150), expiryDate: addDaysISO(today, 215), status: 'active',
        trainerId: 'trn_rohan', trainerUid: '', trainerName: 'Rohan Kulkarni',
        fitnessGoals: 'Lean strength gain and 100kg bench press milestone.', qrToken: 'AARAV1001X',
      },
      {
        id: 'mem_1002', memberCode: 'CYFO-1002', userUid: '', fullName: 'Priya Menon', photoUrl: '',
        mobile: '+91 99001 11002', email: 'priya.menon@example.com', dob: '1997-02-22',
        address: '88 Lakeview Residency, HSR', emergencyContact: 'Vikram Menon · +91 99001 11888',
        joiningDate: addDaysISO(today, -86), planId: 'plan_quarterly', planName: 'Quarterly Core',
        startDate: addDaysISO(today, -86), expiryDate: addDaysISO(today, 4), status: 'expiring_soon',
        trainerId: 'trn_meera', trainerUid: '', trainerName: 'Meera Nair',
        fitnessGoals: 'Half-marathon endurance and core stability.', qrToken: 'PRIYA1002Q',
      },
      {
        id: 'mem_1003', memberCode: 'CYFO-1003', userUid: '', fullName: 'Kabir Verma', photoUrl: '',
        mobile: '+91 99001 11003', email: 'kabir.verma@example.com', dob: '1991-11-05',
        address: '5 Maple Enclave, Whitefield', emergencyContact: 'Sunita Verma · +91 99001 11777',
        joiningDate: addDaysISO(today, -45), planId: 'plan_monthly', planName: 'Monthly Flex',
        startDate: addDaysISO(today, -45), expiryDate: addDaysISO(today, -15), status: 'expired',
        trainerId: 'trn_rohan', trainerUid: '', trainerName: 'Rohan Kulkarni',
        fitnessGoals: 'Fat loss and metabolic conditioning.', qrToken: 'KABIR1003M',
      },
      {
        id: 'mem_1004', memberCode: 'CYFO-1004', userUid: '', fullName: 'Ananya Rao', photoUrl: '',
        mobile: '+91 99001 11004', email: 'ananya.rao@example.com', dob: '1996-08-19',
        address: '19 Cedar Park, Jayanagar', emergencyContact: 'Rajesh Rao · +91 99001 11666',
        joiningDate: addDaysISO(today, -60), planId: 'plan_half_yearly', planName: 'Half-Yearly Pro',
        startDate: addDaysISO(today, -60), expiryDate: addDaysISO(today, 120), status: 'active',
        trainerId: 'trn_meera', trainerUid: '', trainerName: 'Meera Nair',
        fitnessGoals: 'Postural alignment, kettlebell conditioning & mobility.', qrToken: 'ANANY1004P',
      },
    ];
    for (const m of store.members) {
      store.medical[m.id] = {
        memberId: m.id,
        medicalNotes: m.id === 'mem_1002' ? 'Mild left knee strain in 2024; warm up thoroughly before plyometrics.' : 'No restricted conditions reported.',
        allergies: 'None reported',
      };
    }
    store.payments = [
      { id: 'pay_1', receiptNumber: 'RCP-202612-1001', memberId: 'mem_1001', memberCode: 'CYFO-1001', memberName: 'Aarav Sharma', memberUserUid: '', planId: 'plan_annual', planName: 'Annual Elite', amount: 22000, paymentDate: addDaysISO(today, -15), method: 'upi', transactionRef: 'UPI492018371', status: 'verified', verifiedBy: actor.displayName || actor.email, notes: 'Annual renewal settled via UPI.' },
      { id: 'pay_2', receiptNumber: 'RCP-202612-1002', memberId: 'mem_1004', memberCode: 'CYFO-1004', memberName: 'Ananya Rao', memberUserUid: '', planId: 'plan_half_yearly', planName: 'Half-Yearly Pro', amount: 12500, paymentDate: addDaysISO(today, -8), method: 'bank_transfer', transactionRef: 'NEFT8821034', status: 'verified', verifiedBy: actor.displayName || actor.email, notes: 'Half-yearly enrollment.' },
      { id: 'pay_3', receiptNumber: 'RCP-202612-1003', memberId: 'mem_1002', memberCode: 'CYFO-1002', memberName: 'Priya Menon', memberUserUid: '', planId: 'plan_quarterly', planName: 'Quarterly Core', amount: 6800, paymentDate: today, method: 'upi', transactionRef: 'UPI778291044', status: 'pending', verifiedBy: '', notes: 'Awaiting admin confirmation.' },
    ];
    store.attendance = [
      { id: `mem_1001_${today}`, memberId: 'mem_1001', memberCode: 'CYFO-1001', memberName: 'Aarav Sharma', memberUserUid: '', trainerId: 'trn_rohan', trainerUid: '', date: today, checkInTime: '06:42', checkOutTime: '08:05', method: 'qr', status: 'present', recordedBy: actor.displayName || actor.email },
      { id: `mem_1004_${today}`, memberId: 'mem_1004', memberCode: 'CYFO-1004', memberName: 'Ananya Rao', memberUserUid: '', trainerId: 'trn_meera', trainerUid: '', date: today, checkInTime: '17:12', checkOutTime: '', method: 'admin', status: 'present', recordedBy: actor.displayName || actor.email },
      { id: `mem_1001_${addDaysISO(today, -1)}`, memberId: 'mem_1001', memberCode: 'CYFO-1001', memberName: 'Aarav Sharma', memberUserUid: '', trainerId: 'trn_rohan', trainerUid: '', date: addDaysISO(today, -1), checkInTime: '06:35', checkOutTime: '07:55', method: 'qr', status: 'present', recordedBy: actor.displayName || actor.email },
      { id: `mem_1002_${addDaysISO(today, -1)}`, memberId: 'mem_1002', memberCode: 'CYFO-1002', memberName: 'Priya Menon', memberUserUid: '', trainerId: 'trn_meera', trainerUid: '', date: addDaysISO(today, -1), checkInTime: '18:05', checkOutTime: '19:18', method: 'trainer', status: 'present', recordedBy: actor.displayName || actor.email },
      { id: `mem_1004_${addDaysISO(today, -2)}`, memberId: 'mem_1004', memberCode: 'CYFO-1004', memberName: 'Ananya Rao', memberUserUid: '', trainerId: 'trn_meera', trainerUid: '', date: addDaysISO(today, -2), checkInTime: '17:20', checkOutTime: '18:40', method: 'qr', status: 'present', recordedBy: actor.displayName || actor.email },
    ];
    store.notifications = [
      {
        id: 'ntf_welcome',
        title: 'Welcome to CYFO Performance Club',
        message: 'New strength racks and recovery zone hours are now open 05:30–22:30 daily. Use your unique QR pass for instant check-in.',
        type: 'announcement',
        targetRole: 'all',
        targetMemberUid: '',
        targetMemberId: '',
        isRead: false,
      },
    ];
    store.seeded = true;
    writeLocalStore(store);
    return;
  }

  const batch = writeBatch(db);

  try {
    // Gym Settings
    batch.set(doc(db, 'gym_settings', 'main'), {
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
      updatedAt: serverTimestamp(),
    });

    // 4 Membership Plans
    const plans = [
      { id: 'plan_monthly', name: 'Monthly Flex', durationDays: 30, price: 2500, category: 'monthly', benefits: 'Full gym floor access, cardio deck, locker room & QR entry.' },
      { id: 'plan_quarterly', name: 'Quarterly Core', durationDays: 90, price: 6800, category: 'quarterly', benefits: 'All Monthly benefits plus 2 trainer assessments & body composition tracking.' },
      { id: 'plan_half_yearly', name: 'Half-Yearly Pro', durationDays: 180, price: 12500, category: 'half_yearly', benefits: 'Unlimited group HIIT sessions, nutrition plan & priority coach booking.' },
      { id: 'plan_annual', name: 'Annual Elite', durationDays: 365, price: 22000, category: 'annual', benefits: 'All-access VIP membership, recovery zone, personal coach check-ins & guest passes.' },
    ];
    for (const p of plans) {
      batch.set(doc(db, 'membership_plans', p.id), { ...p, isActive: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }

    // 2 Trainers
    const trainers = [
      {
        id: 'trn_rohan',
        trainerCode: 'TRN-101',
        userUid: '',
        fullName: 'Rohan Kulkarni',
        photoUrl: CYFO_IMAGES.trainerMale,
        email: 'rohan@cyfogym.com',
        mobile: '+91 98450 11223',
        specialization: 'Strength & Hypertrophy',
        schedule: 'Mon–Sat · 06:00–13:00',
        shift: 'morning',
        status: 'active',
        joinedDate: addDaysISO(today, -420),
        attendanceCount: 148,
        lastCheckInDate: today,
        rating: 4.9,
      },
      {
        id: 'trn_meera',
        trainerCode: 'TRN-102',
        userUid: '',
        fullName: 'Meera Nair',
        photoUrl: CYFO_IMAGES.trainerFemale,
        email: 'meera@cyfogym.com',
        mobile: '+91 98450 44556',
        specialization: 'Conditioning & Mobility',
        schedule: 'Mon–Sat · 15:00–21:30',
        shift: 'evening',
        status: 'active',
        joinedDate: addDaysISO(today, -280),
        attendanceCount: 112,
        lastCheckInDate: today,
        rating: 4.8,
      },
    ];
    for (const t of trainers) {
      batch.set(doc(db, 'trainers', t.id), { ...t, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }

    // 6 Members spanning active, expiring_soon, and expired states
    const members = [
      {
        id: 'mem_1001',
        memberCode: 'CYFO-1001',
        userUid: '',
        fullName: 'Aarav Sharma',
        photoUrl: '',
        mobile: '+91 99001 11001',
        email: 'aarav.sharma@example.com',
        dob: '1994-06-14',
        address: '12 Palm Avenue, Koramangala',
        emergencyContact: 'Neha Sharma · +91 99001 11999',
        joiningDate: addDaysISO(today, -150),
        planId: 'plan_annual',
        planName: 'Annual Elite',
        startDate: addDaysISO(today, -150),
        expiryDate: addDaysISO(today, 215),
        status: 'active',
        trainerId: 'trn_rohan',
        trainerUid: '',
        trainerName: 'Rohan Kulkarni',
        fitnessGoals: 'Lean strength gain and 100kg bench press milestone.',
        qrToken: 'AARAV1001X',
      },
      {
        id: 'mem_1002',
        memberCode: 'CYFO-1002',
        userUid: '',
        fullName: 'Priya Menon',
        photoUrl: '',
        mobile: '+91 99001 11002',
        email: 'priya.menon@example.com',
        dob: '1997-02-22',
        address: '88 Lakeview Residency, HSR',
        emergencyContact: 'Vikram Menon · +91 99001 11888',
        joiningDate: addDaysISO(today, -86),
        planId: 'plan_quarterly',
        planName: 'Quarterly Core',
        startDate: addDaysISO(today, -86),
        expiryDate: addDaysISO(today, 4),
        status: 'expiring_soon',
        trainerId: 'trn_meera',
        trainerUid: '',
        trainerName: 'Meera Nair',
        fitnessGoals: 'Half-marathon endurance and core stability.',
        qrToken: 'PRIYA1002Q',
      },
      {
        id: 'mem_1003',
        memberCode: 'CYFO-1003',
        userUid: '',
        fullName: 'Kabir Verma',
        photoUrl: '',
        mobile: '+91 99001 11003',
        email: 'kabir.verma@example.com',
        dob: '1991-11-05',
        address: '5 Maple Enclave, Whitefield',
        emergencyContact: 'Sunita Verma · +91 99001 11777',
        joiningDate: addDaysISO(today, -45),
        planId: 'plan_monthly',
        planName: 'Monthly Flex',
        startDate: addDaysISO(today, -45),
        expiryDate: addDaysISO(today, -15),
        status: 'expired',
        trainerId: 'trn_rohan',
        trainerUid: '',
        trainerName: 'Rohan Kulkarni',
        fitnessGoals: 'Fat loss and metabolic conditioning.',
        qrToken: 'KABIR1003M',
      },
      {
        id: 'mem_1004',
        memberCode: 'CYFO-1004',
        userUid: '',
        fullName: 'Ananya Rao',
        photoUrl: '',
        mobile: '+91 99001 11004',
        email: 'ananya.rao@example.com',
        dob: '1996-08-19',
        address: '19 Cedar Park, Jayanagar',
        emergencyContact: 'Rajesh Rao · +91 99001 11666',
        joiningDate: addDaysISO(today, -60),
        planId: 'plan_half_yearly',
        planName: 'Half-Yearly Pro',
        startDate: addDaysISO(today, -60),
        expiryDate: addDaysISO(today, 120),
        status: 'active',
        trainerId: 'trn_meera',
        trainerUid: '',
        trainerName: 'Meera Nair',
        fitnessGoals: 'Postural alignment, kettlebell conditioning & mobility.',
        qrToken: 'ANANY1004P',
      },
    ];
    for (const m of members) {
      batch.set(doc(db, 'members', m.id), { ...m, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      batch.set(doc(db, 'members', m.id, 'private', 'medical'), {
        memberId: m.id,
        medicalNotes: m.id === 'mem_1002' ? 'Mild left knee strain in 2024; warm up thoroughly before plyometrics.' : 'No restricted conditions reported.',
        allergies: 'None reported',
        updatedAt: serverTimestamp(),
      });
    }

    // Commit Batch 1 so parent member documents exist before dependent writes validate exists()
    await batch.commit();

    const batch2 = writeBatch(db);

    // Payments
    const payments = [
      { id: 'pay_1', receiptNumber: 'RCP-202612-1001', memberId: 'mem_1001', memberCode: 'CYFO-1001', memberName: 'Aarav Sharma', memberUserUid: '', planId: 'plan_annual', planName: 'Annual Elite', amount: 22000, paymentDate: addDaysISO(today, -15), method: 'upi', transactionRef: 'UPI492018371', status: 'verified', verifiedBy: actor.displayName || actor.email, notes: 'Annual renewal settled via UPI.' },
      { id: 'pay_2', receiptNumber: 'RCP-202612-1002', memberId: 'mem_1004', memberCode: 'CYFO-1004', memberName: 'Ananya Rao', memberUserUid: '', planId: 'plan_half_yearly', planName: 'Half-Yearly Pro', amount: 12500, paymentDate: addDaysISO(today, -8), method: 'bank_transfer', transactionRef: 'NEFT8821034', status: 'verified', verifiedBy: actor.displayName || actor.email, notes: 'Half-yearly enrollment.' },
      { id: 'pay_3', receiptNumber: 'RCP-202612-1003', memberId: 'mem_1002', memberCode: 'CYFO-1002', memberName: 'Priya Menon', memberUserUid: '', planId: 'plan_quarterly', planName: 'Quarterly Core', amount: 6800, paymentDate: today, method: 'upi', transactionRef: 'UPI778291044', status: 'pending', verifiedBy: '', notes: 'Awaiting admin confirmation.' },
    ];
    for (const pay of payments) {
      batch2.set(doc(db, 'payments', pay.id), { ...pay, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }

    // Today's & recent attendance
    const attEntries = [
      { memberId: 'mem_1001', memberCode: 'CYFO-1001', memberName: 'Aarav Sharma', trainerId: 'trn_rohan', date: today, checkInTime: '06:42', checkOutTime: '08:05', method: 'qr', status: 'present' },
      { memberId: 'mem_1004', memberCode: 'CYFO-1004', memberName: 'Ananya Rao', trainerId: 'trn_meera', date: today, checkInTime: '17:12', checkOutTime: '', method: 'admin', status: 'present' },
      { memberId: 'mem_1001', memberCode: 'CYFO-1001', memberName: 'Aarav Sharma', trainerId: 'trn_rohan', date: addDaysISO(today, -1), checkInTime: '06:35', checkOutTime: '07:55', method: 'qr', status: 'present' },
      { memberId: 'mem_1002', memberCode: 'CYFO-1002', memberName: 'Priya Menon', trainerId: 'trn_meera', date: addDaysISO(today, -1), checkInTime: '18:05', checkOutTime: '19:18', method: 'trainer', status: 'present' },
      { memberId: 'mem_1004', memberCode: 'CYFO-1004', memberName: 'Ananya Rao', trainerId: 'trn_meera', date: addDaysISO(today, -2), checkInTime: '17:20', checkOutTime: '18:40', method: 'qr', status: 'present' },
    ];
    for (const a of attEntries) {
      const id = `${a.memberId}_${a.date}`;
      batch2.set(doc(db, 'attendance', id), {
        id,
        ...a,
        memberUserUid: '',
        trainerUid: '',
        recordedBy: actor.displayName || actor.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Welcome notification
    batch2.set(doc(db, 'notifications', 'ntf_welcome'), {
      id: 'ntf_welcome',
      title: 'Welcome to CYFO Performance Club',
      message: 'New strength racks and recovery zone hours are now open 05:30–22:30 daily. Use your unique QR pass for instant check-in.',
      type: 'announcement',
      targetRole: 'all',
      targetMemberUid: '',
      targetMemberId: '',
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Sentinel doc preventing automatic re-seeding
    batch2.set(doc(db, 'meta', 'seed'), {
      seeded: true,
      seededBy: actor.uid,
      updatedAt: serverTimestamp(),
    });

    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed');
  }
}
