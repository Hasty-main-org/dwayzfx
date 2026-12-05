/**
 * DWAYZ Forex Academy — LworxPay Payment Initiation Edge Function
 *
 * File: supabase/functions/lworxpay-initiate-payment/index.ts
 *
 * Security & Integrity Guarantees:
 *   - Verifies authenticated Supabase user via Bearer JWT.
 *   - Normalizes and validates Ugandan mobile money numbers (+2567XXXXXXXX)
 *     and limits networks strictly to 'mtn_momo' | 'airtel_money'.
 *   - Creates authoritative pending payment record using migration 0012's
 *     `lworxpay_create_pending_payment()` RPC (amount sourced exclusively from
 *     `membership_packages.price_ugx`, never from client input).
 *   - Calls LworxPay `/collect-relworx` server-to-server using `LWORXPAY_API_KEY`.
 *   - Persists returned provider reference via `lworxpay_attach_reference()`, or
 *     records failure via `lworxpay_mark_payment_failed()`.
 */

import { createClient } from '@supabase/supabase-js';
import { normalizeUgandaPhone } from '../_shared/manualPayments.ts';
import {
  asRecord,
  buildMerchantReference,
  DEFAULT_LWORXPAY_API_BASE_URL,
  extractBearerToken,
  isValidUuid,
  LWORXPAY_CORS_HEADERS,
  lworxJsonResponse,
  pickFirstString,
} from '../_shared/lworxpay.ts';

interface InitiateRequestBody {
  packageId?: unknown;
  paymentMethod?: unknown;
  phone?: unknown;
  idempotencyKey?: unknown;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: LWORXPAY_CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return lworxJsonResponse(405, { ok: false, error: 'Method not allowed. Use POST.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const lworxApiKey = Deno.env.get('LWORXPAY_API_KEY')?.trim() ?? '';
  const lworxBaseUrl = (
    Deno.env.get('LWORXPAY_API_BASE_URL')?.trim() || DEFAULT_LWORXPAY_API_BASE_URL
  ).replace(/\/+$/, '');

  if (!supabaseUrl || !serviceRoleKey || !lworxApiKey) {
    return lworxJsonResponse(503, {
      ok: false,
      code: 'lworxpay_not_configured',
      error: 'Automated mobile money checkout is not yet configured on the server.',
    });
  }

  const jwt = extractBearerToken(req);
  if (!jwt) {
    return lworxJsonResponse(401, { ok: false, error: 'Authentication required.' });
  }

  let body: InitiateRequestBody;
  try {
    body = (await req.json()) as InitiateRequestBody;
  } catch {
    return lworxJsonResponse(400, { ok: false, error: 'Invalid JSON request body.' });
  }

  if (!isValidUuid(body.packageId)) {
    return lworxJsonResponse(400, { ok: false, error: 'Valid packageId is required.' });
  }

  const paymentMethod =
    typeof body.paymentMethod === 'string' ? body.paymentMethod.trim().toLowerCase() : '';
  if (paymentMethod !== 'mtn_momo' && paymentMethod !== 'airtel_money') {
    return lworxJsonResponse(400, {
      ok: false,
      error: 'Select either MTN Mobile Money (mtn_momo) or Airtel Money (airtel_money).',
    });
  }

  const phoneCheck = normalizeUgandaPhone(typeof body.phone === 'string' ? body.phone : '');
  if (!phoneCheck.ok) {
    return lworxJsonResponse(400, { ok: false, error: phoneCheck.error });
  }

  const rawIdempotencyKey =
    typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  const idempotencyKey =
    rawIdempotencyKey.length >= 6 && rawIdempotencyKey.length <= 160
      ? rawIdempotencyKey
      : `lwx-${crypto.randomUUID()}`;

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: authError } = await adminClient.auth.getUser(jwt);
  const authUser = userData?.user;
  if (authError || !authUser) {
    return lworxJsonResponse(401, { ok: false, error: 'Invalid or expired user session.' });
  }

  // If caller retries with the same idempotencyKey and it already created an active checkout, return it idempotently.
  if (rawIdempotencyKey) {
    const { data: existingRetry } = await adminClient
      .from('payment_records')
      .select(
        'id, upgrade_request_id, package_id, amount_ugx, currency, payment_method, payer_phone, merchant_reference, lworxpay_reference, verification_status, provider_status'
      )
      .eq('user_id', authUser.id)
      .eq('provider', 'lworxpay')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingRetry && existingRetry.verification_status === 'pending' && existingRetry.lworxpay_reference) {
      return lworxJsonResponse(200, {
        ok: true,
        idempotent_replay: true,
        payment_record_id: existingRetry.id,
        upgrade_request_id: existingRetry.upgrade_request_id,
        package_id: existingRetry.package_id,
        amount_ugx: existingRetry.amount_ugx,
        currency: existingRetry.currency,
        payment_method: existingRetry.payment_method,
        payer_phone: existingRetry.payer_phone,
        merchant_reference: existingRetry.merchant_reference,
        lworxpay_reference: existingRetry.lworxpay_reference,
        verification_status: existingRetry.verification_status,
        provider_status: existingRetry.provider_status,
      });
    }
  }

  const { data: profile } = await adminClient
    .from('profiles')
    .select('full_name')
    .eq('id', authUser.id)
    .maybeSingle();

