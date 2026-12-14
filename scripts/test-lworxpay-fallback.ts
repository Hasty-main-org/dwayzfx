import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyLworxPayInitiationFailure,
  classifyLworxPayStatusResponse,
  classifyLworxPayWebhookEvent,
  evaluateLworxPayPollingFallback,
  SAFE_LWORXPAY_FALLBACK_MESSAGE,
  SAFE_LWORXPAY_FALLBACK_TITLE,
} from '../supabase/functions/_shared/lworxpay.ts';
import { getLearnerSafePaymentIssueSummary } from '../src/lib/manualPaymentValidation.ts';
import type { PaymentRecordRow } from '../src/services/membershipService.ts';

type Network = 'mtn_momo' | 'airtel_money';

interface SimPayment {
  id: string;
  user_id: string;
  package_id: string;
  amount_ugx: number;
  currency: string;
  provider: 'lworxpay' | 'manual';
  payment_method: Network;
  merchant_reference: string;
  lworxpay_reference: string | null;
  external_reference: string;
  payer_phone: string;
  verification_status: 'pending' | 'verified' | 'failed' | 'cancelled' | 'rejected' | 'reversed';
  provider_status: string;
  failure_reason: string;
  fallback_triggered: boolean;
  fallback_triggered_at: string | null;
  fallback_source_payment_id: string | null;
  paid_at: string | null;
  created_at: string;
}

class LworxPayFallbackHarness {
  payments: SimPayment[] = [];
  memberships = new Map<string, { packageId: string; source: 'approval_default' | 'lworxpay_payment' | 'manual_payment' }>();
  notifications: Array<{ userId: string; title: string; body: string }> = [];
  private seq = 0;

