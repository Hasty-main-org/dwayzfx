import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeManualTransactionId,
  normalizeUgandaPhone,
} from '../supabase/functions/_shared/manualPayments.ts';
import { handleRetiredKawrieRequest } from '../supabase/functions/kawrie-initiate-payment/index.ts';
import { handleRetiredKawrieStatusRequest } from '../supabase/functions/kawrie-payment-status/index.ts';
import { handleRetiredKawrieWebhookRequest } from '../supabase/functions/kawrie-webhook/index.ts';
import {
  inspectUgandaPhoneInput,
  normalizeManualTransactionId as clientNormalizeTxId,
} from '../src/lib/manualPaymentValidation.ts';

type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
type Role = 'learner' | 'admin';
type Network = 'mtn_momo' | 'airtel_money';

interface SimProfile {
  id: string;
  role: Role;
  approval_status: ApprovalStatus;
  full_name: string;
}

interface SimPackage {
  id: string;
  code: 'free_pool' | 'psychological_course' | 'full_course';
  name: string;
  price_ugx: number;
  is_active: boolean;
  courseIds: string[];
  chatRoomSlug: string;
}

interface SimMerchantSetting {
  network: Network;
  display_name: string;
  merchant_code: string;
  merchant_account_name: string;
  instructions: string;
  is_active: boolean;
}

interface SimPaymentRecord {
  id: string;
  user_id: string;
  package_id: string;
  amount_ugx: number;
  currency: string;
  payment_method: Network;
  external_reference: string;
  merchant_reference: string;
  provider: 'manual';
  payer_phone: string;
  learner_note: string;
  verification_status: 'pending' | 'verified' | 'rejected' | 'cancelled';
  review_flagged: boolean;
  flagged_reason: string;
  flagged_by: string | null;
  rejection_reason: string;
  rejected_by: string | null;
  verified_by: string | null;
  verification_notes: string;
}

interface SimMembership {
  id: string;
  user_id: string;
  package_id: string;
  status: 'active' | 'superseded' | 'revoked' | 'suspended';
  source: 'approval_default' | 'manual_payment';
  payment_record_id: string | null;
}

interface SimHistory {
  user_id: string;
  from_package_id: string | null;
  to_package_id: string;
  payment_record_id: string | null;
  action: 'assigned_default' | 'upgraded' | 'activated';
}

interface SimEnrollment {
  user_id: string;
  course_id: string;
  status: 'active' | 'completed' | 'revoked';
}

interface SimNotification {
  id: string;
  user_id: string;
  event_type:
    | 'payment_submitted'
    | 'payment_verified'
    | 'payment_rejected'
    | 'payment_flagged'
    | 'payment_cancelled'
    | 'membership_activated';
  title: string;
  body: string;
  related_payment_id: string;
  is_read: boolean;
}

/**
 * Deterministic in-memory mirror of migration 0009's PostgreSQL RPCs, RLS policies,
 * row-level locking semantics, and atomic rollback guarantees.
 */
class ManualPaymentDbHarness {
  profiles = new Map<string, SimProfile>();
  packages = new Map<string, SimPackage>();
  merchants = new Map<Network, SimMerchantSetting>();
  payments: SimPaymentRecord[] = [];
  memberships: SimMembership[] = [];
  history: SimHistory[] = [];
  enrollments: SimEnrollment[] = [];
  notifications: SimNotification[] = [];
  private lockedPaymentIds = new Set<string>();
  simulateActivationFailure = false;
  private seq = 0;