  const merchantReference = buildMerchantReference();
  const payerName =
    (typeof profile?.full_name === 'string' && profile.full_name.trim()) ||
    (typeof authUser.user_metadata?.full_name === 'string' && authUser.user_metadata.full_name.trim()) ||
    'DWAYZ Learner';

  const { data: createdRaw, error: createError } = await adminClient.rpc(
    'lworxpay_create_pending_payment',
    {
      p_user_id: authUser.id,
      p_package_id: body.packageId.trim(),
      p_payer_phone: phoneCheck.phone,
      p_payer_name: payerName,
      p_payment_method: paymentMethod,
      p_merchant_reference: merchantReference,
      p_idempotency_key: idempotencyKey,
    }
  );

  if (createError || !createdRaw) {
    return lworxJsonResponse(400, {
      ok: false,
      error: createError?.message || 'Unable to create pending LworxPay payment.',
    });
  }

  const created = asRecord(createdRaw);
  const paymentRecordId = pickFirstString(created.payment_record_id);
  const authoritativeAmount = Number(created.amount_ugx);
  const packageName = pickFirstString(created.package_name) || 'DWAYZ Membership';

  const webhookCallbackUrl = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/lworxpay-webhook`;

  let lworxResponse: Response;
  let lworxPayload: Record<string, unknown> = {};
  let lworxRawText = '';

  try {
    lworxResponse = await fetch(`${lworxBaseUrl}/collect-relworx`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${lworxApiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        amount: authoritativeAmount,
        currency: 'UGX',
        phone: phoneCheck.phone,
        network: paymentMethod === 'mtn_momo' ? 'mtn' : 'airtel',
        reference: merchantReference,
        description: `DWAYZ Forex Academy - ${packageName}`,
        callback_url: webhookCallbackUrl,
      }),
    });

    lworxRawText = await lworxResponse.text();
    try {
      lworxPayload = asRecord(JSON.parse(lworxRawText));
    } catch {
      lworxPayload = { raw_response: lworxRawText.slice(0, 500) };
    }
  } catch (networkErr) {
    const reason =
      networkErr instanceof Error
        ? `Could not reach LworxPay gateway: ${networkErr.message}`
        : 'Could not reach LworxPay gateway.';

    await adminClient.rpc('lworxpay_mark_payment_failed', {
      p_reference: paymentRecordId,
      p_provider_status: 'failed',
      p_failure_reason: reason,
      p_provider_payload: { error: reason },
      p_merchant_reference: merchantReference,
    });

    return lworxJsonResponse(502, {
      ok: false,
      payment_record_id: paymentRecordId,
      error: 'Unable to reach mobile money gateway. Please retry or use manual MTN/Airtel payment.',
    });
  }

  const payloadData = asRecord(lworxPayload.data);
  const gatewayExplicitFailure = lworxPayload.success === false || lworxPayload.ok === false;

  if (!lworxResponse.ok || gatewayExplicitFailure) {
    const gatewayReason =
      pickFirstString(
        lworxPayload.message,
        lworxPayload.error,
        payloadData.message,
        payloadData.error
      ) || `LworxPay declined payment initiation (HTTP ${lworxResponse.status}).`;

    await adminClient.rpc('lworxpay_mark_payment_failed', {
      p_reference: paymentRecordId,
      p_provider_status: 'failed',
      p_failure_reason: gatewayReason,
      p_provider_payload: lworxPayload,
      p_merchant_reference: merchantReference,
    });

    return lworxJsonResponse(502, {
      ok: false,
      payment_record_id: paymentRecordId,
      error: gatewayReason,
    });
  }

  const lworxReference =
    pickFirstString(
      payloadData.internal_reference,
      payloadData.transaction_reference,
      payloadData.reference,
      payloadData.transaction_id,
      payloadData.id,
      lworxPayload.internal_reference,
      lworxPayload.transaction_reference,
      lworxPayload.reference,
      lworxPayload.transaction_id
    ) || merchantReference;

  const { data: attachedRecord, error: attachError } = await adminClient.rpc(
    'lworxpay_attach_reference',
    {
      p_payment_record_id: paymentRecordId,
      p_lworxpay_reference: lworxReference,
      p_provider_status: 'pending',
      p_provider_payload: lworxPayload,
    }
  );

  if (attachError) {
    return lworxJsonResponse(500, {
      ok: false,
      payment_record_id: paymentRecordId,
      error: attachError.message || 'Payment initiated, but saving provider reference failed.',
    });
  }

  const attached = asRecord(attachedRecord);

  return lworxJsonResponse(200, {
    ok: true,
    payment_record_id: paymentRecordId,
    upgrade_request_id: created.upgrade_request_id,
    package_id: created.package_id,
    package_code: created.package_code,
    package_name: packageName,
    amount_ugx: authoritativeAmount,
    currency: 'UGX',
    payment_method: paymentMethod,
    payer_phone: phoneCheck.phone,
    merchant_reference: merchantReference,
    lworxpay_reference: pickFirstString(attached.lworxpay_reference) || lworxReference,
    verification_status: pickFirstString(attached.verification_status) || 'pending',
    provider_status: pickFirstString(attached.provider_status) || 'pending',
    message: 'Mobile money payment prompt sent. Approve the prompt on your phone to unlock access.',
  });
});