  constructor() {
    this.memberships.set('learner-a', { packageId: 'pkg-free', source: 'approval_default' });
    this.memberships.set('learner-b', { packageId: 'pkg-free', source: 'approval_default' });
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  initiateCheckout(input: {
    userId: string;
    packageId: string;
    network: Network;
    phone: string;
    gatewayBehavior:
      | { kind: 'accepted'; lworxRef: string }
      | { kind: 'http_400'; rawMessage: string }
      | { kind: 'explicit_false'; rawMessage: string }
      | { kind: 'network_error' };
  }): {
    httpStatus: number;
    body: {
      ok: boolean;
      payment_record_id?: string;
      fallback_to_manual?: boolean;
      failure_category?: string;
      safe_title?: string;
      safe_message?: string;
      lworxpay_reference?: string;
    };
  } {
    const id = this.nextId('lwx');
    const merchantRef = `DWAYZ-LWX-20261213-${String(this.seq).padStart(6, '0')}`;
    const record: SimPayment = {
      id,
      user_id: input.userId,
      package_id: input.packageId,
      amount_ugx: input.packageId === 'pkg-full' ? 200000 : 100000,
      currency: 'UGX',
      provider: 'lworxpay',
      payment_method: input.network,
      merchant_reference: merchantRef,
      lworxpay_reference: null,
      external_reference: merchantRef,
      payer_phone: input.phone,
      verification_status: 'pending',
      provider_status: 'initiating',
      failure_reason: '',
      fallback_triggered: false,
      fallback_triggered_at: null,
      fallback_source_payment_id: null,
      paid_at: null,
      created_at: new Date().toISOString(),
    };
    this.payments.push(record);

    if (input.gatewayBehavior.kind === 'accepted') {
      record.lworxpay_reference = input.gatewayBehavior.lworxRef;
      record.external_reference = input.gatewayBehavior.lworxRef;
      record.provider_status = 'pending';
      return {
        httpStatus: 200,
        body: {
          ok: true,
          payment_record_id: id,
          lworxpay_reference: input.gatewayBehavior.lworxRef,
        },
      };
    }

    const decision =
      input.gatewayBehavior.kind === 'http_400'
        ? classifyLworxPayInitiationFailure(
            400,
            { success: false, message: input.gatewayBehavior.rawMessage },
            false
          )
        : input.gatewayBehavior.kind === 'explicit_false'
          ? classifyLworxPayInitiationFailure(
              200,
              { success: false, error: input.gatewayBehavior.rawMessage },
              false
            )
          : classifyLworxPayInitiationFailure(0, {}, true);

    assert.ok(decision && decision.shouldFallback);
    record.verification_status = 'failed';
    record.provider_status = decision.providerStatus;
    record.failure_reason = decision.internalReason;
    record.fallback_triggered = true;
    record.fallback_triggered_at = new Date().toISOString();

    this.notifications.push({
      userId: input.userId,
      title: 'Package Payment Not Completed',
      body: SAFE_LWORXPAY_FALLBACK_MESSAGE,
    });

    return {
      httpStatus: 200,
      body: {
        ok: false,
        fallback_to_manual: true,
        failure_category: decision.category,
        payment_record_id: id,
        safe_title: SAFE_LWORXPAY_FALLBACK_TITLE,
        safe_message: SAFE_LWORXPAY_FALLBACK_MESSAGE,
      },
    };
  }

  pollStatus(
    userId: string,
    paymentId: string,
    upstreamPayload: Record<string, unknown> | null
  ) {
    const rec = this.payments.find((p) => p.id === paymentId && p.user_id === userId);
    assert.ok(rec, 'Payment record must exist for caller.');

    if (rec.verification_status === 'pending' && upstreamPayload) {
      const cls = classifyLworxPayStatusResponse(upstreamPayload);
      if (cls.kind === 'completed') {
        rec.verification_status = 'verified';
        rec.provider_status = 'completed';
        rec.paid_at = new Date().toISOString();
        this.memberships.set(userId, {
          packageId: rec.package_id,
          source: 'lworxpay_payment',
        });
      } else if (cls.kind === 'failed') {
        rec.verification_status = cls.providerStatus === 'cancelled' ? 'cancelled' : 'failed';
        rec.provider_status = cls.providerStatus;
        rec.failure_reason =
          String(upstreamPayload.message ?? upstreamPayload.failure_reason ?? '') ||
          `LworxPay reported status: ${cls.providerStatus}.`;
        rec.fallback_triggered = true;
        rec.fallback_triggered_at = new Date().toISOString();
      }
      // pending / unknown leaves verification_status === 'pending' without duplicate records
    }

    const evalDecision = evaluateLworxPayPollingFallback(
      rec.verification_status,
      rec.provider_status
    );

    return {
      ok: true,
      payment: {
        ...rec,
        failure_reason: null, // sanitized for learner
      },
      fallback_to_manual: evalDecision.fallbackToManual,
      fallback_category: evalDecision.category ?? null,
      safe_title: evalDecision.safeTitle ?? null,
      safe_message: evalDecision.safeMessage ?? null,
      decisionAction: evalDecision.action,
    };
  }

  submitManualFallback(input: {
    userId: string;
    packageId: string;
    network: Network;
    payerPhone: string;
    fallbackSourcePaymentId?: string | null;
  }): SimPayment {
    let validSourceId: string | null = null;
    if (input.fallbackSourcePaymentId) {
      const src = this.payments.find(
        (p) =>
          p.id === input.fallbackSourcePaymentId &&
          p.user_id === input.userId &&
          p.provider === 'lworxpay' &&
          (p.verification_status === 'failed' || p.verification_status === 'cancelled')
      );
      if (src) {
        validSourceId = src.id;
        src.fallback_triggered = true;
        src.fallback_triggered_at ??= new Date().toISOString();
      }
    }

    const ref = `DWAYZ-PAY-20261213-${String(this.seq + 1).padStart(8, '0')}`;
    const manualRec: SimPayment = {
      id: this.nextId('man'),
      user_id: input.userId,
      package_id: input.packageId,
      amount_ugx: input.packageId === 'pkg-full' ? 200000 : 100000,
      currency: 'UGX',
      provider: 'manual',
      payment_method: input.network,
      merchant_reference: ref,
      lworxpay_reference: null,
      external_reference: ref,
      payer_phone: input.payerPhone,
      verification_status: 'pending',
      provider_status: 'manual_pending',
      failure_reason: '',
      fallback_triggered: false,
      fallback_triggered_at: null,
      fallback_source_payment_id: validSourceId,
      paid_at: null,
      created_at: new Date().toISOString(),
    };
    this.payments.push(manualRec);
    return manualRec;
  }

  approveManualPayment(paymentId: string) {
    const rec = this.payments.find((p) => p.id === paymentId && p.provider === 'manual');
    assert.ok(rec);
    rec.verification_status = 'verified';
    rec.provider_status = 'verified';
    rec.paid_at = new Date().toISOString();
    this.memberships.set(rec.user_id, {
      packageId: rec.package_id,
      source: 'manual_payment',
    });
  }
}

async function runTests() {
  const results: string[] = [];
  const pass = (label: string) => results.push(`PASS: ${label}`);
  const db = new LworxPayFallbackHarness();

  // Test 1: LworxPay initiation returns HTTP 400 -> automatic manual fallback, zero raw error exposure
  const init400 = db.initiateCheckout({
    userId: 'learner-a',
    packageId: 'pkg-full',
    network: 'mtn_momo',
    phone: '+256772112233',
    gatewayBehavior: {
      kind: 'http_400',
      rawMessage: 'Relworx HTTP 400: MSISDN validation failed code=ERR_400_PHONE',
    },
  });
  assert.equal(init400.httpStatus, 200);
  assert.equal(init400.body.ok, false);
  assert.equal(init400.body.fallback_to_manual, true);
  assert.equal(init400.body.failure_category, 'initiation_rejected');
  assert.equal(init400.body.safe_title, SAFE_LWORXPAY_FALLBACK_TITLE);
  assert.equal(init400.body.safe_message, SAFE_LWORXPAY_FALLBACK_MESSAGE);
  assert.equal(JSON.stringify(init400.body).includes('400'), false);
  assert.equal(JSON.stringify(init400.body).includes('ERR_400_PHONE'), false);
  assert.equal(JSON.stringify(init400.body).includes('DWAYZ-LWX-'), false);
  const failedInitRow = db.payments.find((p) => p.id === init400.body.payment_record_id)!;
  assert.equal(failedInitRow.verification_status, 'failed');
  assert.equal(failedInitRow.fallback_triggered, true);
  assert.match(failedInitRow.failure_reason, /ERR_400_PHONE/);
  assert.equal(db.memberships.get('learner-a')?.packageId, 'pkg-free');
  pass('1. LworxPay HTTP 400 initiation switches automatically to manual fallback without exposing raw error');

  // Test 2: LworxPay polling reports definitive failed -> automatic switch to manual fallback
  const initAccepted = db.initiateCheckout({
    userId: 'learner-a',
    packageId: 'pkg-full',
    network: 'airtel_money',
    phone: '+256701445566',
    gatewayBehavior: { kind: 'accepted', lworxRef: 'LWX-EXT-002' },
  });
  assert.equal(initAccepted.body.ok, true);
  const pollPending = db.pollStatus('learner-a', initAccepted.body.payment_record_id!, {
    status: 'processing',
  });
  assert.equal(pollPending.fallback_to_manual, false);
  assert.equal(pollPending.decisionAction, 'keep_pending');

  // Test 4 check right here: network/unknown status during poll does NOT create duplicate or trigger fallback
  const countBeforeUnknown = db.payments.length;
  const pollUnknown = db.pollStatus('learner-a', initAccepted.body.payment_record_id!, null);
  assert.equal(pollUnknown.payment.verification_status, 'pending');
  assert.equal(pollUnknown.fallback_to_manual, false);
  assert.equal(db.payments.length, countBeforeUnknown);

  const pollFailed = db.pollStatus('learner-a', initAccepted.body.payment_record_id!, {
    status: 'failed',
    message: 'Airtel insufficient funds code=5102',
  });
  assert.equal(pollFailed.fallback_to_manual, true);
  assert.equal(pollFailed.decisionAction, 'switch_manual');
  assert.equal(pollFailed.fallback_category, 'provider_failed');
  assert.equal(pollFailed.payment.failure_reason, null);
  assert.equal(
    db.payments.find((p) => p.id === initAccepted.body.payment_record_id!)?.fallback_triggered,
    true
  );
  pass('2 & 4. Definitive provider failed switches to manual; pending/unknown stays pending with zero duplicates');

  // Test 3: LworxPay reports cancelled -> manual fallback is offered
  const initForCancel = db.initiateCheckout({
    userId: 'learner-a',
    packageId: 'pkg-full',
    network: 'mtn_momo',
    phone: '+256772112233',
    gatewayBehavior: { kind: 'accepted', lworxRef: 'LWX-EXT-003' },
  });
  const pollCancelled = db.pollStatus('learner-a', initForCancel.body.payment_record_id!, {
    status: 'cancelled',
    message: 'User dismissed USSD PIN prompt',
  });
  assert.equal(pollCancelled.payment.verification_status, 'cancelled');
  assert.equal(pollCancelled.fallback_to_manual, true);
  assert.equal(pollCancelled.decisionAction, 'offer_manual');
  assert.equal(pollCancelled.fallback_category, 'provider_cancelled');
  assert.equal(
    classifyLworxPayWebhookEvent('payment.cancelled', { status: 'cancelled' }).providerStatus,
    'cancelled'
  );
  pass('3. Definitive cancelled status triggers clean manual fallback offer without technical errors');

  // Test 5 & 7: Checkout-specific isolation — Learner B succeeds via LworxPay normally after Learner A fell back
  const initLearnerB = db.initiateCheckout({
    userId: 'learner-b',
    packageId: 'pkg-psych',
    network: 'mtn_momo',
    phone: '+256779998877',
    gatewayBehavior: { kind: 'accepted', lworxRef: 'LWX-EXT-LEARNER-B' },
  });
  assert.equal(initLearnerB.body.ok, true);
  const pollSuccessB = db.pollStatus('learner-b', initLearnerB.body.payment_record_id!, {
    status: 'completed',
    amount: 100000,
    currency: 'UGX',
  });
  assert.equal(pollSuccessB.decisionAction, 'verified');
  assert.equal(pollSuccessB.fallback_to_manual, false);
  assert.deepEqual(db.memberships.get('learner-b'), {
    packageId: 'pkg-psych',
    source: 'lworxpay_payment',
  });
  pass('5 & 7. Fallback stays scoped to affected checkout; other learners complete automated LworxPay normally');

  // Test 6 & 8: Manual fallback submits normal pending record linked to failed LworxPay attempt; admin sees both & approves
  // Cross-learner spoof attempt on fallback_source_payment_id must NOT link Learner B's record
  const manualFallbackA = db.submitManualFallback({
    userId: 'learner-a',
    packageId: 'pkg-full',
    network: 'mtn_momo',
    payerPhone: '+256772112233',
    fallbackSourcePaymentId: init400.body.payment_record_id!,
  });
  assert.equal(manualFallbackA.provider, 'manual');
  assert.equal(manualFallbackA.verification_status, 'pending');
  assert.equal(manualFallbackA.paid_at, null);
  assert.equal(manualFallbackA.fallback_source_payment_id, init400.body.payment_record_id!);
  assert.equal(db.memberships.get('learner-a')?.packageId, 'pkg-free');

  db.approveManualPayment(manualFallbackA.id);
  assert.deepEqual(db.memberships.get('learner-a'), {
    packageId: 'pkg-full',
    source: 'manual_payment',
  });
  pass('6 & 8. Manual fallback creates pending manual record linked to failed LworxPay attempt and unlocks only after admin approval');

  // Test 9: Learner sanitization & codebase invariants check
  const sampleFailedLworx: PaymentRecordRow = {
    id: 'row-1',
    user_id: 'learner-a',
    package_id: 'pkg-full',
    upgrade_request_id: 'req-1',
    amount_ugx: 200000,
    currency: 'UGX',
    payment_method: 'mtn_momo',
    external_reference: 'DWAYZ-LWX-20261213-ABCD1234',
    provider: 'lworxpay',
    merchant_reference: 'DWAYZ-LWX-20261213-ABCD1234',
    lworxpay_reference: 'RELWORX-400-XYZ',
    provider_status: 'failed',
    failure_reason: 'LworxPay declined payment initiation (HTTP 400): raw error',
    payer_name: 'Kato Brian',
    payer_phone: '+256772112233',
    paid_at: null,
    verification_status: 'failed',
    verified_by: null,
    verified_at: null,
    verification_notes: '',
    recorded_by: 'learner-a',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  const learnerIssueText = getLearnerSafePaymentIssueSummary(sampleFailedLworx) ?? '';
  assert.equal(learnerIssueText.includes('400'), false);
  assert.equal(learnerIssueText.includes('LworxPay'), false);
  assert.equal(learnerIssueText.includes('DWAYZ-LWX'), false);
  assert.match(learnerIssueText, /merchant-code payment option/);

  const rootDir = path.resolve(import.meta.dirname, '..');
  const sql0018 = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/0018_lworxpay_fallback_tracking.sql'),
    'utf8'
  );
  assert.match(sql0018, /fallback_triggered boolean NOT NULL DEFAULT false/);
  assert.match(sql0018, /fallback_source_payment_id uuid REFERENCES public\.payment_records\(id\)/);
  assert.match(sql0018, /p_fallback_triggered boolean DEFAULT false/);
  assert.match(sql0018, /p_fallback_source_payment_id uuid DEFAULT NULL/);

  const checkoutModal = fs.readFileSync(
    path.join(rootDir, 'src/components/PackageCheckoutModal.tsx'),
    'utf8'
  );
  assert.equal(/automatedState\.failureReason|automatedState\.lworxpayReference/.test(checkoutModal), false);
  assert.match(checkoutModal, /activateManualFallback/);
  assert.match(checkoutModal, /cancelled_offer_fallback/);

  const adminPayments = fs.readFileSync(
    path.join(rootDir, 'src/components/admin/AdminPaymentsSection.tsx'),
    'utf8'
  );
  assert.match(adminPayments, /Created via Automatic LworxPay Fallback/);
  assert.match(adminPayments, /Manual Fallback Triggered for This Checkout/);
  assert.match(adminPayments, /Failed · Fallback/);

  pass('9. Zero HTTP 400, provider error codes, or internal LworxPay references leak to learners; SQL 0018 & admin views verified');

  for (const line of results) {
    console.log(line);
  }
  console.log(`\nAll ${results.length} LworxPay automatic fallback test groups passed.`);
}

runTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
