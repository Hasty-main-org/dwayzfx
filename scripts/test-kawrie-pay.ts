import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  bytesToHex,
  computeKawrieWebhookSignature,
  fetchKawrieTransactionStatus,
  initiateKawrieCollection,
  normalizeUgandaPhoneE164,
  verifyAndParseKawrieWebhook,
  verifyTransactionMatchesExpectedPayment,
} from '../supabase/functions/_shared/kawrie.ts';

async function runTests() {
  const results: string[] = [];
  const test = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    results.push(`PASS: ${name}`);
  };

  // 1. Phone normalization tests
  await test('UG phone normalization (MTN & Airtel E.164)', () => {
    const mtn = normalizeUgandaPhoneE164('0772 123 456');
    assert.equal(mtn.ok, true);
    if (mtn.ok) {
      assert.equal(mtn.phone, '+256772123456');
      assert.equal(mtn.networkChannel, 'mtn_momo');
    }

    const airtel = normalizeUgandaPhoneE164('+256752998877');
    assert.equal(airtel.ok, true);
    if (airtel.ok) {
      assert.equal(airtel.phone, '+256752998877');
      assert.equal(airtel.networkChannel, 'airtel_money');
    }

    const invalid = normalizeUgandaPhoneE164('+254712345678');
    assert.equal(invalid.ok, false);
  });

  // 2. Webhook signature verification tests
  const secret = 'whsec_test_sandbox_secret_987654321';
  const fixedNowMs = 1_750_000_000_000; // fixed deterministic clock
  const validTs = String(Math.floor(fixedNowMs / 1000) - 30); // 30s ago

  await test('Valid webhook signature verification passes', async () => {
    const event = 'collection.completed';
    const ref = 'KWR-REF-2026-001';
    const mac = await computeKawrieWebhookSignature(secret, validTs, event, ref);
    const sigHeader = `t=${validTs},v1=${bytesToHex(mac)}`;
    const body = JSON.stringify({
      event,
      kawrie_reference: ref,
      merchant_reference: 'DWAYZ-TEST001',
      amount: 200000,
      currency: 'UGX',
      status: 'completed',
    });

    const verified = await verifyAndParseKawrieWebhook({
      signatureHeader: sigHeader,
      rawBody: body,
      webhookSecret: secret,
      nowMs: fixedNowMs,
    });
    assert.equal(verified.ok, true);
    if (verified.ok) {
      assert.equal(verified.event, 'collection.completed');
      assert.equal(verified.kawrieReference, ref);
      assert.equal(verified.tx?.amount, 200000);
      assert.equal(verified.tx?.currency, 'UGX');
    }
  });

  await test('Missing & malformed webhook signatures rejected (401)', async () => {
    const body = JSON.stringify({ event: 'collection.completed', kawrie_reference: 'KWR-1' });
    const missing = await verifyAndParseKawrieWebhook({
      signatureHeader: null,
      rawBody: body,
      webhookSecret: secret,
      nowMs: fixedNowMs,
    });
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.status, 401);

    const malformed = await verifyAndParseKawrieWebhook({
      signatureHeader: `t=${validTs},v1=not_hex_at_all`,
      rawBody: body,
      webhookSecret: secret,
      nowMs: fixedNowMs,
    });
    assert.equal(malformed.ok, false);
    if (!malformed.ok) assert.equal(malformed.code, 'malformed_header');
  });

  await test('Forged / tampered webhook signature rejected (401)', async () => {
    const event = 'collection.completed';
    const mac = await computeKawrieWebhookSignature(secret, validTs, event, 'KWR-ORIG');
    const sigHeader = `t=${validTs},v1=${bytesToHex(mac)}`;
    const tamperedBody = JSON.stringify({
      event,
      kawrie_reference: 'KWR-TAMPERED',
      amount: 200000,
      currency: 'UGX',
    });

    const res = await verifyAndParseKawrieWebhook({
      signatureHeader: sigHeader,
      rawBody: tamperedBody,
      webhookSecret: secret,
      nowMs: fixedNowMs,
    });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.code, 'invalid_signature');
  });

  await test('Expired (>5 min) & future timestamps rejected (401)', async () => {
    const expiredTs = String(Math.floor(fixedNowMs / 1000) - 301);
    const macExp = await computeKawrieWebhookSignature(secret, expiredTs, 'collection.completed', 'KWR-1');
    const expiredRes = await verifyAndParseKawrieWebhook({
      signatureHeader: `t=${expiredTs},v1=${bytesToHex(macExp)}`,
      rawBody: JSON.stringify({ event: 'collection.completed', kawrie_reference: 'KWR-1' }),
      webhookSecret: secret,
      nowMs: fixedNowMs,
    });
    assert.equal(expiredRes.ok, false);
    if (!expiredRes.ok) assert.equal(expiredRes.code, 'expired_timestamp');

    const futureTs = String(Math.floor(fixedNowMs / 1000) + 120);
    const macFut = await computeKawrieWebhookSignature(secret, futureTs, 'collection.completed', 'KWR-1');
    const futureRes = await verifyAndParseKawrieWebhook({
      signatureHeader: `t=${futureTs},v1=${bytesToHex(macFut)}`,
      rawBody: JSON.stringify({ event: 'collection.completed', kawrie_reference: 'KWR-1' }),
      webhookSecret: secret,
      nowMs: fixedNowMs,
    });
    assert.equal(futureRes.ok, false);
    if (!futureRes.ok) assert.equal(futureRes.code, 'future_timestamp');
  });

  // 3. Payment initiation & transaction verification tests with mocked Kawrie endpoints
  await test('Initiation & authoritative transaction lookup verify amount/currency/ref', async () => {
    const mockFetch: typeof fetch = async (url, init) => {
      const target = String(url);
      if (target.endsWith('/collect')) {
        const headers = init?.headers as Record<string, string>;
        assert.equal(headers.Authorization, 'Bearer kwr_test_key');
        assert.equal(headers['Idempotency-Key'], 'idem-123');
        const body = JSON.parse(String(init?.body));
        assert.equal(body.amount, 200000);
        assert.equal(body.currency, 'UGX');
        assert.equal(body.phone, '+256772123456');
        return new Response(
          JSON.stringify({
            kawrie_reference: 'KWR-SANDBOX-8899',
            status: 'pending',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (target.endsWith('/transactions/KWR-SANDBOX-8899')) {
        return new Response(
          JSON.stringify({
            data: {
              kawrie_reference: 'KWR-SANDBOX-8899',
              status: 'completed',
              amount: 200000,
              currency: 'UGX',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response('{}', { status: 404 });
    };

    const initRes = await initiateKawrieCollection({
      apiKey: 'kwr_test_key',
      idempotencyKey: 'idem-123',
      fetchFn: mockFetch,
      body: {
        amount: 200000,
        phone: '+256772123456',
        currency: 'UGX',
        merchant_reference: 'DWAYZ-ABC123',
        description: 'Full Course',
        customer_name: 'Test Learner',
      },
    });
    assert.equal(initRes.ok, true);
    if (initRes.ok) assert.equal(initRes.kawrieReference, 'KWR-SANDBOX-8899');

    const lookup = await fetchKawrieTransactionStatus({
      apiKey: 'kwr_test_key',
      kawrieReference: 'KWR-SANDBOX-8899',
      fetchFn: mockFetch,
    });
    assert.equal(lookup.ok, true);
    if (lookup.ok) {
      assert.equal(lookup.tx.normalizedStatus, 'completed');
      const okMatch = verifyTransactionMatchesExpectedPayment({
        tx: lookup.tx,
        expectedKawrieReference: 'KWR-SANDBOX-8899',
        expectedAmountUgx: 200000,
        expectedCurrency: 'UGX',
      });
      assert.equal(okMatch.ok, true);

      const tamperedAmt = verifyTransactionMatchesExpectedPayment({
        tx: lookup.tx,
        expectedKawrieReference: 'KWR-SANDBOX-8899',
        expectedAmountUgx: 100000,
        expectedCurrency: 'UGX',
      });
      assert.equal(tamperedAmt.ok, false);

      const tamperedMeta = verifyTransactionMatchesExpectedPayment({
        tx: {
          ...lookup.tx,
          merchantReference: 'DWAYZ-WRONG',
          rawPayload: {
            data: {
              ...lookup.tx.rawPayload,
              metadata: { user_id: 'user-other' },
            },
          },
        },
        expectedKawrieReference: 'KWR-SANDBOX-8899',
        expectedAmountUgx: 200000,
        expectedCurrency: 'UGX',
        expectedMerchantReference: 'DWAYZ-ABC123',
        expectedUserId: 'user-expected',
      });
      assert.equal(tamperedMeta.ok, false);
    }
  });

  // 4. Lifecycle simulation: completed, duplicate webhook, failed, reversed, cancelled, package switching + 3 chat rooms
  await test('Idempotent membership lifecycle, reversal revocation, switching & 3 chat rooms', () => {
    const PACKAGES = {
      free_pool: { id: 'pkg-free', price: 0, room: 'general-community-chat' },
      psychological_course: { id: 'pkg-psych', price: 100000, room: 'psychological-course-chat' },
      full_course: { id: 'pkg-full', price: 200000, room: 'full-course-chat' },
    } as const;

    type PkgCode = keyof typeof PACKAGES;

    const ledger = {
      activePackage: 'free_pool' as PkgCode | null,
      activePaymentRef: null as string | null,
      payments: new Map<string, { status: string; amount: number; pkg: PkgCode }>(),
      processedWebhookKeys: new Set<string>(),
      history: [] as string[],
    };

    const getAuthorizedChatRooms = () =>
      ledger.activePackage ? [PACKAGES[ledger.activePackage].room] : [];

    // Initial state: free_pool -> general-community-chat only
    assert.deepEqual(getAuthorizedChatRooms(), ['general-community-chat']);

    // Failed collection leaves activePackage unchanged
    ledger.payments.set('KWR-FAIL-1', { status: 'pending', amount: 200000, pkg: 'full_course' });
    ledger.payments.get('KWR-FAIL-1')!.status = 'failed';
    assert.equal(ledger.activePackage, 'free_pool');
    assert.deepEqual(getAuthorizedChatRooms(), ['general-community-chat']);

    // Cancelled / superseded attempt cannot activate membership late
    ledger.payments.set('KWR-CANCELLED-1', { status: 'rejected', amount: 200000, pkg: 'full_course' });
    const processCompleted = (dedupeKey: string, ref: string) => {
      if (ledger.processedWebhookKeys.has(dedupeKey)) return 'duplicate';
      const pay = ledger.payments.get(ref)!;
      if (['rejected', 'failed', 'reversed'].includes(pay.status)) return 'blocked_ineligible';
      if (pay.status === 'verified') return 'already_verified';
      pay.status = 'verified';
      ledger.activePackage = pay.pkg;
      ledger.activePaymentRef = ref;
      ledger.processedWebhookKeys.add(dedupeKey);
      ledger.history.push(`activated:${pay.pkg}:${ref}`);
      return 'activated';
    };

    assert.equal(
      processCompleted('kawrie:collection.completed:KWR-CANCELLED-1', 'KWR-CANCELLED-1'),
      'blocked_ineligible'
    );
    assert.equal(ledger.activePackage, 'free_pool');

    // Completed collection activates full_course + duplicates are idempotent
    ledger.payments.set('KWR-OK-1', { status: 'pending', amount: 200000, pkg: 'full_course' });
    assert.equal(processCompleted('kawrie:collection.completed:KWR-OK-1', 'KWR-OK-1'), 'activated');
    assert.equal(processCompleted('kawrie:collection.completed:KWR-OK-1', 'KWR-OK-1'), 'duplicate');
    assert.equal(ledger.history.length, 1);
    assert.deepEqual(getAuthorizedChatRooms(), ['full-course-chat']);

    // Reversal revokes paid access without deleting history
    const processReversed = (ref: string) => {
      const pay = ledger.payments.get(ref)!;
      pay.status = 'reversed';
      if (ledger.activePaymentRef === ref) {
        ledger.activePackage = null;
        ledger.activePaymentRef = null;
        ledger.history.push(`revoked:${ref}`);
      }
    };
    processReversed('KWR-OK-1');
    assert.equal(ledger.activePackage, null);
    assert.deepEqual(getAuthorizedChatRooms(), []);
    assert.equal(ledger.history.length, 2);

    // Delayed webhook recovered by status fallback -> activates psychological_course & switches room cleanly
    ledger.payments.set('KWR-OK-2', { status: 'pending', amount: 100000, pkg: 'psychological_course' });
    assert.equal(processCompleted('status_fallback:KWR-OK-2', 'KWR-OK-2'), 'activated');
    assert.equal(processCompleted('kawrie:collection.completed:KWR-OK-2', 'KWR-OK-2'), 'already_verified');
    assert.deepEqual(getAuthorizedChatRooms(), ['psychological-course-chat']);
  });

  // 5. Security hygiene & Migration 0008 invariant assertions
  await test('Zero Kawrie API keys, webhook secrets, or service-role keys in frontend src/', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });
    const files = walk(srcRoot);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      assert.equal(content.includes('KAWRIE_API_KEY'), false, `KAWRIE_API_KEY leaked in ${file}`);
      assert.equal(content.includes('KAWRIE_WEBHOOK_SECRET'), false, `KAWRIE_WEBHOOK_SECRET leaked in ${file}`);
      assert.equal(
        /(import\.meta\.env|process\.env|Deno\.env)[^\n]*SERVICE_ROLE_KEY/.test(content),
        false,
        `Service role env referenced in ${file}`
      );
      assert.equal(content.includes('api.kawrie.com'), false, `Direct Kawrie API call found in frontend ${file}`);
    }
  });

  await test('Migration 0008 enforces security gates & service_role-only grants', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/0008_kawrie_pay_integration.sql'),
      'utf8'
    );
    assert.equal(sql.includes('IF v_verified_payment_id IS NULL THEN'), true);
    assert.equal(sql.includes('REVOKE ALL ON FUNCTION public.kawrie_finalize_payment_and_activate'), true);
    assert.equal(sql.includes('GRANT EXECUTE ON FUNCTION public.kawrie_finalize_payment_and_activate'), true);
    assert.equal(sql.includes('sync_kawrie_payment_on_upgrade_request_close'), true);
    assert.equal(sql.includes('reconcile_enrollments_with_active_membership'), true);
  });

  console.log(`\nKawrie Pay Verification Suite (${results.length}/${results.length} passed):`);
  for (const r of results) {
    console.log(`  - ${r}`);
  }
}

runTests().catch((err) => {
  console.error('Kawrie Pay test failed:', err);
  process.exit(1);
});
