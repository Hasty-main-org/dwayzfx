/**
 * DWAYZ Forex Academy — Authenticated Payment Status Fallback Edge Function
 *
 * File: supabase/functions/kawrie-payment-status/index.ts
 *
 * Security & Integrity Guarantees:
 *   1. Requires an authenticated Supabase user JWT (`Authorization: Bearer <jwt>`).
 *   2. Enforces strict ownership (`payment_records.user_id === user.id`) so a learner
 *      can check ONLY their own payment.
 *   3. Queries Kawrie's authoritative `GET https://api.kawrie.com/v1/transactions/:reference`
 *      endpoint and verifies reference, amount, currency (`UGX`), and final status.
 *   4. Executes the exact same idempotent activation/failure/reversal RPCs as webhooks.
 *   5. Never accepts client claims of payment success.
 */

import { createClient } from '@supabase/supabase-js';
import {
  fetchKawrieTransactionStatus,
  KAWRIE_API_BASE_URL,
  verifyTransactionMatchesExpectedPayment,
} from '../_shared/kawrie.ts';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Method not allowed. Use POST.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const kawrieApiKey = Deno.env.get('KAWRIE_API_KEY')?.trim() ?? '';
  const kawrieBaseUrl =
    Deno.env.get('KAWRIE_API_BASE_URL')?.trim() || KAWRIE_API_BASE_URL;

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !kawrieApiKey) {
    return jsonResponse(503, {
      ok: false,
      error: 'Payment verification service is not fully configured.',
    });
  }

  const authHeader = req.headers.get('Authorization')?.trim() ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse(401, { ok: false, error: 'Missing or invalid authorization token.' });
  }
  const jwt = authHeader.slice('Bearer '.length).trim();
  if (!jwt) {
    return jsonResponse(401, { ok: false, error: 'Unauthorized request.' });
  }

  const authClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
  const { data: userData, error: userError } = await authClient.auth.getUser(jwt);
  if (userError || !userData?.user) {
    return jsonResponse(401, { ok: false, error: 'Authentication failed.' });
  }
  const user = userData.user;

  let payload: {
    paymentRecordId?: unknown;
    kawrieReference?: unknown;
    merchantReference?: unknown;
  };
  try {
    payload = (await req.json()) as {
      paymentRecordId?: unknown;
      kawrieReference?: unknown;
      merchantReference?: unknown;
    };
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON request body.' });
  }

  const paymentRecordId =
    typeof payload.paymentRecordId === 'string' ? payload.paymentRecordId.trim() : '';
  const kawrieReferenceInput =
    typeof payload.kawrieReference === 'string' ? payload.kawrieReference.trim() : '';
  const merchantReferenceInput =
    typeof payload.merchantReference === 'string' ? payload.merchantReference.trim() : '';

  if (!paymentRecordId && !kawrieReferenceInput && !merchantReferenceInput) {
    return jsonResponse(400, {
      ok: false,
      error: 'Specify paymentRecordId, kawrieReference, or merchantReference.',
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let query = adminClient
    .from('payment_records')
    .select(
      'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, provider, merchant_reference, kawrie_reference, external_reference, provider_status, verification_status, failure_reason, verification_notes, verified_at, reversed_at, created_at, updated_at'
    )
    .eq('provider', 'kawrie');

  if (paymentRecordId) {
    query = query.eq('id', paymentRecordId);
  } else if (kawrieReferenceInput) {
    query = query.eq('kawrie_reference', kawrieReferenceInput);
  } else {
    query = query.eq('merchant_reference', merchantReferenceInput);
  }

  const { data: paymentRow, error: fetchError } = await query.maybeSingle();

  if (fetchError) {
    return jsonResponse(500, { ok: false, error: 'Failed to inspect payment record.' });
  }

  if (!paymentRow) {
    return jsonResponse(404, { ok: false, error: 'Payment record not found.' });
  }

  // Strict learner ownership enforcement
  if (paymentRow.user_id !== user.id) {
    return jsonResponse(403, {
      ok: false,
      error: 'You are only authorized to inspect your own payment records.',
    });
  }

  // If no kawrie_reference was issued yet or terminal state already recorded
  if (!paymentRow.kawrie_reference) {
    return jsonResponse(200, {
      ok: true,
      verificationStatus: paymentRow.verification_status,
      providerStatus: paymentRow.provider_status || 'pending',
      membershipActivated: paymentRow.verification_status === 'verified',
      failureReason: paymentRow.failure_reason || null,
      paymentRecord: paymentRow,
    });
  }

  // Query Kawrie authoritative transaction status endpoint
  const lookup = await fetchKawrieTransactionStatus({
    apiKey: kawrieApiKey,
    kawrieReference: paymentRow.kawrie_reference,
    baseUrl: kawrieBaseUrl,
  });

  if (!lookup.ok) {
    return jsonResponse(200, {
      ok: true,
      lookupDeferred: true,
      lookupError: lookup.error,
      verificationStatus: paymentRow.verification_status,
      providerStatus: paymentRow.provider_status || 'pending',
      membershipActivated: paymentRow.verification_status === 'verified',
      failureReason: paymentRow.failure_reason || null,
      paymentRecord: paymentRow,
    });
  }

  const matchCheck = verifyTransactionMatchesExpectedPayment({
    tx: lookup.tx,
    expectedKawrieReference: paymentRow.kawrie_reference,
    expectedAmountUgx: paymentRow.amount_ugx,
    expectedCurrency: 'UGX',
    expectedMerchantReference: paymentRow.merchant_reference,
    expectedPaymentRecordId: paymentRow.id,
    expectedUserId: paymentRow.user_id,
    expectedPackageId: paymentRow.package_id,
  });

  if (!matchCheck.ok) {
    return jsonResponse(400, {
      ok: false,
      error: matchCheck.error,
    });
  }

  if (lookup.tx.normalizedStatus === 'completed') {
    const { data: activation, error: activateErr } = await adminClient.rpc(
      'kawrie_finalize_payment_and_activate',
      {
        p_kawrie_reference: paymentRow.kawrie_reference,
        p_verified_amount_ugx: lookup.tx.amount ?? paymentRow.amount_ugx,
        p_verified_currency: lookup.tx.currency || 'UGX',
        p_provider_status: lookup.tx.rawStatus,
        p_provider_payload: lookup.tx.rawPayload,
        p_event_source: 'status_fallback',
        p_merchant_reference: paymentRow.merchant_reference || null,
      }
    );

    if (activateErr) {
      return jsonResponse(400, { ok: false, error: activateErr.message });
    }

    const { data: refreshed } = await adminClient
      .from('payment_records')
      .select(
        'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, provider, merchant_reference, kawrie_reference, external_reference, provider_status, verification_status, failure_reason, verification_notes, verified_at, reversed_at, created_at, updated_at'
      )
      .eq('id', paymentRow.id)
      .single();

    return jsonResponse(200, {
      ok: true,
      verificationStatus: 'verified',
      providerStatus: lookup.tx.rawStatus,
      membershipActivated: true,
      activation,
      failureReason: null,
      paymentRecord: refreshed ?? paymentRow,
    });
  }

  if (lookup.tx.normalizedStatus === 'reversed') {
    await adminClient.rpc('kawrie_reverse_payment_and_revoke_membership', {
      p_kawrie_reference: paymentRow.kawrie_reference,
      p_provider_status: lookup.tx.rawStatus,
      p_reversal_reason:
        lookup.tx.failureReason || 'Payment collection was reversed by Kawrie.',
      p_provider_payload: lookup.tx.rawPayload,
      p_merchant_reference: paymentRow.merchant_reference || null,
    });

    const { data: refreshed } = await adminClient
      .from('payment_records')
      .select(
        'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, provider, merchant_reference, kawrie_reference, external_reference, provider_status, verification_status, failure_reason, verification_notes, verified_at, reversed_at, created_at, updated_at'
      )
      .eq('id', paymentRow.id)
      .single();

    return jsonResponse(200, {
      ok: true,
      verificationStatus: 'reversed',
      providerStatus: lookup.tx.rawStatus,
      membershipActivated: false,
      failureReason: refreshed?.failure_reason || 'Payment collection was reversed.',
      paymentRecord: refreshed ?? paymentRow,
    });
  }

  if (lookup.tx.normalizedStatus === 'failed') {
    const reason =
      lookup.tx.failureReason || 'Mobile Money collection failed or expired.';
    await adminClient.rpc('kawrie_mark_payment_failed', {
      p_reference: paymentRow.kawrie_reference,
      p_provider_status: lookup.tx.rawStatus,
      p_failure_reason: reason,
      p_provider_payload: lookup.tx.rawPayload,
      p_merchant_reference: paymentRow.merchant_reference || null,
    });

    const { data: refreshed } = await adminClient
      .from('payment_records')
      .select(
        'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, provider, merchant_reference, kawrie_reference, external_reference, provider_status, verification_status, failure_reason, verification_notes, verified_at, reversed_at, created_at, updated_at'
      )
      .eq('id', paymentRow.id)
      .single();

    return jsonResponse(200, {
      ok: true,
      verificationStatus: 'failed',
      providerStatus: lookup.tx.rawStatus,
      membershipActivated: false,
      failureReason: refreshed?.failure_reason || reason,
      paymentRecord: refreshed ?? paymentRow,
    });
  }

  // Still pending — keep pending record updated cleanly without granting access
  await adminClient
    .from('payment_records')
    .update({
      provider_status: lookup.tx.rawStatus,
      provider_payload: lookup.tx.rawPayload,
    })
    .eq('id', paymentRow.id)
    .eq('verification_status', 'pending');

  return jsonResponse(200, {
    ok: true,
    verificationStatus: paymentRow.verification_status,
    providerStatus: lookup.tx.rawStatus,
    membershipActivated: false,
    failureReason: null,
    paymentRecord: {
      ...paymentRow,
      provider_status: lookup.tx.rawStatus,
    },
  });
});
