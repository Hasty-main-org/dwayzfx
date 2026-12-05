/**
 * DWAYZ Forex Academy — Kawrie Pay Payment Initiation Edge Function
 *
 * File: supabase/functions/kawrie-initiate-payment/index.ts
 *
 * Security & Integrity Guarantees:
 *   1. Requires an authenticated Supabase user JWT (`Authorization: Bearer <jwt>`).
 *   2. Never trusts frontend-supplied amounts, currencies, or user IDs — package prices
 *      are read strictly from `public.membership_packages.price_ugx` inside PostgreSQL.
 *   3. Validates Ugandan E.164 phone format (`+2567XXXXXXXX`).
 *   4. Uses `KAWRIE_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` exclusively server-side.
 *   5. Sends a unique `Idempotency-Key` and `merchant_reference`, then binds the
 *      returned `kawrie_reference` to the pending payment_records & upgrade_requests rows.
 */

import { createClient } from '@supabase/supabase-js';
import {
  initiateKawrieCollection,
  KAWRIE_API_BASE_URL,
  normalizeUgandaPhoneE164,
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

function generateMerchantReference(): string {
  const token = crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase();
  return `DWAYZ-${token}`;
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
      error: 'Payment service configuration is incomplete on the server.',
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

  // Verify the caller's Supabase session cryptographically
  const authClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
  const { data: userData, error: userError } = await authClient.auth.getUser(jwt);
  if (userError || !userData?.user) {
    return jsonResponse(401, { ok: false, error: 'Authentication failed. Sign in again.' });
  }
  const user = userData.user;

  let payload: { packageId?: unknown; phone?: unknown };
  try {
    payload = (await req.json()) as { packageId?: unknown; phone?: unknown };
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON request body.' });
  }

  const packageId = typeof payload.packageId === 'string' ? payload.packageId.trim() : '';
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      packageId
    )
  ) {
    return jsonResponse(400, { ok: false, error: 'A valid paid package ID is required.' });
  }

  const phoneCheck = normalizeUgandaPhoneE164(
    typeof payload.phone === 'string' ? payload.phone : ''
  );
  if (!phoneCheck.ok) {
    return jsonResponse(400, { ok: false, error: phoneCheck.error });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const merchantReference = generateMerchantReference();
  const idempotencyKey = crypto.randomUUID();
  const fallbackName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name.trim()
      : user.email?.split('@')[0] ?? 'DWAYZ Learner';

  // 1. Create pending payment_record + upgrade_request atomically using DB package price
  const { data: created, error: createError } = await adminClient.rpc(
    'kawrie_create_pending_payment',
    {
      p_user_id: user.id,
      p_package_id: packageId,
      p_payer_phone: phoneCheck.phone,
      p_payer_name: fallbackName,
      p_payment_method: phoneCheck.networkChannel,
      p_merchant_reference: merchantReference,
      p_idempotency_key: idempotencyKey,
    }
  );

  if (createError || !created) {
    return jsonResponse(400, {
      ok: false,
      error: createError?.message || 'Unable to prepare package payment.',
    });
  }

  const createdRow = created as {
    payment_record_id: string;
    upgrade_request_id: string;
    amount_ugx: number;
    currency: 'UGX';
    package_id: string;
    package_code: string;
    package_name: string;
    customer_name: string;
    merchant_reference: string;
  };

  // 2. Initiate collection strictly server-side with Kawrie Pay API
  const collectResult = await initiateKawrieCollection({
    apiKey: kawrieApiKey,
    idempotencyKey,
    baseUrl: kawrieBaseUrl,
    body: {
      amount: createdRow.amount_ugx,
      phone: phoneCheck.phone,
      currency: 'UGX',
      merchant_reference: createdRow.merchant_reference,
      description: createdRow.package_name,
      customer_name: createdRow.customer_name,
      metadata: {
        user_id: user.id,
        package_id: createdRow.package_id,
        package_code: createdRow.package_code,
        upgrade_request_id: createdRow.upgrade_request_id,
        payment_record_id: createdRow.payment_record_id,
      },
    },
  });

  if (!collectResult.ok) {
    await adminClient.rpc('kawrie_mark_payment_failed', {
      p_reference: createdRow.payment_record_id,
      p_provider_status: 'initiation_failed',
      p_failure_reason: collectResult.error,
      p_provider_payload: collectResult.rawPayload,
    });

    return jsonResponse(collectResult.status >= 400 && collectResult.status < 500 ? 400 : 502, {
      ok: false,
      error: collectResult.error,
      paymentRecordId: createdRow.payment_record_id,
      merchantReference: createdRow.merchant_reference,
    });
  }

  // 3. Persist returned kawrie_reference on payment_records and upgrade_requests
  const { error: attachError } = await adminClient.rpc('kawrie_attach_reference', {
    p_payment_record_id: createdRow.payment_record_id,
    p_kawrie_reference: collectResult.kawrieReference,
    p_provider_status: collectResult.rawStatus,
    p_provider_payload: collectResult.rawPayload,
  });

  if (attachError) {
    return jsonResponse(500, {
      ok: false,
      error:
        attachError.message ||
        'Payment initiated with Kawrie, but saving reference failed.',
      paymentRecordId: createdRow.payment_record_id,
      merchantReference: createdRow.merchant_reference,
      kawrieReference: collectResult.kawrieReference,
    });
  }

  return jsonResponse(200, {
    ok: true,
    paymentRecordId: createdRow.payment_record_id,
    upgradeRequestId: createdRow.upgrade_request_id,
    packageId: createdRow.package_id,
    packageCode: createdRow.package_code,
    packageName: createdRow.package_name,
    amountUgx: createdRow.amount_ugx,
    currency: createdRow.currency,
    phone: phoneCheck.phone,
    paymentMethod: phoneCheck.networkChannel,
    merchantReference: createdRow.merchant_reference,
    kawrieReference: collectResult.kawrieReference,
    status: 'pending',
    providerStatus: collectResult.rawStatus,
  });
});