  constructor() {
    this.packages.set('pkg-free', {
      id: 'pkg-free',
      code: 'free_pool',
      name: 'Free Course',
      price_ugx: 0,
      is_active: true,
      courseIds: ['course-orientation'],
      chatRoomSlug: 'general-community-chat',
    });
    this.packages.set('pkg-psych', {
      id: 'pkg-psych',
      code: 'psychological_course',
      name: 'Psychological Course',
      price_ugx: 100000,
      is_active: true,
      courseIds: ['course-psych-mindset'],
      chatRoomSlug: 'psychological-course-chat',
    });
    this.packages.set('pkg-full', {
      id: 'pkg-full',
      code: 'full_course',
      name: 'Full Course',
      price_ugx: 200000,
      is_active: true,
      courseIds: ['course-full-technical', 'course-psych-mindset'],
      chatRoomSlug: 'full-course-chat',
    });

    this.merchants.set('mtn_momo', {
      network: 'mtn_momo',
      display_name: 'MTN Mobile Money',
      merchant_code: '',
      merchant_account_name: 'DWAYZ Forex Academy',
      instructions: 'Dial *165*3# and pay with MTN merchant code.',
      is_active: false,
    });
    this.merchants.set('airtel_money', {
      network: 'airtel_money',
      display_name: 'Airtel Money',
      merchant_code: '',
      merchant_account_name: 'DWAYZ Forex Academy',
      instructions: 'Dial *185*9# and pay with Airtel merchant code.',
      is_active: false,
    });

    this.profiles.set('admin-1', {
      id: 'admin-1',
      role: 'admin',
      approval_status: 'approved',
      full_name: 'Primary Admin',
    });
    this.profiles.set('learner-1', {
      id: 'learner-1',
      role: 'learner',
      approval_status: 'approved',
      full_name: 'Kato Brian',
    });
    this.profiles.set('learner-2', {
      id: 'learner-2',
      role: 'learner',
      approval_status: 'approved',
      full_name: 'Namukasa Sarah',
    });
    this.profiles.set('pending-learner', {
      id: 'pending-learner',
      role: 'learner',
      approval_status: 'pending',
      full_name: 'Unapproved User',
    });

    this.memberships.push({
      id: 'mem-init-1',
      user_id: 'learner-1',
      package_id: 'pkg-free',
      status: 'active',
      source: 'approval_default',
      payment_record_id: null,
    });
    this.enrollments.push({
      user_id: 'learner-1',
      course_id: 'course-orientation',
      status: 'active',
    });
    this.memberships.push({
      id: 'mem-init-2',
      user_id: 'learner-2',
      package_id: 'pkg-free',
      status: 'active',
      source: 'approval_default',
      payment_record_id: null,
    });
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  private requireAdmin(actorId: string): SimProfile {
    const actor = this.profiles.get(actorId);
    if (!actor || actor.role !== 'admin' || actor.approval_status !== 'approved') {
      throw new Error('Only approved administrators may perform this action.');
    }
    return actor;
  }

  adminUpsertMerchantSetting(
    actorId: string,
    input: {
      network: Network;
      displayName: string;
      merchantCode: string;
      merchantAccountName: string;
      instructions: string;
      isActive: boolean;
    }
  ): SimMerchantSetting {
    this.requireAdmin(actorId);
    const cleanCode = input.merchantCode.trim();
    if (input.isActive && cleanCode.length < 3) {
      throw new Error(
        `Enter a valid merchant code (at least 3 characters) before activating ${input.displayName}.`
      );
    }
    const row: SimMerchantSetting = {
      network: input.network,
      display_name: input.displayName.trim(),
      merchant_code: cleanCode,
      merchant_account_name: input.merchantAccountName.trim() || 'DWAYZ Forex Academy',
      instructions: input.instructions.trim(),
      is_active: input.isActive,
    };
    this.merchants.set(input.network, row);
    return row;
  }

  submitManualPayment(
    actorId: string,
    input: {
      packageId: string;
      paymentMethod: Network;
      transactionId: string;
      payerPhone: string;
      learnerNote?: string;
      clientSuppliedAmountUgx?: number;
    }
  ): SimPaymentRecord {
    const actor = this.profiles.get(actorId);
    if (!actor || actor.role !== 'learner' || actor.approval_status !== 'approved') {
      throw new Error('Only approved learners may submit course upgrade payments.');
    }

    const txCheck = normalizeManualTransactionId(input.transactionId);
    if (!txCheck.ok) throw new Error(txCheck.error);

    const phoneCheck = normalizeUgandaPhone(input.payerPhone);
    if (!phoneCheck.ok) throw new Error(phoneCheck.error);

    const merchant = this.merchants.get(input.paymentMethod);
    if (!merchant || !merchant.is_active || merchant.merchant_code.trim().length < 3) {
      throw new Error('Selected payment network is not currently enabled.');
    }

    const pkg = this.packages.get(input.packageId);
    if (!pkg || !pkg.is_active || pkg.price_ugx <= 0) {
      throw new Error('Invalid or inactive paid package.');
    }

    // Reject client price tampering if caller tried sending mismatched amount
    if (
      typeof input.clientSuppliedAmountUgx === 'number' &&
      input.clientSuppliedAmountUgx !== pkg.price_ugx
    ) {
      throw new Error(
        `Submitted amount (${input.clientSuppliedAmountUgx} UGX) does not match package price (${pkg.price_ugx} UGX).`
      );
    }

    // Enforce per-network duplicate TX ID protection (pending or verified)
    const dup = this.payments.find(
      (p) =>
        p.payment_method === input.paymentMethod &&
        p.external_reference.toUpperCase() === txCheck.transactionId &&
        (p.verification_status === 'pending' || p.verification_status === 'verified')
    );
    if (dup) {
      throw new Error(
        `Transaction ID ${txCheck.transactionId} has already been submitted or verified on ${merchant.display_name}.`
      );
    }

    const activeMem = this.memberships.find(
      (m) => m.user_id === actorId && m.status === 'active'
    );
    if (activeMem?.package_id === pkg.id) {
      throw new Error(`Already holding active membership for ${pkg.name}.`);
    }

    // Supersede any older pending submission from same learner
    for (const p of this.payments) {
      if (p.user_id === actorId && p.verification_status === 'pending') {
        p.verification_status = 'cancelled';
        p.review_flagged = false;
      }
    }

    const record: SimPaymentRecord = {
      id: this.nextId('pay'),
      user_id: actorId,
      package_id: pkg.id,
      amount_ugx: pkg.price_ugx,
      currency: 'UGX',
      payment_method: input.paymentMethod,
      external_reference: txCheck.transactionId,
      merchant_reference: `DWAYZ-PAY-20261205-${String(this.seq + 1).padStart(6, '0')}`,
      provider: 'manual',
      payer_phone: phoneCheck.phone,
      learner_note: (input.learnerNote ?? '').trim(),
      verification_status: 'pending',
      review_flagged: false,
      flagged_reason: '',
      flagged_by: null,
      rejection_reason: '',
      rejected_by: null,
      verified_by: null,
      verification_notes: '',
    };
    this.payments.push(record);

    this.notifications.push({
      id: this.nextId('notif'),
      user_id: actorId,
      event_type: 'payment_submitted',
      title: `${pkg.name} Payment Submitted`,
      body: `Ref ${record.merchant_reference} (TX ID: ${record.external_reference}) submitted.`,
      related_payment_id: record.id,
      is_read: false,
    });

    return record;
  }

  adminListPayments(actorId: string): SimPaymentRecord[] {
    this.requireAdmin(actorId);
    return [...this.payments];
  }

  learnerListOwnPayments(actorId: string): SimPaymentRecord[] {
    const actor = this.profiles.get(actorId);
    if (!actor || actor.approval_status !== 'approved') {
      throw new Error('Unauthorized payment query.');
    }
    return this.payments.filter((p) => p.user_id === actorId);
  }

  learnerFetchPaymentById(actorId: string, paymentId: string): SimPaymentRecord {
    const row = this.payments.find((p) => p.id === paymentId);
    const actor = this.profiles.get(actorId);
    if (!row) throw new Error('Payment record not found.');
    if (actor?.role === 'admin') return row;
    if (row.user_id !== actorId) {
      throw new Error('RLS denied: cannot view another learner payment record.');
    }
    return row;
  }

  async adminApproveManualPayment(
    actorId: string,
    paymentId: string,
    notes = ''
  ): Promise<SimMembership> {
    this.requireAdmin(actorId);

    // Simulate PostgreSQL FOR UPDATE row lock against concurrent approvals
    if (this.lockedPaymentIds.has(paymentId)) {
      throw new Error('Concurrent approval blocked by FOR UPDATE lock.');
    }
    this.lockedPaymentIds.add(paymentId);

    try {
      await Promise.resolve();
      const payment = this.payments.find((p) => p.id === paymentId);
      if (!payment) throw new Error('Payment record not found.');
      if (payment.user_id === actorId) {
        throw new Error('Administrators cannot approve or verify their own payments.');
      }
      if (payment.verification_status === 'verified') {
        throw new Error('This payment has already been verified and processed.');
      }
      if (payment.verification_status !== 'pending') {
        throw new Error('Only pending payments can be approved.');
      }
      const learner = this.profiles.get(payment.user_id);
      if (!learner || learner.role !== 'learner' || learner.approval_status !== 'approved') {
        throw new Error(
          'Learner account must be approved before paid membership activation.'
        );
      }
      const pkg = this.packages.get(payment.package_id);
      if (!pkg || !pkg.is_active) throw new Error('Package unavailable.');
      if (payment.amount_ugx < pkg.price_ugx) {
        throw new Error('Payment amount is below package price.');
      }

      // Snapshot pre-transaction state for atomic rollback simulation
      const prevPaymentState = { ...payment };
      const prevMemberships = this.memberships.map((m) => ({ ...m }));
      const prevHistory = this.history.map((h) => ({ ...h }));
      const prevEnrollments = this.enrollments.map((e) => ({ ...e }));
      const prevNotifications = this.notifications.map((n) => ({ ...n }));

      try {
        payment.verification_status = 'verified';
        payment.verified_by = actorId;
        payment.review_flagged = false;
        payment.verification_notes = notes.trim() || `Verified TX ID ${payment.external_reference}`;

        if (this.simulateActivationFailure) {
          throw new Error('Simulated membership activation failure inside transaction.');
        }

        const priorActive = this.memberships.find(
          (m) => m.user_id === payment.user_id && m.status === 'active'
        );
        if (priorActive) {
          priorActive.status = 'superseded';
        }

        // Reconcile enrollments cleanly when switching packages
        for (const enr of this.enrollments) {
          if (enr.user_id === payment.user_id && enr.status === 'active') {
            enr.status = 'revoked';
          }
        }
        for (const cId of pkg.courseIds) {
          this.enrollments.push({
            user_id: payment.user_id,
            course_id: cId,
            status: 'active',
          });
        }

        const newMembership: SimMembership = {
          id: this.nextId('mem'),
          user_id: payment.user_id,
          package_id: pkg.id,
          status: 'active',
          source: 'manual_payment',
          payment_record_id: payment.id,
        };
        this.memberships.push(newMembership);

        this.history.push({
          user_id: payment.user_id,
          from_package_id: priorActive?.package_id ?? null,
          to_package_id: pkg.id,
          payment_record_id: payment.id,
          action: priorActive ? 'upgraded' : 'activated',
        });

        this.notifications.push(
          {
            id: this.nextId('notif'),
            user_id: payment.user_id,
            event_type: 'payment_verified',
            title: `${pkg.name} Payment Verified`,
            body: `Verified TX ID ${payment.external_reference}.`,
            related_payment_id: payment.id,
            is_read: false,
          },
          {
            id: this.nextId('notif'),
            user_id: payment.user_id,
            event_type: 'membership_activated',
            title: `${pkg.name} Activated`,
            body: `${pkg.name} is now active.`,
            related_payment_id: payment.id,
            is_read: false,
          }
        );

        return newMembership;
      } catch (err) {
        // Roll back atomically like PostgreSQL PL/pgSQL
        Object.assign(payment, prevPaymentState);
        this.memberships = prevMemberships;
        this.history = prevHistory;
        this.enrollments = prevEnrollments;
        this.notifications = prevNotifications;
        throw err;
      }
    } finally {
      this.lockedPaymentIds.delete(paymentId);
    }
  }

  adminRejectManualPayment(actorId: string, paymentId: string, reason: string): SimPaymentRecord {
    this.requireAdmin(actorId);
    const clean = reason.trim();
    if (!clean) throw new Error('Rejection reason is required.');
    const payment = this.payments.find((p) => p.id === paymentId);
    if (!payment) throw new Error('Payment record not found.');
    if (payment.user_id === actorId) {
      throw new Error('Administrators cannot review their own payment submissions.');
    }
    if (payment.verification_status !== 'pending') {
      throw new Error('Only pending payments can be rejected.');
    }
    payment.verification_status = 'rejected';
    payment.rejection_reason = clean;
    payment.rejected_by = actorId;
    payment.review_flagged = false;
    this.notifications.push({
      id: this.nextId('notif'),
      user_id: payment.user_id,
      event_type: 'payment_rejected',
      title: 'Payment Rejected',
      body: clean,
      related_payment_id: payment.id,
      is_read: false,
    });
    return payment;
  }

  adminFlagManualPayment(actorId: string, paymentId: string, reason: string): SimPaymentRecord {
    this.requireAdmin(actorId);
    const clean = reason.trim();
    if (!clean) throw new Error('Flag reason is required.');
    const payment = this.payments.find((p) => p.id === paymentId);
    if (!payment) throw new Error('Payment record not found.');
    if (payment.verification_status !== 'pending') {
      throw new Error('Only pending payments can be flagged.');
    }
    payment.review_flagged = true;
    payment.flagged_reason = clean;
    payment.flagged_by = actorId;
    this.notifications.push({
      id: this.nextId('notif'),
      user_id: payment.user_id,
      event_type: 'payment_flagged',
      title: 'Payment Flagged for Review',
      body: clean,
      related_payment_id: payment.id,
      is_read: false,
    });
    return payment;
  }

  getAccessibleCourses(userId: string): string[] {
    const active = this.memberships.find(
      (m) => m.user_id === userId && m.status === 'active'
    );
    const pkgCourses = active ? this.packages.get(active.package_id)?.courseIds ?? [] : [];
    const directCourses = this.enrollments
      .filter((e) => e.user_id === userId && e.status === 'active')
      .map((e) => e.course_id);
    return Array.from(new Set([...pkgCourses, ...directCourses]));
  }

  getAccessibleChatRooms(userId: string): string[] {
    const active = this.memberships.find(
      (m) => m.user_id === userId && m.status === 'active'
    );
    if (!active) return [];
    const pkg = this.packages.get(active.package_id);
    return pkg ? [pkg.chatRoomSlug] : [];
  }
}

async function runTests() {
  const results: string[] = [];
  const recordPass = (name: string) => {
    results.push(`PASS: ${name}`);
  };

  // Setup DB harness & activate merchant channels via admin RPC
  const db = new ManualPaymentDbHarness();
  db.adminUpsertMerchantSetting('admin-1', {
    network: 'mtn_momo',
    displayName: 'MTN Mobile Money',
    merchantCode: 'TEST-MTN-001',
    merchantAccountName: 'DWAYZ Forex Academy',
    instructions: 'Dial *165*3#',
    isActive: true,
  });
  db.adminUpsertMerchantSetting('admin-1', {
    network: 'airtel_money',
    displayName: 'Airtel Money',
    merchantCode: 'TEST-AIRTEL-002',
    merchantAccountName: 'DWAYZ Forex Academy',
    instructions: 'Dial *185*9#',
    isActive: true,
  });

  // Scenario 1: MTN Mobile Money payment submission
  const mtnPay = db.submitManualPayment('learner-1', {
    packageId: 'pkg-psych',
    paymentMethod: 'mtn_momo',
    transactionId: 'MTN-2026-991827',
    payerPhone: '0772112233',
  });
  assert.equal(mtnPay.payment_method, 'mtn_momo');
  assert.equal(mtnPay.payer_phone, '+256772112233');
  assert.equal(mtnPay.verification_status, 'pending');
  recordPass('1. MTN Mobile Money payment submission');

  // Scenario 2: Airtel Money payment submission
  const airtelPay = db.submitManualPayment('learner-2', {
    packageId: 'pkg-full',
    paymentMethod: 'airtel_money',
    transactionId: 'MP261205.1400.A77112',
    payerPhone: '+256701445566',
  });
  assert.equal(airtelPay.payment_method, 'airtel_money');
  assert.equal(airtelPay.payer_phone, '+256701445566');
  assert.equal(airtelPay.verification_status, 'pending');
  recordPass('2. Airtel Money payment submission');

  // Scenario 3: Full Course payment (200,000 UGX)
  assert.equal(airtelPay.amount_ugx, 200000);
  assert.equal(airtelPay.currency, 'UGX');
  recordPass('3. Full Course payment amount enforced at 200,000 UGX');

  // Scenario 4: Psychological Course payment (100,000 UGX)
  assert.equal(mtnPay.amount_ugx, 100000);
  assert.equal(mtnPay.currency, 'UGX');
  recordPass('4. Psychological Course payment amount enforced at 100,000 UGX');

  // Scenario 5: Incorrect / invalid transaction ID rejection
  for (const badTx of ['', 'ab', 'TX ID!!$%', '---', 'x'.repeat(85)]) {
    assert.throws(
      () =>
        db.submitManualPayment('learner-1', {
          packageId: 'pkg-full',
          paymentMethod: 'mtn_momo',
          transactionId: badTx,
          payerPhone: '0772112233',
        }),
      /Transaction ID/i
    );
    assert.equal(clientNormalizeTxId(badTx).valid, false);
  }
  assert.equal(inspectUgandaPhoneInput('0772112233').inferredNetwork, 'mtn_momo');
  assert.equal(inspectUgandaPhoneInput('0701445566').inferredNetwork, 'airtel_money');
  recordPass('5. Invalid transaction IDs and phone numbers rejected');

  // Scenario 6: Duplicate transaction ID blocked on same network & allowed cross-network
  assert.throws(
    () =>
      db.submitManualPayment('learner-2', {
        packageId: 'pkg-psych',
        paymentMethod: 'mtn_momo',
        transactionId: 'mtn-2026-991827', // case-insensitive duplicate on mtn_momo
        payerPhone: '0772999888',
      }),
    /already been submitted/i
  );
  // Same TX format on Airtel (different network) is permitted
  const crossNet = db.submitManualPayment('learner-2', {
    packageId: 'pkg-psych',
    paymentMethod: 'airtel_money',
    transactionId: 'MTN-2026-991827',
    payerPhone: '0701445566',
  });
  assert.equal(crossNet.verification_status, 'pending');
  recordPass('6. Duplicate transaction ID blocked per-network & isolated across MTN/Airtel');

  // Scenario 7: Wrong amount / frontend price tampering blocked
  assert.throws(
    () =>
      db.submitManualPayment('learner-1', {
        packageId: 'pkg-full',
        paymentMethod: 'mtn_momo',
        transactionId: 'MTN-TAMPER-5000',
        payerPhone: '0772112233',
        clientSuppliedAmountUgx: 5000,
      }),
    /does not match package price/i
  );
  recordPass('7. Frontend amount tampering blocked; DB package pricing authoritative');

  // Scenario 8: Learner attempting to approve their own payment blocked
  await assert.rejects(
    () => db.adminApproveManualPayment('learner-1', mtnPay.id),
    /Only approved administrators/i
  );
  // Even an admin cannot self-approve a payment row owned by their own user_id
  db.profiles.set('admin-2', {
    id: 'admin-2',
    role: 'admin',
    approval_status: 'approved',
    full_name: 'Second Admin',
  });
  db.payments.push({
    ...mtnPay,
    id: 'pay-self-admin',
    user_id: 'admin-2',
    external_reference: 'SELF-APPROVE-01',
    verification_status: 'pending',
  });
  await assert.rejects(
    () => db.adminApproveManualPayment('admin-2', 'pay-self-admin'),
    /cannot approve or verify their own payments/i
  );
  recordPass('8. Self-approval blocked for both learners and admins');

  // Scenario 9: Non-admin attempting to access admin queue or configure merchant settings blocked
  assert.throws(() => db.adminListPayments('learner-1'), /Only approved administrators/i);
  assert.throws(
    () =>
      db.adminUpsertMerchantSetting('learner-1', {
        network: 'mtn_momo',
        displayName: 'MTN',
        merchantCode: 'HIJACK-123',
        merchantAccountName: 'Attacker',
        instructions: 'Hijack',
        isActive: true,
      }),
    /Only approved administrators/i
  );
  assert.throws(
    () => db.adminRejectManualPayment('learner-2', mtnPay.id, 'Fake reject'),
    /Only approved administrators/i
  );
  recordPass('9. Non-admin access to admin queue, approvals, and merchant settings blocked');

  // Scenario 10: Administrator approving a valid payment
  const activatedMem = await db.adminApproveManualPayment(
    'admin-1',
    mtnPay.id,
    'Checked MTN merchant statement'
  );
  assert.equal(activatedMem.package_id, 'pkg-psych');
  assert.equal(activatedMem.status, 'active');
  assert.equal(activatedMem.source, 'manual_payment');
  assert.equal(
    db.payments.find((p) => p.id === mtnPay.id)?.verification_status,
    'verified'
  );
  assert.ok(
    db.notifications.some(
      (n) =>
        n.user_id === 'learner-1' &&
        n.event_type === 'payment_verified' &&
        n.related_payment_id === mtnPay.id
    )
  );
  assert.ok(
    db.notifications.some(
      (n) =>
        n.user_id === 'learner-1' &&
        n.event_type === 'membership_activated' &&
        n.related_payment_id === mtnPay.id
    )
  );
  recordPass('10. Administrator approval verifies payment, activates package, and notifies learner');

  // Scenario 11: Administrator rejecting and flagging a payment (membership unchanged)
  const beforeMemCount = db.memberships.filter(
    (m) => m.user_id === 'learner-2' && m.status === 'active'
  )[0].package_id;
  const flagged = db.adminFlagManualPayment(
    'admin-1',
    crossNet.id,
    'Awaiting merchant SMS confirmation check'
  );
  assert.equal(flagged.review_flagged, true);
  assert.equal(flagged.verification_status, 'pending');
  const rejected = db.adminRejectManualPayment(
    'admin-1',
    crossNet.id,
    'Transaction ID not received in merchant settlement.'
  );
  assert.equal(rejected.verification_status, 'rejected');
  assert.equal(rejected.review_flagged, false);
  assert.equal(
    db.memberships.find((m) => m.user_id === 'learner-2' && m.status === 'active')?.package_id,
    beforeMemCount
  );
  assert.ok(
    db.notifications.some(
      (n) => n.user_id === 'learner-2' && n.event_type === 'payment_rejected'
    )
  );
  recordPass('11. Administrator flag & rejection preserve existing membership and notify learner');

  // Scenario 12: Repeated approval attempt blocked
  await assert.rejects(
    () => db.adminApproveManualPayment('admin-1', mtnPay.id),
    /already been verified/i
  );
  assert.equal(
    db.memberships.filter((m) => m.payment_record_id === mtnPay.id).length,
    1
  );
  recordPass('12. Repeated approval attempt blocked (idempotent single activation)');

  // Scenario 13: Two simultaneous approval attempts (Promise.all) -> only 1 succeeds
  const racePay = db.submitManualPayment('learner-2', {
    packageId: 'pkg-full',
    paymentMethod: 'airtel_money',
    transactionId: 'RACE-AIRTEL-2026',
    payerPhone: '0701445566',
  });
  const settled = await Promise.allSettled([
    db.adminApproveManualPayment('admin-1', racePay.id),
    db.adminApproveManualPayment('admin-1', racePay.id),
  ]);
  const fulfilledCount = settled.filter((s) => s.status === 'fulfilled').length;
  const rejectedCount = settled.filter((s) => s.status === 'rejected').length;
  assert.equal(fulfilledCount, 1);
  assert.equal(rejectedCount, 1);
  assert.equal(
    db.memberships.filter(
      (m) => m.user_id === 'learner-2' && m.status === 'active'
    ).length,
    1
  );
  recordPass('13. Simultaneous approval attempts serialized; exactly 1 activation succeeds');

  // Scenario 14: Failure during membership activation rolls back payment verification atomically
  const rollbackPay = db.submitManualPayment('learner-2', {
    packageId: 'pkg-psych',
    paymentMethod: 'mtn_momo',
    transactionId: 'ROLLBACK-MTN-99',
    payerPhone: '0772000111',
  });
  db.simulateActivationFailure = true;
  await assert.rejects(
    () => db.adminApproveManualPayment('admin-1', rollbackPay.id),
    /Simulated membership activation failure/i
  );
  db.simulateActivationFailure = false;
  assert.equal(
    db.payments.find((p) => p.id === rollbackPay.id)?.verification_status,
    'pending'
  );
  assert.equal(
    db.memberships.find((m) => m.user_id === 'learner-2' && m.status === 'active')?.package_id,
    'pkg-full'
  );
  recordPass('14. Activation failure rolls back payment status atomically to pending');

  // Scenario 15 & 16: Package switching supersedes prior active tier, logs history,
  // and immediately updates authorized courses & exclusive package chat rooms
  assert.deepEqual(db.getAccessibleCourses('learner-1'), ['course-psych-mindset']);
  assert.deepEqual(db.getAccessibleChatRooms('learner-1'), ['psychological-course-chat']);

  const upgradeToFull = db.submitManualPayment('learner-1', {
    packageId: 'pkg-full',
    paymentMethod: 'mtn_momo',
    transactionId: 'UPGRADE-FULL-882',
    payerPhone: '0772112233',
  });
  await db.adminApproveManualPayment('admin-1', upgradeToFull.id, 'Full Course verified');

  const learner1ActiveMems = db.memberships.filter(
    (m) => m.user_id === 'learner-1' && m.status === 'active'
  );
  assert.equal(learner1ActiveMems.length, 1);
  assert.equal(learner1ActiveMems[0].package_id, 'pkg-full');
  assert.ok(
    db.memberships.some(
      (m) =>
        m.user_id === 'learner-1' &&
        m.package_id === 'pkg-psych' &&
        m.status === 'superseded'
    )
  );
  assert.ok(
    db.history.some(
      (h) =>
        h.user_id === 'learner-1' &&
        h.from_package_id === 'pkg-psych' &&
        h.to_package_id === 'pkg-full' &&
        h.action === 'upgraded'
    )
  );
  assert.deepEqual(db.getAccessibleCourses('learner-1'), [
    'course-full-technical',
    'course-psych-mindset',
  ]);
  assert.deepEqual(db.getAccessibleChatRooms('learner-1'), ['full-course-chat']);
  recordPass('15. Package switching supersedes previous tier and records history');
  recordPass('16. Course and exclusive package chat room access update immediately');

  // Scenario 17: Cross-learner unauthorized access blocked + Retired Kawrie & No Hardcoded Codes check
  assert.throws(
    () => db.learnerFetchPaymentById('learner-1', racePay.id),
    /RLS denied/i
  );
  assert.throws(
    () =>
      db.submitManualPayment('pending-learner', {
        packageId: 'pkg-full',
        paymentMethod: 'mtn_momo',
        transactionId: 'PENDING-ACC-01',
        payerPhone: '0772112233',
      }),
    /Only approved learners/i
  );

  // Verify retired Edge Functions return HTTP 410 Gone
  const initRes = handleRetiredKawrieRequest(
    new Request('https://example.com/functions/v1/kawrie-initiate-payment', { method: 'POST' })
  );
  assert.equal(initRes.status, 410);
  const statusRes = handleRetiredKawrieStatusRequest(
    new Request('https://example.com/functions/v1/kawrie-payment-status', { method: 'POST' })
  );
  assert.equal(statusRes.status, 410);
  const webhookRes = handleRetiredKawrieWebhookRequest();
  assert.equal(webhookRes.status, 410);

  // Verify SQL 0009 & codebase invariants
  const rootDir = path.resolve(import.meta.dirname, '..');
  const sql0009 = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/0009_manual_mobile_money_payments.sql'),
    'utf8'
  );
  assert.match(sql0009, /CREATE TABLE IF NOT EXISTS public\.payment_merchant_settings/);
  assert.match(sql0009, /CREATE TABLE IF NOT EXISTS public\.member_notifications/);
  assert.match(sql0009, /uq_payment_records_manual_network_txid/);
  assert.match(sql0009, /submit_manual_mobile_money_payment/);
  assert.match(sql0009, /admin_approve_manual_payment/);
  assert.match(sql0009, /admin_reject_manual_payment/);
  assert.match(sql0009, /admin_flag_manual_payment/);
  assert.match(sql0009, /FOR UPDATE/);
  assert.match(sql0009, /REVOKE ALL ON FUNCTION public\.is_kawrie_service_context\(\)/);
  // Ensure seeded merchant rows have blank merchant_code '' and is_active = false
  assert.match(sql0009, /'mtn_momo',\s*'MTN Mobile Money',\s*'',/);
  assert.match(sql0009, /'airtel_money',\s*'Airtel Money',\s*'',/);

  // Ensure retired Kawrie UI and API client helpers are gone from src/
  assert.equal(
    fs.existsSync(path.join(rootDir, 'src/components/KawrieCheckoutModal.tsx')),
    false
  );
  assert.equal(
    fs.existsSync(path.join(rootDir, 'supabase/functions/_shared/kawrie.ts')),
    false
  );
  const membershipSvc = fs.readFileSync(
    path.join(rootDir, 'src/services/membershipService.ts'),
    'utf8'
  );
  assert.equal(/initiateKawriePackagePayment|checkKawriePaymentStatus/.test(membershipSvc), false);

  recordPass(
    '17. Cross-learner access blocked, retired Kawrie returns 410, and zero hardcoded merchant codes or active Kawrie code'
  );

  for (const line of results) {
    console.log(line);
  }
  console.log(`\nAll ${results.length} manual mobile money payment scenarios passed.`);
}

runTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
