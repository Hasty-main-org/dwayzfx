import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeUgandaPhone } from '../supabase/functions/_shared/manualPayments.ts';
import { handleRetiredKawrieRequest } from '../supabase/functions/kawrie-initiate-payment/index.ts';
import { handleRetiredKawrieStatusRequest } from '../supabase/functions/kawrie-payment-status/index.ts';
import { handleRetiredKawrieWebhookRequest } from '../supabase/functions/kawrie-webhook/index.ts';
import { inspectUgandaPhoneInput } from '../src/lib/manualPaymentValidation.ts';

type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
type Role = 'learner' | 'admin';
type Network = 'mtn_momo' | 'airtel_money';

interface SimProfile {
  id: string;
  role: Role;
  approval_status: ApprovalStatus;
  full_name: string;
  email: string;
  enrolled_track: string;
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
  paid_at: string | null;
  verification_status: 'pending' | 'verified' | 'rejected' | 'cancelled';
  review_flagged: boolean;
  flagged_reason: string;
  flagged_by: string | null;
  rejection_reason: string;
  rejected_by: string | null;
  verified_by: string | null;
  verification_notes: string;
  created_at: string;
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
 * Deterministic in-memory mirror of migration 0017's registration auto-approval
 * (`handle_new_user` + `free_pool` trigger) and simplified phone-only manual
 * payment RPCs, row-level locking semantics, and atomic rollback guarantees.
 */
class RegistrationAndPaymentDbHarness {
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
      instructions:
        'Dial *165*3# and pay with MTN merchant code, then submit the phone number used to make payment.',
      is_active: false,
    });
    this.merchants.set('airtel_money', {
      network: 'airtel_money',
      display_name: 'Airtel Money',
      merchant_code: '',
      merchant_account_name: 'DWAYZ Forex Academy',
      instructions:
        'Dial *185*9# and pay with Airtel merchant code, then submit the phone number used to make payment.',
      is_active: false,
    });

    this.profiles.set('admin-1', {
      id: 'admin-1',
      role: 'admin',
      approval_status: 'approved',
      full_name: 'Primary Admin',
      email: 'admin@dwayz.academy',
      enrolled_track: 'Administrator',
    });

    // Register two learners using the exact 0017 signup workflow
    this.registerLearner('learner-1', 'Kato Brian', 'kato@example.com');
    this.registerLearner('learner-2', 'Namukasa Sarah', 'sarah@example.com');

    // Restricted / suspended legacy user for negative governance tests
    this.profiles.set('suspended-learner', {
      id: 'suspended-learner',
      role: 'learner',
      approval_status: 'suspended',
      full_name: 'Suspended User',
      email: 'suspended@example.com',
      enrolled_track: 'Free Course',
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

  /** Mirrors handle_new_user() + trg_assign_default_free_pool_on_approval from 0003 + 0017 */
  registerLearner(id: string, fullName: string, email: string): SimProfile {
    const profile: SimProfile = {
      id,
      role: 'learner',
      approval_status: 'approved',
      full_name: fullName,
      email,
      enrolled_track: 'Free Course',
    };
    this.profiles.set(id, profile);

    const freePkg = this.packages.get('pkg-free')!;
    const mem: SimMembership = {
      id: this.nextId('mem'),
      user_id: id,
      package_id: freePkg.id,
      status: 'active',
      source: 'approval_default',
      payment_record_id: null,
    };
    this.memberships.push(mem);
    for (const cId of freePkg.courseIds) {
      this.enrollments.push({
        user_id: id,
        course_id: cId,
        status: 'active',
      });
    }
    this.history.push({
      user_id: id,
      from_package_id: null,
      to_package_id: freePkg.id,
      payment_record_id: null,
      action: 'assigned_default',
    });
    return profile;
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
      payerPhone: string;
      learnerNote?: string;
      clientSuppliedAmountUgx?: number;
    }
  ): SimPaymentRecord {
    const actor = this.profiles.get(actorId);
    if (!actor || actor.role !== 'learner' || actor.approval_status !== 'approved') {
      throw new Error('Only active learners may submit course upgrade payments.');
    }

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

    if (
      typeof input.clientSuppliedAmountUgx === 'number' &&
      input.clientSuppliedAmountUgx !== pkg.price_ugx
    ) {
      throw new Error(
        `Submitted amount (${input.clientSuppliedAmountUgx} UGX) does not match package price (${pkg.price_ugx} UGX).`
      );
    }

    const activeMem = this.memberships.find(
      (m) => m.user_id === actorId && m.status === 'active'
    );
    if (activeMem?.package_id === pkg.id) {
      throw new Error(`Your account already holds an active membership for ${pkg.name}.`);
    }

    // Supersede any older pending manual submission from same learner
    for (const p of this.payments) {
      if (p.user_id === actorId && p.verification_status === 'pending') {
        p.verification_status = 'cancelled';
        p.paid_at = null;
        p.review_flagged = false;
      }
    }

    const internalRef = `DWAYZ-PAY-20261213-${String(this.seq + 1).padStart(8, '0')}`;
    const nowIso = new Date().toISOString();
    const record: SimPaymentRecord = {
      id: this.nextId('pay'),
      user_id: actorId,
      package_id: pkg.id,
      amount_ugx: pkg.price_ugx,
      currency: 'UGX',
      payment_method: input.paymentMethod,
      external_reference: internalRef,
      merchant_reference: internalRef,
      provider: 'manual',
      payer_phone: phoneCheck.phone,
      learner_note: (input.learnerNote ?? '').trim(),
      paid_at: null,
      verification_status: 'pending',
      review_flagged: false,
      flagged_reason: '',
      flagged_by: null,
      rejection_reason: '',
      rejected_by: null,
      verified_by: null,
      verification_notes: `Submitted ${merchant.display_name} payment confirmation from ${phoneCheck.phone} (Ref: ${internalRef}) for manual verification.`,
      created_at: nowIso,
    };
    this.payments.push(record);

    this.notifications.push({
      id: this.nextId('notif'),
      user_id: actorId,
      event_type: 'payment_submitted',
      title: `${pkg.name} Payment Submitted — Pending Verification`,
      body: `Payment confirmation ${internalRef} from ${phoneCheck.phone} submitted.`,
      related_payment_id: record.id,
      is_read: false,
    });

    return record;
  }

  /** Mirrors AdminPaymentsSection phoneMatchMap duplicate phone detection */
  findMatchingPhoneSubmissions(paymentId: string): SimPaymentRecord[] {
    const target = this.payments.find((p) => p.id === paymentId);
    if (!target || !target.payer_phone) return [];
    return this.payments.filter(
      (p) => p.id !== target.id && p.payer_phone === target.payer_phone
    );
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
    notes = '',
    verifiedReference?: string
  ): Promise<SimMembership> {
    this.requireAdmin(actorId);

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
          'Learner account must be active before a paid package membership can be activated.'
        );
      }
      const pkg = this.packages.get(payment.package_id);
      if (!pkg || !pkg.is_active) throw new Error('Package unavailable.');
      if (payment.amount_ugx < pkg.price_ugx) {
        throw new Error('Payment amount is below package price.');
      }

      const prevPaymentState = { ...payment };
      const prevMemberships = this.memberships.map((m) => ({ ...m }));
      const prevHistory = this.history.map((h) => ({ ...h }));
      const prevEnrollments = this.enrollments.map((e) => ({ ...e }));
      const prevNotifications = this.notifications.map((n) => ({ ...n }));

      try {
        if (verifiedReference?.trim()) {
          payment.external_reference = verifiedReference.trim().toUpperCase();
        }
        payment.verification_status = 'verified';
        payment.paid_at = new Date().toISOString();
        payment.verified_by = actorId;
        payment.review_flagged = false;
        payment.verification_notes =
          notes.trim() ||
          `Verified incoming payment from ${payment.payer_phone} (Ref: ${payment.merchant_reference}).`;

        if (this.simulateActivationFailure) {
          throw new Error('Simulated membership activation failure inside transaction.');
        }

        const priorActive = this.memberships.find(
          (m) => m.user_id === payment.user_id && m.status === 'active'
        );
        if (priorActive) {
          priorActive.status = 'superseded';
        }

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
            body: `Your ${pkg.name} payment (Ref: ${payment.merchant_reference}, Phone: ${payment.payer_phone}) has been verified.`,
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
    payment.paid_at = null;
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

  const db = new RegistrationAndPaymentDbHarness();

  // Scenario 1: New registration automatically approves & grants Free Course + General Community Chat ONLY
  const newlyRegistered = db.registerLearner(
    'learner-new',
    'Atuhaire Grace',
    'grace@example.com'
  );
  assert.equal(newlyRegistered.role, 'learner');
  assert.equal(newlyRegistered.approval_status, 'approved');
  const activeNewMems = db.memberships.filter(
    (m) => m.user_id === 'learner-new' && m.status === 'active'
  );
  assert.equal(activeNewMems.length, 1);
  assert.equal(activeNewMems[0].package_id, 'pkg-free');
  assert.deepEqual(db.getAccessibleCourses('learner-new'), ['course-orientation']);
  assert.deepEqual(db.getAccessibleChatRooms('learner-new'), ['general-community-chat']);
  recordPass(
    '1. New registration auto-approves, assigns single free_pool package, and unlocks Free Course + General Chat only'
  );

  // Activate merchant channels via admin RPC
  db.adminUpsertMerchantSetting('admin-1', {
    network: 'mtn_momo',
    displayName: 'MTN Mobile Money',
    merchantCode: 'TEST-MTN-001',
    merchantAccountName: 'DWAYZ Forex Academy',
    instructions: 'Dial *165*3# and submit sender phone number.',
    isActive: true,
  });
  db.adminUpsertMerchantSetting('admin-1', {
    network: 'airtel_money',
    displayName: 'Airtel Money',
    merchantCode: 'TEST-AIRTEL-002',
    merchantAccountName: 'DWAYZ Forex Academy',
    instructions: 'Dial *185*9# and submit sender phone number.',
    isActive: true,
  });

  // Scenario 2: Ugandan phone normalization (077XXXXXXX, 25677XXXXXXX, +25677XXXXXXX)
  for (const variant of ['0772112233', '256772112233', '+256772112233', '0772 112 233']) {
    const serverNorm = normalizeUgandaPhone(variant);
    assert.equal(serverNorm.ok, true);
    if (serverNorm.ok) {
      assert.equal(serverNorm.phone, '+256772112233');
    }
    const clientNorm = inspectUgandaPhoneInput(variant);
    assert.equal(clientNorm.valid, true);
    assert.equal(clientNorm.normalized, '+256772112233');
  }
  for (const invalidPhone of ['', '12345', '07721122', '+254712345678', '0801112223']) {
    assert.equal(normalizeUgandaPhone(invalidPhone).ok, false);
    assert.equal(inspectUgandaPhoneInput(invalidPhone).valid, false);
  }
  assert.equal(inspectUgandaPhoneInput('256772112233').inferredNetwork, 'mtn_momo');
  assert.equal(inspectUgandaPhoneInput('0701445566').inferredNetwork, 'airtel_money');
  recordPass(
    '2. Ugandan phone numbers normalized across 077XXXXXXX, 25677XXXXXXX, and +25677XXXXXXX; invalid formats rejected'
  );

  // Scenario 3: MTN Mobile Money phone-only submission remains pending (no auto-approve, paid_at NULL)
  const mtnPay = db.submitManualPayment('learner-1', {
    packageId: 'pkg-psych',
    paymentMethod: 'mtn_momo',
    payerPhone: '256772112233',
    learnerNote: 'Paid from personal MTN line',
  });
  assert.equal(mtnPay.payment_method, 'mtn_momo');
  assert.equal(mtnPay.payer_phone, '+256772112233');
  assert.equal(mtnPay.amount_ugx, 100000);
  assert.equal(mtnPay.verification_status, 'pending');
  assert.equal(mtnPay.paid_at, null);
  assert.match(mtnPay.merchant_reference, /^DWAYZ-PAY-\d{8}-[A-Z0-9]+$/);
  assert.equal(mtnPay.external_reference, mtnPay.merchant_reference);
  // Psychological Course must NOT unlock before admin approval
  assert.deepEqual(db.getAccessibleCourses('learner-1'), ['course-orientation']);
  assert.deepEqual(db.getAccessibleChatRooms('learner-1'), ['general-community-chat']);
  recordPass(
    '3. MTN phone-only submission records internal DWAYZ-PAY ref, stays pending (paid_at=null), and keeps paid access locked'
  );

  // Scenario 4: Airtel Money Full Course submission enforces 200,000 UGX
  const airtelPay = db.submitManualPayment('learner-2', {
    packageId: 'pkg-full',
    paymentMethod: 'airtel_money',
    payerPhone: '0701445566',
  });
  assert.equal(airtelPay.payment_method, 'airtel_money');
  assert.equal(airtelPay.payer_phone, '+256701445566');
  assert.equal(airtelPay.amount_ugx, 200000);
  assert.equal(airtelPay.currency, 'UGX');
  assert.equal(airtelPay.verification_status, 'pending');
  recordPass('4. Airtel Full Course submission enforces 200,000 UGX and stays pending');

  // Scenario 5: Duplicate/matching sender phone detection alerts admin without blocking valid submissions
  const samePhoneOtherLearner = db.submitManualPayment('learner-new', {
    packageId: 'pkg-psych',
    paymentMethod: 'mtn_momo',
    payerPhone: '+256772112233', // same phone as learner-1
  });
  const matchingForMtnPay = db.findMatchingPhoneSubmissions(mtnPay.id);
  assert.equal(matchingForMtnPay.length, 1);
  assert.equal(matchingForMtnPay[0].id, samePhoneOtherLearner.id);
  recordPass('5. Duplicate/matching sender phone numbers detected cleanly for admin review');

  // Scenario 6: Frontend amount tampering blocked
  assert.throws(
    () =>
      db.submitManualPayment('learner-1', {
        packageId: 'pkg-full',
        paymentMethod: 'mtn_momo',
        payerPhone: '0772112233',
        clientSuppliedAmountUgx: 5000,
      }),
    /does not match package price/i
  );
  recordPass('6. Frontend amount tampering blocked; server package price authoritative');

  // Scenario 7: Self-approval & non-admin controls blocked
  await assert.rejects(
    () => db.adminApproveManualPayment('learner-1', mtnPay.id),
    /Only approved administrators/i
  );
  db.profiles.set('admin-2', {
    id: 'admin-2',
    role: 'admin',
    approval_status: 'approved',
    full_name: 'Second Admin',
    email: 'admin2@dwayz.academy',
    enrolled_track: 'Administrator',
  });
  db.payments.push({
    ...mtnPay,
    id: 'pay-self-admin',
    user_id: 'admin-2',
    merchant_reference: 'DWAYZ-PAY-SELF-01',
    external_reference: 'DWAYZ-PAY-SELF-01',
    verification_status: 'pending',
  });
  await assert.rejects(
    () => db.adminApproveManualPayment('admin-2', 'pay-self-admin'),
    /cannot approve or verify their own payments/i
  );
  assert.throws(() => db.adminListPayments('learner-1'), /Only approved administrators/i);
  assert.throws(
    () => db.adminRejectManualPayment('learner-2', mtnPay.id, 'Unauthorized reject'),
    /Only approved administrators/i
  );
  recordPass('7. Self-approval and non-admin payment actions blocked');

  // Scenario 8: Admin approves MTN submission -> activates tier, sets paid_at, notifies learner
  const activatedMem = await db.adminApproveManualPayment(
    'admin-1',
    mtnPay.id,
    'Matched incoming MTN merchant transfer from +256772112233'
  );
  assert.equal(activatedMem.package_id, 'pkg-psych');
  assert.equal(activatedMem.status, 'active');
  assert.equal(activatedMem.source, 'manual_payment');
  const verifiedMtn = db.payments.find((p) => p.id === mtnPay.id)!;
  assert.equal(verifiedMtn.verification_status, 'verified');
  assert.ok(verifiedMtn.paid_at !== null);
  assert.deepEqual(db.getAccessibleCourses('learner-1'), ['course-psych-mindset']);
  assert.deepEqual(db.getAccessibleChatRooms('learner-1'), ['psychological-course-chat']);
  recordPass(
    '8. Admin approval sets paid_at, verifies payment, activates single tier, and unlocks chat/courses'
  );

  // Scenario 9: Admin flag & reject preserve existing Free Course membership
  const flagged = db.adminFlagManualPayment(
    'admin-1',
    samePhoneOtherLearner.id,
    'Shared phone number matches another submission; awaiting merchant timestamp confirmation.'
  );
  assert.equal(flagged.review_flagged, true);
  assert.equal(flagged.verification_status, 'pending');
  const rejected = db.adminRejectManualPayment(
    'admin-1',
    samePhoneOtherLearner.id,
    'No separate incoming transfer found for this submission.'
  );
  assert.equal(rejected.verification_status, 'rejected');
  assert.equal(rejected.review_flagged, false);
  assert.equal(
    db.memberships.find((m) => m.user_id === 'learner-new' && m.status === 'active')?.package_id,
    'pkg-free'
  );
  recordPass('9. Admin flag and rejection preserve existing membership and notify learner');

  // Scenario 10: Concurrent approvals serialized + atomic rollback on failure
  const settled = await Promise.allSettled([
    db.adminApproveManualPayment('admin-1', airtelPay.id),
    db.adminApproveManualPayment('admin-1', airtelPay.id),
  ]);
  assert.equal(settled.filter((s) => s.status === 'fulfilled').length, 1);
  assert.equal(settled.filter((s) => s.status === 'rejected').length, 1);
  assert.equal(
    db.memberships.filter((m) => m.user_id === 'learner-2' && m.status === 'active').length,
    1
  );

  const rollbackPay = db.submitManualPayment('learner-2', {
    packageId: 'pkg-psych',
    paymentMethod: 'mtn_momo',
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
  recordPass('10. Concurrent approval lock and atomic rollback verified');

  // Scenario 11: Restricted/suspended learner cannot submit manual payments; cross-learner RLS enforced
  assert.throws(
    () => db.learnerFetchPaymentById('learner-1', airtelPay.id),
    /RLS denied/i
  );
  assert.throws(
    () =>
      db.submitManualPayment('suspended-learner', {
        packageId: 'pkg-full',
        paymentMethod: 'mtn_momo',
        payerPhone: '0772112233',
      }),
    /Only active learners/i
  );

  // Verify retired Kawrie Edge Functions remain 410 Gone
  assert.equal(
    handleRetiredKawrieRequest(
      new Request('https://example.com/functions/v1/kawrie-initiate-payment', { method: 'POST' })
    ).status,
    410
  );
  assert.equal(
    handleRetiredKawrieStatusRequest(
      new Request('https://example.com/functions/v1/kawrie-payment-status', { method: 'POST' })
    ).status,
    410
  );
  assert.equal(handleRetiredKawrieWebhookRequest().status, 410);

  // Verify SQL 0017 migration + preserved LworxPay + retired Kawrie client absence
  const rootDir = path.resolve(import.meta.dirname, '..');
  const sql0017 = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/0017_auto_approve_and_phone_manual_payments.sql'),
    'utf8'
  );
  assert.match(sql0017, /'learner',\s*'approved'/);
  assert.match(sql0017, /DROP FUNCTION IF EXISTS public\.submit_manual_mobile_money_payment\(uuid, text, text, text, text\)/);
  assert.match(sql0017, /CREATE OR REPLACE FUNCTION public\.submit_manual_mobile_money_payment\(/);
  assert.match(sql0017, /idx_payment_records_manual_phone/);
  assert.match(sql0017, /admin_approve_manual_payment/);

  const membershipSvc = fs.readFileSync(
    path.join(rootDir, 'src/services/membershipService.ts'),
    'utf8'
  );
  assert.match(membershipSvc, /initiateLworxPayPayment/);
  assert.match(membershipSvc, /checkLworxPayPaymentStatus/);
  assert.equal(/initiateKawriePackagePayment|checkKawriePaymentStatus/.test(membershipSvc), false);

  const manualModal = fs.readFileSync(
    path.join(rootDir, 'src/components/ManualPaymentModal.tsx'),
    'utf8'
  );
  assert.match(manualModal, /Phone number used to make payment/);
  assert.equal(/Mobile Money Transaction ID|Auto-Fill From SMS|Paste &amp; Detect SMS/.test(manualModal), false);

  recordPass(
    '11. Suspended learner & RLS blocks verified, LworxPay preserved, retired Kawrie 410 intact, and SQL 0017 invariants confirmed'
  );

  for (const line of results) {
    console.log(line);
  }
  console.log(`\nAll ${results.length} registration & manual payment scenarios passed.`);
}

runTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
